import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { supabase, tl } from '../lib/supabase'
import { useSession } from '../lib/session'
import { useLarp } from '../lib/larp'
import Panel, { Prop } from '../components/Panel'

// Gelir / Gider: gelir = müşteriden gerçekten tahsil edilen ödemeler (payments),
// gider = gerçekten yapılan gider ve borç ödemeleri. Sadece kurucular görür.

interface Pay { id: string; amount: number; paid_at: string }
interface Expense { id: string; name: string; category: string; amount: number; kind: 'aylik' | 'tek'; due_day: number | null; active: boolean; note: string | null; expense_payments: Pay[] }
interface Debt { id: string; name: string; amount: number; overdue: number; monthly_interest: number | null; note: string | null; debt_payments: Pay[] }
interface Income extends Pay { deals: { leads: { business_name: string } | null } | null }

const CATS = ['Araçlar', 'Muhasebe', 'Vergi', 'Reklam', 'Ulaşım', 'Diğer']
const p2 = (n: number) => String(n).padStart(2, '0')
const today = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}` }
const monthOf = (s: string) => s.slice(0, 7)
const monthName = (m: string) => new Date(m + '-15T12:00').toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })
const dayName = (s: string) => new Date(s + 'T12:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })
const sum = (a: { amount: number }[]) => a.reduce((s, x) => s + Number(x.amount), 0)
const num = (v: string) => { const n = Number(v.trim().replace(/\./g, '').replace(',', '.')); return v.trim() && Number.isFinite(n) && n >= 0 ? n : null }
const show = (n: number | null) => (n === null ? '' : String(Number(n)).replace('.', ','))

export function SalesTabs({ on }: { on: 'satis' | 'kasa' }) {
  return (
    <div className="seg fin-seg">
      <Link to="/satislar" className={on === 'satis' ? 'on' : ''}>Satışlar</Link>
      <Link to="/satislar/gelir-gider" className={on === 'kasa' ? 'on' : ''}>Gelir / Gider</Link>
    </div>
  )
}

function Row({ t, s, v, vs, onClick }: { t: ReactNode; s: ReactNode; v: string; vs?: ReactNode; onClick?: () => void }) {
  return (
    <div className="item" onClick={onClick} style={onClick ? undefined : { cursor: 'default' }}>
      <div className="grow"><div className="t">{t}</div><div className="s">{s}</div></div>
      <div className="fin-v"><b>{v}</b>{vs && <span>{vs}</span>}</div>
    </div>
  )
}

/** Ödeme girişi ve geçmişi: gider ve borç panelleri ortak kullanır */
function Payments({ list, start, label, onAdd, onDel }: { list: Pay[]; start: number | null; label: string; onAdd: (amount: number, date: string) => void; onDel: (p: Pay) => void }) {
  const [a, setA] = useState(show(start)); const [d, setD] = useState(today())
  const n = num(a)
  return (
    <>
      <h3 className="section-title">{label}</h3>
      <div className="fin-pay">
        <input className="input" inputMode="decimal" aria-label="Tutar" placeholder="Tutar" value={a} onChange={(e) => setA(e.target.value)} />
        <input className="input" type="date" aria-label="Ödeme tarihi" value={d} onChange={(e) => setD(e.target.value)} />
        <button className="btn primary" disabled={!n || !d} onClick={() => { if (n) { onAdd(n, d); setA('') } }}>Ödendi</button>
      </div>
      {[...list].sort((x, y) => y.paid_at.localeCompare(x.paid_at)).map((p) => (
        <div key={p.id} className="fin-hist"><span>{dayName(p.paid_at)}</span><b>{tl(p.amount)}</b>
          <button className="icon-btn" aria-label="Ödemeyi sil" onClick={() => { if (confirm(`${tl(p.amount)} tutarındaki ödeme silinsin mi?`)) onDel(p) }}>✕</button></div>
      ))}
    </>
  )
}

type Save = (q: PromiseLike<{ error: { message: string } | null }>) => Promise<boolean>

function ExpensePanel({ x, isNew, save, onClose }: { x: Expense; isNew: boolean; save: Save; onClose: () => void }) {
  const [e, setE] = useState(x); const [amt, setAmt] = useState(isNew ? '' : show(x.amount))
  const n = num(amt), ok = !!e.name.trim() && n !== null
  const submit = async () => {
    if (!ok) return
    const row = { name: e.name.trim(), category: e.category, amount: n, kind: e.kind, due_day: e.kind === 'aylik' ? e.due_day : null, active: e.active, note: e.note?.trim() || null }
    if (await save(isNew ? supabase.from('expenses').insert({ id: e.id, ...row }) : supabase.from('expenses').update(row).eq('id', e.id))) onClose()
  }
  return (
    <Panel onClose={onClose}>
      <h1>{isNew ? 'Yeni gider' : x.name}</h1>
      <div className="props">
        <Prop k="Ad"><input value={e.name} placeholder="Domain, reklam…" onChange={(v) => setE({ ...e, name: v.target.value })} /></Prop>
        <Prop k="Tutar (TL)"><input inputMode="decimal" value={amt} placeholder="0" onChange={(v) => setAmt(v.target.value)} /></Prop>
        <Prop k="Tür"><select value={e.kind} onChange={(v) => setE({ ...e, kind: v.target.value as Expense['kind'] })}><option value="aylik">Her ay</option><option value="tek">Tek sefer</option></select></Prop>
        {e.kind === 'aylik' && <Prop k="Ayın günü"><select value={e.due_day ?? ''} onChange={(v) => setE({ ...e, due_day: v.target.value ? Number(v.target.value) : null })}><option value="">Belli değil</option>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></Prop>}
        <Prop k="Kategori"><select value={e.category} onChange={(v) => setE({ ...e, category: v.target.value })}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></Prop>
        {e.kind === 'aylik' && <Prop k="Durum"><select value={e.active ? '1' : '0'} onChange={(v) => setE({ ...e, active: v.target.value === '1' })}><option value="1">Devam ediyor</option><option value="0">Bitti / iptal</option></select></Prop>}
        <Prop k="Not"><textarea rows={2} value={e.note ?? ''} onChange={(v) => setE({ ...e, note: v.target.value })} /></Prop>
      </div>
      <button className="btn primary" disabled={!ok} onClick={submit}>Kaydet</button>
      {!isNew && (
        <Payments list={x.expense_payments} start={x.amount} label="Ödemeler"
          onAdd={(amount, paid_at) => save(supabase.from('expense_payments').insert({ expense_id: x.id, amount, paid_at }))}
          onDel={(p) => save(supabase.from('expense_payments').delete().eq('id', p.id))} />
      )}
    </Panel>
  )
}

function DebtPanel({ x, isNew, save, onClose }: { x: Debt; isNew: boolean; save: Save; onClose: () => void }) {
  const [name, setName] = useState(x.name); const [note, setNote] = useState(x.note ?? '')
  const [amt, setAmt] = useState(isNew ? '' : show(x.amount)); const [od, setOd] = useState(show(x.overdue)); const [it, setIt] = useState(show(x.monthly_interest))
  const n = num(amt), o = od.trim() ? num(od) : 0, i = it.trim() ? num(it) : null
  const ok = !!name.trim() && n !== null && o !== null && o <= n && (!it.trim() || i !== null)
  const submit = async () => {
    if (!ok) return
    const row = { name: name.trim(), amount: n, overdue: o, monthly_interest: i, note: note.trim() || null }
    if (await save(isNew ? supabase.from('debts').insert({ id: x.id, ...row }) : supabase.from('debts').update(row).eq('id', x.id))) onClose()
  }
  return (
    <Panel onClose={onClose}>
      <h1>{isNew ? 'Yeni borç' : x.name}</h1>
      <div className="props">
        <Prop k="Ad"><input value={name} placeholder="Kime / neye" onChange={(v) => setName(v.target.value)} /></Prop>
        <Prop k="Toplam (TL)"><input inputMode="decimal" value={amt} placeholder="0" onChange={(v) => setAmt(v.target.value)} /></Prop>
        <Prop k="Vadesi geçen"><input inputMode="decimal" value={od} onChange={(v) => setOd(v.target.value)} /></Prop>
        <Prop k="Aylık faiz"><input inputMode="decimal" value={it} placeholder="Tutarı bilinmiyor" onChange={(v) => setIt(v.target.value)} /></Prop>
        <Prop k="Not"><textarea rows={2} value={note} onChange={(v) => setNote(v.target.value)} /></Prop>
      </div>
      <div className="faint" style={{ fontSize: 12, margin: '0 0 10px' }}>Faiz toplam borca kendiliğinden eklenmez; işledikçe toplamı güncelleyin.</div>
      <button className="btn primary" disabled={!ok} onClick={submit}>Kaydet</button>
      {!isNew && (
        <Payments list={x.debt_payments} start={null} label="Borç ödemeleri"
          onAdd={(amount, paid_at) => save(supabase.from('debt_payments').insert({ debt_id: x.id, amount, paid_at }))}
          onDel={(p) => save(supabase.from('debt_payments').delete().eq('id', p.id))} />
      )}
    </Panel>
  )
}

export default function Finance() {
  const { me } = useSession()
  const { on: larp } = useLarp()
  const [income, setIncome] = useState<Income[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [debts, setDebts] = useState<Debt[]>([])
  const [state, setState] = useState<'load' | 'ok' | 'setup' | 'error'>('load')
  const [err, setErr] = useState('')
  const [ex, setEx] = useState<{ id: string; draft?: Expense } | null>(null)
  const [de, setDe] = useState<{ id: string; draft?: Debt } | null>(null)

  const load = useCallback(async () => {
    const [i, e, d] = await Promise.all([
      supabase.from('payments').select('id, amount, paid_at, deals(leads(business_name))').order('paid_at', { ascending: false }),
      supabase.from('expenses').select('*, expense_payments(id, amount, paid_at)').order('amount', { ascending: false }),
      supabase.from('debts').select('*, debt_payments(id, amount, paid_at)').order('created_at'),
    ])
    const bad = e.error ?? d.error ?? i.error
    if (bad) { setState(['PGRST205', '42P01'].includes(bad.code) ? 'setup' : 'error'); return }
    setIncome((i.data ?? []) as unknown as Income[]); setExpenses((e.data ?? []) as Expense[]); setDebts((d.data ?? []) as Debt[]); setState('ok')
  }, [])
  useEffect(() => { if (me?.role === 'owner') load() }, [load, me?.role])

  const save: Save = async (q) => {
    const { error } = await q
    setErr(error ? 'Kaydedilemedi: ' + error.message : '')
    if (!error) await load()
    return !error
  }

  if (me?.role !== 'owner') return <Navigate to="/satislar" replace />
  const head = <><div className="page-head"><h1 className="title">Gelir / Gider</h1></div><SalesTabs on="kasa" /></>
  if (larp) return <div className="page">{head}<div className="empty">Potansiyel modunda gelir ve giderler gizli. Gerçek rakamlar için modu kapat.</div></div>
  if (state !== 'ok') return <div className="page">{head}<div className="empty">{state === 'load' ? 'Yükleniyor…' : state === 'setup' ? 'Veritabanı kurulumu bekleniyor (057_gelir_gider.sql).' : <>Veriler alınamadı. <button className="btn" onClick={load}>Tekrar dene</button></>}</div></div>

  const out = [
    ...expenses.flatMap((e) => e.expense_payments.map((p) => ({ ...p, amount: Number(p.amount) }))),
    ...debts.flatMap((d) => d.debt_payments.map((p) => ({ ...p, amount: Number(p.amount) }))),
  ]
  const now = monthOf(today())
  const inM = sum(income.filter((p) => monthOf(p.paid_at) === now)), outM = sum(out.filter((p) => monthOf(p.paid_at) === now))
  const paidThis = (e: Expense) => sum(e.expense_payments.filter((p) => monthOf(p.paid_at) === now))
  const live = expenses.filter((e) => e.kind === 'aylik' && e.active)
  const rest = expenses.filter((e) => e.kind === 'tek' || !e.active)
  const fixed = sum(live)
  const left = (d: Debt) => Math.max(0, Number(d.amount) - sum(d.debt_payments))
  // Ödeme önce vadesi geçen kısımdan düşer
  const late = (d: Debt) => Math.max(0, Math.min(left(d), Number(d.overdue) - sum(d.debt_payments)))
  const debt = debts.reduce((s, d) => s + left(d), 0), lateAll = debts.reduce((s, d) => s + late(d), 0)
  const months = [...new Set([now, ...income.map((p) => monthOf(p.paid_at)), ...out.map((p) => monthOf(p.paid_at))])].sort().reverse()
  const newEx = () => { const id = crypto.randomUUID(); setEx({ id, draft: { id, name: '', category: 'Araçlar', amount: 0, kind: 'aylik', due_day: null, active: true, note: null, expense_payments: [] } }) }
  const newDe = () => { const id = crypto.randomUUID(); setDe({ id, draft: { id, name: '', amount: 0, overdue: 0, monthly_interest: null, note: null, debt_payments: [] } }) }
  const curEx = ex && (ex.draft ?? expenses.find((e) => e.id === ex.id)), curDe = de && (de.draft ?? debts.find((d) => d.id === de.id))

  return (
    <div className="page">
      {head}
      {err && <div className="callout" role="alert">{err}</div>}
      <div className="stats">
        <div className="stat"><div className="k">Bu ay gelir</div><div className="v">{tl(inM)}</div></div>
        <div className="stat"><div className="k">Bu ay ödenen</div><div className="v">{tl(outM)}</div></div>
        <div className="stat"><div className="k">Bu ay net</div><div className="v">{tl(inM - outM)}</div></div>
        <div className="stat"><div className="k">Kalan borç</div><div className="v">{tl(debt)}</div>{lateAll > 0 && <div className="delta down">{tl(lateAll)} vadesi geçti</div>}</div>
      </div>

      <div className="fin-h"><h2 className="section">Borçlar</h2><button className="btn" onClick={newDe}>Borç ekle</button></div>
      <div className="list">
        {debts.map((d) => (
          <Row key={d.id} t={d.name} onClick={() => setDe({ id: d.id })} v={tl(left(d))} vs={`kişi başı ${tl(left(d) / 2)}`}
            s={<>{late(d) > 0 && <span className="tag red">{tl(late(d))} vadesi geçti</span>} {d.monthly_interest === null ? 'Faiz tutarı girilmedi' : `Ayda ${tl(d.monthly_interest)} faiz`}</>} />
        ))}
        {!debts.length && <div className="empty">Borç yok</div>}
      </div>

      <div className="fin-h"><h2 className="section">Aylık giderler<span className="sub">{tl(fixed)} / ay · kişi başı {tl(fixed / 2)}</span></h2><button className="btn" onClick={newEx}>Gider ekle</button></div>
      <div className="list">
        {live.map((e) => { const paid = paidThis(e); return (
          <Row key={e.id} t={e.name} onClick={() => setEx({ id: e.id })} v={tl(e.amount)}
            s={[e.category, e.due_day && `ayın ${e.due_day}. günü`].filter(Boolean).join(' · ')}
            vs={paid >= Number(e.amount) ? <span className="tag green">Bu ay ödendi</span> : paid > 0 ? `${tl(paid)} ödendi` : <span className="tag yellow">Ödenecek</span>} />
        ) })}
        {!live.length && <div className="empty">Aylık gider yok</div>}
      </div>

      {rest.length > 0 && <>
        <h2 className="section">Tek seferlik ve biten giderler</h2>
        <div className="list">{rest.map((e) => <Row key={e.id} t={e.name} onClick={() => setEx({ id: e.id })} v={tl(e.amount)} s={[e.category, e.kind === 'aylik' ? 'artık ödenmiyor' : 'tek sefer'].join(' · ')} vs={e.expense_payments.length ? `toplam ${tl(sum(e.expense_payments))} ödendi` : 'ödeme yok'} />)}</div>
      </>}

      <h2 className="section">Gelirler<span className="sub">{tl(sum(income))} tahsil edildi</span></h2>
      <div className="list">
        {income.map((p) => <Row key={p.id} t={p.deals?.leads?.business_name ?? 'Satış'} s={dayName(p.paid_at)} v={tl(p.amount)} />)}
        {!income.length && <div className="empty">Henüz ödeme girilmedi</div>}
      </div>
      <div className="faint" style={{ fontSize: 12, margin: '6px 2px 0' }}>Satışlar sayfasında eklenen ödemeler buraya kendiliğinden düşer.</div>

      <h2 className="section">Aylara göre</h2>
      <div className="list">
        {months.map((m) => { const a = sum(income.filter((p) => monthOf(p.paid_at) === m)), b = sum(out.filter((p) => monthOf(p.paid_at) === m)); return (
          <Row key={m} t={monthName(m)} s={`${tl(a)} gelir · ${tl(b)} ödenen`} v={tl(a - b)} vs="net" />
        ) })}
      </div>

      {curEx && <ExpensePanel key={curEx.id} x={curEx} isNew={!!ex?.draft} save={save} onClose={() => setEx(null)} />}
      {curDe && <DebtPanel key={curDe.id} x={curDe} isNew={!!de?.draft} save={save} onClose={() => setDe(null)} />}
    </div>
  )
}
