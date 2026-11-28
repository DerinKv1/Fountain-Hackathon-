import type { MetricKey, PeriodComparison } from '../types/voltshield';
import { formatDecimalTR, formatIntTR } from './calculations';
import { getPeriodChartData } from './periodChart';

export function describePeriodMetric(comparison: PeriodComparison, metric: MetricKey): string {
  const { rows, unit } = getPeriodChartData(comparison, metric);
  const labels: Record<MetricKey, string> = {
    tutar: 'Fatura tutarı',
    kwh: 'Toplam tüketim',
    gunluk: 'Günlük tüketim',
    reaktif: 'Reaktif bedel',
  };
  const label = labels[metric];
  const current = rows[rows.length - 1];
  const previous = rows.length > 1 ? rows[0] : null;
  if (!previous) return `${label} ${formatIntTR(current.value)} ${unit}. Karşılaştırma için ikinci bir fatura ekle.`;

  const difference = Math.round(current.value) - Math.round(previous.value);
  if (difference === 0) return `${label} iki dönemde de ${formatIntTR(current.value)} ${unit}.`;

  const context = metric === 'gunluk' && comparison.daysDiff
    ? ` Okuma süresi ${comparison.previous?.readingDays} → ${comparison.current.readingDays} gün.`
    : '';
  const direction = difference > 0 ? 'arttı' : 'azaldı';
  return `${label} önceki döneme göre ${formatIntTR(Math.abs(difference))} ${unit} ${direction}.${context}`;
}

export function describeReactiveFee(comparison: PeriodComparison): string {
  const { current, reactiveSharePct } = comparison;
  if (current.reactiveFee === 0) return `${current.period} faturasında reaktif bedel 0 TL.`;

  const amount = formatIntTR(current.reactiveFee);
  if (current.totalAmount > 0 && current.reactiveFee <= current.totalAmount) {
    return `${amount} TL reaktif bedel, toplam faturanın %${formatDecimalTR(reactiveSharePct, 1)}’i.`;
  }
  return `${current.period} için ${amount} TL reaktif bedel kaydedildi. Fatura kalemlerini kontrol et.`;
}
