import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useSession } from '../lib/session'

// Bugün ne arama ne satış varsa: uygulama açılınca (ve 10 dk+ arka planda kalıp dönünce) önce bu video
// Kökte (App'in dışında) bir kere bağlanır: oturum yenilenip App yeniden çizilse de video kapanıp açılmaz
export default function IdleNudge() {
  const { me, marathon } = useSession()
  const uid = me?.id
  const [url, setUrl] = useState<string | null>(null)
  const [muted, setMuted] = useState(true)
  const [closing, setClosing] = useState(false)
  const vid = useRef<HTMLVideoElement>(null)
  const hiddenAt = useRef<number | null>(null)

  useEffect(() => {
    if (!uid) return
    const check = async () => {
      if (!navigator.onLine) return
      const { data: idle } = await supabase.rpc('today_idle')
      if (!idle) return
      const { data } = await supabase.storage.from('media').createSignedUrl('nudge.mp4', 3600)
      if (data?.signedUrl) setUrl((cur) => cur ?? data.signedUrl) // açıkken yeni URL verme → video baştan yüklenip titremesin
    }
    check()
    const onVis = () => {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now()
      else if (hiddenAt.current && Date.now() - hiddenAt.current > 10 * 60 * 1000) { hiddenAt.current = null; check() }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [uid])

  // Önce sesli oynatmayı dene; iOS izin vermezse sessiz başlar ve ekrana ilk dokunuşta sesli baştan başlar
  useEffect(() => {
    const v = vid.current
    if (!url || !v) return
    v.muted = false
    v.play().then(() => setMuted(false)).catch(() => { v.muted = true; setMuted(true); v.play().catch(() => {}) })
  }, [url])

  if (!url || !uid || marathon) return null
  const close = () => { setClosing(true); setTimeout(() => { setUrl(null); setClosing(false); setMuted(true) }, 320) }

  return (
    <div className={'nudge' + (closing ? ' out' : '')} onClick={close}
      onPointerDownCapture={() => { const v = vid.current; if (v && v.muted) { v.muted = false; setMuted(false); v.currentTime = 0; v.play().catch(() => {}) } }}>
      <div className="nudge-card" onClick={(e) => e.stopPropagation()}>
        <video ref={vid} src={url} playsInline loop />
        {muted && <button className="nudge-sound" onClick={(e) => e.stopPropagation()}>🔊 Sesi aç</button>}
        <div className="nudge-title">Bugün daha hiç aramadın.</div>
        <a className="btn primary big" href="shortcuts://run-shortcut?name=Parobita%20Ara" onClick={close}>▶ Aramaya başla</a>
        <button className="btn ghost" onClick={close}>Sonra</button>
      </div>
    </div>
  )
}

// Analiz boşken sayfanın içinde aynı video
export function NudgeInline({ text }: { text: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [muted, setMuted] = useState(true)
  const vid = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    supabase.storage.from('media').createSignedUrl('nudge.mp4', 3600).then(({ data }) => data?.signedUrl && setUrl(data.signedUrl))
  }, [])
  useEffect(() => {
    const v = vid.current
    if (!url || !v) return
    v.muted = false
    v.play().then(() => setMuted(false)).catch(() => { v.muted = true; setMuted(true); v.play().catch(() => {}) })
  }, [url])
  const sound = () => { const v = vid.current; if (v && v.muted) { v.muted = false; setMuted(false); v.currentTime = 0; v.play().catch(() => {}) } }
  if (!url) return null
  return (
    <div className="nudge-inline" onPointerDown={sound}>
      <div className="nudge-inline-media">
        <video ref={vid} src={url} playsInline loop />
        {muted && <span className="nudge-sound">🔊 Sesi aç</span>}
      </div>
      <div className="nudge-title">{text}</div>
      <a className="btn primary" href="shortcuts://run-shortcut?name=Parobita%20Ara">▶ Aramaya başla</a>
    </div>
  )
}
