import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

// Bugün ne arama ne satış varsa: uygulama açılınca (ve 10 dk+ arka planda kalıp dönünce) önce bu video
export default function IdleNudge() {
  const [url, setUrl] = useState<string | null>(null)
  const [muted, setMuted] = useState(true)
  const [closing, setClosing] = useState(false)
  const vid = useRef<HTMLVideoElement>(null)
  const hiddenAt = useRef<number | null>(null)

  useEffect(() => {
    const check = async () => {
      if (!navigator.onLine) return
      const { data: idle } = await supabase.rpc('today_idle')
      if (!idle) return
      const { data } = await supabase.storage.from('media').createSignedUrl('nudge.mp4', 3600)
      if (data?.signedUrl) { setClosing(false); setMuted(true); setUrl(data.signedUrl) }
    }
    check()
    const onVis = () => {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now()
      else if (hiddenAt.current && Date.now() - hiddenAt.current > 10 * 60 * 1000) { hiddenAt.current = null; check() }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  if (!url) return null
  const close = () => { setClosing(true); setTimeout(() => setUrl(null), 320) }
  const unmute = () => { const v = vid.current; if (!v) return; v.muted = !v.muted; setMuted(v.muted); if (!v.muted) { v.currentTime = 0; v.play() } }

  return (
    <div className={'nudge' + (closing ? ' out' : '')} onClick={close}>
      <div className="nudge-card" onClick={(e) => e.stopPropagation()}>
        <video ref={vid} src={url} autoPlay muted playsInline loop onClick={unmute} />
        {muted && <button className="nudge-sound" onClick={unmute}>🔊 Sesi aç</button>}
        <div className="nudge-title">Bugün daha hiç aramadın.</div>
        <a className="btn primary big" href="shortcuts://run-shortcut?name=Parobita%20Ara" onClick={close}>▶ Aramaya başla</a>
        <button className="btn ghost" onClick={close}>Sonra</button>
      </div>
    </div>
  )
}
