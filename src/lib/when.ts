// Tarih/saat: Türkçe serbest metni çözme ve okunur biçimde yazma

export const DAYS_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt']
export const DAYS_LONG = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi']
const MONTHS = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık']

export const FLEX_HOUR = 10 // esnek toplantı kaydı bu saate yazılır, ekranda "Gün içinde" görünür

const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
export const dayDiff = (d: Date) => Math.round((startOfDay(d).getTime() - startOfDay(new Date()).getTime()) / 86400000)
const pad = (n: number) => String(n).padStart(2, '0')
export const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

/** "Bugün", "Yarın", "Perşembe", "12 Ara Cuma" */
export function dayName(d: Date, short = false) {
  const n = dayDiff(d)
  if (n === 0) return 'Bugün'
  if (n === 1) return 'Yarın'
  if (n === -1) return 'Dün'
  const wd = (short ? DAYS_SHORT : DAYS_LONG)[d.getDay()]
  if (n > 1 && n < 7) return wd
  const md = d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })
  return short ? `${md}` : `${md} ${wd}`
}

/** Toplantı/takip zamanı: "Bugün 15:00", "Perşembe · gün içinde", "12 Ara Cuma 14:30" */
export function fmtWhen(iso: string | null | undefined, flex = false, short = false) {
  if (!iso) return 'Zaman yok'
  const d = new Date(iso)
  return `${dayName(d, short)} ${flex ? (short ? '· gün içi' : '· gün içinde') : hhmm(d)}`
}

/** Sadece saat sütunu için: "15:00" ya da "Gün içi" */
export const fmtClock = (iso: string | null | undefined, flex = false) => (!iso ? '—' : flex ? 'Gün içi' : hhmm(new Date(iso)))

export interface Parsed { date: Date | null; hour: number | null; minute: number; flex: boolean }

const norm = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[’'`]/g, "'").replace(/\s+/g, ' ').trim()

/** "perşembe 3 gibi", "yarın öğleden sonra", "haftaya salı 14.30", "12 aralık", "kafana göre gel" */
export function parseWhen(input: string, now = new Date()): Parsed | null {
  const s = norm(input)
  if (!s) return null
  const out: Parsed = { date: null, hour: null, minute: 0, flex: false }

  if (/(kafana göre|ne zaman istersen|istediğin (saat|zaman)|gün içinde|gün içi|müsait ol|esnek|herhangi bir saat|uygun ol|fark etmez|farketmez)/.test(s)) out.flex = true

  // --- gün --- (bulunan tarih parçası metinden çıkarılır ki saat sanılmasın)
  const today = startOfDay(now)
  const add = (n: number) => { const d = new Date(today); d.setDate(d.getDate() + n); return d }
  const next = /(haftaya|gelecek hafta|önümüzdeki hafta|sonraki hafta)/.test(s)
  let rest = s
  const take = (frag: string) => { rest = rest.replace(frag, ' ') }
  const fix = (d: Date) => { if (d < today) d.setFullYear(d.getFullYear() + 1); return d }
  let m: RegExpMatchArray | null
  if ((m = s.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b|\b(\d{1,2})\.(\d{1,2})\.(\d{2,4})\b|\b(\d{1,2})\.(0?[1-9]|1[0-2])\b(?![.:]\d)/))) {
    const dd = +(m[1] ?? m[4] ?? m[7]), mo = +(m[2] ?? m[5] ?? m[8])
    if (dd >= 1 && dd <= 31) { out.date = fix(new Date(now.getFullYear(), mo - 1, dd)); take(m[0]) }
  }
  if (!out.date) for (let i = 0; i < 12; i++) {
    const mm = s.match(new RegExp(`(\\d{1,2})\\s*${MONTHS[i]}\\S*`))
    if (mm) { out.date = fix(new Date(now.getFullYear(), i, +mm[1])); take(mm[0]); break }
  }
  if (!out.date && (m = s.match(/ayın (\d{1,2})\S*/))) {
    const d = new Date(now.getFullYear(), now.getMonth(), +m[1]); if (d < today) d.setMonth(d.getMonth() + 1); out.date = d; take(m[0])
  }
  if (!out.date && (m = s.match(/(\d+)\s*gün sonra/))) { out.date = add(+m[1]); take(m[0]) }
  if (!out.date && (m = s.match(/(\d+|bir|iki|üç)\s*hafta sonra/))) { out.date = add(7 * (({ bir: 1, iki: 2, üç: 3 } as Record<string, number>)[m[1]] ?? +m[1])); take(m[0]) }
  if (!out.date) {
    if (/\bbugün\b|\bbu gün\b/.test(s)) out.date = add(0)
    else if (/öbür gün|ertesi gün|yarından sonra/.test(s)) out.date = add(2)
    else if (/\byarın/.test(s)) out.date = add(1)
  }
  if (!out.date) {
    const names: [RegExp, number][] = [[/pazartesi/, 1], [/salı/, 2], [/çarşamba/, 3], [/perşembe/, 4], [/cumartesi/, 6], [/\bcuma(?!rtesi)/, 5], [/\bpazar(?!tesi)/, 0]]
    for (const [re, wd] of names) if (re.test(s)) {
      const iso = (x: number) => (x + 6) % 7 // Pzt=0 … Paz=6
      if (next) { const mon = add(7 - iso(today.getDay())); mon.setDate(mon.getDate() + iso(wd)); out.date = mon }
      else out.date = add((wd - today.getDay() + 7) % 7 || 7)
      break
    }
  }
  if (!out.date && next) out.date = add(7)

  // --- saat ---
  const pm = /(öğleden sonra|öğlenden sonra|akşam|ikindi)/.test(s)
  const am = /(sabah|öğleden önce|öğlenden önce)/.test(s)
  if ((m = rest.match(/\b(\d{1,2})[:.](\d{2})\b/)) && +m[1] < 24 && +m[2] < 60) { out.hour = +m[1]; out.minute = +m[2] }
  else if ((m = rest.match(/saat (\d{1,2})|\b(\d{1,2})\s*('?(de|da|te|ta|e|a)\b|gibi|civarı|sularında|buçuk)/))) {
    out.hour = +(m[1] ?? m[2]); if (/buçuk/.test(rest)) out.minute = 30
  }
  else if (/(^|\s)öğle(n|ye|de|yin)?(\s|$)/.test(s) && !pm) out.hour = 12
  else if (pm && !out.flex) out.hour = /akşam/.test(s) ? 18 : 14
  else if (am && !out.flex) out.hour = 10
  if (out.hour != null) {
    if (out.hour < 12 && (pm || (!am && out.hour >= 1 && out.hour <= 7))) out.hour += 12 // iş saati: "3'te" = 15:00
    if (out.hour > 23) out.hour = null
  }
  if (out.hour != null) out.flex = false
  if (!out.date && out.hour == null && !out.flex) return null
  return out
}

/** Toplantı bitişi (ms): esnekte o günün 19:00'u */
export function meetingEnd(m: { scheduled_at: string | null; duration_min: number; time_flex?: boolean }) {
  if (!m.scheduled_at) return Infinity
  const d = new Date(m.scheduled_at)
  if (m.time_flex) { d.setHours(19, 0, 0, 0); return d.getTime() }
  return d.getTime() + m.duration_min * 60000
}
