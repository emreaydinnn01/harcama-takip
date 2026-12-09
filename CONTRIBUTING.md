# Katkıda Bulunma Rehberi (Contributing)

**Harcama Takip** projesine katkıda bulunmak istediğiniz için teşekkürler!

## Geliştirme Ortamı

```bash
git clone https://github.com/emreaydinnn01/harcama-takip.git
cd harcama-takip
npm install
npm run dev
```

Pull Request açmadan önce tip kontrolü ve build adımlarının hatasız geçtiğinden emin olun:

```bash
npm run typecheck
npm run build
```

## Yeni Banka Ekstresi / OCR Ayrıştırıcısı Ekleme

Türkiye’deki ve dünyadaki bankaların PDF/ekran görüntüsü düzenleri farklılık gösterebilir. Yeni bir banka desteği eklemek oldukça kolaydır:

1. `src/services/importers/` altında `<bankaAdi>Parser.ts` dosyasını oluşturun (`yapiKrediParser.ts` dosyasını şablon olarak kullanabilirsiniz).
2. İki fonksiyon dışa aktarın:
   - `is<Banka>Statement(rawText: string): boolean` — bankanın formatını benzersiz şekilde tanır.
   - `parse<Banka>Statement(...): ImportDraftRow[]` — satırları standart `ImportDraftRow` dizisine çevirir (`buildDraftRow` yardımcı fonksiyonunu kullanarak otomatik kategorileme ve mükerrer tespitini ücretsiz kazanırsınız).
3. Ayrıştırıcınızı `pdfParser.ts`, `ocrParser.ts` ve `ImportView.tsx` içindeki tespit zincirine ekleyin.
4. **Gizlilik Kuralı:** PR veya issue içinde asla gerçek kişisel banka ekstresi, IBAN, T.C. kimlik numarası veya gerçek kart numarası paylaşmayın; test verilerini mutlaka anonimleştirin.

## Kod Standartları

- **Token tabanlı stil:** Renkler ve yüzeyler `src/tokens.css` içindeki OKLCH değişkenlerinden gelir; bileşenlere sabit hex renk yazmayın.
- **Katman ayrımı:** Hesaplama mantığını `src/services/analytics/` altında saf TypeScript fonksiyonları olarak tutun; doğrudan depolama çağrısı yerine `FinanceStorageAdapter` arayüzünü kullanın.
- **Tip güvenliği:** `any` kullanımından kaçının, tüm yeni alanları `src/types/finance.ts` içinde tanımlayın.
