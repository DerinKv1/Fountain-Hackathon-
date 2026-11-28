import React from 'react';
import { ArrowRight, ListChecks } from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import {
  formatDecimalTR,
  formatIntTR,
  formatSignedIntTR,
  formatSignedPercentTR,
} from '../utils/calculations';
import { EmptyDataState } from './EmptyDataState';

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
            İşletme elektrik faturası karar özeti ve öncelikli kontrol önerisi.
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

  const mainFindingTitle = !previous
    ? `${current.period} dönemi fatura özeti`
    : isDailyDownTotalUp
    ? 'Günlük tüketim düştü, toplam fatura arttı'
    : comparison.amountDiff !== null && comparison.amountDiff > 0
    ? 'Toplam fatura tutarı önceki döneme göre arttı'
    : 'Toplam fatura tutarı önceki döneme göre geriledi';

  const mainFindingBody = !previous
    ? `${current.period} döneminde ${current.readingDays} günlük okumada toplam ${formatIntTR(current.totalKwh)} kWh tüketim ve ${formatIntTR(current.totalAmount)} TL fatura kaydedildi.${current.reactiveFee > 0 ? ` Fatura içinde ${formatIntTR(current.reactiveFee)} TL reaktif bedel yer almaktadır.` : ''}`
    : isDailyDownTotalUp
    ? `İşletmenin günlük elektrik kullanımı %${formatDecimalTR(Math.abs(comparison.dailyKwhPct ?? 0), 1)} azaldı; ancak okuma süresinin ${comparison.daysDiff ?? 0} gün uzaması${current.reactiveFee > 0 ? ` ve faturaya eklenen ${formatIntTR(current.reactiveFee)} TL reaktif bedel` : ''} toplam tutarı yükseltti.`
    : `${current.period} faturası (${formatIntTR(current.totalAmount)} TL), ${previous.period} faturasına (${formatIntTR(previous.totalAmount)} TL) kıyasla ${formatSignedIntTR(comparison.amountDiff ?? 0, 'TL')} değişim gösterdi.${current.reactiveFee > 0 ? ` Dönem içinde ${formatIntTR(current.reactiveFee)} TL reaktif bedel yer almaktadır.` : ''}`;

  const needsReview =
    current.reactiveFee > 0 ||
    (comparison.amountDiff !== null && comparison.amountDiff > 0);

  return (
    <main className="flex-1 p-4 md:p-8 max-w-6xl w-full flex flex-col gap-8">
      {/* Sayfa Başlığı */}
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-[28px] font-bold leading-[34px] tracking-[-0.25px] text-on-surface">
          Bugün
        </h1>
        <p className="font-body text-[14px] text-on-surface-variant">
          {previous
            ? `${current.period} elektrik faturasının ${previous.period} ile karşılaştırmalı özeti ve öncelikli kontrol önerisi.`
            : `${current.period} elektrik faturasının dönem özeti ve kontrol önerisi.`}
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

      {/* Ana Bulgu ve Önce Neyi Kontrol Etmeliyim? */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Ana Bulgu Kartı (7 sütun) */}
        <article className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-4">
            <header className="flex items-start justify-between gap-4">
              <div>
                <span className="font-label text-[12px] font-semibold text-primary">
                  Ana bulgu
                </span>
                <h2 className="font-headline text-[22px] font-semibold leading-[28px] tracking-[-0.15px] text-on-surface mt-1 text-balance">
                  {mainFindingTitle}
                </h2>
              </div>
              <span
                className={`font-label text-[12px] font-semibold px-2.5 py-1 rounded-[6px] shrink-0 whitespace-nowrap ${
                  needsReview
                    ? 'bg-warning-container text-on-warning-container'
                    : 'bg-success-container text-on-success-container'
                }`}
              >
                {needsReview ? 'İnceleme gerekli' : 'Normal seyir'}
              </span>
            </header>

            <p className="font-body text-[14px] leading-[21px] text-on-surface-variant">
              {mainFindingBody}
            </p>

            {/* Yan Yana Üç Dayanak */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <div className="bg-surface-container-low rounded-lg p-4 border border-outline-variant flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                  Günlük tüketim
                </span>
                <span className="font-headline text-[16px] font-semibold text-on-surface tabular-nums">
                  {previous
                    ? `${formatIntTR(comparison.previousDailyKwh ?? 0)} → ${formatIntTR(comparison.currentDailyKwh)} kWh`
                    : `${formatIntTR(comparison.currentDailyKwh)} kWh`}
                </span>
                <span
                  className={`font-body text-[12px] tabular-nums ${
                    comparison.dailyKwhDiff !== null && comparison.dailyKwhDiff < 0
                      ? 'text-success'
                      : 'text-on-surface-variant'
                  }`}
                >
                  {comparison.dailyKwhPct !== null
                    ? `%${formatDecimalTR(Math.abs(comparison.dailyKwhPct), 1)} ${
                        (comparison.dailyKwhDiff ?? 0) < 0 ? 'düşüş' : 'artış'
                      }`
                    : 'Günlük ortalama'}
                </span>
              </div>

              <div className="bg-surface-container-low rounded-lg p-4 border border-outline-variant flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                  Okuma süresi
                </span>
                <span className="font-headline text-[16px] font-semibold text-on-surface tabular-nums">
                  {previous
                    ? `${previous.readingDays} → ${current.readingDays} gün`
                    : `${current.readingDays} gün`}
                </span>
                <span className="font-body text-[12px] text-on-surface-variant tabular-nums">
                  {comparison.daysDiff !== null
                    ? comparison.daysDiff > 0
                      ? `+${comparison.daysDiff} gün uzun dönem`
                      : comparison.daysDiff < 0
                      ? `${comparison.daysDiff} gün kısa dönem`
                      : 'Aynı gün sayısı'
                    : 'Standart okuma'}
                </span>
              </div>

              <div className="bg-surface-container-low rounded-lg p-4 border border-outline-variant flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                  Reaktif bedel
                </span>
                <span className="font-headline text-[16px] font-semibold text-on-surface tabular-nums">
                  {previous
                    ? `${formatIntTR(previous.reactiveFee)} → ${formatIntTR(current.reactiveFee)} TL`
                    : `${formatIntTR(current.reactiveFee)} TL`}
                </span>
                <span
                  className={`font-body text-[12px] tabular-nums ${
                    current.reactiveFee > 0 ? 'text-warning' : 'text-on-surface-variant'
                  }`}
                >
                  {current.reactiveFee > 0 ? 'Fatura içi kalem' : 'Ceza yansımadı'}
                </span>
              </div>
            </div>
          </div>

          <footer className="flex flex-wrap items-center gap-2 pt-4 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setActiveTab('analiz')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-on-primary font-label text-[14px] font-semibold hover:bg-on-primary-container transition-colors duration-120 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Dönemi analiz et</span>
            </button>
            <button
              type="button"
              onClick={() => navigateToReport('teknik')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-surface-container-lowest text-on-surface border border-outline-variant font-label text-[14px] font-semibold hover:bg-surface-container-low transition-colors duration-120 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Rapor hazırla</span>
            </button>
          </footer>
        </article>

        {/* Önce Neyi Kontrol Etmeliyim? (5 sütun) */}
        <article className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-4">
            <header className="flex items-center gap-2">
              <ListChecks className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
              <h2 className="font-headline text-[18px] font-semibold text-on-surface">
                Önce neyi kontrol etmeliyim?
              </h2>
            </header>

            <div className="flex flex-col gap-4">
              <div className="p-4 rounded-lg bg-surface-container-low border border-outline-variant flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-label text-[14px] font-semibold text-on-surface">
                    1. Reaktif bedel satırını teknik sorumluyla inceleyin
                  </span>
                  <span
                    className={`font-label text-[12px] font-semibold px-2 py-0.5 rounded-[6px] tabular-nums shrink-0 whitespace-nowrap ${
                      current.reactiveFee > 0
                        ? 'bg-warning-container text-on-warning-container'
                        : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    {formatIntTR(current.reactiveFee)} TL
                  </span>
                </div>
                <p className="font-body text-[12px] leading-[18px] text-on-surface-variant">
                  {current.reactiveFee > 0
                    ? `${previous ? `${previous.period} faturasında ${formatIntTR(previous.reactiveFee)} TL olan reaktif bedel, ` : ''}${current.period} faturasının %${formatDecimalTR(comparison.reactiveSharePct, 1)}’ini oluşturuyor. Kompanzasyon panosu ve sayaç endekslerini teknik ekiple doğrulayın.`
                    : `${current.period} faturasında reaktif bedel 0 TL görünüyor. Rutin pano takibi yeterlidir.`}
                </p>
                <div className="flex flex-wrap items-center gap-4 mt-1">
                  <button
                    type="button"
                    onClick={() => navigateToFinding('reaktif')}
                    className="inline-flex items-center gap-1 text-primary font-label text-[12px] font-semibold hover:underline w-fit cursor-pointer"
                  >
                    <span>Kayıp kaynaklarına git</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateToReport('teknik')}
                    className="inline-flex items-center gap-1 text-primary font-label text-[12px] font-semibold hover:underline w-fit cursor-pointer"
                  >
                    <span>Teknik servis notu üret</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-lg bg-surface-container-low border border-outline-variant flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-label text-[14px] font-semibold text-on-surface">
                    2. Fatura dönemlerini gün bazında karşılaştırın
                  </span>
                  <span className="font-label text-[12px] font-semibold px-2 py-0.5 rounded-[6px] bg-surface-container text-on-surface-variant tabular-nums shrink-0 whitespace-nowrap">
                    {previous
                      ? `${previous.readingDays} vs ${current.readingDays} gün`
                      : `${current.readingDays} gün`}
                  </span>
                </div>
                <p className="font-body text-[12px] leading-[18px] text-on-surface-variant">
                  {previous
                    ? `${current.period} okuması ${previous.readingDays} günden ${current.readingDays} güne (${formatSignedIntTR(comparison.daysDiff ?? 0, 'gün')}) değişti; günlük ortalama tüketim ${formatIntTR(comparison.previousDailyKwh ?? 0)}’den ${formatIntTR(comparison.currentDailyKwh)} kWh’ye ${
                        (comparison.dailyKwhDiff ?? 0) < 0 ? 'geriledi' : 'ulaştı'
                      }.`
                    : `${current.period} dönemi ${current.readingDays} günlük okumaya dayanmaktadır.`}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('analiz')}
                  className="inline-flex items-center gap-1 text-primary font-label text-[12px] font-semibold hover:underline mt-1 w-fit cursor-pointer"
                >
                  <span>Günlük karşılaştırmayı aç</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <p className="font-body text-[12px] text-on-surface-variant border-t border-outline-variant pt-2 tabular-nums">
            Not: Ortalama fatura maliyeti{' '}
            {previous
              ? `${formatDecimalTR(comparison.previousUnitCost ?? 0)} → ${formatDecimalTR(comparison.currentUnitCost)}`
              : formatDecimalTR(comparison.currentUnitCost)}{' '}
            TL/kWh olarak hesaplandı. Bu değer resmî tarife fiyatı değildir.
          </p>
        </article>
      </section>
    </main>
  );
}
