import { lazy, Suspense, useMemo } from 'react';
import { ArrowUpRight, BarChart3, CalendarClock, FileBarChart, PieChart } from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import { getInvoiceHistory } from '../utils/invoiceHistory';
import { describePeriodMetric } from '../utils/invoiceInsights';
import { EmptyDataState } from './EmptyDataState';
import { InvoicePeriodPicker } from './InvoicePeriodPicker';

const KpiCard = lazy(async () => ({ default: (await import('./InvoiceKpiCard')).InvoiceKpiCard }));
const metrics = ['tutar', 'kwh', 'gunluk', 'reaktif'] as const;
const link = 'inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary';

export function GenelBakisView() {
  const { comparison, visibleInvoices, setSelectedInvoiceId, setActiveTab, navigateToFinding, navigateToReport, navigateToTask } = useVoltShield();
  const selected = comparison?.current;
  const history = useMemo(() => getInvoiceHistory(visibleInvoices, selected?.id ?? ''), [visibleInvoices, selected?.id]);
  const finding = selected?.reactiveFee ? 'reaktif' : 'okuma';
  return <main className="flex w-full min-w-0 max-w-7xl flex-1 flex-col gap-5 p-4 md:p-8">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-headline text-3xl font-bold tracking-tight sm:text-4xl">Genel Bakış</h1>
        <button type="button" className={link} onClick={() => setActiveTab('gorevler')}>
          <CalendarClock size={16} aria-hidden="true" /> Sabah Enerji Kontrolü
        </button>
      </div>
      <InvoicePeriodPicker invoices={history.table} selectedId={selected?.id ?? ''} onSelect={setSelectedInvoiceId} />
    </header>
    {comparison && selected ? <>
      <section aria-label="Fatura göstergeleri" className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4">
        <Suspense fallback={<p role="status" className="col-span-full text-sm text-on-surface-variant">Göstergeler yükleniyor…</p>}>
          {metrics.map(metric => <KpiCard key={metric + selected.id} metric={metric} timeline={history.timeline} selected={selected} previous={comparison.previous} />)}
        </Suspense>
      </section>
      <section className="rounded-xl border border-outline-variant bg-warning-container/20 p-4 sm:p-5" aria-labelledby="overview-priority">
        <h2 id="overview-priority" className="font-headline text-lg font-semibold">Öncelikli kontrol</h2>
        <p className="mt-1 text-sm text-on-surface-variant">
          {finding === 'reaktif' ? 'Sayaç kayıtlarını ve kompanzasyon panosunu teknik ekiple incele.' : describePeriodMetric(comparison, 'gunluk')}
        </p>
        <div className="mt-2 flex flex-wrap gap-x-4">
          <button type="button" className={link} onClick={() => navigateToFinding(finding)}>Bulguyu aç</button>
          <button type="button" className={link} onClick={() => navigateToTask(finding)}>Kontrol görevi oluştur</button>
          <button type="button" className={link} onClick={() => navigateToReport(finding === 'reaktif' ? 'teknik' : 'yonetici', selected.id)}>Rapor hazırla</button>
        </div>
      </section>
    </> : <EmptyDataState />}
    <div className="flex flex-wrap gap-x-5" role="group" aria-label="Ayrıntıya git">
      <button type="button" className={link} onClick={() => setActiveTab('bugun')}>
        <FileBarChart size={16} aria-hidden="true" /> Enerji Panosu <ArrowUpRight size={14} aria-hidden="true" />
      </button>
      <button type="button" className={link} onClick={() => setActiveTab('analiz')}>
        <BarChart3 size={16} aria-hidden="true" /> Analiz &amp; Trendler <ArrowUpRight size={14} aria-hidden="true" />
      </button>
      <button type="button" className={link} onClick={() => navigateToFinding('reaktif')}>
        <PieChart size={16} aria-hidden="true" /> Fatura dağılımı <ArrowUpRight size={14} aria-hidden="true" />
      </button>
    </div>
  </main>;
}
