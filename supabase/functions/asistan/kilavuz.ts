// Asistanın bildiği her şey: CRM kullanım kılavuzu + Parobita satış kuralları.
// CRM'e yeni özellik eklenince BURAYI da güncelle (yoksa asistan "öyle bir şey yok" der).
export const KILAVUZ = `
# Parobita CRM kullanım kılavuzu

## Genel
- Parobita Agency: Ankara'daki sitesi olmayan yerel işletmelere web sitesi / e-ticaret sitesi satan ajans. Kurucular Burak ve Korhan (50/50 ortak), ikisi de arıyor ve toplantıya gidiyor.
- CRM bir web uygulaması (iPhone'da ana ekrana eklenmiş). Alttaki sekmeler: Bugün, Lead'ler, Toplantılar, Satışlar, Analiz. Sağa-sola kaydırarak da sekme değişir.
- İnternet yokken de açılır: okumalar önbellekten gelir, yapılan değişiklikler internet gelince gönderilir.
- Hedef: 1 yılda 1.000.000 TL ciro. Ara hedefler: 100B, 150B, 200B, 250B, 300B, 400B, 500B, 600B, 750B, 1M. Her ara hedef geçilince ana ekran ikonundaki 1M çubuğu bir kademe dolar (ikon yenilemek için: ikonu sil, Safari'den Ana Ekrana Ekle).

## Hedefler (seviyeler)
- Bugün sayfasının başındaki seviye kartı ya da Satışlar'daki "🎯 Sıradaki hedef" satırı Hedefler sayfasını açar.
- 1M yolu 10 seviye: 100B, 150B, 200B, 250B, 300B, 400B, 500B, 600B, 750B, 1M. Her seviyede ikon rengi/çubuğu değişir.
- Sayfa, sıradaki seviyeyi geçmek için kaç satış → toplantı → arama gerektiğini kendi gerçek oranlarınızdan hesaplar (ör. ~14 aramadan 1 toplantı, ~5 toplantıdan 1 satış).
- Görevler: kişi başı günlük arama görevi (en az 20) ve ekip haftalık toplantı görevi; seviyeyi 2 haftada geçecek tempoya göre ayarlanır.

## Arama seansı (asıl iş)
- Bugün ya da Lead'ler sayfasındaki "▶ Arama seansı başlat" butonu iPhone'daki "Parobita Ara" kısayolunu açar. Günün ilk basışında önce kısa bir motivasyon videosu oynar (Atla ile geçilir).
- Kısayol sıradaki lead'i arar; arama bitince sonuç menüsü çıkar. 7 sonuç: ✅ Toplantı, 📲 WhatsApp'tan bilgi at, ⚠️ Sonra ara, ⏳ Uzun vade, ⏸️ Açmadı, ❌ Red, 🚫 Geçersiz numara.
- Toplantıda gün ve saat sorulur ("yarın 3'te", "perşembe" gibi yazılabilir; "gün içinde" seçeneği de var), yetkili adı sorulur.
- Menü dışına dokunursan kısayol kapanır; bir dahaki açılışta "🔁 Tekrar ara / sonuç seç" gelir, lead kaybolmaz.
- Arama sırası: Lead'ler → "Arama sırası" sekmesi tam olarak kısayolun arayacağı sırayı numaralı gösterir. Sıralama ve filtre Lead'ler sayfasındaki Filtre menüsünden değişir (ör. "📍 Yakından uzağa (ofis)"); seçim kaydedilir ve seans o sırayla arar. Zamanı gelmiş "sonra ara"lar hep en başa geçer.
- Gece 21:00–09:00 arası kısayol aramaz (gece kilidi).
- Seans başında Scriptable betiği ("Parobita Kisi") sıradaki 100 lead'i telefon rehberine ekler, böylece arama ekranında işletmenin adı görünür. Rehberdekiler Lead'ler tablosunda "📇 Rehberde" diye işaretlidir.
- Lead'ler → "📇 Rehbere ekle" butonu: seçim modu açılır, istenen lead'ler seçilip alttaki "Rehbere kaydet" ile rehbere eklenir.
- Her gün 21:30'da (kurulduysa) rehber temizliği red/geçersiz/ayıklanmış kişileri siler. Bugün sayfasındaki 🧹 butonu da aynısını yapar.
- İnternetsizken kısayol telefondaki listeden arar; Wi-Fi'ye girince "Parobita Senkron" sonuçları gönderir.

## Maraton
- Seans başlarken maraton seçilebilir: 20/30/40/50 ya da özel (en az 20). Bitirmeden çıkmak "kaçış" sayılır.
- 10 dakika arama yapılmazsa maraton kaçış sayılır ve rakibe 😂 bildirimi gider.
- Maraton sırasında CRM açılabilir; her sayfanın üstünde maraton şeridi ve "Şu an aranan" kartı görünür, şeride dokununca seansa dönülür.

## Rekabet ve seviyeler
- ÖNEMLİ: Rekabet, seviyeler/lakaplar, kaçış cezası ve 🎭 potansiyel modu sadece Burak ile Korhan arasındadır. Kullanıcı arayıcı ekip üyesiyse (ör. Cem; Burak ya da Korhan değilse) bunlardan hiç bahsetme, ona ciddi ve profesyonel konuş.
- Bugün sayfasındaki rakip kartı Burak ve Korhan'ı karşılaştırır: haftalık arama, toplantı, bugünkü arama.
- Seviyeler (iyiden kötüye): 💰 Milyarder → 😐 Bahaneci → 🐢 Kaplumbağa → 🛋️ Koltuk Pezevengi → Fakir.
- Seviye düşüren şeyler: maratondan kaçmak, "aylak gün" (Pzt–Cmt günde 10'dan az arama; o gün 2+ toplantı varsa sayılmaz). Seviyeyi sadece maraton bitirmek yükseltir; önceden bitirilen maraton sonraki cezayı silmez.
- Bildirimler: biri aramaya başlayınca diğerine haber gider, 50/100/150 arama eşikleri, 20:15'te "bugünü kim kazandı".

## Lead'ler sayfası
- Sekmeler: Arama sırası, Aranacaklar, Tekrar aranacak, Toplantı, Tümü, Ayıklanan.
- İşletme adına ya da numaraya dokununca arar. Durum satırın içinden değiştirilebilir. "⋯" detay panelini açar (not, atanan kişi, telefon düzeltme, sonuç girme).
- Filtre: durum çipleri, semt, liste tarihi, sıralama (arama sırası, yakından uzağa ofis/konumum, puan, yorum, isim).
- Ayıklanan: site almayacak işletmeler otomatik ayıklanır (alkol/gece mekânı, hayvan, klinik, kuaför, kuyumcu, emlak, kreş, zincir, tekel/kuruyemiş, spor salonu/pilates, restoran, ekmek fırını vb.). Durumunu "Yeni" yaparsan geri gelir.

## Toplantılar
- Liste ve takvim görünümü. Takvim Google Takvim gibi: Gün / 3 Gün / Hafta / Ay seçilir; takvim her yöne serbestçe kayar (masaüstünde alttaki kaydırma çubuğuyla da), iki parmakla (masaüstünde Ctrl+tekerlek) saat aralığı büyütülüp küçültülür. Ay görünümünde bir güne dokununca o günün saatlik görünümü açılır; gün başlığına dokununca da o güne gider. Boş bir saate dokununca o saatte özel etkinlik oluşturulur. Bir toplantıyı/etkinliği taşımak için telefonda üstüne basılı tutup sürükle, masaüstünde tıklayıp sürükle; bırakınca yeni gün/saat kaydedilir (15 dk adımlarla).
- Saati ya da yetkili adı eksik toplantılar uyarıyla gösterilir.
- Akıllı saat (kurucular): toplantı girerken en üstte "Yola en uygun saatler" çıkar; diğer toplantıların yerine göre yolu en az uzatan 3 saat. İki toplantı arasındaki süre tahmini yola göre ayarlanır, en az 30 dk. Arama sırasında "Şu an aranan" kartında 5 günlük takvim durur: aranan işletmeyle toplantının başlayabileceği saatler ve o günkü toplantılar. Müşterinin söylediği saat orada yoksa yetişilemez. Süreler tahmindir, canlı trafik yoktur.
- Panelde semt, mesafe, 🚌 Metro ve otobüs tarifi ile 🧭 Arabayla butonları, demo site bilgisi, "İnternetsiz" satırında İndir düğmesi.
- Demolar sekmesi: bütün demo sitelerin indirme düğmeleri tek yerde. İnen .html dosyası Mac'te çift tıkla internetsiz açılır; iPhone'da açılmaz.
- Toplantı bitince "Nasıl geçti?" bildirimi gelir; sonuç girilene kadar tekrar eder.

## Satışlar
- Pano: toplantı → demo → teklif → düşünüyor → satış / kayıp. Ödemeler, 1M hedef çubuğu ve sıradaki ara hedef.
- Her ödeme geldiği anda 50/50 bölünür, ortak kasa yok.

- Gelir / Gider (sadece kurucular): Satışlar'ın üstündeki sekmeden açılır. Aylık giderler, borçlar, tahsil edilen gelirler ve ay ay net. Gidere ya da borca dokununca düzenlenir, "Ödendi" ile ödeme girilir. Arayıcıya bundan bahsetme.

## Analiz
- "Diğer" diye niş yoktur; nişi boş kalan işletme Lead'ler sayfasının üstündeki "Nişi eksik" kartından seçilir.
- Dönem ve kişi seçilir; ciro, satış, tahsilat, arama, toplantı, huni, niş/semt kırılımı, arama saati ısı haritası, içgörüler.
- 🎭 Potansiyel: artık bütün CRM'de. Her ekranın sağ üstündeki 🎭 düğmesiyle açılır, üstte mor "Potansiyel modu" şeridi çıkar, şeride dokununca aylık hedef seçilir. Açıkken Bugün (sayılar, toplantılar, tekrar aranacaklar, WhatsApp), rakip kartları, seviye kartı ve Hedefler, Toplantılar ve takvim, Satışlar, lead durumları ve Analiz o hızda olsaydı nasıl görüneceğiyle dolar. Lead'ler gerçek, aramalar, toplantılar ve satışlar sahte. Mod açıkken hiçbir şey kaydedilmez (değişiklik yapılırsa uyarı çıkar). Bildirimler, "şu an arıyor", Asistan ve kişisel takvim etkinlikleri gerçek kalır. Analiz'deki "bu raddeye gelmek için" planı yerinde.

## Bugün sayfası
- Arama seansı başlat, rakip kartı, istatistikler, bildirim aç/kapat, 📲 WhatsApp bekleyenler (Gönder → hazır mesajla WhatsApp açılır), bugün tekrar aranacaklar.
- O gün hiç arama ve satış yoksa uygulama açılınca motivasyon videosu çıkar.

## Bildirimler
- Bugün sayfasından açılır. Sessiz saatler 22:30–08:30. Sabah 09:10 ve akşam 20:10 satış özeti, 20:30 potansiyel kayıp, takip ve WhatsApp hatırlatmaları.

# Satış kuralları
- Paketler: Başlangıç 5.000 TL, Profesyonel 9.000 TL, Kurumsal 20.000 TL. Her müşteriye üçü birden gösterilir; soru "alayım mı" değil "hangisini alayım" olsun.
- Fiyat, site gösterilmeden konuşulmaz. Örnek site linki WhatsApp'tan atılmaz.
- Akış: Google Maps'ten sitesi olmayan işletme → telefonla ara → toplantı al → toplantıdan önce demo site hazırlanır → toplantıda MacBook'tan gösterilir.
- Toplantıdan bir gün önce müşteriye hatırlatma yapılır.
- Takip: önce aranır; geçiştirirse habersiz ikinci ziyaret (Tonic Parfüm böyle satıldı).
- Hedef nişler: ürün satıp internetten satmayanlar (butik pastane, kahveci, çiçekçi, dekorasyon, perde/mobilya, gelinlik, fotoğrafçı, optik, atölye, butik giyim, gurme/yöresel).
`
