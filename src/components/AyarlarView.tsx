import React, { useEffect, useState } from 'react';
import { useVoltShield } from '../context/VoltShieldContext';
import { ReportTemplateKey } from '../types/voltshield';
import { InvoiceInsight } from './InvoiceInsight';

export function AyarlarView() {
  const { settings, updateSettings, visibleInvoices } = useVoltShield();

  const [businessName, setBusinessName] = useState(settings.businessName);
  const [facilityName, setFacilityName] = useState(settings.facilityName);
  const [comparisonMode, setComparisonMode] = useState<'consecutive' | 'yoy'>(
    settings.comparisonMode
  );
  const [defaultTemplate, setDefaultTemplate] = useState<ReportTemplateKey>(
    settings.defaultTemplate
  );
  const [showSampleData, setShowSampleData] = useState(settings.showSampleData);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    setBusinessName(settings.businessName);
    setFacilityName(settings.facilityName);
    setComparisonMode(settings.comparisonMode);
    setDefaultTemplate(settings.defaultTemplate);
    setShowSampleData(settings.showSampleData);
  }, [settings]);

  const sampleCount = visibleInvoices.filter((invoice) => invoice.isSample).length;
  const manualCount = visibleInvoices.length - sampleCount;
  const coverage = visibleInvoices.length >= 2
    ? 'Dönem karşılaştırması hazır.'
    : visibleInvoices.length === 1
      ? 'Karşılaştırma için ikinci bir fatura ekle.'
      : 'Analiz için bir fatura ekle.'

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      ...settings,
      businessName: businessName.trim() || settings.businessName,
      facilityName: facilityName.trim() || settings.facilityName,
      comparisonMode,
      defaultTemplate,
      showSampleData,
    });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 3000);
  };

  const handleToggleSample = (checked: boolean) => {
    setShowSampleData(checked);
    updateSettings({
      ...settings,
      businessName: businessName.trim() || settings.businessName,
      facilityName: facilityName.trim() || settings.facilityName,
      comparisonMode,
      defaultTemplate,
      showSampleData: checked,
    });
  };

  return (
    <main className="flex-1 p-4 md:p-8 max-w-4xl w-full flex flex-col gap-8">
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-[28px] font-bold leading-[34px] tracking-[-0.25px] text-on-surface">
          Ayarlar
        </h1>
        <p className="font-body text-[14px] text-on-surface-variant">
          Tesis, rapor ve örnek veri tercihleri.
        </p>
      </section>

      <InvoiceInsight title="Veri kapsamı"
        text={manualCount + ' manuel kayıt · ' + sampleCount + ' örnek kayıt. ' + coverage} />

      <form onSubmit={handleSave} className="flex flex-col gap-8">
        {/* İşletme ve Tesis Bilgileri */}
        <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
          <h2 className="font-headline text-[18px] font-semibold text-on-surface border-b border-outline-variant pb-2">
            İşletme ve tesis
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                İşletme adı
              </span>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant font-body text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Tesis adı
              </span>
              <input
                type="text"
                value={facilityName}
                onChange={(e) => setFacilityName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant font-body text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </label>
          </div>
        </section>

        {/* Varsayılan Tercihler */}
        <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
          <h2 className="font-headline text-[18px] font-semibold text-on-surface border-b border-outline-variant pb-2">
            Varsayılan tercihler
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Varsayılan karşılaştırma dönemi
              </span>
              <select
                value={comparisonMode}
                onChange={(e) =>
                  setComparisonMode(e.target.value as 'consecutive' | 'yoy')
                }
                className="w-full px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant font-body text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary cursor-pointer"
              >
                <option value="consecutive">
                  Son iki fatura dönemi (Kasım ↔ Ekim 2026)
                </option>
                <option value="yoy">Önceki yılın aynı dönemi</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Varsayılan rapor şablonu
              </span>
              <select
                value={defaultTemplate}
                onChange={(e) =>
                  setDefaultTemplate(e.target.value as ReportTemplateKey)
                }
                className="w-full px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant font-body text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary cursor-pointer"
              >
                <option value="yonetici">Yönetici Özeti</option>
                <option value="teknik">Teknik Servis Kontrol Notu</option>
              </select>
            </label>
          </div>
        </section>

        {/* Veri Kaynağı ve Örnek Veri */}
        <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
          <h2 className="font-headline text-[18px] font-semibold text-on-surface border-b border-outline-variant pb-2">
            Veri kaynağı
          </h2>

          <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-lg bg-surface-container-low border border-outline-variant">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-[14px] font-semibold text-on-surface">
                Manuel fatura kaydı
              </span>
              <span className="font-body text-[12px] text-on-surface-variant">
                Analizler girilen fatura dönemlerini kullanır.
              </span>
            </div>
            <span className="font-label text-[12px] font-semibold px-2.5 py-1 rounded-[6px] bg-surface-container text-on-surface-variant border border-outline-variant whitespace-nowrap">
              Manuel
            </span>
          </div>

          <div className="flex items-center justify-between gap-4 pt-1">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-[14px] font-semibold text-on-surface">
                Örnek veriyi göster
              </span>
              <span className="font-body text-[12px] text-on-surface-variant">
                Örnek faturaları analizlere dahil et.
              </span>
            </div>
            <label className="inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={showSampleData}
                onChange={(e) => handleToggleSample(e.target.checked)}
                className="sr-only peer"
                aria-label="Örnek veriyi göster"
              />
              <div className="w-11 h-6 bg-outline-variant rounded-full peer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-checked:bg-primary relative transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-surface-container-lowest after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
            </label>
          </div>
        </section>

        {/* Kaydet Eylemi */}
        <div className="flex items-center justify-between gap-4">
          {savedBanner ? (
            <span
              role="status"
              className="font-body text-[13px] font-medium text-success"
            >
              Tercihler kaydedildi.
            </span>
          ) : (
            <span />
          )}

          <button
            type="submit"
            className="ml-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-primary text-on-primary font-label text-[14px] font-semibold hover:bg-on-primary-container transition-colors duration-120 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Değişiklikleri kaydet</span>
          </button>
        </div>
      </form>
    </main>
  );
}
