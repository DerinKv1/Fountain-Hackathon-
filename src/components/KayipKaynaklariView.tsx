import React, { useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import {
  buildFindings,
  formatDecimalTR,
  formatIntTR,
  formatSignedIntTR,
} from '../utils/calculations';
import { EmptyDataState } from './EmptyDataState';

export function KayipKaynaklariView() {
  const {
    comparison,
    selectedFinding,
    setSelectedFinding,
    navigateToReport,
  } = useVoltShield();
  const [showAI, setShowAI] = useState(true);

  const findings = useMemo(
    () => (comparison ? buildFindings(comparison) : []),
    [comparison]
  );

  if (!comparison) {
    return (
      <main className="flex-1 p-4 md:p-8 max-w-6xl w-full flex flex-col gap-8">
        <section className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] font-bold leading-[34px] tracking-[-0.25px] text-on-surface">
            Kayıp Kaynakları
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Hangi kaleme önce bakmalıyım? Yalnızca fatura verisinde gözlenen bulgular ve önerilen kontroller.
          </p>
        </section>
        <EmptyDataState />
      </main>
    );
  }

  const activeFinding =
    findings.find((f) => f.key === selectedFinding) ?? findings[0];
  const { current, previous } = comparison;

  return (
    <main className="flex-1 p-4 md:p-8 max-w-6xl w-full flex flex-col gap-8">
      {/* Başlık ve AI Eylemi */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] font-bold leading-[34px] tracking-[-0.25px] text-on-surface">
            Kayıp Kaynakları
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Hangi kaleme önce bakmalıyım? Yalnızca fatura verisinde gözlenen bulgular ve önerilen kontroller.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAI((s) => !s)}
            aria-expanded={showAI}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-ai-surface text-on-ai-surface border border-ai-border font-label text-[14px] font-semibold hover:bg-primary-container transition-colors duration-120 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>AI ile kontrol adımlarını sırala</span>
          </button>
          <button
            type="button"
            onClick={() =>
              navigateToReport(
                selectedFinding === 'reaktif' ? 'teknik' : 'yonetici'
              )
            }
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-on-primary font-label text-[14px] font-semibold hover:bg-on-primary-container transition-colors duration-120 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Rapor hazırla</span>
          </button>
        </div>
      </section>

      {/* Bulgular Tablosu */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[680px]">
          <thead className="bg-surface-container-low border-b border-outline-variant">
            <tr>
              <th
                scope="col"
                className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant"
              >
                Öncelik
              </th>
              <th
                scope="col"
                className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant"
              >
                Bulgu
              </th>
              <th
                scope="col"
                className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant"
              >
                Dayanak
              </th>
              <th
                scope="col"
                className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant text-right"
              >
                Görünen tutar
              </th>
              <th
                scope="col"
                className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant"
              >
                Önerilen kontrol
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {findings.map((item) => {
              const selected = item.key === activeFinding.key;
              return (
                <tr
                  key={item.key}
                  onClick={() => setSelectedFinding(item.key)}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedFinding(item.key);
                    }
                  }}
                  aria-selected={selected}
                  className={`cursor-pointer transition-colors duration-120 ${
                    selected
                      ? 'bg-primary-container/25'
                      : 'hover:bg-surface-container-low'
                  }`}
                >
                  <td className="px-4 py-4">
                    <span
                      className={`font-label text-[12px] font-semibold px-2 py-0.5 rounded-[6px] whitespace-nowrap ${
                        item.priorityTone === 'warning'
                          ? 'bg-warning-container text-on-warning-container'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {item.priority}
                    </span>
                  </td>
                  <td className="px-4 py-4 font-label text-[14px] font-semibold text-on-surface">
                    {item.title}
                  </td>
                  <td className="px-4 py-4 font-mono text-[13px] font-medium text-on-surface tabular-nums">
                    {item.evidence}
                  </td>
                  <td
                    className={`px-4 py-4 text-right tabular-nums ${
                      item.key === 'reaktif'
                        ? 'font-mono text-[13px] font-medium text-on-surface'
                        : 'font-body text-[12px] text-on-surface-variant'
                    }`}
                  >
                    {item.observedAmount}
                  </td>
                  <td className="px-4 py-4 font-body text-[14px] text-on-surface-variant">
                    {item.recommendedAction}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* Açılan Bulgu Detayı (3 Zorunlu Alan) */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-outline-variant pb-2">
          <div>
            <span className="font-label text-[12px] font-semibold text-primary">
              Seçili bulgu detayı
            </span>
            <h2 className="font-headline text-[18px] font-semibold text-on-surface mt-0.5">
              {activeFinding.detailTitle}
            </h2>
          </div>
          <span
            className={`font-label text-[12px] font-semibold px-2.5 py-1 rounded-[6px] whitespace-nowrap ${
              activeFinding.priorityTone === 'warning'
                ? 'bg-warning-container text-on-warning-container'
                : 'bg-surface-container text-on-surface-variant'
            }`}
          >
            {activeFinding.priorityBadge}
          </span>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="flex flex-col gap-1">
            <h3 className="font-label text-[14px] font-semibold text-on-surface">
              Gözlenen veri
            </h3>
            <p className="font-body text-[14px] leading-[21px] text-on-surface-variant">
              {activeFinding.observedData}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <h3 className="font-label text-[14px] font-semibold text-on-surface">
              Doğrulamak için gereken bilgi
            </h3>
            <p className="font-body text-[14px] leading-[21px] text-on-surface-variant">
              {activeFinding.neededInfo}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <h3 className="font-label text-[14px] font-semibold text-on-surface">
              Önerilen kontrol
            </h3>
            <p className="font-body text-[14px] leading-[21px] text-on-surface-variant">
              {activeFinding.controlDetail}
            </p>
          </div>
        </div>
      </section>

      {/* AI Kontrol Adımları Önerisi */}
      {showAI && (
        <section className="bg-ai-surface border border-ai-border rounded-xl p-6 flex flex-col gap-4">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-on-ai-surface shrink-0" aria-hidden="true" />
              <h2 className="font-headline text-[16px] font-semibold text-on-ai-surface">
                AI Kontrol Sıralaması (En fazla 3 adım)
              </h2>
            </div>
            <span className="font-label text-[12px] font-semibold px-2 py-0.5 rounded-[6px] bg-surface-container-lowest text-on-ai-surface border border-ai-border whitespace-nowrap">
              Arıza teşhisi veya tasarruf garantisi içermez
            </span>
          </header>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-surface-container-lowest rounded-lg p-4 border border-ai-border flex flex-col justify-between gap-2">
              <div className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-ai-surface">
                  1. Önerilen kontrol
                </span>
                <p className="font-body text-[14px] text-on-surface">
                  Kompanzasyon panosu ve sayaç reaktif endekslerini teknik ekiple doğrulayın.
                </p>
              </div>
              <span className="font-mono text-[13px] font-medium text-on-surface-variant pt-2 border-t border-outline-variant tabular-nums">
                Dayanak:{' '}
                {previous
                  ? `${formatIntTR(previous.reactiveFee)} → ${formatIntTR(current.reactiveFee)} TL`
                  : `${formatIntTR(current.reactiveFee)} TL`}
              </span>
            </div>

            <div className="bg-surface-container-lowest rounded-lg p-4 border border-ai-border flex flex-col justify-between gap-2">
              <div className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-ai-surface">
                  2. Önerilen kontrol
                </span>
                <p className="font-body text-[14px] text-on-surface">
                  Okuma günü farkını aylık bütçe karşılaştırmalarından ayırın.
                </p>
              </div>
              <span className="font-mono text-[13px] font-medium text-on-surface-variant pt-2 border-t border-outline-variant tabular-nums">
                Dayanak:{' '}
                {previous
                  ? `${previous.readingDays} → ${current.readingDays} gün (${formatSignedIntTR(comparison.daysDiff ?? 0, 'gün')})`
                  : `${current.readingDays} gün`}
              </span>
            </div>

            <div className="bg-surface-container-lowest rounded-lg p-4 border border-ai-border flex flex-col justify-between gap-2">
              <div className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-ai-surface">
                  3. Önerilen kontrol
                </span>
                <p className="font-body text-[14px] text-on-surface">
                  Resmî tarife birim fiyatını faturadaki alt kalemlerden teyit edin.
                </p>
              </div>
              <span className="font-mono text-[13px] font-medium text-on-surface-variant pt-2 border-t border-outline-variant tabular-nums">
                Dayanak:{' '}
                {previous
                  ? `${formatDecimalTR(comparison.previousUnitCost ?? 0)} → ${formatDecimalTR(comparison.currentUnitCost)} TL/kWh`
                  : `${formatDecimalTR(comparison.currentUnitCost)} TL/kWh`}
              </span>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
