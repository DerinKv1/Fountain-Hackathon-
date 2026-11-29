import { Bot } from 'lucide-react';
import { useAssistantUi } from './AssistantUiContext';

export function AssistantFloatingButton() {
  const { open, openAssistant } = useAssistantUi();
  if (open) return null;
  return (
    <button type="button" onClick={() => openAssistant()} aria-label="VoltShield Asistanını aç"
      className="fixed bottom-4 right-4 z-40 inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
      <Bot size={20} aria-hidden="true" /> <span className="hidden sm:inline">Asistan</span>
    </button>
  );
}
