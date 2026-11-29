import type { BusinessSettings, ControlTask, InvoiceRecord, PeriodComparison, ReportTemplateKey } from '../types/voltshield';
import { buildFindings, formatDecimalTR, formatIntTR, formatSignedDecimalTR } from './calculations';
import { getInvoiceHistory, getInvoiceSplit, parseInvoiceMonth } from './invoiceHistory';
import { facilityOf, getBillChange, invoiceMonthGaps, makeReport, TURKEY_SUSTAINABILITY_REGULATIONS } from './operations';
import { taskStatuses } from './taskAnalysis';

function amount(value: number) {
  return formatDecimalTR(value, Number.isInteger(value) ? 0 : 2) + ' TL';
}

export function makeDetailedReport(template: ReportTemplateKey, comparison: PeriodComparison, settings: BusinessSettings,
  invoices: readonly InvoiceRecord[], tasks: readonly ControlTask[]) {
  const base = makeReport(template, comparison, settings);
  const { current, previous } = comparison;
  const site = facilityOf(current);
  const currentMonth = parseInvoiceMonth(current.period);
  const timeline = getInvoiceHistory(invoices.filter(invoice => facilityOf(invoice) === site), current.id).timeline;
  const history = currentMonth === null ? [current]
    : timeline.filter(row => row.date.getTime() <= currentMonth).slice(-6).map(row => row.invoice);
  const gaps = invoiceMonthGaps(history.map(invoice => invoice.period));
  const change = getBillChange(comparison);
  const linkedTasks = tasks.filter(task => task.facilityId === site && task.invoiceId === current.id);
  const diff = (value: number) => formatSignedDecimalTR(value, Number.isInteger(value) ? 0 : 2, 'TL');

  return {
    heading: base.heading + ' · Detaylı',
    body: [
      'DETAYLI RAPOR',
      settings.businessName + ' · ' + settings.facilityName,
      '',
      base.body,
      '',
      'FATURA FARKININ DAĞILIMI',
      ...(change && previous ? [
        previous.period + ' → ' + current.period,
        'Toplam fark ' + diff(change.total) + ' · Reaktif fark ' + diff(change.reactive) + ' · Diğer tutar farkı ' + diff(change.other),
      ] : ['Bu dönem için karşılaştırılabilir bir fatura bulunmuyor.']),
      '',
      'AYLIK FATURA GEÇMİŞİ',
      ...history.map(invoice => {
        const split = getInvoiceSplit(invoice);
        return invoice.period + ' · ' + invoice.readingDays + ' gün · ' + formatIntTR(invoice.totalKwh) + ' kWh · '
          + amount(invoice.totalAmount) + ' toplam · ' + amount(invoice.reactiveFee) + ' reaktif'
          + (split ? ' (%' + formatDecimalTR(split.percent, 1) + ')' : '');
      }),
      ...(gaps.count ? ['Eksik fatura ayı ' + gaps.labels.join(', ') + '.'] : []),
      '',
      'KONTROL PLANI',
      ...buildFindings(comparison).map(finding => finding.priority + ' · ' + finding.recommendedAction),
      ...(linkedTasks.length ? ['', 'BAĞLI GÖREVLER', ...linkedTasks.map(task => taskStatuses[task.status] + ' · ' + task.title + ' · ' + task.owner)] : []),
      '',
      'TÜRKİYE SÜRDÜRÜLEBİLİRLİK VE ENERJİ MEVZUATI REFERANSLARI',
      ...TURKEY_SUSTAINABILITY_REGULATIONS.map(item => '- ' + item),
      '',
      'Sayaç ve tarife dayanakları ilgili kaynak kayıtlarıyla doğrulanır.',
    ].join('\n'),
  };
}
