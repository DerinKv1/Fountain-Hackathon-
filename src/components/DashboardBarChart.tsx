import { useReducedMotion } from 'motion/react';
import { formatDecimalTR } from '../utils/calculations';
import { Bar } from './charts/bar';
import { BarChart } from './charts/bar-chart';
import { BarXAxis } from './charts/bar-x-axis';
import { useChartStable } from './charts/chart-context';
import { Grid } from './charts/grid';
import { ChartTooltip } from './charts/tooltip';
import { YAxis } from './charts/y-axis';

export type DashboardBarRow = { id: string; category: string; label: string; primary?: number; secondary?: number };

const axisNumber = new Intl.NumberFormat('tr-TR', { notation: 'compact', maximumFractionDigits: 1 });
const periodLabel = new Intl.DateTimeFormat('tr-TR', { month: 'short', year: '2-digit', timeZone: 'UTC' });
export const chartNumber = (value: number) => formatDecimalTR(value, Number.isInteger(value) ? 0 : 2);
export const chartPeriod = (date: Date) => periodLabel.format(date);
export const viewButton = 'min-h-10 whitespace-nowrap rounded-lg px-3 text-sm font-semibold text-on-surface-variant aria-pressed:bg-primary-container aria-pressed:text-on-primary-container focus-visible:outline-2 focus-visible:outline-primary';

function SelectableColumns({ rows, selectedId, onSelect }: {
  rows: DashboardBarRow[]; selectedId: string; onSelect: (id: string) => void;
}) {
  const { barScale, innerHeight } = useChartStable();
  if (!barScale) return null;
  const width = barScale.step();
  return <g>{rows.map(row => {
    const center = (barScale(row.category) ?? 0) + barScale.bandwidth() / 2;
    return <rect key={row.id} data-chart-category={row.category}
      x={center - width / 2} y={0} width={width} height={innerHeight}
      fill={selectedId === row.id ? 'var(--color-primary)' : 'transparent'}
      fillOpacity={selectedId === row.id ? 0.065 : 1}
      aria-hidden="true" className="cursor-pointer" onClick={() => onSelect(row.id)} />;
  })}</g>;
}

export function DashboardBarChart({ rows, selectedId, unit, primary, secondary, missing, onSelect, compact = false }: {
  rows: DashboardBarRow[]; selectedId?: string; unit: string; primary: string; secondary?: string;
  missing?: string; onSelect?: (id: string) => void; compact?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  return <>
    {!compact && <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-on-surface-variant">
      <span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="size-2 rounded-sm bg-[var(--chart-1)]" />{primary} ({unit})</span>
      {secondary && <span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="size-2 rounded-sm bg-[var(--chart-4)]" />{secondary} ({unit})</span>}
    </div>}
    <div className="w-full overflow-x-auto rounded focus-visible:outline-2 focus-visible:outline-primary" role="region" aria-label={primary + ' grafiği'} tabIndex={0}>
      <div style={{ minWidth: Math.max(compact ? 218 : 280, 64 + rows.length * 47) }}>
        <BarChart data={rows} xDataKey="category" aspectRatio="auto" className={compact ? 'h-36' : 'h-52 sm:h-64'}
          margin={{ top: 10, right: 14, bottom: 28, left: 58 }} barGap={0.32}
          animationDuration={reduceMotion ? 0 : 380}>
          <Grid horizontal numTicksRows={4} highlightRowValues={[0]} fadeHorizontal={false} />
          <Bar dataKey="primary" fill="var(--chart-1)" lineCap={3} animate={!reduceMotion} />
          {secondary && <Bar dataKey="secondary" fill="var(--chart-4)" lineCap={3} animate={!reduceMotion} />}
          {onSelect && <SelectableColumns rows={rows} selectedId={selectedId ?? ''} onSelect={onSelect} />}
          <YAxis orientation="left" numTicks={4} formatValue={value => axisNumber.format(value)} />
          <BarXAxis showAllLabels />
          <ChartTooltip showDatePill={false} showDots={false} exit={!reduceMotion} content={({ index }) => {
            const row = rows[index];
            if (!row) return null;
            return <div className="space-y-1 text-xs">
              <strong>{row.label}</strong>
              {row.primary === undefined ? <p>{missing}</p> : <>
                <p>{primary}: {chartNumber(row.primary)} {unit}</p>
                {secondary && row.secondary !== undefined && <p>{secondary}: {chartNumber(row.secondary)} {unit}</p>}
              </>}
            </div>;
          }} />
        </BarChart>
      </div>
    </div>
  </>;
}
