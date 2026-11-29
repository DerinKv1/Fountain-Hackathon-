import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InvoiceRecord } from '../src/types/voltshield';
import { buildManagerTasks, mergeManagerTasks } from '../src/utils/managerWorkflow';

const now = new Date('2026-11-29T09:00:00Z');
const previous: InvoiceRecord = {
  id: 'alpha-july', facilityId: 'alpha', period: 'Temmuz 2026',
  readingDays: 30, totalKwh: 300, totalAmount: 900, reactiveFee: 0,
};
const current: InvoiceRecord = {
  ...previous, id: 'alpha-aug', period: 'Ağustos 2026',
  readingDays: 39, totalKwh: 450, totalAmount: 1200, reactiveFee: 300,
};
const run = (invoice: InvoiceRecord, invoices: InvoiceRecord[]) =>
  buildManagerTasks({ facilityId: 'alpha', invoice, invoices, now });

test('manager prepares the relevant plans and leaves the external checks open', () => {
  const tasks = run(current, [previous, current]);
  assert.deepEqual(tasks.map(t => t.agentId).sort(), ['cost', 'quality', 'reactive', 'reading']);
  for (const task of tasks) {
    assert.equal(task.invoiceId, current.id);
    assert.equal(task.facilityId, 'alpha');
    assert.equal(task.status, 'doing');
    assert.deepEqual(task.completedSteps, ['prepare', 'analyze']);
    assert.deepEqual(task.managerPlan?.steps.map(s => s.id), ['prepare', 'analyze', 'verify', 'close']);
    assert.ok(task.agentResult);
    assert.ok(task.activity?.length);
  }
  const alias = { ...current, id: 'alpha-aug-reissued', period: '2026-08' };
  assert.deepEqual(run(alias, [previous, alias]).map(t => t.id), tasks.map(t => t.id));
});

test('the planner uses only the active facility and ignores future records', () => {
  const other = { ...current, id: 'foreign', facilityId: 'beta', totalAmount: 999_999 };
  const future = { ...current, id: 'future', period: 'Kasım 2026', readingDays: 98 };
  assert.deepEqual(run(current, [previous, current, other, future]), run(current, [previous, current]));
  assert.deepEqual(run(other, [previous, current, other]), []);
});

test('a missing adjacent month is a quality finding, not an invented cost comparison', () => {
  const october = { ...previous, id: 'alpha-oct', period: 'Ekim 2026', totalAmount: 5000 };
  assert.deepEqual(run(october, [previous, october]).map(t => t.agentId), ['quality']);
  const stable = { ...previous, id: 'alpha-aug-stable', period: 'Ağustos 2026' };
  assert.deepEqual(run(stable, [previous, stable]), []);
});

test('an individual specialist still creates the same task identity as the manager', () => {
  const tasks = buildManagerTasks({ facilityId: 'alpha', invoice: current, invoices: [previous, current], now, agentId: 'reactive' });
  assert.deepEqual(tasks.map(t => t.id), run(current, [previous, current]).filter(t => t.agentId === 'reactive').map(t => t.id));
});

test('the manager refreshes pending analysis in place and preserves notes and closed tasks', () => {
  const [result] = run(current, [previous, current]).filter(task => task.agentId === 'reactive');
  assert.ok(result);
  const noted = { ...result, activity: [...(result.activity ?? []), {
    id: 'note', kind: 'note' as const, text: 'existing audit note', createdAt: now.toISOString(),
  }] };
  const corrected = { ...current, reactiveFee: 220 };
  const revised = run(corrected, [previous, corrected]).filter(task => task.agentId === 'reactive');
  const merged = mergeManagerTasks([noted], revised);
  assert.equal(merged.createdCount, 0);
  assert.equal(merged.refreshedCount, 1);
  assert.equal(merged.tasks[0].id, result.id);
  assert.equal(merged.tasks[0].dueDate, result.dueDate);
  assert.ok(merged.tasks[0].activity?.some(entry => entry.id === 'note'));
  assert.notEqual(merged.tasks[0].agentResult, result.agentResult);
  assert.equal(mergeManagerTasks(merged.tasks, revised).refreshedCount, 0);
  const closed = { ...noted, status: 'done' as const };
  assert.deepEqual(mergeManagerTasks([closed], revised).tasks, [closed]);
});
