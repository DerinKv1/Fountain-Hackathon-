import type { BusinessSettings, InvoiceRecord, PeriodComparison, ReportTemplateKey } from '../types/voltshield';
import { comparePeriods, formatDecimalTR, generateReportDraft } from './calculations';
import { parseInvoiceMonth } from './invoiceHistory';

export const PRIMARY_FACILITY = 'primary';
export const facilityOf = (invoice: InvoiceRecord) => invoice.facilityId ?? PRIMARY_FACILITY;

export function invoicePeriodKey(period: string) {
  return parseInvoiceMonth(period) ?? period.trim().toLocaleLowerCase('tr');
}

export function orderInvoices(invoices: readonly InvoiceRecord[]) {
  return invoices.map(invoice => ({ invoice, month: parseInvoiceMonth(invoice.period) }))
    .sort((a, b) => (a.month ?? Infinity) === (b.month ?? Infinity) ? 0 : (a.month ?? Infinity) - (b.month ?? Infinity))
    .map(row => row.invoice);
}

export function latestInvoice(invoices: readonly InvoiceRecord[]) {
  return [...invoices].reverse().find(invoice => parseInvoiceMonth(invoice.period) !== null) ?? invoices.at(-1);
}

export function getInvoiceComparison(invoices: readonly InvoiceRecord[], current: InvoiceRecord, mode: BusinessSettings['comparisonMode']) {
  const month = parseInvoiceMonth(current.period);
  if (month === null) return comparePeriods(current, null);
  const date = new Date(month);
  const yearAgo = Date.UTC(date.getUTCFullYear() - 1, date.getUTCMonth(), 1);
  let previous: InvoiceRecord | null = null;
  let previousMonth = -Infinity;
  for (const invoice of invoices) {
    if (facilityOf(invoice) !== facilityOf(current)) continue;
    const candidate = parseInvoiceMonth(invoice.period);
    if (candidate !== null && candidate >= previousMonth && (mode === 'yoy' ? candidate === yearAgo : candidate < month)) {
      previous = invoice;
      previousMonth = candidate;
    }
  }
  return comparePeriods(current, previous);
}

export function getBillChange(comparison: PeriodComparison) {
  const { current, previous } = comparison;
  if (!previous) return null;
  const cents = (amount: number) => Math.round(amount * 100);
  const total = cents(current.totalAmount) - cents(previous.totalAmount);
  const reactive = cents(current.reactiveFee) - cents(previous.reactiveFee);
  return { total: total / 100, reactive: reactive / 100, other: (total - reactive) / 100 };
}

export function getAdjacentInvoiceComparison(current: InvoiceRecord, previous: InvoiceRecord | undefined) {
  const currentMonth = parseInvoiceMonth(current.period);
  const previousMonth = previous ? parseInvoiceMonth(previous.period) : null;
  if (!previous || currentMonth === null || previousMonth === null || facilityOf(current) !== facilityOf(previous)) {
    return comparePeriods(current, null);
  }
  const date = new Date(currentMonth);
  return comparePeriods(current, Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1) === previousMonth ? previous : null);
}

export function invoiceMonthGaps(periods: string[]) {
  const months = [...new Set(periods.flatMap(period => {
    const month = parseInvoiceMonth(period);
    if (month === null) return [];
    const date = new Date(month);
    return [date.getUTCFullYear() * 12 + date.getUTCMonth()];
  }))].sort((a, b) => a - b);
  const labels: string[] = [];
  let count = 0;
  const formatter = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  for (let i = 1; i < months.length; i++) {
    count += months[i] - months[i - 1] - 1;
    for (let next = months[i - 1] + 1; next < months[i] && labels.length < 6; next++) {
      labels.push(formatter.format(new Date(Date.UTC(Math.floor(next / 12), next % 12))));
    }
  }
  return { count, labels };
}

export const templates: Record<ReportTemplateKey, { label: string; description: string }> = {
  yonetici: { label: 'Yönetici Özeti', description: 'Fatura farkı, tüketim ve dönem göstergeleri.' },
  kayip: { label: 'Kayıp Kaynakları', description: 'Reaktif bedel, fatura dağılımı ve kontrol önerileri.' },
  teknik: { label: 'Teknik Kontrol', description: 'Sayaç kayıtları ve kompanzasyon kontrolü.' },
  surdurulebilirlik: {
    label: 'Sürdürülebilirlik ve Mevzuat',
    description: 'TSRS, 5627 Enerji Verimliliği, EPDK reaktif ve SKDM/ETS uyum özeti.',
  },
};

export const TURKEY_SUSTAINABILITY_REGULATIONS = [
  'KGK TSRS (TSRS 1 & TSRS 2): İklimle bağlantılı enerji tüketimi ve Kapsam 2 elektrik emisyonu açıklamaları.',
  '5627 Sayılı Enerji Verimliliği Kanunu ve ISO 50001: Sanayi tesislerinde düzenli enerji tüketimi takibi ve verimlilik etütleri.',
  'EPDK Reaktif Enerji Yönetmeliği: Endüktif/kapasitif reaktif sınır aşımı ve kompanzasyon takibi.',
  'Türkiye İklim Kanunu / Ulusal ETS ve AB SKDM (CBAM): Elektrik kaynaklı dolaylı (Kapsam 2) emisyonların izlenmesi ve raporlanması.',
  'T.C. Ticaret Bakanlığı Yeşil Mutabakat Eylem Planı: Sanayide enerji yoğunluğu ve karbon ayak izi şeffaflığı.',
];

export function makeReport(template: ReportTemplateKey, comparison: PeriodComparison, settings: BusinessSettings, detailed = false) {
  if (template === 'surdurulebilirlik') {
    const { current, previous } = comparison;
    const amount = (n: number) => formatDecimalTR(n) + ' TL';
    const heading = 'Sürdürülebilirlik ve Türkiye Mevzuat Uyum Raporu · ' + current.period;
    return {
      heading,
      body: [
        heading,
        settings.businessName + ' · ' + settings.facilityName,
        '',
        'ENERJİ VE EMİSYON TAKİP GÖSTERGELERİ (FATURA BAZLI)',
        'Dönem tüketimi: ' + Math.round(current.totalKwh).toLocaleString('tr-TR') + ' kWh (' + current.readingDays + ' gün)',
        'Günlük ortalama tüketim: ' + Math.round(comparison.currentDailyKwh).toLocaleString('tr-TR') + ' kWh/gün',
        'Toplam fatura: ' + amount(current.totalAmount) + ' · Reaktif bedel: ' + amount(current.reactiveFee),
        ...(previous
          ? ['Önceki dönem karşılaştırması: ' + previous.period + ' → ' + current.period + ' (' + Math.round(current.totalKwh - previous.totalKwh).toLocaleString('tr-TR') + ' kWh fark)']
          : []),
        'Not: Kapsam 2 CO₂e hesabı için tesisin tedarikçi veya güncel ulusal şebeke emisyon faktörü (kg CO₂e/kWh) harici kaynak olarak doğrulanmalıdır.',
        '',
        'TÜRKİYE SÜRDÜRÜLEBİLİRLİK VE ENERJİ REGÜLASYONLARI',
        ...TURKEY_SUSTAINABILITY_REGULATIONS.map(item => '- ' + item),
        ...(current.isSample || previous?.isSample ? ['', 'Veri kaynağı: Sentetik fatura kayıtları.'] : []),
      ].join('\n'),
    };
  }
  if (template !== 'kayip') return generateReportDraft(template, comparison, settings, detailed);
  const { current, previous } = comparison;
  const amount = (n: number) => formatDecimalTR(n) + ' TL';
  const change = getBillChange(comparison);
  const heading = 'Kayıp Kaynakları · ' + current.period;
  return { heading, body: [
    heading,
    settings.businessName + ' · ' + settings.facilityName,
    '',
    'Toplam fatura: ' + amount(current.totalAmount),
    'Reaktif bedel: ' + amount(current.reactiveFee),
    'Diğer fatura tutarı: ' + amount(current.totalAmount - current.reactiveFee),
    ...(previous && change ? [
      'Karşılaştırılan dönem: ' + previous.period,
      'Reaktif bedel farkı: ' + amount(change.reactive),
      'Diğer fatura tutarı farkı: ' + amount(change.other),
    ] : []),
    current.reactiveFee > 0 ? 'Kontrol: Sayaç kayıtlarını ve kompanzasyon panosunu teknik ekiple incele.' : 'Kontrol: Günlük tüketimi dönemler arasında izle.',
    ...(current.isSample || previous?.isSample ? ['Veri kaynağı: Sentetik fatura kayıtları.'] : []),
  ].join('\n') };
}
