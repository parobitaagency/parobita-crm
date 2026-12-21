import { useEffect, useState } from 'react'
import { supabase } from './supabase'

// 1M yolundaki mikro hedefler (TL). Her biri geçildiğinde ana ekran ikonu bir kademe dolar (public/icons/m{i}.png).
export const MILESTONES = [0, 100_000, 150_000, 200_000, 250_000, 300_000, 400_000, 500_000, 600_000, 750_000, 1_000_000]
export const ERA = (v: number) => (v >= 1_000_000 ? 'Hedef tamam' : v >= 750_000 ? 'Altın' : v >= 500_000 ? 'Zümrüt' : v >= 250_000 ? 'Yeşil' : 'Gümüş')

export function tierOf(rev: number) {
  let i = 0
  MILESTONES.forEach((m, k) => { if (rev >= m) i = k })
  return i
}
export function nextOf(rev: number) {
  return MILESTONES.find((m) => m > rev) ?? null
}

// Toplam satış (tüm zamanlar)
export function useRevenue() {
  const [rev, setRev] = useState<number | null>(null)
  useEffect(() => {
    supabase.from('deals').select('amount').eq('stage', 'satis').then(({ data }) => {
      if (data) setRev(data.reduce((s, d) => s + Number((d as { amount: number }).amount || 0), 0))
    })
  }, [])
  return rev
}

// Safari "Ana Ekrana Ekle" anındaki <link rel="apple-touch-icon">'u okur → kademeye göre ikon
export function applyTierIcon(tier: number) {
  // Telefon/tablette siyah zeminli set, Mac ve masaüstünde (Dock) beyaz set
  const n = navigator
  const mobil = /iPhone|iPad|iPod|Android/i.test(n.userAgent) || (n.platform === 'MacIntel' && n.maxTouchPoints > 1)
  const href = mobil ? `/icons/home/m${tier}.png` : `/icons/m${tier}.png`
  let el = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')
  if (!el) { el = document.createElement('link'); el.rel = 'apple-touch-icon'; document.head.appendChild(el) }
  if (el.getAttribute('href') !== href) el.setAttribute('href', href)
}
