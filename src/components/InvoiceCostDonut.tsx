import { useReducedMotion } from 'motion/react';
import type { InvoiceRecord } from '../types/voltshield';
import { formatDecimalTR, formatIntTR } from '../utils/calculations';
import { getInvoiceSplit } from '../utils/invoiceHistory';
import { PieChart } from './charts/pie-chart';
import { PieSlice } from './charts/pie-slice';

export function InvoiceCostDonut({ invoice }: { invoice: InvoiceRecord }) {
  const reduceMotion = useReducedMotion();
  const split = getInvoiceSplit(invoice);
  if (!split) return <p className="mt-2 text-sm text-on-surface-variant">
    {invoice.totalAmount <= 0 ? 'Payı hesaplamak için pozitif fatura tutarı gerekli.' : 'Reaktif bedel ve toplam fatura tutarını kontrol et.'}
  </p>;

  const parts = [
    { label: 'Reaktif bedel', value: split.reactive, color: 'var(--chart-4)' },
    { label: 'Diğer fatura tutarı', value: split.remaining, color: 'var(--color-primary-container)' },
  ];
  const slices = parts.filter(part => part.value > 0);
  return <>
    <div className="relative mx-auto my-2 grid size-[148px] place-items-center" aria-hidden="true" data-invoice-donut>
      <PieChart data={slices} size={148} innerRadius={53} padAngle={0.025} cornerRadius={2} hoverOffset={4}>
        {slices.map((part, index) => <PieSlice key={part.label} index={index} animate={!reduceMotion} hoverEffect={reduceMotion ? 'none' : 'grow'} />)}
      </PieChart>
      <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
        <strong className="text-2xl tracking-tight text-on-surface tabular-nums">%{formatDecimalTR(split.percent, 1)}</strong>
        <span className="text-xs text-on-surface-variant">Reaktif pay</span>
      </div>
    </div>
    <dl className="mt-1 space-y-2 text-sm">
      {parts.map(part => <div key={part.label} className="flex items-center justify-between gap-2">
        <dt className="flex items-center gap-2"><span className="size-2.5 shrink-0 rounded-sm" style={{ background: part.color }} aria-hidden="true" />{part.label}</dt>
        <dd className="shrink-0 font-semibold tabular-nums">{formatIntTR(part.value)} TL</dd>
      </div>)}
      <div className="sr-only"><dt>Reaktif pay</dt><dd>%{formatDecimalTR(split.percent, 1)}</dd></div>
    </dl>
  </>;
}
