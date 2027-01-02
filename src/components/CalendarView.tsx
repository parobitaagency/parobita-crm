import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { fmtTime, supabase, type CalEvent, type Meeting } from '../lib/supabase'
import { useSession } from '../lib/session'
import EventPanel from './EventPanel'
import { larpCalendar, useLarp } from '../lib/larp'

// Google Takvim gibi: tek bir kaydırılabilir ızgara (yatay + dikey, alttaki kaydırma çubuğuyla da gezilir).
// Telefonda gün sınırlarına yumuşak "proximity" snap; masaüstünde serbest kaydırma.
// Etkinliğe/toplantıya basılı tut (telefon) ya da sürükle (fare) → başka saate/güne taşı.
// İki parmak (ya da Ctrl+tekerlek) → saat yüksekliği.

const SEL = '*, leads(business_name, phone, address, district, maps_url, lat, lng)'
type View = 'gun' | '3gun' | 'hafta' | 'ay'
const VIEWS: { v: View; l: string }[] = [{ v: 'gun', l: 'Gün' }, { v: '3gun', l: '3 Gün' }, { v: 'hafta', l: 'Hafta' }, { v: 'ay', l: 'Ay' }]
const NDAYS: Record<View, number> = { gun: 1, '3gun': 3, hafta: 7, ay: 7 }
const BACK = 120, AHEAD = 365 // bugünden geriye/ileriye kaç gün çizilsin
const GUT = 46, HEAD = 58
const HP_MIN = 12, HP_MAX = 140 // saat yüksekliği sınırları (px)

const d0 = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const startOfWeek = (d: Date) => addDays(d0(d), -((d.getDay() + 6) % 7))
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()
const store = { get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* yok */ } } }

export const calRange = () => ({ from: addDays(new Date(), -BACK).toISOString().slice(0, 10), to: addDays(new Date(), AHEAD).toISOString().slice(0, 10) })

interface Item { key: string; start: Date; end: Date; title: string; sub?: string; tone: string; faded?: boolean; warn?: boolean; kind: 'meeting' | 'event'; ref: Meeting | CalEvent }

function layout(items: Item[]) {
  const sorted = [...items].sort((a, b) => a.start.getTime() - b.start.getTime())
  const out: (Item & { col: number; cols: number })[] = []
  let group: (Item & { col: number; cols: number })[] = []
  let groupEnd = 0
  const flush = () => { const n = Math.max(1, ...group.map((g) => g.col + 1)); group.forEach((g) => (g.cols = n)); out.push(...group); group = [] }
  for (const it of sorted) {
    if (group.length && it.start.getTime() >= groupEnd) flush()
    const used = new Set(group.filter((g) => g.end.getTime() > it.start.getTime()).map((g) => g.col))
    let col = 0; while (used.has(col)) col++
    group.push({ ...it, col, cols: 1 })
    groupEnd = Math.max(groupEnd, it.end.getTime())
  }
  if (group.length) flush()
  return out
}

interface Drag { item: Item; grabMin: number; dur: number; day: number; min: number }

export default function CalendarView({ onOpen }: { onOpen: (m: Meeting) => void }) {
  const { me, people } = useSession()
  const isPhone = typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches
  const [view, setViewS] = useState<View>(() => (store.get('pb-cal-view') as View) || (isPhone ? '3gun' : 'hafta'))
  const [hp, setHp] = useState(() => Number(store.get('pb-cal-hp')) || 48)
  // İşletme adlarını gizleyen görünüm (varsayılan kapalı, cihazda hatırlanır)
  const [anon, setAnonS] = useState(() => store.get('pb-cal-anon') === '1')
  const setAnon = (b: boolean) => { setAnonS(b); store.set('pb-cal-anon', b ? '1' : '0') }
  const [realMeetings, setMeetings] = useState<Meeting[]>([])
  // 🎭 Potansiyel modu: toplantılar hedef hızındaki sahte takvimden, özel etkinlikler gerçek
  const larp = useLarp()
  const meetings = larp.world ? larpCalendar(larp.world) : realMeetings
  const [events, setEvents] = useState<CalEvent[]>([])
  const [edit, setEdit] = useState<CalEvent | null>(null)
  const [now, setNow] = useState(new Date())
  const [first, setFirst] = useState(BACK) // görünen ilk gün indeksi
  const [vw, setVw] = useState(360)
  const [h, setH] = useState(500)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const sc = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const suppressClick = useRef(false)

  const origin = useMemo(() => addDays(d0(new Date()), -BACK), [])
  const days = useMemo(() => Array.from({ length: BACK + AHEAD }, (_, i) => addDays(origin, i)), [origin])
  const n = NDAYS[view]
  const colW = Math.max(view === 'hafta' ? 72 : 0, (vw - GUT) / n)

  // Ekrana gerçekten sığan gün sayısı (telefonda hafta görünümü 7 günü sığdıramaz)
  const shown = Math.max(1, Math.min(n, Math.floor((vw - GUT) / colW + 0.01)))

  const setView = (v: View) => { setViewS(v); store.set('pb-cal-view', v) }

  useEffect(() => {
    const { from, to } = calRange()
    supabase.from('meetings').select(SEL).neq('status', 'iptal').gte('scheduled_at', from).lte('scheduled_at', to).order('scheduled_at').then(({ data }) => setMeetings((data ?? []) as Meeting[]))
    supabase.from('events').select('*').gte('starts_at', from).lte('starts_at', to).order('starts_at').then(({ data }) => setEvents((data ?? []) as CalEvent[]))
    const t = setInterval(() => setNow(new Date()), 60000)
    return () => clearInterval(t)
  }, [])

  // Yükseklik: sayfa kaymasın, takvim ekrana sığsın (alttaki sekme çubuğu payı)
  useLayoutEffect(() => {
    const fit = () => {
      const r = rootRef.current?.getBoundingClientRect(); if (!r) return
      const bottom = window.innerWidth < 900 ? 104 : 20
      const w = sc.current?.clientWidth ?? r.width
      if (w <= GUT) return // takvim o an görünmüyor: 0 genişlikle ölçüp yeri kaybetme
      setH(Math.max(320, window.innerHeight - r.top - 96 - bottom + window.scrollY * 0))
      setVw(w)
    }
    fit(); window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [view])

  // Yer bekçisi: tarayıcı kaydırmayı kendiliğinden başa (120 gün öncesine) atarsa geri getirir.
  // moved = kullanıcı parmak, fare, tekerlek ya da klavyeyle kaydırdı; o zaman karışılmaz.
  const hold = useRef({ idx: BACK, moved: false, until: 0 })
  const firstRef = useRef(first); firstRef.current = first
  const scrollToDay = useCallback((idx: number, smooth = false, top?: number) => {
    const i = Math.max(0, Math.min(days.length - n, idx))
    hold.current = { idx: i, moved: false, until: smooth ? Date.now() + 1500 : 0 }
    sc.current?.scrollTo({ left: i * colW, ...(top === undefined ? {} : { top }), behavior: smooth ? 'smooth' : 'auto' })
  }, [colW, days, n])
  // Uygulama gece açık kalırsa "Bugün" dünü göstermesin
  const todayIdx = Math.max(0, days.findIndex((d) => sameDay(d, now)))
  // Hafta ekrana sığıyorsa pazartesiden başlar; sığmıyorsa günün kendisinden (yoksa cumartesi günü ekranda pazartesi–perşembe kalıyordu)
  const weekAligned = (idx: number) => (view === 'hafta' && shown >= 7 ? idx - ((days[idx].getDay() + 6) % 7) : idx)

  // Görünüm değişince: aynı güne (sığan haftada pazartesiye), saatte şu an -1'e
  useLayoutEffect(() => {
    if (view === 'ay') return
    const el = sc.current; if (!el) return
    scrollToDay(weekAligned(first), false, Math.max(0, (new Date().getHours() - 1) * hp))
  }, [view, colW]) // eslint-disable-line react-hooks/exhaustive-deps

  // Uygulama arka planda kalıp gün değiştiyse eski güne değil bugüne dön
  const lastToday = useRef(todayIdx)
  useEffect(() => {
    if (lastToday.current === todayIdx) return
    lastToday.current = todayIdx
    setFirst(weekAligned(todayIdx))
    setMonth(new Date(now.getFullYear(), now.getMonth(), 1))
    if (view !== 'ay') scrollToDay(weekAligned(todayIdx), false, Math.max(0, (now.getHours() - 1) * hp))
  }, [todayIdx]) // eslint-disable-line react-hooks/exhaustive-deps

  const keepPlace = useCallback(() => {
    const el = sc.current, h0 = hold.current
    if (!el || el.clientWidth <= GUT || h0.moved || Date.now() < h0.until) return false
    if (Math.abs(el.scrollLeft - h0.idx * colW) <= colW / 2) return false
    el.scrollLeft = h0.idx * colW
    return true
  }, [colW])
  const onScroll = () => {
    const el = sc.current
    if (!el || el.clientWidth <= GUT || keepPlace()) return
    const f = Math.max(0, Math.round(el.scrollLeft / colW)); if (f !== first) setFirst(f)
  }
  useEffect(() => {
    const el = sc.current; if (!el || view === 'ay') return
    const user = () => { hold.current.moved = true }
    const evs = ['touchstart', 'pointerdown', 'wheel', 'keydown'] as const
    evs.forEach((e) => el.addEventListener(e, user, { passive: true }))
    // Açılış animasyonu ve veri yüklenmesi sırasında yer kayarsa düzelt
    const ts = [60, 300, 900, 1800].map((ms) => window.setTimeout(keepPlace, ms))
    // Arka plana giderken bakılan günü tut, dönünce oradan devam et
    const vis = () => {
      if (document.visibilityState === 'hidden') hold.current = { idx: firstRef.current, moved: false, until: 0 }
      else { setNow(new Date()); ts.push(window.setTimeout(keepPlace, 60), window.setTimeout(keepPlace, 400)) }
    }
    document.addEventListener('visibilitychange', vis)
    return () => { evs.forEach((e) => el.removeEventListener(e, user)); ts.forEach(clearTimeout); document.removeEventListener('visibilitychange', vis) }
  }, [view, keepPlace])

  const toneOf = (uid: string | null) => { const i = people.findIndex((p) => p.id === uid); return i === 0 ? 'blue' : i === 1 ? 'purple' : 'gray' }
  const all: Item[] = useMemo(() => [
    ...meetings.filter((m) => m.scheduled_at).map((m) => {
      const s = new Date(m.scheduled_at!)
      const district = m.leads?.district?.split(/[(/]/)[0].trim()
      const street = m.leads?.address?.split(',')[0].trim()
      // "Yer + kişi" görünümü: işletme adı yok, başlıkta toplantı yeri, altında yetkilinin adı
      const place = [district, street && street !== district ? street : null].filter(Boolean).join(' · ') || 'Toplantı'
      return { key: 'm' + m.id, start: s, end: new Date(s.getTime() + (m.duration_min || 60) * 60000),
        title: (m.time_flex ? '🌤 ' : '') + (anon ? '📍 ' + place : (m.leads?.business_name ?? 'Toplantı')),
        sub: (anon ? (m.contact_name?.trim() || 'Yetkili adı yok') : [district, m.contact_name].filter(Boolean).join(' · ')) || undefined, tone: toneOf(m.created_by), faded: m.status !== 'planli', warn: m.status === 'planli' && !(m.contact_name ?? '').trim() && !m.contact_unknown, kind: 'meeting' as const, ref: m }
    }),
    ...events.map((e) => ({ key: 'e' + e.id, start: new Date(e.starts_at), end: new Date(e.ends_at), title: e.title || '(başlıksız)', sub: e.location ?? undefined, tone: toneOf(e.owner_id) + ' soft', kind: 'event' as const, ref: e })),
  ], [meetings, events, people, anon]) // eslint-disable-line react-hooks/exhaustive-deps
  const byDay = useMemo(() => {
    const m = new Map<string, Item[]>()
    all.forEach((it) => { const k = d0(it.start).toDateString(); m.set(k, [...(m.get(k) ?? []), it]) })
    return m
  }, [all])
  const itemsOn = useCallback((d: Date) => byDay.get(d.toDateString()) ?? [], [byDay])

  const newAt = (d: Date, hours: number) => {
    const s = new Date(d); s.setHours(0, Math.max(0, Math.round((hours * 60) / 15) * 15), 0, 0)
    setEdit({ id: crypto.randomUUID(), owner_id: me!.id, created_by: null, title: '', starts_at: s.toISOString(), ends_at: new Date(s.getTime() + 3600000).toISOString(), notes: null, location: null })
  }
  const open = (it: Item) => (it.kind === 'meeting' ? onOpen(it.ref as Meeting) : setEdit(it.ref as CalEvent))

  // ---- Taşıma: telefonda basılı tut, farede sürükle ----
  const dragRef = useRef<Drag | null>(null)
  dragRef.current = drag
  const posFrom = (x: number, y: number, grabMin: number) => {
    const el = sc.current!, r = el.getBoundingClientRect()
    const day = Math.max(0, Math.min(days.length - 1, Math.floor((x - r.left - GUT + el.scrollLeft) / colW)))
    const raw = ((y - r.top - HEAD + el.scrollTop) / hp) * 60 - grabMin
    return { day, min: Math.max(0, Math.min(24 * 60 - 15, Math.round(raw / 15) * 15)) }
  }
  const beginPress = (it: Item, e: React.PointerEvent) => {
    if (e.button && e.button !== 0) return
    if (larp.on) return // Potansiyel modunda taşıma yok (kaydedilmezdi)
    const el = sc.current!, r = el.getBoundingClientRect()
    const grabMin = ((e.clientY - r.top - HEAD + el.scrollTop) / hp) * 60 - (it.start.getHours() * 60 + it.start.getMinutes())
    const dur = Math.round((it.end.getTime() - it.start.getTime()) / 60000)
    const sx = e.clientX, sy = e.clientY, touch = e.pointerType !== 'mouse'
    let started = false, lastX = sx, lastY = sy, raf = 0
    const startDrag = () => {
      started = true
      setDrag({ item: it, grabMin, dur, ...posFrom(lastX, lastY, grabMin) })
      if (touch && navigator.vibrate) navigator.vibrate(10)
      const tick = () => { // kenara yaklaşınca otomatik kaydır
        const r2 = el.getBoundingClientRect(); let dx = 0, dy = 0
        if (lastX < r2.left + GUT + 28) dx = -9; else if (lastX > r2.right - 28) dx = 9
        if (lastY < r2.top + HEAD + 28) dy = -9; else if (lastY > r2.bottom - 28) dy = 9
        if (dx || dy) { el.scrollLeft += dx; el.scrollTop += dy; const p2 = posFrom(lastX, lastY, grabMin); setDrag((d) => (d ? { ...d, ...p2 } : d)) }
        raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }
    const timer = touch ? window.setTimeout(startDrag, 380) : 0
    const move = (ev: PointerEvent | TouchEvent) => {
      const pt = 'touches' in ev ? ev.touches[0] : ev
      lastX = pt.clientX; lastY = pt.clientY
      if (!started) {
        if (Math.hypot(lastX - sx, lastY - sy) > (touch ? 10 : 4)) { if (touch) cleanup(); else startDrag() }
        return
      }
      if ('touches' in ev && ev.cancelable) ev.preventDefault()
      const p = posFrom(lastX, lastY, grabMin)
      setDrag((d) => (d ? { ...d, ...p } : d))
    }
    const up = () => {
      const d = dragRef.current
      cleanup()
      if (!started || !d) return
      suppressClick.current = true; setTimeout(() => { suppressClick.current = false }, 80)
      setDrag(null)
      const ns = new Date(days[d.day]); ns.setHours(0, d.min, 0, 0)
      if (ns.getTime() === it.start.getTime()) return
      const ne = new Date(ns.getTime() + d.dur * 60000)
      if (it.kind === 'meeting') {
        const m = it.ref as Meeting
        setMeetings((xs) => xs.map((x) => (x.id === m.id ? { ...x, scheduled_at: ns.toISOString(), time_flex: false } : x)))
        supabase.from('meetings').update({ scheduled_at: ns.toISOString(), time_flex: false } as never).eq('id', m.id).then()
      } else {
        const ev = it.ref as CalEvent
        setEvents((xs) => xs.map((x) => (x.id === ev.id ? { ...x, starts_at: ns.toISOString(), ends_at: ne.toISOString() } : x)))
        supabase.from('events').update({ starts_at: ns.toISOString(), ends_at: ne.toISOString() } as never).eq('id', ev.id).then()
      }
    }
    const cleanup = () => {
      clearTimeout(timer); cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('touchmove', move); window.removeEventListener('touchend', up); window.removeEventListener('touchcancel', cancel)
    }
    const cancel = () => { cleanup(); if (started) setDrag(null) }
    if (touch) {
      window.addEventListener('touchmove', move, { passive: false }); window.addEventListener('touchend', up); window.addEventListener('touchcancel', cancel)
    } else {
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel)
    }
  }

  // ---- Yakınlaştırma: iki parmak / Ctrl+tekerlek ----
  useEffect(() => {
    const el = sc.current; if (!el || view === 'ay') return
    let pinch: { d: number; hp: number; mid: number; top: number } | null = null, live = hp
    const dist = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY)
    const ts = (e: TouchEvent) => { if (e.touches.length === 2) { const r = el.getBoundingClientRect(); pinch = { d: dist(e), hp: live, mid: (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top - HEAD, top: el.scrollTop } } }
    const tm = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return
      e.preventDefault()
      live = Math.max(HP_MIN, Math.min(HP_MAX, pinch.hp * (dist(e) / pinch.d)))
      el.style.setProperty('--hp', live + 'px')
      el.scrollTop = ((pinch.top + pinch.mid) / pinch.hp) * live - pinch.mid
    }
    const te = () => { if (pinch) { pinch = null; setHp(live); store.set('pb-cal-hp', String(Math.round(live))) } }
    const wh = (e: WheelEvent) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      live = Math.max(HP_MIN, Math.min(HP_MAX, live * (e.deltaY < 0 ? 1.06 : 0.94)))
      el.style.setProperty('--hp', live + 'px'); setHp(live); store.set('pb-cal-hp', String(Math.round(live)))
    }
    el.addEventListener('touchstart', ts, { passive: true }); el.addEventListener('touchmove', tm, { passive: false }); el.addEventListener('touchend', te); el.addEventListener('wheel', wh, { passive: false })
    return () => { el.removeEventListener('touchstart', ts); el.removeEventListener('touchmove', tm); el.removeEventListener('touchend', te); el.removeEventListener('wheel', wh) }
  }, [view, hp])

  // ---- Boyut: düğmeler, kaydırıcı, klavye (+ − 0) ve "Tüm hafta" ----
  const zoomTo = useCallback((v: number, top?: number) => {
    const el = sc.current; if (!el) return
    const nv = Math.round(Math.max(HP_MIN, Math.min(HP_MAX, v)))
    const vis = Math.max(1, el.clientHeight - HEAD)
    const center = (el.scrollTop + vis / 2) / hp // ekranın ortasındaki saat yerinde kalsın
    el.style.setProperty('--hp', nv + 'px')
    setHp(nv); store.set('pb-cal-hp', String(nv))
    requestAnimationFrame(() => { el.scrollTop = top !== undefined ? top * nv : Math.max(0, center * nv - vis / 2) })
  }, [hp])
  const fitPending = useRef(false)
  const [fitTick, setFitTick] = useState(0)
  const fitWeek = () => {
    if (view !== 'hafta') { fitPending.current = true; setView('hafta'); return }
    fitPending.current = true; setFitTick((x) => x + 1)
  }
  // Görünen haftanın bütün toplantı ve etkinliklerini dikeyde ekrana sığdır
  useLayoutEffect(() => {
    if (!fitPending.current || view !== 'hafta') return
    fitPending.current = false
    const el = sc.current; if (!el) return
    const s0 = weekAligned(first)
    let lo = 24, hi = 0
    for (let i = s0; i < Math.min(days.length, s0 + 7); i++) {
      for (const it of itemsOn(days[i])) {
        lo = Math.min(lo, it.start.getHours() + it.start.getMinutes() / 60)
        hi = Math.max(hi, sameDay(it.end, it.start) ? it.end.getHours() + it.end.getMinutes() / 60 : 24)
      }
    }
    if (hi <= lo) { lo = 9; hi = 19 } // boş haftada mesai saatleri
    lo = Math.max(0, Math.floor(lo - 0.5)); hi = Math.min(24, Math.ceil(hi + 0.25))
    zoomTo((el.clientHeight - HEAD - 6) / (hi - lo), lo)
  }, [view, fitTick, colW]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (view === 'ay') return
    const kd = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomTo(hp * 1.2) }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomTo(hp / 1.2) }
      else if (e.key === '0') { e.preventDefault(); fitWeek() }
    }
    window.addEventListener('keydown', kd)
    return () => window.removeEventListener('keydown', kd)
  }) // her çizimde güncel hp ve görünümle

  const step = useCallback((dir: number) => {
    if (view === 'ay') { setMonth((m) => new Date(m.getFullYear(), m.getMonth() + dir, 1)); return }
    scrollToDay(Math.max(0, weekAligned(first) + dir * n), true)
  }, [view, first, n, scrollToDay]) // eslint-disable-line react-hooks/exhaustive-deps
  const goToday = () => {
    if (view === 'ay') { setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); return }
    scrollToDay(weekAligned(todayIdx), true, Math.max(0, (new Date().getHours() - 1) * hp))
  }
  const goDay = (d: Date) => {
    const idx = days.findIndex((x) => sameDay(x, d))
    setFirst(idx >= 0 ? idx : todayIdx)
    setView('gun')
  }

  const title = (() => {
    if (view === 'ay') return month.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })
    const s = days[Math.min(days.length - 1, first)], e = days[Math.min(days.length - 1, first + shown - 1)]
    return s.getMonth() === e.getMonth() ? s.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })
      : `${s.toLocaleDateString('tr-TR', { month: 'short' })} – ${e.toLocaleDateString('tr-TR', { month: 'short', year: 'numeric' })}`
  })()

  // Sadece görünen aralık ±12 gün çizilir (yüzlerce sütunu her kaydırmada yeniden çizmemek için)
  const lo = Math.max(0, first - 12), hi = Math.min(days.length, first + n + 12)

  return (
    <div className="cal-root" ref={rootRef}>
      <div className="cal-nav">
        <button className="btn" onClick={goToday}>Bugün</button>
        <button className="icon-btn" onClick={() => step(-1)} aria-label="Geri">‹</button>
        <button className="icon-btn" onClick={() => step(1)} aria-label="İleri">›</button>
        <span className="cal-title">{title}</span>
        <span className="spacer" />
        <button className="btn primary" onClick={() => newAt(view === 'ay' ? month : days[first], Math.min(23, new Date().getHours() + 1))}>+ Yeni</button>
      </div>
      <div className="cal-bar">
        <div className="seg cal-views">
          {VIEWS.map((x) => <button key={x.v} className={view === x.v ? 'on' : ''} onClick={() => setView(x.v)}>{x.l}</button>)}
        </div>
        <span className="spacer" />
        <button className={'btn cal-anon' + (anon ? ' on' : '')} onClick={() => setAnon(!anon)} aria-pressed={anon}
          title="İşletme adlarını gizle, toplantı yerini ve yetkilinin adını göster">{anon ? '📍 Yer + kişi' : '🏢 İşletme adı'}</button>
        {view !== 'ay' && (
          <div className="cal-zoom">
            <button className="icon-btn" onClick={() => zoomTo(hp / 1.2)} aria-label="Küçült" title="Küçült (−)">−</button>
            <input type="range" min={HP_MIN} max={HP_MAX} value={Math.round(hp)} onChange={(e) => zoomTo(Number(e.target.value))} aria-label="Saat yüksekliği" />
            <button className="icon-btn" onClick={() => zoomTo(hp * 1.2)} aria-label="Büyüt" title="Büyüt (+)">+</button>
            <button className="btn cal-fit" onClick={fitWeek} title="Haftanın bütün toplantılarını ekrana sığdır (0)">Tüm hafta</button>
          </div>
        )}
      </div>

      {view === 'ay' ? (
        <MonthGrid month={month} now={now} itemsOn={itemsOn} isPhone={isPhone} onDay={goDay} onSwipe={step} height={h} />
      ) : (
        <div className={'gc' + (isPhone ? ' snap' : '') + (drag ? ' dragging' : '')} ref={sc} onScroll={onScroll}
          style={{ height: h, ['--hp' as string]: hp + 'px', ['--cw' as string]: colW + 'px', ['--gut' as string]: GUT + 'px', ['--head' as string]: HEAD + 'px' }}>
          <div className="gc-inner" style={{ width: GUT + days.length * colW }}>
            <div className="gc-head">
              <div className="gc-corner" />
              {days.slice(lo, hi).map((d, j) => {
                const i = lo + j
                return (
                  <button key={i} className={'gc-dh' + (sameDay(d, now) ? ' today' : '')} style={{ left: GUT + i * colW, width: colW }} onClick={() => view !== 'gun' && goDay(d)}>
                    <span>{d.toLocaleDateString('tr-TR', { weekday: 'short' }).toUpperCase()}{d.getDate() === 1 ? ' · ' + d.toLocaleDateString('tr-TR', { month: 'short' }).toUpperCase() : ''}</span>
                    <b>{d.getDate()}</b>
                  </button>
                )
              })}
            </div>
            <div className="gc-body">
              <div className="gc-gutter">
                {Array.from({ length: 24 }, (_, hh) => <div key={hh} className="gc-hour">{hh === 0 ? '' : String(hh).padStart(2, '0') + ':00'}</div>)}
              </div>
              <div className="gc-grid" style={{ width: days.length * colW }}
                onClick={(e) => {
                  if (suppressClick.current || drag) return
                  const el = sc.current!, r = el.getBoundingClientRect()
                  const i = Math.floor((e.clientX - r.left - GUT + el.scrollLeft) / colW)
                  const y = (e.clientY - r.top - HEAD + el.scrollTop) / hp
                  if (days[i]) newAt(days[i], y)
                }}>
                {days.slice(lo, hi).map((d, j) => {
                  const i = lo + j
                  return (
                    <div key={i} className={'gc-col' + (sameDay(d, now) ? ' today' : '') + (d.getDay() === 1 ? ' wk' : '')} style={{ left: i * colW, width: colW }}>
                      {layout(itemsOn(d)).map((it) => {
                        const st = it.start.getHours() + it.start.getMinutes() / 60
                        const dur = Math.max(0.42, (it.end.getTime() - it.start.getTime()) / 3600000)
                        const px = dur * hp
                        return (
                          <div key={it.key} className={'tg-ev ' + it.tone + (it.faded ? ' done' : '') + (drag?.item.key === it.key ? ' ghost-src' : '')}
                            style={{ top: `calc(var(--hp) * ${st})`, height: `calc(var(--hp) * ${dur} - 2px)`, left: `calc(${(it.col / it.cols) * 100}% + 2px)`, width: `calc(${100 / it.cols}% - 4px)` }}
                            onPointerDown={(e) => { e.stopPropagation(); beginPress(it, e) }}
                            onClick={(e) => { e.stopPropagation(); if (!suppressClick.current) open(it) }}
                            onContextMenu={(e) => e.preventDefault()}>
                            <div className="tg-ev-n">{it.warn ? '⚠️ ' : ''}{it.title}</div>
                            {px > 34 && <div className="tg-ev-t">{fmtTime(it.start.toISOString())} – {fmtTime(it.end.toISOString())}</div>}
                            {px > 52 && it.sub && <div className="tg-ev-t">{it.sub}</div>}
                          </div>
                        )
                      })}
                      {sameDay(d, now) && <div className="tg-now" style={{ top: `calc(var(--hp) * ${now.getHours() + now.getMinutes() / 60})` }} />}
                    </div>
                  )
                })}
                {drag && (() => {
                  const s = new Date(days[drag.day]); s.setHours(0, drag.min, 0, 0)
                  return (
                    <div className={'tg-ev ghost ' + drag.item.tone} style={{ left: drag.day * colW + 2, width: colW - 4, top: `calc(var(--hp) * ${drag.min / 60})`, height: `calc(var(--hp) * ${Math.max(0.42, drag.dur / 60)} - 2px)` }}>
                      <div className="tg-ev-n">{drag.item.title}</div>
                      <div className="tg-ev-t">{s.toLocaleDateString('tr-TR', { weekday: 'short', day: 'numeric' })} · {fmtTime(s.toISOString())}</div>
                    </div>
                  )
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {edit && (
        <EventPanel event={edit} onClose={() => setEdit(null)}
          onSaved={(e) => setEvents((xs) => [...xs.filter((x) => x.id !== e.id), e])}
          onDeleted={(id) => setEvents((xs) => xs.filter((x) => x.id !== id))} />
      )}
    </div>
  )
}

function MonthGrid({ month, now, itemsOn, isPhone, onDay, onSwipe, height }: { month: Date; now: Date; itemsOn: (d: Date) => Item[]; isPhone: boolean; onDay: (d: Date) => void; onSwipe: (dir: number) => void; height: number }) {
  const first = startOfWeek(month)
  const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i))
  const ref = useRef<HTMLDivElement>(null)
  const swipe = useRef(onSwipe); swipe.current = onSwipe
  useEffect(() => {
    const el = ref.current; if (!el) return
    let st: { x: number; y: number; dx: number; lock: string } | null = null
    const s = (e: TouchEvent) => { st = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, lock: '' } }
    const m = (e: TouchEvent) => {
      if (!st) return
      const dx = e.touches[0].clientX - st.x, dy = e.touches[0].clientY - st.y
      if (!st.lock) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; st.lock = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v' }
      if (st.lock !== 'h') return
      e.preventDefault(); st.dx = dx
      el.style.transition = 'none'; el.style.transform = `translateX(${dx}px)`
    }
    const end = () => {
      if (!st) return
      const dx = st.dx; st = null
      if (Math.abs(dx) > 70) {
        const w = el.clientWidth, dir = dx < 0 ? 1 : -1
        el.style.transition = 'transform .22s cubic-bezier(.3,.7,.4,1)'; el.style.transform = `translateX(${-dir * w}px)`
        setTimeout(() => { swipe.current(dir); el.style.transition = 'none'; el.style.transform = `translateX(${dir * w * 0.35}px)`; requestAnimationFrame(() => { el.style.transition = 'transform .32s cubic-bezier(.2,.9,.25,1)'; el.style.transform = '' }) }, 220)
      } else { el.style.transition = 'transform .3s cubic-bezier(.2,.9,.25,1)'; el.style.transform = '' }
    }
    el.addEventListener('touchstart', s, { passive: true }); el.addEventListener('touchmove', m, { passive: false }); el.addEventListener('touchend', end)
    return () => { el.removeEventListener('touchstart', s); el.removeEventListener('touchmove', m); el.removeEventListener('touchend', end) }
  }, [])
  return (
    <div className="tg mo" style={{ height }}>
      <div className="mo-wd">{['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map((w) => <span key={w}>{w}</span>)}</div>
      <div className="mo-grid" ref={ref}>
        {cells.map((d) => {
          const its = itemsOn(d)
          return (
            <button key={d.toISOString()} className={'mo-cell' + (d.getMonth() !== month.getMonth() ? ' out' : '') + (sameDay(d, now) ? ' today' : '')} onClick={() => onDay(d)}>
              <b>{d.getDate()}</b>
              {its.slice(0, 3).map((it) => <span key={it.key} className={'mo-ev ' + it.tone}>{isPhone ? it.title : `${fmtTime(it.start.toISOString())} ${it.title}`}</span>)}
              {its.length > 3 && <span className="mo-more">+{its.length - 3}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
