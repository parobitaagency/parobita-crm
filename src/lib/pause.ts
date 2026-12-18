/** Arama molaları (gün dahil, yerel tarih). Bu günlerde günlük arama hedefi gösterilmez ve seri bozulmaz. Mola kendiliğinden biter. */
const PAUSES = [{ from: '2026-12-19', to: '2026-12-27', why: "Korhan'ın finalleri" }]

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const pauseOn = (d = new Date()) => PAUSES.find((p) => key(d) >= p.from && key(d) <= p.to) ?? null
export const pauseEnd = (p: { to: string }) => new Date(p.to + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })
