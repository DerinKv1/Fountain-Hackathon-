import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { AutonomousExecutor } from '../server/autonomousExecutor.ts';
import type { InvoiceRecord } from '../src/types/voltshield.ts';

function tempStorePath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'voltshield-auto-'));
  return path.join(dir, 'state.json');
}

const july: InvoiceRecord = {
  id: 'syn-july',
  facilityId: 'tesis-a',
  period: 'Temmuz 2026',
  readingDays: 30,
  totalKwh: 20_000,
  totalAmount: 80_000,
  reactiveFee: 0,
  isSample: true,
};

const august: InvoiceRecord = {
  id: 'syn-aug',
  facilityId: 'tesis-a',
  period: 'Ağustos 2026',
  readingDays: 31,
  totalKwh: 21_000,
  totalAmount: 108_500,
  reactiveFee: 18_500,
  isSample: true,
};

const foreignInvoice: InvoiceRecord = {
  id: 'foreign-aug',
  facilityId: 'tesis-b',
  period: 'Ağustos 2026',
  readingDays: 31,
  totalKwh: 99_999,
  totalAmount: 999_999,
  reactiveFee: 250_000,
  isSample: true,
};

test('end-to-end acceptance: synthetic cost + reactive run, waiting meter data, auto-resume, persistence, idempotency, and facility isolation', async () => {
  const storagePath = tempStorePath();
  const executor = new AutonomousExecutor({ storagePath });

  // 1. Run manager with synthetic cost increase + reactive fee + foreign facility invoice in payload
  const firstRun = await executor.runManager({
    facilityId: 'tesis-a',
    invoice: august,
    invoices: [july, august, foreignInvoice],
  });

  // Two specialists triggered: reactive (Wave 1 parallel) + cost (Wave 2 sequential cross-check)
  assert.equal(firstRun.run.taskIds.length, 2);
  assert.equal(firstRun.run.createdCount, 2);
  assert.equal(firstRun.run.status, 'waiting_data');
  assert.equal(firstRun.run.modelStatus, 'unavailable');
  assert.ok(firstRun.run.modelNote && firstRun.run.modelNote.length > 10);
  assert.equal(firstRun.run.specialists?.reactive.wave, 1);
  assert.equal(firstRun.run.specialists?.reactive.executionMode, 'parallel');
  assert.equal(firstRun.run.specialists?.cost.wave, 2);
  assert.equal(firstRun.run.specialists?.cost.executionMode, 'sequential');

  const reactiveTask = firstRun.tasks.find(t => t.agentId === 'reactive');
  const costTask = firstRun.tasks.find(t => t.agentId === 'cost');
  assert.ok(reactiveTask);
  assert.ok(costTask);

  // Verify foreign facility data never leaked into evidence or result
  assert.ok(!reactiveTask.agentResult?.includes('999.999'));
  assert.ok(!costTask.agentResult?.includes('999.999'));
  assert.equal(firstRun.tasks.every(t => t.facilityId === 'tesis-a'), true);

  // Verify prepare + analyze are completed with real tool evidence, while verify is waiting_data
  const reactiveVerify = reactiveTask.managerPlan?.steps.find(s => s.id === 'verify');
  assert.equal(reactiveVerify?.status, 'waiting_data');
  assert.ok(reactiveVerify?.missingData?.whatIsMissing.includes('Reaktif sayaç'));
  assert.ok(reactiveVerify?.missingData?.searchedIn.includes('tesis-a'));
  assert.ok(reactiveVerify?.missingData?.onDataArrival.includes('otomatik devam'));
  assert.deepEqual(reactiveTask.completedSteps, ['prepare', 'analyze']);

  // 2. Add a user note and re-run manager — must NOT duplicate tasks and MUST preserve user notes
  const noted = executor.patchTask(reactiveTask.id, {
    facilityId: 'tesis-a',
    note: 'Bakım ekibinden pano raporu istendi.',
  });
  assert.ok(noted?.activity?.some(a => a.kind === 'note' && a.text.includes('pano raporu')));

  const secondRun = await executor.runManager({
    facilityId: 'tesis-a',
    invoice: august,
    invoices: [july, august],
  });
  assert.equal(secondRun.run.createdCount, 0);
  assert.equal(secondRun.tasks.length, 2);
  const reactiveAfterRerun = secondRun.tasks.find(t => t.id === reactiveTask.id);
  assert.ok(reactiveAfterRerun?.activity?.some(a => a.kind === 'note' && a.text.includes('pano raporu')));

  // 3. Simulate server restart / page refresh by creating a fresh AutonomousExecutor pointing to same disk file
  const reloadedExecutor = new AutonomousExecutor({ storagePath });
  const persistedState = reloadedExecutor.getFacilityState('tesis-a');
  assert.equal(persistedState.tasks.length, 2);
  assert.equal(persistedState.runs.length, 1);
  assert.equal(reloadedExecutor.getFacilityState('tesis-b').tasks.length, 0);

  // 4. Add synthetic reactive meter record -> must auto-resume waiting reactive task from verify step
  const resumed = reloadedExecutor.addExternalRecordAndResume({
    facilityId: 'tesis-a',
    period: 'Ağustos 2026',
    recordType: 'reactive_meter',
    title: 'Ağustos 2026 Sentetik Reaktif Sayaç Kaydı',
    source: 'OSB Sayaç Okuma Sistemi',
    isSynthetic: true,
    metrics: {
      inductiveRatioPct: 26.4,
      capacitiveRatioPct: 4.1,
      compensationPanelStatus: '2. kademe kondansatör kontaktörü arızalı',
    },
  });

  assert.equal(resumed.resumedTasks.length, 1);
  const resumedReactive = resumed.resumedTasks[0];
  assert.equal(resumedReactive.id, reactiveTask.id);
  const resumedVerify = resumedReactive.managerPlan?.steps.find(s => s.id === 'verify');
  assert.equal(resumedVerify?.status, 'completed');
  assert.ok(resumedVerify?.result?.includes('%26,4'));
  assert.ok(resumedVerify?.evidence?.some(e => e.includes('kontaktörü arızalı')));
  assert.deepEqual(resumedReactive.completedSteps, ['prepare', 'analyze', 'verify']);

  // Cost task still waits for its own tariff_breakdown record
  const costAfterReactiveResume = resumed.tasks.find(t => t.id === costTask.id);
  assert.equal(costAfterReactiveResume?.managerPlan?.steps.find(s => s.id === 'verify')?.status, 'waiting_data');

  // 5. Cross-facility authorization check: attempting to run on foreign invoice must fail
  await assert.rejects(
    () =>
      reloadedExecutor.runManager({
        facilityId: 'tesis-a',
        invoice: foreignInvoice,
        invoices: [july, august, foreignInvoice],
      }),
    /Facility authorization mismatch/,
  );

  fs.rmSync(path.dirname(storagePath), { recursive: true, force: true });
});
