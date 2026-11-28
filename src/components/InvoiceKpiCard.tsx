import { useMemo, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import type { InvoiceRecord, MetricKey } from '../types/voltshield';
import { formatIntTR, formatSignedIntTR } from '../utils/calculations';
import { getInvoiceHistory, invoiceMetrics } from '../utils/invoiceHistory';
import { AreaSparkline, BarSparkline, LineSparkline, useSparklineHover } from './charts/sparkline';

interface Point {
  id: string;
  period: string;
  value: number;
  isSample?: boolean;
}

interface InvoiceKpiCardProps {
  metric: MetricKey;
  timeline: ReturnType<typeof getInvoiceHistory>['timeline'];
  selected: InvoiceRecord;
  previous: InvoiceRecord | null;
}

export function InvoiceKpiCard({ metric, timeline, selected, previous }: InvoiceKpiCardProps) {
  const reduceMotion = useReducedMotion();
  const { label, unit, read } = invoiceMetrics[metric];
  const points = useMemo(() => timeline.map(({ invoice }) => ({
    id: invoice.id,
    period: invoice.period,
    value: read(invoice),
    isSample: invoice.isSample,
  })), [read, timeline]);
  const hover = useSparklineHover<Point>();
  const [inspection, setInspection] = useState<number | null>(null);
  const activeIndex = hover.index ?? inspection;
  const inspected = activeIndex === null ? undefined : points[activeIndex];
  const selectedIndex = points.findIndex(point => point.id === selected.id);
  const sliderIndex = inspected && activeIndex !== null ? activeIndex : Math.max(0, selectedIndex);
  const shown = inspected?.value ?? read(selected);
  const sliderPoint = points[sliderIndex];
  const sparklineProps = {
    ...hover.sparklineProps,
    hoverIndex: inspected ? activeIndex : null,
    data: points,
    dataKey: 'value' as const,
    height: 44,
    padding: 4,
    color: metric === 'reaktif' ? 'var(--chart-4)' : 'var(--chart-line-primary)',
    animate: !reduceMotion,
    hoverTransition: !reduceMotion,
    dataTransitionDuration: 0,
  };

  return (
    <article className="min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5">
      <h2 className="text-xs font-semibold text-on-surface-variant sm:text-sm">{label}</h2>
      <p className="mt-1 break-words font-headline text-xl font-bold tracking-tight text-on-surface tabular-nums sm:text-3xl">
        {formatIntTR(shown)} <span className="text-xs font-semibold tracking-normal sm:text-sm">{unit}</span>
      </p>
      <p className="mt-1 min-h-4 text-xs text-on-surface-variant">
        {inspected ? inspected.period
          : previous ? formatSignedIntTR(read(selected) - read(previous), unit) + ' · dönem farkı' : 'Seçili fatura'}
      </p>
      {points.length >= 2 && (
        <div className="relative mt-2 rounded focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary" data-kpi-sparkline
          onPointerDown={event => {
            if (event.pointerType === 'mouse') return;
            const { left, width } = event.currentTarget.getBoundingClientRect();
            const ratio = (event.clientX - left) / width;
            const index = metric === 'reaktif' ? Math.floor(ratio * points.length) : Math.round(ratio * (points.length - 1));
            setInspection(Math.min(points.length - 1, Math.max(0, index)));
          }}
          onPointerLeave={event => { if (event.pointerType === 'mouse') setInspection(null); }}>
          <div aria-hidden="true" className="overflow-hidden">
            {metric === 'reaktif' ? <BarSparkline {...sparklineProps} barRadius={2} />
              : metric === 'gunluk' ? <LineSparkline {...sparklineProps} curve="linear" endDot />
                : <AreaSparkline {...sparklineProps} curve="linear" fill="gradient" fillOpacity={0.28} endDot />}
          </div>
          <input type="range" min={0} max={points.length - 1} step={1} value={sliderIndex}
            aria-label={label + ' dönemlerini incele'}
            aria-valuetext={sliderPoint ? sliderPoint.period + ' · ' + formatIntTR(sliderPoint.value) + ' ' + unit : undefined}
            className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
            onChange={event => {
              hover.sparklineProps.onHoverChange(null, null);
              setInspection(Number(event.target.value));
            }}
            onBlur={() => setInspection(null)} />
        </div>
      )}
    </article>
  );
}
