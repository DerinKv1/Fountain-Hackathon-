import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Bot, Check, UserRound } from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import type { ControlAgentId, ControlTask, ControlTaskStatus } from '../types/voltshield';
import { controlAgents, getTaskRoadmap, taskStatuses } from '../utils/taskAnalysis';

const panel = 'min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5';
const control = 'min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary';
const button = 'inline-flex min-h-11 w-fit items-center gap-2 rounded-lg border border-outline-variant px-3 py-2 text-sm font-semibold text-primary hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50';
const primary = 'min-h-11 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50';
const dateFormat = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeZone: 'UTC' });
const timestampFormat = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });

export function ControlTaskDetail({ task, onBack }: { task: ControlTask; onBack: () => void }) {
  const { settings, visibleInvoices, updateTaskStatus, runTaskAnalysis, setTaskStep, addTaskNote,
    reassignTask, setSelectedInvoiceId, selectedInvoiceId, setActiveTab } = useVoltShield();
  const heading = useRef<HTMLHeadingElement>(null);
  const [note, setNote] = useState('');
  const [editingOwner, setEditingOwner] = useState(false);
  const [assignee, setAssignee] = useState(task.agentId ? 'agent' : 'person');
  const [owner, setOwner] = useState(task.agentId ? '' : task.owner);
  const [agentId, setAgentId] = useState<ControlAgentId>(task.agentId ?? 'reactive');
  const [newInvoiceId, setNewInvoiceId] = useState(selectedInvoiceId);
  const [message, setMessage] = useState('');
  const invoice = visibleInvoices.find(item => item.id === task.invoiceId);
  const stages = getTaskRoadmap(task.agentId);
  const completed = stages.filter(step => task.completedSteps?.includes(step.id)).length;
  const resultAgent = task.agentResultBy ?? task.agentId;
  const activeAgent = task.agentId ? controlAgents[task.agentId] : null;

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, []);

  return <main className="flex w-full min-w-0 max-w-6xl flex-1 flex-col gap-5 p-4 md:p-8">
    <header className="space-y-2">
      <button type="button" onClick={onBack} className={button}><ArrowLeft size={16} aria-hidden="true" /> Görev takibine dön</button>
      <p className="text-sm font-medium text-on-surface-variant">{settings.facilityName} · Görev ayrıntısı</p>
      <h1 tabIndex={-1} ref={heading} className="break-words font-headline text-2xl font-bold tracking-tight sm:text-3xl">{task.title}</h1>
    </header>

    <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section aria-labelledby="task-roadmap" className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="task-roadmap" className="font-headline text-xl font-semibold">Süreç yol haritası</h2>
          <span className="text-sm font-semibold text-primary">{completed} / {stages.length} adım</span>
        </div>
        <progress className="mt-3 h-2 w-full accent-primary" max={stages.length} value={completed} aria-label="Tamamlanan yol haritası adımları" />
        <ol className="mt-4 space-y-2">
          {stages.map((stage, index) => {
            const checked = Boolean(task.completedSteps?.includes(stage.id));
            return <li key={stage.id}>
              <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border border-outline-variant p-3 hover:bg-surface-container-low">
                <span className={'grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ' + (checked ? 'bg-primary text-on-primary' : 'bg-primary-container text-on-primary-container')} aria-hidden="true">
                  {checked ? <Check size={15} /> : index + 1}
                </span>
                <span className="min-w-0 flex-1"><strong className="block text-sm">{stage.label}</strong>
                  <span className="mt-1 block text-sm text-on-surface-variant">{stage.description}</span>
                </span>
                <input type="checkbox" className="mt-1 size-4 shrink-0 accent-primary" aria-label={stage.label}
                  checked={checked} onChange={event => setTaskStep(task.id, stage.id, event.target.checked)} />
              </label>
            </li>;
          })}
        </ol>
      </section>

      <section aria-labelledby="task-assignment" className={panel}>
        <h2 id="task-assignment" className="font-headline text-xl font-semibold">Sorumlu ve durum</h2>
        <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
          <dt className="text-on-surface-variant">Sorumlu</dt>
          <dd className="flex items-center gap-2 font-semibold">
            {task.agentId ? <Bot size={17} aria-hidden="true" /> : <UserRound size={17} aria-hidden="true" />}
            <span className="break-words">{task.owner}</span>
          </dd>
          <dt className="text-on-surface-variant">Son tarih</dt><dd>{dateFormat.format(new Date(task.dueDate + 'T00:00:00Z'))}</dd>
          <dt className="text-on-surface-variant">Fatura dönemi</dt>
          <dd>{invoice ? <button type="button" onClick={() => { setSelectedInvoiceId(invoice.id); setActiveTab('analiz'); }}
            className="inline-flex items-center gap-1 text-left font-semibold text-primary hover:underline">
            {invoice.period} <ArrowUpRight size={14} aria-hidden="true" />
          </button> : task.period ?? 'Bağlı fatura yok'}</dd>
        </dl>
        <label className="mt-3 grid gap-1 text-sm">Görev durumu
          <select value={task.status} onChange={event => updateTaskStatus(task.id, event.target.value as ControlTaskStatus)} className={control}>
            {Object.entries(taskStatuses).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
          </select>
        </label>
        {!editingOwner ? <button type="button" className={button + ' mt-3'} onClick={() => {
          setAssignee(task.agentId ? 'agent' : 'person'); setOwner(task.agentId ? '' : task.owner);
          setAgentId(task.agentId ?? 'reactive'); setEditingOwner(true); setMessage('');
        }}>Sorumluyu değiştir</button>
        : <form className="mt-3 grid gap-2 border-t border-outline-variant pt-3" onSubmit={event => {
          event.preventDefault();
          if (!reassignTask(task.id, owner, assignee === 'agent' ? agentId : undefined, assignee === 'agent' ? newInvoiceId : undefined)) return;
          setEditingOwner(false); setMessage('Sorumlu güncellendi.');
        }}>
          <label className="grid gap-1 text-sm">Yeni atama türü
            <select className={control} value={assignee} onChange={event => setAssignee(event.target.value)}>
              <option value="person">Kişi</option><option value="agent" disabled={!invoice && !visibleInvoices.length}>AI ajanı</option>
            </select>
          </label>
          {assignee === 'agent' ? <label className="grid gap-1 text-sm">Yeni sorumlu ajan
            <select className={control} value={agentId} onChange={event => setAgentId(event.target.value as ControlAgentId)}>
              {Object.entries(controlAgents).map(([id, agent]) => <option key={id} value={id}>{agent.name}</option>)}
            </select>
          </label> : <label className="grid gap-1 text-sm">Yeni sorumlu kişi
            <input className={control} required maxLength={100} value={owner} onChange={event => setOwner(event.target.value)} />
          </label>}
          {!invoice && assignee === 'agent' && <label className="grid gap-1 text-sm">Ajanın inceleyeceği fatura
            <select className={control} required value={newInvoiceId} onChange={event => setNewInvoiceId(event.target.value)}>
              <option value="">Fatura seç</option>
              {[...visibleInvoices].reverse().map(item => <option value={item.id} key={item.id}>{item.period}</option>)}
            </select>
          </label>}
          <div className="flex flex-wrap gap-2"><button type="submit" className={primary}>Atamayı kaydet</button>
            <button type="button" className={button} onClick={() => setEditingOwner(false)}>Vazgeç</button></div>
        </form>}
        {message && <p className="mt-2 text-sm text-success" role="status">{message}</p>}
      </section>
    </div>

    {(activeAgent || task.agentResult) && <section className={panel} aria-labelledby="task-agent-output">
      <h2 id="task-agent-output" className="font-headline text-xl font-semibold">Ajan incelemesi</h2>
      {activeAgent && <p className="mt-2 text-sm text-on-surface-variant">{activeAgent.scope} Analiz yerel fatura kurallarıyla çalışır.</p>}
      {activeAgent && invoice && <button type="button" className={button + ' mt-2'} onClick={() => runTaskAnalysis(task.id)}>
        <Bot size={17} aria-hidden="true" />{task.agentResult && resultAgent === task.agentId ? 'Analizi yeniden çalıştır' : 'Yerel analizi çalıştır'}
      </button>}
      {task.agentResult && <div className="mt-3 rounded-lg bg-surface-container-low p-3 text-sm" role="status">
        <strong>{resultAgent ? controlAgents[resultAgent].name : 'Ajan çıktısı'}</strong>
        <p className="mt-1">{task.agentResult}</p>
      </div>}
    </section>}

    <section className={panel} aria-labelledby="task-activity">
      <h2 id="task-activity" className="font-headline text-xl font-semibold">İşlem geçmişi</h2>
      <form className="mt-3 grid gap-2" onSubmit={event => {
        event.preventDefault(); if (!note.trim()) return;
        addTaskNote(task.id, note); setNote('');
      }}>
        <label className="grid gap-1 text-sm">Süreç notu
          <textarea className={control + ' py-2'} value={note} onChange={event => setNote(event.target.value)} rows={3} maxLength={2000}
            placeholder="Gözlemi, dayanağı veya bir sonraki adımı yaz." />
        </label>
        <button type="submit" className={primary + ' w-fit'} disabled={!note.trim()}>Not ekle</button>
      </form>
      {task.activity?.length ? <ol className="mt-3 divide-y divide-outline-variant">
        {[...task.activity].reverse().map(item => <li key={item.id} className="py-2 text-sm">
          <time dateTime={item.createdAt} className="text-xs text-on-surface-variant">{timestampFormat.format(new Date(item.createdAt))}</time>
          <p className="mt-1 whitespace-pre-wrap break-words">{item.kind === 'note' && <strong>Not · </strong>}{item.text}</p>
        </li>)}
      </ol> : <p className="mt-3 text-sm text-on-surface-variant">Henüz işlem kaydı yok.</p>}
    </section>
  </main>;
}
