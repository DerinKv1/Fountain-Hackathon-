import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useReducedMotion } from 'motion/react';
import { Bot, Send, Trash2 } from 'lucide-react';
import { useVoltShield } from '../../context/VoltShieldContext';
import { askVoltShieldAssistant, loadChat, saveChat } from '../../lib/assistant/assistantEngine';
import { getAgentStatus, requestAgentAnswer } from '../../lib/assistant/agentClient';
import { MAX_AGENT_QUESTION } from '../../lib/assistant/agentContracts';
import type { AgentStatus } from '../../lib/assistant/agentContracts';
import { buildAgentReply, prepareAgentQuestion } from '../../lib/assistant/agentContext';
import { STARTER_QUESTIONS } from '../../lib/assistant/types';
import type { AssistantContext, ChatMessage } from '../../lib/assistant/types';
import { getInvoiceHistory } from '../../utils/invoiceHistory';
import { InvoicePeriodPicker } from '../InvoicePeriodPicker';
import { AssistantMessageCard } from './AssistantMessageCard';
import ThoughtLine from './ThoughtLine';
import { useAssistantUi } from './AssistantUiContext';

const THINKING_STEPS = [
  'Soru okunuyor',
  'Tesis ve fatura verileri taranıyor',
  'Yanıt hazırlanıyor',
];

const AGENT_NOTICE = {
  access: 'Ajan erişim kodu kabul edilmedi. Yerel asistan yanıtladı.',
  unsupported: 'Yerel asistan bu soruyu yanıtladı.',
  unavailable: 'Uzman ajanlara ulaşılamadı. Yerel asistan yanıtladı.',
};

function createChatId() {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function AsistanView() {
  const { pending, clearPending } = useAssistantUi();
  const {
    companyInvoices, facilities, facilityId, comparison, tasks, settings, visibleInvoices,
    setActiveTab, setAnalysisMetric, openAddModal, setSelectedInvoiceId, addTask, navigateToReport,
  } = useVoltShield();
  const reduceMotion = useReducedMotion();
  const [agentStatus, setAgentStatus] = useState<AgentStatus | null>(null);
  const [useAgents, setUseAgents] = useState(false);
  const [accessCode, setAccessCode] = useState('');
  const [agentNotice, setAgentNotice] = useState('');
  const requestRef = useRef<AbortController | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(loadChat);
  const [draft, setDraft] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [showThought, setShowThought] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const lastNonce = useRef(0);
  const timerRef = useRef<number | null>(null);

  const selected = comparison?.current;
  const history = useMemo(() => getInvoiceHistory(visibleInvoices, selected?.id ?? ''), [visibleInvoices, selected?.id]);
  const ctx = useMemo<AssistantContext>(() => ({
    facilities, invoices: companyInvoices, facilityId, selectedInvoice: selected, tasks,
  }), [facilities, companyInvoices, facilityId, selected, tasks]);
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;

  const computeThinkMs = (q: string, answer: ReturnType<typeof askVoltShieldAssistant>) => {
    const base =
      answer.kind === 'live' ? 1450 + Math.min(answer.evidence.length * 140, 700)
      : answer.kind === 'kb' ? 1050 + Math.min(answer.text.length * 4, 650)
      : 850;
    const queryFactor = Math.min(q.length * 8, 350);
    const jitter = Math.round(Math.random() * 550);
    return base + queryFactor + jitter;
  };

  const ask = (text: string) => {
    const q = text.trim();
    if (!q || timerRef.current !== null || requestRef.current) return false;
    const context = ctxRef.current;
    const local = askVoltShieldAssistant(q, context);
    const agentEnabled = Boolean(useAgents && agentStatus?.available);
    const prepared = agentEnabled ? prepareAgentQuestion(q, context) : null;
    const code = accessCode.trim();
    if (prepared && agentStatus?.requiresAccessCode && !/^[!-~]{16,128}$/.test(code)) {
      setAgentNotice('Uzman ajanları kullanmak için geçerli erişim kodunu girin.');
      return false;
    }

    const addReply = (reply: Omit<ChatMessage, 'id' | 'role' | 'createdAt'>) => {
      setMessages(prev => [...prev, { id: createChatId(), role: 'assistant', ...reply, createdAt: new Date().toISOString() }]);
      setIsStreaming(false);
    };
    setAgentNotice('');
    setMessages(prev => [...prev, { id: createChatId(), role: 'user', text: q, evidence: [], kind: 'live', createdAt: new Date().toISOString() }]);
    setIsStreaming(true);
    if (prepared) {
      setShowThought(false);
      const controller = new AbortController();
      requestRef.current = controller;
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(25_000)]);
      const facility = context.facilities.find(item => item.id === context.facilityId)?.name ?? 'Seçili tesis';
      void requestAgentAnswer(prepared.request, code, signal).catch(() => ({ error: 'unavailable' as const }))
        .then(result => {
          if (requestRef.current !== controller) return;
          requestRef.current = null;
          if ('answer' in result) {
            addReply({
              ...buildAgentReply(result.answer, prepared.evidence),
              specialists: result.answer.specialists,
              agentScope: facility + ' · ' + prepared.period,
            });
          } else {
            setAgentNotice(AGENT_NOTICE[result.error]);
            addReply(local);
          }
        });
      return true;
    }
    if (agentEnabled) setAgentNotice(AGENT_NOTICE.unsupported);
    setShowThought(!reduceMotion);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      addReply(local);
    }, computeThinkMs(q, local));
    return true;
  };

  const cancelPending = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    requestRef.current?.abort();
    requestRef.current = null;
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    const controller = new AbortController();
    void getAgentStatus(controller.signal).then(status => {
      if (!controller.signal.aborted) setAgentStatus(status);
    }).catch(() => {});
    return () => { controller.abort(); cancelPending(); };
  }, [cancelPending]);

  useEffect(() => {
    if (!requestRef.current) return;
    cancelPending();
    setIsStreaming(false);
    setAgentNotice('Tesis veya dönem değiştiği için istek iptal edildi.');
  }, [facilityId, selected?.id, cancelPending]);

  useEffect(() => { saveChat(messages); }, [messages]);
  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'end' }); }, [messages, isStreaming]);
  useEffect(() => {
    if (!pending || pending.nonce === lastNonce.current) return;
    // Defer until the initial StrictMode effect replay has completed.
    const handoff = window.setTimeout(() => {
      if (ask(pending.text)) {
        lastNonce.current = pending.nonce;
        clearPending();
      }
    }, 0);
    return () => window.clearTimeout(handoff);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ask(draft)) setDraft('');
  };

  const resetChat = () => {
    cancelPending();
    setIsStreaming(false);
    setShowThought(false);
    setAgentNotice('');
    setMessages([]);
  };

  const onGo = (m: ChatMessage) => {
    if (!m.target) return;
    if (m.kind === 'missing') { openAddModal(); return; }
    if (m.target.metric) setAnalysisMetric(m.target.metric);
    setActiveTab(m.target.tab);
    window.scrollTo(0, 0);
  };

  const onCreateTask = (m: ChatMessage) => {
    if (!m.suggestedTask) return false;
    const due = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    return addTask({
      title: m.suggestedTask.title,
      owner: 'Enerji yöneticisi',
      dueDate: due,
      invoiceId: m.suggestedTask.invoiceId ?? selected?.id,
      agentId: m.suggestedTask.agentId,
    });
  };

  const onCreateReport = (m: ChatMessage) => {
    if (!m.suggestedReport) return;
    navigateToReport(m.suggestedReport.template, m.suggestedReport.invoiceId);
    window.scrollTo(0, 0);
  };

  return (
    <main className="flex w-full min-w-0 max-w-7xl flex-1 flex-col gap-5 p-4 md:p-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 font-headline text-3xl font-bold tracking-tight sm:text-4xl">
            <Bot className="size-8 shrink-0" aria-hidden="true" /> VoltShield Asistanı
          </h1>
          <p className="mt-1 text-sm text-on-surface-variant">{settings.facilityName}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <InvoicePeriodPicker invoices={history.table} selectedId={selected?.id ?? ''} onSelect={setSelectedInvoiceId} />
          <button type="button" onClick={resetChat}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-outline-variant px-3 text-sm font-semibold hover:bg-surface-container-low">
            <Trash2 size={16} aria-hidden="true" /> Yeni sohbet
          </button>
        </div>
      </header>

      {agentStatus?.available && (
        <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest px-3.5 py-2 md:px-4">
          <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-semibold text-on-surface">
            Uzman ajanlar
            <input
              type="checkbox"
              role="switch"
              aria-describedby="agent-disclosure"
              checked={useAgents}
              disabled={isStreaming}
              onChange={event => {
                setUseAgents(event.target.checked);
                setAgentNotice('');
                if (!event.target.checked) setAccessCode('');
              }}
              className="size-5 accent-primary"
            />
          </label>
          <p id="agent-disclosure" className="pb-1 text-xs leading-relaxed text-on-surface-variant">
            Sorunuz ve seçili tesise ait ilgili hesaplanmış özetler OpenAI’ye gönderilir.
          </p>
          {useAgents && agentStatus.requiresAccessCode && (
            <label className="mt-2 block text-sm font-medium text-on-surface">
              Ajan erişim kodu
              <input
                type="password"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={128}
                value={accessCode}
                onChange={event => setAccessCode(event.target.value)}
                className="mt-1 block min-h-11 w-full rounded-xl border border-outline-variant bg-surface px-3 text-base md:max-w-xs"
              />
            </label>
          )}
        </div>
      )}

      <section aria-label="Sohbet" className="flex min-h-[520px] min-w-0 flex-1 flex-col rounded-xl border border-outline-variant bg-surface-container-lowest">
        <div className="flex-1 space-y-3 overflow-y-auto overflow-x-hidden p-4" aria-live="polite" style={{ maxHeight: '60vh' }}>
          {messages.length === 0 && (
            <p className="text-sm text-on-surface-variant">
              Seçili tesis ve dönemdeki faturalarınızdan, ayrıca 500 soruluk bilgi bankasından yanıt veririm. Bir soru seçin veya yazın.
            </p>
          )}
          {(() => {
            const hasSettledAnswer = showThought && !isStreaming && messages.at(-1)?.role === 'assistant';
            const beforeThought = hasSettledAnswer ? messages.slice(0, -1) : messages;
            const settledAnswer = hasSettledAnswer ? messages[messages.length - 1] : null;
            return (
              <>
                {beforeThought.map(m => <AssistantMessageCard key={m.id} message={m} onGo={onGo} onCreateTask={onCreateTask} onCreateReport={onCreateReport} />)}
                {isStreaming && !showThought && <p role="status" className="text-sm text-on-surface-variant">Yanıt hazırlanıyor…</p>}
                {showThought && (
                  <ThoughtLine
                    key="active-thought"
                    working={isStreaming}
                    steps={THINKING_STEPS}
                    label="Düşünüyor…"
                    doneLabel="Düşünme süresi"
                    glyph="sparkle"
                    fontSize={16}
                    breathPeriod={1.6}
                    breathDepth={0.45}
                    settleDuration={350}
                    settleBlur={2}
                    collapsible
                    collapseOnSettle
                    showTimer
                  />
                )}
                {settledAnswer && <AssistantMessageCard key={settledAnswer.id} message={settledAnswer} onGo={onGo} onCreateTask={onCreateTask} onCreateReport={onCreateReport} />}
              </>
            );
          })()}
          <div ref={endRef} />
        </div>
        <div className="border-t border-outline-variant p-4">
          {agentNotice && <p role="status" className="mb-2 text-sm text-on-surface-variant">{agentNotice}</p>}
          <div className="mb-3 flex flex-wrap gap-2">
            {STARTER_QUESTIONS.map(q => (
              <button key={q} type="button" disabled={isStreaming} onClick={() => ask(q)}
                className="min-h-9 rounded-full border border-outline-variant px-3 text-sm hover:bg-surface-container-low disabled:opacity-50">{q}</button>
            ))}
          </div>
          <form onSubmit={submit} className="flex gap-2">
            <input value={draft} onChange={e => setDraft(e.target.value)} placeholder="Sorunuzu yazın…" aria-label="Sorunuz"
              maxLength={MAX_AGENT_QUESTION} disabled={isStreaming} className="min-h-11 min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface px-3 text-sm disabled:opacity-60" />
            <button type="submit" aria-label="Gönder" disabled={!draft.trim() || isStreaming}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary disabled:opacity-50">
              <Send size={18} aria-hidden="true" />
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}
