import type {
  ControlAgentId,
  ControlTask,
  ControlTaskStatus,
  ControlTaskStep,
  ExternalEvidenceRecord,
  ExternalRecordType,
  InvoiceRecord,
  ManagerRun,
} from '../types/voltshield';

export interface AutonomousFacilityState {
  facilityId: string;
  modelAvailable: boolean;
  tasks: ControlTask[];
  runs: ManagerRun[];
  externalRecords: ExternalEvidenceRecord[];
}

export interface AddExternalRecordPayload {
  facilityId: string;
  period: string;
  recordType: ExternalRecordType;
  title: string;
  source: string;
  isSynthetic?: boolean;
  metrics: ExternalEvidenceRecord['metrics'];
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const err = (body as { error?: string; detail?: string }).detail || (body as { error?: string }).error || `HTTP ${response.status}`;
    throw new Error(err);
  }
  return (await response.json()) as T;
}

export function fetchAutonomousState(facilityId: string): Promise<AutonomousFacilityState> {
  return requestJson<AutonomousFacilityState>(
    `/api/autonomous/state?facilityId=${encodeURIComponent(facilityId)}`,
    { method: 'GET' },
  );
}

export function runAutonomousManager(payload: {
  facilityId: string;
  invoice: InvoiceRecord;
  invoices: InvoiceRecord[];
}): Promise<{
  run: ManagerRun;
  tasks: ControlTask[];
  externalRecords: ExternalEvidenceRecord[];
}> {
  return requestJson('/api/autonomous/run', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function submitExternalRecord(payload: AddExternalRecordPayload): Promise<{
  record: ExternalEvidenceRecord;
  resumedTasks: ControlTask[];
  run: ManagerRun | null;
  tasks: ControlTask[];
  externalRecords: ExternalEvidenceRecord[];
}> {
  return requestJson('/api/autonomous/external-records', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createServerTask(payload: {
  facilityId: string;
  title: string;
  owner: string;
  dueDate: string;
  invoiceId?: string;
  period?: string;
  agentId?: ControlAgentId;
}): Promise<{ task: ControlTask }> {
  return requestJson('/api/autonomous/tasks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function patchServerTask(
  taskId: string,
  payload: {
    facilityId: string;
    status?: ControlTaskStatus;
    toggleStep?: { step: ControlTaskStep; checked: boolean };
    note?: string;
    reassign?: { owner: string; agentId?: ControlAgentId; invoiceId?: string; period?: string };
  },
): Promise<{ task: ControlTask }> {
  return requestJson(`/api/autonomous/tasks/${encodeURIComponent(taskId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
