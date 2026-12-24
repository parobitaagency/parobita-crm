// Dolu toplantı aralıkları: toplantı saati seçerken çakışan saatler seçilemesin.
// Kural (Burak, 24 Ara): iki toplantı arasındaki süre mesafeye göre belirlenir (lib/slots.ts gapMs), en az 30 dk.
// Yer bilinmiyorsa 30 dk varsayılır.
import { useEffect, useMemo, useState } from 'react'
import { supabase, shortName } from './supabase'
import { useSession } from './session'
import { useBase, type Pt } from './geo'
import { DUR, MIN_GAP, gapMs, suggest, type Stop, type Tip } from './slots'

export type Busy = Stop
const gapOf = (b: Busy) => b.gap ?? MIN_GAP

/** t'de başlayan (dur uzunluğundaki) toplantıyı engelleyen dolu aralık. Saati esnek toplantılar engellemez. */
export function blockerAt(busy: Busy[] | undefined, t: number, dur = DUR): Busy | null {
  if (!busy) return null
  for (const b of busy) if (!b.flex && t < b.e + gapOf(b) && b.s < t + dur + gapOf(b)) return b
  return null
}

/** t engelliyse aynı gün içinde seçilebilecek en erken zaman (5 dk'ya yuvarlı); gün biterse null. */
export function earliestFree(busy: Busy[] | undefined, t: number, dur = DUR): number | null {
  let x = t
  const end = new Date(t); end.setHours(23, 55, 0, 0)
  for (let i = 0; i < 50; i++) {
    const b = blockerAt(busy, x, dur)
    if (!b) return x
    x = Math.ceil((b.e + gapOf(b)) / 300000) * 300000
    if (x > end.getTime()) return null
  }
  return null
}

const hm = (ms: number) => new Date(ms).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
export const busyLabel = (b: Busy) => b.flex ? `gün içinde${b.who ? ` (${b.who})` : ''}` : `${hm(b.s)}–${hm(b.e)}${b.who ? ` (${b.who})` : ''}`
export const gapLabel = (b: Busy) => `${Math.round(gapOf(b) / 60000)} dk`
export const hhmmOf = hm

type Row = { id: string; scheduled_at: string | null; duration_min: number | null; time_flex: boolean | null; created_by: string | null; leads: { business_name: string; lat: number | null; lng: number | null } | null }

/** Planlı toplantıların dolu aralıkları. skip: kendisi (yeniden planlanan toplantı) sayılmasın. target: yeni toplantının yeri. */
export function useBusy(skip?: string | null, enabled = true, target?: Pt | null) {
  const { people, me } = useSession()
  const [raw, setRaw] = useState<Busy[] | undefined>(undefined)
  const owner = me?.role === 'owner'
  useEffect(() => {
    if (!enabled) return
    let alive = true
    const d1 = new Date(Date.now() - 86400000).toISOString()
    const d2 = new Date(Date.now() + 400 * 86400000).toISOString()
    const first = (id: string | null) => shortName(people.find((p) => p.id === id))
    const visible = async () => {
      const q = await supabase.from('meetings').select('id, scheduled_at, duration_min, time_flex, created_by, leads(business_name, lat, lng)')
        .eq('status', 'planli').gte('scheduled_at', d1).lte('scheduled_at', d2)
      if (q.error) return null
      return ((q.data ?? []) as unknown as Row[]).filter((m) => m.scheduled_at && m.id !== skip).map((m): Busy => {
        const s = Date.parse(m.scheduled_at!)
        const e = m.time_flex ? new Date(new Date(s).setHours(19, 0, 0, 0)).getTime() : s + (m.duration_min ?? 60) * 60000
        const l = m.leads
        return { s, e, flex: !!m.time_flex, who: first(m.created_by), name: l?.business_name, at: l?.lat != null && l.lng != null ? { lat: l.lat, lng: l.lng } : null }
      })
    }
    ;(async () => {
      let out: Busy[] | null = null
      // Kurucular bütün toplantıları yerleriyle görür; arayıcı başkasınınkini göremez, isimsiz ve yersiz aralıkları alır
      if (!owner) {
        const r = await supabase.rpc('busy_slots', { d1, d2, skip: skip ?? null })
        if (!r.error && Array.isArray(r.data)) out = (r.data as { starts_at: string; ends_at: string; flex: boolean; who: string }[])
          .map((x) => ({ s: Date.parse(x.starts_at), e: Date.parse(x.ends_at), flex: !!x.flex, who: x.who ?? '' }))
      }
      out ??= await visible()
      if (alive) setRaw(out ?? undefined)
    })().catch(() => { /* çevrimdışı */ })
    return () => { alive = false }
  }, [skip, enabled, people, owner])
  const lat = target?.lat, lng = target?.lng
  return useMemo(() => raw?.map((b) => ({ ...b, gap: gapMs(b.at, lat != null && lng != null ? { lat, lng } : null) })), [raw, lat, lng])
}

/** Yolu en az uzatan boş saatler (en iyi 3). Sadece kurucular: arayıcıda diğer toplantıların yeri yok. */
export function useTips(busy: Busy[] | undefined, target?: Pt | null): Tip[] {
  const base = useBase()
  const { me } = useSession()
  const lat = target?.lat, lng = target?.lng
  return useMemo(() => (busy && me?.role === 'owner' && lat != null && lng != null ? suggest(busy, { lat, lng }, base) : []), [busy, me?.role, lat, lng, base])
}

export const tipLabel = (t: number) => `${new Date(t).toLocaleDateString('tr-TR', { weekday: 'long' })} ${new Date(t).getDate()} · ${hm(t)}`
