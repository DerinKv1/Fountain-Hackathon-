import { lazy, Suspense, useEffect, useId, useMemo } from 'react';
import type { ReactNode } from 'react';
import { ArrowUpRight, FileText } from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import type { NavTab } from '../types/voltshield';
import { formatIntTR, formatSignedDecimalTR } from '../utils/calculations';
import { getInvoiceHistory } from '../utils/invoiceHistory';
import { getAdjacentInvoiceComparison, getBillChange } from '../utils/operations';
import { InvoicePeriodPicker } from './InvoicePeriodPicker';
import { OverviewAssistantCard } from './assistant/OverviewAssistantCard';

const Trend = lazy(async () => ({ default: (await import('./InvoiceTrendChart')).InvoiceTrendChart }));
const Donut = lazy(async () => ({ default: (await import('./InvoiceCostDonut')).InvoiceCostDonut }));
const Bars = lazy(async () => ({ default: (await import('./DashboardBarChart')).DashboardBarChart }));
const loading = <p role="status" className="p-2 text-sm text-on-surface-variant">Grafik yükleniyor…</p>;
const panel = 'min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest';
const muted = 'text-sm text-on-surface-variant';
const taskStatuses = [
  { id: 'todo', label: 'açık', color: 'var(--chart-4)' },
  { id: 'doing', label: 'işlemde', color: 'var(--chart-1)' },
  { id: 'done', label: 'tamamlandı', color: 'var(--chart-3)' },
] as const;

function DetailLink({ title, onClick }: { title: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} aria-label={title + ' · Detayları gör'}
    className="inline-flex min-h-10 items-center gap-1 whitespace-nowrap rounded text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary">
    Detayları gör <ArrowUpRight size={16} aria-hidden="true" />
  </button>;
}

function InsightCard({ title, detail, onClick, span, children }: {
  title: string; detail: string; onClick: () => void; span: string; children: ReactNode;
}) {
  const id = useId();
  return <section aria-labelledby={id} className={panel + ' flex flex-col p-4 sm:p-5 ' + span}>
    <h2 id={id} className="font-headline text-lg font-semibold">{title}</h2>
    <div className="mt-3 min-w-0 flex-1">{children}</div>
    <footer className="mt-3 flex justify-end border-t border-outline-variant pt-1.5">
      <DetailLink title={detail} onClick={onClick} />
    </footer>
  </section>;
}

const signedMoney = (value: number) => formatSignedDecimalTR(value, Number.isInteger(value) ? 0 : 2, 'TL');

export function GenelBakisView() {
  const { comparison, visibleInvoices, settings, tasks, reports, setActiveTab, setSelectedInvoiceId, setAnalysisMetric } = useVoltShield();
  const selected = comparison?.current;
  const history = useMemo(() => getInvoiceHistory(visibleInvoices, selected?.id ?? ''), [visibleInvoices, selected?.id]);
  const index = history.timeline.findIndex(row => row.invoice.id === selected?.id);
  const end = index < 0 ? history.timeline.length : Math.min(history.timeline.length, Math.max(index + 1, 6));
  const trend = history.timeline.slice(Math.max(0, end - 6), end);
  const adjacent = selected ? getAdjacentInvoiceComparison(selected, history.timeline[index - 1]?.invoice) : null;
  const difference = adjacent ? getBillChange(adjacent) : null;
  const changes = difference ? [
    { id: 'reactive', category: 'Reaktif', label: 'Reaktif bedel farkı', primary: difference.reactive },
    { id: 'other', category: 'Diğer', label: 'Diğer tutar farkı', primary: difference.other },
    { id: 'total', category: 'Net', label: 'Net fatura farkı', primary: difference.total },
  ] : [];
  const statuses = taskStatuses.map(status => ({ ...status, count: tasks.filter(task => task.status === status.id).length }));
  const latestReport = reports.reduce<(typeof reports)[number] | undefined>((latest, report) =>
    !latest || report.createdAt > latest.createdAt ? report : latest, undefined);
  const go = (tab: NavTab) => {
    window.scrollTo(0, 0);
    setActiveTab(tab);
  };
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return <main className="flex w-full min-w-0 max-w-7xl flex-1 flex-col gap-5 p-4 md:p-8">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-headline text-3xl font-bold tracking-tight sm:text-4xl">Genel Bakış</h1>
        <p className="mt-1 text-sm text-on-surface-variant">{settings.facilityName}</p>
      </div>
      <InvoicePeriodPicker invoices={history.table} selectedId={selected?.id ?? ''} onSelect={setSelectedInvoiceId} />
    </header>

    <div className="grid min-w-0 gap-4 md:grid-cols-12">
      <InsightCard title="Tüketim trendi" detail="Analiz & Trendler" onClick={() => {
        setAnalysisMetric('kwh');
        go('analiz');
      }} span="md:col-span-7">
        {selected && <p className="mb-2 text-sm text-on-surface-variant">
          <strong className="mr-2 font-headline text-xl font-semibold text-on-surface tabular-nums">{formatIntTR(selected.totalKwh)} kWh</strong>{selected.period}
        </p>}
        {trend.length >= 2
          ? <div className="min-w-0 overflow-x-clip"><Suspense fallback={loading}>
            <Trend timeline={trend} metric="kwh" selectedId={selected?.id ?? ''} area compact showValues={false} />
          </Suspense></div>
          : <p className={muted}>{selected ? 'Trend için en az iki tarihli fatura gerekli.' : 'Tüketim trendi için fatura ekle.'}</p>}
      </InsightCard>

      <InsightCard title="Reaktif bedel" detail="Kayıp Kaynakları" onClick={() => go('kayip')} span="md:col-span-5">
        {selected ? <div className="mx-auto max-w-xs"><Suspense fallback={loading}><Donut invoice={selected} /></Suspense></div>
          : <p className={muted}>Fatura eklendiğinde reaktif bedelin payı burada görünür.</p>}
      </InsightCard>

      <InsightCard title="Aylık fatura farkı" detail="Enerji Panosu" onClick={() => go('bugun')} span="md:col-span-6">
        {difference && adjacent?.previous && selected ? <>
          <p className="mb-2 text-sm text-on-surface-variant">{adjacent.previous.period} → {selected.period}</p>
          <Suspense fallback={loading}><Bars rows={changes} unit="TL" primary="Aylık fatura farkı" compact /></Suspense>
          <dl className="mt-2 grid grid-cols-3 gap-2 text-sm tabular-nums">
            {changes.map(row => <div key={row.id} className="min-w-0">
              <dt className="text-xs text-on-surface-variant">{row.category}</dt>
              <dd className="break-words font-semibold">{signedMoney(row.primary)}</dd>
            </div>)}
          </dl>
        </> : <p className={muted}>{selected ? 'Önceki takvim ayının faturası bulunamadı.' : 'Aylık fark için fatura ekle.'}</p>}
      </InsightCard>

      <InsightCard title="Görev durumu" detail="Görevler" onClick={() => go('gorevler')} span="md:col-span-6">
        <p className="text-sm text-on-surface-variant">{tasks.length ? `${tasks.length} görev · Tesis genelinde` : 'Bu tesis için görev yok.'}</p>
        {tasks.length > 0 && <>
          <div aria-hidden="true" className="mt-5 flex h-5 overflow-hidden rounded-full bg-surface-container-low" data-task-status-chart>
            {statuses.filter(status => status.count > 0).map(status => <span key={status.id}
              style={{ flex: status.count, backgroundColor: status.color }} />)}
          </div>
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {statuses.map(status => <li key={status.id} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ backgroundColor: status.color }} aria-hidden="true" />
              <strong className="tabular-nums">{status.count}</strong> {status.label}
            </li>)}
          </ul>
        </>}
      </InsightCard>

      <section aria-labelledby="overview-reports" className={panel + ' grid items-center gap-1 px-4 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-4 md:col-span-12'}>
        <h2 id="overview-reports" className="flex items-center gap-2 font-headline text-base font-semibold"><FileText size={17} aria-hidden="true" /> Raporlar</h2>
        <p className="min-w-0 break-words text-sm text-on-surface-variant">
          {latestReport ? `Son rapor · ${latestReport.title}` : 'Bu tesis için kayıtlı rapor yok.'}
        </p>
        <div className="justify-self-end"><DetailLink title="Raporlar" onClick={() => go('raporlar')} /></div>
      </section>
      <OverviewAssistantCard />
    </div>
  </main>;
}
