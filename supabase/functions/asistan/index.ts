// Parobita CRM asistanı — Google Gemini ÜCRETSİZ katmanı (faturasız proje). Claude/Lovable kullanımı yok.
// İstek: POST {text} → {reply, pending:[{id,label}]}   |   POST {confirm:id, ok:boolean} → {reply}
// Okuma araçları kullanıcının kendi oturumuyla (RLS) çalışır; yazma araçları sadece "Onayla"ya basılınca çalışır.
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { KILAVUZ } from './kilavuz.ts'

const URL_ = Deno.env.get('SUPABASE_URL')!
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const KEY = Deno.env.get('GEMINI_API_KEY') ?? ''
// lite: ~0,6 sn ve ücretsiz kotası en geniş; diğerleri yedek
const MODELS = [Deno.env.get('GEMINI_MODEL'), 'gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-3-flash-preview'].filter(Boolean) as string[]
const HOUR_LIMIT = 30, DAY_LIMIT = 150, MAX_ROUNDS = 5

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const tz = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', ...o }).format(d)
const dayStart = (offsetDays = 0) => {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date(Date.now() + offsetDays * 86400000))
  return new Date(`${ymd}T00:00:00+03:00`)
}
const weekStart = () => { const d = dayStart(); const wd = (new Date(d.getTime() + 3 * 3600000).getUTCDay() + 6) % 7; return new Date(d.getTime() - wd * 86400000) }

const STATUS_TR: Record<string, string> = { yeni: 'Yeni', acmadi: 'Açmadı', sonra_ara: 'Sonra ara', wp: 'WhatsApp', uzun_vade: 'Uzun vade', red: 'Red', toplanti: 'Toplantı', musteri: 'Müşteri', gecersiz: 'Geçersiz' }
const DEF_DAYS: Record<string, number> = { sonra_ara: 1, wp: 2, uzun_vade: 91 }

// ---- Gemini araç tanımları ----
const S = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'OBJECT', properties, required })
const str = (description: string, e?: string[]) => (e ? { type: 'STRING', description, enum: e } : { type: 'STRING', description })
const TOOLS = [{
  functionDeclarations: [
    { name: 'istatistik', description: 'Arama/toplantı/satış sayıları. Kişi bazında.', parameters: S({ donem: str('Dönem', ['bugun', 'dun', 'hafta', 'ay']), kisi: str('Kimin', ['ben', 'burak', 'korhan', 'herkes']) }, ['donem']) },
    { name: 'lead_ara', description: 'İşletme adı, telefon ya da semte göre lead bul. Yazma araçlarından önce lead_id almak için de kullan.', parameters: S({ q: str('Aranacak metin') }, ['q']) },
    { name: 'toplantilar', description: 'Toplantıları listele.', parameters: S({ aralik: str('Aralık', ['bugun', 'yarin', 'hafta', 'gelecek', 'gecmis']) }, ['aralik']) },
    { name: 'tekrar_aranacaklar', description: 'Sonra ara / WhatsApp / uzun vade durumundaki ve zamanı gelen lead’ler.', parameters: S({ sadece_bugun: { type: 'BOOLEAN', description: 'Sadece zamanı gelmiş olanlar' } }) },
    { name: 'arama_sirasi', description: 'Kullanıcının arama seansında sıradaki lead’ler (kısayolun arayacağı sıra).', parameters: S({ adet: { type: 'INTEGER', description: 'Kaç tane (en çok 20)' } }) },
    { name: 'satislar', description: 'Satışlar, toplam ciro, 1M hedefinde nerede olunduğu, açık anlaşmalar.', parameters: S({}) },
    { name: 'toplanti_kur', description: 'YAZMA: lead için toplantı oluşturur (kullanıcı onaylayınca).', parameters: S({ lead_id: str('lead_ara’dan gelen id'), zaman: str('Türkçe zaman, ör. "yarın 15:00", "perşembe"'), yetkili: str('Görüşülecek kişi'), not: str('Not') }, ['lead_id', 'zaman']) },
    { name: 'durum_degistir', description: 'YAZMA: lead durumunu değiştirir (kullanıcı onaylayınca). sonra_ara/wp/uzun_vade için zaman verilebilir.', parameters: S({ lead_id: str('lead id'), durum: str('Yeni durum', ['red', 'acmadi', 'gecersiz', 'sonra_ara', 'wp', 'uzun_vade', 'yeni']), zaman: str('Ne zaman tekrar aranacak (Türkçe)'), not: str('Not') }, ['lead_id', 'durum']) },
    { name: 'not_ekle', description: 'YAZMA: lead’e not ekler (kullanıcı onaylayınca).', parameters: S({ lead_id: str('lead id'), not: str('Not') }, ['lead_id', 'not']) },
    { name: 'istek_ilet', description: 'YAZMA: CRM uygulamasında YENİ bir değişiklik/özellik isteğini Burak’a iletir. Sadece kılavuzda olmayan gerçek bir değişiklik isteniyorsa.', parameters: S({ istek: str('Kullanıcının isteği, kendi sözleriyle'), ozet: str('Tek cümlelik net özet') }, ['istek', 'ozet']) },
  ],
}]
const WRITE = new Set(['toplanti_kur', 'durum_degistir', 'not_ekle', 'istek_ilet'])

function systemPrompt(name: string, isBurak: boolean) {
  const now = new Date()
  return `Sen Parobita CRM'in içindeki asistansın. Kullanıcı: ${name}. Şu an ${tz(now, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })} (İstanbul).
Kurallar:
- Türkçe, kısa ve net cevap ver. Gereksiz giriş yapma. Liste gerekiyorsa kısa madde kullan.
- "Nasıl yapılır / nerede" sorularını SADECE aşağıdaki kılavuza dayanarak cevapla. Kılavuzda yoksa uydurma, "bu özellik şu an yok" de.
- Sayılar, lead'ler, toplantılar için mutlaka araç kullan; tahmin etme.
- Yazma araçları hemen çalışmaz: kullanıcının ekranında "Onayla" kartı çıkar. Aracı çağırdıktan sonra "Onaylarsan yapıyorum" de. Lead adını lead_ara ile bulup doğru id'yi kullan; birden fazla eşleşme varsa hangisi olduğunu sor.
- Uygulamada değişiklik isteği: önce kılavuzda zaten var mı bak; varsa nasıl yapılacağını anlat. Gerçekten yeni bir şeyse ${isBurak ? 'istek_ilet ile kaydet (Burak sensin, İstekler listesine düşer)' : '"Bunu Burak\'a ileteyim mi?" diye sor; evet derse istek_ilet çağır'}. Basit sorular, şikâyetler ya da tek seferlik işler için istek_ilet kullanma.
- Satış kurallarına uy (fiyat site gösterilmeden konuşulmaz, WhatsApp'tan örnek link atılmaz, üç paket birden).
- Kodla, sunucuyla ya da yapay zekâ altyapısıyla ilgili teknik detay verme.

${KILAVUZ}`
}

const TRACE: string[] = []
let GOOD: string | null = null // sıcak instance'ta çalışan modeli hatırla (başarısız denemeleri atla)
const thinkCfg = (m: string) => (m.includes('2.5') ? { thinkingBudget: 0 } : { thinkingLevel: 'low' })
async function callGemini(body: Record<string, any>) {
  let last = '', limited = 0
  const order = GOOD ? [GOOD, ...MODELS.filter((m) => m !== GOOD)] : MODELS
  for (const m of order) {
    const b = { ...body, generationConfig: { ...(body.generationConfig ?? {}), thinkingConfig: thinkCfg(m) } }
    const t0 = Date.now()
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY }, body: JSON.stringify(b),
    })
    TRACE.push(`${m} ${r.status} ${Date.now() - t0}ms`)
    if (r.ok) { GOOD = m; return await r.json() }
    last = `${r.status} ${(await r.text()).slice(0, 300)}`
    if (GOOD === m) GOOD = null
    if (r.status === 429) { limited++; continue } // her modelin ücretsiz kotası ayrı → sıradakini dene
    if (![400, 404, 500, 503].includes(r.status)) break // yoğunluk/model yok → sıradaki modeli dene
  }
  throw new Error(limited ? 'LIMIT' : last)
}

// Sık sorulanlar için güncel durum (araç turu gerektirmeden tek seferde cevap)
async function snapshot(c: Ctx) {
  const [st, mt, q, rev] = await Promise.all([
    readTool(c, 'istatistik', { donem: 'bugun', kisi: 'herkes' }),
    readTool(c, 'toplantilar', { aralik: 'gelecek' }),
    readTool(c, 'arama_sirasi', { adet: 5 }),
    c.adm.from('deals').select('amount').eq('stage', 'satis'),
  ])
  const total = (rev.data ?? []).reduce((a, d) => a + Number(d.amount), 0)
  return JSON.stringify({ bugun: st, yaklasan_toplantilar: Array.isArray(mt) ? mt.slice(0, 8) : mt, arama_sirasi_ilk5: q, toplam_ciro: total })
}

// ---- araçların yürütülmesi ----
type Ctx = { db: SupabaseClient; adm: SupabaseClient; uid: string; people: { id: string; full_name: string; nick?: string | null }[] }
const who = (c: Ctx, k?: string) => {
  if (!k || k === 'ben') return [c.uid]
  if (k === 'herkes') return c.people.map((p) => p.id)
  const p = c.people.find((x) => x.full_name.toLowerCase().startsWith(k) || (x.nick ?? '').toLowerCase().startsWith(k)); return p ? [p.id] : [c.uid]
}
const nameOf = (c: Ctx, id: string) => ((p) => p ? (p.nick?.trim() || p.full_name.split(' ')[0]) : '?')(c.people.find((p) => p.id === id))

async function readTool(c: Ctx, name: string, a: Record<string, unknown>) {
  if (name === 'istatistik') {
    const from = a.donem === 'dun' ? dayStart(-1) : a.donem === 'hafta' ? weekStart() : a.donem === 'ay' ? new Date(dayStart().getTime() - (Number(tz(new Date(), { day: 'numeric' })) - 1) * 86400000) : dayStart()
    const to = a.donem === 'dun' ? dayStart() : new Date(Date.now() + 60000)
    const out: Record<string, unknown> = {}
    for (const id of who(c, a.kisi as string)) {
      const { data } = await c.adm.from('calls').select('outcome').eq('user_id', id).gte('called_at', from.toISOString()).lt('called_at', to.toISOString())
      const rows = data ?? []
      out[nameOf(c, id)] = { arama: rows.length, toplanti: rows.filter((r) => r.outcome === 'toplanti').length, red: rows.filter((r) => r.outcome === 'red').length, acmadi: rows.filter((r) => r.outcome === 'acmadi').length }
    }
    const { data: won } = await c.adm.from('deals').select('amount').eq('stage', 'satis').gte('closed_at', from.toISOString()).lt('closed_at', to.toISOString())
    return { donem: a.donem, kisiler: out, satis_adedi: won?.length ?? 0, ciro: (won ?? []).reduce((s, d) => s + Number(d.amount), 0) }
  }
  if (name === 'lead_ara') {
    const q = String(a.q ?? '').replace(/[%,()]/g, '').trim()
    const { data } = await c.db.from('leads').select('id,business_name,phone,status,district,call_back_at,notes,excluded_reason,assigned_to')
      .or(`business_name.ilike.%${q}%,phone.ilike.%${q}%,district.ilike.%${q}%`).limit(8)
    return (data ?? []).map((l) => ({ id: l.id, ad: l.business_name, tel: l.phone, durum: STATUS_TR[l.status] ?? l.status, semt: l.district, tekrar_ara: l.call_back_at, not: l.notes?.slice(0, 200), ayiklandi: l.excluded_reason, kimin: l.assigned_to ? nameOf(c, l.assigned_to) : null }))
  }
  if (name === 'toplantilar') {
    let qb = c.db.from('meetings').select('scheduled_at,time_flex,contact_name,notes,status,leads(business_name,district,phone)').order('scheduled_at')
    const r = a.aralik
    if (r === 'bugun') qb = qb.gte('scheduled_at', dayStart().toISOString()).lt('scheduled_at', dayStart(1).toISOString())
    else if (r === 'yarin') qb = qb.gte('scheduled_at', dayStart(1).toISOString()).lt('scheduled_at', dayStart(2).toISOString())
    else if (r === 'hafta') qb = qb.gte('scheduled_at', weekStart().toISOString()).lt('scheduled_at', new Date(weekStart().getTime() + 7 * 86400000).toISOString())
    else if (r === 'gecmis') qb = qb.lt('scheduled_at', new Date().toISOString()).order('scheduled_at', { ascending: false })
    else qb = qb.gte('scheduled_at', new Date().toISOString())
    const { data, error } = await qb.limit(15)
    if (error) return { hata: error.message }
    return (data ?? []).map((m: Record<string, any>) => ({ isletme: m.leads?.business_name, semt: m.leads?.district, zaman: m.scheduled_at ? tz(new Date(m.scheduled_at), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + (m.time_flex ? ' (gün içinde)' : '') : 'tarih yok', yetkili: m.contact_name, not: m.notes, durum: m.status }))
  }
  if (name === 'tekrar_aranacaklar') {
    let qb = c.db.from('leads').select('id,business_name,status,call_back_at,phone').in('status', ['sonra_ara', 'wp', 'uzun_vade']).eq('assigned_to', c.uid).order('call_back_at', { nullsFirst: true })
    if (a.sadece_bugun) qb = qb.lte('call_back_at', dayStart(1).toISOString())
    const { data } = await qb.limit(20)
    return (data ?? []).map((l) => ({ id: l.id, ad: l.business_name, durum: STATUS_TR[l.status], zaman: l.call_back_at ? tz(new Date(l.call_back_at), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'tarihsiz' }))
  }
  if (name === 'arama_sirasi') {
    const n = Math.min(20, Math.max(1, Number(a.adet ?? 10)))
    const { data: p } = await c.adm.from('profiles').select('call_prefs').eq('id', c.uid).single()
    const { data } = await c.db.rpc('my_call_queue', { prefs: p?.call_prefs ?? {}, lim: n })
    return ((data ?? []) as Record<string, any>[]).map((l, i) => ({ sira: i + 1, ad: l.business_name, semt: l.district, durum: STATUS_TR[l.status] }))
  }
  if (name === 'satislar') {
    const { data } = await c.adm.from('deals').select('stage,amount,package,closed_at,leads(business_name)').order('closed_at', { ascending: false, nullsFirst: false })
    const won = (data ?? []).filter((d) => d.stage === 'satis')
    const total = won.reduce((s, d) => s + Number(d.amount), 0)
    const MS = [100_000, 150_000, 200_000, 250_000, 300_000, 400_000, 500_000, 600_000, 750_000, 1_000_000]
    const next = MS.find((m) => m > total)
    return {
      toplam_ciro: total, hedef_yuzde: Math.round((total / 1_000_000) * 1000) / 10, siradaki_ara_hedef: next, kalan: next ? next - total : 0,
      satislar: won.slice(0, 10).map((d: Record<string, any>) => ({ isletme: d.leads?.business_name, paket: d.package, tutar: Number(d.amount), tarih: d.closed_at?.slice(0, 10) })),
      acik: (data ?? []).filter((d) => !['satis', 'kayip'].includes(d.stage)).map((d: Record<string, any>) => ({ isletme: d.leads?.business_name, asama: d.stage })),
    }
  }
  return { hata: 'bilinmeyen araç' }
}

// Yazma aracını kuyruğa al, kullanıcıya gösterilecek etiketi üret
async function proposeWrite(c: Ctx, name: string, a: Record<string, unknown>) {
  let label = '', lead: { business_name: string } | null = null
  if (a.lead_id) {
    const { data } = await c.db.from('leads').select('business_name').eq('id', String(a.lead_id)).maybeSingle()
    if (!data) return { hata: 'Lead bulunamadı; önce lead_ara ile doğru id’yi al.' }
    lead = data
  }
  if (name === 'toplanti_kur' || (name === 'durum_degistir' && a.zaman)) {
    const { data: w } = await c.db.rpc('ai_when', { s: String(a.zaman ?? '') })
    if (!w) return { hata: `"${a.zaman}" zamanını anlayamadım; kullanıcıya gün ve saati sor.` }
    a._when = w
  }
  const w = a._when as { label: string } | undefined
  if (name === 'toplanti_kur') label = `📅 ${lead!.business_name} → toplantı: ${w!.label}${a.yetkili ? `, yetkili ${a.yetkili}` : ''}`
  if (name === 'durum_degistir') label = `${lead!.business_name} → ${STATUS_TR[String(a.durum)] ?? a.durum}${w ? ` (${w.label})` : ''}`
  if (name === 'not_ekle') label = `📝 ${lead!.business_name} notu: "${String(a.not).slice(0, 80)}"`
  if (name === 'istek_ilet') label = `💡 Burak'a istek: ${String(a.ozet).slice(0, 120)}`
  const { data: p, error } = await c.adm.from('ai_pending').insert({ user_id: c.uid, action: { name, args: a }, label }).select('id').single()
  if (error) return { hata: error.message }
  return { durum: 'Kullanıcının onayı bekleniyor (ekranda Onayla kartı çıktı).', _pending: { id: p.id, label } }
}

async function execute(c: Ctx, action: { name: string; args: Record<string, any> }) {
  const a = action.args
  if (action.name === 'toplanti_kur') {
    const w = a._when
    const { error } = await c.db.from('calls').insert({ lead_id: a.lead_id, user_id: c.uid, outcome: 'toplanti', note: a.not ?? null })
    if (error) throw error
    const { error: e2 } = await c.db.from('meetings').insert({ lead_id: a.lead_id, created_by: c.uid, attendees: [c.uid], scheduled_at: w.iso, time_flex: w.flex, contact_name: a.yetkili ?? null, contact_unknown: !a.yetkili, notes: a.not ?? null })
    if (e2) throw e2
  } else if (action.name === 'durum_degistir') {
    if (a.durum === 'yeni') {
      const { error } = await c.db.from('leads').update({ status: 'yeni', excluded_reason: null, excluded_at: null }).eq('id', a.lead_id)
      if (error) throw error
    } else {
      const { error } = await c.db.from('calls').insert({ lead_id: a.lead_id, user_id: c.uid, outcome: a.durum, note: a.not ?? null })
      if (error) throw error
      if (a.durum in DEF_DAYS) {
        const cb = a._when?.iso ?? new Date(dayStart(DEF_DAYS[a.durum]).getTime() + 10 * 3600000).toISOString()
        await c.db.from('leads').update({ call_back_at: cb }).eq('id', a.lead_id)
      }
    }
  } else if (action.name === 'not_ekle') {
    const { data } = await c.db.from('leads').select('notes').eq('id', a.lead_id).single()
    const stamp = tz(new Date(), { day: 'numeric', month: 'short' })
    const { error } = await c.db.from('leads').update({ notes: [data?.notes, `${stamp}: ${a.not}`].filter(Boolean).join('\n') }).eq('id', a.lead_id)
    if (error) throw error
  } else if (action.name === 'istek_ilet') {
    const { error } = await c.adm.from('feature_requests').insert({ user_id: c.uid, request: a.istek, summary: a.ozet })
    if (error) throw error
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Giriş gerekli.' }, 401)
  const db = createClient(URL_, ANON, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } })
  const adm = createClient(URL_, SERVICE, { auth: { persistSession: false } })
  const [{ data: u }, { data: people }] = await Promise.all([db.auth.getUser(token), adm.from('profiles').select('*')])
  if (!u?.user) return json({ error: 'Giriş gerekli.' }, 401)
  const uid = u.user.id
  const me = (people ?? []).find((p) => p.id === uid)
  if (!me) return json({ error: 'Profil yok.' }, 403)
  const c: Ctx = { db, adm, uid, people: people ?? [] }
  let body: { text?: string; confirm?: string; ok?: boolean; debug?: boolean }
  try { body = await req.json() } catch { return json({ error: 'Geçersiz istek.' }, 400) }

  // Onay kartı
  if (body.confirm) {
    const { data: p } = await adm.from('ai_pending').select('*').eq('id', body.confirm).eq('user_id', uid).maybeSingle()
    if (!p || p.status !== 'bekliyor') return json({ reply: 'Bu işlem zaten sonuçlanmış.' })
    if (!body.ok) { await adm.from('ai_pending').update({ status: 'iptal' }).eq('id', p.id); return json({ reply: 'Tamam, yapmadım.' }) }
    try {
      await execute(c, p.action)
      await adm.from('ai_pending').update({ status: 'yapildi' }).eq('id', p.id)
      const reply = p.action.name === 'istek_ilet' ? 'İletildi. Burak onaylarsa yapılacak.' : 'Yapıldı ✓'
      await adm.from('ai_messages').insert({ user_id: uid, role: 'assistant', content: `${reply} (${p.label})` })
      return json({ reply })
    } catch (e) {
      await adm.from('ai_pending').update({ status: 'hata' }).eq('id', p.id)
      return json({ reply: `Yapamadım: ${(e as Error).message}` })
    }
  }

  const text = String(body.text ?? '').trim().slice(0, 1000)
  if (!text) return json({ error: 'Boş mesaj.' }, 400)
  if (!KEY) return json({ error: 'Asistan şu an kapalı.' }, 503)

  // limitler (Gemini ücretsiz katmanını da korur)
  const [{ count: h }, { count: d }, { data: hist }, snap] = await Promise.all([
    adm.from('ai_messages').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('role', 'user').gte('created_at', new Date(Date.now() - 3600000).toISOString()),
    adm.from('ai_messages').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('role', 'user').gte('created_at', new Date(Date.now() - 86400000).toISOString()),
    adm.from('ai_messages').select('role,content').eq('user_id', uid).order('created_at', { ascending: false }).limit(10),
    snapshot(c).catch(() => '{}'),
  ])
  if ((h ?? 0) >= HOUR_LIMIT) return json({ reply: `Saatlik sınır doldu (${HOUR_LIMIT} mesaj). Biraz sonra yaz.` })
  if ((d ?? 0) >= DAY_LIMIT) return json({ reply: `Günlük sınır doldu (${DAY_LIMIT} mesaj). Yarın devam.` })

  const saveQ = adm.from('ai_messages').insert({ user_id: uid, role: 'user', content: text })
  const contents: Record<string, unknown>[] = (hist ?? []).reverse().map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.content }] }))
  contents.push({ role: 'user', parts: [{ text }] })

  const pending: { id: string; label: string }[] = []
  let reply = ''
  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const res = await callGemini({ systemInstruction: { parts: [{ text: systemPrompt(me.full_name, me.full_name.startsWith('Burak')) + `\n\n# Güncel durum (şu an; yeterliyse araç çağırmadan bunu kullan)\n${snap}` }] }, contents, tools: TOOLS, generationConfig: { temperature: 0.3, maxOutputTokens: 900 } })
      const content = res.candidates?.[0]?.content
      if (!content?.parts?.length) break
      contents.push(content) // düşünce imzalarıyla birlikte aynen geri gönder
      const calls = content.parts.filter((p: Record<string, unknown>) => p.functionCall)
      const texts = content.parts.filter((p: Record<string, unknown>) => typeof p.text === 'string' && !p.thought).map((p: { text: string }) => p.text).join('')
      if (!calls.length) { reply = texts; break }
      const responses = []
      for (const p of calls) {
        const { name, args } = p.functionCall as { name: string; args: Record<string, unknown> }
        let out: Record<string, unknown> | unknown[]
        try { out = WRITE.has(name) ? await proposeWrite(c, name, { ...(args ?? {}) }) : await readTool(c, name, args ?? {}) } catch (e) { out = { hata: (e as Error).message } }
        if (!Array.isArray(out) && out._pending) { pending.push(out._pending as { id: string; label: string }); delete out._pending }
        responses.push({ functionResponse: { name, response: { sonuc: out } } })
      }
      contents.push({ role: 'user', parts: responses })
    }
  } catch (e) {
    const m = (e as Error).message
    reply = m === 'LIMIT' ? 'Ücretsiz yapay zekâ limiti şu an dolu. 1-2 dakika sonra tekrar dene.' : 'Şu an cevap veremedim, birazdan tekrar dene.'
    console.error('gemini', m)
  }
  if (!reply) reply = pending.length ? 'Onaylarsan yapıyorum.' : 'Bunu anlayamadım, biraz daha açık yazar mısın?'
  await saveQ
  await adm.from('ai_messages').insert({ user_id: uid, role: 'assistant', content: reply })
  return json({ reply, pending, ...(body.debug ? { trace: TRACE.splice(0) } : (TRACE.length = 0, {})) })
})
