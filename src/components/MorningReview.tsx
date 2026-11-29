import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  Bot,
  CheckCircle2,
  Clock,
  Gauge,
  Loader2,
  Play,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import type { ControlAgentId, SpecialistRunState } from '../types/voltshield';
import { latestInvoice } from '../utils/operations';

const compactOrder: ControlAgentId[] = ['cost', 'reactive', 'reading', 'quality'];
const agentIcons = { cost: BarChart3, reactive: Zap, reading: Gauge, quality: ShieldCheck };
const shortAgentNames: Record<ControlAgentId, string> = {
  cost: 'Maliyet',
  reactive: 'Reaktif Enerji',
  reading: 'Sayaç ve Tüketim',
  quality: 'Fatura Veri Kalitesi',
};
const timestamp = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'Europe/Istanbul',
  dateStyle: 'medium',
  timeStyle: 'short',
});

function specialistBadge(state?: SpecialistRunState) {
  if (!state || state.status === 'idle') {
    return { label: 'Hazır', tone: 'bg-surface-container-low text-on-surface-variant' };
  }
  switch (state.status) {
    case 'running':
    case 'queued':
      return { label: 'Çalışıyor', tone: 'bg-primary-container text-on-primary-container' };
    case 'completed':
      return { label: 'Doğrulandı', tone: 'bg-emerald-50 text-emerald-800 border border-emerald-200' };
    case 'waiting_data':
      return { label: 'Veri bekliyor', tone: 'bg-amber-50 text-amber-900 border border-amber-200' };
    case 'skipped':
      return { label: 'Bulgu yok', tone: 'bg-surface-container-low text-on-surface-variant' };
    case 'error':
      return { label: 'Hata', tone: 'bg-red-50 text-red-800 border border-red-200' };
  }
}

export function MorningReview({ onOpenTask }: { onOpenTask: (id: string, sourceId: string) => void }) {
  const { managerRun, runManager, selectedInvoiceId, visibleInvoices, tasks, settings } = useVoltShield();
  const invoice = visibleInvoices.find(item => item.id === selectedInvoiceId) ?? latestInvoice(visibleInvoices);
  const running = managerRun?.status === 'running';
  const completedAt = managerRun?.completedAt ? Date.parse(managerRun.completedAt) : NaN;
  const statusText =
    managerRun?.message || (running ? 'Yönetici ajan sunucuda uzmanları ve araçları çalıştırıyor…' : '');
  const runTasks =
    managerRun?.taskIds.flatMap(id => {
      const task = tasks.find(item => item.id === id);
      return task ? [task] : [];
    }) ?? [];

  return (
    <section aria-labelledby="agent-team" className="min-w-0 space-y-3">
      <h2 id="agent-team" className="font-headline text-xl font-semibold">
        AI ajanları
      </h2>
      <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-container text-primary">
              <Bot size={22} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="font-headline text-lg font-semibold">Yönetici ajan</h3>
              <p className="mt-0.5 text-sm text-on-surface-variant">
                {invoice ? (
                  <>
                    {settings.facilityShortName} · <strong>{invoice.period}</strong> · Bulguları tespit eder,
                    uzmanları paralel/sıralı çalıştırır ve adımları sunucuda kanıtlı yürütür.
                  </>
                ) : (
                  'Ajanları çalıştırmak için bu tesise bir fatura ekle.'
                )}
              </p>
            </div>
          </div>
          <button
            id="run-agent-manager"
            type="button"
            onClick={() => void runManager()}
            disabled={!invoice || running}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2 disabled:opacity-50"
          >
            {running ? (
              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
            ) : (
              <Play size={15} aria-hidden="true" />
            )}
            {running ? 'Yönetici çalışıyor…' : 'Yönetici ajanı çalıştır'}
          </button>
        </div>

        <ul aria-label="Uzman ajanlar" className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
          {compactOrder.map(id => {
            const Icon = agentIcons[id];
            const state = managerRun?.specialists?.[id];
            const badge = specialistBadge(state);
            const waveHint =
              state && state.status !== 'skipped' && state.status !== 'idle'
                ? state.executionMode === 'parallel'
                  ? `Dalga ${state.wave} · Paralel`
                  : `Dalga ${state.wave} · Sıralı`
                : null;
            return (
              <li
                key={id}
                className="flex min-w-0 flex-col justify-between gap-1.5 rounded-lg border border-outline-variant bg-surface p-2.5 sm:p-3"
              >
                <div className="flex items-center gap-2">
                  <Icon size={15} className="shrink-0 text-primary" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold sm:text-sm">
                    {shortAgentNames[id]}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${badge.tone}`}>
                    {badge.label}
                  </span>
                  {waveHint && <span className="text-[11px] text-on-surface-variant">{waveHint}</span>}
                </div>
              </li>
            );
          })}
        </ul>

        <div
          role="status"
          className={statusText ? 'mt-4 border-t border-outline-variant pt-3 text-sm' : 'sr-only'}
        >
          {statusText && (
            <div className="flex flex-wrap items-start gap-2">
              {managerRun?.status === 'waiting_data' ? (
                <Clock size={16} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
              ) : managerRun?.status === 'error' ? (
                <AlertCircle size={16} className="mt-0.5 shrink-0 text-red-700" aria-hidden="true" />
              ) : managerRun?.status === 'complete' ? (
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
              ) : null}
              <p className="min-w-0 flex-1 text-on-surface">{statusText}</p>
            </div>
          )}
          {managerRun?.modelNote && (
            <p className="mt-1.5 text-xs text-on-surface-variant">{managerRun.modelNote}</p>
          )}
        </div>

        {(managerRun?.status === 'complete' || managerRun?.status === 'waiting_data') && (
          <div className="mt-3 space-y-2">
            <p className="text-xs text-on-surface-variant">
              {managerRun.period}
              {Number.isFinite(completedAt) && (
                <>
                  {' '}
                  · <time dateTime={managerRun.completedAt}>{timestamp.format(completedAt)} TSİ</time>
                </>
              )}
              {managerRun.toolAudit?.length ? <> · {managerRun.toolAudit.length} araç çağrısı yürütüldü</> : null}
            </p>
            {runTasks.length > 0 && (
              <ul aria-label="Ajanın planladığı görevler" className="grid gap-2 sm:grid-cols-2">
                {runTasks.map(task => {
                  const sourceId = 'open-manager-' + task.id;
                  const steps = task.managerPlan?.steps ?? [];
                  const doneCount = steps.filter(s => s.status === 'completed').length;
                  const waitingStep = steps.find(s => s.status === 'waiting_data');
                  return (
                    <li key={task.id} className="min-w-0">
                      <button
                        id={sourceId}
                        type="button"
                        onClick={() => onOpenTask(task.id, sourceId)}
                        className="flex min-h-12 w-full items-start justify-between gap-2 rounded-lg border border-outline-variant px-3 py-2.5 text-left hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        <span className="min-w-0 flex-1">
                          <strong className="block break-words text-sm text-primary">{task.title}</strong>
                          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-on-surface-variant">
                            <span>{task.owner}</span>
                            <span>
                              · {doneCount}/{steps.length || 4} adım
                            </span>
                            {waitingStep && (
                              <span className="font-semibold text-amber-800">· Harici veri bekliyor</span>
                            )}
                          </span>
                        </span>
                        <ArrowUpRight size={16} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
