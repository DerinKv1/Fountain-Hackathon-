import { useReducedMotion } from 'motion/react';
import type { PeriodComparison } from '../types/voltshield';
import { formatIntTR, formatSignedDecimalTR, formatSignedIntTR } from '../utils/calculations';
import { getInvoiceHistory } from '../utils/invoiceHistory';
import { getAdjacentInvoiceComparison, getBillChange } from '../utils/operations';
import { Bar } from './charts/bar';
import { BarChart } from './charts/bar-chart';
import { BarXAxis } from './charts/bar-x-axis';
import { Grid } from './charts/grid';
import { ChartTooltip } from './charts/tooltip';
import { YAxis } from './charts/y-axis';

const amount = (value: number) => formatSignedDecimalTR(value, Number.isInteger(value) ? 0 : 2, 'TL');

export function BillChange({ comparison, timeline, onSelect }: {
  comparison: PeriodComparison;
  timeline: ReturnType<typeof getInvoiceHistory>['timeline'];
  onSelect: (id: string) => void;
}) {
  const current = comparison.current;
  const index = timeline.findIndex(row => row.invoice.id === current.id);
  return <div className="flex min-w-0 flex-col gap-5">
    {timeline.length > 0 && <div className="overflow-x-auto rounded-lg border border-outline-variant focus-visible:outline-2 focus-visible:outline-primary" role="region" aria-label="Aylık fatura farkları" tabIndex={0}>
      <table className="w-full min-w-[520px] text-sm tabular-nums">
        <thead className="bg-surface-container-low text-xs text-on-surface-variant"><tr>
          <th scope="col" className="p-2 text-left">Fatura ayı</th>
          <th scope="col" className="p-2 text-right">Toplam fark</th>
          <th scope="col" className="p-2 text-right">Reaktif bedel farkı</th>
          <th scope="col" className="p-2 text-right">Diğer tutar farkı</th>
        </tr></thead>
        <tbody className="divide-y divide-outline-variant">{timeline.map(({ invoice }, position) => {
          const change = getBillChange(getAdjacentInvoiceComparison(invoice, timeline[position - 1]?.invoice));
          return <tr key={invoice.id} className={invoice.id === current.id ? 'bg-primary-container/30' : undefined}>
            <th scope="row" className="p-1 text-left">
              <button type="button" aria-pressed={invoice.id === current.id} onClick={() => onSelect(invoice.id)}
                className="min-h-10 px-2 text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary">{invoice.period}</button>
            </th>
            {change ? [change.total, change.reactive, change.other].map((value, cell) => <td key={cell} className="p-2 text-right">{amount(value)}</td>)
              : <td colSpan={3} className="p-2 text-right text-xs text-on-surface-variant">Önceki takvim ayı yok</td>}
          </tr>;
        })}</tbody>
      </table>
    </div>}
    <BillChangeDetail comparison={getAdjacentInvoiceComparison(current, timeline[index - 1]?.invoice)} />
  </div>;
}

function BillChangeDetail({ comparison }: { comparison: PeriodComparison }) {
  const reduced = useReducedMotion();
  const delta = getBillChange(comparison);
  if (!delta) return <p className="text-sm text-on-surface-variant">Farkı görmek için karşılaştırılabilir bir dönem gerekli.</p>;
  const rows = [
    { category: 'Reaktif bedel', value: delta.reactive },
    { category: 'Diğer tutar', value: delta.other },
  ];
  return <>
    <div className="mb-3 flex flex-wrap gap-2 text-sm">
      <strong className="rounded-full bg-primary-container px-3 py-1 text-on-primary-container">{amount(delta.total)} toplam fark</strong>
      <span className="self-center text-on-surface-variant">{comparison.previous?.period} → {comparison.current.period}</span>
    </div>
    <div aria-hidden="true" data-bill-change-chart>
      <BarChart data={rows} xDataKey="category" aspectRatio="auto" className="h-36"
        margin={{ top: 10, right: 10, bottom: 22, left: 48 }} animationDuration={reduced ? 0 : 400} barGap={0.54}>
        <Grid horizontal numTicksRows={3} fadeHorizontal={false} />
        <Bar dataKey="value" fill="var(--chart-2)" animate={!reduced} lineCap={3} />
        <YAxis numTicks={3} formatValue={formatIntTR} />
        <BarXAxis showAllLabels />
        <ChartTooltip showDatePill={false} showDots={false} exit={!reduced} content={({ index }) =>
          rows[index] ? <p className="text-xs">{rows[index].category} · {amount(rows[index].value)}</p> : null} />
      </BarChart>
    </div>
    <dl className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
      {[...rows.map(row => [row.category, amount(row.value)]),
        ['Okuma süresi', formatSignedIntTR(comparison.daysDiff ?? 0, 'gün')],
        ['Günlük tüketim', formatSignedIntTR(comparison.dailyKwhDiff ?? 0, 'kWh/gün')]].map(([label, value]) =>
        <div key={label} className="rounded-lg bg-surface-container-low p-2">
          <dt className="text-xs text-on-surface-variant">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd>
        </div>)}
    </dl>
  </>;
}
