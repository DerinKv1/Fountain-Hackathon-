import { useState } from 'react';
import { ArrowUpRight, Bot, Check, ClipboardPlus, FileText } from 'lucide-react';
import { SPECIALIST_LABELS } from '../../lib/assistant/agentContracts';
import type { ChatMessage } from '../../lib/assistant/types';

const sourceLabel = { live: 'Canlı hesap', kb: 'Bilgi bankası', missing: 'Veri eksik', fallback: 'Eşleşme yok' } as const;

interface CardProps {
  message: ChatMessage;
  onGo: (m: ChatMessage) => void;
  onCreateTask?: (m: ChatMessage) => boolean;
  onCreateReport?: (m: ChatMessage) => void;
}

export function AssistantMessageCard({ message, onGo, onCreateTask, onCreateReport }: CardProps) {
  const [taskCreated, setTaskCreated] = useState(false);
  if (message.role === 'user') {
    return <div className="ml-auto max-w-[85%] break-words rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-on-primary">{message.text}</div>;
  }
  const specialists = Array.isArray(message.specialists)
    ? message.specialists.filter(id => Object.hasOwn(SPECIALIST_LABELS, id)) : [];
  const warn = message.kind === 'missing';
  const hasActions = Boolean(message.target || (message.suggestedTask && onCreateTask) || (message.suggestedReport && onCreateReport));
  return (
    <div className={'max-w-full min-w-0 rounded-2xl rounded-bl-sm border p-3 text-sm ' + (warn ? 'border-amber-400 bg-amber-50' : 'border-outline-variant bg-surface-container-lowest')}>
      <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant">
        <Bot size={14} aria-hidden="true" />
        {specialists.length > 0 ? 'Yönetici ajan' : 'VoltShield Asistanı · ' + sourceLabel[message.kind]}
      </p>
      <p className="break-words leading-relaxed">{message.text}</p>
      {specialists.length > 0 && (
        <p className="mt-1 break-words text-xs text-on-surface-variant">
          {message.agentScope && <span className="block">{message.agentScope}</span>}
          Katılan uzmanlar: {specialists.map(id => SPECIALIST_LABELS[id]).join(' · ')}
        </p>
      )}
      {message.evidence.length > 0 && (
        <dl className="mt-2 grid gap-1.5 rounded-lg bg-surface-container-low p-2">
          <dt className="sr-only">Dayanak rakamlar</dt>
          {message.evidence.map((e, i) => (
            <div key={i} className="flex min-w-0 flex-wrap justify-between gap-x-3 text-xs">
              <dt className="text-on-surface-variant">{e.label}</dt>
              <dd className="break-words font-semibold tabular-nums">{e.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {hasActions && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {message.target && (
            <button type="button" onClick={() => onGo(message)}
              className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-sm font-semibold text-primary hover:bg-primary-container/50 focus-visible:outline-2 focus-visible:outline-primary">
              {message.target.label} <ArrowUpRight size={16} aria-hidden="true" />
            </button>
          )}
          {message.suggestedTask && onCreateTask && (
            <button type="button" disabled={taskCreated}
              onClick={() => { if (onCreateTask(message)) setTaskCreated(true); }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-outline-variant bg-surface px-2.5 text-xs font-semibold hover:bg-surface-container-low disabled:border-primary/40 disabled:bg-primary-container/60 disabled:text-on-primary-container">
              {taskCreated ? <Check size={14} aria-hidden="true" /> : <ClipboardPlus size={14} aria-hidden="true" />}
              {taskCreated ? 'Görev açıldı' : 'Görev aç'}
            </button>
          )}
          {message.suggestedReport && onCreateReport && (
            <button type="button" onClick={() => onCreateReport(message)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-outline-variant bg-surface px-2.5 text-xs font-semibold hover:bg-surface-container-low">
              <FileText size={14} aria-hidden="true" /> Rapor hazırla
            </button>
          )}
        </div>
      )}
    </div>
  );
}
