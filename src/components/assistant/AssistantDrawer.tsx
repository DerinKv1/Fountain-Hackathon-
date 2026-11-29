import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Bot, Send, Trash2, X } from 'lucide-react';
import { useVoltShield } from '../../context/VoltShieldContext';
import { askVoltShieldAssistant, loadChat, saveChat } from '../../lib/assistant/assistantEngine';
import { STARTER_QUESTIONS } from '../../lib/assistant/types';
import type { AssistantContext, ChatMessage } from '../../lib/assistant/types';
import { useAssistantUi } from './AssistantUiContext';
import { AssistantMessageCard } from './AssistantMessageCard';

export function AssistantDrawer() {
  const { open, closeAssistant, pending, clearPending } = useAssistantUi();
  const vs = useVoltShield();
  const { companyInvoices, facilities, facilityId, comparison, tasks, settings, setActiveTab, setAnalysisMetric, openAddModal } = vs;
  const [messages, setMessages] = useState<ChatMessage[]>(loadChat);
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const ctx = useMemo<AssistantContext>(() => ({
    facilities, invoices: companyInvoices, facilityId, selectedInvoice: comparison?.current, tasks,
  }), [facilities, companyInvoices, facilityId, comparison, tasks]);
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;

  const ask = (text: string) => {
    const q = text.trim();
    if (!q) return;
    const answer = askVoltShieldAssistant(q, ctxRef.current);
    const now = new Date().toISOString();
    setMessages(prev => [...prev,
      { id: crypto.randomUUID(), role: 'user', text: q, evidence: [], kind: 'live', createdAt: now },
      { id: crypto.randomUUID(), role: 'assistant', ...answer, createdAt: now }]);
  };

  useEffect(() => { saveChat(messages); }, [messages]);
  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'end' }); }, [messages, open]);
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeAssistant(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, closeAssistant]);
  const lastNonce = useRef(0);
  useEffect(() => {
    if (pending && pending.nonce !== lastNonce.current) {
      lastNonce.current = pending.nonce;
      ask(pending.text);
      clearPending();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    ask(draft);
    setDraft('');
  };

  const onGo = (m: ChatMessage) => {
    if (!m.target) return;
    if (m.target.metric) setAnalysisMetric(m.target.metric);
    if (m.kind === 'missing') {
      closeAssistant();
      openAddModal();
      return;
    }
    setActiveTab(m.target.tab);
    window.scrollTo(0, 0);
    if (window.innerWidth < 768) closeAssistant();
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="presentation">
      <button type="button" aria-label="Asistanı kapat" onClick={closeAssistant} className="absolute inset-0 bg-black/40" tabIndex={-1} />
      <aside role="dialog" aria-modal="true" aria-label="VoltShield Asistanı"
        className="relative flex h-full w-full flex-col bg-surface text-on-surface shadow-xl sm:max-w-[420px]">
        <header className="flex items-start justify-between gap-2 border-b border-outline-variant p-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 font-headline text-lg font-semibold"><Bot size={20} aria-hidden="true" /> VoltShield Asistanı</h2>
            <p data-testid="assistant-context" className="mt-1 flex flex-wrap gap-1 text-xs">
              <span className="max-w-full truncate rounded-full bg-primary-container px-2 py-0.5 text-on-primary-container">{settings.facilityName}</span>
              <span className="rounded-full bg-surface-container-low px-2 py-0.5">{comparison?.current.period ?? 'Dönem yok'}</span>
            </p>
          </div>
          <div className="flex shrink-0 gap-1">
            <button type="button" onClick={() => setMessages([])} aria-label="Yeni sohbet" title="Yeni sohbet"
              className="inline-flex size-10 items-center justify-center rounded hover:bg-surface-container-low"><Trash2 size={18} aria-hidden="true" /></button>
            <button type="button" onClick={closeAssistant} aria-label="Kapat" title="Kapat"
              className="inline-flex size-10 items-center justify-center rounded hover:bg-surface-container-low"><X size={20} aria-hidden="true" /></button>
          </div>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto overflow-x-hidden p-3" aria-live="polite">
          {messages.length === 0 && (
            <p className="text-sm text-on-surface-variant">Seçili tesis ve dönemdeki verilerinizden yanıt veririm. Bir soru seçin veya yazın.</p>
          )}
          {messages.map(m => <AssistantMessageCard key={m.id} message={m} onGo={onGo} />)}
          <div ref={endRef} />
        </div>

        <div className="border-t border-outline-variant p-3">
          <div className="mb-2 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
            {STARTER_QUESTIONS.map(q => (
              <button key={q} type="button" onClick={() => ask(q)}
                className="min-h-8 rounded-full border border-outline-variant px-2.5 text-xs hover:bg-surface-container-low">{q}</button>
            ))}
          </div>
          <form onSubmit={submit} className="flex gap-2">
            <input ref={inputRef} value={draft} onChange={e => setDraft(e.target.value)} placeholder="Sorunuzu yazın…" aria-label="Sorunuz"
              maxLength={300} className="min-h-10 min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm" />
            <button type="submit" aria-label="Gönder" disabled={!draft.trim()}
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary disabled:opacity-50"><Send size={18} aria-hidden="true" /></button>
          </form>
        </div>
      </aside>
    </div>
  );
}
