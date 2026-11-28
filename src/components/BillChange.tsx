import type { PeriodComparison } from '../types/voltshield';
import { formatSignedDecimalTR } from '../utils/calculations';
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
    <h2 id="bill-change-title" className="font-headline text-xl font-semibold">Aylık fark</h2>
    <p className="mb-4 mt-1 text-sm text-on-surface-variant">Değişim, bir önceki takvim ayının faturasına göre hesaplanır.</p>
    {rows.some(row => row.primary !== undefined) && <DashboardBarChart rows={rows} selectedId={current.id}
      unit="TL" primary="Reaktif bedel farkı" secondary="Diğer tutar farkı" missing="Önceki takvim ayı yok" onSelect={onSelect} />}
    <div className="mt-3 rounded-lg border border-outline-variant bg-surface-container-low p-3" aria-live="polite">
      {delta ? <>
        <dl className="flex flex-wrap items-baseline gap-x-5 gap-y-2 text-sm tabular-nums">
          <div><dt className="sr-only">Karşılaştırılan aylar</dt><dd className="text-on-surface-variant">{adjacent.previous?.period} → {current.period}</dd></div>
          {([
            ['Net fark', delta.total], ['Reaktif bedel', delta.reactive], ['Diğer tutar', delta.other],
          ] as const).map(([label, value]) => <div key={label} className="inline-flex items-baseline gap-1.5">
            <dt className="text-on-surface-variant">{label}</dt><dd className="whitespace-nowrap font-semibold">{amount(value)}</dd>
          </div>)}
        </dl>
      </> : <p className="text-sm text-on-surface-variant">{current.period} için bir önceki takvim ayının faturası yok.</p>}
    </div>
  </section>;
}
