import { comparePeriods, computeDailyKwh, formatDecimalTR, formatIntTR, formatSignedIntTR } from '../../utils/calculations';
import { getInvoiceHistory, getInvoiceSplit, parseInvoiceMonth } from '../../utils/invoiceHistory';
import { facilityOf, getBillChange } from '../../utils/operations';
import { MAX_AGENT_FACT, MAX_AGENT_QUESTION, SPECIALIST_IDS } from './agentContracts';
import type { AgentAnswer, AgentQuestion, SpecialistId } from './agentContracts';
import { normalize } from './knowledgeMatcher';
import type { AssistantAnswer, AssistantContext, AssistantTarget, Evidence } from './types';

const periodLabel = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const targets: Record<SpecialistId, AssistantTarget> = {
  cost: { tab: 'bugun', label: 'Enerji Panosu' },
  reactive: { tab: 'kayip', label: 'Kayıp Kaynakları' },
  reading: { tab: 'analiz', label: 'Analiz ve Trendler', metric: 'kwh' },
  quality: { tab: 'gorevler', label: 'Görevler' },
};
const number = (value: number, unit: string) => Number.isFinite(value) ? formatDecimalTR(value) + ' ' + unit : 'Veri yok';

export function prepareAgentQuestion(question: string, ctx: AssistantContext) {
  const current = ctx.selectedInvoice;
  const q = normalize(question);
  const comparesFacilities = /\b(hangi tesis\w*|tesisler\w*|tesis\w* (?:karsilastir|kiyas)\w*)\b/.test(q);
  const namesOtherFacility = ctx.facilities.some(facility => {
    const name = normalize(facility.name.split('·')[0]);
    return facility.id !== ctx.facilityId && name.length >= 3 && q.includes(name);
  });
  if (!question || question.length > MAX_AGENT_QUESTION || !current || facilityOf(current) !== ctx.facilityId
    || comparesFacilities || namesOtherFacility) return null;
  const month = parseInvoiceMonth(current.period);
  if (month === null) return null;

  const at = new Date(month);
  const priorMonth = Date.UTC(at.getUTCFullYear(), at.getUTCMonth() - 1, 1);
  const start = Date.UTC(at.getUTCFullYear(), at.getUTCMonth() - 5, 1);
  const activeInvoices = ctx.invoices.filter(invoice => facilityOf(invoice) === ctx.facilityId);
  if (!activeInvoices.some(invoice => invoice.id === current.id)) return null;
  const { timeline } = getInvoiceHistory(activeInvoices, current.id);
  const previous = timeline.find(entry => entry.date.getTime() === priorMonth)?.invoice;
  const history = timeline.filter(entry => entry.date.getTime() >= start && entry.date.getTime() <= month);
  const inWindow = activeInvoices.filter(invoice => {
    const date = parseInvoiceMonth(invoice.period);
    return date !== null && date >= start && date <= month;
  });
  const delta = getBillChange(comparePeriods(current, previous ?? null));
  const reactive = getInvoiceSplit(current);
  const activeTasks = ctx.tasks.filter(task => task.facilityId === ctx.facilityId);
  const period = periodLabel.format(month);

  const evidence: Record<SpecialistId, Evidence[]> = {
    cost: [
      { label: 'Toplam fatura', value: number(current.totalAmount, 'TL') },
      { label: 'Birim maliyet', value: current.totalKwh > 0 ? number(current.totalAmount / current.totalKwh, 'TL/kWh') : 'Veri yok' },
      ...(previous && delta ? [
        { label: periodLabel.format(priorMonth) + ' toplamı', value: number(previous.totalAmount, 'TL') },
        { label: 'Aylık fark', value: formatSignedIntTR(delta.total, 'TL') },
        { label: 'Reaktif dışı tutar farkı', value: formatSignedIntTR(delta.other, 'TL') },
      ] : [{ label: 'Önceki takvim ayı', value: 'Fatura kaydı yok' }]),
    ],
    reactive: [
      { label: 'Reaktif bedel', value: reactive ? number(reactive.reactive, 'TL') : 'Veri yok veya tutar geçersiz' },
      { label: 'Toplam faturadaki pay', value: reactive ? '%' + formatDecimalTR(reactive.percent, 1) : 'Hesaplanamadı' },
      ...(delta ? [{ label: 'Aylık reaktif bedel farkı', value: formatSignedIntTR(delta.reactive, 'TL') }] : []),
    ],
    reading: [
      { label: 'Okuma süresi', value: number(current.readingDays, 'gün') },
      { label: 'Toplam tüketim', value: number(current.totalKwh, 'kWh') },
      { label: 'Günlük ortalama', value: current.readingDays > 0 ? number(computeDailyKwh(current), 'kWh/gün') : 'Veri yok' },
      { label: 'Son 6 takvim ayında kayıtlı tüketim', value: history.map(entry =>
        periodLabel.format(entry.date) + ' ' + number(entry.invoice.totalKwh, 'kWh')).join(' · ') },
    ],
    quality: [
      { label: 'Son 6 takvim ayında kayıtlı dönem', value: formatIntTR(history.length) },
      { label: 'Son 6 takvim ayında kaydı olmayan dönem', value: formatIntTR(6 - history.length) },
      { label: 'Son 6 takvim ayında yinelenen satır', value: formatIntTR(inWindow.length - history.length) },
      { label: 'Tesis genelinde açık/işlemde görev', value: activeTasks.filter(task => task.status !== 'done').length.toString() },
      { label: 'Tesis genelinde tamamlanan görev', value: activeTasks.filter(task => task.status === 'done').length.toString() },
    ],
  };

  const facts = { cost: '', reactive: '', reading: '', quality: '' };
  for (const id of SPECIALIST_IDS) {
    facts[id] = ['Kapsam: seçili tesis, ' + period, ...evidence[id].map(item => item.label + ': ' + item.value)]
      .join('\n').slice(0, MAX_AGENT_FACT);
  }
  const request: AgentQuestion = { question, facts };
  return { request, evidence, period };
}

export function buildAgentReply(answer: AgentAnswer, evidence: Record<SpecialistId, Evidence[]>): AssistantAnswer {
  return {
    kind: 'live',
    text: answer.text,
    evidence: answer.specialists.flatMap(id => evidence[id]),
    target: targets[answer.specialists[0]],
  };
}
