export const SPECIALIST_IDS = ['cost', 'reactive', 'reading', 'quality'] as const;
export type SpecialistId = typeof SPECIALIST_IDS[number];

export const SPECIALIST_LABELS: Record<SpecialistId, string> = {
  cost: 'Maliyet',
  reactive: 'Reaktif enerji',
  reading: 'Sayaç okuma',
  quality: 'Veri kalitesi',
};

export const MAX_AGENT_QUESTION = 300;
export const MAX_AGENT_FACT = 1200;
export const MAX_AGENT_ANSWER = 2400;

export interface AgentQuestion {
  question: string;
  facts: Record<SpecialistId, string>;
}

export interface AgentAnswer {
  text: string;
  specialists: SpecialistId[];
}

export interface AgentStatus {
  available: boolean;
  requiresAccessCode: boolean;
}
