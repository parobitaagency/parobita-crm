// Akıllı toplantı saati: yeni işletmenin yerine göre, yolu en az uzatan boş saatleri bulur.
// Yol süresi kuş uçuşu mesafeden tahmindir (canlı trafik bilgisi yok), bu yüzden park/bina payı eklenir.
import { km, type Pt } from './geo'
import { pauseOn } from './pause'

export interface Stop { s: number; e: number; flex: boolean; who: string; at?: Pt | null; name?: string; gap?: number }
export interface Tip { t: number; why: string }

const MIN = 60000
export const DUR = 60 * MIN
/** İki toplantı arasında her zaman kalan en az süre: uzayan toplantı + yol */
export const MIN_GAP = 30 * MIN
const DAY_START = 10, LAST_END = 19, MAX_PER_DAY = 6, LOOKAHEAD = 10
// Her yıl aynı güne gelen resmî tatiller (dini bayramlar her yıl değiştiği için burada yok)
const HOLIDAYS = ['01-01', '04-23', '05-01', '05-19', '07-15', '08-30', '10-29']
const p2 = (n: number) => String(n).padStart(2, '0')
export const isHoliday = (d: Date) => HOLIDAYS.includes(`${p2(d.getMonth() + 1)}-${p2(d.getDate())}`)

/** Tahmini sürüş (dk): kuş uçuşu × 1,3 yol, ~28 km/sa gündüz trafiği. Yer bilinmiyorsa null. */
export function driveMin(a?: Pt | null, b?: Pt | null): number | null {
  const k = km(a, b)
  return k == null ? null : Math.max(3, Math.round((k * 1.3 / 28) * 60))
}
/** İki toplantı arasında bırakılacak süre: yol + 10 dk park payı, 5 dk'ya yukarı yuvarlı, en az 30 dk. */
export function gapMs(a?: Pt | null, b?: Pt | null): number {
  const m = driveMin(a, b)
  return m == null ? MIN_GAP : Math.max(MIN_GAP, Math.ceil((m + 10) / 5) * 5 * MIN)
}

export function suggest(stops: Stop[], target: Pt | null, base: Pt | null, now = Date.now(), count = 3): Tip[] {
  const cost = (a?: Pt | null, b?: Pt | null) => driveMin(a, b) ?? 20
  const all: (Tip & { score: number; day: number })[] = []
  // Bugün önerilmez (arama günü bölünmesin); istenirse elle seçilir
  for (let i = 1; i <= LOOKAHEAD; i++) {
    const day = new Date(now); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() + i)
    if (day.getDay() === 0 || isHoliday(day) || pauseOn(day)) continue
    const next = new Date(day); next.setDate(next.getDate() + 1)
    const same = stops.filter((b) => b.s >= day.getTime() && b.s < next.getTime())
    if (same.length >= MAX_PER_DAY) continue
    const fixed = same.filter((b) => !b.flex).sort((a, b) => a.s - b.s)
    for (let m = DAY_START * 60; m * MIN + DUR <= LAST_END * 60 * MIN; m += 30) {
      const x = new Date(day); x.setHours(0, m, 0, 0)
      const t = x.getTime()
      if (fixed.some((b) => t < b.e + gapMs(b.at, target) && b.s < t + DUR + gapMs(target, b.at))) continue
      const prev = [...fixed].reverse().find((b) => b.e <= t), after = fixed.find((b) => b.s >= t + DUR)
      const from = prev ? prev.at : base, to = after ? after.at : base
      // Bu toplantı yolu ne kadar uzatıyor? (boş günde: ofisten gidiş-dönüş)
      const detour = cost(from, target) + cost(target, to) - (prev || after ? cost(from, to) : 0)
      // Araya giren boş bekleme
      const idle = Math.min(
        prev ? (t - prev.e - gapMs(prev.at, target)) / MIN : Infinity,
        after ? (after.s - t - DUR - gapMs(target, after.at)) / MIN : Infinity)
      const score = detour + (Number.isFinite(idle) ? idle * 0.25 : 0) + i * 3 + (day.getMonth() === 11 && day.getDate() === 31 ? 15 : 0) // yılbaşı arifesi: esnaf yoğun
      const near = [prev, after].filter((b): b is Stop => !!b)
        .map((b) => ({ b, d: driveMin(b.at, target) })).filter((n) => n.d != null).sort((a, b) => a.d! - b.d!)[0]
      const why = near ? `${near.b.name || 'diğer toplantı'} ${near.b === prev ? 'sonrası' : 'öncesi'} · yola ${detour <= 1 ? 'hiç eklemiyor' : `+${Math.round(detour)} dk`}`
        : fixed.length ? 'diğer toplantıların arasına uyuyor' : same.length ? 'saatli toplantı yok' : 'gün boş'
      all.push({ t, why, score, day: day.getTime() })
    }
  }
  all.sort((a, b) => a.score - b.score || a.t - b.t)
  // En iyi saat + alternatifler: aynı güne ikinci öneri ancak o gün belirgin şekilde daha yakınsa (15 puan) ve 2 saat arayla
  const out: typeof all = []
  while (out.length < count) {
    let best: (typeof all)[number] | null = null, bs = Infinity
    for (const c of all) {
      if (out.some((o) => Math.abs(o.t - c.t) < 120 * MIN)) continue
      if (out.filter((o) => o.day === c.day).length >= 2) continue // müşteri o gün uygun değilse başka gün de olsun
      const v = c.score + 15 * out.filter((o) => o.day === c.day).length
      if (v < bs) { bs = v; best = c }
    }
    if (!best) break
    out.push(best)
  }
  return out.map(({ t, why }) => ({ t, why }))
}

export interface DayPlan { day: number; free: [number, number][]; stops: { s: number; flex: boolean; name: string; drive: number | null }[] }

/** Telefondayken bakılacak takvim: her gün için bu işletmeyle toplantının BAŞLAYABİLECEĞİ saat aralıkları ve o günün toplantıları. */
export function dayPlans(stops: Stop[], target: Pt | null, now = Date.now(), count = 5): DayPlan[] {
  const out: DayPlan[] = []
  for (let i = 0; i < 14 && out.length < count; i++) {
    const day = new Date(now); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() + i)
    if (day.getDay() === 0 || isHoliday(day) || pauseOn(day)) continue
    const next = new Date(day); next.setDate(next.getDate() + 1)
    const same = stops.filter((b) => b.s >= day.getTime() && b.s < next.getTime()).sort((a, b) => a.s - b.s)
    const free: [number, number][] = []
    for (let m = DAY_START * 60; m * MIN + DUR <= LAST_END * 60 * MIN; m += 15) {
      const x = new Date(day); x.setHours(0, m, 0, 0)
      const t = x.getTime()
      const ok = t >= now + 60 * MIN && !same.some((b) => !b.flex && t < b.e + gapMs(b.at, target) && b.s < t + DUR + gapMs(target, b.at))
      if (!ok) continue
      const last = free[free.length - 1]
      if (last && t - last[1] <= 15 * MIN) last[1] = t; else free.push([t, t])
    }
    if (i === 0 && !free.length && !same.length) continue
    out.push({ day: day.getTime(), free, stops: same.map((b) => ({ s: b.s, flex: b.flex, name: b.name || b.who || 'Dolu', drive: driveMin(b.at, target) })) })
  }
  return out
}
