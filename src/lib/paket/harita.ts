// Demo dosyasındaki harita fotoğrafı. OpenFreeMap (OpenStreetMap verisi) bir kez çizilir, JPEG olarak gömülür.
// Google Haritalar görüntüsü çevrimdışı kopyaya konamıyor (kendi koşulları), o yüzden burada açık harita var.
import type { Lead } from '../supabase'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'

export interface HaritaFoto { dataUrl: string; isaret: 'nokta' | 'alan' | null }
type Yer = Pick<Lead, 'maps_url' | 'lat' | 'lng' | 'geo_level'>

/** Kesin nokta sadece Google linkinin içindeki koordinattan gelir; adresten bulunan konum yaklaşık olduğu için daire çizilir. */
export function konum(l: Yer, cerceve: string | null): { lat: number; lng: number; isaret: HaritaFoto['isaret']; zoom: number } | null {
  for (const s of [l.maps_url, cerceve]) {
    if (!s) continue
    const m = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(s) ?? /[?&](?:q|query|ll)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i.exec(s)
    if (m) return { lat: +m[1], lng: +m[2], isaret: 'nokta', zoom: 16 }
  }
  if (l.lat == null || l.lng == null) return null
  return l.geo_level === 'address' || l.geo_level === 'street' ? { lat: l.lat, lng: l.lng, isaret: 'alan', zoom: 15.5 } : { lat: l.lat, lng: l.lng, isaret: null, zoom: 14 }
}

export async function haritaFoto(l: Yer, cerceve: string | null): Promise<HaritaFoto | null> {
  const k = konum(l, cerceve)
  if (!k) return null
  const { Map: Harita, setWorkerUrl } = await import('maplibre-gl')
  setWorkerUrl(workerUrl)
  const kutu = document.createElement('div')
  kutu.style.cssText = 'position:fixed;left:-3000px;top:0;width:1100px;height:800px;pointer-events:none'
  document.body.append(kutu)
  let harita: InstanceType<typeof Harita> | null = null
  try {
    harita = new Harita({
      container: kutu, style: 'https://tiles.openfreemap.org/styles/liberty', center: [k.lng, k.lat], zoom: k.zoom, pixelRatio: 2,
      interactive: false, attributionControl: false, fadeDuration: 0, canvasContextAttributes: { preserveDrawingBuffer: true },
    })
    const h = harita
    await new Promise<void>((ok, no) => { const t = setTimeout(() => no(new Error('harita gelmedi')), 25_000); h.once('idle', () => { clearTimeout(t); ok() }) })
    const dataUrl = h.getCanvas().toDataURL('image/jpeg', 0.86)
    return dataUrl.length > 20_000 ? { dataUrl, isaret: k.isaret } : null
  } catch { return null } finally { harita?.remove(); kutu.remove() }
}
