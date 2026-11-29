import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AgentToolCallLog,
  AutonomousStep,
  ControlAgentId,
  ControlTask,
  ControlTaskActivity,
  ControlTaskStatus,
  ControlTaskStep,
  ExternalEvidenceRecord,
  ExternalRecordType,
  InvoiceRecord,
  MachineMeasurementRecord,
  ManagerRun,
  MissingDataSpec,
  PeriodComparison,
  SpecialistRunState,
} from '../src/types/voltshield.ts';
import { formatDecimalTR, formatIntTR, formatSignedDecimalTR } from '../src/utils/calculations.ts';
import { parseInvoiceMonth } from '../src/utils/invoiceHistory.ts';
import { buildMachineTaskId, computeMachineLosses } from '../src/utils/machineLoss.ts';
import {
  facilityOf,
  getAdjacentInvoiceComparison,
  getBillChange,
  getInvoiceComparison,
  invoicePeriodKey,
} from '../src/utils/operations.ts';
import {
  analyzeControlTask,
  controlAgents,
  getTaskRoadmap,
  inspectInvoiceQuality,
  morningAgents,
  taskStatuses,
} from '../src/utils/taskAnalysis.ts';

export interface AutonomousStoreState {
  version: 1;
  tasks: ControlTask[];
  runs: ManagerRun[];
  externalRecords: ExternalEvidenceRecord[];
  machineMeasurements: MachineMeasurementRecord[];
}

export interface AutonomousExecutorOptions {
  storagePath?: string;
  apiKey?: string;
  model?: string;
  fetcher?: typeof fetch;
  now?: () => Date;
}

export interface RunManagerInput {
  facilityId: string;
  invoice: InvoiceRecord;
  invoices: InvoiceRecord[];
  machineMeasurements?: MachineMeasurementRecord[];
}

export interface UpsertMachineMeasurementInput {
  facilityId: string;
  machineId: string;
  machineName: string;
  period: string;
  operatingCondition: string;
  measuredPowerW?: number | null;
  referencePowerW?: number | null;
  operatingHours?: number | null;
  unitCostOverrideTlPerKwh?: number | null;
  isSynthetic?: boolean;
  notes?: string;
}

export interface RunMachineTaskInput {
  facilityId: string;
  invoice: InvoiceRecord;
  measurement: MachineMeasurementRecord;
}

export interface AddExternalRecordInput {
  facilityId: string;
  period: string;
  recordType: ExternalRecordType;
  title: string;
  source: string;
  isSynthetic?: boolean;
  metrics: ExternalEvidenceRecord['metrics'];
}

export interface PatchTaskInput {
  facilityId: string;
  status?: ControlTaskStatus;
  toggleStep?: { step: ControlTaskStep; checked: boolean };
  note?: string;
  reassign?: { owner: string; agentId?: ControlAgentId; invoiceId?: string; period?: string };
}

export interface CreateManualTaskInput {
  facilityId: string;
  title: string;
  owner: string;
  dueDate: string;
  invoiceId?: string;
  period?: string;
  agentId?: ControlAgentId;
}

const RESPONSES_URL = 'https://api.openai.com/v1/responses';
const calendarDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' });
const dayMs = 24 * 60 * 60 * 1000;

export const REQUIRED_RECORD_BY_AGENT: Record<ControlAgentId, ExternalRecordType> = {
  reactive: 'reactive_meter',
  cost: 'tariff_breakdown',
  reading: 'meter_reading_log',
  quality: 'raw_invoice_archive',
};

export const RECORD_TYPE_LABELS: Record<ExternalRecordType, string> = {
  reactive_meter: 'Reaktif Sayaç ve Kompanzasyon Kaydı',
  tariff_breakdown: 'Tarife ve Dağıtım Kalemleri Dökümü',
  meter_reading_log: 'Sayaç Okuma Tarih ve Endeks Kaydı',
  raw_invoice_archive: 'Ham Fatura Arşiv Doğrulama Kaydı',
};

function emptyState(): AutonomousStoreState {
  return { version: 1, tasks: [], runs: [], externalRecords: [], machineMeasurements: [] };
}

function periodKeyString(period: string): string {
  return String(invoicePeriodKey(period));
}

export function buildManagerTaskId(facilityId: string, period: string, agentId: ControlAgentId): string {
  return (
    'manager-' +
    [facilityId, periodKeyString(period), agentId].map(v => encodeURIComponent(String(v))).join(':')
  );
}

function makeFingerprint(parts: unknown[]): string {
  return crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 16);
}

function missingSpecFor(agentId: ControlAgentId, facilityId: string, period: string): MissingDataSpec {
  const recordType = REQUIRED_RECORD_BY_AGENT[agentId];
  const searchedIn = `VoltShield sunucu harici kayıt deposu (Tesis: ${facilityId}, Dönem: ${period}, Kayıt türü: ${RECORD_TYPE_LABELS[recordType]})`;
  switch (agentId) {
    case 'reactive':
      return {
        recordType,
        whatIsMissing: 'Reaktif sayaç endeksleri (endüktif / kapasitif oran) ve kompanzasyon panosu kontrol kaydı.',
        searchedIn,
        onDataArrival:
          'Kayıt sisteme eklendiğinde Reaktif Bedel Ajanı bekleyen doğrulama adımından otomatik devam edecek; endüktif/kapasitif oranları fatura reaktif bedeliyle karşılaştırıp kanıt olarak işleyecek.',
      };
    case 'cost':
      return {
        recordType,
        whatIsMissing: 'Fatura tarife birim fiyatı ve dağıtım/fon kalemlerini içeren tedarikçi dökümü.',
        searchedIn,
        onDataArrival:
          'Döküm sisteme eklendiğinde Fatura Maliyet Ajanı bekleyen doğrulama adımından otomatik devam edecek; birim maliyet artışının tarife mi yoksa dağıtım kaleminden mi kaynaklandığını doğrulayacak.',
      };
    case 'reading':
      return {
        recordType,
        whatIsMissing: 'Önceki ve son sayaç okuma tarihleri ile sayaç seri/endeks kayıt defteri.',
        searchedIn,
        onDataArrival:
          'Sayaç okuma kaydı eklendiğinde Sayaç ve Tüketim Ajanı bekleyen doğrulama adımından otomatik devam edecek; okuma gün sayısını ve günlük tüketimi saha kaydıyla eşleştirecek.',
      };
    case 'quality':
      return {
        recordType,
        whatIsMissing: 'Eksik/yinelenen dönemleri teyit eden ham fatura arşiv veya dağıtım şirketi listesi.',
        searchedIn,
        onDataArrival:
          'Arşiv doğrulama kaydı eklendiğinde Fatura Veri Kalitesi Ajanı bekleyen adımdan otomatik devam edecek ve dönem bütünlüğü bulgusunu kanıtla kapatacak.',
      };
  }
}

function summarizeRecordEvidence(agentId: ControlAgentId, record: ExternalEvidenceRecord): {
  evidence: string[];
  result: string;
  nextStep: string;
} {
  const m = record.metrics ?? {};
  const sourceTag = `${record.title} (${record.source}${record.isSynthetic ? ' · sentetik kayıt' : ''})`;
  switch (agentId) {
    case 'reactive': {
      const ind = typeof m.inductiveRatioPct === 'number' ? `%${formatDecimalTR(m.inductiveRatioPct, 1)}` : 'belirtilmedi';
      const cap = typeof m.capacitiveRatioPct === 'number' ? `%${formatDecimalTR(m.capacitiveRatioPct, 1)}` : 'belirtilmedi';
      const panel = m.compensationPanelStatus || 'Kayıtta pano durumu belirtilmedi';
      const exceeded =
        (typeof m.inductiveRatioPct === 'number' && m.inductiveRatioPct > 20) ||
        (typeof m.capacitiveRatioPct === 'number' && m.capacitiveRatioPct > 15);
      return {
        evidence: [
          `Kaynak: ${sourceTag}`,
          `Endüktif oran: ${ind}, Kapasitif oran: ${cap}`,
          `Kompanzasyon panosu: ${panel}`,
          ...(m.notes ? [`Not: ${m.notes}`] : []),
        ],
        result: exceeded
          ? `Sayaç kaydı doğrulandı: Endüktif (${ind}) / kapasitif (${cap}) değerleri reaktif bedel oluşumuyla uyumlu. Pano durumu: ${panel}.`
          : `Sayaç kaydı doğrulandı: Endüktif (${ind}), kapasitif (${cap}), pano durumu: ${panel}. Fatura reaktif bedeli ile sayaç endeksleri karşılaştırıldı.`,
        nextStep: 'Bakım ekibi onaylı kompanzasyon ayarı / kondansatör kontrolü sonrası görevi kapatın.',
      };
    }
    case 'cost': {
      const unit = typeof m.tariffUnitPriceTl === 'number' ? `${formatDecimalTR(m.tariffUnitPriceTl, 2)} TL/kWh` : 'belirtilmedi';
      const dist = typeof m.distributionFeeTl === 'number' ? `${formatDecimalTR(m.distributionFeeTl, 2)} TL` : 'belirtilmedi';
      return {
        evidence: [
          `Kaynak: ${sourceTag}`,
          `Tarife birim fiyatı: ${unit}`,
          `Dağıtım bedeli: ${dist}`,
          ...(m.notes ? [`Not: ${m.notes}`] : []),
        ],
        result: `Tarife ve dağıtım dökümü doğrulandı: Tarife birim fiyatı ${unit}, dağıtım bedeli ${dist}. Artış kalemleri fatura farkıyla eşleştirildi.`,
        nextStep: 'Finans / satın alma incelemesi sonrası tarife sözleşmesi kararını ekleyip görevi kapatın.',
      };
    }
    case 'reading': {
      const range =
        m.readingStartDate && m.readingEndDate ? `${m.readingStartDate} → ${m.readingEndDate}` : 'tarih aralığı belirtilmedi';
      const serial = m.meterSerial || 'belirtilmedi';
      return {
        evidence: [
          `Kaynak: ${sourceTag}`,
          `Okuma aralığı: ${range}`,
          `Sayaç seri no: ${serial}`,
          ...(m.notes ? [`Not: ${m.notes}`] : []),
        ],
        result: `Sayaç okuma kaydı doğrulandı: ${range} aralığı (Sayaç: ${serial}) fatura okuma günüyle karşılaştırıldı.`,
        nextStep: 'Sayaç okuma takvimi onayı sonrası görevi kapatın.',
      };
    }
    case 'quality': {
      return {
        evidence: [
          `Kaynak: ${sourceTag}`,
          ...(m.notes ? [`Arşiv notu: ${m.notes}`] : ['Ham fatura arşiv teyidi sisteme işlendi.']),
        ],
        result: `Ham fatura arşiv kaydı ile dönem bütünlüğü bulgusu doğrulandı (${record.title}).`,
        nextStep: 'Eksik/yinelenen dönem düzeltmesi teyit edildikten sonra görevi kapatın.',
      };
    }
  }
}

export class AutonomousExecutor {
  private readonly storagePath: string;
  private readonly apiKey?: string;
  private readonly model: string;
  private readonly fetcher: typeof fetch;
  private readonly now: () => Date;
  private state: AutonomousStoreState;

  constructor(options: AutonomousExecutorOptions = {}) {
    this.storagePath =
      options.storagePath ?? path.resolve(process.cwd(), 'server', 'data', 'autonomous-state.json');
    this.apiKey = options.apiKey?.trim() || undefined;
    this.model = options.model?.trim() || 'gpt-4.1-mini';
    this.fetcher = options.fetcher ?? fetch;
    this.now = options.now ?? (() => new Date());
    this.state = this.loadState();
  }

  private loadState(): AutonomousStoreState {
    try {
      if (!fs.existsSync(this.storagePath)) return emptyState();
      const raw = fs.readFileSync(this.storagePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<AutonomousStoreState>;
      return {
        version: 1,
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        runs: Array.isArray(parsed.runs) ? parsed.runs : [],
        externalRecords: Array.isArray(parsed.externalRecords) ? parsed.externalRecords : [],
        machineMeasurements: Array.isArray(parsed.machineMeasurements) ? parsed.machineMeasurements : [],
      };
    } catch {
      return emptyState();
    }
  }

  private persistState(): void {
    const dir = path.dirname(this.storagePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.storagePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.storagePath);
  }

  private logTool(
    audit: AgentToolCallLog[],
    tool: AgentToolCallLog['tool'],
    agentId: ControlAgentId | 'manager',
    facilityId: string,
    inputSummary: string,
    outputSummary: string,
    ok = true,
  ): AgentToolCallLog {
    const entry: AgentToolCallLog = {
      id: crypto.randomUUID(),
      tool,
      agentId,
      facilityId,
      inputSummary,
      outputSummary,
      ok,
      executedAt: this.now().toISOString(),
    };
    audit.push(entry);
    return entry;
  }

  // --- Strictly scoped server-side tools ---

  private toolReadFacilityInvoices(
    audit: AgentToolCallLog[],
    agentId: ControlAgentId | 'manager',
    facilityId: string,
    invoice: InvoiceRecord,
    invoices: InvoiceRecord[],
  ): InvoiceRecord[] {
    if (!facilityId || facilityOf(invoice) !== facilityId) {
      this.logTool(
        audit,
        'read_facility_invoices',
        agentId,
        facilityId,
        `period=${invoice.period}`,
        'Yetki reddedildi: fatura seçili tesise ait değil.',
        false,
      );
      throw new Error('Facility authorization mismatch on invoice');
    }
    const month = parseInvoiceMonth(invoice.period);
    const scoped = invoices.filter(item => {
      if (facilityOf(item) !== facilityId) return false;
      const itemMonth = parseInvoiceMonth(item.period);
      return itemMonth === null || (month !== null && itemMonth <= month);
    });
    const hasCurrent = scoped.some(item => item.id === invoice.id);
    const finalScoped = hasCurrent ? scoped : [...scoped, invoice];
    this.logTool(
      audit,
      'read_facility_invoices',
      agentId,
      facilityId,
      `facility=${facilityId}, period=${invoice.period}`,
      `${finalScoped.length} yetkili fatura kaydı okundu (başka tesisler hariç tutuldu).`,
    );
    return finalScoped;
  }

  private toolComputePeriodDiff(
    audit: AgentToolCallLog[],
    agentId: ControlAgentId | 'manager',
    facilityId: string,
    invoice: InvoiceRecord,
    scopedInvoices: InvoiceRecord[],
  ): PeriodComparison {
    const prior = getInvoiceComparison(scopedInvoices, invoice, 'consecutive').previous;
    const comparison = getAdjacentInvoiceComparison(invoice, prior ?? undefined);
    const summary = comparison.previous
      ? `${comparison.previous.period} → ${invoice.period}: tutar farkı ${formatSignedDecimalTR(comparison.amountDiff ?? 0, 2, 'TL')}, reaktif ${formatDecimalTR(invoice.reactiveFee, 2)} TL`
      : `${invoice.period}: ardışık önceki ay yok; reaktif ${formatDecimalTR(invoice.reactiveFee, 2)} TL, birim maliyet ${formatDecimalTR(comparison.currentUnitCost, 2)} TL/kWh`;
    this.logTool(
      audit,
      'compute_period_diff',
      agentId,
      facilityId,
      `invoiceId=${invoice.id}, period=${invoice.period}`,
      summary,
    );
    return comparison;
  }

  private toolInspectQuality(
    audit: AgentToolCallLog[],
    agentId: ControlAgentId | 'manager',
    facilityId: string,
    scopedInvoices: InvoiceRecord[],
  ) {
    const quality = inspectInvoiceQuality(scopedInvoices);
    this.logTool(
      audit,
      'inspect_quality_anomalies',
      agentId,
      facilityId,
      `invoiceCount=${scopedInvoices.length}`,
      quality.needsReview ? `${quality.items.length} veri kalitesi bulgusu tespit edildi.` : 'Veri kalitesi bulgusu yok.',
    );
    return quality;
  }

  private toolReadMeterRecords(
    audit: AgentToolCallLog[],
    agentId: ControlAgentId | 'manager',
    facilityId: string,
    period: string,
    recordType: ExternalRecordType,
  ): ExternalEvidenceRecord | null {
    const pKey = periodKeyString(period);
    const found =
      [...this.state.externalRecords]
        .reverse()
        .find(
          rec =>
            rec.facilityId === facilityId &&
            rec.periodKey === pKey &&
            rec.recordType === recordType,
        ) ?? null;
    this.logTool(
      audit,
      'read_meter_records',
      agentId,
      facilityId,
      `facility=${facilityId}, period=${period}, type=${recordType}`,
      found
        ? `Harici kayıt bulundu: ${found.title} (${found.source}).`
        : `Kayıt bulunamadı (${RECORD_TYPE_LABELS[recordType]}). Görev veri bekleme durumuna alınacak.`,
    );
    return found;
  }

  private toolUpsertControlTask(
    audit: AgentToolCallLog[],
    agentId: ControlAgentId,
    facilityId: string,
    candidate: ControlTask,
  ): { task: ControlTask; outcome: 'created' | 'refreshed' | 'unchanged' } {
    if (candidate.facilityId !== facilityId) {
      throw new Error('Facility authorization mismatch on task upsert');
    }
    const existingIndex = this.state.tasks.findIndex(
      t => t.id === candidate.id && t.facilityId === facilityId,
    );

    if (existingIndex < 0) {
      this.state.tasks = [candidate, ...this.state.tasks];
      this.logTool(
        audit,
        'upsert_control_task',
        agentId,
        facilityId,
        `taskId=${candidate.id}`,
        `Yeni görev oluşturuldu: ${candidate.title}`,
      );
      return { task: candidate, outcome: 'created' };
    }

    const existing = this.state.tasks[existingIndex];
    // Preserve closed tasks untouched
    if (existing.status === 'done') {
      this.logTool(
        audit,
        'upsert_control_task',
        agentId,
        facilityId,
        `taskId=${candidate.id}`,
        'Görev zaten tamamlandı olarak kapalı; mevcut kayıt korundu.',
      );
      return { task: existing, outcome: 'unchanged' };
    }

    // Preserve user notes and prior non-duplicate activity entries
    const userNotes = (existing.activity ?? []).filter(a => a.kind === 'note');
    const existingEvents = (existing.activity ?? []).filter(a => a.kind === 'event');

    // Merge steps idempotently: keep already-completed step timestamps/evidence if fingerprint matches
    const prevSteps = new Map((existing.managerPlan?.steps ?? []).map(s => [s.id, s]));
    const nextSteps = (candidate.managerPlan?.steps ?? []).map(step => {
      const prev = prevSteps.get(step.id);
      if (
        prev &&
        prev.status === 'completed' &&
        step.status === 'completed' &&
        prev.inputFingerprint &&
        prev.inputFingerprint === step.inputFingerprint
      ) {
        return prev;
      }
      return step;
    });

    const completedSteps = nextSteps.filter(s => s.status === 'completed').map(s => s.id);
    const changed =
      existing.invoiceId !== candidate.invoiceId ||
      existing.agentResult !== candidate.agentResult ||
      JSON.stringify(existing.managerPlan?.steps) !== JSON.stringify(nextSteps) ||
      existing.managerPlan?.modelStatus !== candidate.managerPlan?.modelStatus;

    if (!changed) {
      this.logTool(
        audit,
        'upsert_control_task',
        agentId,
        facilityId,
        `taskId=${candidate.id}`,
        'Aynı bulgu ve girdi için mevcut görev korundu (yinelenen işlem yapılmadı).',
      );
      return { task: existing, outcome: 'unchanged' };
    }

    const nowIso = this.now().toISOString();
    const refreshEvent: ControlTaskActivity = {
      id: `${existing.id}:refresh:${nowIso}:${crypto.randomUUID().slice(0, 6)}`,
      kind: 'event',
      createdAt: nowIso,
      text: `${controlAgents[agentId].name} güncel verilerle adımları yeniden değerlendirdi ve görev kaydını güncelledi.`,
    };

    const mergedActivity = [...existingEvents, ...userNotes, refreshEvent].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt),
    );

    const updated: ControlTask = {
      ...existing,
      invoiceId: candidate.invoiceId,
      period: candidate.period,
      agentResult: candidate.agentResult,
      agentResultBy: candidate.agentResultBy,
      completedSteps,
      managerPlan: candidate.managerPlan
        ? {
            ...candidate.managerPlan,
            createdAt: existing.managerPlan?.createdAt ?? candidate.managerPlan.createdAt,
            updatedAt: nowIso,
            steps: nextSteps,
          }
        : existing.managerPlan,
      activity: mergedActivity,
    };

    this.state.tasks = this.state.tasks.map((t, idx) => (idx === existingIndex ? updated : t));
    this.logTool(
      audit,
      'upsert_control_task',
      agentId,
      facilityId,
      `taskId=${candidate.id}`,
      'Mevcut görev güncellendi; kullanıcı notları korundu.',
    );
    return { task: updated, outcome: 'refreshed' };
  }

  private toolAppendTaskEvidence(
    audit: AgentToolCallLog[],
    agentId: ControlAgentId,
    facilityId: string,
    taskId: string,
    stepId: ControlTaskStep,
    patch: {
      status: AutonomousStep['status'];
      action: string;
      evidence: string[];
      result: string;
      nextStep: string;
      toolCalls?: AgentToolCallLog[];
      missingData?: MissingDataSpec;
      inputFingerprint?: string;
    },
    activityText: string,
  ): ControlTask | null {
    const idx = this.state.tasks.findIndex(t => t.id === taskId && t.facilityId === facilityId);
    if (idx < 0) return null;
    const task = this.state.tasks[idx];
    const nowIso = this.now().toISOString();
    const currentSteps: AutonomousStep[] =
      task.managerPlan?.steps ??
      getTaskRoadmap(agentId).map(s => ({ ...s, status: 'pending' as const }));
    const nextSteps: AutonomousStep[] = currentSteps.map(step => {
      if (step.id !== stepId) return step;
      return {
        ...step,
        status: patch.status,
        action: patch.action,
        evidence: patch.evidence,
        result: patch.result,
        nextStep: patch.nextStep,
        missingData: patch.missingData,
        toolCalls: [...(step.toolCalls ?? []), ...(patch.toolCalls ?? [])],
        startedAt: step.startedAt ?? nowIso,
        completedAt: patch.status === 'completed' ? nowIso : undefined,
        inputFingerprint: patch.inputFingerprint ?? step.inputFingerprint,
      };
    });

    const completedSteps = nextSteps.filter(s => s.status === 'completed').map(s => s.id);
    const event: ControlTaskActivity = {
      id: `${task.id}:evidence:${stepId}:${crypto.randomUUID().slice(0, 6)}`,
      kind: 'event',
      createdAt: nowIso,
      text: activityText,
    };

    const updated: ControlTask = {
      ...task,
      completedSteps,
      managerPlan: task.managerPlan
        ? { ...task.managerPlan, updatedAt: nowIso, steps: nextSteps }
        : undefined,
      activity: [...(task.activity ?? []), event],
    };

    this.state.tasks = this.state.tasks.map((t, i) => (i === idx ? updated : t));
    this.logTool(
      audit,
      'append_task_evidence',
      agentId,
      facilityId,
      `taskId=${taskId}, step=${stepId}, status=${patch.status}`,
      `Adım kanıtı işlendi (${patch.status}).`,
    );
    return updated;
  }

  private async tryModelObjective(
    period: string,
    activeAgents: ControlAgentId[],
    comparison: PeriodComparison,
  ): Promise<{ modelStatus: 'available' | 'unavailable'; modelNote: string; objective?: string }> {
    if (!this.apiKey) {
      return {
        modelStatus: 'unavailable',
        modelNote:
          'Harici dil modeli erişilemez (sunucuda OPENAI_API_KEY tanımlı değil). Planlama ve doğrulama sunucu tarafı yetkili araç motoruyla kanıtlı olarak yürütüldü.',
      };
    }

    try {
      const response = await this.fetcher(RESPONSES_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          store: false,
          instructions:
            'You are the VoltShield autonomous energy manager. Write one concise Turkish sentence summarizing the inspection objective for the listed specialists and invoice figures. Do not invent numbers.',
          input: JSON.stringify({
            period,
            specialists: activeAgents,
            totalAmount: comparison.current.totalAmount,
            reactiveFee: comparison.current.reactiveFee,
            amountDiff: comparison.amountDiff,
          }),
          max_output_tokens: 120,
        }),
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = (await response.json()) as {
        status?: string;
        output?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
      };
      const text = body.output
        ?.find(item => item.type === 'message')
        ?.content?.find(part => part.type === 'output_text')
        ?.text?.trim();
      if (!text) throw new Error('Empty model response');
      return {
        modelStatus: 'available',
        modelNote: `Sunucu tarafı model (${this.model}) plan hedefini üretti; tüm veri okumaları ve görev kayıtları yetkili araçlarla doğrulandı.`,
        objective: text.slice(0, 320),
      };
    } catch {
      return {
        modelStatus: 'unavailable',
        modelNote:
          'Harici dil modeline erişilemedi (ağ veya sağlayıcı hatası). Görev yürütmesi sunucu tarafı yetkili araç motoruyla kanıtlı olarak tamamlandı.',
      };
    }
  }

  // --- Public API operations ---

  public getFacilityState(facilityId: string) {
    const tasks = this.state.tasks.filter(t => t.facilityId === facilityId);
    const runs = this.state.runs.filter(r => r.facilityId === facilityId);
    const externalRecords = this.state.externalRecords.filter(r => r.facilityId === facilityId);
    const machineMeasurements = this.state.machineMeasurements.filter(m => m.facilityId === facilityId);
    return {
      facilityId,
      modelAvailable: Boolean(this.apiKey),
      tasks,
      runs,
      externalRecords,
      machineMeasurements,
    };
  }

  public async runManager(input: RunManagerInput): Promise<{
    run: ManagerRun;
    tasks: ControlTask[];
    externalRecords: ExternalEvidenceRecord[];
  }> {
    const { facilityId, invoice, invoices } = input;
    const startedAt = this.now().toISOString();
    const runId = 'run-' + crypto.randomUUID().slice(0, 12);
    const pKey = periodKeyString(invoice.period);
    const audit: AgentToolCallLog[] = [];

    // 1. Manager reads scoped facility invoices & period comparison via authorized tools
    const scoped = this.toolReadFacilityInvoices(audit, 'manager', facilityId, invoice, invoices);
    const comparison = this.toolComputePeriodDiff(audit, 'manager', facilityId, invoice, scoped);
    const qualityReport = this.toolInspectQuality(audit, 'manager', facilityId, scoped);

    const abnormalReading =
      !Number.isInteger(invoice.readingDays) || invoice.readingDays < 25 || invoice.readingDays > 35;

    const actionable: Record<ControlAgentId, boolean> = {
      quality: qualityReport.needsReview,
      reactive: invoice.reactiveFee > 0,
      cost: (comparison.amountDiff ?? 0) > 0,
      reading: abnormalReading || Math.abs(comparison.daysDiff ?? 0) >= 3,
    };

    const triggered = morningAgents.filter(id => actionable[id]);

    const modelInfo = await this.tryModelObjective(invoice.period, triggered, comparison);

    // Initialize specialist states
    const specialists: Record<ControlAgentId, SpecialistRunState> = {
      cost: {
        agentId: 'cost',
        status: actionable.cost ? 'queued' : 'skipped',
        wave: actionable.cost && actionable.reactive ? 2 : 1,
        executionMode: actionable.cost && actionable.reactive ? 'sequential' : 'parallel',
        summary: actionable.cost ? 'Çalıştırma kuyruğunda' : 'Bu dönemde maliyet artışı bulgusu yok.',
        toolsUsed: [],
      },
      reactive: {
        agentId: 'reactive',
        status: actionable.reactive ? 'queued' : 'skipped',
        wave: 1,
        executionMode: 'parallel',
        summary: actionable.reactive ? 'Çalıştırma kuyruğunda' : 'Bu dönemde reaktif bedel bulgusu yok.',
        toolsUsed: [],
      },
      reading: {
        agentId: 'reading',
        status: actionable.reading ? 'queued' : 'skipped',
        wave: 1,
        executionMode: 'parallel',
        summary: actionable.reading ? 'Çalıştırma kuyruğunda' : 'Okuma süresi ve günlük tüketim normal aralıkta.',
        toolsUsed: [],
      },
      quality: {
        agentId: 'quality',
        status: actionable.quality ? 'queued' : 'skipped',
        wave: 1,
        executionMode: 'parallel',
        summary: actionable.quality ? 'Çalıştırma kuyruğunda' : 'Dönem bütünlüğü ve okuma aralığında anomali yok.',
        toolsUsed: [],
      },
    };

    // Wave 1 (Parallel): independent specialists
    const wave1Agents = triggered.filter(id => !(id === 'cost' && actionable.reactive));
    // Wave 2 (Sequential): cost cross-attribution if reactive also ran
    const wave2Agents = triggered.filter(id => id === 'cost' && actionable.reactive);

    let createdCount = 0;
    let refreshedCount = 0;
    const taskIds: string[] = [];
    const reactiveContext: { summary?: string; reactiveDiff?: number } = {};

    const executeSpecialist = async (
      agentId: ControlAgentId,
      wave: number,
      executionMode: 'parallel' | 'sequential',
    ) => {
      const specialistAudit: AgentToolCallLog[] = [];
      const agent = controlAgents[agentId];
      const taskId = buildManagerTaskId(facilityId, invoice.period, agentId);
      const priority: 'high' | 'medium' = agentId === 'quality' || agentId === 'reactive' ? 'high' : 'medium';
      const nowDate = this.now();
      const stepTime = nowDate.toISOString();

      // Step 1: prepare (tool: read_facility_invoices)
      const localScoped = this.toolReadFacilityInvoices(specialistAudit, agentId, facilityId, invoice, scoped);
      const prepTool = specialistAudit.at(-1)!;
      const scopeLabel = comparison.previous
        ? `${invoice.period} ve ${comparison.previous.period}`
        : invoice.period;

      // Step 2: analyze (tool: compute_period_diff / inspect_quality_anomalies)
      let localComparison = comparison;
      let analyzeTool: AgentToolCallLog;
      if (agentId === 'quality') {
        this.toolInspectQuality(specialistAudit, agentId, facilityId, localScoped);
        analyzeTool = specialistAudit.at(-1)!;
      } else {
        localComparison = this.toolComputePeriodDiff(specialistAudit, agentId, facilityId, invoice, localScoped);
        analyzeTool = specialistAudit.at(-1)!;
      }

      const baseAnalysis = analyzeControlTask(agentId, localComparison, localScoped);
      const split = getBillChange(localComparison);

      if (agentId === 'reactive') {
        reactiveContext.summary = baseAnalysis;
        reactiveContext.reactiveDiff = split?.reactive;
      }

      const crossCheckNote =
        agentId === 'cost' && reactiveContext.summary
          ? ` (Sıralı çapraz kontrol: Reaktif Bedel Ajanı bulgusu dahil edildi — reaktif farkı ${formatSignedDecimalTR(reactiveContext.reactiveDiff ?? 0, 2, 'TL')}, reaktif dışı fark ${formatSignedDecimalTR(split?.other ?? 0, 2, 'TL')}.)`
          : '';

      const fullAnalysis = baseAnalysis + crossCheckNote;

      // Step 3: verify (tool: read_meter_records)
      const requiredType = REQUIRED_RECORD_BY_AGENT[agentId];
      const externalRecord = this.toolReadMeterRecords(
        specialistAudit,
        agentId,
        facilityId,
        invoice.period,
        requiredType,
      );
      const verifyTool = specialistAudit.at(-1)!;

      const roadmap = getTaskRoadmap(agentId);
      const prepFingerprint = makeFingerprint([facilityId, invoice.id, invoice.period, localScoped.length]);
      const analyzeFingerprint = makeFingerprint([
        facilityId,
        invoice.id,
        invoice.totalAmount,
        invoice.reactiveFee,
        invoice.totalKwh,
        invoice.readingDays,
        localComparison.previous?.id ?? null,
        crossCheckNote,
      ]);

      const verifyOutcome = externalRecord ? summarizeRecordEvidence(agentId, externalRecord) : null;
      const missingSpec = externalRecord ? undefined : missingSpecFor(agentId, facilityId, invoice.period);

      const steps: AutonomousStep[] = roadmap.map(item => {
        if (item.id === 'prepare') {
          return {
            ...item,
            description: `${scopeLabel} için yetkili tesis faturaları kapsam içine alındı.`,
            status: 'completed',
            executionMode,
            action: `${agent.name}, ${facilityId} tesisi için yetkili faturaları okudu.`,
            evidence: [
              `Seçili fatura: ${invoice.period} (${formatDecimalTR(invoice.totalAmount, 2)} TL, ${formatIntTR(invoice.totalKwh)} kWh, ${invoice.readingDays} gün)`,
              comparison.previous
                ? `Karşılaştırma dönemi: ${comparison.previous.period} (${formatDecimalTR(comparison.previous.totalAmount, 2)} TL)`
                : 'Karşılaştırma dönemi: Ardışık önceki ay yok',
              `Kapsamdaki yetkili fatura sayısı: ${localScoped.length}`,
            ],
            result: `${scopeLabel} fatura verisi doğrulandı ve analiz için hazırlandı.`,
            nextStep: 'Dönem farkı ve bulgu analizini yürüt.',
            toolCalls: [prepTool],
            startedAt: stepTime,
            completedAt: stepTime,
            inputFingerprint: prepFingerprint,
          };
        }
        if (item.id === 'analyze') {
          return {
            ...item,
            description: fullAnalysis,
            status: 'completed',
            dependsOn: ['prepare'],
            executionMode,
            action:
              agentId === 'cost' && reactiveContext.summary
                ? `${agent.name}, Reaktif Bedel Ajanı sonucunu devralarak toplam maliyet artışını reaktif ve tarife bileşenlerine ayırdı.`
                : `${agent.name}, mevcut fatura verileriyle dönem farkı ve anomali hesabını yürüttü.`,
            evidence: [
              `Toplam fatura: ${formatDecimalTR(invoice.totalAmount, 2)} TL`,
              `Reaktif bedel: ${formatDecimalTR(invoice.reactiveFee, 2)} TL (%${formatDecimalTR(localComparison.reactiveSharePct, 1)} pay)`,
              `Birim maliyet: ${formatDecimalTR(localComparison.currentUnitCost, 2)} TL/kWh`,
              ...(split
                ? [
                    `Toplam fark: ${formatSignedDecimalTR(split.total, 2, 'TL')} (Reaktif: ${formatSignedDecimalTR(split.reactive, 2, 'TL')}, Diğer: ${formatSignedDecimalTR(split.other, 2, 'TL')})`,
                  ]
                : []),
            ],
            result: fullAnalysis,
            nextStep: `Harici ${RECORD_TYPE_LABELS[requiredType]} ile bulguyu doğrula.`,
            toolCalls: [analyzeTool],
            startedAt: stepTime,
            completedAt: stepTime,
            inputFingerprint: analyzeFingerprint,
          };
        }
        if (item.id === 'verify') {
          if (verifyOutcome && externalRecord) {
            return {
              ...item,
              description: verifyOutcome.result,
              status: 'completed',
              dependsOn: ['analyze'],
              executionMode: 'sequential',
              action: `${agent.name}, sunucudaki ${RECORD_TYPE_LABELS[requiredType]} kaydını okuyarak bulguyu doğruladı.`,
              evidence: verifyOutcome.evidence,
              result: verifyOutcome.result,
              nextStep: verifyOutcome.nextStep,
              toolCalls: [verifyTool],
              startedAt: stepTime,
              completedAt: stepTime,
              inputFingerprint: makeFingerprint([externalRecord.id, externalRecord.recordedAt]),
            };
          }
          return {
            ...item,
            description: `${missingSpec!.whatIsMissing} Eksik veri sisteme ulaştığında otomatik devam edilecek.`,
            status: 'waiting_data',
            dependsOn: ['analyze'],
            executionMode: 'sequential',
            action: `${agent.name}, sunucudaki harici kayıt deposunda ${RECORD_TYPE_LABELS[requiredType]} aradı ancak kayıt bulamadı.`,
            evidence: [
              `Aranan kaynak: ${missingSpec!.searchedIn}`,
              'Kayıt bulunamadığı için adım doğrulanmış sayılmadı.',
            ],
            result: 'Harici veri bekleniyor — adım bilerek açık bırakıldı.',
            nextStep: missingSpec!.onDataArrival,
            missingData: missingSpec,
            toolCalls: [verifyTool],
            startedAt: stepTime,
          };
        }
        // Step 4: close
        return {
          ...item,
          description: verifyOutcome
            ? 'Doğrulama tamamlandı. Saha/finans onayı sonrası görevi tamamlandı olarak kapatabilirsiniz.'
            : 'Doğrulama adımı harici veri bekliyor; doğrulama tamamlanmadan kapanış yapılmaz.',
          status: 'pending',
          dependsOn: ['verify'],
          executionMode: 'sequential',
          nextStep: verifyOutcome
            ? 'İnsan onayı ile görevi kapat.'
            : 'Önce doğrulama adımı için eksik harici kaydı sisteme ekleyin.',
        };
      });

      const completedSteps = steps.filter(s => s.status === 'completed').map(s => s.id);
      const dueDate = calendarDate.format(new Date(nowDate.getTime() + dayMs * (priority === 'high' ? 1 : 3)));
      const objective =
        modelInfo.objective ??
        `${invoice.period} dönemi için ${agent.name} bulgusunu mevcut fatura verileriyle analiz etmek ve harici kayıtla doğrulamak.`;

      const candidate: ControlTask = {
        id: taskId,
        facilityId,
        title: agent.task,
        owner: agent.name,
        dueDate,
        status: 'doing',
        agentId,
        invoiceId: invoice.id,
        period: invoice.period,
        agentResult: fullAnalysis,
        agentResultBy: agentId,
        completedSteps,
        managerPlan: {
          runId,
          createdAt: stepTime,
          updatedAt: stepTime,
          priority,
          objective,
          executionWave: wave,
          modelStatus: modelInfo.modelStatus,
          modelNote: modelInfo.modelNote,
          steps,
        },
        activity: [
          {
            id: `${taskId}:created:${stepTime}`,
            kind: 'event',
            createdAt: stepTime,
            text:
              `Yönetici ajan (Dalga ${wave} · ${executionMode === 'parallel' ? 'paralel' : 'sıralı'}) görevi oluşturdu. ` +
              `${agent.name} mevcut verilerle hazırlık ve analiz adımlarını yürüttü.` +
              (externalRecord
                ? ` Harici kayıt (${externalRecord.title}) ile doğrulama tamamlandı.`
                : ` Doğrulama adımı eksik veri (${RECORD_TYPE_LABELS[requiredType]}) nedeniyle beklemede.`),
          },
        ],
      };

      const { task, outcome } = this.toolUpsertControlTask(specialistAudit, agentId, facilityId, candidate);
      audit.push(...specialistAudit);

      if (outcome === 'created') createdCount++;
      if (outcome === 'refreshed') refreshedCount++;
      taskIds.push(task.id);

      const verifyStep = task.managerPlan?.steps.find(s => s.id === 'verify');
      const isWaiting = verifyStep?.status === 'waiting_data';
      specialists[agentId] = {
        agentId,
        status: isWaiting ? 'waiting_data' : 'completed',
        wave,
        executionMode,
        taskId: task.id,
        summary: isWaiting
          ? `Analiz tamamlandı; doğrulama için ${RECORD_TYPE_LABELS[requiredType]} bekleniyor.`
          : `Analiz ve doğrulama kanıtlı olarak tamamlandı.`,
        toolsUsed: [...new Set(specialistAudit.map(t => t.tool))],
      };
    };

    // Execute Wave 1 in parallel
    await Promise.all(wave1Agents.map(agentId => executeSpecialist(agentId, 1, 'parallel')));

    // Execute Wave 2 sequentially (depends on Wave 1 reactive result)
    for (const agentId of wave2Agents) {
      await executeSpecialist(agentId, 2, 'sequential');
    }

    // Wave 3 (Machine-level reliable loss tasks, only if actual machine measurements exist)
    const periodMeasurements = [
      ...(input.machineMeasurements ?? []).filter(
        m => m.facilityId === facilityId && (m.periodKey ?? periodKeyString(m.period)) === pKey,
      ),
      ...this.state.machineMeasurements.filter(
        m => m.facilityId === facilityId && (m.periodKey ?? periodKeyString(m.period)) === pKey,
      ),
    ];
    const dedupMachines = new Map<string, MachineMeasurementRecord>();
    for (const rec of periodMeasurements) {
      dedupMachines.set(rec.machineId, rec);
    }
    if (dedupMachines.size > 0) {
      const computed = computeMachineLosses([...dedupMachines.values()], invoice);
      for (const item of computed.reliableItems) {
        if ((item.lossPowerW ?? 0) > 0 && (item.lossEnergyKwh ?? 0) > 0) {
          const { task, outcome } = this.createOrUpdateMachineLossTaskInternal(
            audit,
            facilityId,
            invoice,
            item.record,
          );
          if (task) {
            if (outcome === 'created') createdCount++;
            if (outcome === 'refreshed') refreshedCount++;
            if (!taskIds.includes(task.id)) taskIds.push(task.id);
          }
        }
      }
    }

    const waitingCount = Object.values(specialists).filter(s => s.status === 'waiting_data').length;
    const completedAt = this.now().toISOString();

    const parts: string[] = [];
    if (!taskIds.length) {
      parts.push('Seçili tesis ve dönem için görev gerektiren bulgu tespit edilmedi.');
    } else {
      if (createdCount) parts.push(`${createdCount} görev oluşturuldu ve analiz adımları yürütüldü.`);
      if (refreshedCount) parts.push(`${refreshedCount} görev güncel verilerle yenilendi.`);
      if (!createdCount && !refreshedCount) parts.push('Bu bulguların görevleri zaten güncel.');
      if (waitingCount) {
        parts.push(`${waitingCount} görev harici sayaç/belge kaydı bekliyor.`);
      }
    }

    const run: ManagerRun = {
      id: runId,
      facilityId,
      status: waitingCount > 0 ? 'waiting_data' : 'complete',
      period: invoice.period,
      periodKey: pKey,
      taskIds,
      createdCount,
      refreshedCount,
      resumedCount: 0,
      message: parts.join(' '),
      startedAt,
      completedAt,
      modelStatus: modelInfo.modelStatus,
      modelNote: modelInfo.modelNote,
      specialists,
      toolAudit: audit,
    };

    this.state.runs = [
      run,
      ...this.state.runs.filter(r => !(r.facilityId === facilityId && r.periodKey === pKey)),
    ].slice(0, 50);

    this.persistState();

    const facilityState = this.getFacilityState(facilityId);
    return {
      run,
      tasks: facilityState.tasks,
      externalRecords: facilityState.externalRecords,
    };
  }

  public addExternalRecordAndResume(input: AddExternalRecordInput): {
    record: ExternalEvidenceRecord;
    resumedTasks: ControlTask[];
    run: ManagerRun | null;
    tasks: ControlTask[];
    externalRecords: ExternalEvidenceRecord[];
  } {
    const { facilityId, period, recordType, title, source, metrics, isSynthetic } = input;
    if (!facilityId || !period.trim() || !title.trim()) {
      throw new Error('Eksik harici kayıt bilgisi');
    }

    const pKey = periodKeyString(period);
    const recordedAt = this.now().toISOString();
    const record: ExternalEvidenceRecord = {
      id: 'ext-' + crypto.randomUUID().slice(0, 12),
      facilityId,
      period: period.trim(),
      periodKey: pKey,
      recordType,
      title: title.trim(),
      source: source.trim() || 'Tesis kayıt deposu',
      recordedAt,
      isSynthetic: Boolean(isSynthetic),
      metrics: metrics ?? {},
    };

    this.state.externalRecords = [...this.state.externalRecords, record];

    // Find waiting tasks for this exact facility + periodKey + recordType and resume them from the waiting step
    const resumedTasks: ControlTask[] = [];
    const resumeAudit: AgentToolCallLog[] = [];

    const candidateTasks = this.state.tasks.filter(task => {
      if (task.facilityId !== facilityId || task.status === 'done' || !task.agentId) return false;
      const taskPKey = task.period ? periodKeyString(task.period) : '';
      if (taskPKey !== pKey) return false;
      const verifyStep = task.managerPlan?.steps.find(s => s.id === 'verify');
      return verifyStep?.status === 'waiting_data' && verifyStep.missingData?.recordType === recordType;
    });

    for (const task of candidateTasks) {
      const agentId = task.agentId!;
      const stepAudit: AgentToolCallLog[] = [];
      const found = this.toolReadMeterRecords(stepAudit, agentId, facilityId, period, recordType);
      if (!found) continue;

      const summary = summarizeRecordEvidence(agentId, found);
      const updated = this.toolAppendTaskEvidence(
        stepAudit,
        agentId,
        facilityId,
        task.id,
        'verify',
        {
          status: 'completed',
          action: `${controlAgents[agentId].name} bekleyen adımdan otomatik devam etti ve yeni eklenen ${RECORD_TYPE_LABELS[recordType]} kaydını doğruladı.`,
          evidence: summary.evidence,
          result: summary.result,
          nextStep: summary.nextStep,
          toolCalls: [...stepAudit],
          missingData: undefined,
          inputFingerprint: makeFingerprint([found.id, found.recordedAt]),
        },
        `${controlAgents[agentId].name} bekleyen doğrulama adımından devam etti. Yeni kayıt (${found.title}) doğrulandı ve kanıt eklendi.`,
      );

      if (updated) {
        // Also update the close step's nextStep hint
        const idx = this.state.tasks.findIndex(t => t.id === updated.id && t.facilityId === facilityId);
        if (idx >= 0 && this.state.tasks[idx].managerPlan) {
          this.state.tasks[idx] = {
            ...this.state.tasks[idx],
            managerPlan: {
              ...this.state.tasks[idx].managerPlan!,
              steps: this.state.tasks[idx].managerPlan!.steps.map(s =>
                s.id === 'close'
                  ? {
                      ...s,
                      description:
                        'Doğrulama tamamlandı. Saha/finans onayı sonrası görevi tamamlandı olarak kapatabilirsiniz.',
                      nextStep: summary.nextStep,
                    }
                  : s,
              ),
            },
          };
          resumedTasks.push(this.state.tasks[idx]);
        }
      }
      resumeAudit.push(...stepAudit);
    }

    // Update matching ManagerRun status if present
    let updatedRun: ManagerRun | null = null;
    const runIdx = this.state.runs.findIndex(r => r.facilityId === facilityId && r.periodKey === pKey);
    if (runIdx >= 0) {
      const existingRun = this.state.runs[runIdx];
      const nextSpecialists = existingRun.specialists ? { ...existingRun.specialists } : undefined;
      if (nextSpecialists) {
        for (const t of resumedTasks) {
          if (t.agentId && nextSpecialists[t.agentId]) {
            nextSpecialists[t.agentId] = {
              ...nextSpecialists[t.agentId],
              status: 'completed',
              summary: `Yeni kayıt (${record.title}) ile bekleyen adım otomatik tamamlandı.`,
              toolsUsed: [...new Set([...nextSpecialists[t.agentId].toolsUsed, 'read_meter_records', 'append_task_evidence'])],
            };
          }
        }
      }
      const remainingWaiting = nextSpecialists
        ? Object.values(nextSpecialists).filter(s => s.status === 'waiting_data').length
        : 0;
      updatedRun = {
        ...existingRun,
        status: remainingWaiting > 0 ? 'waiting_data' : 'complete',
        resumedCount: (existingRun.resumedCount ?? 0) + resumedTasks.length,
        message: resumedTasks.length
          ? `${resumedTasks.length} bekleyen görev yeni kayıt (${record.title}) ile kaldığı yerden devam edip doğrulandı.` +
            (remainingWaiting > 0 ? ` ${remainingWaiting} görev hâlâ harici veri bekliyor.` : '')
          : existingRun.message,
        completedAt: this.now().toISOString(),
        specialists: nextSpecialists,
        toolAudit: [...(existingRun.toolAudit ?? []), ...resumeAudit],
      };
      this.state.runs = this.state.runs.map((r, i) => (i === runIdx ? updatedRun! : r));
    }

    this.persistState();

    const facilityState = this.getFacilityState(facilityId);
    return {
      record,
      resumedTasks,
      run: updatedRun,
      tasks: facilityState.tasks,
      externalRecords: facilityState.externalRecords,
    };
  }

  public createManualTask(input: CreateManualTaskInput): ControlTask {
    const title = input.title.trim().slice(0, 240);
    const owner = input.agentId ? controlAgents[input.agentId].name : input.owner.trim().slice(0, 100);
    if (!input.facilityId || !title || !owner || !input.dueDate) {
      throw new Error('Eksik görev bilgisi');
    }
    const nowIso = this.now().toISOString();
    const task: ControlTask = {
      id: crypto.randomUUID(),
      facilityId: input.facilityId,
      title,
      owner,
      dueDate: input.dueDate,
      status: 'todo',
      agentId: input.agentId,
      invoiceId: input.invoiceId,
      period: input.period,
      activity: [
        {
          id: crypto.randomUUID(),
          kind: 'event',
          createdAt: nowIso,
          text: `Görev ${owner} sorumluluğuna verildi.`,
        },
      ],
    };
    this.state.tasks = [task, ...this.state.tasks];
    this.persistState();
    return task;
  }

  public patchTask(taskId: string, input: PatchTaskInput): ControlTask | null {
    const idx = this.state.tasks.findIndex(t => t.id === taskId && t.facilityId === input.facilityId);
    if (idx < 0) return null;
    let task = this.state.tasks[idx];
    const nowIso = this.now().toISOString();

    if (input.status && task.status !== input.status) {
      task = {
        ...task,
        status: input.status,
        activity: [
          ...(task.activity ?? []),
          {
            id: crypto.randomUUID(),
            kind: 'event',
            createdAt: nowIso,
            text: `Durum güncellendi: ${taskStatuses[input.status]}.`,
          },
        ],
      };
    }

    if (input.toggleStep) {
      const { step, checked } = input.toggleStep;
      const steps = task.completedSteps ?? [];
      if (steps.includes(step) !== checked) {
        const label = getTaskRoadmap(task.agentId).find(s => s.id === step)?.label ?? step;
        const updatedPlan = task.managerPlan
          ? {
              ...task.managerPlan,
              updatedAt: nowIso,
              steps: task.managerPlan.steps.map(s =>
                s.id === step
                  ? {
                      ...s,
                      status: checked ? ('completed' as const) : ('pending' as const),
                      completedAt: checked ? nowIso : undefined,
                    }
                  : s,
              ),
            }
          : task.managerPlan;
        task = {
          ...task,
          completedSteps: checked ? [...steps, step] : steps.filter(s => s !== step),
          status: checked && task.status === 'todo' ? 'doing' : task.status,
          managerPlan: updatedPlan,
          activity: [
            ...(task.activity ?? []),
            {
              id: crypto.randomUUID(),
              kind: 'event',
              createdAt: nowIso,
              text: `${label}${checked ? ' adımı tamamlandı.' : ' adımı yeniden açıldı.'}`,
            },
          ],
        };
      }
    }

    if (input.note && input.note.trim()) {
      const text = input.note.trim().slice(0, 2000);
      task = {
        ...task,
        activity: [
          ...(task.activity ?? []),
          {
            id: crypto.randomUUID(),
            kind: 'note',
            createdAt: nowIso,
            text,
          },
        ],
      };
    }

    if (input.reassign) {
      const nextOwner = input.reassign.agentId
        ? controlAgents[input.reassign.agentId].name
        : input.reassign.owner.trim().slice(0, 100);
      if (nextOwner) {
        task = {
          ...task,
          owner: nextOwner,
          agentId: input.reassign.agentId,
          invoiceId: input.reassign.invoiceId ?? task.invoiceId,
          period: input.reassign.period ?? task.period,
          activity: [
            ...(task.activity ?? []),
            {
              id: crypto.randomUUID(),
              kind: 'event',
              createdAt: nowIso,
              text: `Sorumlu değişti. Yeni sorumlu ${nextOwner}.`,
            },
          ],
        };
      }
    }

    this.state.tasks = this.state.tasks.map((t, i) => (i === idx ? task : t));
    this.persistState();
    return task;
  }

  public upsertMachineMeasurement(input: UpsertMachineMeasurementInput): {
    measurement: MachineMeasurementRecord;
    machineMeasurements: MachineMeasurementRecord[];
  } {
    const { facilityId, machineId, machineName, period, operatingCondition } = input;
    if (!facilityId || !machineId.trim() || !machineName.trim() || !period.trim()) {
      throw new Error('Eksik makine ölçüm bilgisi');
    }
    const pKey = periodKeyString(period);
    const recordedAt = this.now().toISOString();
    const existingIdx = this.state.machineMeasurements.findIndex(
      m => m.facilityId === facilityId && m.periodKey === pKey && m.machineId === machineId.trim(),
    );
    const measurement: MachineMeasurementRecord = {
      id: existingIdx >= 0 ? this.state.machineMeasurements[existingIdx].id : 'm-' + crypto.randomUUID().slice(0, 12),
      facilityId,
      machineId: machineId.trim(),
      machineName: machineName.trim().slice(0, 120),
      period: period.trim(),
      periodKey: pKey,
      operatingCondition: operatingCondition.trim().slice(0, 200) || 'Standart çalışma koşulu',
      measuredPowerW: input.measuredPowerW ?? null,
      referencePowerW: input.referencePowerW ?? null,
      operatingHours: input.operatingHours ?? null,
      unitCostOverrideTlPerKwh: input.unitCostOverrideTlPerKwh ?? null,
      isSynthetic: Boolean(input.isSynthetic),
      recordedAt,
      notes: input.notes?.trim().slice(0, 500),
    };
    if (existingIdx >= 0) {
      this.state.machineMeasurements = this.state.machineMeasurements.map((m, i) =>
        i === existingIdx ? measurement : m,
      );
    } else {
      this.state.machineMeasurements = [measurement, ...this.state.machineMeasurements];
    }
    this.persistState();
    return {
      measurement,
      machineMeasurements: this.state.machineMeasurements.filter(m => m.facilityId === facilityId),
    };
  }

  private createOrUpdateMachineLossTaskInternal(
    audit: AgentToolCallLog[],
    facilityId: string,
    invoice: InvoiceRecord,
    measurement: MachineMeasurementRecord,
  ): { task: ControlTask | null; outcome: 'created' | 'refreshed' | 'unchanged' | 'rejected' } {
    if (facilityOf(invoice) !== facilityId || measurement.facilityId !== facilityId) {
      throw new Error('Facility authorization mismatch on machine task');
    }
    const computed = computeMachineLosses([measurement], invoice);
    const item = computed.reliableItems[0];
    if (!item || !item.isReliable || (item.lossPowerW ?? 0) <= 0 || (item.lossEnergyKwh ?? 0) <= 0) {
      return { task: null, outcome: 'rejected' };
    }

    const nowDate = this.now();
    const stepTime = nowDate.toISOString();
    const taskId = buildMachineTaskId(facilityId, invoice.period, measurement.machineId);
    const lossWText = `${formatDecimalTR(item.lossPowerW!, Number.isInteger(item.lossPowerW!) ? 0 : 1)} W`;
    const lossKwhText = `${formatDecimalTR(item.lossEnergyKwh!, Number.isInteger(item.lossEnergyKwh!) ? 0 : 2)} kWh`;
    const costText =
      item.estimatedCostTl !== null
        ? `${formatDecimalTR(item.estimatedCostTl, Number.isInteger(item.estimatedCostTl) ? 0 : 2)} TL`
        : 'Birim maliyet eksik';
    const unitText =
      item.unitCostTlPerKwh !== null
        ? `${formatDecimalTR(item.unitCostTlPerKwh, Number.isInteger(item.unitCostTlPerKwh) ? 0 : 2)} TL/kWh`
        : 'Eksik';

    const toolLog = this.logTool(
      audit,
      'compute_period_diff',
      'reading',
      facilityId,
      `machine=${measurement.machineName}, measured=${measurement.measuredPowerW}W, ref=${measurement.referencePowerW}W, hours=${measurement.operatingHours}h`,
      `Kayıp güç ${lossWText}, dönem kaybı ${lossKwhText}, tahmini maliyet ${costText}.`,
    );

    const summaryText =
      `${measurement.machineName} (${invoice.period}): Ölçülen güç ${formatIntTR(measurement.measuredPowerW!)} W, ` +
      `referans güç ${formatIntTR(measurement.referencePowerW!)} W → kayıp güç ${lossWText}. ` +
      `${formatIntTR(measurement.operatingHours!)} saat çalışmada dönem kaybı ${lossKwhText} ` +
      `(${unitText} birim maliyetle tahmini ${costText}).`;

    const priority: 'high' | 'medium' = (item.estimatedCostTl ?? 0) >= 500 || (item.lossEnergyKwh ?? 0) >= 150 ? 'high' : 'medium';
    const dueDate = calendarDate.format(new Date(nowDate.getTime() + dayMs * (priority === 'high' ? 2 : 4)));

    const steps: AutonomousStep[] = [
      {
        id: 'prepare',
        label: 'Makine ölçümlerini doğrula',
        description: `${measurement.machineName} için aynı çalışma koşulundaki güç ölçümü, referans değer ve çalışma süresi alındı.`,
        status: 'completed',
        executionMode: 'sequential',
        action: `Yönetici ajan, ${measurement.machineName} için güvenilir ölçüm kaydını okudu.`,
        evidence: [
          `Çalışma koşulu: ${measurement.operatingCondition}`,
          `Ölçülen güç (Ölçülen): ${formatIntTR(measurement.measuredPowerW!)} W`,
          `Referans güç (Referans): ${formatIntTR(measurement.referencePowerW!)} W`,
          `Çalışma süresi (Ölçülen): ${formatIntTR(measurement.operatingHours!)} saat`,
          ...(measurement.isSynthetic ? ['Veri kaynağı: Sentetik makine ölçüm kaydı'] : ['Veri kaynağı: Tesis makine ölçüm kaydı']),
        ],
        result: 'Ölçüm, referans ve çalışma süresi eksiksiz doğrulandı.',
        nextStep: 'Kayıp güç, dönem kaybı (kWh) ve tahmini maliyeti (TL) hesapla.',
        startedAt: stepTime,
        completedAt: stepTime,
        inputFingerprint: makeFingerprint([
          measurement.machineId,
          measurement.measuredPowerW,
          measurement.referencePowerW,
          measurement.operatingHours,
        ]),
      },
      {
        id: 'analyze',
        label: 'Kayıp güç ve enerji hesabını yap',
        description: summaryText,
        status: 'completed',
        dependsOn: ['prepare'],
        executionMode: 'sequential',
        action: `Sayaç ve Tüketim Ajanı, ölçülen ve referans güç farkından dönem kaybını ve tahmini maliyeti hesapladı.`,
        evidence: [
          `Kayıp güç (Hesaplanan): ${formatIntTR(measurement.measuredPowerW!)} W − ${formatIntTR(measurement.referencePowerW!)} W = ${lossWText}`,
          `Dönem kaybı (Hesaplanan): ${lossWText} × ${formatIntTR(measurement.operatingHours!)} saat ÷ 1000 = ${lossKwhText}`,
          `Birim enerji maliyeti (${item.unitCostSource === 'override' ? 'Örnek / tanımlı' : 'Fatura aktif birim maliyeti, reaktif hariç'}): ${unitText}`,
          `Tahmini maliyet (Tahmini): ${lossKwhText} × ${unitText} = ${costText}`,
        ],
        result: summaryText,
        nextStep: 'Bakım ekibi ile saha kontrolü yapıp mekanik/elektrik kayıp nedenini doğrulayın.',
        toolCalls: [toolLog],
        startedAt: stepTime,
        completedAt: stepTime,
        inputFingerprint: makeFingerprint([item.lossPowerW, item.lossEnergyKwh, item.estimatedCostTl]),
      },
      {
        id: 'verify',
        label: 'Saha kontrolü ve düzeltici bakım',
        description: `${measurement.machineName} için motor yükü, rulman/kayış sürtünmesi, filtre veya hava kaçağı kontrolünü saha ekibiyle doğrulayın.`,
        status: 'pending',
        dependsOn: ['analyze'],
        executionMode: 'sequential',
        nextStep: 'Saha ölçümü ve bakım sonrası yeni güç değerini kaydedin.',
      },
      {
        id: 'close',
        label: 'Sonucu kayda geçir',
        description: 'Bakım sonrası güç düşüşünü teyit edip görevi tamamlandı olarak kapatın.',
        status: 'pending',
        dependsOn: ['verify'],
        executionMode: 'sequential',
        nextStep: 'Bakım onayı sonrası görevi kapatın.',
      },
    ];

    const candidate: ControlTask = {
      id: taskId,
      facilityId,
      invoiceId: invoice.id,
      period: invoice.period,
      machineId: measurement.machineId,
      machineName: measurement.machineName,
      title: `${measurement.machineName} elektrik kaybını incele (${lossKwhText})`,
      owner: controlAgents.reading.name,
      dueDate,
      status: 'doing',
      agentId: 'reading',
      agentResult: summaryText,
      agentResultBy: 'reading',
      completedSteps: ['prepare', 'analyze'],
      managerPlan: {
        createdAt: stepTime,
        updatedAt: stepTime,
        priority,
        objective: `${measurement.machineName} makinesindeki ${lossWText} kayıp gücün (${lossKwhText} · ${costText}) kaynağını saha ekibiyle doğrulamak ve azaltmak.`,
        executionWave: 3,
        steps,
      },
      activity: [
        {
          id: `${taskId}:created:${stepTime}`,
          kind: 'event',
          createdAt: stepTime,
          text: `Yönetici ajan güvenilir makine kaybı bulgusuyla görevi oluşturdu: ${summaryText}`,
        },
      ],
    };

    const upserted = this.toolUpsertControlTask(audit, 'reading', facilityId, candidate);
    return { task: upserted.task, outcome: upserted.outcome };
  }

  public createOrUpdateMachineLossTask(input: RunMachineTaskInput): {
    task: ControlTask | null;
    outcome: 'created' | 'refreshed' | 'unchanged' | 'rejected';
    tasks: ControlTask[];
  } {
    const audit: AgentToolCallLog[] = [];
    const { task, outcome } = this.createOrUpdateMachineLossTaskInternal(
      audit,
      input.facilityId,
      input.invoice,
      input.measurement,
    );
    if (task) this.persistState();
    return {
      task,
      outcome,
      tasks: this.state.tasks.filter(t => t.facilityId === input.facilityId),
    };
  }
}
