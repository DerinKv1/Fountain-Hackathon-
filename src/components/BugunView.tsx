import { lazy, Suspense, useMemo, useState } from 'react';
import { ArrowRight, CalendarClock } from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import type { MetricKey } from '../types/voltshield';
import { formatIntTR } from '../utils/calculations';
import { getInvoiceHistory, invoiceMetrics } from '../utils/invoiceHistory';
import { describePeriodMetric } from '../utils/invoiceInsights';
import { EmptyDataState } from './EmptyDataState';
import { FacilityComparison } from './FacilityComparison';

const Trend = lazy(async () => ({ default: (await import('./InvoiceTrendChart')).InvoiceTrendChart }));
const KpiCard = lazy(async () => ({ default: (await import('./InvoiceKpiCard')).InvoiceKpiCard }));
const BillChange = lazy(async () => ({ default: (await import('./BillChange')).BillChange }));
const Donut = lazy(async () => ({ default: (await import('./InvoiceCostDonut')).InvoiceCostDonut }));
const PeriodChart = lazy(async () => ({ default: (await import('./PeriodComparisonChart')).PeriodComparisonChart }));
const summaryKeys = ['tutar', 'kwh', 'gunluk', 'reaktif'] as const;
const trendKeys = ['tutar', 'reaktif', 'gunluk', 'kwh'] as const;
const panel = 'min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5';
const link = 'inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary';

export function BugunView() {
  const { comparison, visibleInvoices, setSelectedInvoiceId, setActiveTab, navigateToFinding, navigateToReport, navigateToTask } = useVoltShield();
  const [metric, setMetric] = useState<MetricKey>('tutar');
  const selected = comparison?.current;
  const history = useMemo(() => getInvoiceHistory(visibleInvoices, selected?.id ?? ''), [visibleInvoices, selected?.id]);
  if (!comparison || !selected) return (
    <main className="flex w-full min-w-0 max-w-7xl flex-1 flex-col gap-5 p-4 md:p-8">
      <h1 className="font-headline text-3xl font-bold tracking-tight text-on-surface">Enerji Panosu</h1>
      <EmptyDataState />
      <FacilityComparison />
    </main>
  );

  const timeline = history.timeline;
  const { previous } = comparison;
  const period = comparison;
  const showTrend = timeline.length >= 3;
  const dailyAndBillDiffer = period.dailyKwhDiff !== null && period.dailyKwhDiff < 0
    && period.amountDiff !== null && period.amountDiff > 0;

  return (
    <main className="flex w-full min-w-0 max-w-7xl flex-1 flex-col gap-4 p-4 md:p-8">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-2">
        <div className="min-w-0">
          <h1 className="font-headline text-3xl font-bold tracking-tight text-on-surface sm:text-4xl">Enerji Panosu</h1>
          <p className="mt-1 text-sm text-on-surface-variant">
            {dailyAndBillDiffer ? 'Günlük tüketim düştü, toplam fatura arttı.' : describePeriodMetric(period, 'gunluk')}
          </p>
        </div>
        <button type="button" onClick={() => setActiveTab('gorevler')} className={link}>
          <CalendarClock size={17} aria-hidden="true" /> Sabah Enerji Kontrolü
        </button>
        <label className="flex w-full max-w-xs flex-col gap-1 text-xs font-semibold text-on-surface-variant sm:w-56">
          Seçili fatura
          <select value={selected.id} onChange={event => setSelectedInvoiceId(event.target.value)}
            className="min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-2 text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-primary">
            {history.table.map(invoice => <option key={invoice.id} value={invoice.id}>{invoice.period}</option>)}
          </select>
        </label>
      </header>

      <section aria-label="Fatura göstergeleri" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Suspense fallback={<p role="status" className="col-span-full min-h-36 text-sm text-on-surface-variant">Fatura göstergeleri yükleniyor…</p>}>
          {summaryKeys.map(key => (
            <KpiCard key={key + selected.id} metric={key} timeline={timeline} selected={selected} previous={previous} />
          ))}
        </Suspense>
      </section>

      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className={panel} aria-labelledby="energy-series">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 id="energy-series" className="font-headline text-lg font-semibold">{showTrend ? 'Enerji trendi' : 'Dönem karşılaştırması'}</h2>
              <p className="text-xs text-on-surface-variant">
                {invoiceMetrics[metric].label} · {invoiceMetrics[metric].unit}
              </p>
            </div>
            <div role="group" aria-label="Grafik metriği" className="flex flex-wrap gap-1 rounded-lg bg-surface-container-low p-1">
              {trendKeys.map(key => <button type="button" key={key} aria-pressed={key === metric} onClick={() => setMetric(key)}
                className="min-h-9 rounded-md px-2.5 text-sm font-semibold text-on-surface-variant aria-pressed:bg-surface-container-lowest aria-pressed:text-primary focus-visible:outline-2 focus-visible:outline-primary">
                {invoiceMetrics[key].label}
              </button>)}
            </div>
          </div>
          <Suspense fallback={<p role="status" className="min-h-52 text-sm text-on-surface-variant">Grafik yükleniyor…</p>}>
            {showTrend ? <Trend timeline={timeline} metric={metric} selectedId={selected.id} area />
              : <PeriodChart key={metric + selected.id} comparison={period} metric={metric} />}
          </Suspense>
          <p className="mt-3 border-t border-outline-variant pt-3 text-sm text-on-surface-variant">{describePeriodMetric(period, metric)}</p>
          {!showTrend && <p className="mt-1 text-xs text-on-surface-variant">Trend için üç farklı tarihli fatura gerekli.</p>}
          {history.undatedCount > 0 && <p className="mt-1 text-xs text-on-surface-variant">{history.undatedCount} kaydın ayı okunamadı. Kayıtlar fatura tablosunda.</p>}
          {history.duplicateCount > 0 && <p className="mt-1 text-xs text-on-surface-variant">Trend her ay için bir fatura gösterir. Tüm kayıtlar tabloda.</p>}
          <button type="button" onClick={() => setActiveTab('analiz')} className={link}>
            Analiz &amp; Trendler <ArrowRight size={15} aria-hidden="true" />
          </button>
        </section>

        <aside className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <section className={panel} aria-labelledby="invoice-distribution">
            <h2 id="invoice-distribution" className="font-headline text-lg font-semibold">Fatura dağılımı</h2>
            <Suspense fallback={<p role="status" className="min-h-36 text-sm text-on-surface-variant">Dağılım yükleniyor…</p>}>
              <Donut invoice={selected} />
            </Suspense>
          </section>
          <section className="min-w-0 rounded-xl border border-outline-variant bg-warning-container/35 p-4 sm:p-5">
            <h2 className="font-headline text-lg font-semibold">Öncelikli kontrol</h2>
            <p className="mt-1 text-sm text-on-surface-variant">
              {selected.reactiveFee > 0 ? 'Sayaç kayıtlarını ve kompanzasyon panosunu teknik ekiple incele.' : 'Dönemleri günlük tüketim üzerinden karşılaştır.'}
            </p>
            <div className="mt-1 flex flex-wrap gap-x-4">
              <button type="button" className={link} onClick={() => navigateToFinding(selected.reactiveFee > 0 ? 'reaktif' : 'okuma')}>Bulguyu aç</button>
              <button type="button" className={link} onClick={() => navigateToTask(selected.reactiveFee > 0 ? 'reaktif' : 'okuma')}>Kontrol görevi oluştur</button>
              <button type="button" className={link} onClick={() => navigateToReport(selected.reactiveFee > 0 ? 'teknik' : 'yonetici', selected.id)}>Rapor hazırla</button>
            </div>
          </section>
        </aside>
      </div>

      <section className={panel} aria-labelledby="bill-change-title">
        <h2 id="bill-change-title" className="mb-3 font-headline text-lg font-semibold">Fatura neden değişti?</h2>
        <p className="mb-3 text-sm text-on-surface-variant">Her ayın farkı, bir önceki takvim ayının faturasıyla hesaplanır.</p>
        <Suspense fallback={<p role="status" className="text-sm">Fatura farkı yükleniyor…</p>}>
          <BillChange comparison={period} timeline={timeline} onSelect={setSelectedInvoiceId} />
        </Suspense>
      </section>
      <FacilityComparison />

      <section className={panel} aria-labelledby="invoice-history">
        <h2 id="invoice-history" className="mb-3 font-headline text-lg font-semibold">Fatura geçmişi</h2>
        <div className="max-w-full overflow-x-auto focus-visible:outline-2 focus-visible:outline-primary" role="region" aria-label="Fatura geçmişi tablosu" tabIndex={0}>
          <table className="w-full min-w-[640px] border-collapse text-sm tabular-nums">
            <thead className="bg-surface-container-low text-xs text-on-surface-variant">
              <tr>
                {['Dönem', 'Okuma günü', 'Toplam kWh', 'kWh/gün', 'Toplam TL', 'Reaktif TL'].map((label, index) => (
                  <th key={label} scope="col" className={'whitespace-nowrap px-2 py-2 ' + (index === 0 ? 'text-left' : 'text-right')}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {history.table.map(invoice => <tr key={invoice.id} className={invoice.id === selected.id ? 'bg-primary-container/30' : undefined}>
                <th scope="row" className="border-t border-outline-variant px-2 text-left">
                  <button type="button" aria-pressed={invoice.id === selected.id} onClick={() => setSelectedInvoiceId(invoice.id)}
                    className="min-h-11 whitespace-nowrap rounded px-1 text-left font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary">
                    {invoice.period}
                  </button>
                </th>
                {[invoice.readingDays, invoice.totalKwh, invoiceMetrics.gunluk.read(invoice), invoice.totalAmount, invoice.reactiveFee]
                  .map((amount, index) => <td key={index} className="border-t border-outline-variant px-2 text-right">{formatIntTR(amount)}</td>)}
              </tr>)}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
