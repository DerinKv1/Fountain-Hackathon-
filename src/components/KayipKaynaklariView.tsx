import { lazy, Suspense, useEffect, useMemo, useRef } from 'react';
import { useVoltShield } from '../context/VoltShieldContext';
import { buildFindings } from '../utils/calculations';
import { EmptyDataState } from './EmptyDataState';
import { InvoiceMonthlyAnalysis } from './InvoiceMonthlyAnalysis';
import { describeReactiveFee } from '../utils/invoiceInsights';
import { getInvoiceHistory } from '../utils/invoiceHistory';

const InvoiceCostDonut = lazy(async () => ({ default: (await import('./InvoiceCostDonut')).InvoiceCostDonut }));
const MachineLossSection = lazy(async () => ({ default: (await import('./MachineLossSection')).MachineLossSection }));

export function KayipKaynaklariView() {
  const {
    comparison,
    selectedFinding,
    setSelectedFinding,
    navigateToReport,
    navigateToTask,
    takeFindingDetailFocus,
    visibleInvoices,
    setSelectedInvoiceId,
  } = useVoltShield();

  const findings = useMemo(
    () => (comparison ? buildFindings(comparison) : []),
    [comparison]
  );
  const history = useMemo(() => getInvoiceHistory(visibleInvoices, comparison?.current.id ?? ''), [visibleInvoices, comparison?.current.id]);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!takeFindingDetailFocus()) return;
    detailHeading.current?.focus({ preventScroll: true });
    detailHeading.current?.scrollIntoView({ block: 'start' });
  }, [takeFindingDetailFocus]);

  if (!comparison) {
    return (
      <main className="min-w-0 flex-1 p-4 md:p-8 max-w-6xl w-full flex flex-col gap-8">
        <section className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] font-bold leading-[34px] tracking-[-0.25px] text-on-surface">
            Kayıp Kaynakları
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Fatura bulguları ve önerilen kontroller.
          </p>
        </section>
        <EmptyDataState />
      </main>
    );
  }

  const activeFinding =
    findings.find((f) => f.key === selectedFinding) ?? findings[0];

  return (
    <main className="min-w-0 flex-1 p-4 md:p-8 max-w-6xl w-full flex flex-col gap-8">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] font-bold leading-[34px] tracking-[-0.25px] text-on-surface">
            Kayıp Kaynakları
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Fatura bulguları ve önerilen kontroller.
          </p>
        </div>
      </section>

      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section aria-labelledby="loss-reactive-analysis" className="min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5">
        <h2 id="loss-reactive-analysis" className="font-headline text-xl font-semibold">Reaktif bedel analizi</h2>
        <p className="mb-4 mt-1 text-sm text-on-surface-variant">{describeReactiveFee(comparison)}</p>
        <InvoiceMonthlyAnalysis timeline={history.timeline} metric="reaktif" comparison={comparison} onSelect={setSelectedInvoiceId} />
      </section>
      <section aria-labelledby="loss-invoice-distribution" className="min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5">
        <h2 id="loss-invoice-distribution" className="font-headline text-xl font-semibold">Fatura dağılımı</h2>
        <Suspense fallback={<p role="status" className="text-sm text-on-surface-variant">Dağılım yükleniyor…</p>}>
          <InvoiceCostDonut invoice={comparison.current} />
        </Suspense>
      </section>
      </div>

      {/* Makine Bazında Elektrik Kaybı (Sustina düzeninden esinlenen halka grafik + makine listesi) */}
      <Suspense fallback={<p role="status" className="text-sm text-on-surface-variant">Makine kayıp grafiği yükleniyor…</p>}>
        <MachineLossSection invoice={comparison.current} />
      </Suspense>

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
      <section aria-labelledby="finding-detail" className="bg-surface-container-lowest border border-outline-variant rounded-xl p-4 sm:p-6 flex flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-outline-variant pb-2">
          <div>
            <span className="font-label text-[12px] font-semibold text-primary">
              Seçili bulgu detayı
            </span>
            <h2 id="finding-detail" ref={detailHeading} tabIndex={-1} className="scroll-mt-60 font-headline text-[18px] font-semibold text-on-surface mt-0.5 md:scroll-mt-28">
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
        <div className="flex flex-wrap items-center gap-2 border-t border-outline-variant pt-3">
          <button type="button" onClick={() => navigateToTask(activeFinding.key)}
            className="min-h-11 rounded-lg border border-outline-variant px-3 text-sm font-semibold text-primary focus-visible:outline-2 focus-visible:outline-primary">
            Kontrol görevi oluştur
          </button>
          <button type="button" onClick={() => navigateToReport(activeFinding.key === 'reaktif' ? 'teknik' : 'yonetici', comparison.current.id)}
            className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            Rapor hazırla
          </button>
        </div>
      </section>
    </main>
  );
}
