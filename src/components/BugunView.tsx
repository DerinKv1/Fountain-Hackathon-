import React from 'react';
import { ArrowRight } from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import {
  formatIntTR,
  formatSignedIntTR,
  formatSignedPercentTR,
} from '../utils/calculations';
import { EmptyDataState } from './EmptyDataState';
import { InvoiceInsight } from './InvoiceInsight';
import { describePeriodMetric, describeReactiveFee } from '../utils/invoiceInsights';

export function BugunView() {
  const {
    comparison,
    setActiveTab,
    navigateToFinding,
    navigateToReport,
  } = useVoltShield();

  if (!comparison) {
    return (
      <main className="flex-1 p-4 md:p-8 max-w-6xl w-full flex flex-col gap-8">
        <section className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] font-bold leading-[34px] tracking-[-0.25px] text-on-surface">
            Bugün
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Son fatura ve öncelikli kontrol.
          </p>
        </section>
        <EmptyDataState />
      </main>
    );
  }

  const { current, previous } = comparison;
  const prevShort = previous ? previous.period.split(' ')[0] : null;

  const amountBadgeText =
    comparison.amountPct !== null
      ? formatSignedPercentTR(comparison.amountPct)
      : 'İlk kayıt';
  const amountBadgeClass =
    comparison.amountDiff !== null && comparison.amountDiff > 0
      ? 'bg-error-container text-on-error-container'
      : comparison.amountDiff !== null && comparison.amountDiff < 0
      ? 'bg-success-container text-on-success-container'
      : 'bg-surface-container text-on-surface-variant';

  const kwhBadgeText =
    comparison.kwhPct !== null ? formatSignedPercentTR(comparison.kwhPct) : 'İlk kayıt';

  const dailyBadgeText =
    comparison.dailyKwhPct !== null
      ? formatSignedPercentTR(comparison.dailyKwhPct)
      : 'İlk kayıt';
  const dailyBadgeClass =
    comparison.dailyKwhDiff !== null && comparison.dailyKwhDiff < 0
      ? 'bg-success-container text-on-success-container'
      : comparison.dailyKwhDiff !== null && comparison.dailyKwhDiff > 0
      ? 'bg-warning-container text-on-warning-container'
      : 'bg-surface-container text-on-surface-variant';

  const reactiveBadgeText =
    current.reactiveFee > 0
      ? previous && previous.reactiveFee === 0
        ? 'Yeni kalem'
        : comparison.reactivePct !== null
        ? formatSignedPercentTR(comparison.reactivePct)
        : 'Fatura içi'
      : 'Yok';
  const reactiveBadgeClass =
    current.reactiveFee > 0
      ? 'bg-warning-container text-on-warning-container'
      : 'bg-success-container text-on-success-container';

  const isDailyDownTotalUp =
    comparison.dailyKwhDiff !== null &&
    comparison.dailyKwhDiff < 0 &&
    comparison.amountDiff !== null &&
    comparison.amountDiff > 0;

  const mainFindingTitle = isDailyDownTotalUp ? 'Günlük tüketim düştü, fatura arttı' : 'Günlük tüketim';

  return (
    <main className="flex-1 p-4 md:p-8 max-w-6xl w-full flex flex-col gap-8">
      {/* Sayfa Başlığı */}
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-[28px] font-bold leading-[34px] tracking-[-0.25px] text-on-surface">
          Bugün
        </h1>
        <p className="font-body text-[14px] text-on-surface-variant">
          {previous ? previous.period + " → " + current.period : current.period}
        </p>
      </section>

      {/* Dört KPI Kartı */}
      <section
        aria-label="Temel dönem metrikleri"
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch"
      >
        {/* KPI 1: Toplam Fatura */}
        <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col justify-between gap-2 h-full">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-[14px] font-semibold text-on-surface-variant">
              Toplam fatura
            </h2>
            <span
              className={`font-label text-[12px] font-semibold px-2 py-0.5 rounded-[6px] tabular-nums whitespace-nowrap shrink-0 ${amountBadgeClass}`}
            >
              {amountBadgeText}
            </span>
          </header>
          <p className="font-headline text-[32px] xl:text-[36px] font-bold leading-[42px] tracking-[-0.5px] text-on-surface tabular-nums">
            {formatIntTR(current.totalAmount)} TL
          </p>
          <p className="font-body text-[12px] text-on-surface-variant tabular-nums">
            {previous
              ? `${prevShort}: ${formatIntTR(previous.totalAmount)} TL (${formatSignedIntTR(comparison.amountDiff ?? 0, 'TL')})`
              : `${current.readingDays} günlük fatura tutarı`}
          </p>
        </article>

        {/* KPI 2: Toplam Tüketim */}
        <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col justify-between gap-2 h-full">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-[14px] font-semibold text-on-surface-variant">
              Toplam tüketim
            </h2>
            <span className="font-label text-[12px] font-semibold px-2 py-0.5 rounded-[6px] bg-surface-container text-on-surface-variant tabular-nums whitespace-nowrap shrink-0">
              {kwhBadgeText}
            </span>
          </header>
          <p className="font-headline text-[32px] xl:text-[36px] font-bold leading-[42px] tracking-[-0.5px] text-on-surface tabular-nums">
            {formatIntTR(current.totalKwh)} kWh
          </p>
          <p className="font-body text-[12px] text-on-surface-variant tabular-nums">
            {previous
              ? `${prevShort}: ${formatIntTR(previous.totalKwh)} kWh (${formatSignedIntTR(comparison.kwhDiff ?? 0, 'kWh')})`
              : `${current.readingDays} günlük aktif tüketim`}
          </p>
        </article>

        {/* KPI 3: Günlük Ortalama */}
        <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col justify-between gap-2 h-full">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-[14px] font-semibold text-on-surface-variant">
              Günlük ortalama
            </h2>
            <span
              className={`font-label text-[12px] font-semibold px-2 py-0.5 rounded-[6px] tabular-nums whitespace-nowrap shrink-0 ${dailyBadgeClass}`}
            >
              {dailyBadgeText}
            </span>
          </header>
          <p className="font-headline text-[32px] xl:text-[36px] font-bold leading-[42px] tracking-[-0.5px] text-on-surface tabular-nums">
            {formatIntTR(comparison.currentDailyKwh)} kWh
          </p>
          <p className="font-body text-[12px] text-on-surface-variant tabular-nums">
            {previous
              ? `${prevShort}: ${formatIntTR(comparison.previousDailyKwh ?? 0)} kWh (${formatSignedIntTR(comparison.dailyKwhDiff ?? 0, 'kWh/gün')})`
              : `Gün başına ortalama kullanım`}
          </p>
        </article>

        {/* KPI 4: Reaktif Bedel */}
        <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col justify-between gap-2 h-full">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-[14px] font-semibold text-on-surface-variant">
              Reaktif bedel
            </h2>
            <span
              className={`font-label text-[12px] font-semibold px-2 py-0.5 rounded-[6px] tabular-nums whitespace-nowrap shrink-0 ${reactiveBadgeClass}`}
            >
              {reactiveBadgeText}
            </span>
          </header>
          <p className="font-headline text-[32px] xl:text-[36px] font-bold leading-[42px] tracking-[-0.5px] text-on-surface tabular-nums">
            {formatIntTR(current.reactiveFee)} TL
          </p>
          <p className="font-body text-[12px] text-on-surface-variant tabular-nums">
            {previous
              ? `${prevShort}: ${formatIntTR(previous.reactiveFee)} TL (${formatIntTR(current.totalAmount)} TL içinde)`
              : `${formatIntTR(current.totalAmount)} TL fatura içinde`}
          </p>
        </article>
      </section>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <InvoiceInsight title={mainFindingTitle} text={describePeriodMetric(comparison, 'gunluk')}
          chart={{ comparison, metric: 'gunluk' }} className="lg:col-span-2" />
        <section className="min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
          <h2 className="font-headline text-base font-semibold">Öncelikli kontrol</h2>
          <p className="mt-1 text-sm text-on-surface-variant">{describeReactiveFee(comparison)}</p>
          <p className="mt-2 text-sm text-on-surface-variant">
            {current.reactiveFee > 0 ? 'Sayaç kayıtlarını ve kompanzasyon panosunu teknik ekiple incele.' : 'Dönemleri günlük tüketim üzerinden karşılaştır.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
            <button type="button" onClick={() => navigateToFinding('reaktif')} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline">Bulguyu incele <ArrowRight className="size-4" aria-hidden="true" /></button>
            <button type="button" onClick={() => setActiveTab('analiz')} className="min-h-11 text-sm font-semibold text-primary hover:underline">Dönemi analiz et</button>
            <button type="button" onClick={() => navigateToReport('teknik')} className="min-h-11 text-sm font-semibold text-primary hover:underline">Rapor hazırla</button>
          </div>
        </section>
      </div>
    </main>
  );
}
