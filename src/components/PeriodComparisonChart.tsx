import { useState } from 'react';
import { useReducedMotion } from 'motion/react';
import type { MetricKey, PeriodComparison } from '../types/voltshield';
import { formatIntTR } from '../utils/calculations';
import { getPeriodChartData } from '../utils/periodChart';
import { Bar } from './charts/bar';
import { BarChart } from './charts/bar-chart';
import { BarXAxis } from './charts/bar-x-axis';
import { Grid } from './charts/grid';
import { ChartTooltip } from './charts/tooltip';
import { YAxis } from './charts/y-axis';

interface PeriodComparisonChartProps {
  comparison: PeriodComparison;
  metric: MetricKey;
  compact?: boolean;
}

export function PeriodComparisonChart({ comparison, metric, compact = false }: PeriodComparisonChartProps) {
  const reduceMotion = useReducedMotion();
  const [selectedSeries, setSelectedSeries] = useState<'previous' | 'current'>('current');
  const { rows, unit } = getPeriodChartData(comparison, metric);
  const inspected = rows.find((row) => row.series === selectedSeries) ?? rows[rows.length - 1];
  const formatValue = (value: number) => `${formatIntTR(value)} ${unit}`;
  const readingDaysFor = (row: (typeof rows)[number]) =>
    (row.series === 'previous' ? comparison.previous : comparison.current)?.readingDays;

  return (
    <div className="min-w-0" data-period-comparison-chart>
      <BarChart
        data={rows.map(({ period, value }) => ({ period, value }))}
        xDataKey="period"
        aspectRatio="auto"
        className={compact ? 'h-36 sm:h-40' : 'h-52 sm:h-60'}
        margin={{ top: 12, right: 10, bottom: 32, left: 52 }}
        barGap={0.55}
        animationDuration={reduceMotion ? 0 : 420}
      >
        <Grid horizontal numTicksRows={compact ? 3 : 4} fadeHorizontal={false} />
        <Bar
          dataKey="value"
          fill={metric === 'reaktif' ? 'var(--chart-4)' : 'var(--chart-line-primary)'}
          lineCap={5}
          animate={!reduceMotion}
          minBarHeight={4}
          fadedOpacity={reduceMotion ? 1 : 0.7}
        />
        <YAxis numTicks={4} formatValue={formatIntTR} />
        <BarXAxis showAllLabels />
        <ChartTooltip
          showDatePill={false}
          showDots={false}
          damping={reduceMotion ? 0 : 20}
          exit={!reduceMotion}
          content={({ index }) => {
            const row = rows[index];
            return row ? (
              <p className="text-xs">
                {row.period} · {readingDaysFor(row)} gün · <strong>{formatValue(row.value)}</strong>
              </p>
            ) : null;
          }}
        />
      </BarChart>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Grafikteki dönem değerleri">
        {rows.map((row) => (
          <button
            key={row.series}
            type="button"
            aria-pressed={inspected.series === row.series}
            className="min-h-11 rounded-md border border-outline-variant px-2.5 py-1.5 text-left text-xs text-on-surface aria-pressed:border-primary aria-pressed:bg-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            onClick={() => setSelectedSeries(row.series)}
          >
            {row.period} · <strong className="tabular-nums">{formatValue(row.value)}</strong>
          </button>
        ))}
      </div>
      <p role="status" className="mt-2 text-xs text-on-surface-variant">
        {inspected.period} · {readingDaysFor(inspected)} gün · {formatValue(inspected.value)}
      </p>
    </div>
  );
}
