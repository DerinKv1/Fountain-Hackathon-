import React, { useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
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

const METRIC_TABS: { key: MetricKey; label: string }[] = [
  { key: 'tutar', label: 'Toplam tutar (TL)' },
  { key: 'kwh', label: 'Toplam kWh' },
  { key: 'gunluk', label: 'Günlük kWh' },
  { key: 'reaktif', label: 'Reaktif bedel (TL)' },
];

function computeNiceMax(maxVal: number, minFloor: number): number {
  const raw = Math.max(maxVal, minFloor);
  if (raw <= 150) return Math.ceil(raw / 50) * 50 || 150;
  if (raw <= 500) return Math.ceil(raw / 100) * 100;
  if (raw <= 5000) return Math.ceil(raw / 1000) * 1000;
  return Math.ceil(raw / 5000) * 5000;
}

export function AnalizTrendlerView() {
  const {
    comparison,
    invoices,
    selectedInvoiceId,
    setSelectedInvoiceId,
    navigateToFinding,
  } = useVoltShield();
  const [metric, setMetric] = useState<MetricKey>('tutar');
  const [showAI, setShowAI] = useState(true);

  if (!comparison) {
    return (
      <main className="flex-1 p-4 md:p-8 max-w-6xl w-full flex flex-col gap-8">
        <section className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] font-bold leading-[34px] tracking-[-0.25px] text-on-surface">
            Analiz &amp; Trendler
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Ne değişti? İki fatura dönemi arasındaki mutlak ve yüzdesel farklar.
          </p>
        </section>
        <EmptyDataState />
      </main>
    );
  }

  const { current, previous } = comparison;

  // Compute metric chart config dynamically
  const chartConfig = (() => {
    if (metric === 'tutar') {
      const prevVal = previous?.totalAmount ?? 0;
      const currVal = current.totalAmount;
      const axisMax = computeNiceMax(Math.max(prevVal, currVal), 20000);
      const ticks = [axisMax, axisMax * 0.75, axisMax * 0.5, axisMax * 0.25, 0].map(
        (v) => `${formatIntTR(v)} TL`
      );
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
        ticks,
        axisMax,
        prevVal,
        currVal,
        prevLabel: `${formatIntTR(prevVal)} TL`,
        currLabel: `${formatIntTR(currVal)} TL`,
      };
    }

    if (metric === 'kwh') {
      const prevVal = previous?.totalKwh ?? 0;
      const currVal = current.totalKwh;
      const axisMax = computeNiceMax(Math.max(prevVal, currVal), 5000);
      const ticks = [axisMax, axisMax * 0.75, axisMax * 0.5, axisMax * 0.25, 0].map(
        (v) => `${formatIntTR(v)} kWh`
      );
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
        ticks,
        axisMax,
        prevVal,
        currVal,
        prevLabel: `${formatIntTR(prevVal)} kWh`,
        currLabel: `${formatIntTR(currVal)} kWh`,
      };
    }

    if (metric === 'gunluk') {
      const prevVal = comparison.previousDailyKwh ?? 0;
      const currVal = comparison.currentDailyKwh;
      const axisMax = computeNiceMax(Math.max(prevVal, currVal), 150);
      const ticks = [axisMax, axisMax * 0.75, axisMax * 0.5, axisMax * 0.25, 0].map(
        (v) => `${formatIntTR(v)} kWh`
      );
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
        ticks,
        axisMax,
        prevVal,
        currVal,
        prevLabel: `${formatIntTR(prevVal)} kWh`,
        currLabel: `${formatIntTR(currVal)} kWh`,
      };
    }

    // reaktif
    const prevVal = previous?.reactiveFee ?? 0;
    const currVal = current.reactiveFee;
    const axisMax = computeNiceMax(Math.max(prevVal, currVal), 3000);
    const ticks = [axisMax, axisMax * 0.75, axisMax * 0.5, axisMax * 0.25, 0].map(
      (v) => `${formatIntTR(v)} TL`
    );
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
      ticks,
      axisMax,
      prevVal,
      currVal,
      prevLabel: `${formatIntTR(prevVal)} TL`,
      currLabel: `${formatIntTR(currVal)} TL`,
    };
  })();

  const maxBarPx = 216;
  const prevBarHeight = previous
    ? Math.max(chartConfig.prevVal === 0 ? 4 : 12, Math.round((chartConfig.prevVal / chartConfig.axisMax) * maxBarPx))
    : 0;
  const currBarHeight = Math.max(
    chartConfig.currVal === 0 ? 4 : 12,
    Math.round((chartConfig.currVal / chartConfig.axisMax) * maxBarPx)
  );

  return (
    <main className="flex-1 p-4 md:p-8 max-w-6xl w-full flex flex-col gap-8">
      {/* Başlık ve Karşılaştırılan Dönemler */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] font-bold leading-[34px] tracking-[-0.25px] text-on-surface">
            Analiz &amp; Trendler
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Ne değişti? İki fatura dönemi arasındaki mutlak ve yüzdesel farklar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Karşılaştırılan dönemler:
          </span>
          {invoices.length > 2 ? (
            <select
              aria-label="Karşılaştırılacak dönem"
              value={selectedInvoiceId}
              onChange={(e) => setSelectedInvoiceId(e.target.value)}
              className="font-mono text-[13px] font-medium text-on-surface bg-transparent border-0 p-0 pr-6 focus:ring-0 tabular-nums cursor-pointer"
            >
              {invoices.map((inv, idx) => {
                const prev = idx > 0 ? invoices[idx - 1] : null;
                return (
                  <option key={inv.id} value={inv.id}>
                    {prev
                      ? `${prev.period} (${prev.readingDays} gün) ↔ ${inv.period} (${inv.readingDays} gün)`
                      : `${inv.period} (${inv.readingDays} gün)`}
                  </option>
                );
              })}
            </select>
          ) : (
            <span className="font-mono text-[13px] font-medium text-on-surface tabular-nums">
              {previous
                ? `${previous.period} (${previous.readingDays} gün) ↔ ${current.period} (${current.readingDays} gün)`
                : `${current.period} (${current.readingDays} gün)`}
            </span>
          )}
        </div>
      </section>

      {/* Metrik Seçimi ve AI Açıklama Butonu */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Grafik metriği seçimi"
          className="inline-flex flex-wrap gap-1 p-1 rounded-lg bg-surface-container border border-outline-variant"
        >
          {METRIC_TABS.map((t) => {
            const active = metric === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMetric(t.key)}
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

        <button
          type="button"
          onClick={() => setShowAI((s) => !s)}
          aria-expanded={showAI}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-ai-surface text-on-ai-surface border border-ai-border font-label text-[14px] font-semibold hover:bg-primary-container transition-colors duration-120 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="w-[18px] h-[18px]" aria-hidden="true" />
          <span>AI ile karşılaştırmayı açıkla</span>
        </button>
      </section>

      {/* AI Açıklama Paneli */}
      {showAI && (
        <section className="bg-ai-surface border border-ai-border rounded-xl p-6 flex flex-col gap-4">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-on-ai-surface shrink-0" aria-hidden="true" />
              <h2 className="font-headline text-[16px] font-semibold text-on-ai-surface">
                AI Karşılaştırma Özeti (Hesaplanan rakamlardan üretildi)
              </h2>
            </div>
            <span className="font-label text-[12px] font-semibold px-2 py-0.5 rounded-[6px] bg-surface-container-lowest text-on-ai-surface border border-ai-border whitespace-nowrap">
              Yorum katmanı
            </span>
          </header>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-surface-container-lowest rounded-lg p-4 border border-ai-border flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-ai-surface">
                Olgu
              </span>
              <p className="font-body text-[12px] leading-[18px] text-on-surface">
                {previous
                  ? `Günlük tüketim ${formatIntTR(comparison.previousDailyKwh ?? 0)} kWh’den ${formatIntTR(comparison.currentDailyKwh)} kWh’ye ${
                      (comparison.dailyKwhDiff ?? 0) < 0 ? 'düşerken' : 'değişirken'
                    } (${formatSignedPercentTR(comparison.dailyKwhPct ?? 0)}), fatura tutarı ${formatIntTR(previous.totalAmount)} TL’den ${formatIntTR(current.totalAmount)} TL’ye ${
                      (comparison.amountDiff ?? 0) >= 0 ? 'çıktı' : 'indi'
                    } (${formatSignedIntTR(comparison.amountDiff ?? 0, 'TL')}). Okuma süresi ${formatSignedIntTR(comparison.daysDiff ?? 0, 'gün')} değişti ve ${formatIntTR(current.reactiveFee)} TL reaktif bedel oluştu.`
                  : `${current.period} döneminde ${current.readingDays} günlük okumada toplam ${formatIntTR(current.totalKwh)} kWh tüketim ve ${formatIntTR(current.totalAmount)} TL fatura kaydedildi (${formatIntTR(current.reactiveFee)} TL reaktif bedel).`}
              </p>
            </div>

            <div className="bg-surface-container-lowest rounded-lg p-4 border border-ai-border flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-ai-surface">
                Olası açıklama
              </span>
              <p className="font-body text-[12px] leading-[18px] text-on-surface">
                {previous && (comparison.dailyKwhDiff ?? 0) < 0 && (comparison.daysDiff ?? 0) > 0
                  ? `Toplam kWh artışı günlük yoğunluktan değil, ${current.readingDays} günlük okuma süresinden kaynaklanıyor. Fatura artışının kalan kısmı ise ${
                      current.reactiveFee > 0 ? 'reaktif bedel ve ' : ''
                    }birim maliyet farkıyla ilişkili.`
                  : `Toplam tutar farkı okuma günü sayısı, aktif tüketim hacmi ve fatura içi ${
                      current.reactiveFee > 0 ? 'reaktif bedel kaleminin' : 'birim maliyetin'
                    } birleşiminden kaynaklanmaktadır.`}
              </p>
            </div>

            <div className="bg-surface-container-lowest rounded-lg p-4 border border-ai-border flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-warning">
                Elde eksik olan bilgi
              </span>
              <p className="font-body text-[12px] leading-[18px] text-on-surface">
                Resmî tarife birim fiyatları (aktif/dağıtım/vergi kırılımı), {current.period} vardiya çalışma gün sayısı ve kompanzasyon bakım kayıtları sistemde henüz yok.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Ana Grid: Sol (Grafik + Tablo) ve Sağ (3 Bulgu Kartı) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sol 8 Sütun: Sütun Grafik + Fark Tablosu */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* Sütun Grafik Kartı */}
          <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
            <header className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-headline text-[18px] font-semibold text-on-surface">
                  {chartConfig.title}
                </h2>
                <p className="font-body text-[12px] text-on-surface-variant">
                  {chartConfig.subtitle}
                </p>
              </div>
              <span
                className={`font-label text-[12px] font-semibold px-2.5 py-1 rounded-[6px] tabular-nums whitespace-nowrap shrink-0 ${chartConfig.badgeClass}`}
              >
                {chartConfig.badge}
              </span>
            </header>

            <div className="pt-2 pb-2">
              <div className="flex items-stretch gap-4 h-64">
                {/* Y Ekseni */}
                <div className="flex flex-col justify-between text-right pr-2 border-r border-outline-variant font-mono text-[13px] font-medium text-on-surface-variant tabular-nums w-24 shrink-0">
                  {chartConfig.ticks.map((tick, idx) => (
                    <span key={idx}>{tick}</span>
                  ))}
                </div>

                {/* Sütun Alanı */}
                <div className="flex-1 flex items-end justify-around gap-8 px-6 md:px-10 border-b border-outline-variant relative">
                  <div
                    className="absolute inset-0 flex flex-col justify-between pointer-events-none"
                    aria-hidden="true"
                  >
                    <div className="border-t border-outline-variant/50 w-full" />
                    <div className="border-t border-outline-variant/50 w-full" />
                    <div className="border-t border-outline-variant/50 w-full" />
                    <div className="border-t border-outline-variant/50 w-full" />
                    <div />
                  </div>

                  {previous && (
                    <div className="relative z-10 flex flex-col items-center gap-1.5 w-32">
                      <span className="font-mono text-[13px] font-medium text-on-surface tabular-nums whitespace-nowrap">
                        {chartConfig.prevLabel}
                      </span>
                      <div
                        className="w-16 sm:w-20 bg-secondary rounded-t transition-all duration-200"
                        style={{ height: `${prevBarHeight}px` }}
                      />
                    </div>
                  )}

                  <div className="relative z-10 flex flex-col items-center gap-1.5 w-32">
                    <span className="font-mono text-[13px] font-medium text-on-surface tabular-nums whitespace-nowrap">
                      {chartConfig.currLabel}
                    </span>
                    <div
                      className="w-16 sm:w-20 bg-primary rounded-t transition-all duration-200"
                      style={{ height: `${currBarHeight}px` }}
                    />
                  </div>
                </div>
              </div>

              {/* X Ekseni Etiketleri */}
              <div className="flex items-center gap-4 mt-2">
                <div className="w-24 shrink-0" />
                <div className="flex-1 flex justify-around px-6 md:px-10">
                  {previous && (
                    <span className="font-label text-[12px] font-semibold text-on-surface-variant text-center w-32">
                      {previous.period} ({previous.readingDays} gün)
                    </span>
                  )}
                  <span className="font-label text-[12px] font-semibold text-on-surface text-center w-32">
                    {current.period} ({current.readingDays} gün)
                  </span>
                </div>
              </div>
            </div>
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
                TL/kWh) toplam tutarın toplam kWh’ye bölünmesiyle elde edilir; resmî tarife fiyatı değildir.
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
            <p className="font-body text-[12px] text-on-surface-variant">
              Toplam kWh değişiminde okuma günü süresi doğrudan etkilidir. Ayrıntıya geç →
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
            <p className="font-body text-[12px] text-on-surface-variant">
              {comparison.dailyKwhDiff !== null && comparison.dailyKwhDiff < 0
                ? 'Günlük bazda tüketim gerilemesine rağmen toplam fatura farklı yönlü olabilir. Ayrıntıya geç →'
                : 'Günlük bazda tüketim yoğunluğu okuma süresine göre normalize edildi. Ayrıntıya geç →'}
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
            <p className="font-body text-[12px] text-on-surface-variant">
              {formatIntTR(current.totalAmount)} TL toplam fatura içinde yer alan doğrulanmış kalem. Ayrıntıya geç →
            </p>
          </button>
        </aside>
      </section>
    </main>
  );
}
