export type NavTab = 'bugun' | 'analiz' | 'kayip' | 'raporlar' | 'ayarlar';

export type MetricKey = 'tutar' | 'kwh' | 'gunluk' | 'reaktif';

export type ReportTemplateKey = 'yonetici' | 'teknik';

export type FindingKey = 'reaktif' | 'okuma' | 'maliyet';

export interface InvoiceRecord {
  id: string;
  period: string;
  readingDays: number;
  totalKwh: number;
  totalAmount: number;
  reactiveFee: number;
  isSample?: boolean;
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
