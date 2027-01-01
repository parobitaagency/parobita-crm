import { supabase, type Lead, type LeadStatus } from './supabase'
import { km, type Pt } from './geo'

// Başka birinin ya da herkesin arama sırası. Sunucudaki call_queue_p ile aynı kurallar
// (my_call_queue sadece giriş yapan kişinin sırasını verir). Kural değişirse ikisini birlikte değiştir.
const DONE: LeadStatus[] = ['red', 'gecersiz', 'toplanti', 'musteri']
const LATER: LeadStatus[] = ['sonra_ara', 'wp', 'uzun_vade']
export const CALLABLE: LeadStatus[] = ['yeni', 'acmadi', ...LATER]
type QLead = Lead & { excluded_reason?: string | null; source?: string | null }
const digits = (p: string | null) => { const d = (p ?? '').replace(/\D/g, ''); return d ? d.slice(-10) : null }

const pages = async <T,>(make: (a: number, b: number) => PromiseLike<{ data: unknown; error: unknown }>) => {
  const out: T[] = []
  for (let a = 0; ; a += 1000) {
    const { data, error } = await make(a, a + 999)
    if (error) throw error
    const xs = (data ?? []) as T[]
    out.push(...xs)
    if (xs.length < 1000) return out
  }
}

export async function queueOf(who: string, o: { niche: string; district: string; statuses: LeadStatus[]; sort: string; origin: Pt | null }) {
  const [all, mine] = await Promise.all([
    pages<QLead>((a, b) => supabase.from('leads').select('id, phone, status, excluded_reason, assigned_to').order('id').range(a, b)),
    pages<QLead>((a, b) => {
      let q = supabase.from('leads').select('*').is('excluded_reason', null).not('phone', 'is', null).in('status', CALLABLE)
      q = who !== 'all' ? q.eq('assigned_to', who) : q.or('assigned_to.not.is.null') as typeof q
      if (o.niche) q = q.eq('niche', o.niche)
      if (o.district) q = q.ilike('district', `%${o.district}%`)
      if (o.statuses.length) q = q.in('status', o.statuses)
      return q.order('id').range(a, b)
    }),
  ])
  const byPhone = new Map<string, QLead[]>()
  all.forEach((l) => { const d = digits(l.phone); if (d) byPhone.set(d, [...(byPhone.get(d) ?? []), l]) })
  const now = Date.now()
  const later = (l: Lead) => LATER.includes(l.status)
  const list = mine.filter((l) => {
    if (later(l) && !(l.call_back_at && new Date(l.call_back_at).getTime() <= now)) return false
    return !(byPhone.get(digits(l.phone) ?? '') ?? []).some((d) => d.id !== l.id
      && (DONE.includes(d.status) || !!d.excluded_reason || (d.id < l.id && !!d.assigned_to && CALLABLE.includes(d.status))))
  })
  const key = (l: Lead): number | string => {
    if (o.sort === 'yakin' || o.sort === 'konum') return (o.origin ? km(o.origin, l) : null) ?? 1e9
    if (o.sort === 'puan') return -(l.rating ?? -1)
    if (o.sort === 'yorum') return -(l.review_count ?? -1)
    return 0
  }
  return list.sort((a, b) => (later(a) ? 0 : 1) - (later(b) ? 0 : 1)
    || (o.sort === 'isim' ? a.business_name.localeCompare(b.business_name, 'tr') : Number(key(a)) - Number(key(b)))
    || (a.status === 'yeni' ? 1 : 2) - (b.status === 'yeni' ? 1 : 2)
    || (a.list_date ?? '9999').localeCompare(b.list_date ?? '9999')
    || (a.sort_order ?? 1e9) - (b.sort_order ?? 1e9) || (a.id < b.id ? -1 : 1)) as Lead[]
}
