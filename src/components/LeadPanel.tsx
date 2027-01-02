import { useEffect, useState } from 'react'
import Panel, { Prop } from './Panel'
import WhenPicker, { type When } from './WhenPicker'
import { fmtWhen } from '../lib/when'
import { STATUS, supabase, telHref, waLink, type Lead, type LeadStatus, shortName } from '../lib/supabase'
import { useSession } from '../lib/session'
import { blockerAt, busyLabel, gapLabel, useBusy, useTips } from '../lib/busy'
import { busUrl, geocodeMissing, mapUrl } from '../lib/geo'
import { badNiche, NICHES, nicheOf } from '../lib/niche'

export type Outcome = 'acmadi' | 'sonra_ara' | 'red' | 'toplanti' | 'wp' | 'uzun_vade' | 'gecersiz'
const OUTCOMES: { k: Outcome; e: string; l: string }[] = [
  { k: 'toplanti', e: '✅', l: 'Toplantı' },
  { k: 'red', e: '❌', l: 'Red' },
  { k: 'acmadi', e: '⏸️', l: 'Açmadı' },
  { k: 'sonra_ara', e: '⚠️', l: 'Sonra ara' },
  { k: 'wp', e: '📲', l: 'WhatsApp’tan bilgi' },
  { k: 'uzun_vade', e: '⏳', l: 'Uzun vade' },
  { k: 'gecersiz', e: '🚫', l: 'Yanlış no / kapalı' },
]
const QUICK: Partial<Record<Outcome, [string, number][]>> = {
  sonra_ara: [['1 saat', 1 / 24], ['Yarın', 1], ['3 gün', 3]],
  wp: [['2 gün', 2], ['1 hafta', 7], ['2 hafta', 14]],
  uzun_vade: [['1 ay', 30], ['3 ay', 91], ['6 ay', 182]],
}
const DEF_DAYS: Partial<Record<Outcome, number>> = { sonra_ara: 1, wp: 2, uzun_vade: 91 }
const inDays = (d: number) => { const x = new Date(Date.now() + d * 86400000); if (d >= 1) x.setHours(10, 0, 0, 0); return x.toISOString() }

export default function LeadPanel({ lead, onClose, onSaved, initialOutcome }: { lead: Lead; onClose: () => void; onSaved: (l: Lead) => void; initialOutcome?: Outcome }) {
  const { me, people, refreshBadges } = useSession()
  const [l, setL] = useState<Lead>(lead)
  const [outcome, setOutcome] = useState<Outcome | null>(initialOutcome ?? null)
  const [when, setWhen] = useState<When>({ iso: null, flex: false })
  const [unknown, setUnknown] = useState(false)
  const [contact, setContact] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const at = l.lat != null && l.lng != null ? { lat: l.lat, lng: l.lng } : null
  const slots = useBusy(null, outcome === 'toplanti', at)
  const tips = useTips(slots, at)
  // Konumu henüz bulunmamışsa öneri çıkabilsin diye hemen bul
  useEffect(() => { if (outcome === 'toplanti' && l.lat == null) geocodeMissing([l], (_, p) => setL((x) => ({ ...x, ...p }))) }, [outcome]) // eslint-disable-line react-hooks/exhaustive-deps

  const patch = async (p: Partial<Lead>) => {
    const next = { ...l, ...p }
    setL(next)
    const { error } = await supabase.from('leads').update(p).eq('id', l.id)
    if (error) setErr(error.message); else onSaved(next)
  }

  const save = async () => {
    if (!outcome || !me) return
    setBusy(true); setErr('')
    const { error } = await supabase.from('calls').insert({ lead_id: l.id, user_id: me.id, outcome, note: note || null, called_at: new Date().toISOString() })
    if (error) { setErr(error.message); setBusy(false); return }
    if (outcome === 'toplanti') {
      if (!when.iso) { setErr('Toplantı gününü seç.'); setBusy(false); return }
      const b = !when.flex ? blockerAt(slots, Date.parse(when.iso)) : null
      if (b) { setErr(`Bu saat dolu (${busyLabel(b)}). Yol için ${gapLabel(b)} ara gerekiyor, başka saat seç.`); setBusy(false); return }
      const { error: e2 } = await supabase.from('meetings').insert({
        lead_id: l.id, created_by: me.id, attendees: [me.id],
        scheduled_at: when.iso, time_flex: when.flex, contact_unknown: unknown && !contact.trim(), contact_name: contact.trim() || null, notes: note || null,
      })
      if (e2) { setErr(e2.message); setBusy(false); return }
    }
    let cb = l.call_back_at
    if (outcome in DEF_DAYS) {
      cb = when.iso ?? inDays(DEF_DAYS[outcome]!)
      await supabase.from('leads').update({ call_back_at: cb }).eq('id', l.id)
    }
    const next: Lead = { ...l, status: outcome as LeadStatus, call_back_at: cb }
    onSaved(next)
    refreshBadges()
    setBusy(false)
    onClose()
  }

  const st = STATUS[l.status]
  return (
    <Panel onClose={onClose}>
      <h1>{l.business_name}</h1>
      <div className="props">
        <Prop k="Durum"><span className={'tag ' + st.tone}>{st.icon} {st.label}</span></Prop>
        <Prop k="Telefon">
          <input defaultValue={l.phone ?? ''} onBlur={(e) => e.target.value !== (l.phone ?? '') && patch({ phone: e.target.value || null })} />
        </Prop>
        <Prop k="Niş"><input list="nisler" placeholder="Niş seç ya da yaz" defaultValue={nicheOf(l) ?? ''} onBlur={(e) => {
          const n = e.target.value.trim()
          if (badNiche(n)) e.target.value = nicheOf(l) ?? '' // boş ya da "Diğer" kaydedilmez
          else if (n !== l.niche) patch({ niche: n })
        }} /><datalist id="nisler">{NICHES.map((n) => <option key={n} value={n} />)}</datalist></Prop>
        <Prop k="Semt"><input defaultValue={l.district ?? ''} onBlur={(e) => patch({ district: e.target.value || null })} /></Prop>
        <Prop k="Adres"><span className="muted">{l.address || '—'}</span></Prop>
        <Prop k="Puan">{l.rating ? `★ ${l.rating}` : '—'}{l.review_count ? <span className="faint">&nbsp;· {l.review_count} yorum</span> : null}</Prop>
        <Prop k="Harita">{l.maps_url ? <a href={mapUrl(l)!} target="_blank" rel="noreferrer">Google Maps’te aç ↗</a> : '—'}</Prop>
        {busUrl(l) && <Prop k="Ulaşım"><a href={busUrl(l)!} target="_blank" rel="noreferrer">🚌 Metro ve otobüs tarifi ↗</a></Prop>}
        {me?.role === 'owner' && (
          <Prop k="Atanan">
            <select value={l.assigned_to ?? ''} onChange={(e) => patch({ assigned_to: e.target.value || null })}>
              <option value="">—</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
            </select>
          </Prop>
        )}
        {l.call_back_at && <Prop k="Tekrar ara">{fmtWhen(l.call_back_at)}</Prop>}
        <Prop k="Not">
          <textarea rows={2} defaultValue={l.notes ?? ''} onBlur={(e) => e.target.value !== (l.notes ?? '') && patch({ notes: e.target.value || null })} />
        </Prop>
      </div>

      {l.phone && <a className="btn primary big" style={{ width: '100%' }} href={telHref(l.phone)}>☎︎ Ara · {l.phone}</a>}

      <div className="divider" />
      <div className="muted" style={{ fontSize: 13 }}>Arama sonucu</div>
      <div className="outcomes">
        {OUTCOMES.map((o) => (
          <button key={o.k} className={'outcome' + (outcome === o.k ? ' on' : '')} onClick={() => setOutcome(o.k)}>
            <span className="e">{o.e}</span>{o.l}
          </button>
        ))}
      </div>

      {outcome && (outcome === 'toplanti' || outcome in DEF_DAYS) && (
        <div className="field">
          <label>{outcome === 'toplanti' ? 'Toplantı günü ve saati' : outcome === 'wp' ? 'Mesajdan sonra ne zaman tekrar arayalım?' : outcome === 'uzun_vade' ? 'Ne zaman tekrar deneyelim?' : 'Ne zaman tekrar aranacak?'}</label>
          <WhenPicker value={when} onChange={setWhen} allowFlex={outcome === 'toplanti'} defaultHour={outcome === 'toplanti' ? 14 : 10} busy={outcome === 'toplanti' ? slots : undefined} tips={outcome === 'toplanti' ? tips : undefined}
            quick={QUICK[outcome]?.map(([lbl, d]) => [lbl, () => ({ iso: inDays(d), flex: false })])} />
        </div>
      )}
      {outcome === 'wp' && l.phone && me && (
        <a className="btn big" style={{ width: '100%', marginBottom: 8 }} href={waLink(l.phone, shortName(me))} target="_blank" rel="noreferrer"
          onClick={() => supabase.from('leads').update({ wa_sent_at: new Date().toISOString() }).eq('id', l.id).then(() => {})}>💬 Şimdi WhatsApp’tan gönder</a>
      )}
      {outcome === 'gecersiz' && <div className="callout neutral"><span className="ic">🚫</span>Bu numara arama listesinden çıkar.</div>}
      {outcome === 'toplanti' && (
        <div className="field">
          <label>Yetkilinin adı</label>
          <div className="row-input">
            <input className="input" value={contact} onChange={(e) => { setContact(e.target.value); setUnknown(false) }} placeholder="Örn. Büşra Hanım" />
            <button type="button" className={'chip' + (unknown ? ' on' : '')} onClick={() => { setUnknown(!unknown); setContact('') }}>Bilinmiyor</button>
          </div>
        </div>
      )}
      {outcome === 'toplanti' && !contact.trim() && !unknown && (
        <div className="callout"><span className="ic">⚠️</span>İsim girilmezse toplantı “eksik bilgi” olarak hatırlatılır. Bilmiyorsan “Bilinmiyor”a bas.</div>
      )}
      {outcome && (
        <>
          <div className="field">
            <label>Not (isteğe bağlı)</label>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <button className="btn primary big" style={{ width: '100%' }} disabled={busy} onClick={save}>Kaydet</button>
        </>
      )}
      {err && <div className="err">{err}</div>}
    </Panel>
  )
}
