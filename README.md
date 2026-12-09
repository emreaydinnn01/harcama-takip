# Harcama Takip — Local-First Kişisel Finans & Aylık Bütçe Defteri

[![CI](https://github.com/emreaydinnn01/harcama-takip/actions/workflows/ci.yml/badge.svg)](https://github.com/emreaydinnn01/harcama-takip/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61dafb.svg)](https://react.dev/)

Aylık harcamalarını, sabit aboneliklerini, taksitli alışverişlerini ve nakit girişlerini **tamamen kendi tarayıcında (local-first)** görselleştiren, sunucu veya veritabanı kurulumu gerektirmeyen açık kaynaklı kişisel finans paneli.

> **Gizlilik Öncelikli:** Tüm finansal verilerin tarayıcı içi `IndexedDB` veritabanında saklanır. PDF, Excel, CSV ve yerel OCR (`Tesseract.js`) işlemlerinin tamamı cihazında çalışır; verilerin hiçbir harici sunucuya gönderilmez *(opsiyonel Gemini AI OCR modu yalnızca sen kendi API anahtarını girersen aktif olur)*.

---

## Özellikler

- **Tek Bakışta Aylık Özet (Genel Bakış):** Toplam harcama, kendi bütçenden çıkan tutar, ek/ortak kart harcamaları, abonelik payı, kategori bazlı yatay dağılım ve son 6 aylık harcama-gelir trendi.
- **Kişisel Bütçe vs. Bütçe Dışı Kart Ayrımı:** Banka kartı, kredi kartı, nakit ve *ek/ortak/şirket kartı* için dinamik `"Kendi bütçemden düşsün mü?"` ayarı. Böylece yatırım önerisi yalnızca kendi cebinden çıkan gerçek nakit akışına göre hesaplanır.
- **Akıllı Yatırım / Birikim Önerisi:** Gelen para ile kendi harcamaların arasındaki net fazladan **Temkinli (%50)**, **Dengeli (%70)** veya **Agresif (%85)** stratejiye göre aylık yatırım ve nakit tamponu önerisi.
- **Ekstre İçe Aktarma (PDF / Excel / CSV):**
  - Banka ekstrelerini sürükle-bırak ile yükle, sütunları eşleştir, mükerrer kayıtları ve iç transferleri otomatik yakala.
  - Yerleşik **Yapı Kredi Hesap Hareketleri PDF** ve **Yapı Kredi / KoçAilem Kart Ekstresi** ayrıştırıcısı + yeni bankalar için modüler eklenti yapısı.
- **Hibrit Ekran Görüntüsü OCR:**
  - **Yerel Mod (Ücretsiz & Çevrimdışı):** `Tesseract.js` + otomatik koyu tema kontrast iyileştirme ile mobil bankacılık ekran görüntülerinden harcama çıkarma.
  - **AI Vision Modu (Opsiyonel):** Kendi Gemini API anahtarınla yüksek doğruluklu JSON tabanlı görsel ayrıştırma.
- **Tek Satır Akıllı Nakit Girişi:** `"Maaş 28000"`, `"05.11 freelance 4.5k"` veya `"Nakit 1000"` yazıp `Enter`’a basarak tarih, açıklama ve tutarı otomatik ayırma.
- **Taksit Bölme & Abonelik Yönetimi:** Taksitli alışverişleri gelecek aylara otomatik bölme; aktif abonelikleri her ayın grafiklerine otomatik yansıtma.
- **Dinamik Yapı & Çoklu Para Birimi:** Özel kartlar, özel kategoriler, `TRY / USD / EUR / GBP` desteği, açık/koyu tema ve tek tıkla **JSON Yedek Al / Geri Yükle**.

---

## Hızlı Başlangıç

**Gereksinimler:** Node.js `18+`

```bash
# 1. Depoyu klonla
git clone https://github.com/emreaydinnn01/harcama-takip.git
cd harcama-takip

# 2. Bağımlılıkları kur
npm install

# 3. Geliştirme sunucusunu başlat
npm run dev
```

Uygulama varsayılan olarak `http://localhost:5173` adresinde açılır. İlk açılışta **“Örnek veri yükle”** butonuna tıklayarak 3 aylık örnek verilerle tüm ekranları hemen inceleyebilir, ardından **Ayarlar → Tüm işlemleri sıfırla** diyerek kendi verilerini girmeye başlayabilirsin.

### Komutlar

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Vite geliştirme sunucusunu başlatır |
| `npm run typecheck` | TypeScript tip kontrolünü çalıştırır |
| `npm run build` | Tip kontrolü + production build (`dist/`) üretir |
| `npm run preview` | Production build çıktısını yerelde önizler |

---

## Mimari & Klasör Yapısı

Proje, veri saklama katmanı, hesaplama motoru, içe aktarma ayrıştırıcıları ve arayüz bileşenleri birbirinden bağımsız olacak şekilde modüler tasarlanmıştır:

```text
src/
├── types/
│   └── finance.ts                  # Tüm domain veri tipleri (tek doğruluk kaynağı)
├── config/
│   └── defaults.ts                 # Varsayılan kategoriler, kartlar, para birimleri, yatırım stratejileri
├── services/
│   ├── storage/
│   │   ├── types.ts                # Soyut FinanceStorageAdapter arayüzü
│   │   └── indexedDbAdapter.ts     # Dexie (IndexedDB) yerel depolama uygulaması
│   ├── analytics/
│   │   └── financeEngine.ts        # Saf TypeScript analiz, taksit bölme ve yatırım hesaplama motoru
│   └── importers/
│       ├── categorizer.ts          # Anahtar kelime tabanlı kategorileme ve mükerrer kayıt tespiti
│       ├── parsingUtils.ts         # Türkçe/uluslararası tarih, tutar ve serbest metin ayrıştırıcı
│       ├── csvExcelParser.ts       # PapaParse + SheetJS (.csv, .xlsx, .xls) okuyucu
│       ├── pdfParser.ts            # Tarayıcı içi pdf.js okuyucu ve banka yönlendirici
│       ├── ocrParser.ts            # Hibrit OCR (yerel Tesseract.js + opsiyonel Gemini Vision API)
│       └── yapiKrediParser.ts      # Örnek banka özel ayrıştırıcısı (yeni bankalar için referans)
├── context/
│   └── FinanceContext.tsx          # Merkezi uygulama durumu ve depolama bağlantısı
├── data/
│   └── demoSeed.ts                 # 3 aylık örnek veri üreticisi
└── components/
    ├── layout/                     # Tek satır üst gezinme kabuğu
    ├── dashboard/                  # Genel Bakış, grafikler ve Yatırım Önerisi şeridi
    ├── expenses/                   # Harcama defteri, filtreleme ve taksitli ekleme
    ├── incomes/                    # Tek havuz Gelen Para ve tek satır akıllı giriş
    ├── subscriptions/              # Aylık/yıllık abonelik ve sabit gider yönetimi
    ├── importer/                   # Ekstre, Hibrit OCR ve Toplu Metin önizleme sihirbazı
    └── settings/                   # Para birimi, dinamik kart/kategori, API anahtarı ve JSON yedek
```

### Yeni Bir Banka Ayrıştırıcısı Nasıl Eklenir?

`src/services/importers/yapiKrediParser.ts` dosyasını referans alarak kendi bankanız (Garanti BBVA, İş Bankası, Enpara, Akbank, Ziraat, QNB vb.) için yeni bir dosya oluşturup `pdfParser.ts` ve `ocrParser.ts` içindeki yönlendiriciye eklemeniz yeterlidir. Ayrıntılar için [CONTRIBUTING.md](./CONTRIBUTING.md) dosyasına göz atın.

---

## Teknoloji Yığını

- **Frontend:** React 18, TypeScript 5, Vite 6
- **Tasarım & Stil:** Tailwind CSS v4, OKLCH tasarım token’ları (açık & koyu mod)
- **Grafikler:** Recharts
- **Yerel Depolama:** Dexie.js (`IndexedDB`)
- **Dosya & OCR Motorları:** `pdfjs-dist`, `xlsx` (SheetJS), `papaparse`, `tesseract.js`

---

## Katkıda Bulunma & Lisans

Katkılarınızı memnuniyetle bekliyoruz! Yeni banka ayrıştırıcıları, hata düzeltmeleri veya özellik önerileri için [CONTRIBUTING.md](./CONTRIBUTING.md) rehberini inceleyip Pull Request açabilirsiniz.

Bu proje [MIT Lisansı](./LICENSE) altında açık kaynak olarak sunulmaktadır.
