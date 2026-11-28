import type { BusinessSettings, ControlAgentId, ControlTask, ControlTaskStatus, Facility, InvoiceRecord, ReportTemplateKey, SavedReport } from '../types/voltshield';
import { getInvoiceComparison, makeReport } from './operations';
import { controlAgents } from './taskAnalysis';

const periods = ['Mayıs 2026', 'Haziran 2026', 'Temmuz 2026', 'Ağustos 2026', 'Eylül 2026', 'Ekim 2026'];
type Bill = [days: number, kwh: number, amount: number, reactive: number];

const sites: { id: string; name: string; bills: Bill[] }[] = [
  { id: 'demo-dokuma', name: 'Bursa · Dokuma Atölyesi', bills: [
    [30, 18200, 74800, 4200], [30, 19000, 79400, 7800], [31, 22400, 95600, 14300],
    [31, 23250, 104500, 29800], [30, 21900, 95300, 22500], [31, 21100, 90100, 19600],
  ] },
  { id: 'demo-depo', name: 'İzmir · Soğuk Zincir Deposu', bills: [
    [31, 8500, 31800, 0], [30, 9200, 34600, 2800], [31, 10000, 37100, 5500],
    [30, 10500, 38800, 4200], [30, 10500, 49000, 10500], [31, 9800, 42250, 6200],
  ] },
  { id: 'demo-kampus', name: 'Ankara · Operasyon Kampüsü', bills: [
    [31, 7750, 30100, 2200], [30, 7500, 29500, 0], [30, 7800, 30900, 4100],
    [39, 10140, 40170, 9100], [24, 6240, 24960, 3600], [31, 7750, 30850, 5700],
  ] },
];

export const SAMPLE_BUSINESS_NAME = 'Kuzeyova Endüstri ve Lojistik A.Ş.';
export const SAMPLE_BUSINESS_SHORT_NAME = 'Kuzeyova Endüstri';
export const FIRST_SAMPLE_FACILITY = sites[0].id;
export const SAMPLE_FACILITIES: Facility[] = sites.map(({ id, name }) => ({ id, name, isSample: true }));

function invoiceId(facilityId: string, month: number) {
  return `${facilityId}-2026-${String(month + 5).padStart(2, '0')}`;
}

export const SAMPLE_INVOICES: InvoiceRecord[] = sites.flatMap(site =>
  site.bills.map(([readingDays, totalKwh, totalAmount, reactiveFee], month) => ({
    id: invoiceId(site.id, month), period: periods[month], facilityId: site.id,
    readingDays, totalKwh, totalAmount, reactiveFee, isSample: true,
  })),
);

type TaskRow = [id: string, site: number, month: number, title: string, owner: string, dueDate: string, status: ControlTaskStatus, agentId?: ControlAgentId];
const taskRows: TaskRow[] = [
  ['G-01', 0, 3, 'Kompanzasyon panosunu incele', 'Elektrik bakım', '2026-09-10', 'todo', 'reactive'],
  ['G-02', 0, 4, 'Reaktif bedel düşüşünü kontrol et', 'Enerji yöneticisi', '2026-10-08', 'doing'],
  ['G-03', 0, 5, 'Reaktif bedelin 19.600 TL’ye düştüğünü doğrula', 'Enerji yöneticisi', '2026-11-08', 'done'],
  ['G-04', 1, 4, 'Birim maliyet artışının kalemlerini kontrol et', 'Satın alma', '2026-10-12', 'todo', 'cost'],
  ['G-05', 1, 3, 'Yaz tüketim artışında soğutma çalışma süresini kontrol et', 'Tesis operasyonu', '2026-09-11', 'done'],
  ['G-06', 1, 5, 'Ekim birim maliyetini Eylül ile kıyasla', 'Enerji analisti', '2026-11-12', 'doing'],
  ['G-07', 2, 3, '39 günlük okuma tarih aralığını kontrol et', 'Sayaç operasyonu', '2026-09-14', 'done', 'reading'],
  ['G-08', 2, 4, '24 günlük okuma süresini teyit et', 'Sayaç operasyonu', '2026-10-09', 'doing'],
  ['G-09', 2, 5, 'Sonraki okuma takvimini eşleştir', 'Tesis operasyonu', '2026-11-16', 'todo'],
];

export const SAMPLE_TASKS: ControlTask[] = taskRows.map(([id, site, month, title, owner, dueDate, status, agentId]) => {
  const facilityId = sites[site].id;
  return {
    id: 'demo-' + id, facilityId, invoiceId: invoiceId(facilityId, month), period: periods[month],
    title, owner: agentId ? controlAgents[agentId].name : owner, dueDate, status, agentId,
  };
});

type ReportRow = [id: string, site: number, month: number, template: ReportTemplateKey, title: string, note: string, createdAt: string];
const reportRows: ReportRow[] = [
  ['R-01', 0, 3, 'kayip', 'Ağustos reaktif bedel incelemesi', '29.800 TL reaktif bedel ve yaklaşık %28,5 pay.', '2026-09-03'],
  ['R-02', 0, 5, 'yonetici', 'Reaktif bedel düşüşü', 'Reaktif bedel Eylül’de 22.500 TL, Ekim’de 19.600 TL.', '2026-11-03'],
  ['R-03', 1, 4, 'teknik', 'Eylül birim maliyet kontrolü', '10.500 kWh sabit, faturada 10.200 TL artış.', '2026-10-04'],
  ['R-04', 1, 5, 'yonetici', 'Ekim fatura özeti', '42.250 TL toplam ve 9.800 kWh.', '2026-11-04'],
  ['R-05', 2, 3, 'teknik', 'Uzayan okuma dönemi', '39 günlük okuma, 260 kWh/gün.', '2026-09-04'],
  ['R-06', 2, 4, 'kayip', 'Kısa okuma dönemi kontrolü', '24 günlük okuma, 260 kWh/gün ve 3.600 TL reaktif bedel.', '2026-10-05'],
];

export const SAMPLE_REPORTS: SavedReport[] = reportRows.map(([id, site, month, template, title, note, createdAt]) => {
  const { id: facilityId, name } = sites[site];
  const invoice = SAMPLE_INVOICES[site * periods.length + month];
  const settings: BusinessSettings = {
    businessName: SAMPLE_BUSINESS_NAME, businessShortName: SAMPLE_BUSINESS_SHORT_NAME,
    facilityName: name, facilityShortName: name, comparisonMode: 'consecutive',
    defaultTemplate: template, showSampleData: true,
  };
  const comparison = getInvoiceComparison(SAMPLE_INVOICES, invoice, 'consecutive');
  const { body } = makeReport(template, comparison, settings);
  return {
    id: 'demo-' + id, facilityId, period: invoice.period, template, title,
    body: title + '\n\n' + body + '\n\n' + note,
    createdAt: createdAt + 'T09:00:00Z', isSample: true, invoice, format: 'summary' as const,
  };
}).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export const SAMPLE_CSV_HEADER = 'Dönem;Okuma Süresi (gün);Toplam Tüketim (kWh);Toplam Fatura (TL);Reaktif Bedel (TL)';
export const SAMPLE_INVALID_CSV = [
  SAMPLE_CSV_HEADER,
  '2026-05;31;8000;30300;0',
  '2026-07;31;8450;33000;0',
  'Temmuz 2026;31;8500;33300;0',
  '2026-08;31;8100;29000;31000',
  'Belirsiz;30;7800;28300;0',
].join('\r\n');
