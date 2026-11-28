import { lazy, Suspense, useId } from 'react';
import type { MetricKey, PeriodComparison } from '../types/voltshield';

const PeriodComparisonChart = lazy(() =>
  import('./PeriodComparisonChart').then(({ PeriodComparisonChart }) => ({
    default: PeriodComparisonChart,
  })),
);

interface InvoiceInsightProps {
  title: string;
  text: string;
  chart?: { comparison: PeriodComparison; metric: MetricKey };
  className?: string;
}

export function InvoiceInsight({ title, text, chart, className = '' }: InvoiceInsightProps) {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className={`min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5 ${className}`}
    >
      <h2 id={headingId} className="font-headline text-base font-semibold text-on-surface">
        {title}
      </h2>
      <p className="mt-1 text-sm text-on-surface-variant">{text}</p>
      {chart && (
        <div className="mt-3">
          <Suspense fallback={<p role="status" className="min-h-36 text-sm text-on-surface-variant">Grafik yükleniyor…</p>}>
            <PeriodComparisonChart
              key={`${chart.metric}:${chart.comparison.previous?.id ?? ''}:${chart.comparison.current.id}`}
              comparison={chart.comparison}
              metric={chart.metric}
              compact
            />
          </Suspense>
        </div>
      )}
    </section>
  );
}
