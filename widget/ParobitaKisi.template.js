// Parobita Kisi — Scriptable betiği (adı tam olarak "Parobita Kisi" olmalı)
// mode=prep : seans başında CRM'de seçilenler + sıradaki 150 lead'i rehbere ekler
//             (150: Senkron telefondaki 80'lik listeyi rehbere dokunmadan yeniler; çevrimdışı aranacaklar da rehberde olsun)
// mode=queue: sadece CRM'de "Rehbere kaydet" ile seçilenleri ekler (ret=1 ile CRM'e döner)
// mode=add  : tek numara ekler numarayı rehbere "İşletme · bilgi" adıyla ekler (arama ekranında ad görünsün)
// mode=clean: (her gün 21:30 Kestirmeler otomasyonu, Run Script parametresi "clean") "Parobita Arama" şirketli kişilerden red / yanlış numara / ayıklanmış olanları ve kopyaları siler
const TOKEN = "__TOKEN__"
const BASE = "https://lzxkowlecpiwvbwrjqxs.supabase.co/rest/v1/rpc"
const KEY = "sb_publishable_-cMxpW6ET4taE0in1oE7iw_sDDVtR4m"
const ORG = "Parobita Arama"
const q = Object.assign({}, args.queryParameters || {})
// Kestirmeler "Run Script" parametresi (ör. otomasyonda "clean") da mod olarak kabul edilir
const sp = (args.shortcutParameter ?? (args.plainTexts || [])[0])
if (!q.mode && typeof sp === "string" && sp.trim()) q.mode = sp.trim().toLowerCase()
const digits = (s) => String(s || "").replace(/\D/g, "").slice(-10)

// Rehberde soyad: "· Niş · Semt" (puan yok). Niş CRM'de boş/"Diğer" ise işletme adından çıkarılır.
const NIS = [
  ["İç Giyim", /iç giyim|lingerie/],
  ["Gelinlik", /gelinlik|bride|wedding dress|abiye|her davete/],
  ["Fotoğrafçı", /fotoğraf|photo|media|prodüksiyon|production/],
  ["Çikolata", /çikolata|chocolate|şekerleme|lokum/],
  ["Pastane", /pastane|patisserie|pâtisserie|cake|bakery|bakehouse|boulangerie|baked|fırın|börek|tatlı|dessert/],
  ["Kahveci", /kahve|coffee|caf[eé]|kafe|espresso|roastery/],
  ["Çiçekçi", /çiçek|flower|flora|floral|balon/],
  ["Düğün Mekânı", /kır düğün|düğün salon|wedding|davet|hall\b|kasr|konak|garden|bahçe|event|ceremony|organizasyon|kına/],
  ["Peyzaj", /peyzaj|fidan|bitki|landscape/],
  ["Dekorasyon", /perde|halı|avize|mobilya|şömine|dekor|decor|home|ev tekstil|aydınlatma/],
  ["Parfüm", /parf[uü]m|perfume/],
  ["Çanta", /çanta|valiz|bag/],
  ["Butik", /butik|boutique|moda|collection|giyim|elbise|tekstil|fashion|classic|stil/],
  ["Sanat/Atölye", /sanat|art\b|arte|galeri|gallery|antika|akademi|atölye|workshop|elsanat|el sanat|pul|kavanoz/],
  ["Spor/Dans", /dans|dance|sport|fit\b|fitness|studio|stüdyo|pilates|yoga/],
  ["Çocuk", /çocuk|oyun|kids|parti evi/],
  ["Şarküteri", /şarküteri|yöresel|ege'den|ege|gurme|delicatessen/],
  ["Restoran", /restoran|restaurant|eatery|sandwich|kahvaltı|tava|chef|şef|cook|dine|mozza|lokanta/],
  ["Optik", /optik|optic/],
]
function nis(name, info) {
  const parts = String(info || "").split(" · ").map((p) => p.trim()).filter((p) => p && p !== "-" && !p.startsWith("★"))
  // info = [niş?, semt] — niş "Diğer" ise sunucu zaten atıyor; 2 parça varsa ilki niştir
  let n = parts.length >= 2 ? parts[0] : ""
  const semt = (parts.length >= 2 ? parts[1] : parts[0] || "").split(/[(/,]/)[0].trim()
  if (!n || /^diğer$/i.test(n)) {
    const t = String(name || "").toLocaleLowerCase("tr")
    const hit = NIS.find(([, re]) => re.test(t))
    n = hit ? hit[0] : ""
  }
  return [n, semt].filter(Boolean).join(" · ")
}

async function containers() { return await ContactsContainer.all() }

async function mine() {
  const all = await Contact.all(await containers())
  return all.filter((c) => c.organizationName === ORG)
}

async function add() {
  const phone = q.phone || ""
  if (!phone) return
  const existing = (await mine()).find((c) => c.phoneNumbers.some((p) => digits(p.value) === digits(phone)))
  const c = existing || new Contact()
  c.givenName = q.name || "İşletme"
  const inf = nis(q.name, String(q.info || "").replace(/^·\s*/, ""))
  c.familyName = inf ? "· " + inf : ""
  c.organizationName = ORG
  if (!existing) {
    c.phoneNumbers = [{ label: "mobile", value: phone }]
    Contact.add(c, (await ContactsContainer.default()).identifier)
  } else {
    Contact.update(c)
  }
  await Contact.persistChanges()
  await sync()
}

async function rpc(fn, body) {
  const r = new Request(`${BASE}/${fn}`)
  r.method = "POST"
  r.headers = { apikey: KEY, "Content-Type": "application/json" }
  r.body = JSON.stringify(Object.assign({ t: TOKEN }, body))
  // loadJSON düz sayı gibi cevapları okuyamıyor → metin olarak al, kendimiz çözelim
  const txt = await r.loadString()
  let data
  try { data = JSON.parse(txt) } catch (e) { throw new Error(`${fn}: ${txt.slice(0, 200)}`) }
  if (r.response && r.response.statusCode >= 400) throw new Error(`${fn}: ${data.message || txt.slice(0, 200)}`)
  return data
}

// Rehberdeki tüm Parobita numaralarını CRM'e bildir (Lead'ler listesinde "📇 Rehberde" işareti buradan gelir)
async function sync() {
  const phones = [...new Set((await mine()).map((c) => digits((c.phoneNumbers[0] || {}).value)).filter(Boolean))]
  return await rpc("sc_contact_sync", { phones })
}

// Seans başı (prep): CRM'de seçilip kuyruğa alınanlar + sıradaki 60 lead. queue: sadece CRM'de seçilenler.
async function prep(onlyQueue) {
  const list = onlyQueue ? await rpc("sc_contact_queue", {}) : await rpc("sc_contact_prep", { lim: 150 })
  const existing = await mine()
  const byPhone = new Map(existing.map((c) => [digits((c.phoneNumbers[0] || {}).value), c]))
  const cont = (await ContactsContainer.default()).identifier
  for (const x of list) {
    const p = digits(x.phone); if (!p) continue
    const c = byPhone.get(p) || new Contact()
    c.givenName = x.name
    const inf = nis(x.name, x.info)
    c.familyName = inf ? "· " + inf : ""
    c.organizationName = ORG
    if (byPhone.has(p)) Contact.update(c)
    else { c.phoneNumbers = [{ label: "mobile", value: x.phone }]; Contact.add(c, cont); byPhone.set(p, c) }
  }
  await Contact.persistChanges()
  const total = await sync()
  const n = new Notification()
  n.title = "Parobita rehber"
  n.body = `${list.length} işletme rehbere eklendi. Rehberde toplam ${total} Parobita kişisi.`
  await n.schedule()
  if (config.runsInApp && !q.ret) await done(n.body)
}

async function clean() {
  const list = await mine()
  if (!list.length) { await sync(); await done("Rehberde Parobita kişisi yok."); return }
  const phones = [...new Set(list.map((c) => digits((c.phoneNumbers[0] || {}).value)).filter(Boolean))]
  const st = await rpc("sc_contact_status", { phones }) // { "5068814121": "red", ... }
  const keep = new Set(["toplanti", "musteri", "wp", "sonra_ara", "uzun_vade", "acmadi", "yeni"])
  const seen = new Set()
  let n = 0
  for (const c of list) {
    const p = digits((c.phoneNumbers[0] || {}).value)
    const s = st[p]
    const dup = seen.has(p); seen.add(p)
    if (dup || !s || !keep.has(s)) { Contact.delete(c); n++ }
  }
  await Contact.persistChanges()
  await sync()
  await done(`${n} kişi silindi, ${list.length - n} kişi kaldı.`)
}

async function done(msg) {
  if (config.runsInApp) { const a = new Alert(); a.title = "Parobita rehber"; a.message = msg; a.addAction("Tamam"); await a.present() }
}

try {
  if (q.mode === "clean") await clean()
  else if (q.mode === "queue") await prep(true)
  else if (q.mode === "add" || q.phone) await add()
  else await prep() // parametresiz elle çalıştırınca da sırayı rehbere ekler
} catch (e) {
  if (config.runsInApp) { const a = new Alert(); a.title = "Parobita Kisi hatası"; a.message = String(e); a.addAction("Tamam"); await a.present() }
}
Script.setShortcutOutput("ok")
// URL ile çağrıldıysa (ret=1) iş bitince Kestirmeler'e geri dön
if (q.ret) Safari.open("shortcuts://")
Script.complete()
