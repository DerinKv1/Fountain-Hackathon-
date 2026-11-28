import type { MetricKey, PeriodComparison } from '../types/voltshield';

interface PeriodChartRow {
  period: string;
  value: number;
  series: 'previous' | 'current';
}

export function getPeriodChartData(
  comparison: PeriodComparison,
  metric: MetricKey,
): { unit: string; rows: PeriodChartRow[] } {
  const { current, previous } = comparison;
  const metrics = {
    tutar: { unit: 'TL', currentValue: current.totalAmount, previousValue: previous?.totalAmount },
    kwh: { unit: 'kWh', currentValue: current.totalKwh, previousValue: previous?.totalKwh },
    gunluk: {
      unit: 'kWh/gün',
      currentValue: comparison.currentDailyKwh,
      previousValue: comparison.previousDailyKwh,
    },
    reaktif: { unit: 'TL', currentValue: current.reactiveFee, previousValue: previous?.reactiveFee },
  };
  const { unit, currentValue, previousValue } = metrics[metric];

  const rows: PeriodChartRow[] = [];
  if (previous && previousValue != null) {
    rows.push({ period: previous.period, value: previousValue, series: 'previous' });
  }
  rows.push({ period: current.period, value: currentValue, series: 'current' });

  return { unit, rows };
}
