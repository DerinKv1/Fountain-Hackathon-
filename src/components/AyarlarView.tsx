import React, { useEffect, useRef, useState } from 'react';
import { useVoltShield } from '../context/VoltShieldContext';
import { ReportTemplateKey } from '../types/voltshield';
import { InvoiceInsight } from './InvoiceInsight';
import { downloadInvoicesXlsx, exportVoltShieldBackup, restoreVoltShieldBackup } from '../utils/exportUtils';
import { SAMPLE_BUSINESS_NAME } from '../utils/sampleData';

export function AyarlarView() {
  const { settings, updateSettings, visibleInvoices, companyInvoices, comparison, facilities, facilityId, addFacility,
    isSampleFacility, openSampleData, setSampleDataVisible, setActiveTab } = useVoltShield();
  const [newSite, setNewSite] = useState('');
  const [siteMessage, setSiteMessage] = useState('');
  const [backupMessage, setBackupMessage] = useState('');
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const [businessName, setBusinessName] = useState(settings.businessName);
  const [facilityName, setFacilityName] = useState(settings.facilityName);
  const [comparisonMode, setComparisonMode] = useState<'consecutive' | 'yoy'>(
    settings.comparisonMode
  );
  const [defaultTemplate, setDefaultTemplate] = useState<ReportTemplateKey>(
    settings.defaultTemplate
  );
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    setBusinessName(settings.businessName);
    setFacilityName(settings.facilityName);
    setComparisonMode(settings.comparisonMode);
    setDefaultTemplate(settings.defaultTemplate);
  }, [settings]);

  const sampleCount = visibleInvoices.filter((invoice) => invoice.isSample).length;
  const manualCount = visibleInvoices.length - sampleCount;
  const coverage = comparison?.previous
    ? 'Dönem karşılaştırması hazır.'
    : visibleInvoices.length ? 'Seçili fatura için karşılaştırılabilir dönem yok.' : 'Analiz için bir fatura ekle.';

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (facilities.some(site => site.id !== facilityId && site.name.toLocaleLowerCase('tr') === facilityName.trim().toLocaleLowerCase('tr'))) {
      setSiteMessage('Bu tesis adı zaten kullanılıyor.');
      return;
    }
    setSiteMessage('');
    updateSettings({
      ...settings,
      businessName: businessName.trim() || settings.businessName,
      facilityName: facilityName.trim() || settings.facilityName,
      comparisonMode,
      defaultTemplate,
    });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 3000);
  };

  return (
    <main className="flex-1 p-4 md:p-8 max-w-4xl w-full flex flex-col gap-8">
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-[28px] font-bold leading-[34px] tracking-[-0.25px] text-on-surface">
          Ayarlar
        </h1>
        <p className="font-body text-[14px] text-on-surface-variant">
          Tesis, rapor ve veri tercihleri.
        </p>
      </section>

      <InvoiceInsight title="Veri kapsamı"
        text={manualCount + ' kullanıcı kaydı · ' + sampleCount + ' sentetik kayıt. ' + coverage} />

      <form className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5" onSubmit={event => {
        event.preventDefault();
        if (addFacility(newSite)) { setNewSite(''); setSiteMessage('Tesis eklendi ve seçildi.'); }
        else setSiteMessage('Farklı bir tesis adı gir.');
      }}>
        <h2 className="font-headline text-lg font-semibold">Tesisler</h2>
        <p className="mt-1 text-sm text-on-surface-variant">{facilities.length} tesis · Aktif tesis: {settings.facilityName}</p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 flex-1 basis-44 gap-1 text-sm">Yeni tesis adı<input required maxLength={100} value={newSite} onChange={event => setNewSite(event.target.value)} className="min-h-11 rounded-lg border border-outline-variant px-3" /></label>
          <button type="submit" className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary">Tesis ekle</button>
        </div>
        {siteMessage && <p role="status" className="mt-2 text-sm">{siteMessage}</p>}
      </form>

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
                value={isSampleFacility ? SAMPLE_BUSINESS_NAME : businessName}
                readOnly={isSampleFacility}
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
                readOnly={isSampleFacility}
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
                  Önceki kayıtlı fatura dönemi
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
                <option value="teknik">Teknik Kontrol</option>
                <option value="kayip">Kayıp Kaynakları</option>
                <option value="surdurulebilirlik">Sürdürülebilirlik ve Mevzuat</option>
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
                Yerleşik tesis verilerini göster
              </span>
              <span className="font-body text-[12px] text-on-surface-variant">
                Mayıs–Ekim 2026 için 3 tesisin sentetik faturaları, görevleri ve raporları.
              </span>
            </div>
            <label className="inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={settings.showSampleData}
                onChange={(e) => setSampleDataVisible(e.target.checked)}
                className="sr-only peer"
                aria-label="Yerleşik tesis verilerini göster"
              />
              <div className="w-11 h-6 bg-outline-variant rounded-full peer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-checked:bg-primary relative transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-surface-container-lowest after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
            </label>
          </div>
          <button type="button" onClick={() => { openSampleData(); setActiveTab('genel'); }}
            className="min-h-11 w-fit rounded-lg border border-outline-variant px-4 text-sm font-semibold text-primary hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary">
            Yerleşik tesisleri aç
          </button>
        </section>

        {/* Yedekleme ve Dışa Aktarım */}
        <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
          <h2 className="font-headline text-[18px] font-semibold text-on-surface border-b border-outline-variant pb-2">
            Yedekleme ve Dışa Aktarım
          </h2>
          <p className="font-body text-[13px] text-on-surface-variant">
            Tarayıcıda tutulan fatura, görev, rapor ve sohbet verilerinizi yedekleyin veya tüm faturaları Excel (.xlsx) olarak indirin.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => downloadInvoicesXlsx(companyInvoices, facilities)}
              className="min-h-11 rounded-lg border border-outline-variant px-4 text-sm font-semibold hover:bg-surface-container cursor-pointer">
              Tüm Faturaları Excel İndir (.xlsx)
            </button>
            <button type="button" onClick={() => { exportVoltShieldBackup(); setBackupMessage('Yedek dosyası (.json) indirildi.'); }}
              className="min-h-11 rounded-lg border border-outline-variant px-4 text-sm font-semibold hover:bg-surface-container cursor-pointer">
              Tüm Verileri Yedekle (.json)
            </button>
            <input ref={backupInputRef} type="file" accept=".json" className="sr-only" onChange={async e => {
              const file = e.target.files?.[0];
              if (!file) return;
              const res = restoreVoltShieldBackup(await file.text());
              if (res.ok) {
                setBackupMessage(`Yedek geri yüklendi (${res.restoredKeys} bölüm). Sayfa yenileniyor…`);
                window.setTimeout(() => window.location.reload(), 900);
              } else {
                setBackupMessage(res.error ?? 'Yedek geri yüklenemedi.');
              }
            }} />
            <button type="button" onClick={() => backupInputRef.current?.click()}
              className="min-h-11 rounded-lg border border-outline-variant px-4 text-sm font-semibold hover:bg-surface-container cursor-pointer">
              Yedekten Geri Yükle (.json)
            </button>
          </div>
          {backupMessage && <p role="status" className="text-sm text-on-surface-variant">{backupMessage}</p>}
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
