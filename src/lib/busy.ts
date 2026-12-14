// Dolu toplantı aralıkları: toplantı saati seçerken çakışan saatler seçilemesin.
// Kural (Burak, 14 Ara): planlı bir toplantıyla arasında en az 30 dk yol payı olmalı,
// yani en erken o toplantının bitişinden 30 dk sonrası; yeni toplantı da (varsayılan 60 dk) bir sonrakine 30 dk kala bitmeli.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useSession } from './session'

export interface Busy { s: number; e: number; flex: boolean; who: string }

export const GAP = 30 * 60000
export const DUR = 60 * 60000

/** t'de başlayan (dur uzunluğundaki) toplantıyı engelleyen dolu aralık. Saati esnek toplantılar engellemez. */
export function blockerAt(busy: Busy[] | undefined, t: number, dur = DUR): Busy | null {
  if (!busy) return null
  for (const b of busy) if (!b.flex && t < b.e + GAP && b.s < t + dur + GAP) return b
  return null
}

/** t engelliyse aynı gün içinde seçilebilecek en erken zaman (5 dk'ya yuvarlı); gün biterse null. */
export function earliestFree(busy: Busy[] | undefined, t: number, dur = DUR): number | null {
  let x = t
  const end = new Date(t); end.setHours(23, 55, 0, 0)
  for (let i = 0; i < 50; i++) {
    const b = blockerAt(busy, x, dur)
    if (!b) return x
    x = Math.ceil((b.e + GAP) / 300000) * 300000
    if (x > end.getTime()) return null
  }
  return null
}

const hm = (ms: number) => new Date(ms).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
export const busyLabel = (b: Busy) => b.flex ? `gün içinde${b.who ? ` (${b.who})` : ''}` : `${hm(b.s)}–${hm(b.e)}${b.who ? ` (${b.who})` : ''}`
export const hhmmOf = hm

/** Planlı toplantıların dolu aralıkları. skip: kendisi (yeniden planlanan toplantı) sayılmasın. */
export function useBusy(skip?: string | null, enabled = true) {
  const { people } = useSession()
  const [busy, setBusy] = useState<Busy[] | undefined>(undefined)
  useEffect(() => {
    if (!enabled) return
    let alive = true
    const d1 = new Date(Date.now() - 86400000).toISOString()
    const d2 = new Date(Date.now() + 400 * 86400000).toISOString()
    const first = (id: string | null) => (people.find((p) => p.id === id)?.full_name ?? '').split(' ')[0]
    ;(async () => {
      const r = await supabase.rpc('busy_slots', { d1, d2, skip: skip ?? null })
      let out: Busy[] | null = null
      if (!r.error && Array.isArray(r.data)) {
        out = (r.data as { starts_at: string; ends_at: string; flex: boolean; who: string }[])
          .map((x) => ({ s: Date.parse(x.starts_at), e: Date.parse(x.ends_at), flex: !!x.flex, who: x.who ?? '' }))
      } else {
        // busy_slots henüz yoksa (055 uygulanmadıysa) görebildiği toplantılardan hesapla
        const q = await supabase.from('meetings').select('id, scheduled_at, duration_min, time_flex, created_by')
          .eq('status', 'planli').gte('scheduled_at', d1).lte('scheduled_at', d2)
        out = ((q.data ?? []) as { id: string; scheduled_at: string | null; duration_min: number | null; time_flex: boolean | null; created_by: string | null }[])
          .filter((m) => m.scheduled_at && m.id !== skip)
          .map((m) => {
            const s = Date.parse(m.scheduled_at!)
            const e = m.time_flex ? new Date(new Date(s).setHours(19, 0, 0, 0)).getTime() : s + (m.duration_min ?? 60) * 60000
            return { s, e, flex: !!m.time_flex, who: first(m.created_by) }
          })
      }
      if (alive) setBusy(out ?? [])
    })()
    return () => { alive = false }
  }, [skip, enabled, people])
  return busy
}
