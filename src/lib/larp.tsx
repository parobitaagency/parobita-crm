// 🎭 Potansiyel (larp) modu: "aylık X ₺ hızında olsaydık CRM nasıl görünürdü?"
// Tek kaynak: açık/kapalı, hedef ve "gerçek gibi" ayarı burada. Açıkken sayfalar gerçek veri yerine
// buradaki tutarlı sahte dünyayı gösterir. Dünya gerçek oranlardan (açılma, toplantı, satış, ortalama tutar)
// geriye doğru hesaplanır, isimler aranmamış gerçek lead'lerden gelir, tohumlu rastgele ile her açılışta aynıdır.
// Hiçbir şey veritabanına yazılmaz: mod açıkken yazma istekleri offline.ts'de durdurulur.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { PACKAGES, supabase, type CalEvent, type Deal, type Lead, type LeadStatus, type Meeting, type Profile } from './supabase'
import { setLarpBlock } from './offline'
import { useSession } from './session'

export const GOALS = [100_000, 200_000, 300_000, 500_000]
const DAY = 86400000
const SLOTS: [number, number][] = [[10, 0], [11, 0], [11, 30], [14, 0], [15, 0], [15, 30], [16, 30], [17, 30]]
const CONTACTS = ['Ahmet Bey', 'Ayşe Hanım', 'Mehmet Bey', 'Elif Hanım', 'Murat Bey', 'Zeynep Hanım', 'Emre Bey', 'Selin Hanım', 'Kemal Bey', 'Burcu Hanım', 'Serkan Bey', 'Derya Hanım', 'Okan Bey', 'Gizem Hanım', 'Hakan Bey', 'Seda Hanım']
const LOSTS = ['fiyat', 'gerek_yok', 'sosyal_medya', 'baska_firma', 'zaman']

// Tohumlu rastgele: aynı hedef ve ayda ekran her açılışta aynı görünsün
export function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
export const isFake = (id: string | null | undefined) => !!id && id.startsWith('larp-')

export type Rates = { ans: number; meet: number; close: number; avg: number; mix: Record<string, number>; n: { calls: number; meetings: number; won: number } }

// Analiz'deki hesapla birebir: veri az olduğu için makul bir başlangıç varsayımıyla yumuşatılır
export function calcRates(calls: { outcome: string }[], won: { amount: number | null; package: string | null }[], meetingsCount: number): Rates {
  const ans = calls.filter((x) => x.outcome !== 'acmadi' && x.outcome !== 'gecersiz').length
  const meet = calls.filter((x) => x.outcome === 'toplanti').length
  const meetings = Math.max(meet, meetingsCount)
  const rev = won.reduce((s, d) => s + Number(d.amount ?? 0), 0)
  const pk: Record<string, number> = {}
  won.forEach((d) => { const k = d.package && PACKAGES[d.package]?.price ? d.package : 'profesyonel'; pk[k] = (pk[k] ?? 0) + 1 })
  const mix = { baslangic: (pk.baslangic ?? 0) + 1, profesyonel: (pk.profesyonel ?? 0) + 1, kurumsal: (pk.kurumsal ?? 0) + 1 }
  return {
    ans: (ans + 5) / (calls.length + 10),
    meet: (meet + 2) / (ans + 50),
    close: (won.length + 2) / (meetings + 8),
    avg: (rev + 2 * 12_000) / (won.length + 2),
    mix, n: { calls: calls.length, meetings, won: won.length },
  }
}

/* ---------- Sahte dünya ---------- */

export interface FCall { user_id: string; outcome: string; called_at: string; lead_id: string | null }
interface FMeet { id: string; lead: PoolLead; user: string; call_at: number; at: number; contact: string; won: boolean; closeAt: number; lostAt: number; pkg: string; paid: number; lost: string; open: string }
interface Month { start: Date; end: Date; calls: FCall[]; meets: FMeet[]; nDays: number; nUsers: number; perDay: number }
export type PoolLead = Lead & { source?: string | null; excluded_reason?: string | null }

function workdays(a: Date, b: Date) {
  const out: Date[] = []
  for (let t = new Date(a); t <= b; t = new Date(t.getTime() + DAY)) { const d = new Date(t); d.setHours(0, 0, 0, 0); if (d.getDay() !== 0) out.push(d) }
  return out
}
const nextWorkday = (d: Date, n: number) => { const x = new Date(d); let k = 0; while (k < n) { x.setDate(x.getDate() + 1); if (x.getDay() !== 0) k++ } return x }

function genMonth(ms: Date, goal: number, rates: Rates, users: string[], callable: PoolLead[], take: () => PoolLead | null, meetSeq: { n: number }): Month {
  const me = new Date(ms.getFullYear(), ms.getMonth() + 1, 0, 23, 59)
  const rand = rng(goal + ms.getTime() / DAY)
  // Paket karışımına göre beklenen satış tutarı; satışlar ay cirosu hedefi geçene kadar seçilir
  const mixT0 = rates.mix.baslangic + rates.mix.profesyonel + rates.mix.kurumsal
  const avgMix = (rates.mix.baslangic * PACKAGES.baslangic.price + rates.mix.profesyonel * PACKAGES.profesyonel.price + rates.mix.kurumsal * PACKAGES.kurumsal.price) / mixT0
  const nSales = Math.max(1, Math.ceil(goal / avgMix))
  const nMeet = Math.ceil((nSales + 2) / rates.close)
  const nAns = Math.ceil(nMeet / rates.meet)
  const nCalls = Math.ceil(nAns / rates.ans)
  const days = workdays(ms, me)
  const HW = [0, 6, 9, 9, 3, 2, 7, 8, 7, 5, 3] // 09–19 arası saat ağırlıkları
  const hw = HW.reduce((a, b) => a + b, 0)
  const pickHour = () => { let x = rand() * hw; for (let i = 0; i < HW.length; i++) { x -= HW[i]; if (x <= 0) return 9 + i } return 14 }
  const byUser = new Map(users.map((u) => [u, callable.filter((l) => l.assigned_to === u)]))
  const pickLead = (u: string) => { const xs = byUser.get(u)?.length ? byUser.get(u)! : callable; return xs.length ? xs[Math.floor(rand() * xs.length)] : null }

  const calls: FCall[] = []
  const meetCalls: FCall[] = []
  for (let i = 0; i < nCalls; i++) {
    const outcome = i < nMeet ? 'toplanti' : i < nAns ? ['red', 'red', 'sonra_ara', 'wp', 'uzun_vade', 'red', 'gecersiz'][Math.floor(rand() * 7)] : 'acmadi'
    const d = days[Math.floor(rand() * days.length)] ?? ms
    const t = new Date(d.getTime() + pickHour() * 3600000 + Math.floor(rand() * 60) * 60000)
    const u = users[i % users.length]
    const c: FCall = { user_id: u, outcome, called_at: t.toISOString(), lead_id: outcome === 'toplanti' ? null : pickLead(u)?.id ?? null }
    calls.push(c)
    if (outcome === 'toplanti') meetCalls.push(c)
  }
  calls.sort((a, b) => a.called_at.localeCompare(b.called_at))
  meetCalls.sort((a, b) => a.called_at.localeCompare(b.called_at))

  // Her toplantı araması → 1–2 iş günü sonra gerçekçi bir saatte toplantı (aynı kişiye çakışma yok)
  const taken = new Set<string>()
  const meets: FMeet[] = []
  for (const c of meetCalls) {
    const lead = take(); if (!lead) break
    c.lead_id = lead.id
    const callT = new Date(c.called_at)
    let day = nextWorkday(new Date(callT.getFullYear(), callT.getMonth(), callT.getDate()), rand() < 0.65 ? 1 : 2)
    let at: Date | null = null
    for (let tries = 0; tries < 12 && !at; tries++) {
      const s = SLOTS[Math.floor(rand() * SLOTS.length)]
      const k = c.user_id + day.toDateString() + s.join(':')
      if (!taken.has(k)) { taken.add(k); at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), s[0], s[1]) }
      else if (tries % 4 === 3) day = nextWorkday(day, 1)
    }
    if (!at) at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 18, 0)
    meets.push({
      id: 'larp-m-' + meetSeq.n++, lead, user: c.user_id, call_at: callT.getTime(), at: at.getTime(), contact: CONTACTS[Math.floor(rand() * CONTACTS.length)],
      won: false, closeAt: 0, lostAt: at.getTime() + (1 + Math.floor(rand() * 7)) * DAY, pkg: '', paid: 0,
      lost: LOSTS[Math.floor(rand() * LOSTS.length)], open: rand() < 0.5 ? 'dusunuyor' : rand() < 0.5 ? 'teklif' : 'demo',
    })
  }
  // Satışlar: ay içinde kapananlar; sayısı hedefi tutar (Analiz ile aynı rakam)
  const mixT = rates.mix.baslangic + rates.mix.profesyonel + rates.mix.kurumsal
  const pickPkg = () => { const x = rand() * mixT; return x < rates.mix.baslangic ? 'baslangic' : x < rates.mix.baslangic + rates.mix.profesyonel ? 'profesyonel' : 'kurumsal' }
  const cand = meets.filter((m) => m.at < me.getTime()).map((m) => ({ m, r: rand() })).sort((a, b) => a.r - b.r).map((x) => x.m)
  let rev = 0
  for (const m of cand) {
    if (rev >= goal) break
    m.won = true; m.pkg = pickPkg(); rev += PACKAGES[m.pkg].price
    m.closeAt = Math.min(me.getTime() - 3600000, m.at + (rand() < 0.6 ? 45 * 60000 : (1 + Math.floor(rand() * 3)) * DAY))
    const price = PACKAGES[m.pkg].price
    m.paid = rand() < 0.7 ? price : rand() < 0.5 ? price / 2 : 0
  }
  return { start: ms, end: me, calls, meets, nDays: days.length, nUsers: users.length, perDay: Math.ceil(nCalls / Math.max(1, days.length) / users.length) }
}

/* ---------- Bağlam ---------- */

interface Real {
  deals: (Deal & { created_at?: string; caller_id?: string | null; leads?: { business_name: string; phone: string | null; district: string | null; niche?: string | null; source?: string | null } | null; payments?: { amount: number; paid_at?: string | null }[] })[]
  calls: { user_id: string; outcome: string; called_at: string; leads?: { source: string | null } | null }[]
  meetings: number
  leads: PoolLead[]
}

export interface LarpWorld {
  start: Date // sahte dünyanın başladığı an (önceki ayın 1'i); öncesi gerçek veri
  months: Month[]
  calls: FCall[] // tüm sahte aramalar (gelecektekiler dahil)
  rates: Rates
  real: Real
  // şu ana göre görünüm
  callsNow: FCall[]
  meetings: Meeting[]
  deals: Deal[]
  leads: PoolLead[] // durumları sahte aramalara göre güncellenmiş lead'ler
  leadById: Map<string, PoolLead>
}

interface Ctx {
  on: boolean; real: boolean; goal: number
  setOn: (b: boolean) => void; setReal: (b: boolean) => void; setGoal: (n: number) => void
  world: LarpWorld | null
  /** Sayfaların yeniden çizilmesi için dakikada bir artar */
  tick: number
}
const LarpCtx = createContext<Ctx>({ on: false, real: false, goal: 200_000, setOn: () => {}, setReal: () => {}, setGoal: () => {}, world: null, tick: 0 })
export const useLarp = () => useContext(LarpCtx)

const read = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* yok */ } }

export function LarpProvider({ children }: { children: ReactNode }) {
  const { me, people: allPeople } = useSession()
  // Potansiyel modu sadece kurucular (Burak, Korhan) için; arayıcı ekip üyesi bu modu hiç görmez.
  const owner = me?.role === 'owner'
  const people = useMemo(() => allPeople.filter((p) => p.role === 'owner'), [allPeople])
  const [onS, setOnS] = useState(() => read('pb-larp') === '1')
  const on = onS && owner
  const [real, setRealS] = useState(() => read('pb-larp-real') === '1')
  const [goal, setGoalS] = useState(() => Number(read('pb-larp-goal')) || 200_000)
  const [data, setData] = useState<Real | null>(null)
  const [tick, setTick] = useState(0)

  const setOn = useCallback((b: boolean) => { setOnS(b); if (!b) setRealS(false) }, [])
  const setReal = useCallback((b: boolean) => setRealS(b), [])
  const setGoal = useCallback((n: number) => setGoalS(n), [])
  useEffect(() => {
    setLarpBlock(on)
    if (!me) return // oturum yüklenmeden kayıtlı tercihi ezme
    if (!owner) { write('pb-larp', '0'); return }
    write('pb-larp', on ? '1' : '0'); write('pb-larp-real', real ? '1' : '0'); write('pb-larp-goal', String(goal))
  }, [on, real, goal, me, owner])

  // Gerçek oranlar ve lead havuzu: sadece mod ilk açıldığında bir kez okunur
  useEffect(() => {
    if (!on || !me || data) return
    let alive = true
    ;(async () => {
      const [d, c, m, l] = await Promise.all([
        supabase.from('deals').select('*, leads(business_name, phone, district, niche, source), payments(amount, paid_at)'),
        supabase.from('calls').select('user_id, outcome, called_at, leads(source)').gte('called_at', '2026-07-01').order('called_at').limit(20000),
        supabase.from('meetings').select('id, leads(source)'),
        supabase.from('leads').select('*').is('excluded_reason', null).order('list_date').order('sort_order').limit(3000),
      ])
      if (!alive) return
      const notTest = (x: { leads?: { source?: string | null } | null }) => x.leads?.source !== 'test'
      setData({
        deals: ((d.data ?? []) as unknown as Real['deals']).filter(notTest),
        calls: ((c.data ?? []) as unknown as Real['calls']).filter(notTest),
        meetings: ((m.data ?? []) as unknown as { leads: { source: string | null } | null }[]).filter(notTest).length,
        leads: ((l.data ?? []) as PoolLead[]).filter((x) => x.source !== 'test'),
      })
    })()
    return () => { alive = false }
  }, [on, me, data])

  // Saat ilerledikçe (toplantı bitti, satış kapandı) görünüm güncellensin. Ağ isteği yok, sadece yeniden hesap.
  useEffect(() => {
    if (!on) return
    const t = window.setInterval(() => setTick((x) => x + 1), 60000)
    return () => clearInterval(t)
  }, [on])

  const base = useMemo(() => (on && data ? buildBase(data, goal, people) : null), [on, data, goal, people])
  const world = useMemo(() => (base ? view(base, Date.now()) : null), [base, tick]) // eslint-disable-line react-hooks/exhaustive-deps

  return <LarpCtx.Provider value={{ on, real, goal, setOn, setReal, setGoal, world: on ? world : null, tick }}>{children}</LarpCtx.Provider>
}

interface Base { start: Date; months: Month[]; calls: FCall[]; meets: FMeet[]; rates: Rates; real: Real; people: Profile[] }

function buildBase(real: Real, goal: number, people: Profile[]): Base {
  const won = real.deals.filter((d) => d.stage === 'satis')
  const rates = calcRates(real.calls, won, real.meetings)
  const users = people.length ? people.map((p) => p.id) : ['x']
  const now = new Date()
  const months = [-1, 0, 1].map((k) => new Date(now.getFullYear(), now.getMonth() + k, 1))
  // Toplantı yapılacak lead'ler: aranmamış/açık gerçek lead'ler, her biri bir kez
  const callable = real.leads.filter((l) => ['yeni', 'acmadi', 'sonra_ara', 'wp', 'uzun_vade'].includes(l.status))
  const rand = rng(goal * 7 + months[0].getTime() / DAY)
  const order = callable.map((l) => ({ l, r: rand() })).sort((a, b) => a.r - b.r).map((x) => x.l)
  let p = 0
  const take = () => order[p++] ?? null
  const seq = { n: 0 }
  const ms = months.map((m) => genMonth(m, goal, rates, users, callable, take, seq))
  return { start: months[0], months: ms, calls: ms.flatMap((m) => m.calls), meets: ms.flatMap((m) => m.meets), rates, real, people }
}

function view(b: Base, now: number): LarpWorld {
  const iso = (t: number) => new Date(t).toISOString()
  const callsNow = b.calls.filter((c) => new Date(c.called_at).getTime() <= now)
  const leadOf = (m: FMeet) => ({ business_name: m.lead.business_name, phone: m.lead.phone, address: m.lead.address, district: m.lead.district, maps_url: m.lead.maps_url, lat: m.lead.lat, lng: m.lead.lng })

  const meetings: Meeting[] = b.meets.map((m) => {
    const done = m.at + 60 * 60000 <= now
    return {
      id: m.id, lead_id: m.lead.id, created_by: m.user, attendees: [m.user], scheduled_at: iso(m.at), duration_min: 60, contact_name: m.contact,
      time_flex: false, contact_unknown: false, status: done ? 'yapildi' : 'planli', result_entered: done,
      notes: done ? (m.won && m.closeAt <= now ? 'Satış' : null) : null, leads: leadOf(m),
    } as Meeting
  })

  const deals: Deal[] = b.meets.filter((m) => m.call_at <= now).map((m) => {
    const done = m.at + 60 * 60000 <= now
    let stage: Deal['stage'] = 'toplanti', closed: string | null = null
    if (done) {
      if (m.won) { if (m.closeAt <= now) { stage = 'satis'; closed = iso(m.closeAt) } else stage = 'teklif' }
      else if (m.lostAt <= now) { stage = 'kayip'; closed = iso(m.lostAt) }
      else stage = m.open as Deal['stage']
    }
    const pkg = stage === 'satis' || stage === 'teklif' ? m.pkg || 'profesyonel' : null
    return {
      id: 'larp-d-' + m.id.slice(7), lead_id: m.lead.id, stage, package: pkg, amount: pkg ? PACKAGES[pkg].price : null,
      lost_reason: stage === 'kayip' ? m.lost : null, next_followup_at: stage === 'dusunuyor' || stage === 'teklif' || stage === 'demo' ? iso(m.at + 2 * DAY) : null,
      followup_step: 'ara', closed_at: closed, owner_id: m.user, caller_id: m.user, created_at: iso(m.call_at), notes: null,
      updated_at: closed ?? iso(Math.min(now, m.at)),
      leads: { business_name: m.lead.business_name, phone: m.lead.phone, district: m.lead.district, niche: m.lead.niche, source: 'larp' },
      payments: stage === 'satis' && m.paid ? [{ amount: m.paid, paid_at: closed }] : [],
    } as unknown as Deal
  })

  // Lead durumları: son 30 günün sahte aramalarına göre (en son arama kazanır), toplantı/satış en üstte
  const patch = new Map<string, Partial<PoolLead>>()
  const from = now - 30 * DAY
  for (const c of callsNow) {
    if (!c.lead_id || new Date(c.called_at).getTime() < from) continue
    const t = new Date(c.called_at).getTime()
    const s = c.outcome as LeadStatus
    const cb = s === 'sonra_ara' ? t + (1 + (t % 2)) * DAY : s === 'wp' ? t + 2 * DAY : s === 'uzun_vade' ? t + 90 * DAY : null
    patch.set(c.lead_id, { status: s, call_back_at: cb ? iso(cb) : null, updated_at: c.called_at, wa_sent_at: s === 'wp' && now - t > 3 * 3600000 ? c.called_at : null })
  }
  for (const m of b.meets) {
    if (m.call_at > now) continue
    const st: LeadStatus = m.won && m.closeAt <= now ? 'musteri' : 'toplanti'
    patch.set(m.lead.id, { status: st, call_back_at: null, updated_at: iso(Math.min(now, m.won && m.closeAt <= now ? m.closeAt : m.call_at)) })
  }
  const leads = b.real.leads.map((l) => (patch.has(l.id) ? { ...l, ...patch.get(l.id) } : l))
  return { start: b.start, months: b.months, calls: b.calls, rates: b.rates, real: b.real, callsNow, meetings, deals, leads, leadById: new Map(leads.map((l) => [l.id, l])) }
}

/* ---------- Sayfaların kullandığı yardımcılar ---------- */

const dayStart = (t = new Date()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d }

/** Analiz için: seçili aya denk gelen sahte ay (tüm ay, ay sonu hâli) */
export function worldMonth(w: LarpWorld, start: Date, who: string) {
  const m = w.months.find((x) => x.start.getTime() === start.getTime())
  if (!m) return null
  const mine = (u: string) => !who || u === who
  const calls = m.calls.filter((c) => mine(c.user_id)).map((c) => ({ user_id: c.user_id, outcome: c.outcome, called_at: c.called_at, leads: null }))
  const won = m.meets.filter((x) => x.won && mine(x.user)).map((x) => {
    const amount = PACKAGES[x.pkg].price, closed = new Date(x.closeAt).toISOString()
    return { id: 'larp-a-' + x.id, stage: 'satis', package: x.pkg, amount, lost_reason: null, closed_at: closed, created_at: closed, owner_id: x.user, caller_id: x.user,
      leads: { business_name: x.lead.business_name, niche: x.lead.niche, district: x.lead.district, source: 'larp' }, payments: x.paid ? [{ amount: x.paid, paid_at: closed }] : [] }
  })
  return { calls, won, nDays: m.nDays, nUsers: who ? 1 : m.nUsers, perDay: m.perDay }
}

/** Bugün sayfası */
export function larpToday(w: LarpWorld, meId: string) {
  const s = dayStart(), e = new Date(s.getTime() + DAY)
  const todayCalls = w.callsNow.filter((c) => c.user_id === meId && new Date(c.called_at) >= s)
  const mine = w.leads.filter((l) => l.assigned_to === meId)
  return {
    stats: { calls: todayCalls.length, meetingsBooked: todayCalls.filter((c) => c.outcome === 'toplanti').length, left: mine.filter((l) => l.status === 'yeni' || l.status === 'acmadi').length },
    today: w.meetings.filter((m) => m.scheduled_at && new Date(m.scheduled_at) >= s && new Date(m.scheduled_at) < e).sort((a, b) => a.scheduled_at!.localeCompare(b.scheduled_at!)),
    callbacks: mine.filter((l) => ['sonra_ara', 'wp', 'uzun_vade'].includes(l.status) && l.call_back_at && new Date(l.call_back_at) < e).sort((a, b) => (a.call_back_at ?? '').localeCompare(b.call_back_at ?? '')).slice(0, 30) as Lead[],
    wa: mine.filter((l) => l.status === 'wp' && !l.wa_sent_at).sort((a, b) => b.updated_at.localeCompare(a.updated_at)) as Lead[],
  }
}

/** Rakip kartları (rivalry görünümünün sahte hâli) */
export function larpRivalry(w: LarpWorld, people: Profile[], target: number) {
  const s = dayStart(), wk = new Date(s); wk.setDate(wk.getDate() - ((wk.getDay() + 6) % 7))
  return people.map((p) => {
    const mine = w.callsNow.filter((c) => c.user_id === p.id)
    const week = mine.filter((c) => new Date(c.called_at) >= wk)
    const perDay = new Map<string, number>()
    mine.forEach((c) => { const k = dayStart(new Date(c.called_at)).toDateString(); perDay.set(k, (perDay.get(k) ?? 0) + 1) })
    let streak = 0
    const todayN = perDay.get(s.toDateString()) ?? 0
    if (todayN >= target) streak++
    for (let i = 1; i <= 60; i++) {
      const d = new Date(s); d.setDate(d.getDate() - i)
      if ((perDay.get(d.toDateString()) ?? 0) >= target) { streak++; continue }
      if (d.getDay() === 0) continue
      break
    }
    const days = new Set(week.map((c) => dayStart(new Date(c.called_at)).toDateString())).size
    return {
      row: { id: p.id, full_name: p.full_name, today_calls: todayN, week_calls: week.length, week_meetings: week.filter((c) => c.outcome === 'toplanti').length, escapes: 0, finished: days, ezik: 0, slacks: 0 },
      streak,
    }
  })
}

/** Hedefler sayfası: dünyadan önceki gerçek veri + sahte dünya (şu ana kadar) */
export function larpGoals(w: LarpWorld) {
  const before = (iso: string | null | undefined) => !!iso && new Date(iso) < w.start
  const deals = [
    ...w.real.deals.filter((d) => d.stage === 'satis' && before(d.closed_at)).map((d) => ({ amount: Number(d.amount ?? 0), closed_at: d.closed_at })),
    ...w.deals.filter((d) => d.stage === 'satis').map((d) => ({ amount: Number(d.amount ?? 0), closed_at: d.closed_at })),
  ]
  const calls = [
    ...w.real.calls.filter((c) => before(c.called_at)).map((c) => ({ user_id: c.user_id, outcome: c.outcome, called_at: c.called_at })),
    ...w.callsNow.map((c) => ({ user_id: c.user_id, outcome: c.outcome, called_at: c.called_at })),
  ]
  const meetCount = w.meetings.filter((m) => m.status === 'yapildi').length + w.real.deals.filter((d) => before(d.created_at)).length
  return { deals, calls, meetCount }
}

/** Satışlar sayfası: dünyadan önce kapanmış gerçek anlaşmalar + sahte dünya */
export function larpDeals(w: LarpWorld): Deal[] {
  const before = (iso: string | null | undefined) => !!iso && new Date(iso) < w.start
  return [
    ...w.deals,
    ...w.real.deals.filter((d) => (d.stage === 'satis' || d.stage === 'kayip') && before(d.closed_at)),
  ].sort((a, b) => b.updated_at.localeCompare(a.updated_at))
}

/** Takvim: sahte toplantılar (gerçek özel etkinlikler olduğu gibi kalır) */
export const larpCalendar = (w: LarpWorld): Meeting[] => w.meetings

export type { CalEvent }

/* ---------- Yazma engeli bildirimi ---------- */

export function useLarpBlocked(cb: () => void) {
  useEffect(() => {
    const on = () => cb()
    window.addEventListener('pb-larp-blocked', on)
    return () => window.removeEventListener('pb-larp-blocked', on)
  }, [cb])
}
