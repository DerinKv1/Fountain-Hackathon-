import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useVoltShield } from '../context/VoltShieldContext';
import { getInvoiceHistory } from '../utils/invoiceHistory';
import { EmptyDataState } from './EmptyDataState';
import { InvoicePeriodPicker } from './InvoicePeriodPicker';

const KpiCard = lazy(async () => ({ default: (await import('./InvoiceKpiCard')).InvoiceKpiCard }));
const BillChange = lazy(async () => ({ default: (await import('./BillChange')).BillChange }));
const HistoryPanel = lazy(async () => ({ default: (await import('./InvoiceHistoryPanel')).InvoiceHistoryPanel }));
const FacilityComparison = lazy(async () => ({ default: (await import('./FacilityComparison')).FacilityComparison }));
const metrics = ['tutar', 'kwh', 'gunluk', 'reaktif'] as const;
const panel = 'min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5';
const loading = <p role="status" className="text-sm text-on-surface-variant">Yükleniyor…</p>;

export function BugunView() {
  const { comparison, visibleInvoices, setSelectedInvoiceId } = useVoltShield();
  const selected = comparison?.current;
  const history = useMemo(() => getInvoiceHistory(visibleInvoices, selected?.id ?? ''), [visibleInvoices, selected?.id]);
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return <main className="flex w-full min-w-0 max-w-7xl flex-1 flex-col gap-5 p-4 md:p-8">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <h1 className="font-headline text-3xl font-bold tracking-tight sm:text-4xl">Enerji Panosu</h1>
      <InvoicePeriodPicker invoices={history.table} selectedId={selected?.id ?? ''} onSelect={setSelectedInvoiceId} />
    </header>
    {comparison && selected ? <>
      <section aria-label="Fatura göstergeleri" className="grid min-w-0 auto-rows-fr grid-cols-2 gap-3 xl:grid-cols-4">
        <Suspense fallback={<div className="col-span-full">{loading}</div>}>
          {metrics.map(metric => <KpiCard key={metric + selected.id} metric={metric}
            timeline={history.timeline} selected={selected} previous={comparison.previous} />)}
        </Suspense>
      </section>
      <div className={panel}>
        <Suspense fallback={loading}><BillChange comparison={comparison} timeline={history.timeline} onSelect={setSelectedInvoiceId} /></Suspense>
      </div>
      <div className={panel}>
        <Suspense fallback={loading}><HistoryPanel history={history} selectedId={selected.id} onSelect={setSelectedInvoiceId} /></Suspense>
      </div>
    </> : <EmptyDataState />}
    <div className={panel}>
      <Suspense fallback={loading}><FacilityComparison /></Suspense>
    </div>
  </main>;
}
