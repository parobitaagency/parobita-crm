import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'

const SC = 'shortcuts://run-shortcut?name=Parobita%20Ara'
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' })

// "Arama seansı başlat": günün ilk basışında önce motivasyon videosu (Türkçe altyazılı), bitince/atlayınca Parobita Ara
export default function StartSession({ className, style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
  const [url, setUrl] = useState<string | null>(null)
  const [out, setOut] = useState(false)
  const vid = useRef<HTMLVideoElement>(null)
  const go = () => { setOut(true); setTimeout(() => { setUrl(null); setOut(false) }, 300); window.location.href = SC }

  const onClick = async (e: React.MouseEvent) => {
    let seen = ''
    try { seen = localStorage.getItem('pb-intro-day') || '' } catch { /* yok */ }
    if (seen === today() || !navigator.onLine) return // bugün izlendi → direkt kısayol
    e.preventDefault()
    try { localStorage.setItem('pb-intro-day', today()) } catch { /* yok */ }
    const { data } = await supabase.storage.from('media').createSignedUrl('arama.mp4', 600)
    if (!data?.signedUrl) { window.location.href = SC; return }
    setUrl(data.signedUrl)
    requestAnimationFrame(() => vid.current?.play().catch(() => { if (vid.current) { vid.current.muted = true; vid.current.play().catch(() => {}) } }))
  }

  return (
    <>
      <a className={className} style={style} href={SC} onClick={onClick}>{children}</a>
      {url && createPortal(
        <div className={'intro' + (out ? ' out' : '')}>
          <video ref={vid} src={url} playsInline autoPlay onEnded={go} />
          <button className="intro-skip" onClick={go}>Atla ›</button>
        </div>, document.body)}
    </>
  )
}
