import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSearch,
  FileSpreadsheet,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import { formatIntTR } from '../utils/calculations';
import { parseInvoiceMonth } from '../utils/invoiceHistory';
import { extractTextFromFile, parseInvoiceText } from '../utils/invoiceFileParser';
import { invoiceMonthGaps, invoicePeriodKey } from '../utils/operations';
import { SAMPLE_INVALID_CSV } from '../utils/sampleData';
import {
  downloadInvoiceCsv,
  downloadSampleCsv,
  ParsedCsvRow,
  parseInvoiceCsv,
  toInvoiceInput,
} from '../utils/csvImport';

type ModalMode = 'single' | 'csv' | 'scan';

export function AddInvoiceModal() {
  const {
    isAddModalOpen,
    closeAddModal,
    addOrUpdateInvoice,
    addOrUpdateInvoices,
    invoices,
    settings,
    isSampleFacility,
  } = useVoltShield();

  const [mode, setMode] = useState<ModalMode>('single');

  // Single entry state
  const [period, setPeriod] = useState('Aralık 2026');
  const [readingDays, setReadingDays] = useState('30');
  const [totalKwh, setTotalKwh] = useState('3800');
  const [totalAmount, setTotalAmount] = useState('16500');
  const [reactiveFee, setReactiveFee] = useState('0');
  const [error, setError] = useState<string | null>(null);

  // CSV import state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [csvRows, setCsvRows] = useState<ParsedCsvRow[]>([]);
  const [csvFatalError, setCsvFatalError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // PDF / Fotoğraf okuma state
  const [scanText, setScanText] = useState('');
  const [scanStatus, setScanStatus] = useState('');
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string | null>(null);
  const [scanIsImage, setScanIsImage] = useState(false);
  const scanInputRef = useRef<HTMLInputElement | null>(null);

  const existingPeriodSet = useMemo(
    () => new Set(invoices.filter(inv => !inv.isSample).map(inv => invoicePeriodKey(inv.period))),
    [invoices]
  );

  useEffect(() => {
    if (!isAddModalOpen) return;
    setError(null);
    setCsvFatalError(null);
    setIsDragging(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAddModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAddModalOpen, closeAddModal]);

  const reviewedCsvRows = useMemo(() => {
    const seen = new Set<number | string>();
    return csvRows.map(row => {
      if (!row.isValid) return row;
      const key = invoicePeriodKey(row.period);
      if (seen.has(key)) return { ...row, isValid: false, error: 'Dosyada yinelenen ay.' };
      seen.add(key);
      return row;
    });
  }, [csvRows]);
  const validCsvRows = reviewedCsvRows.filter(row => row.isValid);
  const gaps = validCsvRows.length ? invoiceMonthGaps([...invoices, ...validCsvRows].map(row => row.period)) : null;
  const invalidCsvCount = csvRows.length - validCsvRows.length;

  if (!isAddModalOpen) return null;

  const resetCsvState = () => {
    setFileName(null);
    setCsvRows([]);
    setCsvFatalError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const applyParsedText = (raw: string, sourceLabel?: string) => {
    const parsed = parseInvoiceText(raw);
    if (parsed.period) setPeriod(parsed.period);
    if (parsed.readingDays !== undefined) setReadingDays(String(parsed.readingDays));
    if (parsed.totalKwh !== undefined) setTotalKwh(String(parsed.totalKwh));
    if (parsed.totalAmount !== undefined) setTotalAmount(String(parsed.totalAmount));
    if (parsed.reactiveFee !== undefined) setReactiveFee(String(parsed.reactiveFee));
    if (parsed.detectedCount > 0) {
      setScanStatus(`${sourceLabel ? sourceLabel + ': ' : ''}${parsed.detectedCount}/5 alan otomatik okundu. Tekli kayıt sekmesinden kontrol edip kaydedebilirsiniz.`);
      setMode('single');
    } else {
      setScanStatus('Dosyadan metin veya sayısal fatura alanı okunamadı. Fatura metnini aşağıya yapıştırıp tekrar deneyin veya Tekli kayıt sekmesinden elle girin.');
    }
  };

  const handleScanFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (scanPreviewUrl) URL.revokeObjectURL(scanPreviewUrl);
    const isImg = file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name);
    setScanIsImage(isImg);
    setScanPreviewUrl(isImg ? URL.createObjectURL(file) : null);
    if (isImg) {
      setScanText('');
      setScanStatus('Fotoğraf önizlemesi yüklendi. Görseldeki bilgileri sağda/altta Tekli kayıt alanlarına girebilir veya fatura metnini aşağıya yapıştırabilirsiniz.');
      return;
    }
    setScanStatus('PDF / belge okunuyor…');
    const extracted = await extractTextFromFile(file);
    setScanText(extracted);
    applyParsedText(extracted, file.name);
  };

  const handleClose = () => {
    resetCsvState();
    if (scanPreviewUrl) URL.revokeObjectURL(scanPreviewUrl);
    setScanPreviewUrl(null);
    setScanText('');
    setScanStatus('');
    setMode('single');
    closeAddModal();
  };

  const handleSingleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedPeriod = period.trim();
    const days = Number(readingDays);
    const kwh = Number(totalKwh);
    const amount = Number(totalAmount);
    const reactive = Number(reactiveFee || 0);

    if (!trimmedPeriod) {
      setError('Lütfen bir fatura dönemi girin (ör. Kasım 2026).');
      return;
    }
    if (parseInvoiceMonth(trimmedPeriod) === null) {
      setError('Dönemi ay ve yıl olarak gir. Örnek: Kasım 2026 veya 2026-11.');
      return;
    }
    if (!Number.isInteger(days) || days <= 0) {
      setError('Okuma süresi 0’dan büyük olmalıdır.');
      return;
    }
    if (!Number.isFinite(kwh) || kwh <= 0) {
      setError('Toplam tüketim (kWh) 0’dan büyük olmalıdır.');
      return;
    }
    if (!Number.isFinite(amount) || amount < 0) {
      setError('Toplam fatura tutarı geçerli bir sayı olmalıdır.');
      return;
    }
    if (!Number.isFinite(reactive) || reactive < 0) {
      setError('Reaktif bedel 0 veya daha büyük olmalıdır.');
      return;
    }
    if (reactive > amount) {
      setError('Reaktif bedel toplam fatura tutarından büyük olamaz.');
      return;
    }

    addOrUpdateInvoice({
      period: trimmedPeriod,
      readingDays: Math.round(days),
      totalKwh: Math.round(kwh),
      totalAmount: Math.round(amount * 100) / 100,
      reactiveFee: Math.round(reactive * 100) / 100,
    });
  };

  const processCsvFile = (file: File) => {
    setCsvFatalError(null);
    if (file.size > 2 * 1024 * 1024) {
      setCsvFatalError('Dosya boyutu 2 MB sınırını aşıyor.');
      setCsvRows([]);
      setFileName(file.name);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = parseInvoiceCsv(text);
      setFileName(file.name);
      if (result.fatalError) {
        setCsvFatalError(result.fatalError);
        setCsvRows([]);
      } else {
        setCsvRows(result.rows);
      }
    };
    reader.onerror = () => {
      setCsvFatalError('CSV dosyası okunamadı. Lütfen UTF-8 formatında bir dosya seçin.');
      setCsvRows([]);
      setFileName(file.name);
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processCsvFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processCsvFile(file);
    }
  };

  const handleRemoveCsvRow = (rowNumber: number) => {
    setCsvRows((prev) => prev.filter((r) => r.rowNumber !== rowNumber));
  };

  const handleCsvImportSubmit = () => {
    if (validCsvRows.length === 0) return;
    addOrUpdateInvoices(validCsvRows.map(toInvoiceInput));
    resetCsvState();
    setMode('single');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-secondary/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        className={`bg-surface-container-lowest border border-outline-variant rounded-xl w-full p-6 flex flex-col gap-5 max-h-[90vh] overflow-y-auto transition-[max-width] duration-150 ${
          mode === 'csv' ? 'max-w-2xl' : 'max-w-lg'
        }`}
      >
        <header className="flex items-center justify-between gap-4 border-b border-outline-variant pb-3">
          <h2
            id="modal-title"
            className="font-headline text-[18px] font-semibold text-on-surface"
          >
            Fatura kaydı ekle
          </h2>
          <button
            type="button"
            aria-label="Kapat"
            onClick={handleClose}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-on-surface-variant hover:bg-surface-container cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </header>

        {/* Mod Seçimi */}
        <div
          role="tablist"
          aria-label="Fatura giriş yöntemi"
          className="inline-flex w-full sm:w-fit gap-1 p-1 rounded-lg bg-surface-container border border-outline-variant"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'single'}
            onClick={() => setMode('single')}
            className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-[6px] font-label text-[13px] font-semibold transition-colors duration-120 whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'single'
                ? 'bg-surface-container-lowest text-on-surface border border-outline-variant'
                : 'text-on-surface-variant hover:text-on-surface border border-transparent'
            }`}
          >
            Tekli kayıt
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'csv'}
            onClick={() => setMode('csv')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[6px] font-label text-[13px] font-semibold transition-colors duration-120 whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'csv'
                ? 'bg-surface-container-lowest text-on-surface border border-outline-variant'
                : 'text-on-surface-variant hover:text-on-surface border border-transparent'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            <span>CSV ile toplu aktar</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'scan'}
            onClick={() => setMode('scan')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[6px] font-label text-[13px] font-semibold transition-colors duration-120 whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'scan'
                ? 'bg-surface-container-lowest text-on-surface border border-outline-variant'
                : 'text-on-surface-variant hover:text-on-surface border border-transparent'
            }`}
          >
            <FileSearch className="w-4 h-4" aria-hidden="true" />
            <span>PDF / Fotoğraf</span>
          </button>
        </div>

        {mode === 'scan' ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-on-surface-variant">
              Elektrik faturası PDF’ini veya fotoğrafını yükleyin. Metin tabanlı PDF’lerden dönem, gün, kWh, tutar ve reaktif bedel otomatik okunur; tarama/fotoğraf için görseli yanınızda görüp metin yapıştırabilir veya Tekli kayıt sekmesine geçebilirsiniz.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <input ref={scanInputRef} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.html" onChange={handleScanFileChange} className="sr-only" />
              <button type="button" onClick={() => scanInputRef.current?.click()}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary cursor-pointer">
                <Upload className="w-4 h-4" aria-hidden="true" /> PDF veya Fotoğraf Seç
              </button>
              <button type="button" onClick={() => setMode('single')}
                className="min-h-10 rounded-lg border border-outline-variant px-3 text-sm font-semibold hover:bg-surface-container-low cursor-pointer">
                Tekli kayda geç
              </button>
            </div>
            {scanPreviewUrl && scanIsImage && (
              <div className="rounded-lg border border-outline-variant bg-surface p-2">
                <img src={scanPreviewUrl} alt="Yüklenen fatura önizlemesi" className="max-h-52 w-full object-contain rounded" />
              </div>
            )}
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-surface">Fatura metni (PDF’den okunan veya yapıştırılan)</span>
              <textarea rows={4} value={scanText} onChange={e => setScanText(e.target.value)}
                placeholder="Örn: Fatura Dönemi: Kasım 2026 | Okuma Süresi: 31 gün | Toplam Tüketim: 18.400 kWh | Ödenecek Tutar: 76.200 TL | Reaktif Bedel: 4.500 TL"
                className="w-full rounded-lg border border-outline-variant bg-surface p-2.5 text-sm" />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" disabled={!scanText.trim()} onClick={() => applyParsedText(scanText, 'Metin')}
                className="min-h-10 rounded-lg border border-primary/40 bg-primary-container px-4 text-sm font-semibold text-on-primary-container disabled:opacity-50 cursor-pointer">
                Metinden Alanları Doldur
              </button>
            </div>
            {scanStatus && <p role="status" className="rounded-lg bg-surface-container-low px-3 py-2 text-xs text-on-surface-variant">{scanStatus}</p>}
          </div>
        ) : mode === 'single' ? (
          <form onSubmit={handleSingleSubmit} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  Dönem
                </span>
                <input
                  type="text"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  placeholder="Kasım 2026"
                  className="px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  Okuma süresi (gün)
                </span>
                <input
                  type="number"
                  min={1}
                  value={readingDays}
                  onChange={(e) => setReadingDays(e.target.value)}
                  placeholder="30"
                  className="px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest text-[14px] text-on-surface tabular-nums focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  Toplam tüketim (kWh)
                </span>
                <input
                  type="number"
                  min={1}
                  value={totalKwh}
                  onChange={(e) => setTotalKwh(e.target.value)}
                  placeholder="3800"
                  className="px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest text-[14px] text-on-surface tabular-nums focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  Toplam fatura (TL)
                </span>
                <input
                  type="number"
                  min={0}
                  value={totalAmount}
                  onChange={(e) => setTotalAmount(e.target.value)}
                  placeholder="16500"
                  className="px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest text-[14px] text-on-surface tabular-nums focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>
              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  Reaktif bedel (TL, fatura içi)
                </span>
                <input
                  type="number"
                  min={0}
                  value={reactiveFee}
                  onChange={(e) => setReactiveFee(e.target.value)}
                  placeholder="0"
                  className="px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest text-[14px] text-on-surface tabular-nums focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>
            </div>

            {error && (
              <p
                role="alert"
                className="text-[13px] font-body text-error bg-error-container/50 border border-error/20 rounded-lg px-3 py-2"
              >
                {error}
              </p>
            )}

            <footer className="flex items-center justify-end gap-2 pt-3 border-t border-outline-variant">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 rounded-lg border border-outline-variant text-on-surface font-label text-[14px] font-semibold hover:bg-surface-container-low cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-primary text-on-primary font-label text-[14px] font-semibold hover:bg-on-primary-container cursor-pointer"
              >
                Kaydı ekle
              </button>
            </footer>
          </form>
        ) : (
          <div className="flex flex-col gap-4">
            {/* Şablon ve sütun bilgisi */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-container-low border border-outline-variant rounded-lg px-4 py-3">
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-label text-[13px] font-semibold text-on-surface">
                  Beklenen sütun sırası
                </span>
                <span className="font-mono text-[12px] text-on-surface-variant">
                  Dönem · Okuma Süresi (gün) · Toplam Tüketim (kWh) · Toplam Fatura (TL) · Reaktif Bedel (TL)
                </span>
              </div>
              <button
                type="button"
                onClick={downloadSampleCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-label text-[12px] font-semibold hover:bg-surface-container transition-colors duration-120 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4 text-primary" aria-hidden="true" />
                <span>Örnek CSV indir</span>
              </button>
            </div>
            {isSampleFacility && <button type="button"
              onClick={() => downloadInvoiceCsv(SAMPLE_INVALID_CSV, 'voltshield-hatali-test.csv')}
              className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-outline-variant px-3 py-2 text-xs font-semibold text-primary hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary">
              <Download className="h-4 w-4" aria-hidden="true" />
              Hatalı test CSV’sini indir
            </button>}

            {/* Dosya Yükleme Alanı */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt,text/csv"
              onChange={handleFileInputChange}
              className="hidden"
              aria-label="CSV dosyası seçin"
            />

            {!fileName ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center gap-2 transition-colors duration-120 cursor-pointer ${
                  isDragging
                    ? 'border-primary bg-primary-container/25'
                    : 'border-outline-variant bg-surface hover:border-primary hover:bg-surface-container-low'
                }`}
              >
                <div className="w-10 h-10 rounded-lg bg-surface-container border border-outline-variant flex items-center justify-center text-primary">
                  <Upload className="w-5 h-5" aria-hidden="true" />
                </div>
                <p className="font-label text-[14px] font-semibold text-on-surface">
                  CSV dosyasını buraya sürükleyin veya seçin
                </p>
                <p className="font-body text-[12px] text-on-surface-variant">
                  Virgül (,) veya noktalı virgül (;) ayırıcılı .csv dosyaları desteklenir (maks. 2 MB)
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-lg bg-surface border border-outline-variant">
                <div className="flex flex-wrap items-center gap-2 text-[13px] min-w-0">
                  <FileSpreadsheet className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                  <span className="font-label font-semibold text-on-surface truncate max-w-[220px]">
                    {fileName}
                  </span>
                  {gaps && gaps.count > 0 && <p role="status" className="rounded-lg bg-warning-container px-3 py-2 text-sm text-on-warning-container">
              {gaps.count} eksik ay: {gaps.labels.join(', ')}{gaps.count > gaps.labels.length ? ' ve diğerleri' : ''}.
            </p>}
            {csvRows.length > 0 && (
                    <span className="font-body text-on-surface-variant tabular-nums">
                      <span aria-hidden="true">· </span>
                      <span className="text-success font-medium">
                        {validCsvRows.length} geçerli
                      </span>
                      {invalidCsvCount > 0 && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="text-error font-medium">
                            {invalidCsvCount} hatalı
                          </span>
                        </>
                      )}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="font-label text-[12px] font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Değiştir
                  </button>
                  <span className="text-outline-variant" aria-hidden="true">
                    |
                  </span>
                  <button
                    type="button"
                    onClick={resetCsvState}
                    className="font-label text-[12px] font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer"
                  >
                    Temizle
                  </button>
                </div>
              </div>
            )}

            {csvFatalError && (
              <p
                role="alert"
                className="flex items-center gap-2 text-[13px] font-body text-error bg-error-container/50 border border-error/20 rounded-lg px-3 py-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{csvFatalError}</span>
              </p>
            )}

            {/* Önizleme Tablosu */}
            {csvRows.length > 0 && (
              <div className="border border-outline-variant rounded-lg overflow-hidden">
                <div className="max-h-60 overflow-auto">
                  <table className="w-full text-left border-collapse min-w-[540px]">
                    <thead className="bg-surface-container-low border-b border-outline-variant sticky top-0 z-10">
                      <tr>
                        <th className="px-3 py-2 font-label text-[12px] font-semibold text-on-surface-variant">
                          Dönem
                        </th>
                        <th className="px-3 py-2 font-label text-[12px] font-semibold text-on-surface-variant text-right">
                          Gün
                        </th>
                        <th className="px-3 py-2 font-label text-[12px] font-semibold text-on-surface-variant text-right">
                          Tüketim
                        </th>
                        <th className="px-3 py-2 font-label text-[12px] font-semibold text-on-surface-variant text-right">
                          Tutar
                        </th>
                        <th className="px-3 py-2 font-label text-[12px] font-semibold text-on-surface-variant text-right">
                          Reaktif
                        </th>
                        <th className="px-3 py-2 font-label text-[12px] font-semibold text-on-surface-variant">
                          Durum
                        </th>
                        <th className="px-2 py-2 w-9" aria-label="Satırı kaldır" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant bg-surface-container-lowest">
                      {reviewedCsvRows.map((row) => {
                        const willUpdate =
                          row.isValid &&
                          existingPeriodSet.has(invoicePeriodKey(row.period));
                        return (
                          <tr
                            key={row.rowNumber}
                            className={row.isValid ? '' : 'bg-error-container/20'}
                          >
                            <td className="px-3 py-2.5 font-body text-[13px] text-on-surface">
                              {row.rawPeriod || `Satır ${row.rowNumber}`}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-[12px] text-on-surface text-right tabular-nums">
                              {row.isValid ? row.readingDays : '—'}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-[12px] text-on-surface text-right tabular-nums">
                              {row.isValid ? `${formatIntTR(row.totalKwh)} kWh` : '—'}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-[12px] text-on-surface text-right tabular-nums">
                              {row.isValid ? `${formatIntTR(row.totalAmount)} TL` : '—'}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-[12px] text-on-surface text-right tabular-nums">
                              {row.isValid ? `${formatIntTR(row.reactiveFee)} TL` : '—'}
                            </td>
                            <td className="px-3 py-2.5 font-body text-[12px]">
                              {row.isValid ? (
                                <span
                                  className={`inline-flex items-center gap-1 font-medium ${
                                    willUpdate ? 'text-primary' : 'text-success'
                                  }`}
                                >
                                  <CheckCircle2
                                    className="w-3.5 h-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>{willUpdate ? 'Güncellenecek' : 'Hazır'}</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-error font-medium">
                                  <AlertCircle
                                    className="w-3.5 h-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>{row.error}</span>
                                </span>
                              )}
                            </td>
                            <td className="px-2 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => handleRemoveCsvRow(row.rowNumber)}
                                aria-label={`${row.rawPeriod || `Satır ${row.rowNumber}`} kaydını kaldır`}
                                className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:text-error hover:bg-surface-container cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {invalidCsvCount > 0 && (
                  <div className="px-3 py-2 bg-surface-container-low border-t border-outline-variant text-[12px] font-body text-on-surface-variant">
                  Geçerli satırlar aktarılır. Tesis: {settings.facilityName}.
                  </div>
                )}
              </div>
            )}

            <footer className="flex items-center justify-end gap-2 pt-3 border-t border-outline-variant">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 rounded-lg border border-outline-variant text-on-surface font-label text-[14px] font-semibold hover:bg-surface-container-low cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={validCsvRows.length === 0}
                onClick={handleCsvImportSubmit}
                className="px-4 py-2 rounded-lg bg-primary text-on-primary font-label text-[14px] font-semibold hover:bg-on-primary-container disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                {validCsvRows.length > 0
                  ? `${validCsvRows.length} kaydı aktar`
                  : 'Kayıtları aktar'}
              </button>
            </footer>
          </div>
        )}
      </div>
    </div>
  );
}
