import React, { lazy, Suspense, useId, useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import { MetricKey } from '../types/voltshield';
import {
  formatDecimalTR,
  formatIntTR,
  formatSignedDecimalTR,
  formatSignedIntTR,
  formatSignedPercentTR,
} from '../utils/calculations';
import { EmptyDataState } from './EmptyDataState';
import { InvoiceInsight } from './InvoiceInsight';
import { InvoiceMonthlyAnalysis } from './InvoiceMonthlyAnalysis';
import { describePeriodMetric } from '../utils/invoiceInsights';
import { getInvoiceHistory, invoiceMetrics } from '../utils/invoiceHistory';

const InvoiceTrendChart = lazy(async () => ({ default: (await import('./InvoiceTrendChart')).InvoiceTrendChart }));

const PeriodComparisonChart = lazy(() =>
  import('./PeriodComparisonChart').then(({ PeriodComparisonChart }) => ({
    default: PeriodComparisonChart,
  })),
);

const METRIC_TABS: { key: MetricKey; label: string }[] = [
  { key: 'tutar', label: 'Toplam tutar (TL)' },
  { key: 'kwh', label: 'Toplam kWh' },
  { key: 'gunluk', label: 'Günlük kWh' },
  { key: 'reaktif', label: 'Reaktif bedel (TL)' },
];

export function AnalizTrendlerView() {
  const {
    comparison,
    invoices,
    selectedInvoiceId,
    setSelectedInvoiceId,
    navigateToFinding,
  } = useVoltShield();
  const [metric, setMetric] = useState<MetricKey>('tutar');
  const metricTabId = useId();
  const chartPanelId = useId();
  const history = useMemo(() => getInvoiceHistory(invoices, comparison?.current.id ?? ''), [invoices, comparison?.current.id]);

  if (!comparison) {
    return (
      <main className="flex-1 p-4 md:p-8 max-w-6xl w-full flex flex-col gap-8">
        <section className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] font-bold leading-[34px] tracking-[-0.25px] text-on-surface">
            Analiz &amp; Trendler
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Fatura dönemlerini karşılaştır.
          </p>
        </section>
        <EmptyDataState />
      </main>
    );
  }

  const { current, previous } = comparison;

  const chartConfig = (() => {
    if (metric === 'tutar') {
      const currVal = current.totalAmount;
      const badge =
        previous && comparison.amountDiff !== null && comparison.amountPct !== null
          ? `${formatSignedIntTR(comparison.amountDiff, 'TL')} (${formatSignedPercentTR(comparison.amountPct)})`
          : `${formatIntTR(currVal)} TL`;
      const badgeClass =
        comparison.amountDiff !== null && comparison.amountDiff > 0
          ? 'bg-error-container text-on-error-container'
          : comparison.amountDiff !== null && comparison.amountDiff < 0
          ? 'bg-success-container text-on-success-container'
          : 'bg-surface-container text-on-surface-variant';
      return {
        title: 'Toplam fatura tutarı karşılaştırması (TL)',
        subtitle: 'Eksen birimi: TL — TL ve kWh değerleri ayrı eksenlerde tutulur.',
        badge,
        badgeClass,
      };
    }

    if (metric === 'kwh') {
      const currVal = current.totalKwh;
      const badge =
        previous && comparison.kwhDiff !== null && comparison.kwhPct !== null
          ? `${formatSignedIntTR(comparison.kwhDiff, 'kWh')} (${formatSignedPercentTR(comparison.kwhPct)})`
          : `${formatIntTR(currVal)} kWh`;
      return {
        title: 'Toplam aktif tüketim karşılaştırması (kWh)',
        subtitle: previous
          ? `Eksen birimi: kWh — Okuma süresi ${previous.readingDays} günden ${current.readingDays} güne ${
              current.readingDays > previous.readingDays ? 'çıktı' : 'değişti'
            }.`
          : 'Eksen birimi: kWh — Toplam aktif tüketim.',
        badge,
        badgeClass: 'bg-surface-container text-on-surface-variant',
      };
    }

    if (metric === 'gunluk') {
      const currVal = comparison.currentDailyKwh;
      const badge =
        previous && comparison.dailyKwhDiff !== null && comparison.dailyKwhPct !== null
          ? `${formatSignedIntTR(comparison.dailyKwhDiff, 'kWh/gün')} (${formatSignedPercentTR(comparison.dailyKwhPct)})`
          : `${formatIntTR(currVal)} kWh/gün`;
      const badgeClass =
        comparison.dailyKwhDiff !== null && comparison.dailyKwhDiff < 0
          ? 'bg-success-container text-on-success-container'
          : comparison.dailyKwhDiff !== null && comparison.dailyKwhDiff > 0
          ? 'bg-warning-container text-on-warning-container'
          : 'bg-surface-container text-on-surface-variant';
      return {
        title: 'Günlük ortalama tüketim karşılaştırması (kWh/gün)',
        subtitle:
          comparison.dailyKwhDiff !== null && comparison.dailyKwhDiff < 0
            ? 'Eksen birimi: kWh/gün — Günlük bazda tüketim geriledi.'
            : 'Eksen birimi: kWh/gün — Okuma gününe göre normalize edilmiş günlük tüketim.',
        badge,
        badgeClass,
      };
    }

    // reaktif
    const currVal = current.reactiveFee;
    const badge = previous
      ? previous.reactiveFee === 0
        ? `${formatSignedIntTR(currVal, 'TL')} (Mutlak fark)`
        : `${formatSignedIntTR(comparison.reactiveDiff ?? 0, 'TL')}`
      : `${formatIntTR(currVal)} TL`;
    return {
      title: 'Reaktif bedel karşılaştırması (TL)',
      subtitle:
        previous && previous.reactiveFee === 0
          ? `Eksen birimi: TL — Önceki değer 0 TL olduğu için mutlak fark (+${formatIntTR(currVal)} TL) gösterilir.`
          : 'Eksen birimi: TL — Fatura içi reaktif bedel tutarı.',
      badge,
      badgeClass:
        currVal > 0
          ? 'bg-warning-container text-on-warning-container'
          : 'bg-success-container text-on-success-container',
    };
  })();

  return (
    <main className="flex-1 p-4 md:p-8 max-w-6xl w-full flex flex-col gap-8">
      {/* Başlık ve Karşılaştırılan Dönemler */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] font-bold leading-[34px] tracking-[-0.25px] text-on-surface">
            Analiz &amp; Trendler
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Fatura dönemlerini karşılaştır.
          </p>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Karşılaştırılan dönemler:
          </span>
          {invoices.length > 2 ? (
            <select
              aria-label="Karşılaştırılacak dönem"
              value={selectedInvoiceId}
              onChange={(e) => setSelectedInvoiceId(e.target.value)}
              className="min-w-0 max-w-full truncate font-mono text-[13px] font-medium text-on-surface bg-transparent border-0 p-0 pr-6 focus:ring-0 tabular-nums cursor-pointer"
            >
              {invoices.map(inv => (
                <option key={inv.id} value={inv.id}>{inv.period} ({inv.readingDays} gün)</option>
              ))}
            </select>
          ) : (
            <span className="min-w-0 break-words font-mono text-[13px] font-medium text-on-surface tabular-nums">
              {previous
                ? `${previous.period} (${previous.readingDays} gün) ↔ ${current.period} (${current.readingDays} gün)`
                : `${current.period} (${current.readingDays} gün)`}
            </span>
          )}
        </div>
      </section>
      {invoices.length > 2 && <p className="-mt-5 text-xs text-on-surface-variant">
        {previous ? previous.period + ' → ' + current.period : 'Seçili fatura için karşılaştırılabilir dönem yok.'}
      </p>}

      {/* Metrik seçimi */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Grafik metriği seçimi"
          className="inline-flex flex-wrap gap-1 p-1 rounded-lg bg-surface-container border border-outline-variant"
        >
          {METRIC_TABS.map((t, index) => {
            const active = metric === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                id={`${metricTabId}-${t.key}`}
                aria-controls={chartPanelId}
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() => setMetric(t.key)}
                onKeyDown={(event) => {
                  const lastTab = METRIC_TABS.length - 1;
                  let next: number;
                  switch (event.key) {
                    case 'ArrowLeft': next = index === 0 ? lastTab : index - 1; break;
                    case 'ArrowRight': next = index === lastTab ? 0 : index + 1; break;
                    case 'Home': next = 0; break;
                    case 'End': next = lastTab; break;
                    default: return;
                  }
                  event.preventDefault();
                  const nextMetric = METRIC_TABS[next].key;
                  setMetric(nextMetric);
                  document.getElementById(`${metricTabId}-${nextMetric}`)?.focus();
                }}
                className={`px-3 py-1.5 rounded-[6px] font-label text-[14px] font-semibold transition-colors duration-120 whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-surface-container-lowest text-on-surface border border-outline-variant'
                    : 'text-on-surface-variant hover:text-on-surface border border-transparent'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

      </section>

      <InvoiceInsight title="Dönem bulgusu" text={describePeriodMetric(comparison, metric)} />

      {metric !== 'tutar' && metric !== 'reaktif' && history.timeline.length >= 3 && (
        <section aria-labelledby="analysis-history-title" className="min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-6">
          <h2 id="analysis-history-title" className="font-headline text-lg font-semibold">{invoiceMetrics[metric].label} geçmişi</h2>
          <p className="text-sm text-on-surface-variant">{invoiceMetrics[metric].unit} · {history.timeline.length} fatura dönemi</p>
          <Suspense fallback={<p role="status" className="min-h-52 text-sm text-on-surface-variant">Grafik yükleniyor…</p>}>
            <InvoiceTrendChart timeline={history.timeline} metric={metric} selectedId={current.id} area />
          </Suspense>
          {history.undatedCount > 0 && <p className="mt-2 text-xs text-on-surface-variant">{history.undatedCount} kaydın ayı okunamadı. Kayıtlar Enerji Panosu’ndaki fatura tablosunda.</p>}
        </section>
      )}

      {/* Ana Grid: Sol (Grafik + Tablo) ve Sağ (3 Bulgu Kartı) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sol 8 Sütun: Sütun Grafik + Fark Tablosu */}
        <div className="lg:col-span-8 flex min-w-0 flex-col gap-6">
          {/* Sütun Grafik Kartı */}
          <article
            id={chartPanelId}
            role="tabpanel"
            aria-labelledby={`${metricTabId}-${metric}`}
            className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex min-w-0 flex-col gap-4"
          >
            <header className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-headline text-[18px] font-semibold text-on-surface">
                  {chartConfig.title}
                </h2>
                <p className="font-body text-[12px] text-on-surface-variant">
                  {metric === 'tutar' || metric === 'reaktif' ? 'Aylık tutarlar ve bir önceki takvim ayına göre farklar.' : chartConfig.subtitle}
                </p>
              </div>
              {metric !== 'tutar' && metric !== 'reaktif' && <span
                className={`font-label text-[12px] font-semibold px-2.5 py-1 rounded-[6px] tabular-nums whitespace-nowrap shrink-0 ${chartConfig.badgeClass}`}
              >
                {chartConfig.badge}
              </span>}
            </header>

            {metric === 'tutar' || metric === 'reaktif'
              ? <InvoiceMonthlyAnalysis timeline={history.timeline} metric={metric} comparison={comparison} onSelect={setSelectedInvoiceId} area={metric === 'tutar'} />
              : <Suspense fallback={<p role="status" className="min-h-52 text-sm text-on-surface-variant sm:min-h-60">Grafik yükleniyor…</p>}>
              <PeriodComparisonChart
                key={`${metric}:${previous?.id ?? ''}:${current.id}`}
                comparison={comparison}
                metric={metric}
              />
            </Suspense>}
          </article>

          {/* Mutlak ve Yüzdesel Fark Tablosu */}
          <div className="bg-surface-container-lowest border border-outline-variant rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[540px]">
              <thead className="bg-surface-container-low border-b border-outline-variant">
                <tr>
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant"
                  >
                    Metrik
                  </th>
                  {previous && (
                    <th
                      scope="col"
                      className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant text-right"
                    >
                      {previous.period}
                    </th>
                  )}
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant text-right"
                  >
                    {current.period}
                  </th>
                  {previous && (
                    <>
                      <th
                        scope="col"
                        className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant text-right"
                      >
                        Mutlak fark
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant text-right"
                      >
                        Yüzdesel fark
                      </th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                <tr>
                  <td className="px-4 py-3 font-body text-[14px] text-on-surface">
                    Toplam fatura
                  </td>
                  {previous && (
                    <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                      {formatIntTR(previous.totalAmount)} TL
                    </td>
                  )}
                  <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                    {formatIntTR(current.totalAmount)} TL
                  </td>
                  {previous && (
                    <>
                      <td
                        className={`px-4 py-3 font-mono text-[13px] font-medium text-right tabular-nums ${
                          (comparison.amountDiff ?? 0) > 0
                            ? 'text-error'
                            : (comparison.amountDiff ?? 0) < 0
                            ? 'text-success'
                            : 'text-on-surface'
                        }`}
                      >
                        {formatSignedIntTR(comparison.amountDiff ?? 0, 'TL')}
                      </td>
                      <td
                        className={`px-4 py-3 font-mono text-[13px] font-medium text-right tabular-nums ${
                          (comparison.amountDiff ?? 0) > 0
                            ? 'text-error'
                            : (comparison.amountDiff ?? 0) < 0
                            ? 'text-success'
                            : 'text-on-surface'
                        }`}
                      >
                        {comparison.amountPct !== null
                          ? formatSignedPercentTR(comparison.amountPct)
                          : '—'}
                      </td>
                    </>
                  )}
                </tr>

                <tr>
                  <td className="px-4 py-3 font-body text-[14px] text-on-surface">
                    Toplam tüketim
                  </td>
                  {previous && (
                    <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                      {formatIntTR(previous.totalKwh)} kWh
                    </td>
                  )}
                  <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                    {formatIntTR(current.totalKwh)} kWh
                  </td>
                  {previous && (
                    <>
                      <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                        {formatSignedIntTR(comparison.kwhDiff ?? 0, 'kWh')}
                      </td>
                      <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                        {comparison.kwhPct !== null
                          ? formatSignedPercentTR(comparison.kwhPct)
                          : '—'}
                      </td>
                    </>
                  )}
                </tr>

                <tr>
                  <td className="px-4 py-3 font-body text-[14px] text-on-surface">
                    Okuma süresi
                  </td>
                  {previous && (
                    <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                      {previous.readingDays} gün
                    </td>
                  )}
                  <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                    {current.readingDays} gün
                  </td>
                  {previous && (
                    <>
                      <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                        {formatSignedIntTR(comparison.daysDiff ?? 0, 'gün')}
                      </td>
                      <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                        {comparison.daysPct !== null
                          ? formatSignedPercentTR(comparison.daysPct)
                          : '—'}
                      </td>
                    </>
                  )}
                </tr>

                <tr>
                  <td className="px-4 py-3 font-body text-[14px] text-on-surface">
                    Günlük ortalama tüketim
                  </td>
                  {previous && (
                    <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                      {formatIntTR(comparison.previousDailyKwh ?? 0)} kWh
                    </td>
                  )}
                  <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                    {formatIntTR(comparison.currentDailyKwh)} kWh
                  </td>
                  {previous && (
                    <>
                      <td
                        className={`px-4 py-3 font-mono text-[13px] font-medium text-right tabular-nums ${
                          (comparison.dailyKwhDiff ?? 0) < 0
                            ? 'text-success'
                            : (comparison.dailyKwhDiff ?? 0) > 0
                            ? 'text-warning'
                            : 'text-on-surface'
                        }`}
                      >
                        {formatSignedIntTR(comparison.dailyKwhDiff ?? 0, 'kWh')}
                      </td>
                      <td
                        className={`px-4 py-3 font-mono text-[13px] font-medium text-right tabular-nums ${
                          (comparison.dailyKwhDiff ?? 0) < 0
                            ? 'text-success'
                            : (comparison.dailyKwhDiff ?? 0) > 0
                            ? 'text-warning'
                            : 'text-on-surface'
                        }`}
                      >
                        {comparison.dailyKwhPct !== null
                          ? formatSignedPercentTR(comparison.dailyKwhPct)
                          : '—'}
                      </td>
                    </>
                  )}
                </tr>

                <tr>
                  <td className="px-4 py-3 font-body text-[14px] text-on-surface">
                    Reaktif bedel (fatura içi)
                  </td>
                  {previous && (
                    <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                      {formatIntTR(previous.reactiveFee)} TL
                    </td>
                  )}
                  <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                    {formatIntTR(current.reactiveFee)} TL
                  </td>
                  {previous && (
                    <>
                      <td
                        className={`px-4 py-3 font-mono text-[13px] font-medium text-right tabular-nums ${
                          (comparison.reactiveDiff ?? 0) > 0
                            ? 'text-warning'
                            : 'text-on-surface'
                        }`}
                      >
                        {formatSignedIntTR(comparison.reactiveDiff ?? 0, 'TL')}
                      </td>
                      <td className="px-4 py-3 font-body text-[12px] text-on-surface-variant text-right tabular-nums">
                        {previous.reactiveFee === 0
                          ? 'Önceki değer 0'
                          : comparison.reactivePct !== null
                          ? formatSignedPercentTR(comparison.reactivePct)
                          : '—'}
                      </td>
                    </>
                  )}
                </tr>

                <tr>
                  <td className="px-4 py-3 font-body text-[14px] text-on-surface">
                    Ortalama fatura maliyeti*
                  </td>
                  {previous && (
                    <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                      {formatDecimalTR(comparison.previousUnitCost ?? 0)} TL/kWh
                    </td>
                  )}
                  <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                    {formatDecimalTR(comparison.currentUnitCost)} TL/kWh
                  </td>
                  {previous && (
                    <>
                      <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                        {formatSignedDecimalTR(
                          comparison.unitCostDiff ?? 0,
                          2,
                          'TL/kWh'
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[13px] font-medium text-on-surface text-right tabular-nums">
                        {comparison.unitCostPct !== null
                          ? formatSignedPercentTR(comparison.unitCostPct)
                          : '—'}
                      </td>
                    </>
                  )}
                </tr>
              </tbody>
            </table>
            <div className="px-4 py-2.5 bg-surface-container-low border-t border-outline-variant">
              <p className="font-body text-[12px] text-on-surface-variant">
                *Ortalama fatura maliyeti (
                {previous
                  ? `${formatDecimalTR(comparison.previousUnitCost ?? 0)} → ${formatDecimalTR(comparison.currentUnitCost)}`
                  : formatDecimalTR(comparison.currentUnitCost)}{' '}
                TL/kWh), toplam tutarın toplam kWh’ye bölünmesiyle hesaplanır.
              </p>
            </div>
          </div>
        </div>

        {/* Sağ 4 Sütun: Üç Kısa Bulgu */}
        <aside className="lg:col-span-4 flex flex-col gap-4">
          <h2 className="font-headline text-[18px] font-semibold text-on-surface">
            Öne çıkan bulgular
          </h2>

          <button
            type="button"
            onClick={() => navigateToFinding('okuma')}
            className="text-left bg-surface-container-lowest border border-outline-variant rounded-xl p-4 flex flex-col gap-1 hover:border-primary transition-colors duration-120 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2 w-full">
              <h3 className="font-headline text-[16px] font-semibold text-on-surface">
                {previous && (comparison.daysDiff ?? 0) > 0
                  ? 'Okuma dönemi uzadı'
                  : 'Okuma süresi farkı'}
              </h3>
              <ArrowRight className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
            </div>
            <p className="font-mono text-[13px] font-medium text-on-surface tabular-nums">
              {previous
                ? `${previous.readingDays} gün → ${current.readingDays} gün (${formatSignedIntTR(comparison.daysDiff ?? 0, 'gün')})`
                : `${current.readingDays} gün`}
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigateToFinding('okuma')}
            className="text-left bg-surface-container-lowest border border-outline-variant rounded-xl p-4 flex flex-col gap-1 hover:border-primary transition-colors duration-120 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2 w-full">
              <h3 className="font-headline text-[16px] font-semibold text-on-surface">
                {comparison.dailyKwhDiff !== null && comparison.dailyKwhDiff < 0
                  ? 'Günlük tüketim düştü'
                  : 'Günlük tüketim seviyesi'}
              </h3>
              <ArrowRight className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
            </div>
            <p
              className={`font-mono text-[13px] font-medium tabular-nums ${
                comparison.dailyKwhDiff !== null && comparison.dailyKwhDiff < 0
                  ? 'text-success'
                  : 'text-on-surface'
              }`}
            >
              {previous
                ? `${formatIntTR(comparison.previousDailyKwh ?? 0)} → ${formatIntTR(comparison.currentDailyKwh)} kWh/gün (${formatSignedPercentTR(comparison.dailyKwhPct ?? 0)})`
                : `${formatIntTR(comparison.currentDailyKwh)} kWh/gün`}
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigateToFinding('reaktif')}
            className="text-left bg-surface-container-lowest border border-outline-variant rounded-xl p-4 flex flex-col gap-1 hover:border-primary transition-colors duration-120 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2 w-full">
              <h3 className="font-headline text-[16px] font-semibold text-on-surface">
                {current.reactiveFee > 0 ? 'Reaktif bedel göründü' : 'Reaktif bedel durumu'}
              </h3>
              <ArrowRight className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
            </div>
            <p
              className={`font-mono text-[13px] font-medium tabular-nums ${
                current.reactiveFee > 0 ? 'text-warning' : 'text-success'
              }`}
            >
              {previous
                ? `${formatIntTR(previous.reactiveFee)} TL → ${formatIntTR(current.reactiveFee)} TL (${formatSignedIntTR(comparison.reactiveDiff ?? 0, 'TL')})`
                : `${formatIntTR(current.reactiveFee)} TL`}
            </p>
          </button>
        </aside>
      </section>
    </main>
  );
}
