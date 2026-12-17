// parobita-demo: <slug>.parobita.agency -> yayınlanmış site (önce SITES, yoksa Supabase demo_sites.live_url)
// Sadece wildcard (*.parobita.agency, proxied) kaydına düşen istekleri karşılar;
// açık kaydı olan eski siteler (optiklenti vb.) DNS-only olduğu için buraya hiç gelmez.
// Barındırıcının yayına eklediği izler (izleme script'i, ekran görüntülü og:image, kendi
// adresi, çerezi ve başlıkları) ziyaretçiye gitmeden burada silinir.
const SB = 'https://lzxkowlecpiwvbwrjqxs.supabase.co/rest/v1/rpc/demo_target';
const KEY = 'sb_publishable_-cMxpW6ET4taE0in1oE7iw_sDDVtR4m';

// CRM'de lead kaydı tek site tutuyor; aynı müşterinin birden çok sitesi burada durur.
const SITES = {
  cetinkaya: 'https://cetinkayasanat.lovable.app',
  cetinkayagaleri: 'https://cetinkaya-galeri.lovable.app',
  cetinkayacerceve: 'https://cetinkaya-cerceve.lovable.app',
};

async function target(slug, ctx) {
  if (Object.hasOwn(SITES, slug)) return SITES[slug];
  const cache = caches.default;
  const ck = new Request('https://demo-target.internal/' + slug);
  const hit = await cache.match(ck);
  if (hit) return (await hit.text()) || null;
  const r = await fetch(SB, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ s: slug }),
  });
  const v = r.ok ? await r.json() : null;
  const url = typeof v === 'string' && v ? v.replace(/\/+$/, '') : '';
  ctx.waitUntil(cache.put(ck, new Response(url, { headers: { 'Cache-Control': `max-age=${url ? 300 : 30}` } })));
  return url || null;
}

const notFound = (status = 404) => new Response(
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Parobita</title>' +
  '<body style="font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0;color:#334">' +
  '<p>Bu sayfa henüz hazır değil.</p></body>',
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });

const TRACKER = /^\/(__l5e\/(events|trackevents)|~flock|~api\/analytics)/;
const HOST_IMAGE = /\/lovp_|lovable\.(dev|app)|gpt-?engineer/i;

function clean(res, from, to) {
  const own = (attr) => ({
    element(e) {
      const v = e.getAttribute(attr);
      if (v && v.includes(from)) e.setAttribute(attr, v.replaceAll(from, to));
    },
  });
  return new HTMLRewriter()
    .on('script[src]', { element(e) { if (TRACKER.test(e.getAttribute('src'))) e.remove(); } })
    .on('#lovable-badge, #lovable-badge-root', { element(e) { e.remove(); } })
    .on('meta[name="generator"]', { element(e) { e.remove(); } })
    .on('meta[content]', {
      element(e) {
        const key = e.getAttribute('property') || e.getAttribute('name') || '';
        if (/^(og|twitter):image/.test(key) && HOST_IMAGE.test(e.getAttribute('content'))) e.remove();
        else own('content').element(e);
      },
    })
    .on('link[href]', own('href'))
    .on('a[href]', own('href'))
    .transform(res);
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const slug = url.hostname.split('.')[0].toLowerCase();
    if (!/^[a-z0-9-]{2,63}$/.test(slug)) return notFound();
    const base = await target(slug, ctx);
    if (!base) return notFound();
    if (TRACKER.test(url.pathname)) return new Response(null, { status: 404 });
    const from = new URL(base).origin;
    const up = new URL(url.pathname + url.search, base);
    const res = await fetch(new Request(up, req), { redirect: 'manual' });
    const h = new Headers(res.headers);
    const loc = h.get('location');
    if (loc) h.set('location', loc.replace(from, url.origin));
    for (const k of ['x-robots-tag', 'x-deployment-id', 'nel', 'report-to']) h.delete(k);
    const cookies = h.getSetCookie().filter((c) => !/domain=\.?lovable\.app/i.test(c));
    h.delete('set-cookie');
    for (const c of cookies) h.append('set-cookie', c);
    const html = (h.get('content-type') || '').includes('text/html');
    // Yayında olmayan site ya da barındırıcı hatası kendi markalı sayfasını döner; onun yerine bizimki.
    if (html && res.status >= 400 && /lovable/i.test(await res.clone().text())) return notFound(res.status);
    const out = new Response(res.body, { status: res.status, headers: h });
    return html ? clean(out, from, url.origin) : out;
  },
};
