import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Copy,
  Printer,
  Sparkles,
} from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import { ReportTemplateKey } from '../types/voltshield';
import { formatIntTR, generateReportDraft } from '../utils/calculations';
import { EmptyDataState } from './EmptyDataState';
import { InvoiceInsight } from './InvoiceInsight';
import { describePeriodMetric, describeReactiveFee } from '../utils/invoiceInsights';

export function RaporlarView() {
  const {
    invoices,
    selectedInvoiceId,
    setSelectedInvoiceId,
    comparison,
    selectedTemplate,
    setSelectedTemplate,
    settings,
  } = useVoltShield();

  const [isDetailedDraft, setIsDetailedDraft] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [copied, setCopied] = useState(false);

  const generated = comparison
    ? generateReportDraft(selectedTemplate, comparison, settings, isDetailedDraft)
    : null;

  useEffect(() => {
    if (!comparison) {
      setDraftText('');
      return;
    }
    const next = generateReportDraft(
      selectedTemplate,
      comparison,
      settings,
      isDetailedDraft
    );
    setDraftText(next.body);
  }, [
    comparison,
    selectedTemplate,
    settings.businessShortName,
    settings.facilityShortName,
    isDetailedDraft,
  ]);

  if (!comparison || !generated) {
    return (
      <main className="flex-1 p-4 md:p-8 max-w-6xl w-full flex flex-col gap-8">
        <section className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] font-bold leading-[34px] tracking-[-0.25px] text-on-surface">
            Raporlar
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Dönemi seç ve rapor taslağını düzenle.
          </p>
        </section>
        <EmptyDataState />
      </main>
    );
  }

  const { current } = comparison;

  const handleSelectTemplate = (tpl: ReportTemplateKey) => {
    setIsDetailedDraft(false);
    setSelectedTemplate(tpl);
  };

  const handleGenerateDetailedDraft = () => {
    setIsDetailedDraft(true);
    const next = generateReportDraft(selectedTemplate, comparison, settings, true);
    setDraftText(next.body);
  };

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(draftText);
      }
    } catch {
      // fallback ignore
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <main className="flex-1 p-4 md:p-8 max-w-6xl w-full flex flex-col gap-8">
      <section className="flex flex-col gap-1 no-print">
        <h1 className="font-headline text-[28px] font-bold leading-[34px] tracking-[-0.25px] text-on-surface">
          Raporlar
        </h1>
        <p className="font-body text-[14px] text-on-surface-variant">
          Dönemi seç ve rapor taslağını düzenle.
        </p>
      </section>

      <InvoiceInsight title="Raporun dayanağı"
        text={selectedTemplate === 'teknik' ? describeReactiveFee(comparison) : describePeriodMetric(comparison, 'tutar')}
        chart={{ comparison, metric: selectedTemplate === 'teknik' ? 'reaktif' : 'tutar' }}
        className="no-print" />

      {/* İki Sütunlu Rapor Çalışma Alanı */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sol: Dönem ve Şablon Seçimi (4 sütun) */}
        <div className="lg:col-span-4 flex flex-col gap-6 no-print">
          <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Fatura dönemi
              </span>
              <select
                value={current.id}
                onChange={(e) => {
                  setIsDetailedDraft(false);
                  setSelectedInvoiceId(e.target.value);
                }}
                className="w-full px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant font-body text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary cursor-pointer"
              >
                {[...invoices].reverse().map((inv) => {
                  const origIdx = invoices.findIndex((i) => i.id === inv.id);
                  const prev = origIdx > 0 ? invoices[origIdx - 1] : null;
                  return (
                    <option key={inv.id} value={inv.id}>
                      {prev
                        ? `${inv.period} (${inv.readingDays} gün) — ${prev.period} ile karşılaştırmalı`
                        : `${inv.period} (${inv.readingDays} gün)`}
                    </option>
                  );
                })}
              </select>
            </label>

            <div className="flex flex-col gap-2">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Rapor şablonu
              </span>

              <button
                type="button"
                onClick={() => handleSelectTemplate('yonetici')}
                className={`text-left bg-surface-container-lowest rounded-xl p-4 flex flex-col gap-1 transition-colors duration-120 cursor-pointer ${
                  selectedTemplate === 'yonetici'
                    ? 'border-2 border-primary'
                    : 'border border-outline-variant hover:border-primary'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="font-headline text-[16px] font-semibold text-on-surface">
                    Yönetici Özeti
                  </span>
                  {selectedTemplate === 'yonetici' ? (
                    <CheckCircle2 className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
                  ) : (
                    <Circle className="w-[18px] h-[18px] text-outline shrink-0" aria-hidden="true" />
                  )}
                </div>
                <p className="font-body text-[12px] text-on-surface-variant">
                  Dönem farkları ve önerilen kontroller.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTemplate('teknik')}
                className={`text-left bg-surface-container-lowest rounded-xl p-4 flex flex-col gap-1 transition-colors duration-120 cursor-pointer ${
                  selectedTemplate === 'teknik'
                    ? 'border-2 border-primary'
                    : 'border border-outline-variant hover:border-primary'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="font-headline text-[16px] font-semibold text-on-surface">
                    Teknik Servis Kontrol Notu
                  </span>
                  {selectedTemplate === 'teknik' ? (
                    <CheckCircle2 className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
                  ) : (
                    <Circle className="w-[18px] h-[18px] text-outline shrink-0" aria-hidden="true" />
                  )}
                </div>
                <p className="font-body text-[12px] text-on-surface-variant">
                  {formatIntTR(current.reactiveFee)} TL reaktif bedel · Sayaç ve pano kontrolü.
                </p>
              </button>
            </div>
          </div>
        </div>

        {/* Sağ: Düzenlenebilir Rapor Önizlemesi (8 sütun) */}
        <div className="lg:col-span-8 bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-outline-variant pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-headline text-[18px] font-semibold text-on-surface">
                {generated.heading}
              </h2>
              <span
                className={`font-label text-[12px] font-semibold px-2 py-0.5 rounded-[6px] border whitespace-nowrap ${
                  isDetailedDraft
                    ? 'bg-ai-surface text-on-ai-surface border-ai-border'
                    : 'bg-surface-container text-on-surface-variant border-outline-variant'
                }`}
              >
                {isDetailedDraft ? 'Ayrıntılı taslak' : 'Düzenlenebilir taslak'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 no-print">
              <button
                type="button"
                onClick={handleGenerateDetailedDraft}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-ai-surface text-on-ai-surface border border-ai-border font-label text-[14px] font-semibold hover:bg-primary-container transition-colors duration-120 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-[18px] h-[18px]" aria-hidden="true" />
                <span>Ayrıntılı taslak hazırla</span>
              </button>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-lowest text-on-surface border border-outline-variant font-label text-[14px] font-semibold hover:bg-surface-container-low transition-colors duration-120 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Copy className="w-[18px] h-[18px]" aria-hidden="true" />
                <span>{copied ? 'Kopyalandı' : 'Kopyala'}</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-on-primary font-label text-[14px] font-semibold hover:bg-on-primary-container transition-colors duration-120 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-[18px] h-[18px]" aria-hidden="true" />
                <span>Yazdır</span>
              </button>
            </div>
          </header>

          <textarea
            rows={16}
            aria-label="Düzenlenebilir rapor taslağı"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            className="w-full p-4 rounded-lg bg-surface border border-outline-variant font-body text-[14px] text-on-surface leading-relaxed focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
          />

          <p className="font-body text-[12px] text-on-surface-variant no-print">
            Paylaşmadan önce taslağı gözden geçir.
          </p>
        </div>
      </section>
    </main>
  );
}
