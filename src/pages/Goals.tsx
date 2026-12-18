import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, tl, shortName } from '../lib/supabase'
import { useSession } from '../lib/session'
import { ERA, MILESTONES } from '../lib/milestones'
import { larpGoals, useLarp } from '../lib/larp'
import { pauseEnd, pauseOn } from '../lib/pause'

// Hedefler: 1M yolu oyun seviyeleri gibi. Her seviye bir ara hedef; seviyeyi geçmek için gereken
// satış → toplantı → arama sayısı kendi gerçek oranlarımızdan hesaplanır. Günlük/haftalık görevler buradan çıkar.

interface Deal { amount: number; closed_at: string | null }
interface Call { user_id: string; outcome: string; called_at: string }

const DEF = { callToMeet: 0.07, meetToSale: 0.2, avg: 13000 } // veri azken yumuşatma
const dayStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d }
const weekStart = () => { const d = dayStart(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d }

export function useGoals() {
  const [deals0, setDeals] = useState<Deal[] | null>(null)
  const [calls0, setCalls] = useState<Call[]>([])
  const [meetCount0, setMeetCount] = useState(0)
  // 🎭 Potansiyel modu: dünyadan önceki gerçek satışlar + hedef hızındaki sahte aylar
  const { world } = useLarp()
  const fake = useMemo(() => (world ? larpGoals(world) : null), [world])
  const deals = fake?.deals ?? deals0, calls = fake?.calls ?? calls0, meetCount = fake?.meetCount ?? meetCount0
  useEffect(() => {
    supabase.from('deals').select('amount,closed_at').eq('stage', 'satis').then(({ data }) => setDeals((data ?? []) as Deal[]))
    supabase.from('calls').select('user_id,outcome,called_at').order('called_at').limit(10000).then(({ data }) => setCalls((data ?? []) as Call[]))
    supabase.from('meetings').select('id', { count: 'exact', head: true }).then(({ count }) => setMeetCount(count ?? 0))
  }, [])

  return useMemo(() => {
    if (!deals) return null
    const rev = deals.reduce((s, d) => s + Number(d.amount), 0)
    const level = Math.max(0, MILESTONES.findIndex((m) => m > rev) - 1) // MILESTONES[level] geçildi
    const next = MILESTONES[level + 1] ?? null
    const prev = MILESTONES[level]
    // Seviyenin başladığı an: kümülatif ciro önceki ara hedefi geçtiği satışın tarihi
    let acc = 0, levelStart: Date | null = null
    for (const d of [...deals].sort((a, b) => (a.closed_at ?? '').localeCompare(b.closed_at ?? ''))) {
      acc += Number(d.amount)
      if (!levelStart && prev > 0 && acc >= prev) levelStart = d.closed_at ? new Date(d.closed_at) : null
    }
    // Oranlar: veri az → varsayımla karıştır (ilk 300 aramada varsayım ağır basar)
    const nc = calls.length, nm = calls.filter((c) => c.outcome === 'toplanti').length
    const w = Math.min(1, nc / 300)
    const callToMeet = nc ? (nm / nc) * w + DEF.callToMeet * (1 - w) : DEF.callToMeet
    const meetToSale = meetCount ? Math.min(0.4, Math.max(0.08, deals.length / meetCount)) : DEF.meetToSale
    const avg = deals.length ? rev / deals.length : DEF.avg
    const left = next ? next - rev : 0
    const needSales = Math.max(1, Math.ceil(left / avg))
    const needMeet = Math.ceil(needSales / meetToSale)
    const needCalls = Math.ceil(needMeet / callToMeet)
    const since = levelStart ?? (calls[0] ? new Date(calls[0].called_at) : new Date())
    const lvCalls = calls.filter((c) => new Date(c.called_at) >= since)
    const lvMeet = lvCalls.filter((c) => c.outcome === 'toplanti').length
    // Görevler: seviyeyi 2 haftada (10 iş günü) geçecek tempo, iki kişiye bölünmüş
    const dailyCalls = Math.max(20, Math.ceil(needCalls / 10 / 2 / 5) * 5)
    const weeklyMeet = Math.max(3, Math.ceil(needMeet / 2))
    const today = calls.filter((c) => new Date(c.called_at) >= dayStart())
    const week = calls.filter((c) => new Date(c.called_at) >= weekStart())
    return { rev, level, next, prev, left, needSales, needMeet, needCalls, lvCalls: lvCalls.length, lvMeet, callToMeet, meetToSale, avg, dailyCalls, weeklyMeet, today, week }
  }, [deals, calls, meetCount])
}

const pct = (a: number, b: number) => `${Math.min(100, Math.round((a / Math.max(1, b)) * 100))}%`

export default function Goals() {
  const { me, people } = useSession()
  const g = useGoals()
  const { on } = useLarp()
  const pause = on ? null : pauseOn()
  if (!g) return <div className="page"><div className="empty">Yükleniyor…</div></div>
  const weekMeet = g.week.filter((c) => c.outcome === 'toplanti').length

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-icon">🎯</div>
        <h1 className="title">Hedefler</h1>
        <div className="subtitle">1.000.000 ₺ yolu · Seviye {g.level + 1} / {MILESTONES.length - 1}</div>
      </div>

      {/* Şu anki seviye */}
      <div className="lv-hero">
        <img src={`/icons/m${g.level}-512.png`} alt="" />
        <div className="lv-hero-body">
          <div className="faint" style={{ fontSize: 13 }}>Seviye {g.level + 1} · {ERA(g.rev)}</div>
          <div className="lv-big">{g.next ? tl(g.next) : '1M tamam 🏆'}</div>
          <div className="lv-bar"><i style={{ width: pct(g.rev - g.prev, (g.next ?? g.rev) - g.prev) }} /></div>
          <div className="faint" style={{ fontSize: 13 }}>{tl(g.rev)} kazanıldı · <b>{tl(g.left)} kaldı</b></div>
        </div>
      </div>

      {g.next && (
        <>
          <h3 className="section-title">Bu seviyeyi geçmek için</h3>
          <div className="lv-quests">
            <Quest icon="💰" label={`${g.needSales} satış`} sub={`ortalama ${tl(Math.round(g.avg))}`} />
            <Quest icon="🤝" label={`${g.needMeet} toplantı`} sub={`her ${Math.round(1 / g.meetToSale)} toplantıdan ~1 satış`} done={g.lvMeet} of={g.needMeet} />
            <Quest icon="📞" label={`${g.needCalls} arama`} sub={`her ${Math.round(1 / g.callToMeet)} aramadan ~1 toplantı`} done={g.lvCalls} of={g.needCalls} />
          </div>
          <div className="faint" style={{ fontSize: 12, margin: '6px 2px 0' }}>Oranlar sizin gerçek aramalarınızdan hesaplanıyor; veri arttıkça netleşiyor.</div>

          {pause ? <div className="faint" style={{ margin: '14px 2px 0' }}>Arama molası · {pauseEnd(pause)} sonuna kadar görev yok</div> : <>
          <h3 className="section-title">Görevler</h3>
          <div className="lv-quests">
            {people.map((p) => {
              const n = g.today.filter((c) => c.user_id === p.id).length
              return <Quest key={p.id} icon={n >= g.dailyCalls ? '✅' : '📞'} label={`${p.id === me?.id ? 'Bugün' : shortName(p) + ' bugün'} ${g.dailyCalls} arama`} sub="günlük görev" done={n} of={g.dailyCalls} />
            })}
            <Quest icon={weekMeet >= g.weeklyMeet ? '✅' : '🤝'} label={`Bu hafta ${g.weeklyMeet} toplantı`} sub="ekip, haftalık görev" done={weekMeet} of={g.weeklyMeet} />
          </div>
          <div className="faint" style={{ fontSize: 12, margin: '6px 2px 0' }}>Görevler bu seviyeyi 2 haftada geçecek tempoya göre ayarlı.</div>
          </>}
        </>
      )}

      <h3 className="section-title">Seviyeler</h3>
      <div className="lv-ladder">
        {MILESTONES.slice(1).map((m, i) => {
          const st = i < g.level ? 'done' : i === g.level ? 'now' : 'lock'
          return (
            <div key={m} className={'lv-row ' + st}>
              <img src={`/icons/m${i + 1}.png`} alt="" />
              <div><b>Seviye {i + 1}</b><div className="faint" style={{ fontSize: 13 }}>{tl(m)}</div></div>
              <span className="lv-st">{st === 'done' ? '✓' : st === 'now' ? pct(g.rev - (MILESTONES[i] ?? 0), m - (MILESTONES[i] ?? 0)) : '🔒'}</span>
            </div>
          )
        })}
      </div>
      <Link to="/satislar" className="btn ghost" style={{ width: '100%', justifyContent: 'center', marginTop: 12 }}>Satışlara git</Link>
    </div>
  )
}

function Quest({ icon, label, sub, done, of }: { icon: string; label: string; sub: string; done?: number; of?: number }) {
  return (
    <div className={'lv-q' + (of && done !== undefined && done >= of ? ' ok' : '')}>
      <span className="lv-q-ic">{icon}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="lv-q-top"><b>{label}</b>{of ? <span className="faint">{Math.min(done ?? 0, of)}/{of}</span> : null}</div>
        <div className="faint" style={{ fontSize: 12 }}>{sub}</div>
        {of ? <div className="lv-bar sm"><i style={{ width: pct(done ?? 0, of) }} /></div> : null}
      </div>
    </div>
  )
}
