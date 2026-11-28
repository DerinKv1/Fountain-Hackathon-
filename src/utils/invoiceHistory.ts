import type { InvoiceRecord, MetricKey } from '../types/voltshield';
import { computeDailyKwh } from './calculations';

const months = [
  'ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran',
  'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'aralik',
];
const shortMonth = new Intl.DateTimeFormat('tr-TR', { month: 'short', timeZone: 'UTC' });

export function parseInvoiceMonth(period: string): number | null {
  const label = period.trim().toLocaleLowerCase('tr-TR')
    .normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ı', 'i');
  const iso = /^(\d{4})[-/.](\d{1,2})$/.exec(label);
  const reversed = /^(\d{1,2})[-/.](\d{4})$/.exec(label);
  const named = /^([a-z]+)\s+(\d{4})$/.exec(label);
  const year = Number(iso?.[1] ?? reversed?.[2] ?? named?.[2]);
  const month = iso ? Number(iso[2]) : reversed ? Number(reversed[1]) : months.indexOf(named?.[1] ?? '') + 1;
  if (!Number.isInteger(year) || year < 1000 || month < 1 || month > 12) return null;
  return Date.UTC(year, month - 1, 1);
}

export const invoiceMetrics = {
  gunluk: { label: 'Günlük tüketim', unit: 'kWh/gün', read: computeDailyKwh },
  kwh: { label: 'Toplam tüketim', unit: 'kWh', read: (invoice: InvoiceRecord) => invoice.totalKwh },
  tutar: { label: 'Toplam fatura', unit: 'TL', read: (invoice: InvoiceRecord) => invoice.totalAmount },
  reaktif: { label: 'Reaktif bedel', unit: 'TL', read: (invoice: InvoiceRecord) => invoice.reactiveFee },
} satisfies Record<MetricKey, { label: string; unit: string; read: (invoice: InvoiceRecord) => number }>;

export function getInvoiceHistory(invoices: readonly InvoiceRecord[], selectedId: string) {
  const rows = invoices.map(invoice => ({ invoice, month: parseInvoiceMonth(invoice.period) }));
  const dated = new Map<number, InvoiceRecord>();
  for (const { invoice, month } of rows) {
    if (month === null) continue;
    const prior = dated.get(month);
    if (prior?.id === selectedId) continue;
    if (!prior || invoice.id === selectedId || !invoice.isSample) dated.set(month, invoice);
  }
  const timeline = [...dated].sort(([a], [b]) => a - b).map(([month, invoice]) => ({
    date: new Date(month),
    monthLabel: shortMonth.format(month),
    invoice,
  }));
  return {
    timeline,
    table: rows.sort((a, b) => (b.month ?? Number.MIN_SAFE_INTEGER) - (a.month ?? Number.MIN_SAFE_INTEGER)).map(row => row.invoice),
    undatedCount: rows.filter(row => row.month === null).length,
    duplicateCount: rows.filter(row => row.month !== null).length - timeline.length,
  };
}

export function getInvoiceSplit(invoice: InvoiceRecord) {
  const { totalAmount: total, reactiveFee: reactive } = invoice;
  if (!Number.isFinite(total) || !Number.isFinite(reactive) || total <= 0 || reactive < 0 || reactive > total) return null;
  return { reactive, remaining: total - reactive, percent: reactive / total * 100 };
}
