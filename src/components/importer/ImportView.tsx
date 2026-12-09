import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Cpu,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { INCOME_SOURCE_META } from '../../config/defaults';
import { useFinance } from '../../context/FinanceContext';
import { buildExpenseEntries } from '../../services/analytics/financeEngine';
import {
  mapTabularRowsToDrafts,
  parseCsvOrExcelFile,
  type ColumnMapping,
  type TabularParseResult,
} from '../../services/importers/csvExcelParser';
import {
  parseScreenshotsGeminiOcr,
  parseScreenshotsLocalOcr,
  type OcrProgress,
} from '../../services/importers/ocrParser';
import { extractTransactionsFromFreeText } from '../../services/importers/parsingUtils';
import {
  isYapiKrediAccountStatement,
  isYapiKrediCardStatement,
  parseYapiKrediAccountStatement,
  parseYapiKrediCardStatement,
} from '../../services/importers/yapiKrediParser';
import { parsePdfStatement } from '../../services/importers/pdfParser';
import type {
  Expense,
  ImportDraftRow,
  Income,
  IncomeSourceType,
  NavigationTab,
} from '../../types/finance';
import { buildTransactionFingerprint, createId, formatCurrency } from '../../utils/formatters';

type ImportMode = 'statement' | 'ocr' | 'paste';
type OcrEngine = 'local' | 'gemini';

interface ImportViewProps {
  onNavigate: (tab: NavigationTab) => void;
}

export const ImportView: React.FC<ImportViewProps> = ({ onNavigate }) => {
  const {
    categories,
    paymentMethods,
    expenses,
    incomes,
    settings,
    importBulkTransactions,
  } = useFinance();

  const [mode, setMode] = useState<ImportMode>('ocr');
  const [ocrEngine, setOcrEngine] = useState<OcrEngine>(
    settings.geminiApiKey ? 'gemini' : 'local'
  );
  const [targetPaymentMethodId, setTargetPaymentMethodId] = useState<string>('sup_credit_card');

  const [drafts, setDrafts] = useState<ImportDraftRow[]>([]);
  const [rawExtractedText, setRawExtractedText] = useState('');
  const [showRawText, setShowRawText] = useState(false);

  const [tabularData, setTabularData] = useState<TabularParseResult | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({ dateCol: '', descCol: '', amountCol: '' });

  const [pasteText, setPasteText] = useState('');

  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<OcrProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const switchMode = (next: ImportMode) => {
    setMode(next);
    setErrorMsg('');
    setSuccessMsg('');
    setTabularData(null);
    if (next === 'statement') {
      setTargetPaymentMethodId(
        paymentMethods.find((p) => p.id === 'bank_card')?.id ?? paymentMethods[0]?.id ?? 'bank_card'
      );
    } else {
      setTargetPaymentMethodId(
        paymentMethods.find((p) => p.id === 'sup_credit_card')?.id ??
          paymentMethods[0]?.id ??
          'sup_credit_card'
      );
    }
  };

  const handleStatementFiles = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    setProcessing(true);
    setErrorMsg('');
    setSuccessMsg('');
    setTabularData(null);

    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.pdf')) {
        const res = await parsePdfStatement(
          file,
          targetPaymentMethodId,
          categories,
          expenses,
          incomes
        );
        setDrafts(res.rows);
        setRawExtractedText(res.rawText);
        if (res.rows.length === 0) {
          setErrorMsg(
            'PDF içinden otomatik harcama satırı ayrıştırılamadı. Ham metni inceleyebilir veya bankadan Excel/CSV formatını indirip yükleyebilirsin.'
          );
        }
      } else if (lower.endsWith('.csv') || lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const tab = await parseCsvOrExcelFile(file);
        setTabularData(tab);
        setMapping(tab.suggestedMapping);
        const rows = mapTabularRowsToDrafts(
          tab.rawRows,
          tab.suggestedMapping,
          targetPaymentMethodId,
          categories,
          expenses,
          incomes
        );
        setDrafts(rows);
        setRawExtractedText('');
      } else {
        setErrorMsg('Desteklenen ekstre formatları: .pdf, .xlsx, .xls, .csv');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Dosya okunurken bir hata oluştu.');
    } finally {
      setProcessing(false);
    }
  };

  const handleRemapTabular = (nextMap: ColumnMapping) => {
    setMapping(nextMap);
    if (!tabularData) return;
    const rows = mapTabularRowsToDrafts(
      tabularData.rawRows,
      nextMap,
      targetPaymentMethodId,
      categories,
      expenses,
      incomes
    );
    setDrafts(rows);
  };

  const handleOcrFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      setErrorMsg('Lütfen PNG, JPG veya WEBP ekran görüntüsü seç.');
      return;
    }

    setProcessing(true);
    setErrorMsg('');
    setSuccessMsg('');
    setProgress({ stage: 'Başlatılıyor…', progress: 5 });

    try {
      const res =
        ocrEngine === 'gemini'
          ? await parseScreenshotsGeminiOcr(
              files,
              settings.geminiApiKey,
              targetPaymentMethodId,
              categories,
              expenses,
              incomes,
              setProgress
            )
          : await parseScreenshotsLocalOcr(
              files,
              targetPaymentMethodId,
              categories,
              expenses,
              incomes,
              setProgress
            );

      setDrafts(res.rows);
      setRawExtractedText(res.rawText);
      if (res.rows.length === 0) {
        setErrorMsg(
          'Görselden harcama satırı tespit edilemedi. Daha net bir ekran görüntüsü deneyebilir, ham OCR metnine bakabilir veya Ayarlar’dan Gemini AI OCR modunu aktifleştirebilirsin.'
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OCR sırasında bir hata oluştu.');
    } finally {
      setProcessing(false);
      setProgress(null);
    }
  };

  const handleParsePaste = () => {
    setErrorMsg('');
    setSuccessMsg('');
    let rows: ImportDraftRow[];
    if (isYapiKrediCardStatement(pasteText)) {
      rows = parseYapiKrediCardStatement(
        pasteText,
        targetPaymentMethodId,
        categories,
        expenses,
        incomes
      );
    } else if (isYapiKrediAccountStatement(pasteText)) {
      rows = parseYapiKrediAccountStatement(
        pasteText,
        targetPaymentMethodId,
        categories,
        expenses,
        incomes
      );
    } else {
      rows = extractTransactionsFromFreeText(
        pasteText,
        targetPaymentMethodId,
        categories,
        expenses,
        incomes,
        { assumeExpenseWhenUnsigned: true, allowPlainIntegerAmounts: true }
      );
    }
    setDrafts(rows);
    setRawExtractedText(pasteText);
    if (rows.length === 0) {
      setErrorMsg('Yapıştırılan metinden geçerli harcama satırı okunamadı. Örnek: 08.12 Migros 450,50');
    }
  };

  const updateDraft = (tempId: string, patch: Partial<ImportDraftRow>) => {
    setDrafts((prev) => prev.map((r) => (r.tempId === tempId ? { ...r, ...patch } : r)));
  };

  const removeDraft = (tempId: string) => {
    setDrafts((prev) => prev.filter((r) => r.tempId !== tempId));
  };

  const applyPaymentMethodToAll = (pmId: string) => {
    setTargetPaymentMethodId(pmId);
    setDrafts((prev) => prev.map((r) => ({ ...r, paymentMethodId: pmId })));
  };

  const selectedStats = useMemo(() => {
    const selected = drafts.filter((d) => d.selected && d.kind !== 'ignore');
    const expRows = selected.filter((d) => d.kind === 'expense');
    const incRows = selected.filter((d) => d.kind === 'income');
    const dupCount = drafts.filter((d) => d.isDuplicate).length;
    return {
      count: selected.length,
      expenseTotal: expRows.reduce((s, r) => s + r.amount, 0),
      incomeTotal: incRows.reduce((s, r) => s + r.amount, 0),
      dupCount,
    };
  }, [drafts]);

  const handleCommitImport = async () => {
    const selected = drafts.filter((d) => d.selected && d.kind !== 'ignore');
    if (selected.length === 0) return;

    const sourceTag: Expense['source'] =
      mode === 'ocr' ? 'ocr' : mode === 'statement' ? 'statement' : 'paste';

    const newExpenses: Expense[] = [];
    const newIncomes: Income[] = [];

    for (const row of selected) {
      if (row.kind === 'expense') {
        const entries = buildExpenseEntries({
          date: row.date,
          amount: row.amount,
          description: row.description,
          categoryId: row.categoryId,
          paymentMethodId: row.paymentMethodId,
          source: sourceTag,
          installmentTotal: row.installmentTotal,
        });
        newExpenses.push(...entries);
      } else if (row.kind === 'income') {
        newIncomes.push({
          id: createId('inc'),
          title: row.description,
          amount: row.amount,
          sourceType: row.incomeSourceType,
          isRecurring: false,
          date: row.date,
          active: true,
          fingerprint: buildTransactionFingerprint(row.date, row.amount, row.description),
        });
      }
    }

    await importBulkTransactions(newExpenses, newIncomes);
    setSuccessMsg(
      `${newExpenses.length} harcama ve ${newIncomes.length} gelir kaydı başarıyla içeri aktarıldı.`
    );
    setDrafts([]);
    setTabularData(null);
    setPasteText('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-semibold text-ink">Ekstre ve hibrit OCR</h1>
          <p className="text-xs text-muted mt-1">
            Banka ekstreni (PDF, Excel, CSV) yükle veya kart hareketlerinin ekran görüntüsünü hibrit OCR ile okut. Mükerrer kayıtlar ve transferler otomatik yakalanır.
          </p>
        </div>

        {/* Clean Segmented Mode Tabs */}
        <div className="segmented" role="tablist" aria-label="İçe aktarma yöntemi">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'ocr'}
            data-active={mode === 'ocr'}
            onClick={() => switchMode('ocr')}
            className="segmented__btn inline-flex items-center gap-1.5"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Ekran görüntüsü OCR</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'statement'}
            data-active={mode === 'statement'}
            onClick={() => switchMode('statement')}
            className="segmented__btn inline-flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Banka ekstresi</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'paste'}
            data-active={mode === 'paste'}
            onClick={() => switchMode('paste')}
            className="segmented__btn inline-flex items-center gap-1.5"
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Toplu metin</span>
          </button>
        </div>
      </div>

      {/* Controls & Input Panel */}
      <div className="sheet-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            <label htmlFor="target-pm" className="text-xs font-medium text-muted">
              Varsayılan kart:
            </label>
            <select
              id="target-pm"
              value={targetPaymentMethodId}
              onChange={(e) => applyPaymentMethodToAll(e.target.value)}
              className="field-input"
            >
              {paymentMethods.map((pm) => (
                <option key={pm.id} value={pm.id}>
                  {pm.name} {!pm.deductsFromPersonalBudget ? '(Bütçe dışı)' : '(Kendi bütçem)'}
                </option>
              ))}
            </select>
          </div>

          {mode === 'ocr' && (
            <div className="flex items-center gap-3 flex-wrap">
              <div className="segmented" role="group" aria-label="OCR motoru">
                <button
                  type="button"
                  data-active={ocrEngine === 'local'}
                  onClick={() => setOcrEngine('local')}
                  className="segmented__btn inline-flex items-center gap-1.5"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span>Yerel OCR (ücretsiz)</span>
                </button>
                <button
                  type="button"
                  data-active={ocrEngine === 'gemini'}
                  onClick={() => setOcrEngine('gemini')}
                  className="segmented__btn inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Gemini AI OCR</span>
                </button>
              </div>
              {ocrEngine === 'gemini' && !settings.geminiApiKey && (
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="text-xs font-medium text-ink underline underline-offset-4 bg-transparent border-0 p-0 cursor-pointer whitespace-nowrap"
                >
                  API anahtarı gir
                </button>
              )}
            </div>
          )}
        </div>

        {/* Upload Dropzone or Paste Box */}
        {mode === 'ocr' && (
          <label className="flex flex-col items-center justify-center p-8 rounded-[var(--radius-card)] border border-dashed border-muted bg-paper cursor-pointer hover:bg-paper-3 transition-colors">
            <UploadCloud className="w-8 h-8 text-ink mb-2" />
            <span className="text-sm font-medium text-ink text-center">
              Kart hareketlerinin ekran görüntülerini seç veya bırak (çoklu seçim destekli)
            </span>
            <span className="text-xs text-muted mt-1 text-center">
              PNG, JPG, WEBP. Koyu temalı banka ekranları otomatik kontrastla iyileştirilir.
            </span>
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={processing}
              onChange={(e) => handleOcrFiles(e.target.files)}
              className="hidden"
            />
          </label>
        )}

        {mode === 'statement' && (
          <label className="flex flex-col items-center justify-center p-8 rounded-[var(--radius-card)] border border-dashed border-muted bg-paper cursor-pointer hover:bg-paper-3 transition-colors">
            <FileText className="w-8 h-8 text-ink mb-2" />
            <span className="text-sm font-medium text-ink text-center">
              Banka ekstreni seç (.pdf, .xlsx, .xls, .csv)
            </span>
            <span className="text-xs text-muted mt-1 text-center">
              Tüm dosyalar yerel tarayıcında okunur, hiçbir sunucuya gönderilmez.
            </span>
            <input
              type="file"
              accept=".pdf,.xlsx,.xls,.csv,.txt"
              disabled={processing}
              onChange={(e) => handleStatementFiles(e.target.files)}
              className="hidden"
            />
          </label>
        )}

        {mode === 'paste' && (
          <div className="space-y-3">
            <textarea
              rows={6}
              name="bulk_paste_text"
              aria-label="Toplu harcama metni"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={`Her satıra bir harcama yaz veya yapıştır:\n08.12 Migros 425,50\n09.12 Kahve Dünyası 165\n09.12 Nike Ayakkabı 3600 3 taksit`}
              className="field-input field-input--mono w-full min-h-[140px]"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleParsePaste}
                disabled={!pasteText.trim()}
                className="btn btn--primary"
              >
                Metni ayrıştır ve önizle
              </button>
            </div>
          </div>
        )}

        {/* Progress Bar */}
        {processing && progress && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-ink">{progress.stage}</span>
              <span className="mono-fig text-muted">%{progress.progress}</span>
            </div>
            <div className="h-2 rounded-xs bg-paper-3 overflow-hidden">
              <div
                className="h-full bg-accent"
                style={{ width: `${progress.progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Column Mapping for CSV/Excel */}
        {tabularData && tabularData.headers.length > 0 && (
          <div className="well-panel p-4 space-y-2.5">
            <div className="text-xs font-medium text-ink">
              Sütun eşleştirme (<span className="mono-fig">{tabularData.rawRows.length}</span> ham satır)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="map-date" className="block text-xs text-muted mb-1">
                  Tarih sütunu
                </label>
                <select
                  id="map-date"
                  value={mapping.dateCol}
                  onChange={(e) => handleRemapTabular({ ...mapping, dateCol: e.target.value })}
                  className="field-input text-xs w-full"
                >
                  {tabularData.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="map-desc" className="block text-xs text-muted mb-1">
                  Açıklama sütunu
                </label>
                <select
                  id="map-desc"
                  value={mapping.descCol}
                  onChange={(e) => handleRemapTabular({ ...mapping, descCol: e.target.value })}
                  className="field-input text-xs w-full"
                >
                  {tabularData.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="map-amt" className="block text-xs text-muted mb-1">
                  Tutar sütunu
                </label>
                <select
                  id="map-amt"
                  value={mapping.amountCol}
                  onChange={(e) => handleRemapTabular({ ...mapping, amountCol: e.target.value })}
                  className="field-input text-xs w-full"
                >
                  {tabularData.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Messages */}
        {errorMsg && (
          <div className="p-3.5 rounded-[var(--radius-pill)] bg-error-soft text-error text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="p-3.5 rounded-[var(--radius-pill)] bg-green-soft text-green text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="font-medium">{successMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="underline underline-offset-4 font-medium bg-transparent border-0 p-0 cursor-pointer text-ink"
            >
              Genel bakışa dön
            </button>
          </div>
        )}

        {rawExtractedText && (
          <div>
            <button
              type="button"
              onClick={() => setShowRawText((v) => !v)}
              className="text-xs text-ink underline underline-offset-4 bg-transparent border-0 p-0 cursor-pointer"
            >
              {showRawText ? 'Ham okunan metni gizle' : 'Ham okunan metni incele'}
            </button>
            {showRawText && (
              <pre className="mt-2 p-3 rounded-[var(--radius-pill)] bg-paper-3 text-ink-2 text-xs mono-fig max-h-48 overflow-auto whitespace-pre-wrap">
                {rawExtractedText}
              </pre>
            )}
          </div>
        )}
      </div>

      {/* Unified Preview & Confirm Table */}
      {drafts.length > 0 && (
        <section className="sheet-panel overflow-hidden">
          <div className="p-4 border-b border-rule flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-display font-semibold text-ink">
                Önizleme ve onay ({drafts.length} satır)
              </h2>
              <p className="text-xs text-muted mt-0.5 mono-fig">
                Seçili: <strong className="text-ink">{selectedStats.count}</strong> işlem, harcama{' '}
                <strong className="text-ink">
                  {formatCurrency(selectedStats.expenseTotal, settings.currency)}
                </strong>
                {selectedStats.incomeTotal > 0 && (
                  <>
                    , gelir{' '}
                    <strong className="text-green">
                      {formatCurrency(selectedStats.incomeTotal, settings.currency)}
                    </strong>
                  </>
                )}
                {selectedStats.dupCount > 0 && (
                  <span className="ml-2 text-warn">
                    ({selectedStats.dupCount} mükerrer devre dışı)
                  </span>
                )}
              </p>
            </div>

            <button
              type="button"
              onClick={handleCommitImport}
              disabled={selectedStats.count === 0}
              className="btn btn--primary"
            >
              Seçili {selectedStats.count} işlemi aktar
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="ledger-table text-xs">
              <thead>
                <tr>
                  <th>Seç</th>
                  <th>Tarih</th>
                  <th>Açıklama</th>
                  <th>Tür</th>
                  <th>Kategori / kaynak</th>
                  <th>Taksit</th>
                  <th className="text-right">Tutar (₺)</th>
                  <th className="text-right">Sil</th>
                </tr>
              </thead>
              <tbody>
                {drafts.map((row) => (
                  <tr key={row.tempId} className={!row.selected || row.kind === 'ignore' ? 'opacity-50' : ''}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`${row.description} seç`}
                        checked={row.selected}
                        onChange={(e) => updateDraft(row.tempId, { selected: e.target.checked })}
                        className="cursor-pointer"
                      />
                    </td>
                    <td>
                      <input
                        type="date"
                        aria-label="İşlem tarihi"
                        value={row.date}
                        onChange={(e) => updateDraft(row.tempId, { date: e.target.value })}
                        className="field-input field-input--mono min-h-[32px] py-1 text-xs"
                      />
                    </td>
                    <td className="min-w-[200px]">
                      <input
                        type="text"
                        aria-label="İşlem açıklaması"
                        value={row.description}
                        onChange={(e) => updateDraft(row.tempId, { description: e.target.value })}
                        className="field-input min-h-[32px] py-1 text-xs w-full"
                      />
                      {row.isDuplicate && (
                        <div className="inline-flex items-center gap-1 text-warn mt-1">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>{row.duplicateReason ?? 'Mükerrer kayıt tespit edildi'}</span>
                        </div>
                      )}
                    </td>
                    <td>
                      <select
                        aria-label="İşlem türü"
                        value={row.kind}
                        onChange={(e) =>
                          updateDraft(row.tempId, {
                            kind: e.target.value as ImportDraftRow['kind'],
                            selected: e.target.value !== 'ignore',
                          })
                        }
                        className="field-input min-h-[32px] py-1 text-xs"
                      >
                        <option value="expense">Harcama</option>
                        <option value="income">Gelir / iade</option>
                        <option value="ignore">Yoksay (transfer)</option>
                      </select>
                    </td>
                    <td>
                      {row.kind === 'income' ? (
                        <select
                          aria-label="Gelir kaynağı"
                          value={row.incomeSourceType}
                          onChange={(e) =>
                            updateDraft(row.tempId, {
                              incomeSourceType: e.target.value as IncomeSourceType,
                            })
                          }
                          className="field-input min-h-[32px] py-1 text-xs"
                        >
                          {(Object.keys(INCOME_SOURCE_META) as IncomeSourceType[]).map((k) => (
                            <option key={k} value={k}>
                              {INCOME_SOURCE_META[k].label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <select
                          aria-label="Kategori"
                          value={row.categoryId}
                          onChange={(e) => updateDraft(row.tempId, { categoryId: e.target.value })}
                          className="field-input min-h-[32px] py-1 text-xs"
                        >
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td>
                      {row.kind === 'expense' ? (
                        <select
                          aria-label="Taksit"
                          value={row.installmentTotal}
                          onChange={(e) =>
                            updateDraft(row.tempId, { installmentTotal: Number(e.target.value) })
                          }
                          className="field-input min-h-[32px] py-1 text-xs"
                        >
                          {[1, 2, 3, 4, 6, 9, 12].map((n) => (
                            <option key={n} value={n}>
                              {n === 1 ? 'Peşin' : `${n} tak.`}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-muted">Yok</span>
                      )}
                    </td>
                    <td className="text-right">
                      <input
                        type="number"
                        aria-label="Tutar"
                        step="0.01"
                        value={row.amount}
                        onChange={(e) =>
                          updateDraft(row.tempId, { amount: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="field-input field-input--mono min-h-[32px] py-1 text-xs w-24 text-right font-medium"
                      />
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => removeDraft(row.tempId)}
                        className="btn btn--sm btn--ghost btn--icon text-muted hover:text-error"
                        aria-label="Satırı kaldır"
                        title="Satırı kaldır"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
