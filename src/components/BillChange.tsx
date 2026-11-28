import type { PeriodComparison } from '../types/voltshield';
import { formatSignedDecimalTR, formatSignedIntTR } from '../utils/calculations';
import { getInvoiceHistory } from '../utils/invoiceHistory';
import { getAdjacentInvoiceComparison, getBillChange } from '../utils/operations';
import { chartPeriod, DashboardBarChart } from './DashboardBarChart';

const amount = (value: number) => formatSignedDecimalTR(value, Number.isInteger(value) ? 0 : 2, 'TL');

export function BillChange({ comparison, timeline, onSelect }: {
  comparison: PeriodComparison;
  timeline: ReturnType<typeof getInvoiceHistory>['timeline'];
  onSelect: (id: string) => void;
}) {
  const current = comparison.current;
  const index = timeline.findIndex(row => row.invoice.id === current.id);
  const adjacent = getAdjacentInvoiceComparison(current, timeline[index - 1]?.invoice);
  const delta = getBillChange(adjacent);
  const rows = timeline.map(({ invoice, date }, position) => {
    const change = getBillChange(getAdjacentInvoiceComparison(invoice, timeline[position - 1]?.invoice));
    return { id: invoice.id, category: chartPeriod(date), label: invoice.period, primary: change?.reactive, secondary: change?.other };
  });

  return <section aria-labelledby="bill-change-title">
    <h2 id="bill-change-title" className="font-headline text-xl font-semibold">Fatura neden değişti?</h2>
    <p className="mb-4 mt-1 text-sm text-on-surface-variant">Değişim, bir önceki takvim ayının faturasına göre hesaplanır.</p>
    {rows.some(row => row.primary !== undefined) && <DashboardBarChart rows={rows} selectedId={current.id}
      unit="TL" primary="Reaktif bedel farkı" secondary="Diğer tutar farkı" missing="Önceki takvim ayı yok" onSelect={onSelect} />}
    <div className="mt-3 rounded-lg border border-outline-variant bg-surface-container-low p-3" aria-live="polite">
      {delta ? <>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-on-surface-variant">{adjacent.previous?.period} → {current.period}</span>
          <strong>{amount(delta.total)} net fark</strong>
        </div>
        <dl className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {[
            ['Reaktif bedel farkı', amount(delta.reactive)], ['Diğer tutar farkı', amount(delta.other)],
            ['Okuma süresi farkı', formatSignedIntTR(adjacent.daysDiff ?? 0, 'gün')],
            ['Günlük tüketim farkı', formatSignedIntTR(adjacent.dailyKwhDiff ?? 0, 'kWh/gün')],
          ].map(([label, value]) => <div key={label}><dt className="text-xs text-on-surface-variant">{label}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd></div>)}
        </dl>
      </> : <p className="text-sm text-on-surface-variant">{current.period} için bir önceki takvim ayının faturası yok.</p>}
    </div>
  </section>;
}
