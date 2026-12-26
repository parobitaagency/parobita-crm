import { haritaFoto } from './lib/paket/harita'
const d = document.getElementById('d')!, t = Date.now()
for (const l of [{ maps_url: 'https://www.google.com/maps?q=39.92077,32.85411', lat: null, lng: null }, { maps_url: null, lat: 39.92077, lng: 32.85411, geo_level: 'district' }]) {
  const h = await haritaFoto(l, null)
  const i = document.createElement('img'); i.width = 900; if (h) i.src = h.dataUrl
  document.body.append(i); d.textContent = `${h ? h.isaret + ' ' + Math.round(h.dataUrl.length / 1000) + ' KB' : 'harita yok'} ${Date.now() - t} ms`
}
d.textContent += ' bitti'
