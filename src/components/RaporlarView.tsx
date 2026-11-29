import { lazy, Suspense, useState } from 'react';
import { ChartPie, ClipboardList, FileText, Leaf } from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import type { ReportFormat, ReportTemplateKey } from '../types/voltshield';
import { comparePeriods } from '../utils/calculations';
import { describeReactiveFee } from '../utils/invoiceInsights';
import { makeReport, templates } from '../utils/operations';
import { SAMPLE_BUSINESS_NAME, SAMPLE_BUSINESS_SHORT_NAME } from '../utils/sampleData';
import { makeDetailedReport } from '../utils/detailedReport';
import { downloadInvoicesXlsx, downloadTextReport } from '../utils/exportUtils';

const Donut = lazy(async () => ({ default: (await import('./InvoiceCostDonut')).InvoiceCostDonut }));
const icons = { yonetici: FileText, kayip: ChartPie, teknik: ClipboardList, surdurulebilirlik: Leaf };
const templateKeys = ['yonetici', 'kayip', 'teknik', 'surdurulebilirlik'] as const;
const panel = 'min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5';
const control = 'min-h-11 rounded-lg border border-outline-variant px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-primary';
const action = 'min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50';
const dateFormat = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'short', timeStyle: 'short' });

export function RaporlarView() {
  const { invoices, facilities, comparison, settings, selectedInvoiceId, setSelectedInvoiceId, selectedTemplate, setSelectedTemplate, reports, saveReport, isSampleFacility, tasks } = useVoltShield();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [format, setFormat] = useState<ReportFormat>('summary');
  const [savedId, setSavedId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const saved = reports.find(report => report.id === savedId);
  const preview = saved ? (saved.invoice ? comparePeriods(saved.invoice, null) : null) : comparison;
  const draftKey = [selectedInvoiceId, selectedTemplate, settings.comparisonMode, format].join(':');
  const reportSettings = isSampleFacility ? { ...settings, businessName: SAMPLE_BUSINESS_NAME, businessShortName: SAMPLE_BUSINESS_SHORT_NAME } : settings;
  const generated = comparison && (format === 'detailed'
    ? makeDetailedReport(selectedTemplate, comparison, reportSettings, invoices, tasks)
    : makeReport(selectedTemplate, comparison, reportSettings));
  const heading = saved?.title ?? generated?.heading ?? '';
  const body = saved?.body ?? drafts[draftKey] ?? generated?.body ?? '';

  const chooseTemplate = (template: ReportTemplateKey) => {
    setSelectedTemplate(template);
    setSavedId(null); setMessage('');
  };

  const create = () => {
    if (!comparison || !generated || !body.trim() || saved) return;
    const report = saveReport({
      title: generated.heading, body, template: selectedTemplate, format, period: comparison.current.period,
      isSample: isSampleFacility || Boolean(comparison.current.isSample || comparison.previous?.isSample),
      invoice: comparison.current,
    });
    setSavedId(report.id);
    setMessage('Rapor kaydedildi.');
  };

  const copy = async () => {
    if (!body) return;
    try {
      await navigator.clipboard.writeText(body);
      setMessage('Rapor kopyalandı.');
    } catch {
      setMessage('Kopyalanamadı. Metni seçerek kopyalayabilirsin.');
    }
  };

  return <main className="flex w-full min-w-0 max-w-7xl flex-1 flex-col gap-5 p-4 md:p-8">
    <header className="no-print">
      <h1 className="font-headline text-3xl font-bold tracking-tight sm:text-4xl">Raporlar</h1>
      <p className="mt-1 text-sm text-on-surface-variant">{settings.facilityName} · Fatura verisinden rapor oluştur.</p>
    </header>

    <section aria-labelledby="report-templates" className="no-print">
      <h2 id="report-templates" className="mb-2 font-headline text-lg font-semibold">Rapor Şablonları</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{templateKeys.map(key => {
        const Icon = icons[key];
        return <button type="button" key={key} aria-pressed={selectedTemplate === key && !saved}
          onClick={() => chooseTemplate(key)} className={panel + ' text-left hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary-container/55 focus-visible:outline-2 focus-visible:outline-primary'}>
          <span className="mb-3 grid size-9 place-items-center rounded-lg bg-primary-container text-primary"><Icon size={17} aria-hidden="true" /></span>
          <strong className="block text-sm">{templates[key].label}</strong>
          <span className="mt-1 block text-xs text-on-surface-variant">{templates[key].description}</span>
        </button>;
      })}</div>
    </section>

    <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] print:block">
      <section aria-labelledby="quick-report" className={panel + ' no-print'}>
        <h2 id="quick-report" className="font-headline text-lg font-semibold">Hızlı Rapor Oluştur</h2>
        {invoices.length === 0 ? <p className="mt-2 text-sm text-on-surface-variant">Rapor oluşturmak için bu tesise bir fatura ekle.</p> :
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="grid min-w-0 flex-1 basis-44 gap-1 text-sm">Fatura dönemi
              <select aria-label="Fatura dönemi" value={selectedInvoiceId} className={control + ' w-full truncate bg-white'} onChange={event => {
                setSelectedInvoiceId(event.target.value); setSavedId(null); setMessage('');
              }}>
                {[...invoices].reverse().map(invoice => (
                  <option key={invoice.id} value={invoice.id}>{invoice.period}</option>
                ))}
              </select>
            </label>
            {saved ? <button type="button" className={control} onClick={() => { setSavedId(null); setDrafts({}); setMessage(''); }}>Yeni taslak</button>
              : <button type="button" className={action} onClick={create} disabled={!body.trim()}>Rapor oluştur</button>}
          </div>}
        {comparison && !saved && <>
          <div role="group" aria-label="Rapor biçimi" className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setFormat('summary')} aria-pressed={format === 'summary'}
              className={control + ' aria-pressed:bg-primary-container aria-pressed:text-on-primary-container'}>Özet</button>
            <button type="button" onClick={() => setFormat('detailed')} aria-pressed={format === 'detailed'}
              className={control + ' aria-pressed:bg-primary-container aria-pressed:text-on-primary-container'}>Detaylı rapor</button>
          </div>
          <p className="mt-2 text-xs text-on-surface-variant">
            {comparison.previous ? 'Karşılaştırma: ' + comparison.previous.period + ' → ' + comparison.current.period : 'Bu fatura için karşılaştırılabilir dönem yok.'}
          </p>
        </>}
        {heading && <label className="mt-3 grid gap-2 text-sm font-semibold">
          {saved ? 'Kaydedilen rapor' : 'Rapor taslağı'} · {heading}
          <textarea rows={12} aria-label={saved ? 'Kaydedilen rapor metni' : 'Düzenlenebilir rapor taslağı'} value={body} readOnly={Boolean(saved)}
            onChange={event => setDrafts(previous => ({ ...previous, [draftKey]: event.target.value }))}
            className="w-full rounded-lg border border-outline-variant bg-surface p-3 text-sm font-normal focus-visible:outline-2 focus-visible:outline-primary" />
        </label>}
        {body && <div className="mt-3 flex flex-wrap items-center gap-2">
          <button className={control} type="button" onClick={copy}>Kopyala</button>
          <button className={control} type="button" onClick={() => window.print()}>PDF / Yazdır</button>
          <button className={control} type="button" onClick={() => downloadTextReport(heading || 'voltshield-rapor', body)}>Raporu İndir (.txt)</button>
          {invoices.length > 0 && (
            <button className={control} type="button" onClick={() => downloadInvoicesXlsx(invoices, facilities)}>Faturaları Excel İndir (.xlsx)</button>
          )}
        </div>}
        {message && <p role="status" className="mt-2 text-sm text-on-surface-variant">{message}</p>}
      </section>

      <section aria-labelledby="loss-preview" className={panel + ' no-print'}>
        <h2 id="loss-preview" className="font-headline text-lg font-semibold">Kayıp Kaynakları Önizlemesi</h2>
        {preview ? <>
          <p className="mt-1 text-sm text-on-surface-variant">{preview.current.period}</p>
          <p className="mt-2 text-sm">{describeReactiveFee(preview)}</p>
          <Suspense fallback={<p role="status" className="my-4 text-sm">Dağılım yükleniyor…</p>}><Donut invoice={preview.current} /></Suspense>
        </> : <p className="mt-2 text-sm text-on-surface-variant">{saved ? 'Bu rapor için grafik kaydı yok.' : 'Önizleme için fatura seç.'}</p>}
      </section>
    </div>

    {body && <pre className="hidden whitespace-pre-wrap break-words print:block">{body}</pre>}

    <section aria-labelledby="recent-reports" className={panel + ' no-print'}>
      <h2 id="recent-reports" className="font-headline text-lg font-semibold">Son Oluşturulan Raporlar</h2>
      {reports.length === 0 ? <p className="mt-2 text-sm text-on-surface-variant">Bu tesiste kayıtlı rapor yok.</p>
        : <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Rapor geçmişi tablosu">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm">
            <thead className="bg-surface-container-low text-xs text-on-surface-variant">
              <tr>{['Rapor', 'Biçim', 'Dönem', 'Oluşturma', 'Kaynak'].map(text => <th key={text} scope="col" className="p-2">{text}</th>)}</tr>
            </thead>
            <tbody>{reports.map(report => <tr key={report.id} className="border-t border-outline-variant">
              <th scope="row" className="p-2"><button type="button" aria-pressed={savedId === report.id}
                onClick={() => { setSavedId(report.id); setMessage('Kaydedilen rapor açıldı.'); }}
                className="min-h-10 text-left font-semibold text-primary hover:underline">{report.title}</button></th>
              <td className="p-2">{report.format === 'detailed' ? 'Detaylı' : report.format === 'summary' ? 'Özet' : '—'}</td>
              <td className="p-2">{report.period}</td><td className="p-2">{dateFormat.format(new Date(report.createdAt))}</td>
              <td className="p-2">{report.isSample ? 'Sentetik veri' : 'Kullanıcı verisi'}</td>
            </tr>)}</tbody>
          </table>
        </div>}
    </section>
  </main>;
}
