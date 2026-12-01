// Parobita Kisi — Scriptable betiği (adı tam olarak "Parobita Kisi" olmalı)
// mode=add  : arama öncesi numarayı rehbere "İşletme · bilgi" adıyla ekler (arama ekranında ad görünsün)
// mode=clean: "Parobita Arama" şirketli kişilerden red / yanlış numara / ayıklanmış olanları ve kopyaları siler
const TOKEN = "__TOKEN__"
const BASE = "https://lzxkowlecpiwvbwrjqxs.supabase.co/rest/v1/rpc"
const KEY = "sb_publishable_-cMxpW6ET4taE0in1oE7iw_sDDVtR4m"
const ORG = "Parobita Arama"
const q = args.queryParameters || {}
const digits = (s) => String(s || "").replace(/\D/g, "").slice(-10)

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
  c.familyName = q.info ? q.info.replace(/^·\s*/, "· ") : ""
  c.organizationName = ORG
  if (!existing) {
    c.phoneNumbers = [{ label: "mobile", value: phone }]
    Contact.add(c, (await ContactsContainer.default()).identifier)
  } else {
    Contact.update(c)
  }
  await Contact.persistChanges()
}

async function clean() {
  const list = await mine()
  if (!list.length) { await done("Rehberde Parobita kişisi yok."); return }
  const phones = [...new Set(list.map((c) => digits((c.phoneNumbers[0] || {}).value)).filter(Boolean))]
  const r = new Request(`${BASE}/sc_contact_status`)
  r.method = "POST"
  r.headers = { apikey: KEY, "Content-Type": "application/json" }
  r.body = JSON.stringify({ t: TOKEN, phones })
  const st = await r.loadJSON() // { "5068814121": "red", ... }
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
  await done(`${n} kişi silindi, ${list.length - n} kişi kaldı.`)
}

async function done(msg) {
  if (config.runsInApp) { const a = new Alert(); a.title = "Parobita rehber"; a.message = msg; a.addAction("Tamam"); await a.present() }
}

try {
  if (q.mode === "clean") await clean()
  else await add()
} catch (e) {
  if (config.runsInApp) { const a = new Alert(); a.title = "Parobita Kisi hatası"; a.message = String(e); a.addAction("Tamam"); await a.present() }
}
Script.complete()
