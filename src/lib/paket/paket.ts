// Bir demo siteyi yazı tipi, fotoğraf ve kodlarıyla TEK .html dosyasına çevirir; dosya internetsiz, çift tıkla açılır.
// Tarayıcıda çalışır (CRM). Dosyaları /api/demo aracısı üzerinden okur, hiçbir siteyi değiştirmez.
import type { Plugin } from 'esbuild-wasm'
import calisma from './calisma.js?raw'

export interface Dosya { ok: boolean; type: string; url: string; buf: Uint8Array }
export type Getir = (url: string) => Promise<Dosya>
type Esbuild = Pick<typeof import('esbuild-wasm'), 'build'>

export interface Istek {
  kaynak: string            // sitenin okunacağı adres
  gorunen: string           // sitenin kendini sandığı adres (https://ad.parobita.agency)
  ad: string                // işletme adı: başlık ve harita kartı
  adres?: string | null
  /** Sayfadaki harita çerçevesinin adresiyle çağrılır, yerine konacak fotoğrafı verir */
  harita?: (cerceve: string) => Promise<{ dataUrl: string; isaret: 'nokta' | 'alan' | null } | null>
  getir: Getir
  esbuild: Esbuild
  ilerle?: (metin: string, oran: number) => void
}
export interface Sonuc { html: string; boyut: number; eksik: string[]; sayfa: number; dosya: number; harita: 'yok' | 'foto' | 'adres' }

const EXT = 'png|jpe?g|webp|avif|gif|svg|ico|mp4|webm|mp3|woff2?|ttf|otf|glb|gltf|hdr|css'
const RE_DIZGI = new RegExp(`["'\`(]((?:https?://|/|assets/)[^"'\`\\s\\\\()<>]*?\\.(?:${EXT})(?:\\?[^"'\`\\s\\\\()<>]*)?)["'\`)]`, 'gi')
const RE_CDN = /["'`](https:\/\/(?:images\.unsplash\.com|images\.pexels\.com|lh\d\.googleusercontent\.com|[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public)\/[^"'`\s\\${}<>]+)["'`]/g
const RE_HARITA = /(google\.[a-z.]+\/maps|maps\.google\.)/
const IZLEYICI = /~flock|__l5e\/(?!assets)|googletagmanager|google-analytics|gptengineer|cdn\.gpteng|lovable\.(js|dev)|cloudflareinsights/i
const MAX_SAYFA = 40, MAX_DOSYA = 40 * 1024 * 1024
const coz = new TextDecoder()
// Tırnaklı url(...) bir bütün okunur: içinde yine url( geçen data:image/svg+xml bozulmasın
const RE_URL = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]+))\s*\)/g
const urlDegis = (s: string, f: (u: string) => string | null | undefined) => s.replace(RE_URL, (t, a, b, c) => { const r = f(a ?? b ?? c ?? ''); return r ? `url("${r}")` : t })
const urller = (s: string) => [...s.matchAll(RE_URL)].map((m) => m[1] ?? m[2] ?? m[3] ?? '').filter((u) => u && !/^(data:|#|%23|blob:)/i.test(u))

function b64(u: Uint8Array) {
  let s = ''
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000))
  return btoa(s)
}
const tur = (d: Dosya) => (d.type || 'application/octet-stream').split(';')[0].trim()
const kacir = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

async function havuz<T>(isler: T[], n: number, f: (x: T) => Promise<void>) {
  const q = [...isler]
  await Promise.all(Array.from({ length: n }, async () => { for (let x = q.shift(); x !== undefined; x = q.shift()) await f(x) }))
}

export async function paketle(o: Istek): Promise<Sonuc> {
  const kok = new URL(o.kaynak).origin, vitrin = new URL(o.gorunen).origin
  const kaynaklar = [...new Set([kok, vitrin])]
  const eksik = new Set<string>()
  const bellek = new Map<string, Promise<Dosya | null>>()
  const ilerle = o.ilerle ?? (() => {})

  const ic = (u: URL) => kaynaklar.includes(u.origin)
  const gercek = (u: URL) => (ic(u) ? kok + u.pathname + u.search : u.href.split('#')[0])
  const anahtar = (u: URL) => (ic(u) ? u.pathname + u.search : u.href.split('#')[0])
  const al = (u: URL): Promise<Dosya | null> => {
    const k = gercek(u)
    let p = bellek.get(k)
    if (!p) {
      p = o.getir(k).then((d) => (d.ok && d.buf.length < MAX_DOSYA ? d : null), () => null)
      bellek.set(k, p)
    }
    return p
  }

  // --- Gömülü dosyalar
  const veri: [string, string][] = []
  const dizin: Record<string, number> = {}
  const ekle = (type: string, body: string) => veri.push([type, body]) - 1
  const metin = (type: string, s: string) => ekle(type, b64(new TextEncoder().encode(s)))

  const cssBellek = new Map<string, Promise<string | null>>()
  // Türkçe için gereksiz alfabeleri (Kiril, Yunan, Vietnam) at: dosya küçülsün
  const latin = (blok: string) => {
    const m = /unicode-range:\s*([^;}]+)/i.exec(blok)
    return !m || /U\+0{0,4}-|U\+0?100-|U\+0000|U\+20,|U\+2[0-9a-f]-/i.test(m[1])
  }
  async function css(text: string, base: URL, zorunlu = true): Promise<string> {
    text = text.replace(/@font-face\s*{[^}]*}/gi, (b) => (latin(b) ? b : ''))
    for (const m of [...text.matchAll(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?([^;]*);/gi)]) {
      const u = new URL(m[1], base), icerik = await stil(u)
      if (icerik == null) eksik.add(u.href)
      const kosul = m[2].trim()
      text = text.replace(m[0], () => (icerik == null ? '' : kosul && !/layer|supports/.test(kosul) ? `@media ${kosul}{${icerik}}` : icerik))
    }
    const adresler = new Map<string, string>()
    for (const a of urller(text)) adresler.set(a, '')
    await havuz([...adresler.keys()], 6, async (a) => {
      const u = new URL(a, base), d = await al(u)
      if (d) adresler.set(a, `data:${tur(d)};base64,${b64(d.buf)}`)
      else if (zorunlu) eksik.add(u.href)
    })
    return urlDegis(text, (a) => adresler.get(a))
  }
  function stil(u: URL) {
    let p = cssBellek.get(gercek(u))
    if (!p) { p = al(u).then((d) => (d ? css(coz.decode(d.buf), new URL(d.url || gercek(u))) : null)); cssBellek.set(gercek(u), p) }
    return p
  }
  const bekleyen = new Map<string, Promise<number | null>>()
  function varlik(u: URL, zorunlu = true): Promise<number | null> {
    const k = anahtar(u)
    let p = bekleyen.get(k)
    if (!p) {
      p = (async () => {
        if (/\.css(\?|$)/.test(u.pathname) || u.hostname === 'fonts.googleapis.com') {
          const c = await stil(u)
          return c == null ? null : metin('text/css', c)
        }
        const d = await al(u)
        // Tek sayfalık sitelerde olmayan dosya için ana sayfa döner; onu resim sanma
        if (!d || (/text\/html/.test(d.type) && !/\.html?$/.test(u.pathname))) return null
        return ekle(tur(d), b64(d.buf))
      })()
      bekleyen.set(k, p)
      p.then((i) => { if (i != null) dizin[k] = i })
    }
    return p.then((i) => { if (i == null && zorunlu) eksik.add(u.href); return i })
  }
  const adresYap = (s: string | null | undefined, base: string) => {
    if (!s || /^(data:|blob:|#|javascript:|about:)/i.test(s)) return null
    try { const u = new URL(s, base); return /^https?:$/.test(u.protocol) ? u : null } catch { return null }
  }
  const enBuyuk = (srcset: string) => srcset.split(/,\s+/).map((p) => p.trim().split(/\s+/)).sort((a, b) => (parseFloat(b[1]) || 1) - (parseFloat(a[1]) || 1))[0]?.[0]

  // --- 1. Sayfalar: ana sayfa ve ondan ulaşılan bütün iç sayfalar
  ilerle('Sayfalar okunuyor', 0.05)
  const ana = await al(new URL('/', kok))
  if (!ana || !/html/.test(ana.type)) throw new Error('Site açılmadı. Yayında olduğuna bak.')
  const sayfalar = new Map<string, { doc: Document; ham: string }>()
  const parse = (d: Dosya) => { const ham = coz.decode(d.buf); return { ham, doc: new DOMParser().parseFromString(ham, 'text/html') } }
  sayfalar.set('/', parse(ana))
  const sira: string[] = [], gorulen = new Set(['/'])
  const linkler = (doc: Document, yol: string) => doc.querySelectorAll('a[href]').forEach((a) => {
    const u = adresYap(a.getAttribute('href'), kok + yol)
    if (!u || !ic(u) || gorulen.has(u.pathname) || /\.[a-z0-9]{2,5}$/i.test(u.pathname)) return
    gorulen.add(u.pathname); sira.push(u.pathname)
  })
  linkler(sayfalar.get('/')!.doc, '/')
  while (sira.length && sayfalar.size < MAX_SAYFA) {
    await havuz(sira.splice(0, Math.min(6, MAX_SAYFA - sayfalar.size)), 6, async (yol) => {
      const d = await al(new URL(yol, kok))
      if (!d || !/html/.test(d.type)) return
      const s = parse(d)
      sayfalar.set(yol, s); linkler(s.doc, yol)
    })
  }

  // --- 2. Kod: bütün parçalar tek betikte
  ilerle('Kodlar birleştiriliyor', 0.25)
  const doc = sayfalar.get('/')!.doc
  const moduller = [...doc.querySelectorAll('script[type="module"]')]
  let giris = ''
  for (const s of moduller) {
    const u = adresYap(s.getAttribute('src'), kok + '/')
    if (u ? ic(u) && !IZLEYICI.test(u.href) : !IZLEYICI.test(s.textContent ?? '')) giris += u ? `import ${JSON.stringify(gercek(u))};\n` : `${s.textContent}\n`
    s.remove()
  }
  let js = ''
  if (giris.trim()) {
    const yolu = (u: URL) => (ic(u) ? u.pathname + u.search : u.href) // sitenin kurulduğu adres dosyada görünmesin
    const ag: Plugin = {
      name: 'ag',
      setup(b) {
        b.onResolve({ filter: /.*/ }, (a) => (a.kind === 'entry-point' ? { path: a.path, namespace: 'giris' } : { path: yolu(new URL(a.path, a.namespace === 'ag' ? new URL(a.importer, kok + '/') : kok + '/')), namespace: 'ag' }))
        b.onLoad({ filter: /.*/, namespace: 'giris' }, () => ({ contents: giris, loader: 'js' }))
        b.onLoad({ filter: /.*/, namespace: 'ag' }, async (a) => {
          const d = await al(new URL(a.path, kok + '/'))
          if (!d || /text\/html/.test(d.type)) { eksik.add(a.path); return { contents: '', loader: 'js' } }
          return { contents: coz.decode(d.buf), loader: /json/.test(d.type) ? 'json' : 'js' }
        })
      },
    }
    const r = await o.esbuild.build({
      entryPoints: ['giris'], bundle: true, write: false, format: 'iife', target: 'es2022', charset: 'utf8', legalComments: 'none',
      minifyWhitespace: true, logLevel: 'silent', plugins: [ag],
      define: {
        window: '__PBW', self: '__PBW', globalThis: '__PBW', location: '__PBW.location', history: '__PBW.history',
        'document.location': '__PBW.location', 'document.defaultView': '__PBW',
        localStorage: '__PBW.localStorage', sessionStorage: '__PBW.sessionStorage', 'import.meta.url': '__PBU',
      },
      banner: { js: `var __PBU=${JSON.stringify(vitrin + '/assets/index.js')};` },
    })
    js = r.outputFiles![0].text.replaceAll(kok, vitrin)
  }

  // --- 3. Sayfaların kullandığı her dosya
  ilerle('Fotoğraflar ve yazı tipleri indiriliyor', 0.45)
  const lazim = new Map<string, { u: URL; zorunlu: boolean }>()
  const iste = (s: string | null | undefined, base: string, zorunlu = true) => {
    const u = adresYap(s, base)
    if (!u || IZLEYICI.test(u.href)) return
    const k = anahtar(u), v = lazim.get(k)
    if (v) v.zorunlu ||= zorunlu
    else lazim.set(k, { u, zorunlu })
  }
  const tara = (s: string) => {
    for (const m of s.matchAll(RE_DIZGI)) if (!m[1].includes('${')) iste(m[1].startsWith('assets/') ? '/' + m[1] : m[1], kok + '/', false)
    for (const m of s.matchAll(RE_CDN)) iste(m[1].replace(/&amp;/g, '&'), kok + '/', false)
  }
  for (const [yol, s] of sayfalar) {
    const taban = kok + yol
    s.doc.querySelectorAll('img').forEach((i) => iste(i.getAttribute('src') || enBuyuk(i.getAttribute('srcset') ?? ''), taban))
    s.doc.querySelectorAll('source').forEach((i) => iste(i.getAttribute('src') || enBuyuk(i.getAttribute('srcset') ?? ''), taban))
    s.doc.querySelectorAll('video,audio').forEach((i) => { iste(i.getAttribute('src'), taban); iste(i.getAttribute('poster'), taban) })
    s.doc.querySelectorAll('link[rel~="icon"],link[rel="stylesheet"]').forEach((i) => iste(i.getAttribute('href'), taban))
    s.doc.querySelectorAll('[style*="url("]').forEach((e) => urller(e.getAttribute('style') ?? '').forEach((a) => iste(a, taban)))
    tara(s.ham.replace(/<meta[^>]*>/gi, '')) // paylaşım resmi sayfada görünmez
  }
  tara(js)
  let biten = 0
  await havuz([...lazim.values()], 6, async ({ u, zorunlu }) => {
    await varlik(u, zorunlu)
    ilerle('Fotoğraflar ve yazı tipleri indiriliyor', 0.45 + 0.45 * (++biten / lazim.size))
  })

  // --- 4. Harita ve internet isteyen diğer çerçeveler
  ilerle('Dosya hazırlanıyor', 0.95)
  const cerceve = (ic: string, stil = '') => `<!doctype html><html lang="tr"><meta charset="utf-8"><style>*{margin:0;box-sizing:border-box}html,body{height:100%}body{font:15px/1.45 -apple-system,system-ui,sans-serif;color:#1f2328;background:#eceae6;position:relative;overflow:hidden}${stil}</style>${ic}</html>`
  const cerceveAdres = [...sayfalar.values()].flatMap((s) => [...s.doc.querySelectorAll('iframe')].map((f) => f.getAttribute('src') ?? '')).find((s) => RE_HARITA.test(s))
    ?? js.match(/https:\/\/(?:www\.google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)[^"'`\s]*(?:output=embed|\/embed)[^"'`\s]*/)?.[0]
  const h = cerceveAdres && o.harita ? await o.harita(cerceveAdres).catch(() => null) : null
  const haritaNo = metin('text/html;charset=utf-8', cerceve(
    `<body>${h ? `<div class="h"></div>${h.isaret ? `<div class="${h.isaret}"></div>` : ''}` : ''}<div class="k${h ? '' : ' orta'}"><b>${kacir(o.ad)}</b>${o.adres ? `<span>${kacir(o.adres)}</span>` : ''}</div>${h ? '<div class="c">OpenFreeMap © OpenMapTiles, veri © OpenStreetMap katkıcıları</div>' : ''}</body>`,
    `${h ? `.h{position:absolute;inset:0;background:url("${h.dataUrl}") center/cover}` : ''}.k{position:absolute;left:12px;top:12px;max-width:min(300px,calc(100% - 24px));background:#fff;border-radius:10px;padding:12px 14px;box-shadow:0 2px 10px rgba(0,0,0,.14)}.k b,.k span{display:block}.k span{margin-top:3px;font-size:13px;color:#57606a}.orta{left:50%;top:50%;transform:translate(-50%,-50%);text-align:center}.nokta{position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-32px 0 0 -13px;background:#d93025;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 1px 4px rgba(0,0,0,.35)}.nokta:after{content:"";position:absolute;inset:8px;border-radius:50%;background:#fff}.alan{position:absolute;left:50%;top:50%;width:150px;height:150px;margin:-75px 0 0 -75px;border-radius:50%;background:rgba(217,48,37,.16);border:2px solid rgba(217,48,37,.55)}.c{position:absolute;right:0;bottom:0;background:rgba(255,255,255,.85);font-size:10.5px;padding:2px 6px;color:#444}`))
  const baskaNo = metin('text/html;charset=utf-8', cerceve('<body style="display:grid;place-items:center;color:#57606a">Bu bölüm internet açıkken görünür.</body>'))

  // --- 5. Ana sayfayı gömülü dosyalara bağla
  const yer = (s: string | null | undefined) => { const u = adresYap(s, kok + '/'); const i = u ? dizin[anahtar(u)] : undefined; return i == null ? null : `__PBA_${i}__` }
  doc.querySelectorAll('link[rel="preconnect"],link[rel="dns-prefetch"],link[rel="modulepreload"],link[rel="preload"],link[rel="prefetch"],link[rel="manifest"],base').forEach((e) => e.remove())
  for (const s of [...doc.querySelectorAll('script[src]')]) {
    const u = adresYap(s.getAttribute('src'), kok + '/')
    const d = u && ic(u) && !IZLEYICI.test(u.href) ? await al(u) : null
    if (d && /javascript/.test(d.type)) { s.removeAttribute('src'); s.textContent = coz.decode(d.buf).replace(/<\/script/gi, '<\\/script') } else s.remove()
  }
  doc.querySelectorAll('script:not([src])').forEach((s) => { if (IZLEYICI.test(s.textContent ?? '') && !/\$_TSR/.test(s.textContent ?? '')) s.remove() })
  doc.querySelectorAll('img,source,video,audio').forEach((e) => {
    const p = yer(e.getAttribute('src') || enBuyuk(e.getAttribute('srcset') ?? ''))
    const srcsetli = e.tagName === 'SOURCE' && e.hasAttribute('srcset')
    e.removeAttribute('srcset')
    if (p) e.setAttribute(srcsetli ? 'srcset' : 'src', p)
    const a = yer(e.getAttribute('poster'))
    if (a) e.setAttribute('poster', a)
  })
  doc.querySelectorAll('link[rel="stylesheet"],link[rel~="icon"]').forEach((e) => { const p = yer(e.getAttribute('href')); if (p) e.setAttribute('href', p); else e.remove() })
  doc.querySelectorAll('[style*="url("]').forEach((e) => e.setAttribute('style', urlDegis(e.getAttribute('style')!, yer)))
  for (const s of doc.querySelectorAll('style')) s.textContent = await css(s.textContent ?? '', new URL(kok + '/'))
  doc.querySelectorAll('iframe').forEach((f) => {
    const src = f.getAttribute('src') ?? ''
    f.setAttribute('src', `__PBA_${RE_HARITA.test(src) ? haritaNo : baskaNo}__`)
  })
  const bas = doc.createElement('script')
  bas.textContent = '__PBS()'
  doc.head.prepend(bas)
  let sayfa = '<!DOCTYPE html>' + doc.documentElement.outerHTML
  const son = sayfa.lastIndexOf('</body>')
  if (js) sayfa = sayfa.slice(0, son) + '<script>document.currentScript.remove();' + js.replace(/<\/script/gi, '<\\/script') + '</script>' + sayfa.slice(son)

  sayfa = sayfa.replaceAll(kok, vitrin)
  const P = { o: vitrin, n: new URL(vitrin).hostname, s: [vitrin], a: dizin, d: veri, m: haritaNo, x: baskaNo, h: sayfa }
  const govde = JSON.stringify(P).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
  const html = `<!DOCTYPE html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${kacir(o.ad)}</title></head>
<body><noscript>Bu dosyayı Chrome ya da Safari ile aç.</noscript><script>window.__PB=${govde}</script><script>${calisma.replace(/<\/script/gi, '<\\/script')}</script></body></html>`
  ilerle('Bitti', 1)
  return { html, boyut: new Blob([html]).size, eksik: [...eksik], sayfa: sayfalar.size, dosya: veri.length, harita: !cerceveAdres ? 'yok' : h ? 'foto' : 'adres' }
}
