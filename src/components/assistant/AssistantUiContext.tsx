import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

interface AssistantUi {
  open: boolean;
  pending: { text: string; nonce: number } | null;
  openAssistant: (question?: string) => void;
  closeAssistant: () => void;
  clearPending: () => void;
}

const Ctx = createContext<AssistantUi | null>(null);

export function AssistantUiProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<AssistantUi['pending']>(null);
  const openAssistant = useCallback((question?: string) => {
    setOpen(true);
    if (question) setPending({ text: question, nonce: Date.now() });
  }, []);
  const closeAssistant = useCallback(() => setOpen(false), []);
  const clearPending = useCallback(() => setPending(null), []);
  const value = useMemo(() => ({ open, pending, openAssistant, closeAssistant, clearPending }), [open, pending, openAssistant, closeAssistant, clearPending]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAssistantUi(): AssistantUi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAssistantUi must be used within AssistantUiProvider');
  return v;
}
