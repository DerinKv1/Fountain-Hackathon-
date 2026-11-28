import { lazy, Suspense, useId, useMemo, useState } from 'react';
import { useVoltShield } from '../context/VoltShieldContext';
import { getInvoiceHistory } from '../utils/invoiceHistory';
import { EmptyDataState } from './EmptyDataState';
import { InvoicePeriodPicker } from './InvoicePeriodPicker';

const BillChange = lazy(async () => ({ default: (await import('./BillChange')).BillChange }));
const HistoryPanel = lazy(async () => ({ default: (await import('./InvoiceHistoryPanel')).InvoiceHistoryPanel }));
const FacilityComparison = lazy(async () => ({ default: (await import('./FacilityComparison')).FacilityComparison }));
const tabs = ['Faturalar', 'Tesisler'] as const;
const panel = 'min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5';
const viewButton = 'min-h-10 rounded-lg px-3 text-sm font-semibold text-on-surface-variant hover:bg-surface-container-low aria-pressed:bg-primary-container aria-pressed:text-on-primary-container focus-visible:outline-2 focus-visible:outline-primary';
const loading = <p role="status" className="text-sm text-on-surface-variant">Yükleniyor…</p>;

export function BugunView() {
  const { comparison, visibleInvoices, setSelectedInvoiceId } = useVoltShield();
  const [tab, setTab] = useState(0);
  const [invoiceView, setInvoiceView] = useState<'change' | 'history'>('change');
  const id = useId();
  const selected = comparison?.current;
  const history = useMemo(() => getInvoiceHistory(visibleInvoices, selected?.id ?? ''), [visibleInvoices, selected?.id]);

  return <main className="flex w-full min-w-0 max-w-7xl flex-1 flex-col gap-4 p-4 md:p-8">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <h1 className="font-headline text-3xl font-bold tracking-tight sm:text-4xl">Enerji Panosu</h1>
      <InvoicePeriodPicker invoices={history.table} selectedId={selected?.id ?? ''} onSelect={setSelectedInvoiceId} />
    </header>
    <div role="tablist" aria-label="Enerji panosu bölümleri" className="flex flex-wrap gap-1 border-b border-outline-variant pb-2">
      {tabs.map((name, index) => <button key={name} type="button" role="tab" id={id + index} aria-selected={tab === index}
        aria-controls={id + '-content'} tabIndex={tab === index ? 0 : -1} onClick={() => setTab(index)}
        onKeyDown={event => {
          const positions = { ArrowLeft: (index + tabs.length - 1) % tabs.length, ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1 };
          if (!(event.key in positions)) return;
          event.preventDefault();
          const next = positions[event.key as keyof typeof positions];
          setTab(next);
          document.getElementById(id + next)?.focus();
        }} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-on-surface-variant hover:bg-surface-container-low aria-selected:bg-primary-container aria-selected:text-on-primary-container focus-visible:outline-2 focus-visible:outline-primary">
        {name}
      </button>)}
    </div>
    <div id={id + '-content'} role="tabpanel" aria-labelledby={id + tab} className="min-w-0">
      {tab === 1 ? <div className={panel}><Suspense fallback={loading}><FacilityComparison /></Suspense></div>
        : !comparison || !selected ? <EmptyDataState /> : <div className={panel}>
          <div role="group" aria-label="Fatura bölümü" className="mb-4 inline-flex flex-wrap gap-1 rounded-lg bg-surface-container-low p-1">
            <button type="button" className={viewButton} aria-pressed={invoiceView === 'change'} onClick={() => setInvoiceView('change')}>Aylık fark</button>
            <button type="button" className={viewButton} aria-pressed={invoiceView === 'history'} onClick={() => setInvoiceView('history')}>Geçmiş</button>
          </div>
          <Suspense fallback={loading}>
            {invoiceView === 'change'
              ? <BillChange comparison={comparison} timeline={history.timeline} onSelect={setSelectedInvoiceId} />
              : <HistoryPanel history={history} selectedId={selected.id} onSelect={setSelectedInvoiceId} />}
          </Suspense>
        </div>}
    </div>
  </main>;
}
