import { useState } from 'react';
import { useReducedMotion } from 'motion/react';
import type { MetricKey } from '../types/voltshield';
import { getInvoiceHistory, invoiceMetrics, parseInvoiceMonth } from '../utils/invoiceHistory';
import { chartNumber, chartPeriod, DashboardBarChart, viewButton } from './DashboardBarChart';
import { LineSparkline } from './charts/sparkline';

type HistoryMetric = Exclude<MetricKey, 'gunluk'>;
const metrics: HistoryMetric[] = ['tutar', 'reaktif', 'kwh'];

export function InvoiceHistoryPanel({ history, selectedId, onSelect }: {
  history: ReturnType<typeof getInvoiceHistory>;
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const [metric, setMetric] = useState<HistoryMetric>('tutar');
  const reduced = useReducedMotion();
  const config = invoiceMetrics[metric];
  const rows = history.timeline.map(({ date, invoice }) => ({
    id: invoice.id, category: chartPeriod(date), label: invoice.period, primary: config.read(invoice),
  }));
  return <section aria-labelledby="invoice-history">
    <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
      <h2 id="invoice-history" className="font-headline text-xl font-semibold">Fatura geçmişi</h2>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs font-semibold">Trend metriği
          <select className="min-h-10 rounded-lg border border-outline-variant px-2 text-sm" value={metric} onChange={event => setMetric(event.target.value as HistoryMetric)}>
            {metrics.map(key => <option key={key} value={key}>{invoiceMetrics[key].label}</option>)}
          </select>
        </label>
        <div role="group" aria-label="Geçmiş görünümü" className="flex rounded-lg bg-surface-container-low p-1">
          <button type="button" className={viewButton} aria-pressed={view === 'chart'} onClick={() => setView('chart')}>Grafik</button>
          <button type="button" className={viewButton} aria-pressed={view === 'table'} onClick={() => setView('table')}>Tablo</button>
        </div>
      </div>
    </div>
    {view === 'chart'
      ? rows.length ? <DashboardBarChart rows={rows} selectedId={selectedId} unit={config.unit} primary={config.label} missing="Fatura yok" onSelect={onSelect} />
        : <p className="text-sm text-on-surface-variant">Grafik için tarihli bir fatura gerekli. Kayıtları tabloda inceleyebilirsin.</p>
      : <div className="overflow-x-auto rounded-lg border border-outline-variant focus-visible:outline-2 focus-visible:outline-primary" role="region" aria-label="Fatura geçmişi tablosu" tabIndex={0}>
        <table className="w-full min-w-[680px] text-sm tabular-nums">
          <thead className="bg-surface-container-low text-xs text-on-surface-variant"><tr>
            {['Dönem', 'Okuma günü', 'Toplam kWh', 'kWh/gün', 'Toplam TL', 'Reaktif TL', 'Trend · ' + config.label].map((label, index) =>
              <th key={label} scope="col" className={'whitespace-nowrap p-2 ' + (index ? 'text-right' : 'text-left')}>{label}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-outline-variant">{history.table.map(invoice => {
            const month = parseInvoiceMonth(invoice.period);
            const trend = month === null ? [] : [...history.timeline.filter(row => row.date.getTime() < month).slice(-5).map(row => row.invoice), invoice]
              .map(item => ({ value: config.read(item) }));
            return <tr key={invoice.id} className={selectedId === invoice.id ? 'bg-primary-container/30' : undefined}>
              <th scope="row" className="p-2 text-left">
                <button type="button" aria-pressed={selectedId === invoice.id} className={viewButton} onClick={() => onSelect(invoice.id)}>{invoice.period}</button>
              </th>
              {[invoice.readingDays, invoice.totalKwh, invoiceMetrics.gunluk.read(invoice), invoice.totalAmount, invoice.reactiveFee]
                .map((value, index) => <td key={index} className="p-2 text-right">{chartNumber(value)}</td>)}
              <td className="p-2 text-right">
                {trend.length < 2 ? '—' : <div className="ml-auto w-fit" role="img"
                  aria-label={trend.map(point => chartNumber(point.value) + ' ' + config.unit).join(' → ')}>
                  <span aria-hidden="true" className="block">
                    <LineSparkline data={trend} dataKey="value" width={92} height={24} strokeWidth={1.5}
                      color={metric === 'reaktif' ? 'var(--chart-4)' : 'var(--chart-1)'} interactive={false} animate={!reduced} />
                  </span>
                </div>}
              </td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
    {view === 'chart' && history.undatedCount > 0 && <p className="mt-2 text-xs text-on-surface-variant">Ayı okunamayan {history.undatedCount} kayıt tabloda yer alıyor.</p>}
  </section>;
}
