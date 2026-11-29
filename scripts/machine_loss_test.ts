import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { AutonomousExecutor } from '../server/autonomousExecutor.ts';
import type { InvoiceRecord, MachineMeasurementRecord } from '../src/types/voltshield.ts';
import { computeMachineLosses } from '../src/utils/machineLoss.ts';

function tempStorePath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'voltshield-machine-'));
  return path.join(dir, 'state.json');
}

const invoice: InvoiceRecord = {
  id: 'fac-aug',
  facilityId: 'tesis-m',
  period: 'Ağustos 2026',
  readingDays: 31,
  totalKwh: 20_000,
  totalAmount: 100_000,
  reactiveFee: 20_000, // active energy = 80,000 TL -> 4 TL/kWh excluding reactive fee
  isSample: true,
};

test('machine loss acceptance: 250 W × 120 h = 30 kWh and 4 TL/kWh = 120 TL, matching task detail and excluding missing measurements', () => {
  const syntheticMachine: MachineMeasurementRecord = {
    id: 'm-1',
    facilityId: 'tesis-m',
    machineId: 'motor-1',
    machineName: 'Sentetik Test Motoru',
    period: 'Ağustos 2026',
    operatingCondition: 'Sabit yük · 1450 dev/dk',
    measuredPowerW: 1250,
    referencePowerW: 1000,
    operatingHours: 120,
    unitCostOverrideTlPerKwh: 4,
    isSynthetic: true,
    recordedAt: '2026-08-29T09:00:00Z',
  };

  const missingRefMachine: MachineMeasurementRecord = {
    id: 'm-2',
    facilityId: 'tesis-m',
    machineId: 'pompa-eksik',
    machineName: 'Referansı Eksik Pompa',
    period: 'Ağustos 2026',
    operatingCondition: 'Nominal debi',
    measuredPowerW: 4500,
    referencePowerW: null,
    operatingHours: 100,
    isSynthetic: true,
    recordedAt: '2026-08-29T09:05:00Z',
  };

  const result = computeMachineLosses([syntheticMachine, missingRefMachine], invoice);

  // Only reliable machine enters chart & totals; missing measurement is excluded
  assert.equal(result.reliableItems.length, 1);
  assert.equal(result.incompleteItems.length, 1);
  assert.deepEqual(result.incompleteItems[0].missingFields, ['Referans güç (W)']);

  const item = result.reliableItems[0];
  assert.equal(item.lossPowerW, 250);
  assert.equal(item.lossEnergyKwh, 30);
  assert.equal(item.unitCostTlPerKwh, 4);
  assert.equal(item.estimatedCostTl, 120);
  assert.equal(item.sharePct, 100);
  assert.equal(result.totalLossKwh, 30);
  assert.equal(result.totalEstimatedCostTl, 120);

  // Manager Agent creates machine task with identical numbers, updates idempotently, preserves notes, rejects incomplete machine
  const storagePath = tempStorePath();
  const executor = new AutonomousExecutor({ storagePath });

  const rejected = executor.createOrUpdateMachineLossTask({
    facilityId: 'tesis-m',
    invoice,
    measurement: missingRefMachine,
  });
  assert.equal(rejected.outcome, 'rejected');
  assert.equal(rejected.task, null);

  const created = executor.createOrUpdateMachineLossTask({
    facilityId: 'tesis-m',
    invoice,
    measurement: syntheticMachine,
  });
  assert.equal(created.outcome, 'created');
  assert.ok(created.task);
  assert.ok(created.task.agentResult?.includes('250 W'));
  assert.ok(created.task.agentResult?.includes('30 kWh'));
  assert.ok(created.task.agentResult?.includes('120 TL'));

  // Add user note and re-run with updated measurement -> updates existing task without duplicating
  executor.patchTask(created.task.id, {
    facilityId: 'tesis-m',
    note: 'Rulman kontrolü planlandı.',
  });

  const refreshed = executor.createOrUpdateMachineLossTask({
    facilityId: 'tesis-m',
    invoice,
    measurement: { ...syntheticMachine, measuredPowerW: 1300 },
  });
  assert.equal(refreshed.outcome, 'refreshed');
  assert.equal(refreshed.tasks.length, 1);
  assert.equal(refreshed.task?.id, created.task.id);
  assert.ok(refreshed.task?.agentResult?.includes('300 W'));
  assert.ok(refreshed.task?.activity?.some(a => a.kind === 'note' && a.text.includes('Rulman kontrolü')));

  // Only total invoice (no machine measurements) -> zero fabricated losses
  const emptyResult = computeMachineLosses([], invoice);
  assert.equal(emptyResult.reliableItems.length, 0);
  assert.equal(emptyResult.totalLossKwh, 0);
  assert.equal(emptyResult.totalEstimatedCostTl, 0);

  fs.rmSync(path.dirname(storagePath), { recursive: true, force: true });
});
