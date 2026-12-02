import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSession } from '../lib/session'
import { tl } from '../lib/supabase'
import { applyTierIcon, ERA, MILESTONES, nextOf, tierOf, useRevenue } from '../lib/milestones'

// Ciro yeni mikro hedefi geçince: ana ekran ikonu bir kademe dolar + kutlama ve "ikonu yenile" tarifi
function Inner() {
  const rev = useRevenue()
  const [show, setShow] = useState<number | null>(null)
  useEffect(() => {
    if (rev === null) return
    const t = tierOf(rev)
    applyTierIcon(t)
    let seen = -1
    try { seen = Number(localStorage.getItem('pb-icon-tier') ?? -1) } catch { /* yok */ }
    if (seen < 0) { try { localStorage.setItem('pb-icon-tier', String(t)) } catch { /* yok */ } return }
    if (t > seen) setShow(t)
  }, [rev])
  if (show === null || rev === null) return null
  const done = () => { try { localStorage.setItem('pb-icon-tier', String(show)) } catch { /* yok */ } setShow(null) }
  const nx = nextOf(rev)
  return createPortal(
    <div className="nudge" onClick={done}>
      <div className="nudge-card ms-card" onClick={(e) => e.stopPropagation()}>
        <img src={`/icons/m${show}-512.png`} alt="" className="ms-icon" />
        <div className="nudge-title">{tl(MILESTONES[show])} geçildi 🎉</div>
        <div className="muted" style={{ textAlign: 'center', fontSize: 14 }}>
          1M’in %{Math.round((rev / 1_000_000) * 100)}’i · {ERA(rev)} kademe{nx ? <> · sıradaki {tl(nx)}</> : null}
        </div>
        <ol className="ms-steps">
          <li>Ana ekranda Parobita ikonuna basılı tut → <b>Uygulamayı Sil</b>. CRM verileri sunucuda, kaybolmaz; sadece tekrar giriş yaparsın.</li>
          <li>Safari’de CRM’i aç → Paylaş → <b>Ana Ekrana Ekle</b>.</li>
        </ol>
        <button className="btn primary big" onClick={done}>Tamam</button>
      </div>
    </div>, document.body)
}

export default function MilestoneWatch() {
  const { me } = useSession()
  return me ? <Inner /> : null
}
