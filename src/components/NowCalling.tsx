import { nicheOf } from '../lib/niche'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase, telHref } from '../lib/supabase'
import { hhmmOf, useBusy, useTips } from '../lib/busy'
import { dayPlans } from '../lib/slots'
import { mapUrl, type Pt } from '../lib/geo'

interface Now {
  id: string; business_name: string; niche: string | null; district: string | null; address: string | null
  phone: string | null; rating: number | null; review_count: number | null; notes: string | null
  maps_url: string | null; served_at: string; prev_calls: number
}

/**
 * "Şu an aranan": kısayolun açtığı ve sonucu henüz girilmemiş arama.
 * Ekran açıkken 20 sn'de bir, odaklanınca hemen yenilenir (ekran kapalıyken hiç sorgu yok).
 */
export default function NowCalling({ compact = false }: { compact?: boolean }) {
  const [now, setNow] = useState<Now | null>(null)
  const [open, setOpen] = useState(false)
  const load = useCallback(async () => {
    if (document.visibilityState !== 'visible') return
    const { data } = await supabase.rpc('now_calling')
    setNow((data as Now | null) ?? null)
  }, [])
  useEffect(() => {
    load()
    const t = window.setInterval(load, 20000)
    const onVis = () => load()
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('focus', onVis)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('focus', onVis) }
  }, [load])
  // Telefondayken müşteriye söylenecek saatler: aranan işletmenin yerine göre
  const [at, setAt] = useState<Pt | null>(null)
  const id = now?.id
  useEffect(() => {
    setAt(null)
    if (!id) return
    let alive = true
    supabase.from('leads').select('lat, lng').eq('id', id).maybeSingle().then(({ data }) => { if (alive && data?.lat != null) setAt({ lat: data.lat, lng: data.lng }) })
    return () => { alive = false }
  }, [id])
  const busy = useBusy(null, !!id, at)
  const tips = useTips(busy, at)
  const plans = useMemo(() => (busy ? dayPlans(busy, at) : []), [busy, at])
  const best = new Set(tips.slice(0, 1).map((x) => new Date(x.t).setHours(0, 0, 0, 0)))
  const [cal, setCal] = useState(() => localStorage.getItem('pb-nc-cal') !== '0')
  const toggleCal = () => { localStorage.setItem('pb-nc-cal', cal ? '0' : '1'); setCal(!cal) }
  if (!now) return null
  const why = (now.notes ?? '').split('\n').find((l) => /neden/i.test(l)) ?? (now.notes ?? '').split('\n')[0]
  const mins = Math.max(0, Math.round((Date.now() - new Date(now.served_at).getTime()) / 60000))
  return (
    <div className={'now-calling' + (compact ? ' compact' : '')} onClick={() => setOpen(!open)} role="button">
      <div className="nc-top">
        <span className="nc-dot" />
        <span className="nc-label">Şu an aranan · {mins ? `${mins} dk önce` : 'şimdi'}</span>
      </div>
      <div className="nc-name">{now.business_name}</div>
      <div className="nc-sub">
        {[nicheOf(now), now.district].filter(Boolean).join(' · ')}
        {now.rating ? ` · ★ ${now.rating}${now.review_count ? ` (${now.review_count})` : ''}` : ''}
      </div>
      {plans.length > 0 && (
        <div className="nc-cal" onClick={(e) => e.stopPropagation()} role="presentation">
          <button type="button" className="nc-cal-h" onClick={toggleCal} aria-expanded={cal}>Toplantı bu saatlerde başlayabilir<span>{cal ? '▴' : '▾'}</span></button>
          {cal && plans.map((p) => {
            const d = new Date(p.day)
            return (
              <div className="nc-day" key={p.day}>
                <div className="nc-day-n"><b>{d.toLocaleDateString('tr-TR', { weekday: 'short' })} {d.getDate()}</b>{best.has(p.day) && <i>en iyi gün</i>}</div>
                <div>
                  <div className={p.free.length ? 'nc-free' : 'nc-full'}>{p.free.length ? p.free.map(([a, b]) => (a === b ? hhmmOf(a) : `${hhmmOf(a)}–${hhmmOf(b)}`)).join(', ') : 'Dolu, başka gün söyle'}</div>
                  {p.stops.map((x) => (
                    <div className="nc-stop" key={x.s + x.name}>{x.flex ? 'Gün içinde' : hhmmOf(x.s)} {x.name}{x.drive != null ? ` · ~${x.drive} dk uzakta` : ''}</div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}
      {(open || !compact) && (
        <div className="nc-more">
          {now.address && <div>{now.address}</div>}
          {now.phone && <a className="call-link" href={telHref(now.phone)} onClick={(e) => e.stopPropagation()}>{now.phone}</a>}
          {why && <div className="nc-why">{why}</div>}
          {now.prev_calls > 0 && <div className="muted">Daha önce {now.prev_calls} kez arandı</div>}
          {now.maps_url && <a href={mapUrl(now)!} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>Google Maps’te aç ↗</a>}
        </div>
      )}
    </div>
  )
}
