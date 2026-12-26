import { useEffect, useState } from 'react'
import DemoIndir from '../components/DemoIndir'
import { DEMO_LEAD_SEL, DEMO_SEL, demoAdres, demoIndir, indiMi, indirilebilir, type DemoLead, type DemoSite } from '../lib/demo'
import { fmtDateTime, supabase } from '../lib/supabase'

interface Satir { lead_id: string; at: string | null; lead: DemoLead; demo: DemoSite | null }

/** Toplantılar > Demolar: bütün demo sitelerin indirme düğmeleri tek yerde. */
export default function Demolar() {
  const [yakin, setYakin] = useState<Satir[] | null>(null)
  const [eski, setEski] = useState<Satir[]>([])

  useEffect(() => {
    const bugun = new Date(); bugun.setHours(0, 0, 0, 0)
    Promise.all([
      supabase.from('meetings').select(`lead_id, scheduled_at, leads(${DEMO_LEAD_SEL})`).eq('status', 'planli').order('scheduled_at', { nullsFirst: false }),
      supabase.from('demo_sites').select(`${DEMO_SEL}, created_at, leads(${DEMO_LEAD_SEL})`).order('created_at', { ascending: false }),
    ]).then(([m, d]) => {
      const demolar = (d.data ?? []) as unknown as (DemoSite & { leads: DemoLead | null })[]
      const by = new Map(demolar.map((x) => [x.lead_id, x]))
      const gorulen = new Set<string>()
      const ust: Satir[] = []
      for (const x of (m.data ?? []) as unknown as { lead_id: string; scheduled_at: string | null; leads: DemoLead | null }[]) {
        if (!x.leads || gorulen.has(x.lead_id) || (x.scheduled_at && new Date(x.scheduled_at) < bugun)) continue
        gorulen.add(x.lead_id)
        ust.push({ lead_id: x.lead_id, at: x.scheduled_at, lead: x.leads, demo: by.get(x.lead_id) ?? null })
      }
      setYakin(ust)
      setEski(demolar.filter((x) => !gorulen.has(x.lead_id) && x.leads && indirilebilir(x)).map((x) => ({ lead_id: x.lead_id, at: null, lead: x.leads!, demo: x })))
    })
  }, [])

  if (!yakin) return <div className="empty">Yükleniyor…</div>
  const inmeyen = yakin.filter((s) => indirilebilir(s.demo) && !indiMi(s.lead_id))
  const satir = (s: Satir) => {
    const adres = s.demo && indirilebilir(s.demo) ? demoAdres(s.demo) : null
    return (
      <div className="item demo-satir" key={s.lead_id}>
        <div className="grow">
          <div className="t">{s.lead.business_name}</div>
          <div className="s">{s.at ? fmtDateTime(s.at) : adres ? '' : 'Saat girilmedi'}{adres && <>{s.at && ' · '}<a href={adres} target="_blank" rel="noreferrer">{adres.replace('https://', '')}</a></>}</div>
        </div>
        <DemoIndir demo={s.demo} lead={s.lead} />
      </div>
    )
  }
  return (
    <>
      <div className="callout neutral"><span className="ic">⬇︎</span><div>İnen dosya Mac’te İndirilenler klasörüne düşer. Çift tıklayınca internet olmadan açılır. Haritanın fotoğrafı konur, canlısı sadece yayındaki sitede çalışır.</div></div>
      <h2 className="section">Yaklaşan toplantılar <span className="n">{yakin.length}</span></h2>
      {inmeyen.length > 1 && <button className="btn primary" style={{ marginBottom: 10 }} onClick={() => inmeyen.forEach((s) => demoIndir(s.demo!, s.lead))}>⬇︎ İnmeyen {inmeyen.length} demoyu indir</button>}
      {yakin.length ? <div className="list">{yakin.map(satir)}</div> : <div className="empty">Planlı toplantı yok.</div>}
      {eski.length > 0 && <><h2 className="section">Diğer demolar <span className="n">{eski.length}</span></h2><div className="list">{eski.map(satir)}</div></>}
    </>
  )
}
