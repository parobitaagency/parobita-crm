import { useCallback, useEffect, useState } from 'react'
import { supabase, telHref } from '../lib/supabase'
import { tipLabel, useBusy, useTips } from '../lib/busy'
import type { Pt } from '../lib/geo'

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
  const tips = useTips(useBusy(id, !!id, at), at)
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
        {[now.niche, now.district].filter(Boolean).join(' · ')}
        {now.rating ? ` · ★ ${now.rating}${now.review_count ? ` (${now.review_count})` : ''}` : ''}
      </div>
      {tips.length > 0 && (
        <div className="nc-tips"><span>Toplantı için öner</span>{tips.map((x) => <b key={x.t} title={x.why}>{tipLabel(x.t)}</b>)}</div>
      )}
      {(open || !compact) && (
        <div className="nc-more">
          {tips.map((x) => <div key={x.t}>{tipLabel(x.t)}: {x.why}</div>)}
          {now.address && <div>{now.address}</div>}
          {now.phone && <a className="call-link" href={telHref(now.phone)} onClick={(e) => e.stopPropagation()}>{now.phone}</a>}
          {why && <div className="nc-why">{why}</div>}
          {now.prev_calls > 0 && <div className="muted">Daha önce {now.prev_calls} kez arandı</div>}
          {now.maps_url && <a href={now.maps_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>Google Maps’te aç ↗</a>}
        </div>
      )}
    </div>
  )
}
