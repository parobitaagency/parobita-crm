// parobita-demo: <slug>.parobita.agency -> yayınlanmış Lovable demo sitesi (Supabase demo_sites.live_url)
// Sadece wildcard (*.parobita.agency, proxied) kaydına düşen istekleri karşılar;
// açık kaydı olan eski siteler (optiklenti vb.) DNS-only olduğu için buraya hiç gelmez.
const SB = 'https://lzxkowlecpiwvbwrjqxs.supabase.co/rest/v1/rpc/demo_target';
const KEY = 'sb_publishable_-cMxpW6ET4taE0in1oE7iw_sDDVtR4m';

async function target(slug, ctx) {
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

const notFound = () => new Response(
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Parobita</title>' +
  '<body style="font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0;color:#334">' +
  '<p>Bu sayfa henüz hazır değil.</p></body>',
  { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } });

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const slug = url.hostname.split('.')[0].toLowerCase();
    if (!/^[a-z0-9-]{2,63}$/.test(slug)) return notFound();
    const base = await target(slug, ctx);
    if (!base) return notFound();
    const up = new URL(url.pathname + url.search, base);
    const res = await fetch(new Request(up, req), { redirect: 'manual' });
    const h = new Headers(res.headers);
    const loc = h.get('location');
    if (loc) h.set('location', loc.replace(new URL(base).origin, url.origin));
    h.delete('x-robots-tag');
    return new Response(res.body, { status: res.status, headers: h });
  },
};
