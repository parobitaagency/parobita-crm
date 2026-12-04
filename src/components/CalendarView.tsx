import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { fmtTime, supabase, type CalEvent, type Meeting } from '../lib/supabase'
import { useSession } from '../lib/session'
import EventPanel from './EventPanel'

// Google Takvim gibi: Gün / 3 Gün / Hafta / Ay. Parmakla sağa-sola sürükleyerek dönem değişir (parmağı takip eder),
// saatler dikey kayar, iki parmakla saat yüksekliği büyür/küçülür, boş yere dokununca o saate etkinlik açılır.

const SEL = '*, leads(business_name, phone, address, district, maps_url, lat, lng)'
type View = 'gun' | '3gun' | 'hafta' | 'ay'
const VIEWS: { v: View; l: string }[] = [{ v: 'gun', l: 'Gün' }, { v: '3gun', l: '3 Gün' }, { v: 'hafta', l: 'Hafta' }, { v: 'ay', l: 'Ay' }]
const NDAYS: Record<View, number> = { gun: 1, '3gun': 3, hafta: 7, ay: 0 }

const d0 = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const startOfWeek = (d: Date) => addDays(d0(d), -((d.getDay() + 6) % 7))
const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1)
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()
const store = { get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* yok */ } } }

// Toplantılar sayfası takvim aralığını bilmek için kullanıyor (eski API)
export const calRange = () => ({
  from: addDays(startOfWeek(new Date()), -35).toISOString().slice(0, 10),
  to: addDays(new Date(), 90).toISOString().slice(0, 10),
})

interface Item { key: string; start: Date; end: Date; title: string; sub?: string; tone: string; faded?: boolean; warn?: boolean; kind: 'meeting' | 'event'; ref: Meeting | CalEvent }

function layout(items: Item[]) {
  const sorted = [...items].sort((a, b) => a.start.getTime() - b.start.getTime())
  const out: (Item & { col: number; cols: number })[] = []
  let group: (Item & { col: number; cols: number })[] = []
  let groupEnd = 0
  const flush = () => { const n = Math.max(1, ...group.map((g) => g.col + 1)); group.forEach((g) => (g.cols = n)); out.push(...group); group = [] }
  for (const it of sorted) {
    if (group.length && it.start.getTime() >= groupEnd) flush()
    const used = new Set(group.filter((g) => g.end.getTime() > it.start.getTime()).map((g) => g.col))
    let col = 0; while (used.has(col)) col++
    group.push({ ...it, col, cols: 1 })
    groupEnd = Math.max(groupEnd, it.end.getTime())
  }
  if (group.length) flush()
  return out
}

export default function CalendarView({ onOpen }: { onOpen: (m: Meeting) => void }) {
  const { me, people } = useSession()
  const isPhone = typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches
  const [view, setViewS] = useState<View>(() => (store.get('pb-cal-view') as View) || (isPhone ? '3gun' : 'hafta'))
  const [anchor, setAnchor] = useState(() => d0(new Date()))
  const [hp, setHp] = useState(() => Number(store.get('pb-cal-hp')) || 52) // saat yüksekliği (px)
  const [meetings, setMeetings] = useState<Map<string, Meeting>>(new Map())
  const [events, setEvents] = useState<Map<string, CalEvent>>(new Map())
  const [edit, setEdit] = useState<CalEvent | null>(null)
  const [now, setNow] = useState(new Date())
  const root = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const tracks = useRef<HTMLDivElement[]>([])
  const moved = useRef(false)

  const setView = (v: View) => { setViewS(v); store.set('pb-cal-view', v) }
  const n = NDAYS[view]
  const base = view === 'ay' ? startOfMonth(anchor) : view === 'hafta' ? startOfWeek(anchor) : anchor
  const pageStart = useCallback((k: number) => (view === 'ay' ? addMonths(base, k) : addDays(base, k * n)), [view, base.getTime(), n]) // eslint-disable-line react-hooks/exhaustive-deps
  const shift = useCallback((k: number) => setAnchor(d0(pageStart(k))), [pageStart])

  // Görünen aralığın bir dönem öncesi ve sonrasını yükle (biriktirerek)
  useEffect(() => {
    const from = view === 'ay' ? addDays(startOfWeek(addMonths(base, -1)), 0) : pageStart(-1)
    const to = view === 'ay' ? addDays(addMonths(base, 2), 7) : addDays(pageStart(2), 0)
    const f = from.toISOString(), t = to.toISOString()
    supabase.from('meetings').select(SEL).neq('status', 'iptal').gte('scheduled_at', f).lt('scheduled_at', t)
      .then(({ data }) => setMeetings((m) => { const x = new Map(m); (data ?? []).forEach((r) => x.set((r as Meeting).id, r as Meeting)); return x }))
    supabase.from('events').select('*').gte('starts_at', f).lt('starts_at', t)
      .then(({ data }) => setEvents((m) => { const x = new Map(m); (data ?? []).forEach((r) => x.set((r as CalEvent).id, r as CalEvent)); return x }))
  }, [view, base.getTime()]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t) }, [])
  // İlk açılışta şu anın 1 saat öncesine kaydır
  useLayoutEffect(() => { body.current?.scrollTo({ top: Math.max(0, (new Date().getHours() - 1) * hp) }) }, [view]) // eslint-disable-line react-hooks/exhaustive-deps
  // Dönem değişince izi ortala (geçişsiz)
  useLayoutEffect(() => { tracks.current.forEach((t) => { if (t) { t.style.transition = 'none'; t.style.transform = 'translateX(-33.3333%)' } }) }, [view, base.getTime()])

  const toneOf = (uid: string | null) => { const i = people.findIndex((p) => p.id === uid); return i === 0 ? 'blue' : i === 1 ? 'purple' : 'gray' }
  const all: Item[] = useMemo(() => [
    ...[...meetings.values()].filter((m) => m.scheduled_at && m.status !== 'iptal').map((m) => {
      const s = new Date(m.scheduled_at!)
      return { key: 'm' + m.id, start: s, end: new Date(s.getTime() + (m.duration_min || 60) * 60000), title: (m.time_flex ? '🌤 ' : '') + (m.leads?.business_name ?? 'Toplantı'),
        sub: [m.leads?.district?.split(/[(/]/)[0].trim(), m.contact_name].filter(Boolean).join(' · ') || undefined, tone: toneOf(m.created_by), faded: m.status !== 'planli', warn: m.status === 'planli' && !(m.contact_name ?? '').trim() && !m.contact_unknown, kind: 'meeting' as const, ref: m }
    }),
    ...[...events.values()].map((e) => ({ key: 'e' + e.id, start: new Date(e.starts_at), end: new Date(e.ends_at), title: e.title || '(başlıksız)', sub: e.location ?? undefined,
      tone: toneOf(e.owner_id) + ' soft', kind: 'event' as const, ref: e })),
  ], [meetings, events, people]) // eslint-disable-line react-hooks/exhaustive-deps
  const itemsOn = (d: Date) => all.filter((it) => sameDay(it.start, d)).sort((a, b) => a.start.getTime() - b.start.getTime())

  const newAt = (d: Date, hours: number) => {
    const s = new Date(d); s.setHours(0, Math.round((hours * 60) / 15) * 15, 0, 0)
    setEdit({ id: crypto.randomUUID(), owner_id: me!.id, created_by: null, title: '', starts_at: s.toISOString(), ends_at: new Date(s.getTime() + 3600000).toISOString(), notes: null, location: null })
  }
  const open = (it: Item) => (it.kind === 'meeting' ? onOpen(it.ref as Meeting) : setEdit(it.ref as CalEvent))
  const goDay = (d: Date) => { setAnchor(d0(d)); setView('gun') }

  // ---- Dokunma: yatay sürükle (dönem), iki parmak (yakınlaştır) ----
  useEffect(() => {
    const el = root.current; if (!el) return
    let st: { x: number; y: number; t: number; lock: '' | 'h' | 'v'; dx: number } | null = null
    let pinch: { d: number; hp: number; mid: number; top: number } | null = null
    let liveHp = hp
    const setX = (px: number, anim: boolean) => tracks.current.forEach((t) => {
      if (!t) return
      t.style.transition = anim ? 'transform .32s cubic-bezier(.2,.9,.25,1)' : 'none'
      t.style.transform = `translateX(calc(-33.3333% + ${px}px))`
    })
    const dist = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY)
    const start = (e: TouchEvent) => {
      if ((e.target as HTMLElement).closest('.panel, .scrim, input, textarea, select, .cal-views')) return
      moved.current = false
      if (e.touches.length === 2 && view !== 'ay' && body.current) {
        const r = body.current.getBoundingClientRect()
        pinch = { d: dist(e), hp: liveHp, mid: (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top, top: body.current.scrollTop }
        st = null; return
      }
      st = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), lock: '', dx: 0 }
    }
    const move = (e: TouchEvent) => {
      if (pinch && e.touches.length === 2 && body.current) {
        e.preventDefault(); moved.current = true
        liveHp = Math.max(28, Math.min(140, pinch.hp * (dist(e) / pinch.d)))
        el.style.setProperty('--hp', liveHp + 'px')
        body.current.scrollTop = ((pinch.top + pinch.mid) / pinch.hp) * liveHp - pinch.mid
        return
      }
      if (!st) return
      const dx = e.touches[0].clientX - st.x, dy = e.touches[0].clientY - st.y
      if (!st.lock) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        st.lock = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v'
      }
      moved.current = true
      if (st.lock !== 'h') return
      e.preventDefault()
      st.dx = dx
      setX(dx, false)
    }
    const end = () => {
      if (pinch) { pinch = null; setHp(liveHp); store.set('pb-cal-hp', String(Math.round(liveHp))); return }
      if (!st) return
      const s = st; st = null
      if (s.lock !== 'h') return
      const w = el.querySelector('.cal-vp')?.clientWidth ?? el.clientWidth
      const v = Math.abs(s.dx) / Math.max(1, Date.now() - s.t)
      if (Math.abs(s.dx) > w * 0.18 || v > 0.4) {
        const dir = s.dx < 0 ? 1 : -1
        setX(-dir * w, true)
        setTimeout(() => shift(dir), 300)
      } else setX(0, true)
      setTimeout(() => { moved.current = false }, 50)
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end) }
  }, [view, hp, shift])

  // Masaüstü: trackpad ile yatay kaydırma da dönem değiştirir
  useEffect(() => {
    const el = root.current; if (!el) return
    let acc = 0, lock = 0
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
      e.preventDefault()
      if (Date.now() < lock) return
      acc += e.deltaX
      if (Math.abs(acc) > 120) { shift(acc > 0 ? 1 : -1); acc = 0; lock = Date.now() + 450 }
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [shift])

  const title = (() => {
    const s = pageStart(0)
    if (view === 'ay' || view === 'hafta') {
      const e = view === 'hafta' ? addDays(s, 6) : s
      return s.getMonth() === e.getMonth() ? s.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })
        : `${s.toLocaleDateString('tr-TR', { month: 'short' })} – ${e.toLocaleDateString('tr-TR', { month: 'short', year: 'numeric' })}`
    }
    return s.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })
  })()

  // ---- Zaman ızgarası sayfası ----
  const DayHeader = ({ d }: { d: Date }) => (
    <button className={'tg-dh' + (sameDay(d, now) ? ' today' : '')} onClick={() => view !== 'gun' && goDay(d)}>
      <span>{d.toLocaleDateString('tr-TR', { weekday: 'short' }).toUpperCase()}</span>
      <b>{d.getDate()}</b>
    </button>
  )
  const Column = ({ d }: { d: Date }) => (
    <div className={'tg-col' + (sameDay(d, now) ? ' today' : '')}
      onClick={(e) => { if (moved.current) return; const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect(); newAt(d, (e.clientY - r.top) / hp) }}>
      {layout(itemsOn(d)).map((it) => {
        const st = it.start.getHours() + it.start.getMinutes() / 60
        const dur = Math.max(0.42, (it.end.getTime() - it.start.getTime()) / 3600000)
        const hpx = dur * hp
        return (
          <div key={it.key} className={'tg-ev ' + it.tone + (it.faded ? ' done' : '')}
            style={{ top: `calc(var(--hp) * ${st})`, height: `calc(var(--hp) * ${dur} - 2px)`, left: `calc(${(it.col / it.cols) * 100}% + 2px)`, width: `calc(${100 / it.cols}% - 4px)` }}
            onClick={(e) => { e.stopPropagation(); if (!moved.current) open(it) }}>
            <div className="tg-ev-n">{it.warn ? '⚠️ ' : ''}{it.title}</div>
            {hpx > 34 && <div className="tg-ev-t">{fmtTime(it.start.toISOString())} – {fmtTime(it.end.toISOString())}</div>}
            {hpx > 52 && it.sub && <div className="tg-ev-t">{it.sub}</div>}
          </div>
        )
      })}
      {sameDay(d, now) && <div className="tg-now" style={{ top: `calc(var(--hp) * ${now.getHours() + now.getMinutes() / 60})` }} />}
    </div>
  )
  const daysOf = (k: number) => Array.from({ length: n }, (_, i) => addDays(pageStart(k), i))

  // ---- Ay sayfası ----
  const MonthPage = ({ k }: { k: number }) => {
    const m = pageStart(k)
    const first = startOfWeek(m)
    const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i))
    return (
      <div className="cal-page mo-grid">
        {cells.map((d) => {
          const its = itemsOn(d)
          return (
            <button key={d.toISOString()} className={'mo-cell' + (d.getMonth() !== m.getMonth() ? ' out' : '') + (sameDay(d, now) ? ' today' : '')}
              onClick={() => { if (!moved.current) goDay(d) }}>
              <b>{d.getDate()}</b>
              {its.slice(0, 3).map((it) => <span key={it.key} className={'mo-ev ' + it.tone}>{isPhone ? it.title : `${fmtTime(it.start.toISOString())} ${it.title}`}</span>)}
              {its.length > 3 && <span className="mo-more">+{its.length - 3}</span>}
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div className="cal-root" ref={root} style={{ ['--hp' as string]: hp + 'px' }}>
      <div className="cal-nav">
        <button className="btn" onClick={() => setAnchor(d0(new Date()))}>Bugün</button>
        <button className="icon-btn" onClick={() => shift(-1)} aria-label="Önceki">‹</button>
        <button className="icon-btn" onClick={() => shift(1)} aria-label="Sonraki">›</button>
        <span className="cal-title">{title}</span>
        <span className="spacer" />
        <button className="btn primary" onClick={() => newAt(view === 'ay' ? anchor : pageStart(0), Math.min(23, new Date().getHours() + 1))}>+ Yeni</button>
      </div>
      <div className="seg cal-views">
        {VIEWS.map((x) => <button key={x.v} className={view === x.v ? 'on' : ''} onClick={() => setView(x.v)}>{x.l}</button>)}
      </div>

      {view === 'ay' ? (
        <div className="tg mo">
          <div className="mo-wd">{['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map((w) => <span key={w}>{w}</span>)}</div>
          <div className="cal-vp">
            <div className="cal-track" ref={(r) => { tracks.current[0] = r! }}>
              {[-1, 0, 1].map((k) => <MonthPage key={k} k={k} />)}
            </div>
          </div>
        </div>
      ) : (
        <div className="tg">
          <div className="tg-header">
            <div className="tg-gutter" />
            <div className="cal-vp">
              <div className="cal-track" ref={(r) => { tracks.current[0] = r! }}>
                {[-1, 0, 1].map((k) => <div key={k} className="cal-page">{daysOf(k).map((d) => <DayHeader key={d.toISOString()} d={d} />)}</div>)}
              </div>
            </div>
          </div>
          <div className="tg-body" ref={body}>
            <div className="tg-gutter">
              {Array.from({ length: 24 }, (_, h) => <div key={h} className="tg-hour">{h === 0 ? '' : String(h).padStart(2, '0') + ':00'}</div>)}
            </div>
            <div className="cal-vp">
              <div className="cal-track" ref={(r) => { tracks.current[1] = r! }}>
                {[-1, 0, 1].map((k) => <div key={k} className="cal-page tg-cols">{daysOf(k).map((d) => <Column key={d.toISOString()} d={d} />)}</div>)}
              </div>
            </div>
          </div>
        </div>
      )}

      {edit && (
        <EventPanel event={edit} onClose={() => setEdit(null)}
          onSaved={(e) => setEvents((xs) => new Map(xs).set(e.id, e))}
          onDeleted={(id) => setEvents((xs) => { const x = new Map(xs); x.delete(id); return x })} />
      )}
    </div>
  )
}
