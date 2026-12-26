import { useCallback, useEffect, useState } from 'react'
import { supabase, type Meeting } from '../lib/supabase'
import { dayName, fmtClock } from '../lib/when'
import MeetingPanel from '../components/MeetingPanel'
import CalendarView from '../components/CalendarView'
import Demolar from './Demolar'
import { fmtKm, fmtMin, km, shortDistrict, useBase } from '../lib/geo'
import { useLarp } from '../lib/larp'

const SEL = '*, leads(business_name, phone, address, district, maps_url, lat, lng)'

// Bölüm başlığı: "Bugün" + "29 Kasım Pazar" gibi küçük alt yazı
const dayHead = (d: Date) => {
  const name = dayName(d)
  const full = d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })
  return { key: d.toDateString(), name: name.includes(' ') ? d.toLocaleDateString('tr-TR', { weekday: 'long' }) : name, sub: full }
}

export function MeetingRow({ m, onClick, showDay }: { m: Meeting; onClick: () => void; showDay?: boolean }) {
  const missing = !m.scheduled_at || (!(m.contact_name ?? '').trim() && !m.contact_unknown)
  const base = useBase()
  const d = km(base, m.leads)
  return (
    <div className="item" onClick={onClick}>
      <span className={'when-cell' + (m.time_flex ? ' flex' : '')}>
        <b>{m.scheduled_at ? fmtClock(m.scheduled_at, m.time_flex) : 'Saat?'}</b>
        {showDay && m.scheduled_at && <span>{dayName(new Date(m.scheduled_at), true)}</span>}
      </span>
      <div className="grow">
        <div className="t">{m.leads?.business_name}</div>
        <div className="s">{[m.contact_name, shortDistrict(m.leads?.district) && '📍 ' + shortDistrict(m.leads?.district)].filter(Boolean).join(' · ') || ' '}</div>
      </div>
      {d != null && <span className="dist"><b>{fmtKm(d)}</b><span>{fmtMin(d)}</span></span>}
      {missing && m.status === 'planli' && <span className="tag red">⚠️ Eksik</span>}
    </div>
  )
}

type Tab = 'liste' | 'takvim' | 'demolar'

export default function Meetings() {
  const [missing0, setMissing] = useState<Meeting[]>([])
  const [awaiting0, setAwaiting] = useState<Meeting[]>([])
  const [upcoming0, setUpcoming] = useState<Meeting[]>([])
  // 🎭 Potansiyel modu: planlı sahte toplantılar (eksik bilgi ve sonucu girilmemiş yok)
  const { world } = useLarp()
  const start0 = new Date(); start0.setHours(0, 0, 0, 0)
  const upcoming = world ? world.meetings.filter((m) => m.status === 'planli' && new Date(m.scheduled_at!) >= start0).sort((a, b) => a.scheduled_at!.localeCompare(b.scheduled_at!)) : upcoming0
  const missing = world ? [] : missing0, awaiting = world ? [] : awaiting0
  const [open, setOpen] = useState<Meeting | null>(null)
  const [tab, setTab] = useState<Tab>(() => (localStorage.getItem('pb-meet-tab') as Tab) ?? 'liste')
  const pick = (t: Tab) => { setTab(t); try { localStorage.setItem('pb-meet-tab', t) } catch { /* */ } }

  const load = useCallback(async () => {
    const start = new Date(); start.setHours(0, 0, 0, 0)
    const [a, b] = await Promise.all([
      supabase.from('meetings').select(SEL).eq('status', 'planli').order('scheduled_at', { nullsFirst: true }),
      supabase.from('meetings_awaiting_result').select('id'),
    ])
    const all = (a.data ?? []) as Meeting[]
    const awaitIds = new Set((b.data ?? []).map((x) => x.id))
    setMissing(all.filter((m) => !m.scheduled_at || (!(m.contact_name ?? '').trim() && !m.contact_unknown)))
    setAwaiting(all.filter((m) => awaitIds.has(m.id)))
    setUpcoming(all.filter((m) => m.scheduled_at && !awaitIds.has(m.id) && new Date(m.scheduled_at) >= start))
  }, [])

  useEffect(() => { load() }, [load])

  const groups = upcoming.reduce<Record<string, { name: string; sub: string; ms: Meeting[] }>>((acc, m) => {
    const h = dayHead(new Date(m.scheduled_at!)); (acc[h.key] ||= { name: h.name, sub: h.sub, ms: [] }).ms.push(m); return acc
  }, {})

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-icon">◷</div>
        <h1 className="title">Toplantılar</h1>
        <div className="subtitle">{upcoming.length} yaklaşan</div>
      </div>

      <div className="toolbar">
        <button className={'tab' + (tab === 'liste' ? ' on' : '')} onClick={() => pick('liste')}>Liste</button>
        <button className={'tab' + (tab === 'takvim' ? ' on' : '')} onClick={() => pick('takvim')}>Takvim</button>
        {!world && <button className={'tab' + (tab === 'demolar' ? ' on' : '')} onClick={() => pick('demolar')}>Demolar</button>}
      </div>

      {tab === 'takvim' && <CalendarView onOpen={setOpen} />}
      {tab === 'demolar' && !world && <Demolar />}
      {(tab === 'liste' || (tab === 'demolar' && !!world)) && <>

      {missing.length > 0 && (
        <>
          <div className="callout"><span className="ic">⚠️</span><div><b>{missing.length} toplantıda eksik bilgi var.</b> Saat ya da yetkili adı yok. Saat esnekse toplantıda “Gün içinde”, isim bilinmiyorsa “Bilinmiyor” seç.</div></div>
          <div className="list">{missing.map((m) => <MeetingRow key={m.id} m={m} showDay onClick={() => setOpen(m)} />)}</div>
        </>
      )}

      {awaiting.length > 0 && (
        <>
          <h2 className="section">Nasıl geçti? <span className="n">{awaiting.length}</span></h2>
          <div className="list">{awaiting.map((m) => <MeetingRow key={m.id} m={m} showDay onClick={() => setOpen(m)} />)}</div>
        </>
      )}

      {Object.entries(groups).map(([day, { name, sub, ms }]) => (
        <div key={day}>
          <h2 className="section">{name}<span className="sub">{sub}</span> <span className="n">{ms.length}</span></h2>
          <div className="list">{ms.map((m) => <MeetingRow key={m.id} m={m} onClick={() => setOpen(m)} />)}</div>
        </div>
      ))}
      {upcoming.length === 0 && missing.length === 0 && awaiting.length === 0 && <div className="empty">Planlı toplantı yok.</div>}
      </>}

      {open && <MeetingPanel meeting={open} onClose={() => setOpen(null)} onSaved={load} />}
    </div>
  )
}
