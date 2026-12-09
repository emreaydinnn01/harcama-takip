import type { Category, Expense, ImportDraftRow, Income } from '../../types/finance';
import { getTodayISO } from '../../utils/formatters';
import { buildDraftRow, extractTransactionsFromFreeText, parseTurkishDate } from './parsingUtils';
import {
  isYapiKrediAccountStatement,
  isYapiKrediCardStatement,
  parseYapiKrediAccountStatement,
  parseYapiKrediCardStatement,
} from './yapiKrediParser';

export interface OcrProgress {
  stage: string;
  progress: number; // 0..100
}

/**
 * Pre-processes a mobile banking screenshot on an offscreen canvas:
 * - Upscales small screenshots for sharper character edges
 * - Detects dark-mode screenshots and inverts to black-on-white
 * - Applies grayscale + contrast boost for higher Tesseract accuracy
 */
async function preprocessImageForOcr(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  // Upscale table screenshots so commas (,) and small Turkish letters stay crisp for Tesseract
  const targetMinWidth = 2200;
  const scale = bitmap.width < targetMinWidth ? Math.min(2.5, targetMinWidth / bitmap.width) : 1.25;
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas bağlamı oluşturulamadı.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  // Measure average brightness to detect dark mode screenshots
  let lumSum = 0;
  const sampleStep = 16;
  let sampleCount = 0;
  for (let i = 0; i < data.length; i += 4 * sampleStep) {
    lumSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    sampleCount++;
  }
  const avgLum = sampleCount > 0 ? lumSum / sampleCount : 200;
  const isDarkTheme = avgLum < 120;

  // Grayscale + optional invert + balanced contrast enhancement
  const contrast = isDarkTheme ? 1.45 : 1.28;
  for (let i = 0; i < data.length; i += 4) {
    let gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (isDarkTheme) {
      gray = 255 - gray;
    }
    gray = Math.max(0, Math.min(255, (gray - 128) * contrast + 128));
    data[i] = gray;
    data[i + 1] = gray;
    data[i + 2] = gray;
  }

  ctx.putImageData(imageData, 0, 0);
  bitmap.close();
  return canvas;
}

/**
 * Mode 1: 100% Local browser OCR via Tesseract.js (free, private, no API key needed).
 */
export async function parseScreenshotsLocalOcr(
  files: File[],
  defaultPaymentMethodId: string,
  categories: Category[],
  existingExpenses: Expense[],
  existingIncomes: Income[],
  onProgress?: (p: OcrProgress) => void
): Promise<{ rows: ImportDraftRow[]; rawText: string }> {
  onProgress?.({ stage: 'Türkçe OCR motoru hazırlanıyor...', progress: 5 });

  const tesseractModule = await import('tesseract.js');
  const createWorkerFn =
    tesseractModule.createWorker ??
    (tesseractModule as unknown as { default?: { createWorker?: typeof tesseractModule.createWorker } })
      .default?.createWorker;

  if (!createWorkerFn) {
    throw new Error('Yerel OCR motoru yüklenemedi.');
  }

  const worker = await createWorkerFn('tur+eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.({
          stage: 'Ekran görüntüsü okunuyor (Yerel OCR)…',
          progress: Math.round(15 + m.progress * 80),
        });
      }
    },
  });

  await worker.setParameters({
    preserve_interword_spaces: '1',
  });

  const texts: string[] = [];
  try {
    for (let i = 0; i < files.length; i++) {
      onProgress?.({
        stage: `Görsel ${i + 1}/${files.length} iyileştiriliyor ve taranıyor...`,
        progress: Math.round((i / files.length) * 90) + 5,
      });
      const processedCanvas = await preprocessImageForOcr(files[i]);
      const result = await worker.recognize(processedCanvas);
      texts.push(result.data.text);
    }
  } finally {
    await worker.terminate();
  }

  onProgress?.({ stage: 'Harcama satırları ayrıştırılıyor…', progress: 98 });
  const rawText = texts.join('\n\n---\n\n');

  let rows: ImportDraftRow[];
  if (isYapiKrediCardStatement(rawText)) {
    rows = parseYapiKrediCardStatement(
      rawText,
      defaultPaymentMethodId,
      categories,
      existingExpenses,
      existingIncomes
    );
  } else if (isYapiKrediAccountStatement(rawText)) {
    rows = parseYapiKrediAccountStatement(
      rawText,
      defaultPaymentMethodId,
      categories,
      existingExpenses,
      existingIncomes
    );
  } else {
    rows = extractTransactionsFromFreeText(
      rawText,
      defaultPaymentMethodId,
      categories,
      existingExpenses,
      existingIncomes,
      { assumeExpenseWhenUnsigned: true, allowPlainIntegerAmounts: false }
    );
  }

  onProgress?.({ stage: 'Tamamlandı', progress: 100 });
  return { rows, rawText };
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Görsel okunamadı.'));
    reader.readAsDataURL(file);
  });
}

interface GeminiExtractedTx {
  date?: string;
  description?: string;
  amount?: number;
  kind?: 'expense' | 'income';
  installmentTotal?: number;
}

/**
 * Mode 2: Optional high-accuracy AI Vision OCR using the user's own Gemini API key.
 */
export async function parseScreenshotsGeminiOcr(
  files: File[],
  apiKey: string,
  defaultPaymentMethodId: string,
  categories: Category[],
  existingExpenses: Expense[],
  existingIncomes: Income[],
  onProgress?: (p: OcrProgress) => void
): Promise<{ rows: ImportDraftRow[]; rawText: string }> {
  if (!apiKey.trim()) {
    throw new Error('Gemini API anahtarı tanımlı değil. Ayarlar sekmesinden ekleyebilirsin.');
  }

  const allExtracted: GeminiExtractedTx[] = [];
  const rawParts: string[] = [];
  const currentYear = new Date().getFullYear();

  for (let i = 0; i < files.length; i++) {
    onProgress?.({
      stage: `Görsel ${i + 1}/${files.length} Gemini AI ile analiz ediliyor...`,
      progress: Math.round(((i + 0.3) / files.length) * 90),
    });

    const base64 = await fileToBase64(files[i]);
    const mimeType = files[i].type || 'image/png';

    const prompt = `Bu bir Türk mobil bankacılık / kredi kartı harcama ekran görüntüsüdür.
Görüntüdeki TÜM harcama ve gelir işlemlerini çıkar.
Sadece geçerli bir JSON dizisi döndür (markdown veya açıklama ekleme).
Her nesne şu alanları içermeli:
- "date": "YYYY-MM-DD" formatında tarih (yıl yazmıyorsa ${currentYear} kullan, tarih yoksa "${getTodayISO()}")
- "description": Mağaza veya işlem açıklaması (kısa ve temiz)
- "amount": Pozitif sayı olarak tutar (örnek: 450.50)
- "kind": Harcama ise "expense", iade/gelen para ise "income"
- "installmentTotal": Taksit bilgisi varsa tam sayı (örn 3), yoksa 1
Toplam borç, kullanılabilir limit, bakiye başlıklarını dahil etme.`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey.trim())}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: mimeType, data: base64 } },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      let errDetail = errText.slice(0, 240);
      try {
        const errJson = JSON.parse(errText) as { error?: { message?: string } };
        if (errJson?.error?.message) {
          errDetail = errJson.error.message;
        }
      } catch {
        // Raw error text fallback
      }
      throw new Error(`Gemini API hatası (${response.status}): ${errDetail}`);
    }

    const json = await response.json();
    const parts: Array<{ text?: string; thought?: boolean }> =
      json?.candidates?.[0]?.content?.parts ?? [];
    const textOut: string =
      parts.find((p) => !p.thought && typeof p.text === 'string')?.text ??
      parts.find((p) => typeof p.text === 'string')?.text ??
      '[]';
    rawParts.push(textOut);

    const cleanedJson = textOut
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();

    const parsed = JSON.parse(cleanedJson) as GeminiExtractedTx[];
    if (Array.isArray(parsed)) {
      allExtracted.push(...parsed);
    }
  }

  const seenFingerprints = new Set<string>();
  const rows: ImportDraftRow[] = [];

  for (const item of allExtracted) {
    const amt = Number(item.amount);
    if (!Number.isFinite(amt) || amt <= 0) continue;

    const date = parseTurkishDate(item.date ?? '', currentYear) ?? getTodayISO();
    const desc = String(item.description ?? '').trim();
    if (!desc) continue;

    rows.push(
      buildDraftRow({
        date,
        description: desc,
        amount: amt,
        kindHint: item.kind === 'income' ? 'income' : 'expense',
        defaultPaymentMethodId,
        categories,
        existingExpenses,
        existingIncomes,
        seenFingerprints,
        installmentTotal: Number(item.installmentTotal) || 1,
        confidence: 98,
      })
    );
  }

  onProgress?.({ stage: 'Tamamlandı', progress: 100 });
  return { rows, rawText: rawParts.join('\n\n') };
}
