import { lazy, Suspense, useState } from 'react';
import type { MetricKey, PeriodComparison } from '../types/voltshield';
import { formatDecimalTR, formatSignedDecimalTR } from '../utils/calculations';
import { getInvoiceHistory, invoiceMetrics } from '../utils/invoiceHistory';
import { getAdjacentInvoiceComparison } from '../utils/operations';

const Trend = lazy(async () => ({ default: (await import('./InvoiceTrendChart')).InvoiceTrendChart }));
const Pair = lazy(async () => ({ default: (await import('./PeriodComparisonChart')).PeriodComparisonChart }));
const modeButton = 'min-h-11 rounded-lg px-3 text-sm font-semibold text-on-surface-variant aria-pressed:bg-primary-container aria-pressed:text-on-primary-container focus-visible:outline-2 focus-visible:outline-primary';

export function InvoiceMonthlyAnalysis({ timeline, metric, comparison, onSelect, area = false }: {
  timeline: ReturnType<typeof getInvoiceHistory>['timeline'];
  metric: Extract<MetricKey, 'tutar' | 'reaktif'>;
  comparison: PeriodComparison;
  onSelect: (id: string) => void;
  area?: boolean;
}) {
  const [mode, setMode] = useState<'all' | 'adjacent'>('all');
  const selected = comparison.current;
  const selectedIndex = timeline.findIndex(row => row.invoice.id === selected.id);
  const adjacent = getAdjacentInvoiceComparison(selected, timeline[selectedIndex - 1]?.invoice);
  const change = metric === 'tutar' ? adjacent.amountDiff : adjacent.reactiveDiff;
  const config = invoiceMetrics[metric];
  const sum = timeline.reduce((total, { invoice }) => total + config.read(invoice), 0);
  const money = (value: number) => formatDecimalTR(value, Number.isInteger(value) ? 0 : 2) + ' TL';
  const monthValue = (value: number) => formatSignedDecimalTR(value, Number.isInteger(value) ? 0 : 2, 'TL');

  return <div className="flex min-w-0 flex-col gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div role="group" aria-label={config.label + ' görünümü'} className="flex flex-wrap gap-1 rounded-xl bg-surface-container-low p-1">
        <button type="button" className={modeButton} aria-pressed={mode === 'all'} onClick={() => setMode('all')}>Tüm aylar</button>
        <button type="button" className={modeButton} aria-pressed={mode === 'adjacent'} onClick={() => setMode('adjacent')}>Ardışık aylar</button>
      </div>
      {mode === 'all' && timeline.length > 0 && <p className="text-sm text-on-surface-variant">
        {timeline.length} ayın toplamı <strong className="text-on-surface tabular-nums">{money(sum)}</strong>
      </p>}
    </div>
    {mode === 'adjacent' && <p role="status" className="text-sm text-on-surface-variant">
      {adjacent.previous && change !== null
        ? <>{adjacent.previous.period} → {selected.period} · <strong className="tabular-nums">{monthValue(change)}</strong></>
        : selected.period + ' için bir önceki takvim ayının faturası bulunmuyor.'}
    </p>}
    <Suspense fallback={<p role="status" className="min-h-52 text-sm">Grafik yükleniyor…</p>}>
      {mode === 'all' && timeline.length > 1
        ? <Trend timeline={timeline} metric={metric} selectedId={selected.id} showValues={false} area={area} />
        : <Pair comparison={mode === 'adjacent' ? adjacent : getAdjacentInvoiceComparison(selected, undefined)} metric={metric} />}
    </Suspense>
    {timeline.length > 0 && <ul aria-label="Aylık tutarlar" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
      {timeline.map(({ invoice }, index) => {
        const row = getAdjacentInvoiceComparison(invoice, timeline[index - 1]?.invoice);
        const delta = metric === 'tutar' ? row.amountDiff : row.reactiveDiff;
        return <li key={invoice.id}>
          <button type="button" onClick={() => onSelect(invoice.id)} aria-pressed={invoice.id === selected.id}
            className="grid min-h-[76px] w-full gap-1 rounded-lg border border-outline-variant px-2.5 py-2 text-left aria-pressed:border-primary aria-pressed:bg-primary-container/45 focus-visible:outline-2 focus-visible:outline-primary">
            <span className="text-xs text-on-surface-variant">{invoice.period}</span>
            <strong className="text-sm tabular-nums">{money(config.read(invoice))}</strong>
            {mode === 'adjacent' && <span className="text-xs text-on-surface-variant">{delta === null ? 'Önceki ay yok' : monthValue(delta)}</span>}
          </button>
        </li>;
      })}
    </ul>}
  </div>;
}
