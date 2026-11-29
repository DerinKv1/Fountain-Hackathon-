import { Bot } from 'lucide-react';
import { useVoltShield } from '../../context/VoltShieldContext';
import { STARTER_QUESTIONS } from '../../lib/assistant/types';
import { useAssistantUi } from './AssistantUiContext';

export function OverviewAssistantCard() {
  const { openAssistant } = useAssistantUi();
  const { settings, comparison } = useVoltShield();
  return (
    <section aria-labelledby="overview-assistant" className="min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5 md:col-span-12">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id="overview-assistant" className="flex items-center gap-2 font-headline text-lg font-semibold"><Bot size={20} aria-hidden="true" /> VoltShield Asistanı</h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            {settings.facilityName}{comparison ? ` · ${comparison.current.period}` : ''} verilerinden yanıt verir.
          </p>
        </div>
        <button type="button" onClick={() => openAssistant()}
          className="min-h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary">Sohbeti aç</button>
      </div>
      <ul className="mt-3 flex flex-wrap gap-2">
        {STARTER_QUESTIONS.map(q => (
          <li key={q}><button type="button" onClick={() => openAssistant(q)}
            className="min-h-9 rounded-full border border-outline-variant px-3 text-sm hover:bg-surface-container-low">{q}</button></li>
        ))}
      </ul>
    </section>
  );
}
