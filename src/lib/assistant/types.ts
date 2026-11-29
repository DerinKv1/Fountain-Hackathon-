import type { ControlTask, Facility, InvoiceRecord, MetricKey, NavTab } from '../../types/voltshield';

export interface AssistantContext {
  facilities: Facility[];
  invoices: InvoiceRecord[]; // tüm tesisler
  facilityId: string;
  selectedInvoice?: InvoiceRecord;
  tasks: ControlTask[]; // aktif tesis
}

export interface Evidence {
  label: string;
  value: string;
}

export interface AssistantTarget {
  tab: NavTab;
  label: string;
  metric?: MetricKey;
}

export type AnswerKind = 'live' | 'kb' | 'missing' | 'fallback';

export interface AssistantAnswer {
  text: string;
  evidence: Evidence[];
  target?: AssistantTarget;
  kind: AnswerKind;
}

export interface ChatMessage extends AssistantAnswer {
  id: string;
  role: 'user' | 'assistant';
  createdAt: string;
}

export interface KnowledgeEntry {
  id: string;
  question: string;
  answer: string;
  targetScreen: string;
  category: string;
}

export const STARTER_QUESTIONS = [
  'Faturam neden arttı?',
  'Reaktif bedel faturamın yüzde kaçı?',
  'Son altı ayda tüketim nasıl değişti?',
  'Hangi tesisin enerji maliyeti daha yüksek?',
  'Hangi görevleri önce ele almalıyım?',
] as const;
