import { useEffect, useRef, useState } from 'react'
import { DAYS_SHORT, FLEX_HOUR, dayDiff, fmtWhen, parseWhen } from '../lib/when'
import { blockerAt, busyLabel, earliestFree, gapLabel, hhmmOf, tipLabel, type Busy } from '../lib/busy'
import type { Tip } from '../lib/slots'

export interface When { iso: string | null; flex: boolean }

const ITEM = 40
const HOURS = Array.from({ length: 24 }, (_, i) => i)
const MINS = Array.from({ length: 12 }, (_, i) => i * 5)
const pad = (n: number) => String(n).padStart(2, '0')

/** iOS alarm tarzı tekerlek. Değer dışarıdan değişince yumuşakça kayar. */
function Wheel({ items, value, onChange, label, off }: { items: number[]; value: number; onChange: (v: number) => void; label: string; off?: Set<number> }) {
  const ref = useRef<HTMLDivElement>(null)
  const t = useRef<number | undefined>(undefined)
  const busy = useRef(false)
  useEffect(() => {
    const el = ref.current; if (!el) return
    const i = Math.max(0, items.indexOf(value))
    if (Math.abs(el.scrollTop - i * ITEM) > 2 && !busy.current) el.scrollTo({ top: i * ITEM, behavior: el.dataset.ready ? 'smooth' : 'auto' })
    el.dataset.ready = '1'
  }, [value, items])
  const onScroll = () => {
    busy.current = true
    window.clearTimeout(t.current)
    t.current = window.setTimeout(() => {
      busy.current = false
      const el = ref.current; if (!el) return
      const i = Math.min(items.length - 1, Math.max(0, Math.round(el.scrollTop / ITEM)))
      if (items[i] !== value) { onChange(items[i]); try { navigator.vibrate?.(5) } catch { /* */ } }
    }, 90)
  }
  return (
    <div className="wheel" ref={ref} onScroll={onScroll} aria-label={label} role="listbox">
      <div className="wheel-pad" />
      {items.map((n) => (
        <div key={n} className={'wheel-item' + (n === value ? ' on' : '') + (off?.has(n) ? ' off' : '')} role="option" aria-selected={n === value} aria-disabled={off?.has(n) || undefined}
          onClick={() => ref.current?.scrollTo({ top: items.indexOf(n) * ITEM, behavior: 'smooth' })}>{pad(n)}</div>
      ))}
      <div className="wheel-pad" />
    </div>
  )
}

/**
 * Gün + saat seçici: yazıyla gir, hafta günü çipleri, gerekirse takvim, alarm tekerleği.
 * allowFlex: "Gün içinde (saat esnek)" seçeneği (toplantılar için).
 * busy: planlı toplantılar. Verilirse çakışan saatler (mesafeye göre yol payıyla) seçilemez, en erken boş saate kayar.
 * tips: yolu en az uzatan saat önerileri.
 */
export default function WhenPicker({ value, onChange, allowFlex = false, defaultHour = 10, quick, busy, tips }: {
  value: When; onChange: (v: When) => void; allowFlex?: boolean; defaultHour?: number; quick?: [string, () => When][]; busy?: Busy[]; tips?: Tip[]
}) {
  const d = value.iso ? new Date(value.iso) : null
  const [text, setText] = useState('')
  const [miss, setMiss] = useState(false)
  const [note, setNote] = useState('')
  const dateRef = useRef<HTMLInputElement>(null)
  const daysRef = useRef<HTMLDivElement>(null)

  const hour = d ? d.getHours() : defaultHour
  const minute = d ? Math.round(d.getMinutes() / 5) * 5 % 60 : 0

  const set = (day: Date | null, h: number, mi: number, flex: boolean) => {
    const base = day ?? d ?? new Date()
    const x = new Date(base); x.setHours(flex ? FLEX_HOUR : h, flex ? 0 : mi, 0, 0)
    const b = !flex ? blockerAt(busy, x.getTime()) : null
    if (b) { // dolu saat seçilemez: en erken boş saate kay ve hatırlat
      const f = earliestFree(busy, x.getTime())
      setNote(`${hhmmOf(x.getTime())} dolu: ${busyLabel(b)} toplantısı var. Yol için ${gapLabel(b)} ara gerekiyor${f ? `, en erken ${hhmmOf(f)}.` : '. Bu günde boş saat kalmadı, başka gün seç.'}`)
      if (f) onChange({ iso: new Date(f).toISOString(), flex })
      return
    }
    setNote('')
    onChange({ iso: x.toISOString(), flex })
  }

  // Seçili günde dolu saatler: tekerlekte soluk ve seçilemez
  const dayBase = d ?? new Date()
  const tAt = (h: number, mi: number) => { const x = new Date(dayBase); x.setHours(h, mi, 0, 0); return x.getTime() }
  const offMin = busy && !value.flex ? new Set(MINS.filter((mi) => blockerAt(busy, tAt(hour, mi)))) : undefined
  const offHour = busy && !value.flex ? new Set(HOURS.filter((h) => MINS.every((mi) => blockerAt(busy, tAt(h, mi))))) : undefined
  const dayBusy = busy && d ? busy.filter((b) => { const s = new Date(b.s); return s.toDateString() === d.toDateString() }) : []

  const days = Array.from({ length: 14 }, (_, i) => { const x = new Date(); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() + i); return x })
  const far = d && (dayDiff(d) < 0 || dayDiff(d) > 13)

  useEffect(() => { // seçili günü görünür tut
    const el = daysRef.current?.querySelector('.day.on') as HTMLElement | null
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }, [value.iso])

  const ask = () => {
    const p = parseWhen(text)
    if (!p) { setMiss(true); return }
    setMiss(false)
    const flex = allowFlex ? p.flex : false
    set(p.date, p.hour ?? hour, p.hour != null ? p.minute : minute, flex)
    setText('')
  }

  return (
    <div className="when">
      <div className="when-ask">
        <input value={text} onChange={(e) => { setText(e.target.value); setMiss(false) }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ask() } }}
          placeholder={allowFlex ? 'Yaz: “perşembe 3 gibi”' : 'Yaz: “yarın öğleden sonra”'} enterKeyHint="done" />
        <button type="button" className="when-go" disabled={!text.trim()} onClick={ask} aria-label="Doldur">↵</button>
      </div>
      {miss && <div className="when-miss">Anlayamadım. Gün ve saati aşağıdan seç.</div>}

      {quick && quick.length > 0 && (
        <div className="chips when-quick">
          {quick.map(([l, f]) => <button key={l} type="button" className="chip" onClick={() => onChange(f())}>{l}</button>)}
        </div>
      )}

      {tips && tips.length > 0 && (
        <div className="when-tips">
          <div className="when-tips-h">Yola en uygun saatler</div>
          {tips.map((x) => (
            <button key={x.t} type="button" className={'when-tip' + (!value.flex && d?.getTime() === x.t ? ' on' : '')}
              onClick={() => { setNote(''); onChange({ iso: new Date(x.t).toISOString(), flex: false }) }}>
              <b>{tipLabel(x.t)}</b><span>{x.why}</span>
            </button>
          ))}
        </div>
      )}

      <div className="when-days" ref={daysRef}>
        {far && <button type="button" className="day on far">
          <span>{DAYS_SHORT[d!.getDay()]}</span><b>{d!.getDate()}</b><span>{d!.toLocaleDateString('tr-TR', { month: 'short' })}</span>
        </button>}
        {days.map((x, i) => {
          const on = !!d && dayDiff(d) === i
          return (
            <button key={i} type="button" className={'day' + (on ? ' on' : '') + (x.getDay() === 0 ? ' sun' : '')} onClick={() => set(x, hour, minute, value.flex)}>
              <span>{i === 0 ? 'Bugün' : i === 1 ? 'Yarın' : DAYS_SHORT[x.getDay()]}</span><b>{x.getDate()}</b>
              <span>{i === 0 || x.getDate() === 1 ? x.toLocaleDateString('tr-TR', { month: 'short' }) : ' '}</span>
            </button>
          )
        })}
        <label className="day cal" aria-label="Takvimden seç">
          <span>Diğer</span><b>📅</b><span>tarih</span>
          <input ref={dateRef} type="date" onChange={(e) => { if (e.target.value) { const [y, m, dd] = e.target.value.split('-').map(Number); set(new Date(y, m - 1, dd), hour, minute, value.flex) } }} />
        </label>
      </div>

      {allowFlex && (
        <div className="when-mode">
          <button type="button" className={!value.flex ? 'on' : ''} onClick={() => set(null, hour, minute, false)}>🕐 Saat belli</button>
          <button type="button" className={value.flex ? 'on' : ''} onClick={() => set(null, hour, minute, true)}>🌤 Gün içinde</button>
          <span className="when-thumb" style={{ transform: value.flex ? 'translateX(100%)' : 'none' }} />
        </div>
      )}

      <div className={'when-clock' + (value.flex ? ' hide' : '')}>
        <div className="when-band" />
        <Wheel items={HOURS} value={hour} onChange={(h) => set(null, h, minute, false)} label="Saat" off={offHour} />
        <div className="when-colon">:</div>
        <Wheel items={MINS} value={minute} onChange={(mi) => set(null, hour, mi, false)} label="Dakika" off={offMin} />
      </div>
      {note && <div className="when-note">⚠️ {note}</div>}
      {dayBusy.length > 0 && (
        <div className="when-busy">Bu gün dolu: {dayBusy.map(busyLabel).join(' · ')}. Araya mesafeye göre yol payı bırakılır, en az 30 dk.</div>
      )}
      {value.flex && <div className="when-flexnote">Saat sorulmaz, o gün sabah hatırlatılır. “Nasıl geçti?” akşam 19:00’dan sonra gelir.</div>}

      <div className="when-sum">{d ? fmtWhen(value.iso, value.flex) : 'Gün seç'}</div>
    </div>
  )
}

/** Satırda okunur zaman; dokununca seçici açılır, "Kaydet" ile yazar. */
export function WhenField({ value, onSave, allowFlex, empty = 'Zaman seç', busy, tips }: { value: When; onSave: (v: When) => void; allowFlex?: boolean; empty?: string; busy?: Busy[]; tips?: Tip[] }) {
  const [open, setOpen] = useState(false)
  const [v, setV] = useState<When>(value)
  useEffect(() => { if (!open) setV(value) }, [value, open])
  return (
    <div className="when-field">
      <button type="button" className={'when-btn' + (value.iso ? '' : ' empty')} onClick={() => setOpen(!open)}>
        {value.iso ? fmtWhen(value.iso, value.flex) : empty}<span className="chev">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="when-pop">
          <WhenPicker value={v} onChange={setV} allowFlex={allowFlex} busy={busy} tips={tips} />
          <div className="when-actions">
            <button type="button" className="btn ghost" onClick={() => { setV(value); setOpen(false) }}>Vazgeç</button>
            <button type="button" className="btn primary" disabled={!v.iso} onClick={() => { onSave(v); setOpen(false) }}>Kaydet</button>
          </div>
        </div>
      )}
    </div>
  )
}
