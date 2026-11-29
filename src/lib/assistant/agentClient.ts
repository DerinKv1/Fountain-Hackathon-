import { MAX_AGENT_ANSWER, SPECIALIST_IDS } from './agentContracts';
import type { AgentAnswer, AgentQuestion, AgentStatus, SpecialistId } from './agentContracts';

const AGENTS_URL = '/api/assistant/agents';

export async function getAgentStatus(signal: AbortSignal): Promise<AgentStatus | null> {
  const response = await fetch(AGENTS_URL, { signal });
  if (!response.ok) return null;

  const data: Partial<AgentStatus> | null = await response.json();
  return typeof data?.available === 'boolean' && typeof data.requiresAccessCode === 'boolean'
    ? { available: data.available, requiresAccessCode: data.requiresAccessCode }
    : null;
}

function isSpecialist(value: unknown): value is SpecialistId {
  return SPECIALIST_IDS.some(id => id === value);
}

type AgentResult = { answer: AgentAnswer } | { error: 'access' | 'unsupported' | 'unavailable' };

export async function requestAgentAnswer(
  request: AgentQuestion,
  accessCode: string,
  signal: AbortSignal,
): Promise<AgentResult> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (accessCode) headers['X-Volt-Assistant-Code'] = accessCode;

  const response = await fetch(AGENTS_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(request),
    signal,
  });
  if (response.status === 401) return { error: 'access' };
  if (response.status === 422) return { error: 'unsupported' };
  if (!response.ok) return { error: 'unavailable' };

  const data: { text?: unknown; specialists?: unknown } | null = await response.json();
  if (typeof data?.text !== 'string' || !data.text.trim() || data.text.length > MAX_AGENT_ANSWER
    || !Array.isArray(data.specialists) || data.specialists.length < 1
    || data.specialists.length > SPECIALIST_IDS.length || !data.specialists.every(isSpecialist)
    || new Set(data.specialists).size !== data.specialists.length) {
    return { error: 'unavailable' };
  }

  return { answer: { text: data.text.trim(), specialists: data.specialists } };
}
