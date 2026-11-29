import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Bot,
  Check,
  Clock,
  Database,
  PlayCircle,
  UserRound,
  Wrench,
} from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import type {
  AutonomousStep,
  ControlAgentId,
  ControlTask,
  ControlTaskStatus,
  ExecutionStepStatus,
  ExternalRecordType,
} from '../types/voltshield';
import { controlAgents, getTaskRoadmap, taskStatuses } from '../utils/taskAnalysis';

const panel = 'min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5';
const control =
  'min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary';
const button =
  'inline-flex min-h-11 w-fit items-center gap-2 rounded-lg border border-outline-variant px-3 py-2 text-sm font-semibold text-primary hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50';
const primary =
  'inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50';
const dateFormat = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeZone: 'UTC' });
const timestampFormat = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });

function stepStatusMeta(status?: ExecutionStepStatus, checked?: boolean) {
  const effective: ExecutionStepStatus = status ?? (checked ? 'completed' : 'pending');
  switch (effective) {
    case 'completed':
      return { label: 'Tamamlandı', tone: 'bg-emerald-50 text-emerald-800 border border-emerald-200' };
    case 'waiting_data':
      return { label: 'Veri bekliyor', tone: 'bg-amber-50 text-amber-900 border border-amber-200' };
    case 'running':
      return { label: 'Çalışıyor', tone: 'bg-primary-container text-on-primary-container' };
    case 'blocked':
      return { label: 'Engellendi', tone: 'bg-red-50 text-red-800 border border-red-200' };
    case 'error':
      return { label: 'Hata', tone: 'bg-red-50 text-red-800 border border-red-200' };
    default:
      return { label: 'Bekliyor', tone: 'bg-surface-container-low text-on-surface-variant' };
  }
}

function syntheticDefaults(recordType: ExternalRecordType, period: string) {
  switch (recordType) {
    case 'reactive_meter':
      return {
        title: `${period} Reaktif Sayaç ve Kompanzasyon Kaydı`,
        source: 'Tesis Sayaç Okuma Sistemi (Sentetik)',
        inductiveRatioPct: '26.4',
        capacitiveRatioPct: '4.2',
        compensationPanelStatus: '2. kademe kondansatör kontaktörü arızalı',
        notes: 'Sentetik sayaç kaydı ile endüktif aşım doğrulandı.',
      };
    case 'tariff_breakdown':
      return {
        title: `${period} Tarife ve Dağıtım Kalemleri Dökümü`,
        source: 'Tedarikçi Fatura Dökümü (Sentetik)',
        tariffUnitPriceTl: '3.95',
        distributionFeeTl: '14250',
        notes: 'Sentetik tarife dökümü ile dağıtım birim bedeli artışı teyit edildi.',
      };
    case 'meter_reading_log':
      return {
        title: `${period} Sayaç Okuma Tarih Kaydı`,
        source: 'OSB Sayaç Defteri (Sentetik)',
        readingStartDate: '2026-07-31',
        readingEndDate: '2026-08-31',
        meterSerial: 'MTR-340921',
        notes: 'Sentetik okuma tarihleri fatura gün sayısıyla eşleştirildi.',
      };
    case 'raw_invoice_archive':
      return {
        title: `${period} Ham Fatura Arşiv Teyidi`,
        source: 'Muhasebe Fatura Arşivi (Sentetik)',
        notes: 'Ham PDF fatura dönemi ve okuma aralığı arşivle doğrulandı.',
      };
  }
}

export function ControlTaskDetail({ task, onBack }: { task: ControlTask; onBack: () => void }) {
  const {
    settings,
    visibleInvoices,
    updateTaskStatus,
    runTaskAnalysis,
    setTaskStep,
    addTaskNote,
    reassignTask,
    addExternalRecord,
    setSelectedInvoiceId,
    selectedInvoiceId,
    setActiveTab,
  } = useVoltShield();
  const heading = useRef<HTMLHeadingElement>(null);
  const [note, setNote] = useState('');
  const [editingOwner, setEditingOwner] = useState(false);
  const [assignee, setAssignee] = useState(task.agentId ? 'agent' : 'person');
  const [owner, setOwner] = useState(task.agentId ? '' : task.owner);
  const [agentId, setAgentId] = useState<ControlAgentId>(task.agentId ?? 'reactive');
  const [newInvoiceId, setNewInvoiceId] = useState(selectedInvoiceId);
  const [message, setMessage] = useState('');
  const [resumeBusy, setResumeBusy] = useState(false);
  const [resumeNotice, setResumeNotice] = useState('');

  // External evidence quick-entry form state for waiting steps
  const waitingStep = task.managerPlan?.steps.find(s => s.status === 'waiting_data');
  const missingType = waitingStep?.missingData?.recordType;
  const periodLabel = task.period ?? visibleInvoices.find(i => i.id === task.invoiceId)?.period ?? '';

  const [recTitle, setRecTitle] = useState('');
  const [recSource, setRecSource] = useState('');
  const [inductivePct, setInductivePct] = useState('');
  const [capacitivePct, setCapacitivePct] = useState('');
  const [panelStatus, setPanelStatus] = useState('');
  const [tariffUnit, setTariffUnit] = useState('');
  const [distFee, setDistFee] = useState('');
  const [recNotes, setRecNotes] = useState('');

  const invoice = visibleInvoices.find(item => item.id === task.invoiceId);
  const stages: AutonomousStep[] =
    task.managerPlan?.steps ??
    getTaskRoadmap(task.agentId).map(s => ({
      ...s,
      status: task.completedSteps?.includes(s.id) ? 'completed' : 'pending',
    }));
  const completed = stages.filter(
    step => step.status === 'completed' || task.completedSteps?.includes(step.id),
  ).length;
  const resultAgent = task.agentResultBy ?? task.agentId;
  const activeAgent = task.agentId ? controlAgents[task.agentId] : null;

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, []);

  const fillSynthetic = (type: ExternalRecordType) => {
    const preset = syntheticDefaults(type, periodLabel || 'Dönem');
    setRecTitle(preset.title);
    setRecSource(preset.source);
    setInductivePct('inductiveRatioPct' in preset ? preset.inductiveRatioPct ?? '' : '');
    setCapacitivePct('capacitiveRatioPct' in preset ? preset.capacitiveRatioPct ?? '' : '');
    setPanelStatus('compensationPanelStatus' in preset ? preset.compensationPanelStatus ?? '' : '');
    setTariffUnit('tariffUnitPriceTl' in preset ? preset.tariffUnitPriceTl ?? '' : '');
    setDistFee('distributionFeeTl' in preset ? preset.distributionFeeTl ?? '' : '');
    setRecNotes(preset.notes ?? '');
  };

  const handleSubmitExternalRecord = async (recordType: ExternalRecordType, isSynthetic: boolean) => {
    if (!periodLabel) return;
    setResumeBusy(true);
    setResumeNotice('');
    try {
      const defaults = syntheticDefaults(recordType, periodLabel);
      const { resumedCount } = await addExternalRecord({
        period: periodLabel,
        recordType,
        title: recTitle.trim() || defaults.title,
        source: recSource.trim() || defaults.source,
        isSynthetic,
        metrics: {
          ...(inductivePct ? { inductiveRatioPct: Number(inductivePct) } : {}),
          ...(capacitivePct ? { capacitiveRatioPct: Number(capacitivePct) } : {}),
          ...(panelStatus ? { compensationPanelStatus: panelStatus.trim() } : {}),
          ...(tariffUnit ? { tariffUnitPriceTl: Number(tariffUnit) } : {}),
          ...(distFee ? { distributionFeeTl: Number(distFee) } : {}),
          ...(recNotes ? { notes: recNotes.trim() } : {}),
        },
      });
      setResumeNotice(
        resumedCount > 0
          ? `Kayıt sisteme eklendi ve ajan bekleyen adımdan otomatik devam edip doğrulamayı tamamladı.`
          : 'Kayıt sisteme eklendi.',
      );
    } catch {
      setResumeNotice('Kayıt eklenemedi. Lütfen sunucu bağlantısını kontrol edin.');
    } finally {
      setResumeBusy(false);
    }
  };

  return (
    <main className="flex w-full min-w-0 max-w-6xl flex-1 flex-col gap-5 p-4 md:p-8">
      <header className="space-y-2">
        <button type="button" onClick={onBack} className={button}>
          <ArrowLeft size={16} aria-hidden="true" /> Görev takibine dön
        </button>
        <p className="text-sm font-medium text-on-surface-variant">{settings.facilityName} · Görev ayrıntısı</p>
        <h1 tabIndex={-1} ref={heading} className="break-words font-headline text-2xl font-bold tracking-tight sm:text-3xl">
          {task.title}
        </h1>
        {task.managerPlan && (
          <div className="space-y-1">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <Bot size={16} className="text-primary" aria-hidden="true" />
              <span className="text-on-surface-variant">Yönetici ajan tarafından planlandı</span>
              <strong className={task.managerPlan.priority === 'high' ? 'text-amber-800' : 'text-primary'}>
                {task.managerPlan.priority === 'high' ? 'Yüksek öncelik' : 'Orta öncelik'}
              </strong>
              {task.managerPlan.executionWave && (
                <span className="rounded bg-surface-container-low px-2 py-0.5 text-xs text-on-surface-variant">
                  Dalga {task.managerPlan.executionWave}
                </span>
              )}
            </p>
            {task.managerPlan.objective && (
              <p className="text-sm text-on-surface-variant">{task.managerPlan.objective}</p>
            )}
            {task.managerPlan.modelNote && (
              <p className="text-xs text-on-surface-variant">{task.managerPlan.modelNote}</p>
            )}
          </div>
        )}
      </header>

      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="task-roadmap" className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="task-roadmap" className="font-headline text-xl font-semibold">
              Otonom yürütme adımları
            </h2>
            <span className="text-sm font-semibold text-primary">
              {completed} / {stages.length} adım tamamlandı
            </span>
          </div>
          <progress
            className="mt-3 h-2 w-full accent-primary"
            max={stages.length}
            value={completed}
            aria-label="Tamamlanan yürütme adımları"
          />
          {resumeNotice && (
            <p role="status" className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
              {resumeNotice}
            </p>
          )}
          <ol className="mt-4 space-y-3">
            {stages.map((stage, index) => {
              const checked = stage.status === 'completed' || Boolean(task.completedSteps?.includes(stage.id));
              const meta = stepStatusMeta(stage.status, checked);
              const isWaiting = stage.status === 'waiting_data';
              return (
                <li key={stage.id} className="rounded-lg border border-outline-variant bg-surface p-3.5">
                  <div className="flex items-start gap-3">
                    <span
                      className={
                        'grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ' +
                        (checked
                          ? 'bg-primary text-on-primary'
                          : isWaiting
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-primary-container text-on-primary-container')
                      }
                      aria-hidden="true"
                    >
                      {checked ? <Check size={15} /> : isWaiting ? <Clock size={14} /> : index + 1}
                    </span>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="text-sm">{stage.label}</strong>
                          <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${meta.tone}`}>
                            {meta.label}
                          </span>
                          {stage.executionMode && (
                            <span className="text-[11px] text-on-surface-variant">
                              {stage.executionMode === 'parallel' ? 'Paralel' : 'Sıralı'}
                            </span>
                          )}
                        </div>
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-on-surface-variant">
                          <input
                            type="checkbox"
                            className="size-4 shrink-0 accent-primary"
                            aria-label={stage.label}
                            checked={checked}
                            onChange={event => setTaskStep(task.id, stage.id, event.target.checked)}
                          />
                          <span>Manuel işaret</span>
                        </label>
                      </div>

                      {stage.action ? (
                        <dl className="space-y-1.5 text-xs sm:text-sm">
                          <div>
                            <dt className="inline font-semibold text-on-surface">Ajan işlemi: </dt>
                            <dd className="inline text-on-surface-variant">{stage.action}</dd>
                          </div>
                          {stage.evidence && stage.evidence.length > 0 && (
                            <div>
                              <dt className="font-semibold text-on-surface">Kullanılan veri ve kanıt:</dt>
                              <dd className="mt-1">
                                <ul className="list-disc space-y-0.5 pl-4 text-on-surface-variant">
                                  {stage.evidence.map((ev, i) => (
                                    <li key={i} className="break-words">{ev}</li>
                                  ))}
                                </ul>
                              </dd>
                            </div>
                          )}
                          {stage.result && (
                            <div>
                              <dt className="inline font-semibold text-on-surface">Sonuç: </dt>
                              <dd className="inline text-on-surface">{stage.result}</dd>
                            </div>
                          )}
                          {stage.nextStep && (
                            <div>
                              <dt className="inline font-semibold text-on-surface">Sonraki adım: </dt>
                              <dd className="inline text-on-surface-variant">{stage.nextStep}</dd>
                            </div>
                          )}
                        </dl>
                      ) : (
                        <p className="text-sm text-on-surface-variant">{stage.description}</p>
                      )}

                      {stage.toolCalls && stage.toolCalls.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <Wrench size={13} className="text-primary" aria-hidden="true" />
                          {stage.toolCalls.map(tc => (
                            <span
                              key={tc.id}
                              title={tc.outputSummary}
                              className="rounded bg-surface-container-low px-2 py-0.5 font-mono text-[11px] text-on-surface-variant"
                            >
                              {tc.tool}
                            </span>
                          ))}
                        </div>
                      )}

                      {isWaiting && stage.missingData && (
                        <div className="mt-2 space-y-2.5 rounded-lg border border-amber-300 bg-amber-50/70 p-3 text-xs sm:text-sm">
                          <div className="flex items-start gap-2 font-semibold text-amber-950">
                            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
                            <span>Eksik harici veri nedeniyle adım bekliyor</span>
                          </div>
                          <dl className="space-y-1 text-amber-950/90">
                            <div>
                              <dt className="inline font-semibold">Eksik veri: </dt>
                              <dd className="inline">{stage.missingData.whatIsMissing}</dd>
                            </div>
                            <div>
                              <dt className="inline font-semibold">Nerede arandı: </dt>
                              <dd className="inline">{stage.missingData.searchedIn}</dd>
                            </div>
                            <div>
                              <dt className="inline font-semibold">Geldiğinde ne yapılacak: </dt>
                              <dd className="inline">{stage.missingData.onDataArrival}</dd>
                            </div>
                          </dl>

                          <div className="border-t border-amber-200 pt-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <strong className="flex items-center gap-1.5 text-xs font-semibold text-amber-950">
                                <Database size={14} aria-hidden="true" /> Eksik kaydı sisteme ekle ve akışı devam ettir
                              </strong>
                              <button
                                type="button"
                                onClick={() => fillSynthetic(stage.missingData!.recordType)}
                                className="rounded border border-amber-400 bg-white px-2.5 py-1 text-xs font-semibold text-amber-950 hover:bg-amber-100"
                              >
                                Sentetik kayıt doldur
                              </button>
                            </div>
                            <form
                              className="mt-2 grid gap-2 sm:grid-cols-2"
                              onSubmit={event => {
                                event.preventDefault();
                                void handleSubmitExternalRecord(stage.missingData!.recordType, true);
                              }}
                            >
                              <input
                                className={control}
                                placeholder="Kayıt başlığı"
                                value={recTitle}
                                onChange={e => setRecTitle(e.target.value)}
                              />
                              <input
                                className={control}
                                placeholder="Kaynak (ör. OSB Sayaç Sistemi)"
                                value={recSource}
                                onChange={e => setRecSource(e.target.value)}
                              />
                              {missingType === 'reactive_meter' && (
                                <>
                                  <input
                                    className={control}
                                    type="number"
                                    step="0.1"
                                    placeholder="Endüktif oran (%)"
                                    value={inductivePct}
                                    onChange={e => setInductivePct(e.target.value)}
                                  />
                                  <input
                                    className={control}
                                    type="number"
                                    step="0.1"
                                    placeholder="Kapasitif oran (%)"
                                    value={capacitivePct}
                                    onChange={e => setCapacitivePct(e.target.value)}
                                  />
                                  <input
                                    className={control + ' sm:col-span-2'}
                                    placeholder="Kompanzasyon panosu durumu"
                                    value={panelStatus}
                                    onChange={e => setPanelStatus(e.target.value)}
                                  />
                                </>
                              )}
                              {missingType === 'tariff_breakdown' && (
                                <>
                                  <input
                                    className={control}
                                    type="number"
                                    step="0.01"
                                    placeholder="Tarife birim fiyatı (TL/kWh)"
                                    value={tariffUnit}
                                    onChange={e => setTariffUnit(e.target.value)}
                                  />
                                  <input
                                    className={control}
                                    type="number"
                                    step="0.01"
                                    placeholder="Dağıtım bedeli (TL)"
                                    value={distFee}
                                    onChange={e => setDistFee(e.target.value)}
                                  />
                                </>
                              )}
                              <input
                                className={control + ' sm:col-span-2'}
                                placeholder="Doğrulama notu"
                                value={recNotes}
                                onChange={e => setRecNotes(e.target.value)}
                              />
                              <div className="sm:col-span-2">
                                <button type="submit" disabled={resumeBusy} className={primary}>
                                  <PlayCircle size={15} aria-hidden="true" />
                                  {resumeBusy ? 'Kaydediliyor ve devam ettiriliyor…' : 'Kaydı ekle ve bekleyen adımdan devam et'}
                                </button>
                              </div>
                            </form>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <section aria-labelledby="task-assignment" className={panel}>
          <h2 id="task-assignment" className="font-headline text-xl font-semibold">
            Sorumlu ve durum
          </h2>
          <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
            <dt className="text-on-surface-variant">Sorumlu</dt>
            <dd className="flex items-center gap-2 font-semibold">
              {task.agentId ? <Bot size={17} aria-hidden="true" /> : <UserRound size={17} aria-hidden="true" />}
              <span className="break-words">{task.owner}</span>
            </dd>
            <dt className="text-on-surface-variant">Son tarih</dt>
            <dd>{dateFormat.format(new Date(task.dueDate + 'T00:00:00Z'))}</dd>
            <dt className="text-on-surface-variant">Fatura dönemi</dt>
            <dd>
              {invoice ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedInvoiceId(invoice.id);
                    setActiveTab('analiz');
                  }}
                  className="inline-flex items-center gap-1 text-left font-semibold text-primary hover:underline"
                >
                  {invoice.period} <ArrowUpRight size={14} aria-hidden="true" />
                </button>
              ) : (
                task.period ?? 'Bağlı fatura yok'
              )}
            </dd>
          </dl>
          <label className="mt-3 grid gap-1 text-sm">
            Görev durumu
            <select
              value={task.status}
              onChange={event => updateTaskStatus(task.id, event.target.value as ControlTaskStatus)}
              className={control}
            >
              {Object.entries(taskStatuses).map(([id, title]) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </select>
          </label>
          {!editingOwner ? (
            <button
              type="button"
              className={button + ' mt-3'}
              onClick={() => {
                setAssignee(task.agentId ? 'agent' : 'person');
                setOwner(task.agentId ? '' : task.owner);
                setAgentId(task.agentId ?? 'reactive');
                setEditingOwner(true);
                setMessage('');
              }}
            >
              Sorumluyu değiştir
            </button>
          ) : (
            <form
              className="mt-3 grid gap-2 border-t border-outline-variant pt-3"
              onSubmit={event => {
                event.preventDefault();
                if (
                  !reassignTask(
                    task.id,
                    owner,
                    assignee === 'agent' ? agentId : undefined,
                    assignee === 'agent' ? newInvoiceId : undefined,
                  )
                )
                  return;
                setEditingOwner(false);
                setMessage('Sorumlu güncellendi.');
              }}
            >
              <label className="grid gap-1 text-sm">
                Yeni atama türü
                <select className={control} value={assignee} onChange={event => setAssignee(event.target.value)}>
                  <option value="person">Kişi</option>
                  <option value="agent" disabled={!invoice && !visibleInvoices.length}>
                    AI ajanı
                  </option>
                </select>
              </label>
              {assignee === 'agent' ? (
                <label className="grid gap-1 text-sm">
                  Yeni sorumlu ajan
                  <select
                    className={control}
                    value={agentId}
                    onChange={event => setAgentId(event.target.value as ControlAgentId)}
                  >
                    {Object.entries(controlAgents).map(([id, agent]) => (
                      <option key={id} value={id}>
                        {agent.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="grid gap-1 text-sm">
                  Yeni sorumlu kişi
                  <input
                    className={control}
                    required
                    maxLength={100}
                    value={owner}
                    onChange={event => setOwner(event.target.value)}
                  />
                </label>
              )}
              {!invoice && assignee === 'agent' && (
                <label className="grid gap-1 text-sm">
                  Ajanın inceleyeceği fatura
                  <select
                    className={control}
                    required
                    value={newInvoiceId}
                    onChange={event => setNewInvoiceId(event.target.value)}
                  >
                    <option value="">Fatura seç</option>
                    {[...visibleInvoices].reverse().map(item => (
                      <option value={item.id} key={item.id}>
                        {item.period}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={primary}>
                  Atamayı kaydet
                </button>
                <button type="button" className={button} onClick={() => setEditingOwner(false)}>
                  Vazgeç
                </button>
              </div>
            </form>
          )}
          {message && (
            <p className="mt-2 text-sm text-success" role="status">
              {message}
            </p>
          )}
        </section>
      </div>

      {(activeAgent || task.agentResult) && (
        <section className={panel} aria-labelledby="task-agent-output">
          <h2 id="task-agent-output" className="font-headline text-xl font-semibold">
            Ajan özeti
          </h2>
          {activeAgent && <p className="mt-2 text-sm text-on-surface-variant">{activeAgent.scope}</p>}
          {activeAgent && invoice && !task.managerPlan && (
            <button type="button" className={button + ' mt-2'} onClick={() => runTaskAnalysis(task.id)}>
              <Bot size={17} aria-hidden="true" />
              {task.agentResult && resultAgent === task.agentId ? 'Analizi yeniden çalıştır' : 'Yerel analizi çalıştır'}
            </button>
          )}
          {task.agentResult && (
            <div className="mt-3 rounded-lg bg-surface-container-low p-3 text-sm" role="status">
              <strong>{resultAgent ? controlAgents[resultAgent].name : 'Ajan çıktısı'}</strong>
              <p className="mt-1">{task.agentResult}</p>
            </div>
          )}
        </section>
      )}

      <section className={panel} aria-labelledby="task-activity">
        <h2 id="task-activity" className="font-headline text-xl font-semibold">
          İşlem geçmişi
        </h2>
        <form
          className="mt-3 grid gap-2"
          onSubmit={event => {
            event.preventDefault();
            if (!note.trim()) return;
            addTaskNote(task.id, note);
            setNote('');
          }}
        >
          <label className="grid gap-1 text-sm">
            Süreç notu
            <textarea
              className={control + ' py-2'}
              value={note}
              onChange={event => setNote(event.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="Gözlemi, dayanağı veya bir sonraki adımı yaz."
            />
          </label>
          <button type="submit" className={primary + ' w-fit'} disabled={!note.trim()}>
            Not ekle
          </button>
        </form>
        {task.activity?.length ? (
          <ol className="mt-3 divide-y divide-outline-variant">
            {[...task.activity].reverse().map(item => (
              <li key={item.id} className="py-2 text-sm">
                <time dateTime={item.createdAt} className="text-xs text-on-surface-variant">
                  {timestampFormat.format(new Date(item.createdAt))}
                </time>
                <p className="mt-1 whitespace-pre-wrap break-words">
                  {item.kind === 'note' && <strong>Not · </strong>}
                  {item.text}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-3 text-sm text-on-surface-variant">Henüz işlem kaydı yok.</p>
        )}
      </section>
    </main>
  );
}
