import React, { useRef, useState } from 'react';
import { Check, Download, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
import { FALLBACK_CATEGORY_ID, SUPPORTED_CURRENCIES } from '../../config/defaults';
import { useFinance } from '../../context/FinanceContext';
import type { PaymentMethodType } from '../../types/finance';
import { createId } from '../../utils/formatters';

export const SettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    paymentMethods,
    savePaymentMethod,
    deletePaymentMethod,
    categories,
    saveCategory,
    deleteCategory,
    exportBackupJson,
    importBackupJson,
    loadDemoData,
    clearAllTransactions,
  } = useFinance();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [apiKeyDraft, setApiKeyDraft] = useState(settings.geminiApiKey);
  const [budgetDraft, setBudgetDraft] = useState(String(settings.monthlyBudgetTarget));
  const [currencyDraft, setCurrencyDraft] = useState(settings.currency);
  const [savedNotice, setSavedNotice] = useState('');

  const [pmName, setPmName] = useState('');
  const [pmType, setPmType] = useState<PaymentMethodType>('debit');
  const [pmColor, setPmColor] = useState('#3b82f6');
  const [pmPersonal, setPmPersonal] = useState(true);

  const [catName, setCatName] = useState('');
  const [catColor, setCatColor] = useState('#22c55e');

  const notify = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(''), 2500);
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      geminiApiKey: apiKeyDraft.trim(),
      monthlyBudgetTarget: Math.max(0, Number(budgetDraft) || 0),
      currency: currencyDraft,
    });
    notify('Ayarlar kaydedildi.');
  };

  const handleAddPm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pmName.trim()) return;
    await savePaymentMethod({
      id: createId('pm'),
      name: pmName.trim(),
      type: pmType,
      color: pmColor,
      deductsFromPersonalBudget: pmPersonal,
    });
    setPmName('');
    notify('Yeni ödeme yöntemi eklendi.');
  };

  const handleAddCat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    await saveCategory({
      id: createId('cat'),
      name: catName.trim(),
      color: catColor,
      icon: 'Tag',
      keywords: [catName.trim().toLocaleLowerCase('tr-TR')],
    });
    setCatName('');
    notify('Yeni kategori eklendi.');
  };

  const handleExport = async () => {
    const json = await exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `harcama-takip-yedek-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Yedek dosyası indirildi.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importBackupJson(text);
      notify('Yedek başarıyla geri yüklendi.');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Yedek dosyası okunamadı.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-semibold text-ink">Ayarlar, kartlar ve yedek</h1>
          <p className="text-xs text-muted mt-1">
            Kartlarını, kategorilerini, hibrit OCR anahtarını ve JSON yedeklerini buradan yönet.
          </p>
        </div>
        {savedNotice && (
          <span role="status" className="chip chip--green">
            <Check className="w-3.5 h-3.5" />
            <span>{savedNotice}</span>
          </span>
        )}
      </div>

      {/* General + Hybrid OCR Key */}
      <form onSubmit={handleSaveGeneral} className="sheet-panel p-5 space-y-4">
        <h2 className="text-lg font-display font-semibold text-ink">
          Bütçe hedefi ve hibrit OCR
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="currency-select" className="block text-xs font-medium text-muted mb-1">
              Para birimi
            </label>
            <select
              id="currency-select"
              value={currencyDraft}
              onChange={(e) => setCurrencyDraft(e.target.value)}
              className="field-input w-full"
            >
              {SUPPORTED_CURRENCIES.map((cur) => (
                <option key={cur.code} value={cur.code}>
                  {cur.label}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted mt-1">
              Tüm grafikler ve tablolar seçili para biriminde gösterilir.
            </p>
          </div>

          <div>
            <label htmlFor="budget-target" className="block text-xs font-medium text-muted mb-1">
              Aylık bütçe hedefi
            </label>
            <input
              id="budget-target"
              type="number"
              min="0"
              value={budgetDraft}
              onChange={(e) => setBudgetDraft(e.target.value)}
              className="field-input field-input--mono w-full"
            />
            <p className="text-xs text-muted mt-1">
              0 bırakırsan o ayki toplam gelen paran hedef kabul edilir.
            </p>
          </div>

          <div>
            <label htmlFor="gemini-key" className="block text-xs font-medium text-muted mb-1">
              Gemini API anahtarı (opsiyonel, AI OCR)
            </label>
            <input
              id="gemini-key"
              type="password"
              value={apiKeyDraft}
              onChange={(e) => setApiKeyDraft(e.target.value)}
              placeholder="AIza… (boşsa ücretsiz yerel OCR çalışır)"
              className="field-input field-input--mono w-full"
            />
            <p className="text-xs text-muted mt-1">
              Sadece tarayıcında saklanır. Anahtar girersen Gemini AI OCR modu da açılır.
            </p>
          </div>
        </div>

        <div className="flex justify-end">
          <button type="submit" className="btn btn--primary">
            Ayarları kaydet
          </button>
        </div>
      </form>

      {/* Dynamic Payment Methods */}
      <section className="sheet-panel p-5 space-y-4">
        <h2 className="text-lg font-display font-semibold text-ink">
          Ödeme yöntemleri ve kartlar
        </h2>

        <div className="ruled-list">
          {paymentMethods.map((pm) => (
            <div
              key={pm.id}
              className="py-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <div className="text-sm font-medium text-ink">{pm.name}</div>
                {pm.description && <div className="text-xs text-muted">{pm.description}</div>}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    savePaymentMethod({
                      ...pm,
                      deductsFromPersonalBudget: !pm.deductsFromPersonalBudget,
                    })
                  }
                  className="btn btn--sm"
                  title="Tıklayarak kendi bütçenden düşüp düşmeyeceğini değiştir"
                >
                  {pm.deductsFromPersonalBudget ? 'Kendi bütçemden düşer' : 'Bütçe dışı (ek / ortak kart)'}
                </button>
                {!pm.isSystem && (
                  <button
                    type="button"
                    onClick={() => deletePaymentMethod(pm.id)}
                    className="btn btn--sm btn--ghost btn--icon text-muted hover:text-error"
                    aria-label={`${pm.name} yöntemini sil`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddPm} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 items-center">
          <input
            type="text"
            aria-label="Yeni kart veya hesap adı"
            value={pmName}
            onChange={(e) => setPmName(e.target.value)}
            placeholder="Yeni kart veya hesap (Papara, Enpara…)"
            className="sm:col-span-5 field-input w-full"
            required
          />
          <select
            aria-label="Kart türü"
            value={pmType}
            onChange={(e) => setPmType(e.target.value as PaymentMethodType)}
            className="sm:col-span-3 field-input text-xs w-full"
          >
            <option value="debit">Banka / ön ödemeli</option>
            <option value="credit_sup">Ek kredi kartı</option>
            <option value="credit_own">Kendi kredi kartım</option>
            <option value="cash">Nakit</option>
            <option value="family_direct">Aile doğrudan</option>
          </select>
          <label className="sm:col-span-2 flex items-center gap-2 text-xs text-ink-2 px-1 cursor-pointer">
            <input
              type="checkbox"
              checked={pmPersonal}
              onChange={(e) => setPmPersonal(e.target.checked)}
            />
            <span>Kendi bütçem</span>
          </label>
          <div className="sm:col-span-2 flex gap-2 items-center">
            <input
              type="color"
              aria-label="Kart rengi"
              value={pmColor}
              onChange={(e) => setPmColor(e.target.value)}
              className="w-9 h-9 rounded-[var(--radius-pill)] cursor-pointer border border-rule bg-paper-2 p-0.5"
            />
            <button type="submit" className="btn flex-1">
              <Plus className="w-3.5 h-3.5" />
              <span>Ekle</span>
            </button>
          </div>
        </form>
      </section>

      {/* Dynamic Categories */}
      <section className="sheet-panel p-5 space-y-4">
        <div>
          <h2 className="text-lg font-display font-semibold text-ink">Kategoriler</h2>
          <p className="text-xs text-muted mt-0.5">
            Sistemin tanıyamadığı harcamalar otomatik olarak <strong>Diğer</strong> kategorisine düşer.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <span key={cat.id} className="chip chip--neutral">
              <span>{cat.name}</span>
              {!cat.isSystem && cat.id !== FALLBACK_CATEGORY_ID && (
                <button
                  type="button"
                  onClick={() => deleteCategory(cat.id)}
                  className="ml-1 bg-transparent border-0 p-0 text-muted hover:text-error cursor-pointer"
                  aria-label={`${cat.name} kategorisini sil`}
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>

        <form onSubmit={handleAddCat} className="flex flex-wrap gap-2.5 pt-1 items-center">
          <input
            type="text"
            aria-label="Yeni kategori adı"
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="Yeni kategori adı (Spor, hobi…)"
            className="field-input flex-1 min-w-[200px]"
            required
          />
          <input
            type="color"
            aria-label="Kategori rengi"
            value={catColor}
            onChange={(e) => setCatColor(e.target.value)}
            className="w-9 h-9 rounded-[var(--radius-pill)] cursor-pointer border border-rule bg-paper-2 p-0.5"
          />
          <button type="submit" className="btn">
            <Plus className="w-3.5 h-3.5" />
            <span>Kategori ekle</span>
          </button>
        </form>
      </section>

      {/* Backup & Demo Controls */}
      <section className="sheet-panel p-5 space-y-4">
        <h2 className="text-lg font-display font-semibold text-ink">Veri yedekleme ve örnek veri</h2>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" onClick={handleExport} className="btn">
            <Download className="w-4 h-4" />
            <span>JSON yedeği indir</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn"
          >
            <Upload className="w-4 h-4" />
            <span>Yedekten geri yükle</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleImportFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={async () => {
              if (confirm('Mevcut işlemlerin yerine 3 aylık örnek veri yüklensin mi?')) {
                await loadDemoData();
                notify('Örnek veri yüklendi.');
              }
            }}
            className="btn whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            <span>Örnek veri yükle</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              if (confirm('Tüm harcama, abonelik ve gelir kayıtların silinecek. Emin misin?')) {
                await clearAllTransactions();
                notify('Tüm işlemler temizlendi.');
              }
            }}
            className="btn btn--danger"
          >
            <Trash2 className="w-4 h-4" />
            <span>Tüm işlemleri sıfırla</span>
          </button>
        </div>
      </section>
    </div>
  );
};
