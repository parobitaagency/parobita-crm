import { demoIndir, indiMi, indirilebilir, useDemoDurum, type DemoLead, type DemoSite } from '../lib/demo'

/** "İndir" düğmesi: demo hazır değilse durumunu, hazırsa indirme ilerlemesini gösterir. */
export default function DemoIndir({ demo, lead }: { demo: DemoSite | null | undefined; lead: DemoLead | null | undefined }) {
  const durum = useDemoDurum(demo?.lead_id ?? '')
  if (!demo || !lead || !indirilebilir(demo)) {
    return <span className="muted">{demo?.status === 'hata' ? 'Kurulamadı' : demo?.status === 'atlandi' ? 'Kurulmayacak' : demo?.status === 'kuruluyor' ? '⏳ Hazırlanıyor…' : demo?.status === 'hazir' ? 'Yayında değil' : '⏳ Sırada'}</span>
  }
  const mesgul = durum?.asama === 'sirada' || durum?.asama === 'calisiyor'
  const indi = indiMi(demo.lead_id)
  return (
    <span className="demo-indir">
      <button type="button" className="btn" disabled={mesgul} onClick={(e) => { e.stopPropagation(); demoIndir(demo, lead) }}>
        {mesgul ? (durum!.asama === 'sirada' ? 'Sırada' : `%${Math.round(durum!.oran * 100)}`) : indi ? '⬇︎ Tekrar indir' : '⬇︎ İndir'}
      </button>
      <span className={durum?.asama === 'hata' ? 'err' : 'muted'} role="status">
        {durum ? durum.metin : indi ? `Bu cihaza indi, ${new Date(indi).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}` : 'İnternetsiz açılır'}
      </span>
    </span>
  )
}
