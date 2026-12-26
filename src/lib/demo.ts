// Demo siteyi internetsiz açılan tek dosya olarak indirir. Ağır parçalar (esbuild, harita) sadece düğmeye basınca yüklenir.
import { useEffect, useState } from 'react'
import { supabase, type Lead } from './supabase'

export interface DemoSite {
  lead_id: string
  status: 'kuruluyor' | 'hazir' | 'hata' | 'atlandi'
  slug: string | null
  live_url: string | null
  preview_url: string | null
  editor_url?: string | null
}
export type DemoLead = Pick<Lead, 'business_name' | 'address' | 'maps_url' | 'lat' | 'lng' | 'geo_level'>
export const DEMO_SEL = 'lead_id,status,slug,live_url,preview_url,editor_url'
export const DEMO_LEAD_SEL = 'business_name,address,maps_url,lat,lng,geo_level'

export const demoAdres = (d: Pick<DemoSite, 'slug' | 'preview_url' | 'live_url'>) => (d.slug ? `https://${d.slug}.parobita.agency` : d.live_url ?? d.preview_url)
/** İndirmenin deneyeceği adresler. id-preview adresleri giriş istediği için okunamaz. */
export const kaynaklar = (d: Pick<DemoSite, 'slug' | 'preview_url' | 'live_url'>) =>
  [...new Set([d.live_url, d.slug && `https://${d.slug}.parobita.agency`, d.preview_url].filter((u): u is string => !!u && /^https:\/\//.test(u) && !/\/\/(id-)?preview--/.test(u)))]
export const indirilebilir = (d: DemoSite | null | undefined) => d?.status === 'hazir' && kaynaklar(d).length > 0
export const dosyaAdi = (ad: string) => (ad.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'demo') + '.html'

/** Sitenin dosya içinde kendini sandığı adres. Alt alan adı yoksa işletme adından yapılır. */
const gorunen = (d: DemoSite, ad: string) => `https://${d.slug ?? (ad.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[^a-z0-9]+/g, (m) => (/^[\u0300-\u036f]+$/.test(m) ? '' : '-')).replace(/^-+|-+$/g, '').slice(0, 50) || 'demo')}.parobita.agency`

export interface Durum { asama: 'sirada' | 'calisiyor' | 'bitti' | 'hata'; metin: string; oran: number }

// Hangi demo bu cihaza ne zaman indi
const KEY = 'pb-demo-indi'
const inenler = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } }
export const indiMi = (lead: string): number | null => inenler()[lead] ?? null

const durumlar = new Map<string, Durum>()
const dinle = new Set<() => void>()
const yaz = (lead: string, d: Durum) => { durumlar.set(lead, d); dinle.forEach((f) => f()) }
export function useDemoDurum(lead: string): Durum | undefined {
  const [, t] = useState(0)
  useEffect(() => { const f = () => t((n) => n + 1); dinle.add(f); return () => { dinle.delete(f) } }, [])
  return durumlar.get(lead)
}

async function getir(u: string) {
  const token = (await supabase.auth.getSession()).data.session?.access_token
  const r = await fetch('/api/demo?u=' + encodeURIComponent(u), { headers: { authorization: 'Bearer ' + token } })
  if (r.status === 401) throw new Error('Oturum kapanmış, çıkıp tekrar gir.')
  return { ok: r.ok, type: r.headers.get('content-type') ?? '', url: r.headers.get('x-son-adres') ?? u, buf: new Uint8Array(await r.arrayBuffer()) }
}

let motor: Promise<typeof import('esbuild-wasm')> | null = null
const esbuild = () => (motor ??= (async () => {
  const [m, w] = await Promise.all([import('esbuild-wasm/esm/browser.js'), import('esbuild-wasm/esbuild.wasm?url')])
  await m.initialize({ wasmURL: w.default })
  return m as unknown as typeof import('esbuild-wasm')
})().catch((e) => { motor = null; throw e }))

function kaydet(html: string, ad: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
  a.download = dosyaAdi(ad)
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}

let zincir: Promise<void> = Promise.resolve()
/** Sırayla indirir; aynı anda bir demo hazırlanır (Mac yorulmasın). */
export function demoIndir(d: DemoSite, lead: DemoLead): Promise<void> {
  const id = d.lead_id, su = durumlar.get(id)
  if (su?.asama === 'sirada' || su?.asama === 'calisiyor') return zincir
  yaz(id, { asama: 'sirada', metin: 'Öndeki bitince başlar', oran: 0 })
  zincir = zincir.then(async () => {
    try {
      if (!navigator.onLine) throw new Error('İndirmek için internet lazım.')
      yaz(id, { asama: 'calisiyor', metin: 'Hazırlanıyor', oran: 0 })
      const [{ paketle }, { haritaFoto }, eb] = await Promise.all([import('./paket/paket'), import('./paket/harita'), esbuild()])
      let ilkHata: unknown = null
      for (const kaynak of kaynaklar(d)) {
        try {
          const s = await paketle({
            kaynak, gorunen: gorunen(d, lead.business_name), ad: lead.business_name, adres: lead.address, getir, esbuild: eb,
            harita: (c) => haritaFoto(lead, c), ilerle: (metin, oran) => yaz(id, { asama: 'calisiyor', metin, oran }),
          })
          kaydet(s.html, lead.business_name)
          try { localStorage.setItem(KEY, JSON.stringify({ ...inenler(), [id]: Date.now() })) } catch { /* depo dolu */ }
          if (s.eksik.length) console.warn('Demo indirme, alınamayanlar:', s.eksik)
          const not = [s.eksik.length ? `${s.eksik.length} dosya alınamadı` : '', s.harita === 'adres' ? 'harita yerine adres kartı var' : ''].filter(Boolean).join(', ')
          yaz(id, { asama: 'bitti', metin: `İndi, ${(s.boyut / 1e6).toFixed(1).replace('.', ',')} MB${not ? ' · ' + not : ''}`, oran: 1 })
          return
        } catch (e) { console.warn('Demo indirme', kaynak, e); ilkHata ??= e }
      }
      throw ilkHata ?? new Error('Bu demonun adresi yok.')
    } catch (e) {
      yaz(id, { asama: 'hata', metin: e instanceof Error && !/fetch|network|load failed/i.test(e.message) ? e.message.slice(0, 140) : 'Siteye ulaşılamadı, tekrar dene.', oran: 0 })
    }
  })
  return zincir
}
