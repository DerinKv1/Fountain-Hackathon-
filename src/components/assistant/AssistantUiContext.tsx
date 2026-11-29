import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useVoltShield } from '../../context/VoltShieldContext';

interface AssistantUi {
  pending: { text: string; nonce: number } | null;
  openAssistant: (question?: string) => void;
  clearPending: () => void;
}

const Ctx = createContext<AssistantUi | null>(null);

export function AssistantUiProvider({ children }: { children: React.ReactNode }) {
  const { setActiveTab } = useVoltShield();
  const [pending, setPending] = useState<AssistantUi['pending']>(null);
  const openAssistant = useCallback((question?: string) => {
    if (question) setPending({ text: question, nonce: Date.now() });
    setActiveTab('asistan');
    window.scrollTo(0, 0);
  }, [setActiveTab]);
  const clearPending = useCallback(() => setPending(null), []);
  const value = useMemo(() => ({ pending, openAssistant, clearPending }), [pending, openAssistant, clearPending]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAssistantUi(): AssistantUi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAssistantUi must be used within AssistantUiProvider');
  return v;
}
