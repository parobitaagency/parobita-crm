import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'

const SC = 'shortcuts://run-shortcut?name=Parobita%20Ara'
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' })
const seenToday = () => { try { return localStorage.getItem('pb-intro-day') === today() } catch { return false } }

// "Arama seansı başlat": günün ilk basışında önce motivasyon videosu (Türkçe altyazılı), bitince/atlayınca Parobita Ara.
// Video önceden yüklenir ki dokunuşta senkron play() ile SESLİ başlasın (iOS, dokunuş dışındaki sesli oynatmayı engelliyor).
export default function StartSession({ className, style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
  const [url, setUrl] = useState<string | null>(null)
  const [show, setShow] = useState(false)
  const [out, setOut] = useState(false)
  const vid = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (seenToday()) return
    supabase.storage.from('media').createSignedUrl('arama.mp4', 3600).then(({ data }) => data?.signedUrl && setUrl(data.signedUrl))
  }, [])

  const go = () => { vid.current?.pause(); setOut(true); setTimeout(() => { setShow(false); setOut(false) }, 300); window.location.href = SC }

  const onClick = (e: React.MouseEvent) => {
    const v = vid.current
    if (seenToday() || !url || !v) return // bugün izlendi ya da video yok → direkt kısayol
    e.preventDefault()
    try { localStorage.setItem('pb-intro-day', today()) } catch { /* yok */ }
    v.currentTime = 0; v.muted = false
    v.play().catch(() => { v.muted = true; v.play().catch(() => {}) })
    setShow(true)
  }

  return (
    <>
      <a className={className} style={style} href={SC} onClick={onClick}>{children}</a>
      {url && createPortal(
        <div className={'intro' + (show ? '' : ' hidden') + (out ? ' out' : '')}>
          <video ref={vid} src={url} playsInline preload="auto" onEnded={go} />
          <button className="intro-skip" onClick={go}>Atla ›</button>
        </div>, document.body)}
    </>
  )
}
