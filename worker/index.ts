// CRM'in tek sunucu parçası: /api/demo?u=<adres>. Demo sitesinin dosyalarını okuyup CRM sayfasına verir
// (tarayıcı başka sitenin dosyasını doğrudan okuyamaz). Sadece giriş yapmış ekip kullanabilir, hiçbir şey yazmaz.
interface Env { ASSETS: { fetch(r: Request): Promise<Response> } }

const SUPABASE = 'https://lzxkowlecpiwvbwrjqxs.supabase.co'
const ANAHTAR = 'sb_publishable_-cMxpW6ET4taE0in1oE7iw_sDDVtR4m'
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
const EN_BUYUK = 40 * 1024 * 1024
const TURLER = /^(text\/(html|css|javascript|plain)|application\/(javascript|x-javascript|json|manifest\+json|octet-stream|font|x-font|vnd\.ms-fontobject)|image\/|font\/|audio\/|video\/|model\/)/i

const girisler = new Map<string, number>()
async function girisli(req: Request) {
  const t = /^Bearer ([\w.-]{20,4000})$/.exec(req.headers.get('authorization') ?? '')?.[1]
  if (!t) return false
  if ((girisler.get(t) ?? 0) > Date.now()) return true
  const r = await fetch(SUPABASE + '/auth/v1/user', { headers: { apikey: ANAHTAR, authorization: 'Bearer ' + t } })
  if (!r.ok) return false
  if (girisler.size > 200) girisler.clear()
  girisler.set(t, Date.now() + 5 * 60_000)
  return true
}

export function uygunAdres(s: string | null): URL | null {
  let u: URL
  try { u = new URL(s ?? '') } catch { return null }
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return null
  // IP adresleri, tek kelimelik ve iç ağ adları yok
  if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname) || /\.(local|internal|localhost|workers\.dev)$/i.test(u.hostname)) return null
  return u
}

const hata = (status: number, m: string) => new Response(m, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } })

async function demo(req: Request, url: URL): Promise<Response> {
  if (req.method !== 'GET') return hata(405, 'Sadece okuma')
  if (!(await girisli(req))) return hata(401, 'Giriş gerekli')
  let u = uygunAdres(url.searchParams.get('u'))
  if (!u) return hata(400, 'Adres uygun değil')
  let r: Response | null = null
  for (let i = 0; i < 5; i++) {
    r = await fetch(u.href, { redirect: 'manual', headers: { 'user-agent': UA, accept: '*/*', 'accept-language': 'tr,en;q=0.8' } })
    const git = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null
    if (!git) break
    u = uygunAdres(new URL(git, u).href)
    if (!u) return hata(400, 'Yönlendirme uygun değil')
  }
  if (!r || (r.status >= 300 && r.status < 400)) return hata(502, 'Çok fazla yönlendirme')
  if (!r.ok) return hata(r.status === 404 ? 404 : 502, 'Site cevabı: ' + r.status)
  const tur = r.headers.get('content-type') ?? 'application/octet-stream'
  if (!TURLER.test(tur)) return hata(415, 'Bu tür alınmıyor')
  if (Number(r.headers.get('content-length') ?? 0) > EN_BUYUK) return hata(413, 'Dosya çok büyük')
  return new Response(r.body, {
    headers: { 'content-type': tur, 'x-son-adres': u.href, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "sandbox; default-src 'none'", 'content-disposition': 'attachment' },
  })
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    if (url.pathname === '/api/demo') {
      try { return await demo(req, url) } catch { return hata(502, 'Siteye ulaşılamadı') }
    }
    return env.ASSETS.fetch(req)
  },
}
