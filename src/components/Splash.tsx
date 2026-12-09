import { useEffect, useRef, useState } from 'react'
import { MoneyRain } from '../App'

// Açılış: para yağmuru + küre kalemle çizilir, at mürekkep gibi dolar, PAROBITA harf harf gelir.
// Uygulama açılışında bir kez (sessionStorage): otomatik güncelleme yeniden yüklemesinde tekrar oynamaz. Dokununca atlanır.
const LOGO = '/brand/logo.png'
const CX = 316 * 480 / 625, CY = 336 * 480 / 625, R = 265 * 480 / 625 // logo içindeki kürenin merkezi/yarıçapı (ölçüldü)
const VB = `0 0 480 ${Math.round(640 * 480 / 625)}`
const RING = `M${CX} ${CY - R}A${R} ${R} 0 1 1 ${CX - 0.01} ${CY - R}`
const KEY = 'pb-splash'
const TOTAL = 3700

export default function Splash() {
  const [stage, setStage] = useState<'wait' | 'go' | 'out' | 'done'>(() => {
    if (sessionStorage.getItem(KEY) || matchMedia('(prefers-reduced-motion: reduce)').matches) return 'done'
    return 'wait'
  })
  const motion = useRef<SVGAnimateMotionElement>(null)

  useEffect(() => {
    if (stage !== 'wait') return
    sessionStorage.setItem(KEY, '1')
    let started = false
    const start = () => { if (!started) { started = true; setStage('go') } }
    const img = new Image(); img.onload = start; img.onerror = start; img.src = LOGO
    const t = setTimeout(start, 900) // logo gecikirse beklemeden başla
    return () => clearTimeout(t)
  }, [stage])

  useEffect(() => {
    if (stage === 'go') {
      try { motion.current?.beginElement() } catch { /* SMIL yoksa kalem noktası görünmez, gerisi çalışır */ }
      const t = setTimeout(() => setStage('out'), TOTAL)
      return () => clearTimeout(t)
    }
    if (stage === 'out') { const t = setTimeout(() => setStage('done'), 520); return () => clearTimeout(t) }
  }, [stage])

  if (stage === 'done') return null
  const skip = () => setStage((s) => (s === 'go' || s === 'wait' ? 'out' : s))
  const lines: [number, number][] = [[1, 0.35], [1, 0.7], [0.3, 1], [0.65, 1]]

  return (
    <div className={'splash' + (stage === 'go' ? ' go' : '') + (stage === 'out' ? ' go out' : '')} onClick={skip} aria-hidden="true">
      <div className="splash-rain"><MoneyRain /></div>
      <div className="splash-halo" />
      <div className="splash-mark">
        <div className="sp-logo">
          <div className="sp-bloom" />
          <svg className="sp-grid" viewBox={VB}>
            <path pathLength={1} className="sp-s sp-ring" d={RING} />
            {lines.map(([kx, ky], i) => <ellipse key={i} pathLength={1} className="sp-s sp-lat" style={{ ['--i' as string]: i }} cx={CX} cy={CY} rx={R * kx} ry={R * ky} />)}
            <line pathLength={1} className="sp-s sp-lat" style={{ ['--i' as string]: 4 }} x1={CX} y1={CY - R - 30} x2={CX} y2={CY + R + 8} />
            <line pathLength={1} className="sp-s sp-lat" style={{ ['--i' as string]: 5 }} x1={CX - R - 24} y1={CY} x2={CX + R + 8} y2={CY} />
            <g className="sp-pen">
              <circle r={20} fill="rgba(240,244,252,.18)" /><circle r={7} fill="#fff" />
              <animateMotion ref={motion} dur="1.15s" fill="freeze" begin="indefinite" keyTimes="0;1" keySplines=".65 0 .35 1" calcMode="spline" path={RING} />
            </g>
          </svg>
          <img className="sp-ink" src={LOGO} alt="" />
          <div className="sp-glint" />
        </div>
        <div className="sp-wordwrap">
          {['sp-word', 'sp-word sp-sh'].map((c) => (
            <div key={c} className={c}>{[...'PAROBITA'].map((ch, i) => <span key={i} style={{ ['--i' as string]: i }}>{ch}</span>)}</div>
          ))}
        </div>
        <div className="sp-rule" />
      </div>
    </div>
  )
}
