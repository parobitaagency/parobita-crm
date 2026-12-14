import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { GOALS, useLarp, useLarpBlocked } from '../lib/larp'
import { useSession } from '../lib/session'

const short = (n: number) => n >= 1_000_000 ? (n / 1_000_000).toFixed(1).replace('.0', '').replace('.', ',') + 'M' : Math.round(n / 1000) + 'B'

// Her ekranın üstünde: mod açıkken "bu veriler gerçek değil" şeridi (dokununca hedef seçimi).
// "Gerçek gibi" seçilince şerit gizlenir; sağ üstteki 🎭 düğmesi her zaman durur (açar / kapatır / şeridi geri getirir).
export default function LarpBar() {
  const { me } = useSession()
  if (me?.role !== 'owner') return null // potansiyel modu sadece kurucularda
  return <LarpBarInner />
}

function LarpBarInner() {
  const { on, real, goal, setOn, setReal, setGoal, world } = useLarp()
  const [open, setOpen] = useState(false)
  const [toast, setToast] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const blocked = useCallback(() => {
    setToast(true); clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(false), 3200)
  }, [])
  useLarpBlocked(blocked)
  useEffect(() => { if (!on) setOpen(false) }, [on])

  const fab = () => {
    if (!on) { setOn(true); setOpen(true) } else if (real) setReal(false); else setOn(false)
  }

  return (
    <>
      {createPortal(
        <button className={'larp-fab' + (on && !real ? ' on' : '')} onClick={fab} aria-label="Potansiyel modu"
          title={!on ? 'Potansiyel modu: hedefe ulaşmış gibi göster' : real ? 'Potansiyel modu açık (gerçek gibi). Şeridi göster' : 'Potansiyel modunu kapat'}>🎭</button>,
        document.body)}
      {on && !real && (
        <div className={'larp-bar' + (open ? ' open' : '')}>
          <button className="larp-bar-top" onClick={() => setOpen(!open)}>
            <span className="larp-dot" />
            <b>Potansiyel modu</b>
            <span className="larp-bar-sub">{short(goal)} ₺/ay hızında · veriler gerçek değil{!world ? ' · hazırlanıyor…' : ''}</span>
            <span className="larp-bar-chev">{open ? '▴' : '▾'}</span>
          </button>
          {open && (
            <div className="larp-bar-body">
              <div className="larp-goals">
                <span className="muted">Aylık hedef</span>
                {GOALS.map((g) => <button key={g} className={'chip' + (goal === g ? ' on' : '')} onClick={() => setGoal(g)}>{short(g)} ₺</button>)}
                <input className="larp-in" inputMode="numeric" value={goal.toLocaleString('tr-TR')} onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, '')); if (n) setGoal(Math.min(n, 10_000_000)) }} />
              </div>
              <div className="faint larp-note">
                Takvim, toplantılar, satışlar, lead durumları, Bugün ve Hedefler bu hızda olsaydık nasıl görünecekse öyle. İsimler aranmamış gerçek lead'lerden.
                Mod açıkken hiçbir değişiklik kaydedilmez.
              </div>
              <div className="larp-goals" style={{ marginTop: 8 }}>
                <button className="chip" onClick={() => { setReal(true); setOpen(false) }}>👁 Gerçek gibi göster</button>
                <button className="chip" onClick={() => setOn(false)}>Kapat</button>
              </div>
            </div>
          )}
        </div>
      )}
      {toast && createPortal(<div className="larp-toast">🎭 Potansiyel modu açık: bu değişiklik kaydedilmedi. Kaydetmek için modu kapat.</div>, document.body)}
    </>
  )
}
