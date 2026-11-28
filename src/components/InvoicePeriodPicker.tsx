import type { InvoiceRecord } from '../types/voltshield';

export function InvoicePeriodPicker({ invoices, selectedId, onSelect }: {
  invoices: InvoiceRecord[]; selectedId: string; onSelect: (id: string) => void;
}) {
  if (!selectedId) return null;
  return <label className="grid w-full max-w-xs gap-1 text-xs font-semibold text-on-surface-variant sm:w-56">
    Seçili fatura
    <select aria-label="Seçili fatura" value={selectedId} onChange={event => onSelect(event.target.value)}
      className="min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-2 text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-primary">
      {invoices.map(invoice => <option key={invoice.id} value={invoice.id}>{invoice.period}</option>)}
    </select>
  </label>;
}
