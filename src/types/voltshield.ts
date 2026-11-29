export type NavTab = 'genel' | 'bugun' | 'analiz' | 'kayip' | 'gorevler' | 'raporlar' | 'asistan' | 'ayarlar';

export type MetricKey = 'tutar' | 'kwh' | 'gunluk' | 'reaktif';

export type ReportTemplateKey = 'yonetici' | 'teknik' | 'kayip';

export type FindingKey = 'reaktif' | 'okuma' | 'maliyet';

export interface InvoiceRecord {
  id: string;
  period: string;
  readingDays: number;
  totalKwh: number;
  totalAmount: number;
  reactiveFee: number;
  isSample?: boolean;
  facilityId?: string;
}

export interface Facility {
  id: string;
  name: string;
  isSample?: boolean;
}

export type ControlTaskStatus = 'todo' | 'doing' | 'done';
export type ControlAgentId = 'reactive' | 'cost' | 'reading' | 'quality';
export type ControlTaskStep = 'prepare' | 'analyze' | 'verify' | 'close';
export type ReportFormat = 'summary' | 'detailed';

export interface ControlTaskActivity {
  id: string;
  kind: 'event' | 'note';
  text: string;
  createdAt: string;
}

export interface ControlTask {
  id: string;
  facilityId: string;
  invoiceId?: string;
  period?: string;
  title: string;
  owner: string;
  dueDate: string;
  status: ControlTaskStatus;
  agentId?: ControlAgentId;
  agentResult?: string;
  agentResultBy?: ControlAgentId;
  completedSteps?: ControlTaskStep[];
  activity?: ControlTaskActivity[];
}

export interface SavedReport {
  id: string;
  facilityId: string;
  period: string;
  template: ReportTemplateKey;
  title: string;
  body: string;
  createdAt: string;
  isSample: boolean;
  invoice?: InvoiceRecord;
  format?: ReportFormat;
}

export interface BusinessSettings {
  businessName: string;
  businessShortName: string;
  facilityName: string;
  facilityShortName: string;
  comparisonMode: 'consecutive' | 'yoy';
  defaultTemplate: ReportTemplateKey;
  showSampleData: boolean;
}

export interface PeriodComparison {
  current: InvoiceRecord;
  previous: InvoiceRecord | null;
  currentDailyKwh: number;
  previousDailyKwh: number | null;
  currentUnitCost: number;
  previousUnitCost: number | null;
  amountDiff: number | null;
  amountPct: number | null;
  kwhDiff: number | null;
  kwhPct: number | null;
  daysDiff: number | null;
  daysPct: number | null;
  dailyKwhDiff: number | null;
  dailyKwhPct: number | null;
  reactiveDiff: number | null;
  reactivePct: number | null;
  reactiveSharePct: number;
  unitCostDiff: number | null;
  unitCostPct: number | null;
}

export interface FindingItem {
  key: FindingKey;
  priority: 'Yüksek' | 'Orta' | 'Bilgi';
  priorityBadge: 'Yüksek öncelik' | 'Orta öncelik' | 'Bilgi';
  priorityTone: 'warning' | 'neutral';
  title: string;
  detailTitle: string;
  evidence: string;
  observedAmount: string;
  recommendedAction: string;
  observedData: string;
  neededInfo: string;
  controlDetail: string;
}
