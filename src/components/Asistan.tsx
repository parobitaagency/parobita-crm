import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Panel from './Panel'
import { supabase } from '../lib/supabase'
import { useSession } from '../lib/session'

// CRM asistanı (Gemini ücretsiz katman, sunucuda `asistan` edge function). Yazma işleri "Onayla" ile çalışır.
const FN = 'https://lzxkowlecpiwvbwrjqxs.supabase.co/functions/v1/asistan'
const KEY = 'sb_publishable_-cMxpW6ET4taE0in1oE7iw_sDDVtR4m'

interface Msg { role: 'user' | 'assistant'; content: string; pending?: { id: string; label: string; state?: 'ok' | 'no' | 'busy' }[] }
interface Req { id: number; user_id: string; request: string; summary: string; status: string; created_at: string }

async function call(body: unknown): Promise<{ reply?: string; error?: string; pending?: { id: string; label: string }[] }> {
  if (!navigator.onLine) return { reply: 'İnternet yok. Asistan internet gelince çalışır.' }
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), 45000)
  try {
    // Önce doğrudan depodan oku (getSession iOS'ta kilitte takılabiliyor), olmazsa getSession
    let token: string | undefined
    try { token = JSON.parse(localStorage.getItem('sb-lzxkowlecpiwvbwrjqxs-auth-token') || 'null')?.access_token } catch { /* yok */ }
    const exp = (() => { try { return JSON.parse(atob(token!.split('.')[1])).exp * 1000 } catch { return 0 } })()
    if (!token || exp < Date.now() + 30000) {
      const sess = await Promise.race([supabase.auth.getSession(), new Promise<never>((_, rej) => setTimeout(() => rej(new Error('oturum')), 8000))])
      token = sess.data.session?.access_token
    }
    if (!token) return { reply: 'Oturum bulunamadı, uygulamayı kapatıp aç.' }
    // offlineFetch'i atla: asistan çağrısı kuyruğa girmemeli
    const r = await fetch(FN, { method: 'POST', signal: ac.signal, headers: { Authorization: `Bearer ${token}`, apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const txt = await r.text()
    try { return JSON.parse(txt) } catch { return { reply: `Sunucu hatası (${r.status}).` } }
  } catch (e) {
    const m = (e as Error).name === 'AbortError' ? 'Cevap 45 saniyede gelmedi.' : (e as Error).message === 'oturum' ? 'Oturum okunamadı.' : 'Sunucuya ulaşılamadı.'
    return { reply: `${m} VPN/WARP açıksa kapatıp tekrar dene.` }
  } finally { clearTimeout(timer) }
}

const md = (s: string) => s.split('\n').map((line, i) => {
  const parts = line.split(/(\*\*[^*]+\*\*)/g).map((p, j) => (p.startsWith('**') && p.endsWith('**') ? <b key={j}>{p.slice(2, -2)}</b> : p))
  return <div key={i} className={line.trim().startsWith('- ') || /^\d+\./.test(line.trim()) ? 'ai-li' : undefined}>{parts.length ? parts : ' '}</div>
})

export default function Asistan() {
  const { me, people } = useSession()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'sohbet' | 'istek'>('sohbet')
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [reqs, setReqs] = useState<Req[]>([])
  const list = useRef<HTMLDivElement>(null)
  const isBurak = !!me?.full_name.startsWith('Burak')
  const waiting = reqs.filter((r) => r.status === 'bekliyor').length

  const loadReqs = () => { if (isBurak) supabase.from('feature_requests').select('*').order('created_at', { ascending: false }).limit(50).then(({ data }) => setReqs((data ?? []) as Req[])) }
  useEffect(loadReqs, [isBurak, open]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open || msgs.length) return
    supabase.from('ai_messages').select('role,content').order('created_at', { ascending: false }).limit(30).then(({ data }) => setMsgs(((data ?? []) as Msg[]).reverse()))
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }) }, [msgs, busy])

  if (!me) return null

  const send = async (t = text) => {
    const q = t.trim(); if (!q || busy) return
    setText(''); setMsgs((m) => [...m, { role: 'user', content: q }]); setBusy(true)
    const r = await call({ text: q })
    setMsgs((m) => [...m, { role: 'assistant', content: r.reply ?? r.error ?? 'Hata', pending: r.pending }])
    setBusy(false)
  }
  const decide = async (mi: number, pi: number, ok: boolean) => {
    const p = msgs[mi].pending![pi]
    setMsgs((m) => m.map((x, i) => (i === mi ? { ...x, pending: x.pending!.map((y, j) => (j === pi ? { ...y, state: 'busy' } : y)) } : x)))
    const r = await call({ confirm: p.id, ok })
    setMsgs((m) => [...m.map((x, i) => (i === mi ? { ...x, pending: x.pending!.map((y, j) => (j === pi ? { ...y, state: ok ? 'ok' as const : 'no' as const } : y)) } : x)), { role: 'assistant' as const, content: r.reply ?? r.error ?? 'Hata' }])
    if (ok) loadReqs()
  }
  const setReq = async (id: number, status: string) => {
    await supabase.from('feature_requests').update({ status, decided_at: new Date().toISOString() } as never).eq('id', id)
    loadReqs()
  }
  const nameOf = (id: string) => people.find((p) => p.id === id)?.full_name.split(' ')[0] ?? ''

  const SUGGEST = ['Bu hafta kaç arama yaptık?', 'Yarın toplantım var mı?', 'Bugün kimi tekrar aramalıyım?', 'Maraton nasıl çalışıyor?']

  return (
    <>
      <button className="ai-fab" onClick={() => setOpen(true)} aria-label="Asistan">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9z" /><path d="M18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" opacity=".7" /></svg>
        {isBurak && waiting > 0 && <span className="ai-badge">{waiting}</span>}
      </button>
      {open && createPortal(
        <Panel onClose={() => setOpen(false)} actions={isBurak ? (
          <div className="seg">
            <button className={tab === 'sohbet' ? 'on' : ''} onClick={() => setTab('sohbet')}>Asistan</button>
            <button className={tab === 'istek' ? 'on' : ''} onClick={() => setTab('istek')}>İstekler{waiting ? ` · ${waiting}` : ''}</button>
          </div>) : undefined}>
          {tab === 'sohbet' ? (
            <div className="ai-wrap">
              <div className="ai-list" ref={list}>
                {msgs.length === 0 && (
                  <div className="ai-empty">
                    <div className="ai-hello">Ne yapalım?</div>
                    <div className="faint">CRM’le ilgili sor ya da “Tuğçem Çiçek’i yarın 3’te toplantı yap” gibi iş ver. Bir şey değişmeden önce onayını isterim.</div>
                    <div className="ai-sugs">{SUGGEST.map((s) => <button key={s} className="chip" onClick={() => send(s)}>{s}</button>)}</div>
                  </div>
                )}
                {msgs.map((m, i) => (
                  <div key={i} className={'ai-msg ' + m.role}>
                    <div className="ai-bubble">{m.role === 'assistant' ? md(m.content) : m.content}</div>
                    {m.pending?.map((p, j) => (
                      <div key={p.id} className="ai-card">
                        <div>{p.label}</div>
                        {!p.state && <div className="ai-card-btns"><button className="btn ghost" onClick={() => decide(i, j, false)}>İptal</button><button className="btn primary" onClick={() => decide(i, j, true)}>Onayla</button></div>}
                        {p.state === 'busy' && <div className="faint">…</div>}
                        {p.state === 'ok' && <div className="faint">✓ Onaylandı</div>}
                        {p.state === 'no' && <div className="faint">İptal edildi</div>}
                      </div>
                    ))}
                  </div>
                ))}
                {busy && <div className="ai-msg assistant"><div className="ai-bubble ai-typing"><i /><i /><i /></div></div>}
              </div>
              <form className="ai-input" onSubmit={(e) => { e.preventDefault(); send() }}>
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Bir şey sor ya da iş ver…" enterKeyHint="send" />
                <button className="btn primary" disabled={!text.trim() || busy}>↑</button>
              </form>
            </div>
          ) : (
            <div className="ai-reqs">
              {reqs.length === 0 && <div className="empty">Henüz istek yok. Asistan, uygulamada olmayan bir değişiklik istenirse buraya düşürür.</div>}
              {reqs.map((r) => (
                <div key={r.id} className={'ai-req ' + r.status}>
                  <div className="ai-req-top"><b>{r.summary}</b><span className="tag">{r.status === 'bekliyor' ? 'Bekliyor' : r.status === 'onaylandi' ? 'Onaylandı → Claude' : r.status === 'reddedildi' ? 'Reddedildi' : 'Yapıldı ✓'}</span></div>
                  <div className="faint" style={{ fontSize: 13 }}>{nameOf(r.user_id)} · {new Date(r.created_at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })} · “{r.request}”</div>
                  {r.status === 'bekliyor' && <div className="ai-card-btns"><button className="btn ghost" onClick={() => setReq(r.id, 'reddedildi')}>Reddet</button><button className="btn primary" onClick={() => setReq(r.id, 'onaylandi')}>Onayla</button></div>}
                </div>
              ))}
              {reqs.some((r) => r.status === 'onaylandi') && <div className="faint" style={{ fontSize: 13, marginTop: 8 }}>Onaylananları yaptırmak için Claude’a “istekler” yazman yeterli.</div>}
            </div>
          )}
        </Panel>, document.body)}
    </>
  )
}
