export type NavTab = 'genel' | 'bugun' | 'analiz' | 'kayip' | 'gorevler' | 'raporlar' | 'asistan' | 'ayarlar';

export type MetricKey = 'tutar' | 'kwh' | 'gunluk' | 'reaktif';

export type ReportTemplateKey = 'yonetici' | 'teknik' | 'kayip' | 'surdurulebilirlik';

export type ExecutionStepStatus = 'pending' | 'running' | 'completed' | 'waiting_data' | 'blocked' | 'error';

export type ExternalRecordType =
  | 'reactive_meter'
  | 'tariff_breakdown'
  | 'meter_reading_log'
  | 'raw_invoice_archive';

export interface ExternalEvidenceRecord {
  id: string;
  facilityId: string;
  period: string;
  periodKey: string;
  recordType: ExternalRecordType;
  title: string;
  source: string;
  recordedAt: string;
  isSynthetic?: boolean;
  metrics: {
    inductiveRatioPct?: number;
    capacitiveRatioPct?: number;
    compensationPanelStatus?: string;
    readingStartDate?: string;
    readingEndDate?: string;
    meterSerial?: string;
    tariffUnitPriceTl?: number;
    distributionFeeTl?: number;
    notes?: string;
  };
}

export interface AgentToolCallLog {
  id: string;
  tool:
    | 'read_facility_invoices'
    | 'compute_period_diff'
    | 'inspect_quality_anomalies'
    | 'read_meter_records'
    | 'upsert_control_task'
    | 'append_task_evidence';
  agentId: ControlAgentId | 'manager';
  facilityId: string;
  inputSummary: string;
  outputSummary: string;
  ok: boolean;
  executedAt: string;
}

export interface MissingDataSpec {
  recordType: ExternalRecordType;
  whatIsMissing: string;
  searchedIn: string;
  onDataArrival: string;
}

export interface AutonomousStep {
  id: ControlTaskStep;
  label: string;
  description: string;
  status?: ExecutionStepStatus;
  dependsOn?: ControlTaskStep[];
  executionMode?: 'parallel' | 'sequential';
  action?: string;
  evidence?: string[];
  result?: string;
  nextStep?: string;
  missingData?: MissingDataSpec;
  toolCalls?: AgentToolCallLog[];
  startedAt?: string;
  completedAt?: string;
  inputFingerprint?: string;
}

export interface SpecialistRunState {
  agentId: ControlAgentId;
  status: 'idle' | 'queued' | 'running' | 'completed' | 'waiting_data' | 'skipped' | 'error';
  wave: number;
  executionMode: 'parallel' | 'sequential';
  taskId?: string;
  summary: string;
  toolsUsed: string[];
}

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

export interface ManagerRun {
  id?: string;
  facilityId?: string;
  status: 'running' | 'complete' | 'waiting_data' | 'error';
  period: string;
  periodKey?: string;
  taskIds: string[];
  createdCount: number;
  refreshedCount?: number;
  resumedCount?: number;
  message: string;
  startedAt?: string;
  completedAt?: string;
  modelStatus?: 'available' | 'unavailable';
  modelNote?: string;
  specialists?: Record<ControlAgentId, SpecialistRunState>;
  toolAudit?: AgentToolCallLog[];
}

export interface ControlTask {
  id: string;
  facilityId: string;
  invoiceId?: string;
  period?: string;
  machineId?: string;
  machineName?: string;
  title: string;
  owner: string;
  dueDate: string;
  status: ControlTaskStatus;
  agentId?: ControlAgentId;
  agentResult?: string;
  agentResultBy?: ControlAgentId;
  completedSteps?: ControlTaskStep[];
  activity?: ControlTaskActivity[];
  managerPlan?: {
    runId?: string;
    createdAt: string;
    updatedAt?: string;
    priority: 'high' | 'medium';
    objective?: string;
    executionWave?: number;
    modelStatus?: 'available' | 'unavailable';
    modelNote?: string;
    steps: AutonomousStep[];
  };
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

export interface MachineMeasurementRecord {
  id: string;
  facilityId: string;
  machineId: string;
  machineName: string;
  period: string;
  periodKey?: string;
  operatingCondition: string;
  measuredPowerW?: number | null;
  referencePowerW?: number | null;
  operatingHours?: number | null;
  unitCostOverrideTlPerKwh?: number | null;
  isSynthetic?: boolean;
  recordedAt: string;
  notes?: string;
}

export interface ComputedMachineLoss {
  record: MachineMeasurementRecord;
  isReliable: boolean;
  missingFields: string[];
  lossPowerW: number | null;
  lossEnergyKwh: number | null;
  unitCostTlPerKwh: number | null;
  unitCostSource: 'override' | 'invoice' | 'missing';
  estimatedCostTl: number | null;
  sharePct: number | null;
  color: string;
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
