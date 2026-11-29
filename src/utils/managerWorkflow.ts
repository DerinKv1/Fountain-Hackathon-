import type { ControlAgentId, ControlTask, InvoiceRecord } from '../types/voltshield';
import { parseInvoiceMonth } from './invoiceHistory';
import { facilityOf, getAdjacentInvoiceComparison, getInvoiceComparison, invoicePeriodKey } from './operations';
import { analyzeControlTask, controlAgents, getTaskRoadmap, inspectInvoiceQuality, morningAgents } from './taskAnalysis';

interface ManagerScope {
  facilityId: string;
  invoice: InvoiceRecord;
  invoices: readonly InvoiceRecord[];
  now: Date;
  agentId?: ControlAgentId;
}

const calendarDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' });
const dayMs = 24 * 60 * 60 * 1000;

export function buildManagerTasks({ facilityId, invoice, invoices, now, agentId }: ManagerScope): ControlTask[] {
  if (facilityOf(invoice) !== facilityId) return [];

  const month = parseInvoiceMonth(invoice.period);
  const scoped = invoices.filter(item => {
    if (facilityOf(item) !== facilityId) return false;
    const itemMonth = parseInvoiceMonth(item.period);
    return itemMonth === null || (month !== null && itemMonth <= month);
  });
  const prior = getInvoiceComparison(scoped, invoice, 'consecutive').previous;
  const comparison = getAdjacentInvoiceComparison(invoice, prior ?? undefined);
  const abnormalReading = !Number.isInteger(invoice.readingDays) || invoice.readingDays < 25 || invoice.readingDays > 35;
  const actionable: Record<ControlAgentId, boolean> = {
    quality: inspectInvoiceQuality(scoped).needsReview,
    reactive: invoice.reactiveFee > 0,
    cost: (comparison.amountDiff ?? 0) > 0,
    reading: abnormalReading || Math.abs(comparison.daysDiff ?? 0) >= 3,
  };

  const createdAt = now.toISOString();
  return morningAgents.filter(id => actionable[id] && (!agentId || agentId === id)).map(id => {
    const agent = controlAgents[id];
    const taskId = 'manager-' + [facilityId, invoicePeriodKey(invoice.period), id]
      .map(value => encodeURIComponent(String(value))).join(':');
    const priority = id === 'quality' || id === 'reactive' ? 'high' : 'medium';
    const agentResult = analyzeControlTask(id, comparison, scoped);
    const steps = getTaskRoadmap(id).map(step => {
      if (step.id === 'prepare') {
        const scope = comparison.previous ? invoice.period + ' ve ' + comparison.previous.period : invoice.period;
        return { ...step, description: scope + ' için uygulamada bulunan fatura verileri inceleme kapsamına alındı.' };
      }
      if (step.id === 'analyze') return { ...step, description: agentResult };
      return step;
    });

    return {
      id: taskId, facilityId, title: agent.task, owner: agent.name,
      dueDate: calendarDate.format(new Date(now.getTime() + dayMs * (priority === 'high' ? 1 : 3))),
      status: 'doing', agentId: id, invoiceId: invoice.id, period: invoice.period,
      agentResult, agentResultBy: id, completedSteps: ['prepare', 'analyze'],
      managerPlan: { createdAt, priority, steps },
      activity: [{
        id: taskId + ':created', kind: 'event', createdAt,
        text: 'Yönetici ajan görevi oluşturdu. ' + agent.name + ' fatura verisini inceledi ve doğrulama planını hazırladı.',
      }],
    };
  });
}

export function mergeManagerTasks(previous: ControlTask[], planned: ControlTask[]) {
  const candidates = new Map(planned.map(task => [task.id, task]));
  let refreshedCount = 0;
  const existing = previous.map(task => {
    const candidate = candidates.get(task.id);
    if (!candidate) return task;
    candidates.delete(task.id);

    const plan = task.managerPlan;
    const nextPlan = candidate.managerPlan;
    const steps = task.completedSteps;
    if (!plan || !nextPlan || task.facilityId !== candidate.facilityId || task.status === 'done'
      || task.agentId !== candidate.agentId || task.owner !== candidate.owner || steps?.length !== 2
      || !steps.includes('prepare') || !steps.includes('analyze')) return task;

    const changed = task.invoiceId !== candidate.invoiceId || task.agentResult !== candidate.agentResult
      || plan.priority !== nextPlan.priority || JSON.stringify(plan.steps) !== JSON.stringify(nextPlan.steps);
    if (!changed) return task;

    refreshedCount++;
    return {
      ...task,
      invoiceId: candidate.invoiceId,
      period: candidate.period,
      agentResult: candidate.agentResult,
      agentResultBy: candidate.agentResultBy,
      managerPlan: { ...nextPlan, createdAt: plan.createdAt },
      activity: [...(task.activity ?? []), {
        id: task.id + ':refresh:' + nextPlan.createdAt,
        kind: 'event' as const,
        createdAt: nextPlan.createdAt,
        text: 'Yönetici ajan değişen fatura bulgularını ve doğrulama planını güncelledi.',
      }],
    };
  });
  const createdCount = candidates.size;
  const tasks = createdCount || refreshedCount ? [...candidates.values(), ...existing] : previous;
  return { tasks, createdCount, refreshedCount };
}
