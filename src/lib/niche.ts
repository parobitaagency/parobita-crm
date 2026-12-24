// "Diğer" diye niş yok: her işletmenin gerçek bir nişi olur.
// Nişi boş ya da "Diğer" gelen lead'in nişi önce adından, olmazsa seçilme notundan çıkarılıp CRM'e yazılır.
// İkisinden de anlaşılmazsa tahmin edilmez; Lead'ler sayfasında "Nişi eksik" kartından seçilir.
import { supabase } from './supabase'

/** Türkçe harfleri sadeleştirir: "KIR DÜĞÜNÜ" → "kir dugunu" (\b Türkçe harflerde çalışmadığı için) */
const fold = (s: string) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i')

// Sıra önemli: özel olan önce (ör. "Gelinlik" → "Butik"ten, "Düğün fotoğrafçısı" → "Düğün Mekânı"ndan önce)
const RULES: [string, RegExp][] = [
  ['İç Giyim', /\bic giyim|lingerie/],
  ['Gelinlik', /gelinlik|\bbridal|\bbride\b|wedding dress|abiye|nisanlik|couture|haute/],
  ['Fotoğrafçı', /fotograf|photo|\bfoto\b|produksiyon|production/],
  ['Optik', /\boptik|\boptic|gozluk|eyewear/],
  ['Çikolata', /cikolata|chocolat|sekerleme|lokum/],
  ['Kahveci', /\bkahve(?!alti)|coffee|\bcafe|\bkafe\b|espresso|roaster/],
  ['Pastane', /pastane|pasta\b|patisserie|\bcakes?\b|bakery|bakehouse|boulangerie|kurabiye|cookie|\bborek|baklava|tatlici|\btatli|dessert|\bfirin/],
  ['Çiçekçi', /cicek|flower|\bflora|florist|\bbalon/],
  ['Düğün Mekânı', /\bdugun|\bwedding|\bdavet|ceremony|\bkina\b|\bnikah|\bkir bahcesi|balo salonu/],
  ['Organizasyon', /organizasyon|organization|\bevents?\b|\bparti\b|\bparty\b/],
  ['Peyzaj', /peyzaj|fidan|\bbitki|landscape|\bsera\b/],
  ['Perde', /\bperde|curtain/],
  ['Halı', /\bhali\b|\bhalici|\bkilim|\bcarpet|\brugs?\b/],
  ['Aydınlatma', /avize|aydinlatma|lighting|\blamba/],
  ['Mobilya', /mobilya|furniture|koltuk|ahsap|\bmutfak dolab|\bmarangoz/],
  ['Dekorasyon', /dekor|\bdecor|somine|ev tekstil|\bhome\b|\bcerceve/],
  ['Parfüm', /parfum|perfume/],
  ['Çanta & Deri', /\bcanta|valiz|\bbags?\b|\bderi\b|leather|ayakkabi|\bshoes?\b/],
  ['Hediyelik', /hediye|\bgifts?\b|\blazer|\boyuncak|\btoys?\b/],
  ['Antika', /antika|antique/],
  ['Mum & Sabun', /\bmum\b|\bmumlar|\bcandles?\b|\bsabun/],
  ['Sanat Galerisi', /\bsanat|\bart\b|\barte\b|\bgaleri|\bgallery|muzayede/],
  ['Klinik', /klinik|clinic|dental|\bdis hekim|fizyoterap|\bfzt\b|psikolo|diyetisyen/],
  ['Veteriner & Pet', /veteriner|\bpet\b|\bpetshop/],
  ['Kuaför & Güzellik', /kuafor|berber|barber|guzellik|\bbeauty/],
  ['Spor & Dans', /\bdans\b|\bdance|\bspor\b|\bsports?\b|\bfit\b|fitness|\bgym\b|pilates|\byoga/],
  ['Çocuk', /\bcocuk|\bkids\b|\bbebe/],
  ['Şarküteri & Gurme', /sarkuteri|yoresel|gurme|gourmet|delicatessen|peynir|zeytin|kuruyemis|\bkoy urun|\bbal\b|organik/],
  ['Terzi', /\bterzi|\btailor/],
  ['Butik Giyim', /\bbutik|\bboutique|\bmoda\b|\bfashion|\bgiyim|\belbise|\bcollection|\btekstil/],
  ['Restoran', /restoran|restaurant|\blokanta|kahvalti|\bbistro|\bkebap|\bpizza|\bburger|\beatery|sandwich|\bcocktail|\bmeyhane/],
  ['Atölye', /atolye|atelier|workshop|el sanat|elsanat/],
]
const EMPTY = new Set(['', 'diger', 'digerleri', 'other', 'belirsiz', '-', 'yok'])
export const NICHES = RULES.map(([n]) => n)

export const badNiche = (n: string | null | undefined) => EMPTY.has(fold(n ?? '').trim())

/** Nottaki "Neden seçildi" cümlesinde ilk geçen niş (işletmenin ne sattığı başta yazılıyor). */
function fromNotes(notes: string | null | undefined) {
  const why = (notes ?? '').split('\n').find((x) => /neden seçildi/i.test(x))
  if (!why) return null
  const t = fold(why.replace(/https?:\S+/g, '').replace(/^.*?neden seçildi\s*:?/i, '')).slice(0, 120)
  let best: string | null = null, at = Infinity
  for (const [n, re] of RULES) { const i = t.search(re); if (i >= 0 && i < at) { at = i; best = n } }
  return best
}

export function guessNiche(name: string | null | undefined, notes?: string | null) {
  const t = fold(name ?? '')
  return RULES.find(([, re]) => re.test(t))?.[0] ?? fromNotes(notes)
}

type N = { business_name?: string | null; niche?: string | null; notes?: string | null }
/** Ekranda gösterilecek niş: kayıtlı olan; boş/"Diğer" ise işletmeden anlaşılan; o da yoksa null. */
export const nicheOf = (l: N | null | undefined) => (!l ? null : badNiche(l.niche) ? guessNiche(l.business_name, l.notes) : l.niche!.trim())

export type NoNiche = { id: string; business_name: string; district: string | null }

/** Potansiyel modunda da geçsin diye id=in.(...) biçiminde yazılır (bkz. offline.ts larpAllowed). */
export const setNiche = (ids: string[], niche: string) => supabase.from('leads').update({ niche }).in('id', ids)

let running: Promise<NoNiche[]> | null = null
/** Boş/"Diğer" nişleri doldurur, anlaşılamayanları döner. Dolu bir nişe dokunmaz. */
export function fillNiches(): Promise<NoNiche[]> {
  return (running ??= run().finally(() => { running = null }))
}
async function run(): Promise<NoNiche[]> {
  if (!navigator.onLine) return []
  const rows: (NoNiche & { niche: string | null; notes: string | null; excluded_reason: string | null })[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('leads').select('id, business_name, district, niche, notes, excluded_reason')
      .or('niche.is.null,niche.in.("",Diğer,diğer,DİĞER,Diger,diger,Belirsiz,Other,-)').order('id').range(from, from + 999)
    if (error) return []
    rows.push(...((data ?? []) as typeof rows))
    if ((data ?? []).length < 1000) break
  }
  const groups = new Map<string, string[]>()
  const left: NoNiche[] = []
  for (const r of rows) {
    const n = guessNiche(r.business_name, r.notes)
    if (n) groups.set(n, [...(groups.get(n) ?? []), r.id])
    else if (!r.excluded_reason) left.push({ id: r.id, business_name: r.business_name, district: r.district })
  }
  for (const [n, ids] of groups) for (let i = 0; i < ids.length; i += 80) await setNiche(ids.slice(i, i + 80), n)
  return left
}
