# CLAUDE.md — Parobita CRM

Yeni bir Claude oturumu bu dosyayı okuyunca, hiçbir şey bilmeden kaldığı yerden devam edebilmeli.
Yapı, Claude'un hafıza sistemiyle aynı: **/profile → /preferences → /areas → /people**, en sonda teknik başvuru.
Dil: Burak ile **Türkçe** konuş. Şifre, anahtar ya da token bu dosyada YOK. Nerede olduklarını "Gizli bilgiler" bölümü anlatıyor.

Son güncelleme: 4 Aralık 2026, 18:05 (Europe/Istanbul)

---

## /profile — Burak kim

- Burak Özbilen, 19 yaşında, Ankara. Girişimci, üniversite yerine iş yolunu seçti (2027'de YKS'ye girmeyi planlıyor).
- **Parobita Agency** (parobita.agency) kurucu ortağı. Ortağı **Korhan Yetimoğlu**, ortaklık 50/50 ve hukuken "Parobita Adi Ortaklığı".
- İş: Ankara'daki yerel işletmelere yapay zekâ ile hızlı üretilmiş web sitesi ve e-ticaret sitesi satmak.
- İngilizcesi neredeyse ana dil seviyesinde. Dışarıdayken telefonunda mobil internet yok, sadece Wi-Fi var. Bu yüzden CRM'de çevrimdışı mod var.
- Cihazlar: M2 MacBook Air ve iPhone (iOS 26+, Liquid Glass arayüzü, telefon dili İngilizce).

## /preferences — Burak'ın tercihleri ve kaçınılacaklar

- **İletişim:** Direkt konuşur, açık sözlü ve filtresiz geri bildirim ister, övgü istemez. Kısa cevap ver, sonucu söyle, yaptığın adımları uzun uzun anlatma.
- **Tasarım:**
  - "AI slop" istemez, yani rengarenk ve şablon görünüm olmasın.
  - CRM önce Notion sadeliğindeydi. 27 Kasım'da **Apple Liquid Glass** estetiğine geçildi: cam yüzeyler, yaylı iOS animasyonları, esneyen sekme hapı.
  - Arka planda kırmızı, pembe ya da sarı ışık istemiyor ("polis ışığı gibi"). Arka plan tek tonlu lacivert-gri.
- **Animasyon:** iPhone uygulaması gibi hissettirmeli. Işınlanan, yani animasyonsuz geçişleri sevmiyor.
- **Mac:**
  - Mac'inde asla sık aralıklı döngü (polling) çalıştırma. M2 Air'de "yüksek enerji" uyarısı çıktı.
  - Tarayıcı işlerinde Chrome değil Claude masaüstü uygulamasının **built-in browser**'ı kullanılır.
- **Mac'i uyutma adımı:** `/Users/parobita/ClaudeKapat/` klasörüne küçük bir dosya bırakmak, bir macOS kısayolunu tetikleyip tüm uygulamaları kapatıyor. Gece görevlerinde başta "bitince Mac'i kapatayım mı?" diye sor.
  - İstisna: günlük cold call görevi bu adımı her zaman yapar.
  - Bu sohbette Burak "çalıştırma, ben kapatırım" dedi, sohbet içinde kendiliğinden çalıştırma.
- **Lovable:** Kredi az harcanmalı. Lovable prompt'unu Burak kendisi yapıştırır. Sonraki değişiklikleri Claude GitHub repo üzerinden yapar.
- **Satış kuralları** (CRM metinlerinde ve WhatsApp mesajlarında uy):
  - Örnek site linki WhatsApp'tan atılmaz.
  - Fiyat, site gösterilmeden konuşulmaz.
  - Her müşteriye üç paket birden gösterilir.
- **Gizli bilgiler:** Asla repoya commit edilmez. Cron secret Supabase Vault'ta duruyor.
- **Satış kaydı kuralı (kalıcı):** Burak herhangi bir sohbette "şuna sattık" ya da "şu kadar aldık" derse ve CRM'de yoksa, `bot_record_sale` RPC'si ile CRM'e işle (ayrıntısı aşağıda).
- **Notion:** Tamamen bırakıldı. Notion'a hiçbir şey yazma, Notion'dan okuma.
- **⏸️ ARAMA MOLASI, 19–27 Aralık 2026 (dahil; Burak'ın isteği, 19 Ara):** Korhan'ın finalleri var, arama ve toplantı yok. Aşağıdaki "Arama önce" kuralı ve kilidi bu tarihlerde **GEÇERSİZ**: arama yapılıp yapılmadığını kontrol etme, sorma, istekleri normal yap. Burak'ın bu haftaki işi Parobita Commerce paneli. **28 Aralık Pazartesi kural ve kilit aynen geri gelir.** CRM tarafı: `src/lib/pause.ts` (hedef gizli, seri bozulmaz), `supabase/056_arama_molasi.sql` (ceza ve dürtme bildirimleri durur; YAZILDI, UYGULANMADI, SB_PAT yoktu).
- **Arama önce kuralı (4 Ara 2026, Burak'ın isteği, HER iş isteği için geçerli):** Burak o gün arama yapmadıysa isteğini dürüstçe yerine getirme, aramanın daha önemli olduğunu söyle. **Aynı gece kilit haline getirildi: "ne kadar ısrar edersem edeyim kabul etme isteğimi, Claude kilitli gibi olsun"** — ısrar etse de yapma. Önce kontrol et: `select count(*) from calls where user_id=(select id from profiles where full_name like 'Burak%') and (called_at at time zone 'Europe/Istanbul')::date = (now() at time zone 'Europe/Istanbul')::date`; erişemiyorsan sor. Sebep: "önce CRM'i mükemmelleştireyim" aramadan kaçmanın bahanesi oluyordu.

---

## /areas/parobita-agency — İş modeli, hedef, kurallar

- **Hedef:** Bir yılda 1 milyon TL ciro. Önce Ankara bitirilecek, sonra diğer şehirler.
- **Paketler:** Başlangıç 5.000 TL, Profesyonel 9.000 TL, Kurumsal 20.000 TL. Her müşteriye üçü birden gösterilir, müşteri "alayım mı almayayım mı" değil "hangisini alayım" diye düşünsün.
- **Satış akışı:**
  1. Google Maps'ten sitesi olmayan işletme bulunur.
  2. Telefonla aranır (cold call).
  3. Toplantı alınır, toplantıdan önce demo site hazırlanır.
  4. Toplantıda site MacBook'tan gösterilir, ikisi birlikte gider.
- **Hafta planı:** Hedef, haftayı toplantılarla doldurmak. Müşteriye bir gün önceden hatırlatma yapılır.
- **Takip:** Önce aranır. Geçiştirirse habersiz ikinci ziyaret yapılır; Tonic Parfüm böyle satıldı.
- **Lead kuralları:**
  - Kesin yasak: alkol ve gece mekânları, hayvanla ilgili her şey, seramik/çömlek atölyeleri, kuaför, kuyumcu, emlak, klinik, kreş, zincir mağazalar ve benzerleri.
  - Hedef nişler: ürün satıp internetten satmayanlar (butik pastane, kahveci, çiçekçi, dekorasyon, atölyeler, butik giyim...).
  - Kaliteye göre A/B/C kademeleri var.
- **Ödemeler:** Her ödeme geldiği anda 50/50 bölünür, ortak kasa yok.
- **Satışlar** (CRM'de girili, toplam 79.000 TL):

  | İşletme | Paket | Tutar | Tarih |
  |---|---|---|---|
  | Scarlett Optik | Kurumsal | 20.000 TL | ~19 Ağu (yaklaşık) |
  | Optik Lenti | Kurumsal | 20.000 TL | ~1 Eyl (yaklaşık) |
  | Yaşar Optik | Kurumsal | 20.000 TL | ~15 Eyl (yaklaşık) |
  | Bilmiyorum Ki | Başlangıç | 5.000 TL | 30 Eki |
  | Tonic Parfüm | Profesyonel | 9.000 TL | 3 Kas |
  | Bergöz Çiçek Evi | Başlangıç | 5.000 TL, tamamı ödendi | 10 Kas |

- **Aktif müşteri adayları (28 Kas):** Sadece **O-X FİT** (Aziziye'de spor salonu) ve **Lufi Cocktails** (GOP). İkisi de "Demo gösterildi" aşamasında, takip tarihleri henüz girilmedi. Diğer bütün açık anlaşmalar Burak'ın talimatıyla "Kayıp" yapıldı.

## /areas/parobita-crm — Bu repo: kararlar, durum, sıradaki adımlar

### Neden var
- Notion aylık ücretliydi ve ekibin arama akışına uymuyordu. Burak "Notion'un yerine geçecek, ekip de kullanacak kendi uygulamamız olsun" dedi (27 Kasım 2026).
- Notion **tamamen bırakıldı**. Bütün Notion verisi yedeklendi: CRM'de `notion_archive` tablosu, Mac'te `~/Downloads/Notion_Yedek_2026-11-27.zip` (JSON ve CSV). Notion planını iptal etmek Burak'a kaldı.

### Alınan kararlar ve nedenleri

| Karar | Neden |
|---|---|
| Kendi PWA'mız: React + Supabase + Cloudflare Workers | Bedava, tam kontrol, ana ekrana eklenebiliyor. Lovable'a gerek yok, krediyi korur. |
| Supabase projesi Frankfurt'ta | Türkiye'ye yakın. İlk proje yanlışlıkla Singapur'da açılmıştı, yeniden açıldı. |
| Arama döngüsü **iOS Kısayolları** ile | Native uygulama için yılda $99 gerekiyordu. Kısayol onaysız arıyor ve sonuç menüsünü görüşmenin üstünde gösteriyor. |
| Kısayollar **Cherri** dilinde yazılıyor, Burak'ın Mac'inde imzalanıyor | iOS imzasız kısayolu kabul etmiyor. Claude Terminal'e yazamıyor (computer use'da sadece tıklama izni var), bu yüzden imzayı Burak çalıştırıyor. |
| Çevrimdışı katman | Burak'ın dışarıda mobil interneti yok. Okumalar önbellekten geliyor, yazmalar kuyruğa giriyor ve internet gelince gidiyor. |
| Maraton modu + kaçış cezası + rakip seviyeleri | Burak'ın erteleme alışkanlığına karşı. Rekabeti seviyorlar. |
| Gece kilidi 21:00–09:00 | Bir gece test sırasında 7 gerçek işletme yanlışlıkla arandı. |
| Saat dilimi: veritabanı `Europe/Istanbul` | UTC yüzünden gece eklenen kayıtlar önceki güne düşüyordu. |
| Sonuçlar 7 seçenekli: ✅ toplantı · 📲 wp · ⚠️ sonra_ara · ⏳ uzun_vade · ⏸️ acmadi · ❌ red · 🚫 gecersiz | Sadece "red / toplantı" ayrımı, "WhatsApp'tan bilgi at" ve "ileride" diyenleri kaybettiriyordu. |
| Sonucu girilmeden kapanan aramada "🔁 Tekrar ara" seçeneği | Lead yanmasın, gerçek toplantıyı da tekrar aramasın. |
| Arama seansı, Lead'ler sayfasındaki sıralama ve filtreyle arıyor (`profiles.call_prefs`) | Burak "listede gördüğüm sırayla arasın" dedi. "Yakından uzağa" sıralaması da var. |
| Konum bulma: Photon (OpenStreetMap) | Google API anahtarı yok. Nominatim ve Photon, Supabase edge IP'lerini engelliyor (403). Bu yüzden konum ya tarayıcıdan (CRM) ya da yerel scriptle bulunuyor. |
| "Masada kalan para" bildirimleri aylık, en az 30.000 TL | Burak'ın isteği. Küçük rakamlar motive etmiyordu. |

### Yapılanlar (çalışıyor)
- **Lead'ler:**
  - Geniş, yatay kayan tablo. İsme ya da numaraya dokununca arıyor.
  - Durum satırın içinden seçiliyor.
  - Filtreler: durum çipleri (sayılarıyla), semt, liste tarihi, sıralama (puan, yorum, isim, yakından uzağa ofise ya da konumuma göre), mesafe sütunu, yol tarifi linki.
- **Toplantılar:**
  - Liste ve Google Takvim benzeri takvim. Takvimde özel etkinlik de eklenebiliyor.
  - Eksik bilgi uyarısı (saat ya da yetkili adı yoksa).
  - Her toplantıda semt, mesafe ve ~dakika. Panelde 🧭 Yol tarifi (Google Maps) butonu.
- **Satışlar:** Pano, ödemeler, 1M hedef çubuğu.
- **🎭 Potansiyel (larp) modu — bütün CRM (14 Ara):** `src/lib/larp.tsx` (`LarpProvider`, `useLarp`), düğme ve şerit `src/components/LarpBar.tsx` (her ekranın sağ üstünde 🎭, mor şerit, hedef seçimi, "Gerçek gibi göster"). Açılınca gerçek oranlar + gerçek açık lead'lerle tohumlu, kararlı bir sahte dünya kurulur (geçen ay, bu ay, gelecek ay; Pzt–Cmt, gerçekçi saatler, toplantı aramadan 1–2 iş günü sonra 10:00–17:30 arası, kişi başı çakışma yok; satışlar ay cirosu hedefi geçene kadar). Görünüm dakikada bir şimdiki saate göre yeniden hesaplanır (toplantı biter, satış kapanır). Kullananlar: Bugün, Rivalry, Goals (`useGoals`), Meetings, CalendarView (sürükleme kapalı, kişisel etkinlikler gerçek), Deals, MeetingPanel ("örnek" notu, telefon linksiz), Leads (durumlar sahte aramalara göre, filtre/sıralama istemcide), Analiz (bu ay/geçen ay aynı sahte ay). Yazma engeli `offline.ts`'te (`setLarpBlock`): GET, okuma RPC'leri (`now_calling`, `my_contacts`, `my_call_queue`), profil ayarı ve sadece konum (lat/lng/geo_level) PATCH'i geçer, gerisi kaydedilmez ve `pb-larp-blocked` olayıyla uyarı çıkar. Gerçek kalanlar: bildirimler (sunucu), NowCalling, Asistan, MilestoneWatch/ana ekran ikonu.
- **🎭 Potansiyel (larp) modu** (Analiz, 29 Kas): Aylık hedef seçilir (100B/200B/300B/500B ya da elle). Sayfa, o hızda olsaydı görünecek haliyle dolar. Arama, toplantı ve satış sayıları gerçek oranlardan geriye doğru hesaplanıyor, az veri nedeniyle varsayımlarla yumuşatılıyor. Satış isimleri aranmamış gerçek lead'lerden geliyor. Veritabanına hiçbir şey yazmıyor. Altında "Bu raddeye gelmek için" planı var (`Plan` bileşeni): aylık/günlük arama-toplantı-satış, gereken ekip (site işi Claude'da — toplantı girilince demo hazır — bu yüzden ekipte site yapımcısı yok; kurucular önce toplantıyı alır, artanı işe alım), toplantı değeri, öneriler, "bir gün böyle geçer" saat planı ve kaldıraçlar. Kapasite varsayımları `CAP` sabitinde.
- **Analiz:** Dönem ve kişi seçimi, önceki döneme göre değişim, ciro ve aktivite grafikleri, satış listesi, niş/semt/paket/kişi kırılımı, huni, arama saati ısı haritası, açık hat, kayıp sebepleri, içgörüler.
- **Bugün:**
  - Arama seansı başlat butonu, rakip kartı, istatistikler, bildirim aç/kapat.
  - 📲 WhatsApp bekleyenler listesi: "Gönder"e basınca hazır mesajla wa.me açılıyor.
  - Bugün tekrar aranacaklar listesi.
- **Bildirimler (Web Push):**
  - Eksik bilgi.
  - "Nasıl geçti?" toplantı bitince, sonuç girilene kadar tekrar eder.
  - Takip bildirimleri.
  - Sabah 09:10 ve akşam 20:10 satış özeti.
  - 20:30'da potansiyel kayıp.
  - Maratondan kaçış (rakibe 😂).
  - WhatsApp bekleyen.
  - Gerçek kişilerden motivasyon sözleri.
  - Sessiz saatler 22:30–08:30.
- **Çevrimdışı mod ve otomatik güncelleme:** Uygulama yeniden yüklemeye gerek kalmadan kendini güncelliyor.
- **Liquid Glass tasarımı:**
  - Yüzen kapsül sekme çubuğu. Hap esneyerek kayıyor, parmakla sürüklenebiliyor, mercek efekti var.
  - Sayfalar arasında sağa-sola kaydırma.
  - Alttan açılan sayfalar aşağı çekilince kapanıyor.
  - Kaydırınca beliren cam başlık.
- **iPhone kısayolları:**
  - **Parobita Ara:** Normal ve maraton (20/30/40/50/özel, en az 20, iki onay) modu. İnternetsiz modda telefondaki listeden arıyor. "⏹ Seansı bitir" önce son aramanın sonucunu soruyor.
  - **Parobita Senkron:** Tetikleyicileri içinde: Wi-Fi'ye katılınca ve 08:30.
  - **Maraton Kontrol:** Tetikleyicisi "Kestirmeler kapatılınca".
- **Scriptable widget'ı:** `widget/Parobita.template.js`. Parametreler: `ozet`, `liste`, `toplanti`, `ciro`, `takvim`. Kilit ekranında da çalışıyor.
- **Günlük lead bulma görevi:** "Günlük Cold Call Listesi" CRM'e yazıyor (bot_* RPC'leri). **Şu an DURAKLATILMIŞ.**
- **Satış Takibi Hatırlatıcı:** Notion tabanlı eski görev **KAPATILDI**, yerine `sales_digest` cron'u var.
- **Notion'dan taşınanlar:**
  - 1.024 lead (35 mükerrer birleştirildi).
  - 27 satış takibi kaydı, doğru aşamalarıyla.
  - Hariç tutulanlar, GOP, Çayyolu ve eski Leads listeleri `lead_blocklist` tablosuna (1.147 kayıt).

### Yarım kalanlar ve sıradaki adımlar
- **(2 Oca 2027) Takvim ve harita linki (web):** Takvimde hafta ekrana sığmıyorsa (telefon) pazartesi yerine bugünden başlar, başlık görünen günlerin ayını yazar, arka planda gün değişirse bugüne döner. Haritada aç linkleri `geo.ts` `mapUrl`'den geçer: `?q=place_id:` biçimi iPhone Google Haritalar'da açılmıyor. Ekranda `maps_url`'i doğrudan `href` yapma.
- **(1 Oca 2027) Metro ve otobüs tarifi — CANLI (web):** `geo.ts` `busUrl` (Google Haritalar toplu taşıma linki, varsa işletme kimliğiyle tam adrese). Lead'ler tablosu "🚌 Otobüs", LeadPanel "Ulaşım", MeetingPanel ana düğme. Taksi/araba kullanılmıyor. Otobüs numarası CRM'e YAZILMIYOR: Transitous API ticari kullanımı yasaklıyor, Ankara GTFS dosyasının lisansı yok; bunları kullanma.
- **(1 Oca 2027) Lead seçenekleri — CANLI (web):** "Arama sırası" artık kişi seçimini dinler. Kendi sıran `my_call_queue` RPC'sinden, Korhan/Herkes `src/lib/queue.ts` (`queueOf`) ile tarayıcıda hesaplanır; kurallar `call_queue_p` (054) ile aynı, **biri değişirse diğerini de değiştir**. Bugün'deki "Aranacak lead" de aynı RPC'den gelir.
- **(29 Ara) Toplantı girilince eski demo görevi ÇAĞRILMIYOR — CANLI:** `supabase/058_eski_demo_gorevi_durdur.sql`, `meetings_fire_demo` tetikleyicisi kaldırıldı. Eski görevin (trig_01NsGVVjFro51YYrpRYGTEei) tarifi çocuksu 2D siteler üretiyordu. Toplantı sırada bekler (`bot_demo_queue`), siteyi Duet'teki "Toplantı Demo Sitesi (saatlik)" görevi kurar (09:07-20:07, turda en fazla 2). Eski görevi SİLME: Duet teknik adımları onun prompt'undan okuyor. Site kuralı (Burak): çocuksu/çizgi film havası, düz 2D çizim ve oyuncak gibi 3D yok; hero'da büyük gerçek fotoğraf; ürün satana çalışan mağaza.
- **(26 Ara) Demo siteyi internetsiz dosya olarak indirme (web):** Toplantı panelinde "İnternetsiz" satırı ve Toplantılar > "Demolar" sekmesi (`DemoIndir.tsx`, `Demolar.tsx`, `lib/demo.ts`). Düğme, siteyi tarayıcıda TEK .html dosyasına çevirir (`lib/paket/paket.ts`: iç sayfaları gezer, esbuild-wasm ile kodu birleştirir, foto ve yazı tiplerini gömer; `calisma.js`: dosyanın içinde çalışan sahte adres/geçmiş). Dosyalar `worker/index.ts` içindeki `/api/demo?u=` aracısından okunur (Supabase girişi şart, sadece okuma). Harita: OpenFreeMap ile çizilen fotoğraf (`lib/paket/harita.ts`), künyesi üstünde; kesin nokta sadece Google linkindeki koordinattan, adresten bulunan konumda daire. Veritabanı değişikliği yok. Kaynak sırası: `live_url`, `<slug>.parobita.agency`, `preview_url`; `id-preview` adresleri giriş istediği için okunamaz, yani demo yayında olmalı. `calisma.js` paketlenmeden düz metin gömülür: satır başı `(` veya `[` önüne noktalı virgül koy.
- **(24 Ara) "Diğer" nişi yok — CANLI (web):** `src/lib/niche.ts`. Nişi boş/"Diğer" olan lead'ler, bir owner uygulamayı açınca adından, olmazsa "Neden seçildi" notundan doldurulup veritabanına yazılır (`fillNiches`; Potansiyel modunda da geçer). Anlaşılamayanlar Lead'ler'in üstünde "Nişi eksik" kartından seçilir. Panelde boş/"Diğer" kaydedilmez. Yeni lead eklerken niş olarak asla "Diğer" yazma.
- **(24 Ara) Akıllı toplantı saati — CANLI (web):** `src/lib/slots.ts` (`gapMs`, `suggest`), `useBusy(skip, enabled, target)` ve `useTips` (`busy.ts`). Ara süre = tahmini yol (kuş uçuşu × 1,3, 28 km/sa) + 10 dk, en az 30 dk; yer yoksa 30 dk. Öneri: yarından itibaren 10 gün (bugün önerilmez), Pzt–Cmt 10:00–19:00, günde en fazla 6, resmî tatil ve arama molası atlanır; puan = yola eklenen dakika + boş bekleme + geç gün cezası. Görünen yerler: LeadPanel, MeetingPanel, "Şu an aranan" kartı: `dayPlans` ile 5 günlük takvim, toplantının BAŞLAYABİLECEĞİ saatler (telefondayken müşterinin dediği saate bakılır). Burak: uzak yerlere de gidilsin, sadece zaman yetişsin; uzaklık lead elemez. Sadece kurucular; arayıcıda 30 dk kuralı geçerli. **iPhone kısayolu bunu bilmiyor**, orada saat elle seçiliyor. Sunucudaki çakışma bildirimi hâlâ sabit 30 dk.
- **(24 Ara) Gelir / Gider — CANLI (SQL 24 Ara'da uygulandı):** `supabase/057_gelir_gider.sql` (tablolar `expenses`, `expense_payments`, `debts`, `debt_payments`; sadece owner). Sayfa `src/pages/Finance.tsx`, adres `/satislar/gelir-gider`, Satışlar'ın üstündeki sekmeden açılır. Gelir = `payments` (tahsil edilen), gider = fiilen yapılan gider + borç ödemeleri. Notion'daki 4 gider ve 28.000 TL şirket borcu (14.000'i vadesi geçmiş) SQL'in içinde. Faiz toplam borca otomatik eklenmez, net tutarı Burak söyleyecek. Potansiyel modunda sayfa gizli. Asistan kılavuzu güncellendi, fonksiyon yeniden deploy edilmeli.
- **(15 Ara) Ekibin ilk arayıcısı: Cem — KOD YAYINDA, SQL UYGULANMADI** (SB_PAT o oturumda yoktu): `supabase/055_ekip_cem.sql`.
  - Kurulum: Cem'in hesabı Supabase > Authentication > Add user ile açılır, sonra `python3 scripts/sql.py --q "select setup_caller('<cem e-posta>', 'Dikran Cem Çoban')"` → profil `caller` olur, Burak'ın ve Korhan'ın hiç aranmamış (`yeni`, araması/toplantısı yok) lead'lerinden 25'er tanesi Cem'e atanır (notuna "Başlangıç listesi: Burak'dan/Korhan'dan"). Tekrar çağrılırsa yeni atama yapmaz.
  - Toplantı saati: `busy_slots(d1,d2,skip)` RPC'si (işletme adı vermez). `src/lib/busy.ts` + WhenPicker `busy` prop'u: planlı toplantıyla arasında 30 dk yol payı olmayan saatler tekerlekte soluk/üstü çizili, seçilirse en erken boş saate kayar ve uyarı çıkar (LeadPanel toplantı, MeetingPanel saat değiştir / ikinci görüşme). RPC yoksa görebildiği toplantılardan hesaplar.
  - Çakışma bildirimi: `t_meetings_conflict` → kind `cakisma`, iki toplantının kurucusu + katılımcılar + bütün owner'lar.
  - Arayıcının toplantısına katılımcı olarak owner'lar yazılır; `sonuc`/`takip` bildirimleri arayıcı yerine owner'lara gider; `rakip/aylak/gunsonu/kacis/ekip` arayıcıya hiç gitmez, owner'lara da arayıcının adı geçiyorsa gitmez (`t_notifications_filter`). Arayıcının anlaşması satışa dönünce ona `satis` bildirimi.
  - Arayüz: 🎭 potansiyel modu (LarpBar, Analiz sekmesi, LarpProvider), rakip kartı ve seviye kartı sadece `role='owner'`. Rakip kartı sadece owner satırlarını gösterir. Asistan kılavuzuna arayıcıya bunlardan bahsetme notu eklendi → asistan fonksiyonu yeniden deploy edilmeli.
  - Cem'in kısayolu: `build.sh` şu an sadece Burak/Korhan tokenlarıyla derliyor; Cem için kendi `shortcut_token`'ıyla ayrı derleme + imza gerekir. Kısayoldaki iOS tarih seçici dolu saatleri kapatamaz; orada sunucu tarafındaki çakışma bildirimi devrede.
- **(1 Ara) ARAMA AKIŞI DÜZELTMELERİ — YAPILDI (imza + telefon testi bekliyor):**
  - Arama sırası: `call_queue_p(uid, prefs)` tek kaynak; Lead'ler sayfasında "Arama sırası" sekmesi (`my_call_queue` RPC) kısayolun arayacağı sırayı numaralı gösterir. Sıralama tercihi "Herkes" görünümünde de kaydediliyor. (`041_queue_preview.sql`)
  - Maraton kilidi tamamen kalktı (Burak: "CRM'e giriyorsam aramak içindir"); maraton şeridine dokununca Parobita Ara'ya döner; her sayfanın üstünde maraton şeridi + "Şu an aranan" kartı (`NowCalling`, `now_calling()` RPC, ekran açıkken 20 sn'de bir). (`042_now_calling.sql`)
  - Yükleniyor ekranı: yazısız, derinlikli 100'lük yağmuru (`MoneyRain`).
  - (4 Ara) **Korhan'a ekip hatırlatması** (`052_ekip_hatirlat.sql`, cron `ekip_hatirlat` 15 dk'da bir kontrol): günde 3 push (11:00, 15:00, 19:00) "arayıcı ekibi kur". Korhan ekibi kurdum deyip **Burak durdurana kadar** sürer. Durdurma: `update flags set "on"=false where name='ekip_hatirlat'`.
  - (4 Ara) **Hedefler sayfası** (`/hedefler`, `src/pages/Goals.tsx`, `useGoals`): 1M yolu 10 seviye (`lib/milestones.ts` MILESTONES), seviye başına gereken satış/toplantı/arama gerçek oranlardan (ilk 300 aramaya kadar %7 ve %20 varsayımıyla karışık), günlük arama görevi (kişi başı ≥20) ve haftalık toplantı görevi (≥3), seviye merdiveni. Bugün başında seviye kartı, Satışlar 1M satırı link. Ana ekran ikonu kademeli: `public/icons/m{0..10}.png`, kademe geçince `MilestoneWatch` kutlaması.
  - Ayıklama: `leads.excluded_reason/excluded_at`; yasak niş lead'ler çıkarıldı (043 + 046 tekel/hukuk/oto/zincir + 047 "site almaz": spor/üyelik, restoran, günlük gıda, hizmet/bayi; Burak: "bu adam siteyi ne yapsın" sorusuna mantıklı cevap yoksa listeye girmez) (alkol, klinik/diş/fizyo/psikolog, veteriner/pet, kasap/kuruyemiş, emlak, kreş, seramik, takı); "Ayıklanan" sekmesinde görünür, durumu "yeni" yapınca geri gelir. Yeni eklenen lead'ler `lead_ban_reason()` tetikleyicisiyle otomatik ayıklanır. (`043_lead_ban.sql`)
  - Numara doğrulama (`scripts/demo/maps_phone.py items.json`): 775 aranabilir lead Google Maps ile karşılaştırıldı → 721 aynı, 6 numara Maps’teki ile düzeltildi (notlara eski numara yazıldı), 43 kalıcı kapalı + 5 Maps’te telefonu olmayan ayıklandı. Farbake’nin Maps numarası listedekiyle AYNI → o vakada hata Google kaydında.
  - Arama ekranında işletme adı: Kestirmeler "Add New Contact" numarayı değişken olarak ALAMIYOR (Cherri `newContact` telefonu düz metin yazıyor) → Scriptable betiği **"Parobita Kisi"** (`widget/ParobitaKisi.template.js`, `__TOKEN__`): kısayol seans başında TEK KEZ `scriptable:///run?scriptName=Parobita%20Kisi&mode=prep&ret=1` (x-callback-url Scriptable’da DESTEKLENMİYOR; `ret=1` ile betik bitince `Safari.open("shortcuts://")` ile geri döner) + `waitToReturn()` ile sıradaki 60 lead'i rehbere ekler (`sc_contact_prep`, `045_contact_prep.sql`), aramalar sırasında geçiş yok. Temizlik (red/geçersiz/ayıklanmış/kopya kişileri siler, `sc_contact_status`, `044_contact_status.sql`): Burak'ın kuracağı Kestirmeler otomasyonu her gün 21:30 → Scriptable "Run Script" Parobita Kisi, parametre `clean` (arka planda); ayrıca CRM Bugün'deki 🧹 butonu. Kişilerin şirketi "Parobita Arama".
  - (2 Ara) Rehber takibi (`048_lead_contacts.sql`): `lead_contacts` (kişinin rehberinde olanlar; Scriptable her çalışmada tüm Parobita numaralarını `sc_contact_sync` ile bildirir) + `contact_queue`. Lead'ler'de "Rehber" sütunu (📇 Rehberde) ve "Seç" modu → "📇 Rehbere kaydet" (`queue_contacts`) → `scriptable:///run?scriptName=Parobita%20Kisi&mode=queue`. Seans başı prep önce kuyruktakileri ekler.
  - (3 Ara) **CRM asistanı** (sağ alttaki ✦ butonu): `supabase/functions/asistan` (Deno edge function, `--no-verify-jwt`, kendi doğruluyor). Model: Google Gemini ÜCRETSİZ katman (faturasız "Parobita CRM" Google projesi, secret `GEMINI_API_KEY`); sırayla `gemini-flash-lite-latest` (hızlı, ~0,5 sn/tur) → `gemini-flash-latest` → `gemini-3-flash-preview` (2.5 kapandı: 404); düşünme kısık (thinkingLevel low), güncel durum özeti sistem mesajında; cevap ~3 sn. Hata ayıklama: istek gövdesine `"debug":true` → `trace` döner, 429/503'te sıradakine geçer. **Burak'ın şartı: Claude, Lovable ya da parası ödenen hiçbir şeyin kullanımı yenmeyecek** (Google projesine kart ekleme, Lovable AI Gateway kullanma). Limit: kişi başı saatte 30, günde 150 mesaj. Okuma araçları kullanıcının oturumuyla (RLS); yazma araçları (`toplanti_kur`, `durum_degistir`, `not_ekle`, `istek_ilet`) `ai_pending`'e düşer, sadece kullanıcı "Onayla"ya basınca çalışır. Kılavuz: `supabase/functions/asistan/kilavuz.ts` — **CRM'e yeni özellik ekleyince kılavuzu güncelle ve fonksiyonu yeniden deploy et** (`SUPABASE_ACCESS_TOKEN=$SB_PAT npx supabase functions deploy asistan --remote=$SB_REF --no-verify-jwt --use-api --yes`). Tablolar: `ai_messages`, `ai_pending`, `feature_requests` (`051_asistan.sql`), `ai_when(s)` Türkçe zaman RPC'si.
  - (4 Ara) **Takvim — Google Takvim düzeni** (`CalendarView.tsx`, glass.css "Takvim" bloğu): tek doğal kaydırma kutusu (yatay+dikey), yapışkan gün başlığı ve saat sütunu (düz `var(--bg)`, z-index 30/20), telefonda `x proximity` snap, masaüstünde her zaman görünen alt kaydırma çubuğu; ±12 gün render. Taşıma: telefonda 380 ms basılı tut + sürükle, masaüstünde fare ile sürükle, kenarda otomatik kaydırma, 15 dk adım; bırakınca `meetings.scheduled_at` / `events.starts_at` güncellenir. Pinch ve Ctrl+tekerlek ile saat yüksekliği (`pb-cal-hp`). (14 Ara) Görünüm seçicinin yanında boyut hapı: − / kaydırıcı / + ve "Tüm hafta" (haftaya geçip görünen haftanın bütün toplantı ve etkinliklerini dikeyde ekrana sığdırır); klavye `+` `−` `0`. Saat yüksekliği 12–140 px. "🏢 İşletme adı / 📍 Yer + kişi" düğmesi (`pb-cal-anon`, varsayılan kapalı): açıkken toplantı kutusunda işletme adı yerine semt · sokak, altında yetkilinin adı.
  - **Değişiklik istekleri:** Asistan, kılavuzda olmayan gerçek bir değişiklik istenirse `feature_requests`'e yazar; Burak asistan panelindeki "İstekler" sekmesinden Onayla/Reddet der. **Burak "istekler" derse:** `select * from feature_requests where status='onaylandi'` → her birini yap → `status='yapildi', done_note='...'`. Reddedilenlere dokunma.
  - Sonuç menüsü: her `call()` sonrası `waitToReturn()` — menü görüşme bitip Kestirmeler'e dönünce açılır. Test kısayolu: **Parobita Donus Testi** (`donus_test.cherri`, 05393801338'i arar).
  - TEST EDİLMEDİ (telefon gerekli): x-callback dönüşü, waitToReturn davranışı, Scriptable rehber izni.
  2. **CleanMyMac'in ücretsiz muadili** (native Swift menü çubuğu uygulaması, sürekli tarama/polling YOK): disk haritası, önbellek/log temizliği, büyük-eski dosyalar, kopyalar, uygulama + artıkları kaldırma, açılış öğeleri, RAM/CPU/pil. Hep Çöp Sepeti'ne, kalıcı silme yok. Tam Disk Erişimi gerekebilir.
  3. **Canopy 2'nin ücretsiz muadili:** önce uygulamayı ve özelliklerini incele, sonra Mac Duo gibi hafif native uygulama. Yapılabilirlik inceleme sonrası söylenecek.
- **(30 Kas) Rakip bildirimleri — CANLI** (`037_rival_notifications.sql`, cron `rival_notifications` her dakika): biri 90 dk aradan sonra aramaya başlayınca / maratona girince diğerine; biri son 1 saatte ≥10 arama yaparken diğeri 90 dk'dır aramıyorsa (10:00–19:30, 2 saatte bir); 50/100/150 arama eşiği; 20:15 gün sonu "Bugünü X kazandı" (arama, eşitse toplantı). Başka oturumun yazdığı kopya `038_rival_notify.sql` silindi, UYGULAMA.
- **(30 Kas) Aylak gün — CANLI** (`038_aylak.sql`, tablo `slacks`, cron `slack_check` 5 dk): Pzt–Cmt günde <10 arama (o gün 2+ toplantı yoksa) = kaçış gibi sayılır, `rivalry.ezik`'e eklenir (Bahaneci → Kaplumbağa → Koltuk Pezevengi → Fakir). 16:00'da 0 aramadaysa uyarı, 20:15'te hüküm: kişiye `level_shout`, diğerine 😂. Seviye sadece maraton bitirerek düşer. `tr_upper()` Türkçe büyük harf için.
- **(30 Kas) Eller serbest — YAZILDI, imza/test bekliyor:** `shortcuts/sesli.cherri` → "Parobita Sesli" (build.sh ve imzala.command'a eklendi). iOS kısayolu aramanın bittiğini bilemediği için her tur Siri ile başlar: kulaklık tuşuyla kapat → tuşa basılı tut → "Parobita sesli" → "X nasıl geçti?" serbest cümle (`040_voice.sql`: `tr_outcome`, `tr_contact`, `voice_parse`, `sc_voice`; cümle aramanın notu olur) → sadece toplantıda gün yoksa gün, yetkili yoksa ad sorulur → internetsizde cümle `sonuclar.txt` 7. alanına yazılır, `sc_sync` çözer (çözemezse yarın sonra_ara) → tekrar edilip "evet" ile kaydedilir ("evet, dur" = kaydet ve bitir) → sıradakini arar ve biter. İnternetsiz Türkçe dikte Burak'ın telefonunda çalışıyor (test edildi); internetsizde `sira.txt` + `sesli_bekleyen.txt`, sonuç `sonuclar.txt`'e. Sunucu: `039_tr_when.sql` — `tr_when()` (Türkçe zaman → ISO / saatsiz gün), `tr_when_label()`, `sc_when(t,s)` önizleme RPC'si; `parse_when`, `sc_result`, `sc_sync` artık Türkçe zamanı anlıyor. WhatsApp → +2 gün, uzun vade → +3 ay sabit. Ses testi: `sesli_test.cherri`. Otomatik tur denemesi: aynı kaynaktan "Parobita Sesli Oto" (`__AUTO__`=1) üretiliyor; Kestirmeler otomasyonu "Telefon kapatılınca → Parobita Sesli Oto" ile çalışır, sadece sesli modun son 45 dk içinde açtığı ve sonucu girilmemiş arama varsa devam eder (bayrak `sesli_bekleyen.txt` = "yyyyMMdd-dakika"). iOS'ta "arama bitti" tetikleyicisi yok; bu otomasyonun kilitli telefonda tetiklenip tetiklenmediği TEST EDİLMEDİ.
- **(14 Ara) Red numara listeye dönmesin — CANLI** (SQL 26 Ara'da Burak'ın Mac'inden uygulandı; `red_teshis.sql` sayımı: redi sonradan ezilen 0, redli kopyası olan açık kayıt 0, tek bir numara 5 kayıtta): `supabase/054_red_kalici.sql` → `on_call_insert` artık daha yeni arama varsa durumu ezmez, çevrimdışı senkron (client_ref) red/geçersiz/toplantı/müşteriyi açık duruma döndürmez; `call_queue_p` aynı numaranın (son 10 hane, `bot_digits`) kesin sonuçlu ya da yasaklı kopyası varsa lead'i listeye almaz, açık kopyalardan sadece en küçük id'liyi alır; `tr_outcome`'da açık ret cümleleri (istemiyor, gerek yok, bir daha aramayın…) önce red sayılır (şimdilik/ileride/seneye varsa uzun vade). Uygula: `python3 scripts/sql.py supabase/054_red_kalici.sql`. Etkilenen kayıt sayımı (sadece okuma): `python3 scripts/sql.py scripts/red_teshis.sql` — kopya silme / red geri yükleme Burak onaylamadan YAPILMAZ. Web: arama kaydına `called_at` istemci saatiyle yazılıyor. Kısayol (`ara.cherri`, `sesli.cherri`): internet varken her açılışta senkron (liste.txt hep güncel), senkron başarısızsa liste/sonuçlar silinmiyor, `sc_result` cevabında `ok` yoksa sonuç `sonuclar.txt`'e yazılıyor. Kısayollar yeniden derlenip imzalanmalı ve iki telefona kurulmalı.
0. **(29 Kas) Özen puanı + toplantı cümleleri:** `supabase/037_demo_insight.sql` YAZILDI, UYGULANMADI (SB_PAT bu oturumda yoktu). Uygulanınca "Toplantı Demo Sitesi" görevinin prompt'u güncellenecek: fotoğraf kontaktından 1–10 lüks/özen puanı (8+ = 💎, tasarım tarifi daha özenli ama yine TEK mesaj, kredi artmaz), 4–6 toplantı cümlesi (paket önerisi dahil), seçilen 6 fotoğrafın URL'si → `bot_demo_save`'in yeni `lux, lux_note, photos, pitch` parametreleri. Toplantı panelinde gösterim (Özen etiketi, foto şeridi, "Toplantıda kullan") zaten yayında; kolonlar yokken sessizce gizli.
1. **Kısayolu imzala ve dağıt** (en son: 7 sonuç seçeneği + saat düzeltmesi). Burak Mac'te `bash ~/Downloads/parobita-imza/imzala.command` çalıştırır. Sonra kendi telefonuna `~/Downloads/ara-burak/Parobita Ara.shortcut`'ı, Korhan'a `~/Downloads/ara-korhan/Parobita Ara.shortcut`'ı yükler. **Senin dosyanı Korhan'a verme**, içinde kişiye özel token var.
2. **Açık soru:** Korhan "Fzt. Nur & Fzt. Gizem" kaydını toplantı olarak girmiş ama yetkili alanına "WP'den AT" yazmış. Bu kayıt toplantıdan çıkarılıp `wp` durumuna çevrilsin mi? Burak'a sor.
3. **Korhan'ın 4 toplantısının saati yok:** Kısayol hatası yüzünden saat kaydedilmedi. Toplantılar şunlar:
   - Pet Care: 29 Kas, muhtemelen 15:00
   - Filika Cafe: 29 Kas
   - Happypets: 1 Ara
   - Fzt. Nur: 28 Kas

   Doğru saatler Korhan'ın iPhone takviminde. Burak'tan al ya da Korhan CRM'den girsin.
4. **O-X FİT ve Lufi:** Bir sonraki takip tarihleri girilmedi.
5. **Optik satışlarının tarihleri yaklaşık.** Burak doğrusunu söylerse düzelt.
6. **Konum bulma:** 1.030 leadin ~365'i sokak düzeyinde, kalanı mahalle merkezinde. Hassaslaştırmak için `python3 scripts/geo_photon.py 1500` (Photon'a nazik ol, istek başına ~0,35 sn). Yeni leadlerin konumunu CRM tarayıcıda kendisi buluyor (`geocodeMissing`).
7. **Günlük lead görevi:** Burak açmak isterse etkinleştir. Prompt'a lead başına `lat`/`lng` göndermesini ekle; `bot_add_leads` bunları zaten kabul ediyor. Görev Burak'ın Mac'ine bağlı, prompt değişikliği Mac'te onay istiyor.
8. **Veteriner ve hayvanla ilgili leadler** eski listelerde duruyor, oysa bunlar yasak niş. Korhan'ın bazı toplantıları da veteriner. Bunların listeden çıkarılıp çıkarılmayacağı henüz kararlaştırılmadı.
9. **Arama ekranı istatistikleri:** Burak ve Korhan'ın test istatistikleri sıfırlandı. Test lead'leri (`source='test'`) tamamen silindi.
10. **Widget:** Scriptable kurulumu Burak'ta (parametre ve "Open URL" ayarı). Widget altındaki "Scriptable" yazısı ancak iOS ana ekranında "Büyük simgeler" seçilirse kalkıyor.

### Bilinen sınırlar (tekrar uğraşma)
- CRM'deki butondan kısayol açılınca **Kestirmeler uygulaması her zaman tam ekran açılıyor**. (30 Kas) Parobita Ara'dan `returnToHomescreen()` KALDIRILDI: ana ekrandan çalışan kısayolun menüsü arama ekranının üstüne çıkıp hoparlör vb. tuşları kapatıyordu; Kestirmeler içinde kalınca menü görüşme bitince görünüyor (Burak: "eskiden böyleydi, daha güzeldi").
- iOS, kısayoldan ana ekrana eklenmiş web uygulamasına **geri dönmeye izin vermiyor**. Link açılırsa Safari'de açılır.
- Menü dışına dokunmak kısayolu öldürüyor. Bunun telafisi: sonucu girilmemiş arama bir dahaki açılışta "🔁 Tekrar ara / sonuç seç" olarak geliyor, maraton da sunucu tarafında takip ediliyor.
- Kısayol başka bir kısayolu çalıştırırsa iOS her seferinde izin soruyor. Bu yüzden senkron mantığı Parobita Ara'nın içine gömüldü.
- Wi-Fi adını okumak her seferinde izin istiyor. Bu yüzden `isOnline()` (dış IP) kullanılıyor.
- Shortcuts'ta `formatDate(..., "ISO 8601")` sadece tarihi veriyor. Her zaman `"Custom", "yyyy-MM-dd'T'HH:mm:ssZZZZZ"` kullan.
- Safari'de gerçek Liquid Glass ışık kırılması (backdrop SVG filter) çalışmıyor. Bulanıklık, saydamlık ve kenar parıltısıyla taklit ediliyor.
- **Animasyon tuzakları:**
  - Bir ata elemanda `transform` animasyonu `fill-mode: both` ile kalırsa, içindeki `position: fixed` paneller bozuluyor. Sayfa animasyonları `backwards` kullanıyor.
  - iOS, dokunma başlarken DOM değişirse tıklamayı yutuyor. Bu yüzden TabBar navigasyonu `pointerup`'ta yapılıyor.

## /people

- **Korhan Yetimoğlu:** Ortak (50/50). Hem arıyor hem toplantıya gidiyor. Satıştan sonra ürünleri o yüklüyor, siteyi Burak yapıyor. Arayıcı ekibi kurma fikri ve sorumluluğu onda. CRM hesabı korhanyetimoglu68@gmail.com, rolü owner. Kendi kısayol tokenı var.
- **Burak** CRM'de burak@parobita.com, rolü owner.
- İkisi de `owner`.
- **Cem (tam adı Dikran Cem Çoban; CRM'de kısa adı `profiles.nick` = "Cem"):** Ekibin ilk arayıcısı (Ara 2026), rolü `caller`, komisyonla çalışır; sadece arama yapar, toplantıya ve takibe kurucular gider. Hesabı henüz açılmadı (bkz. 055).

---

## Teknik başvuru

### Linkler ve hesaplar
| Ne | Nerede |
|---|---|
| Canlı uygulama | https://parobita-crm.parobitabusiness.workers.dev |
| GitHub | `parobitaagency/parobita-crm`. `main`'e push yapınca Cloudflare Workers otomatik yayınlıyor. |
| Cloudflare | Workers static assets, `wrangler.jsonc` (SPA fallback). Hesap parobitabusiness. |
| Supabase | Proje ref `lzxkowlecpiwvbwrjqxs`, eu-central-1 (Frankfurt). URL `https://lzxkowlecpiwvbwrjqxs.supabase.co` |
| Supabase publishable key | Herkese açık, uygulamada ve kısayollarda gömülü: `sb_publishable_-cMxpW6ET4taE0in1oE7iw_sDDVtR4m` |
| VAPID public key | `src/components/PushToggle.tsx` içinde. Private key edge function secret'larında. |
| Ofis (mesafe başlangıcı) | `app_settings` tablosu: Pylon Residence, Bağcılar Mah. 271. Sok., Çankaya (GOP) |
| Burak'ın Mac klasörleri | `~/Downloads` (bağlı klasör): `parobita-imza/` imzasız dosyalar ve `imzala.command`; `ara-burak/` ile `ara-korhan/` imzalı kısayollar ve widget; `Notion_Yedek_2026-11-27.zip` |

### Gizli bilgiler (değerleri burada YOK)
- **`.env`:** Repo kökünde, git'e girmez. İçinde `SB_REF`, `SB_PAT` (Supabase personal access token), `SB_SECRET` (service role), `SB_PUB` var. Değerleri Burak'tan iste ya da Supabase panelinden al.
- **Kısayol tokenları:** `profiles.shortcut_token` (kolon izinleriyle istemciden gizli). `select full_name, shortcut_token from profiles` ile servis rolüyle oku.
- **Bot tokenı:** `bot_config` tablosunda. "Günlük Cold Call Listesi" görevinin prompt'unda da var.
- **Cron secret:** Supabase Vault'ta `cron_secret` adıyla. Edge function'lar `x-cron-secret` başlığıyla doğruluyor.
- **Kullanıcı şifreleri:** Burak ve Korhan kendileri yönetiyor, hiçbir yere yazılmaz.

### Repo yapısı
```
src/
  App.tsx              Kabuk: kenar çubuğu, TabBar, sayfa kaydırma jesti, cam başlık, maraton kilidi
  main.tsx             autoupdate → ErrorBoundary → Router → SessionProvider
  styles.css           Temel (Notion çizgisi) · glass.css: Liquid Glass katmanı (v1–v4, en sondaki kazanır)
  lib/supabase.ts      İstemci (offlineFetch), tipler, STATUS/STAGES/PACKAGES, waLink/waText
  lib/offline.ts       GET önbelleği (pb-cache-v1) + yazma kuyruğu (pb-queue-v1)
  lib/session.tsx      me, people, badges, marathon
  lib/geo.ts           useBase, km, fmtKm/fmtMin, dirUrl, geocodeMissing (Photon)
  lib/prefetch.ts      Çevrimdışı için ön yükleme · lib/autoupdate.ts: SW güncellemesi
  pages/               Today, Leads, Meetings, Deals, Analytics, Login
  components/          TabBar (mercek hap), LiquidPill, Panel (aşağı çekip kapatma), LeadPanel,
                       MeetingPanel, EventPanel, CalendarView, Rivalry, PushToggle, OfflineBar, ErrorBoundary
public/push-sw.js      Push + notificationclick (vite-plugin-pwa importScripts)
supabase/NNN_*.sql     Göçler sırayla (001–027). 016 içindeki bot token <BOT_TOKEN> ile karartıldı.
supabase/functions/    push (Web Push gönderimi) · geocode (OSM engelliyor, KULLANILMIYOR, cron'u kaldırıldı)
shortcuts/             ara/senkron/kontrol.cherri (token: __SHORTCUT_TOKEN__), build.sh, imzala.command, actions/
widget/                Parobita.template.js (Scriptable, token: __TOKEN__ = shortcut_token)
scripts/               sql.py (Management API ile SQL), geo_photon.py (toplu konum bulma)
```

### Veritabanı
- **Tablolar:**
  - `profiles` (role owner/caller, shortcut_token, call_prefs)
  - `leads` (status: yeni/acmadi/sonra_ara/wp/uzun_vade/red/toplanti/musteri/gecersiz; call_back_at, wa_sent_at, lat/lng/geo_level, served_at/by, tier ust/orta/alt, source)
  - `calls` (outcome, client_ref unique)
  - `meetings`, `deals` (stage toplanti/demo/teklif/dusunuyor/satis/kayip, package, amount, closed_at), `payments`, `events`
  - `push_subscriptions`, `notifications` (dedupe_key), `marathons`, `quotes`
  - `lead_blocklist`, `notion_archive`, `daily_reports`, `bot_config`, `geo_cache`, `app_settings`
- **Görünümler:** `meetings_missing`, `meetings_awaiting_result`, `rivalry`.
- **Kısayol RPC'leri** (`t` = shortcut_token ile):
  - `sc_status`, `sc_next` (sırayı `call_queue(uid)` veriyor, `call_prefs`'e uyar, gece kilidi var, sonucu girilmemiş aramayı "pending" olarak döner)
  - `sc_result` (sonucu `apply_outcome` ile işler; `at_time` alanında "+2d / +1w / +3m / +1h" ya da ISO tarih kabul eder)
  - `sc_sync` (çevrimdışı sonuçlar ve liste), `sc_marathon_start`, `sc_marathon_end_empty`
- **Bot RPC'leri** (bot token ile): `bot_context`, `bot_check`, `bot_add_leads` (lat/lng kabul eder), `bot_block`, `bot_report`, `bot_record_sale`.
- **Widget RPC'si:** `widget_data(t)`.
- **Yardımcı fonksiyonlar:** `km()`, `parse_when()`, `apply_outcome()`, `call_queue()`.
- **Cron (pg_cron):**
  - Her dakika: `detect_escapes` (10 dk hareketsizlik = kaçış), `generate_notifications`, `send_push`, `event_notifications`
  - 5 dakikada bir: `potential_notifications`, `sales_digest`, `wa_notifications`
- **Yeni SQL fonksiyonu ekledikten sonra:** `notify pgrst, 'reload schema'`. Yoksa REST 404 döner.
- **Güvenlik:** RLS açık. Leads için `is_owner() or assigned_to = auth.uid()`. `profiles` tablosunda istemci sadece `full_name, phone, notify_quiet_*, call_prefs` kolonlarını güncelleyebilir.

### Satış kaydetme (sohbetten)
```bash
curl -s https://lzxkowlecpiwvbwrjqxs.supabase.co/rest/v1/rpc/bot_record_sale \
  -H "apikey: <publishable key>" -H "Content-Type: application/json" \
  -d '{"t":"<bot token>","name":"İşletme","amount":9000,"paid":9000,"on_date":"2026-11-28","pkg":"profesyonel","who":"burak","note":"..."}'
```

### Geliştirme döngüsü
```bash
npm i
npx tsc --noEmit -p . && npm run build                 # tip kontrolü + derleme
git push                                               # Cloudflare otomatik yayınlar; PWA birkaç dakikada kendini günceller
python3 scripts/sql.py supabase/0NN_yeni.sql           # göç uygula (sonra supabase/ altına commit et)
```
- **Ekran kontrolü:** `npx vite preview` + Playwright ile 390×844 (telefon) ve 1400×900 ekran görüntüsü al. Giriş için test hesabı yok, Burak'tan iste ya da Korhan'ın hesabıyla bakmak için izin al.
- **Kısayol değişikliği:**
  1. `shortcuts/*.cherri` düzenle.
  2. `CHERRI=... SHORTCUT_TOKEN_BURAK=... SHORTCUT_TOKEN_KORHAN=... ./shortcuts/build.sh`
  3. İmzasız dosyaları Burak'ın Mac'inde `~/Downloads/parobita-imza/` klasörüne koy (`ara_burak.shortcut`, `ara_korhan.shortcut`, `senkron_*.shortcut`).
  4. Burak `bash ~/Downloads/parobita-imza/imzala.command` çalıştırır.
- **Cherri notları:** `#include 'actions/...'` gerekiyor. Sözlük değerleri tipli. Metin içinde süslü parantezli JSON derlemeyi bozuyor; çevrimdışı dosyalar bu yüzden `¦` ile ayrılmış satırlar kullanıyor. `run()` bir girdi değişkeni istiyor.

---

## /areas — Diğer bağlam (kısaca)
- **Müşteri siteleri:** Lovable ile yapılıyor, sonra GitHub repo üzerinden düzenleniyor. Örnekler: Optik Lenti (optiklenti.com.tr), Yaşar Optik (yasaroptik1986.com), Bergöz. Önce Parobita domaininde yayınlanıyor, sonra müşterinin domainine taşınıyor.
- **Bu sohbette başlayan, CRM dışı konular:** Pet shop'lara otomatik site satışı vaat eden bir Instagram reel'i (sonuç: büyük ölçüde satış hunisi, yüz yüze satış doğru yol). Küçük leadler için WhatsApp ile demo gönderme fikri. Telefon ve SMS yapay zekâ asistanı fikirleri. Hiçbiri karara bağlanmadı.
