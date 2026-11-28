import { curveLinear } from 'd3-shape';
import { useReducedMotion } from 'motion/react';
import type { MetricKey } from '../types/voltshield';
import { formatIntTR } from '../utils/calculations';
import { getInvoiceHistory, invoiceMetrics } from '../utils/invoiceHistory';
import { Grid } from './charts/grid';
import { Line } from './charts/line';
import { LineBackdrop } from './charts/line-backdrop';
import { LineChart } from './charts/line-chart';
import { ChartTooltip } from './charts/tooltip';
import { XAxis } from './charts/x-axis';
import { YAxis } from './charts/y-axis';

type Timeline = ReturnType<typeof getInvoiceHistory>['timeline'];

export function InvoiceTrendChart({
  timeline, metric, selectedId, area = false, showValues = true, compact = false,
}: { timeline: Timeline; metric: MetricKey; selectedId: string; area?: boolean; showValues?: boolean; compact?: boolean }) {
  const reduceMotion = useReducedMotion();
  const config = invoiceMetrics[metric];
  const points = timeline.map(({ date, invoice }) => ({
    date,
    value: config.read(invoice),
  }));
  return (
    <div data-invoice-trend={area ? 'area' : 'line'}>
      <LineChart data={points} aspectRatio="auto" className={compact ? 'h-44 sm:h-48' : 'h-52 sm:h-64'}
        margin={{ top: 12, right: 20, bottom: 30, left: 55 }}
        animationDuration={reduceMotion ? 0 : 420} yDomainTween={!reduceMotion}>
        <Grid horizontal numTicksRows={4} fadeHorizontal={false} />
        {area && <LineBackdrop dataKey="value" side="below" curve={curveLinear} animate={!reduceMotion} />}
        <Line dataKey="value" curve={curveLinear} stroke={metric === 'reaktif' ? 'var(--chart-4)' : 'var(--chart-line-primary)'}
          strokeWidth={2.5} showMarkers animate={!reduceMotion} />
        <YAxis numTicks={4} formatValue={formatIntTR} />
        <XAxis numTicks={Math.min(timeline.length, 6)} labels={timeline.map(point => point.monthLabel)} />
        <ChartTooltip showDatePill={false} damping={reduceMotion ? 0 : 20} exit={!reduceMotion}
          content={({ index, point }) => {
            const invoice = timeline[index]?.invoice;
            return invoice ? <p className="text-xs">
              {invoice.period} · {invoice.readingDays} gün · <strong>{formatIntTR(Number(point.value))} {config.unit}</strong>
            </p> : null;
          }} />
      </LineChart>
      {showValues && <details className="mt-2">
        <summary className="w-fit cursor-pointer text-sm font-semibold text-primary">Dönem değerleri</summary>
        <ul className="mt-2 grid gap-x-3 gap-y-1 text-xs text-on-surface-variant sm:grid-cols-2">
          {timeline.map(({ invoice }) => (
            <li key={invoice.id} className="flex items-baseline justify-between gap-2" aria-current={invoice.id === selectedId ? 'true' : undefined}>
              <span>{invoice.period}</span>
              <span className="shrink-0 tabular-nums">{formatIntTR(config.read(invoice))} {config.unit}</span>
            </li>
          ))}
        </ul>
      </details>}
    </div>
  );
}
