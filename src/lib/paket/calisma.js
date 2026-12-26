/* İnternetsiz demo dosyasının içine gömülür (metin olarak, bkz. paket.ts). İndirilen sayfa file:// adresinden
   açıldığı için sitenin yönlendiricisi gerçek adresi göremez: burada sahte bir adres ve geçmiş veriyoruz.
   Site kodundaki window/location/history sözcükleri paketlenirken __PBW'ye çevrilir. */
(function () {
  var P = window.__PB, real = window
  var urls = P.d.map(function (x) {
    var s = atob(x[1]), n = s.length, b = new Uint8Array(n)
    for (var i = 0; i < n; i++) b[i] = s.charCodeAt(i)
    return URL.createObjectURL(new Blob([b], { type: x[0] }))
  })
  P.d = null
  var NOOP = 'data:text/javascript,'

  // ---- Dosya adresi -> gömülü kopya
  var strip = function (u) { return u.split('#')[0] }
  function map(u, tag) {
    if (typeof u !== 'string') { if (u == null) return u; u = String(u) }
    if (!u || /^(blob:|data:|#|about:|javascript:)/i.test(u)) return u
    var abs
    try { abs = strip(new URL(u.replace(/^file:\/\//, ''), P.o + cur.pathname).href) } catch (e) { return u }
    if (tag === 'IFRAME') return /(google\.[a-z.]+\/maps|maps\.google\.)/.test(abs) ? urls[P.m] : (abs.indexOf(P.o) === 0 ? u : urls[P.x])
    for (var i = 0; i < P.s.length; i++) if (abs.indexOf(P.s[i] + '/') === 0) { abs = abs.slice(P.s[i].length); break }
    var k = P.a[abs]
    if (k == null) k = P.a[abs.split('?')[0]]
    if (k != null) return urls[k]
    if (tag === 'SCRIPT' && abs[0] === '/') return NOOP
    if (tag === 'LINK' && /\.(m?js)(\?|$)/.test(abs)) return NOOP
    return u
  }
  function mapSet(v) { // srcset: en büyük aday
    var best = '', w = -1
    String(v).split(/,\s+/).forEach(function (p) { var q = p.trim().split(/\s+/); var n = parseFloat(q[1]) || 1; if (n > w && map(q[0]) !== q[0]) { w = n; best = map(q[0]) } })
    return best || v
  }
  function mapCss(v) { return String(v).replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]+))\s*\)/g, function (m, a, b, c) { var u = a || b || c, r = map(u); return r === u ? m : 'url("' + r + '")' }) }

  // ---- Sahte adres
  var cur = new URL(P.o + '/'), state = null
  var loc = {
    assign: function (u) { go(u) }, replace: function (u) { go(u, true) }, reload: function () { real.location.reload() },
    toString: function () { return cur.href }, ancestorOrigins: { length: 0 },
  }
  ;['href', 'pathname', 'search', 'hash'].forEach(function (k) {
    Object.defineProperty(loc, k, { enumerable: true, get: function () { return cur[k] }, set: function (v) { if (k === 'href') go(v); else { var n = new URL(cur.href); n[k] = v; go(n.href) } } })
  })
  ;['origin', 'host', 'hostname', 'protocol', 'port'].forEach(function (k) { Object.defineProperty(loc, k, { enumerable: true, get: function () { return cur[k] } }) })

  // Gerçek geçmişe sadece '#/yol' yazılır (file:// başka adrese izin vermez). O da olmazsa adres yazmadan, en son bellekte tutulur.
  var rh = real.history, yigin = [], yer = -1, bellekte = false
  function yaz(ad, s) {
    var st = { pb: 1, p: cur.pathname + cur.search + cur.hash, s: s }
    try { JSON.stringify(s); real.structuredClone && real.structuredClone(s) } catch (e) { st.s = null }
    if (ad === 'pushState') { yigin.length = yer + 1; yigin.push(st); yer++ } else yigin[Math.max(yer, 0)] = st
    if (yer < 0) yer = 0
    if (bellekte) return
    try { rh[ad](st, '', '#' + st.p) } catch (e) { try { rh[ad](st, '') } catch (e2) { bellekte = true } }
  }
  function oku(st) { try { cur = new URL(st.p, P.o) } catch (x) { /* */ } state = st.s }
  function git(n) {
    if (!bellekte) return rh.go(n)
    var i = yer + n
    if (!n || i < 0 || i >= yigin.length) return
    yer = i; oku(yigin[i]); setTimeout(function () { real.dispatchEvent(new PopStateEvent('popstate', { state: state })) }, 0)
  }
  var hist = {
    pushState: function (s, t, u) { state = s; if (u != null) cur = new URL(u, cur.href); yaz('pushState', s) },
    replaceState: function (s, t, u) { state = s; if (u != null) cur = new URL(u, cur.href); yaz('replaceState', s) },
    go: git, back: function () { git(-1) }, forward: function () { git(1) },
  }
  var push0 = hist.pushState, replace0 = hist.replaceState // yönlendirici bunların üstüne kendi sürümünü yazar
  Object.defineProperty(hist, 'state', { get: function () { return state } })
  Object.defineProperty(hist, 'length', { get: function () { return rh.length } })
  Object.defineProperty(hist, 'scrollRestoration', { get: function () { return rh.scrollRestoration }, set: function (v) { rh.scrollRestoration = v } })

  function internal(u) { return u.origin === cur.origin || P.s.indexOf(u.origin) >= 0 }
  function toId(h) {
    var id = decodeURIComponent(String(h).replace(/^#/, ''))
    if (!id || id === 'top') { real.scrollTo({ top: 0, behavior: 'smooth' }); return }
    var el = document.getElementById(id) || document.getElementsByName(id)[0]
    if (el) el.scrollIntoView()
  }
  // Sitenin kendi yönlendiricisinden geçmeyen gezinme: adresi değiştir, yönlendiriciye popstate ile haber ver
  function go(u, rep) {
    var n
    try { n = new URL(u, cur.href) } catch (e) { return }
    if (!internal(n)) { if (/^https?:$/.test(n.protocol)) real.open(n.href, '_blank'); else real.location.href = n.href; return }
    var samePage = n.pathname === cur.pathname && n.search === cur.search;
    (rep ? replace0 : push0)(samePage ? state : null, '', n.pathname + n.search + n.hash)
    if (!samePage) { real.dispatchEvent(new PopStateEvent('popstate', { state: state })); if (!n.hash) real.scrollTo(0, 0) }
    if (n.hash) setTimeout(function () { toId(n.hash) }, samePage ? 0 : 60)
  }

  // ---- Depo: file:// üstünde bütün demolar aynı depoyu paylaşır, adları ayır
  function store(name) {
    var pre = 'pb:' + P.n + ':', s = null, mem = {}
    try { s = real[name]; s.setItem('pb:t', '1'); s.removeItem('pb:t') } catch (e) { s = null }
    var keys = function () { if (!s) return Object.keys(mem); var r = []; for (var i = 0; i < s.length; i++) if (s.key(i).indexOf(pre) === 0) r.push(s.key(i).slice(pre.length)); return r }
    return {
      getItem: function (k) { if (s) return s.getItem(pre + k); return k in mem ? mem[k] : null },
      setItem: function (k, v) { if (s) s.setItem(pre + k, String(v)); else mem[k] = String(v) },
      removeItem: function (k) { if (s) s.removeItem(pre + k); else delete mem[k] },
      clear: function () { keys().forEach(this.removeItem, this) },
      key: function (i) { var k = keys()[i]; return k == null ? null : k },
      get length() { return keys().length },
    }
  }

  // ---- window vekili
  var own = { location: loc, history: hist, localStorage: store('localStorage'), sessionStorage: store('sessionStorage') }
  var bound = new Map(), W
  W = new Proxy({}, {
    get: function (t, k) {
      if (typeof k === 'string' && own.hasOwnProperty(k)) return own[k]
      if (k === 'window' || k === 'self' || k === 'globalThis' || k === 'top' || k === 'parent' || k === 'frames') return W
      var v = real[k]
      if (typeof v === 'function' && !Object.prototype.hasOwnProperty.call(v, 'prototype')) {
        var b = bound.get(v)
        if (!b) { b = v.bind(real); bound.set(v, b) }
        return b
      }
      return v
    },
    set: function (t, k, v) { if (k === 'location') go(v); else real[k] = v; return true },
    has: function (t, k) { return k in own || k in real },
    deleteProperty: function (t, k) { return delete real[k] },
    defineProperty: function (t, k, d) { Object.defineProperty(real, k, d); return Reflect.defineProperty(t, k, Object.assign({}, d, { configurable: true })) },
    ownKeys: function () { return [] },
    getPrototypeOf: function () { return Object.getPrototypeOf(real) },
  })
  real.__PBW = W

  // ---- Sonradan eklenen resim, stil, harita: hepsi gömülü kopyadan
  function hook() {
    var SA = Element.prototype.setAttribute
    Element.prototype.setAttribute = function (n, v) {
      var k = String(n).toLowerCase(), t = this.tagName
      if (k === 'src' || k === 'poster' || (k === 'href' && t === 'LINK')) { if (k === 'src' && t === 'IMG') this.removeAttribute('srcset'); v = map(v, t) }
      else if (k === 'srcset' || k === 'imagesrcset') { if (t === 'IMG') return; v = mapSet(v) }
      else if (k === 'style' && /url\(/.test(v)) v = mapCss(v)
      return SA.call(this, n, v)
    }
    var wrap = function (C, p, f) {
      var o = C && C.prototype, d = o && Object.getOwnPropertyDescriptor(o, p)
      if (!d || !d.set) return
      Object.defineProperty(o, p, { configurable: true, enumerable: d.enumerable, get: d.get, set: function (v) { var r = f(v, this.tagName, this); if (r !== undefined) d.set.call(this, r) } })
    }
    wrap(real.HTMLImageElement, 'src', map); wrap(real.HTMLImageElement, 'srcset', function () { return undefined })
    wrap(real.HTMLSourceElement, 'src', map); wrap(real.HTMLSourceElement, 'srcset', mapSet)
    wrap(real.HTMLMediaElement, 'src', map); wrap(real.HTMLVideoElement, 'poster', map)
    wrap(real.HTMLIFrameElement, 'src', map); wrap(real.HTMLScriptElement, 'src', map); wrap(real.HTMLLinkElement, 'href', map)
    var style = function (el) { var s = el.getAttribute && el.getAttribute('style'); if (s && s.indexOf('url(') >= 0) { var r = mapCss(s); if (r !== s) SA.call(el, 'style', r) } }
    new MutationObserver(function (ms) {
      ms.forEach(function (m) {
        if (m.type === 'attributes') return style(m.target)
        m.addedNodes.forEach(function (n) {
          if (n.nodeType !== 1) return
          var all = [n].concat([].slice.call(n.querySelectorAll('img,source,video,iframe,[style*="url("]')))
          all.forEach(function (e) {
            style(e)
            if (!/^(IMG|SOURCE|VIDEO|IFRAME)$/.test(e.tagName)) return
            var s = e.getAttribute('src'), r = s && map(s, e.tagName)
            if (s && r !== s) { e.removeAttribute('srcset'); SA.call(e, 'src', r) }
          })
        })
      })
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] })
    var F = real.fetch
    if (F) real.fetch = function (u, o) { var s = typeof u === 'string' ? u : u && u.href; var r = s && map(s); return r && r !== s ? F.call(real, r) : F.call(real, u, o) }
  }

  // ---- Bağlantılar
  function links() {
    real.addEventListener('popstate', function (e) {
      var st = e.state
      if (st && st.pb) { oku(st); return }
      if (!e.isTrusted) return // kendi gönderdiğimiz
      var h = real.location.hash.slice(1)
      oku({ p: h && h[0] === '/' ? h : '/', s: null })
    }, true)
    real.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button) return
      var a = e.target && e.target.closest && e.target.closest('a[href]')
      if (!a) return
      var raw = a.getAttribute('href').replace(/^file:\/\//, '')
      if (raw[0] === '#') { e.preventDefault(); push0(state, '', cur.pathname + cur.search + (raw === '#' ? '' : raw)); toId(raw); return }
      var n
      try { n = new URL(raw, cur.href) } catch (x) { return }
      if (!/^https?:$/.test(n.protocol)) return
      if (internal(n)) { e.preventDefault(); go(n.href) } else a.target = '_blank' // demo sekmesi kaybolmasın
    })
    real.addEventListener('submit', function (e) { if (!e.defaultPrevented) e.preventDefault() })
  }

  real.__PBS = function () { // yazılan sayfanın ilk satırı
    document.currentScript.remove()
    hook(); links()
    yaz('replaceState', null)
  }

  function start() {
    var h = P.h.replace(/__PBA_(\d+)__/g, function (m, i) { return urls[+i] })
    P.h = null
    document.open(); document.write(h); document.close()
  }
  // Ayrıştırıcı bitmeden document.open etkisizdir
  if (document.readyState === 'complete') setTimeout(start, 0)
  else real.addEventListener('load', function () { setTimeout(start, 0) })
})()
