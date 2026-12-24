import { useEffect, useState } from 'react'
import { fillNiches, NICHES, setNiche, type NoNiche } from '../lib/niche'

/** Nişi adından/notundan anlaşılamayan işletmeler: buradan seçilir, liste bitince kart kaybolur. */
export default function NicheFix({ options, onFixed }: { options: string[]; onFixed: () => void }) {
  const [rows, setRows] = useState<NoNiche[]>([])
  const [open, setOpen] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => { let alive = true; fillNiches().then((r) => { if (alive) { setRows(r); onFixed() } }).catch(() => {}); return () => { alive = false } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows.length) return null
  const all = [...new Set([...options, ...NICHES])].sort((a, b) => a.localeCompare(b, 'tr'))
  const pick = async (r: NoNiche, n: string) => {
    const { error } = await setNiche([r.id], n)
    if (error) { setErr(error.message); return }
    setErr(''); setRows((xs) => xs.filter((x) => x.id !== r.id)); onFixed()
  }
  return (
    <div className="niche-fix">
      <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>Nişi eksik · {rows.length} {open ? '▴' : '▾'}</button>
      {open && (
        <div className="list" style={{ marginTop: 8 }}>
          {rows.slice(0, 30).map((r) => (
            <div className="item" key={r.id}>
              <div className="grow"><div className="t">{r.business_name}</div><div className="s">{r.district}</div></div>
              <select className="filter" value="" aria-label={`${r.business_name} nişi`} onChange={(e) => pick(r, e.target.value)}>
                <option value="" disabled>Niş seç</option>
                {all.map((n) => <option key={n}>{n}</option>)}
              </select>
            </div>
          ))}
        </div>
      )}
      {err && <div className="faint">{err}</div>}
    </div>
  )
}
