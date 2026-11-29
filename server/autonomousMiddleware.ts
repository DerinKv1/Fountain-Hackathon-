import type { IncomingMessage, ServerResponse } from 'node:http';
import type {
  ControlAgentId,
  ControlTaskStatus,
  ControlTaskStep,
  ExternalRecordType,
  InvoiceRecord,
  MachineMeasurementRecord,
} from '../src/types/voltshield.ts';
import {
  AutonomousExecutor,
  type AddExternalRecordInput,
  type CreateManualTaskInput,
  type PatchTaskInput,
  type UpsertMachineMeasurementInput,
} from './autonomousExecutor.ts';

const PREFIX = '/api/autonomous';
const MAX_BODY_BYTES = 256 * 1024;

const VALID_RECORD_TYPES = new Set<ExternalRecordType>([
  'reactive_meter',
  'tariff_breakdown',
  'meter_reading_log',
  'raw_invoice_archive',
]);
const VALID_STATUSES = new Set<ControlTaskStatus>(['todo', 'doing', 'done']);
const VALID_STEPS = new Set<ControlTaskStep>(['prepare', 'analyze', 'verify', 'close']);
const VALID_AGENTS = new Set<ControlAgentId>(['reactive', 'cost', 'reading', 'quality']);

function json(res: ServerResponse, status: number, body: object) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  if (Number(req.headers['content-length']) > MAX_BODY_BYTES) {
    throw new Error('body_too_large');
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > MAX_BODY_BYTES) throw new Error('body_too_large');
    chunks.push(bytes);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isInvoice(value: unknown): value is InvoiceRecord {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.period === 'string' &&
    typeof value.readingDays === 'number' &&
    typeof value.totalKwh === 'number' &&
    typeof value.totalAmount === 'number' &&
    typeof value.reactiveFee === 'number'
  );
}

export interface AutonomousMiddlewareSettings {
  apiKey?: string;
  model?: string;
  storagePath?: string;
}

export function createAutonomousMiddleware(
  settings: AutonomousMiddlewareSettings = {},
  executorInstance?: AutonomousExecutor,
) {
  const executor =
    executorInstance ??
    new AutonomousExecutor({
      apiKey: settings.apiKey,
      model: settings.model,
      storagePath: settings.storagePath,
    });

  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rawUrl = req.url ?? '';
    if (!rawUrl.startsWith(PREFIX)) return next();

    const parsedUrl = new URL(rawUrl, 'http://localhost');
    const pathname = parsedUrl.pathname;
    const method = (req.method ?? 'GET').toUpperCase();

    try {
      // GET /api/autonomous/state?facilityId=...
      if (method === 'GET' && pathname === `${PREFIX}/state`) {
        const facilityId = parsedUrl.searchParams.get('facilityId')?.trim() ?? '';
        if (!facilityId) return json(res, 400, { error: 'facilityId_required' });
        return json(res, 200, executor.getFacilityState(facilityId));
      }

      // POST /api/autonomous/run
      if (method === 'POST' && pathname === `${PREFIX}/run`) {
        const body = await readJsonBody(req);
        if (!isRecord(body)) return json(res, 400, { error: 'invalid_body' });
        const facilityId = typeof body.facilityId === 'string' ? body.facilityId.trim() : '';
        if (!facilityId || !isInvoice(body.invoice) || !Array.isArray(body.invoices)) {
          return json(res, 400, { error: 'invalid_run_payload' });
        }
        const invoices = body.invoices.filter(isInvoice);
        const machineMeasurements = Array.isArray(body.machineMeasurements)
          ? (body.machineMeasurements as MachineMeasurementRecord[])
          : undefined;
        const result = await executor.runManager({
          facilityId,
          invoice: body.invoice,
          invoices,
          machineMeasurements,
        });
        return json(res, 200, result);
      }

      // POST /api/autonomous/machine-measurements
      if (method === 'POST' && pathname === `${PREFIX}/machine-measurements`) {
        const body = await readJsonBody(req);
        if (!isRecord(body)) return json(res, 400, { error: 'invalid_body' });
        const facilityId = typeof body.facilityId === 'string' ? body.facilityId.trim() : '';
        const machineId = typeof body.machineId === 'string' ? body.machineId.trim() : '';
        const machineName = typeof body.machineName === 'string' ? body.machineName.trim() : '';
        const period = typeof body.period === 'string' ? body.period.trim() : '';
        if (!facilityId || !machineId || !machineName || !period) {
          return json(res, 400, { error: 'invalid_machine_measurement' });
        }
        const numOrNull = (val: unknown) =>
          typeof val === 'number' && Number.isFinite(val) ? val : null;
        const payload: UpsertMachineMeasurementInput = {
          facilityId,
          machineId,
          machineName,
          period,
          operatingCondition:
            typeof body.operatingCondition === 'string' ? body.operatingCondition : '',
          measuredPowerW: numOrNull(body.measuredPowerW),
          referencePowerW: numOrNull(body.referencePowerW),
          operatingHours: numOrNull(body.operatingHours),
          unitCostOverrideTlPerKwh: numOrNull(body.unitCostOverrideTlPerKwh),
          isSynthetic: Boolean(body.isSynthetic),
          notes: typeof body.notes === 'string' ? body.notes : undefined,
        };
        const result = executor.upsertMachineMeasurement(payload);
        return json(res, 200, result);
      }

      // POST /api/autonomous/machine-task
      if (method === 'POST' && pathname === `${PREFIX}/machine-task`) {
        const body = await readJsonBody(req);
        if (!isRecord(body)) return json(res, 400, { error: 'invalid_body' });
        const facilityId = typeof body.facilityId === 'string' ? body.facilityId.trim() : '';
        if (!facilityId || !isInvoice(body.invoice) || !isRecord(body.measurement)) {
          return json(res, 400, { error: 'invalid_machine_task_payload' });
        }
        const result = executor.createOrUpdateMachineLossTask({
          facilityId,
          invoice: body.invoice,
          measurement: body.measurement as unknown as MachineMeasurementRecord,
        });
        if (!result.task) {
          return json(res, 422, { error: 'unreliable_machine_measurement' });
        }
        return json(res, 200, result);
      }

      // POST /api/autonomous/external-records
      if (method === 'POST' && pathname === `${PREFIX}/external-records`) {
        const body = await readJsonBody(req);
        if (!isRecord(body)) return json(res, 400, { error: 'invalid_body' });
        const facilityId = typeof body.facilityId === 'string' ? body.facilityId.trim() : '';
        const period = typeof body.period === 'string' ? body.period.trim() : '';
        const recordType = body.recordType as ExternalRecordType;
        const title = typeof body.title === 'string' ? body.title.trim() : '';
        const source = typeof body.source === 'string' ? body.source.trim() : '';
        if (!facilityId || !period || !title || !VALID_RECORD_TYPES.has(recordType)) {
          return json(res, 400, { error: 'invalid_external_record' });
        }
        const payload: AddExternalRecordInput = {
          facilityId,
          period,
          recordType,
          title,
          source: source || 'Tesis kayıt deposu',
          isSynthetic: Boolean(body.isSynthetic),
          metrics: isRecord(body.metrics) ? (body.metrics as AddExternalRecordInput['metrics']) : {},
        };
        const result = executor.addExternalRecordAndResume(payload);
        return json(res, 200, result);
      }

      // POST /api/autonomous/tasks
      if (method === 'POST' && pathname === `${PREFIX}/tasks`) {
        const body = await readJsonBody(req);
        if (!isRecord(body)) return json(res, 400, { error: 'invalid_body' });
        const facilityId = typeof body.facilityId === 'string' ? body.facilityId.trim() : '';
        const title = typeof body.title === 'string' ? body.title.trim() : '';
        const owner = typeof body.owner === 'string' ? body.owner.trim() : '';
        const dueDate = typeof body.dueDate === 'string' ? body.dueDate.trim() : '';
        const agentId =
          typeof body.agentId === 'string' && VALID_AGENTS.has(body.agentId as ControlAgentId)
            ? (body.agentId as ControlAgentId)
            : undefined;
        if (!facilityId || !title || (!owner && !agentId) || !dueDate) {
          return json(res, 400, { error: 'invalid_task_payload' });
        }
        const payload: CreateManualTaskInput = {
          facilityId,
          title,
          owner,
          dueDate,
          agentId,
          invoiceId: typeof body.invoiceId === 'string' ? body.invoiceId : undefined,
          period: typeof body.period === 'string' ? body.period : undefined,
        };
        const task = executor.createManualTask(payload);
        return json(res, 200, { task });
      }

      // PATCH /api/autonomous/tasks/:taskId
      if (method === 'PATCH' && pathname.startsWith(`${PREFIX}/tasks/`)) {
        const taskId = decodeURIComponent(pathname.slice(`${PREFIX}/tasks/`.length));
        if (!taskId) return json(res, 400, { error: 'taskId_required' });
        const body = await readJsonBody(req);
        if (!isRecord(body)) return json(res, 400, { error: 'invalid_body' });
        const facilityId = typeof body.facilityId === 'string' ? body.facilityId.trim() : '';
        if (!facilityId) return json(res, 400, { error: 'facilityId_required' });

        const patch: PatchTaskInput = { facilityId };
        if (typeof body.status === 'string' && VALID_STATUSES.has(body.status as ControlTaskStatus)) {
          patch.status = body.status as ControlTaskStatus;
        }
        if (
          isRecord(body.toggleStep) &&
          typeof body.toggleStep.step === 'string' &&
          VALID_STEPS.has(body.toggleStep.step as ControlTaskStep) &&
          typeof body.toggleStep.checked === 'boolean'
        ) {
          patch.toggleStep = {
            step: body.toggleStep.step as ControlTaskStep,
            checked: body.toggleStep.checked,
          };
        }
        if (typeof body.note === 'string' && body.note.trim()) {
          patch.note = body.note;
        }
        if (isRecord(body.reassign) && typeof body.reassign.owner === 'string') {
          patch.reassign = {
            owner: body.reassign.owner,
            agentId:
              typeof body.reassign.agentId === 'string' &&
              VALID_AGENTS.has(body.reassign.agentId as ControlAgentId)
                ? (body.reassign.agentId as ControlAgentId)
                : undefined,
            invoiceId: typeof body.reassign.invoiceId === 'string' ? body.reassign.invoiceId : undefined,
            period: typeof body.reassign.period === 'string' ? body.reassign.period : undefined,
          };
        }

        const updated = executor.patchTask(taskId, patch);
        if (!updated) return json(res, 404, { error: 'task_not_found' });
        return json(res, 200, { task: updated });
      }

      return json(res, 404, { error: 'not_found' });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'server_error';
      if (msg === 'body_too_large') return json(res, 413, { error: 'body_too_large' });
      if (msg.includes('Facility authorization mismatch')) return json(res, 403, { error: 'facility_forbidden' });
      return json(res, 500, { error: 'autonomous_error', detail: msg });
    }
  };
}
