import { useState } from 'react';
import { ArrowUpRight, BarChart3, Gauge, ShieldCheck, Zap } from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import type { ControlAgentId, ControlTaskStatus } from '../types/voltshield';
import { controlAgents, morningAgents, taskStatuses } from '../utils/taskAnalysis';
import { ControlTaskDetail } from './ControlTaskDetail';
import { MorningReview } from './MorningReview';

const control = 'min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary';
const dateFormat = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeZone: 'UTC' });
const agentIcons = { reactive: Zap, cost: BarChart3, reading: Gauge, quality: ShieldCheck };

export function GorevlerView() {
  const { settings, taskDraft, setTaskDraft, addTask, updateTaskStatus, tasks, visibleInvoices, selectedInvoiceId } = useVoltShield();
  const [taskId, setTaskId] = useState<string | null>(null);
  const [owner, setOwner] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [requestedInvoiceId, setRequestedInvoiceId] = useState<string>();
  const [assignee, setAssignee] = useState<'person' | 'agent'>('person');
  const [preset, setPreset] = useState<ControlAgentId | ''>('');
  const [agent, setAgent] = useState<ControlAgentId>('reactive');
  const [status, setStatus] = useState<ControlTaskStatus | 'all'>('all');
  const [message, setMessage] = useState('');
  const linkedInvoiceId = requestedInvoiceId ?? selectedInvoiceId;
  const agents = morningAgents.map(id => [id, controlAgents[id]] as const);
  const people = [...new Set(tasks.filter(task => !task.agentId).map(task => task.owner))];
  const filtered = status === 'all' ? tasks : tasks.filter(task => task.status === status);
  const selectedTask = tasks.find(task => task.id === taskId);
  if (selectedTask) return <ControlTaskDetail task={selectedTask} onBack={() => {
    setTaskId(null);
    requestAnimationFrame(() => document.getElementById('open-' + selectedTask.id)?.focus());
  }} />;

  return <main className="flex w-full min-w-0 max-w-6xl flex-1 flex-col gap-5 p-4 md:p-8">
    <header><h1 className="font-headline text-3xl font-bold tracking-tight">Kontrol görevleri</h1>
      <p className="mt-1 text-sm text-on-surface-variant">{settings.facilityName} · {tasks.filter(task => task.status !== 'done').length} açık veya işlemde</p>
    </header>
    <MorningReview />
    <section aria-labelledby="agent-team">
      <h2 id="agent-team" className="font-headline text-xl font-semibold">AI ajanları</h2>
      <p className="mt-1 text-sm text-on-surface-variant">Ajanlar fatura göstergelerini yerel kurallarla inceler. Kaynak kayıtları sorumlu ekip doğrular.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{agents.map(([id, item]) => {
        const Icon = agentIcons[id];
        return <article key={id} className="min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
          <span className="mb-3 grid size-9 place-items-center rounded-lg bg-primary-container text-primary"><Icon size={18} aria-hidden="true" /></span>
          <h3 className="text-sm font-semibold">{item.name}</h3>
          <p className="mt-1 text-sm text-on-surface-variant">{item.scope}</p>
        </article>;
      })}</div>
    </section>
    <form className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5" onSubmit={event => {
      event.preventDefault();
      const created = addTask({ title: taskDraft, owner, dueDate,
        invoiceId: linkedInvoiceId || undefined, agentId: assignee === 'agent' ? agent : undefined });
      if (!created) return;
      setOwner(''); setDueDate(''); setPreset(''); setStatus('all');
      setMessage(assignee === 'agent' ? 'Görev ajana atandı.' : 'Görev kişiye atandı.');
    }}>
      <h2 className="font-headline text-lg font-semibold">Görev oluştur</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-sm">Görev şablonu
          <select className={control} value={preset} onChange={event => {
            const next = event.target.value as ControlAgentId | '';
            setPreset(next);
            if (next) { setTaskDraft(controlAgents[next].task); setAgent(next); }
          }}>
            <option value="">Manuel görev</option>
            {agents.map(([id, item]) => <option key={id} value={id}>{item.task}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm">Kontrol konusu<input className={control} required maxLength={240} value={taskDraft} onChange={e => { setTaskDraft(e.target.value); setPreset(''); }} /></label>
        <label className="grid min-w-0 gap-1 text-sm">Atama türü
          <select className={control} value={assignee} onChange={event => setAssignee(event.target.value as 'person' | 'agent')}>
            <option value="person">Kişi</option><option value="agent">AI ajanı</option>
          </select>
        </label>
        {assignee === 'person'
          ? <label className="grid min-w-0 gap-1 text-sm">Sorumlu kişi<input className={control} required list="task-people" maxLength={100} value={owner} onChange={e => setOwner(e.target.value)} />
            <datalist id="task-people">{people.map(person => <option key={person} value={person} />)}</datalist>
          </label>
          : <label className="grid min-w-0 gap-1 text-sm">Sorumlu ajan
            <select value={agent} onChange={event => setAgent(event.target.value as ControlAgentId)} className={control}>
              {agents.map(([id,item]) => <option key={id} value={id}>{item.name}</option>)}
            </select>
          </label>}
        <label className="grid min-w-0 gap-1 text-sm">Bağlı fatura
          <select className={control} value={linkedInvoiceId} required={assignee === 'agent'} onChange={event => setRequestedInvoiceId(event.target.value)}>
            <option value="">{assignee === 'agent' ? 'Fatura seç' : 'Fatura bağlama'}</option>
            {[...visibleInvoices].reverse().map(invoice => <option key={invoice.id} value={invoice.id}>{invoice.period}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm">Son tarih<input className={control} required type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} /></label>
      </div>
      {assignee === 'agent' && <p className="mt-3 text-xs text-on-surface-variant">Atamadan sonra seçili faturada yerel analizi çalıştırıp sonucu görevde inceleyebilirsin.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="submit" className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary">Görevi kaydet</button>
        {message && <p role="status" className="text-sm text-success">{message}</p>}
      </div>
    </form>
    <section className="min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-headline text-lg font-semibold">Görev takibi</h2>
        <label className="flex items-center gap-2 text-sm">Durum filtresi<select className={control} value={status} onChange={e => setStatus(e.target.value as ControlTaskStatus | 'all')}>
          <option value="all">Tümü</option>{Object.entries(taskStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
      </div>
      {filtered.length === 0 ? <p className="mt-3 text-sm text-on-surface-variant">Bu görünümde görev yok.</p>
        : <ul className="mt-3 divide-y divide-outline-variant">{filtered.map(task => <li key={task.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <button id={'open-' + task.id} type="button" onClick={() => setTaskId(task.id)}
            className="group flex min-h-11 min-w-0 flex-1 items-start justify-between gap-2 rounded-lg p-2 text-left hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary">
            <span className="min-w-0">
              <strong className="block break-words text-sm group-hover:text-primary">{task.title}</strong>
              <span className="mt-1 block break-words text-xs text-on-surface-variant">
              {task.agentId ? 'Ajan' : 'Kişi'} · {task.owner} · {dateFormat.format(new Date(task.dueDate + 'T00:00:00Z'))}{task.period ? ' · ' + task.period : ''}
              {task.completedSteps?.length ? ' · ' + task.completedSteps.length + '/4 adım' : ''}
              </span>
            </span>
            <ArrowUpRight size={16} className="shrink-0 text-primary" aria-hidden="true" />
          </button>
          <select className={control + ' max-w-36'} aria-label={task.title + ' durumu'} value={task.status}
            onChange={e => updateTaskStatus(task.id, e.target.value as ControlTaskStatus)}>
            {Object.entries(taskStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </li>)}</ul>}
    </section>
  </main>;
}
