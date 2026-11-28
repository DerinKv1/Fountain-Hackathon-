import type { ControlAgentId, ControlTaskStatus, ControlTaskStep, InvoiceRecord, PeriodComparison } from '../types/voltshield';
import { formatDecimalTR, formatIntTR, formatSignedDecimalTR } from './calculations';
import { describePeriodMetric, describeReactiveFee } from './invoiceInsights';
import { parseInvoiceMonth } from './invoiceHistory';
import { getBillChange, invoiceMonthGaps } from './operations';

export const controlAgents = {
  reactive: {
    name: 'Reaktif Bedel Ajanı', task: 'Reaktif bedeli ve kompanzasyon ihtiyacını incele',
    scope: 'Reaktif bedelin fatura içindeki payını ve dönem farkını hesaplar. Sayaç ve kompanzasyon kayıtlarında kontrol edilecek noktaları çıkarır.',
    evidence: 'Elektrik bakım ekibi reaktif sayaç endekslerini ve kompanzasyon panosu kayıtlarını doğrular.',
  },
  cost: {
    name: 'Fatura Maliyet Ajanı', task: 'Fatura artışını ve birim maliyeti incele',
    scope: 'Toplam tutar farkını ve TL/kWh oranını hesaplar. Reaktif bedelin artıştaki payını ayırır.',
    evidence: 'Finans veya satın alma ekibi tarife ve dağıtım kalemlerini fatura belgesinden doğrular.',
  },
  reading: {
    name: 'Sayaç ve Tüketim Ajanı', task: 'Okuma süresini ve günlük tüketimi doğrula',
    scope: 'Okuma gününü ve günlük tüketimi dönemler arasında karşılaştırır. Uzun veya kısa okumaların toplam tüketime etkisini gösterir.',
    evidence: 'Tesis ekibi önceki ve son sayaç okuma tarihlerini kayıtlarla doğrular.',
  },
  quality: {
    name: 'Fatura Veri Kalitesi Ajanı', task: 'Fatura dönemlerini ve okuma sürelerini denetle',
    scope: 'Eksik ayları, yinelenen dönemleri ve 25–35 gün aralığı dışındaki okumaları işaretler.',
    evidence: 'Fatura sorumlusu ham faturaları ve okuma tarihlerini kontrol eder.',
  },
} satisfies Record<ControlAgentId, { name: string; task: string; scope: string; evidence: string }>;

export const morningAgents: ControlAgentId[] = ['quality', 'reactive', 'cost', 'reading'];

export function inspectInvoiceQuality(invoices: readonly InvoiceRecord[]) {
  const months = new Set<number>();
  const duplicates = new Set<string>();
  const unusual: string[] = [];
  let undated = 0;
  for (const invoice of invoices) {
    const month = parseInvoiceMonth(invoice.period);
    if (month === null) undated++;
    else if (months.has(month)) duplicates.add(invoice.period);
    else months.add(month);
    if (!Number.isInteger(invoice.readingDays) || invoice.readingDays < 25 || invoice.readingDays > 35) {
      unusual.push(`${invoice.period} (${invoice.readingDays} gün)`);
    }
  }
  const gaps = invoiceMonthGaps(invoices.map(invoice => invoice.period));
  const items = [
    ...(gaps.count ? [`${gaps.count} eksik ay: ${gaps.labels.join(', ')}${gaps.count > gaps.labels.length ? ' ve diğerleri' : ''}.`] : []),
    ...(duplicates.size ? ['Yinelenen dönemler: ' + [...duplicates].join(', ') + '.'] : []),
    ...(undated ? [`${undated} kaydın dönem bilgisi okunamadı.`] : []),
    ...(unusual.length ? ['Okuma süresi kontrolü: ' + unusual.join(', ') + '.'] : []),
  ];
  return { needsReview: items.length > 0, items };
}

export const taskStatuses: Record<ControlTaskStatus, string> = { todo: 'Açık', doing: 'İşlemde', done: 'Tamamlandı' };

export function getTaskRoadmap(agentId?: ControlAgentId): { id: ControlTaskStep; label: string; description: string }[] {
  const agent = agentId ? controlAgents[agentId] : null;
  return [
    { id: 'prepare', label: 'Dayanağı hazırla', description: 'Fatura dönemini doğrula ve gerekli belgeleri belirle.' },
    { id: 'analyze', label: 'İncelemeyi yap', description: agent?.scope ?? 'Görev konusunu incele ve bulgularını not olarak ekle.' },
    { id: 'verify', label: 'Bulguyu doğrula', description: agent?.evidence ?? 'Bulguyu kaynak kayıtlarla karşılaştır ve önerilen işlemi belirle.' },
    { id: 'close', label: 'Sonucu kayda geçir', description: 'Kararı ve takip edilecek varsa sonraki adımı yaz. Sonra görev durumunu tamamlandı olarak güncelle.' },
  ];
}

export function analyzeControlTask(agentId: ControlAgentId, comparison: PeriodComparison, invoices: readonly InvoiceRecord[]) {
  const { current, currentDailyKwh, currentUnitCost } = comparison;
  switch (agentId) {
    case 'quality': {
      const { items } = inspectInvoiceQuality(invoices);
      return items.length ? items.join(' ') : `${invoices.length} kayıt tarandı. Dönem ve okuma süresi kontrollerinde bulgu yok.`;
    }
    case 'reactive':
      return [
        describeReactiveFee(comparison),
        describePeriodMetric(comparison, 'reaktif'),
        current.reactiveFee > 0
          ? 'İnceleme adımı: Reaktif sayaç kaydı ile kompanzasyon panosu kayıtlarını eşleştir.'
          : 'İnceleme adımı: Sonraki faturada reaktif kalemi tekrar kontrol et.',
      ].join(' ');
    case 'cost': {
      const split = getBillChange(comparison);
      return [
        describePeriodMetric(comparison, 'tutar'),
        `Toplam fatura üzerinden birim maliyet ${formatDecimalTR(currentUnitCost, 2)} TL/kWh.`,
        ...(split ? [`Reaktif bedel farkı ${formatSignedDecimalTR(split.reactive, 2, 'TL')}, diğer tutar farkı ${formatSignedDecimalTR(split.other, 2, 'TL')}.`] : []),
        'İnceleme adımı: Tarife, dağıtım ve diğer bedelleri fatura kalemleriyle doğrula.',
      ].join(' ');
    }
    case 'reading':
      return [
        `Okuma süresi ${current.readingDays} gün. Günlük ortalama tüketim ${formatIntTR(currentDailyKwh)} kWh/gün.`,
        describePeriodMetric(comparison, 'kwh'),
        describePeriodMetric(comparison, 'gunluk'),
        'İnceleme adımı: Sayaç tarihlerini fatura dönemiyle eşleştir.',
      ].join(' ');
  }
}
