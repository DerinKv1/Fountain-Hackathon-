import type { InvoiceRecord, NavTab } from '../../types/voltshield';
import {
  comparePeriods, formatDecimalTR, formatIntTR, formatSignedIntTR, formatSignedPercentTR,
} from '../../utils/calculations';
import { parseInvoiceMonth } from '../../utils/invoiceHistory';
import { facilityOf, getBillChange, orderInvoices } from '../../utils/operations';
import type { AssistantAnswer, AssistantContext, Evidence } from './types';
import { normalize } from './knowledgeMatcher';

const MONTHS = ['ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'aralik'];
const monthFmt = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthLabel = (ms: number) => monthFmt.format(new Date(ms));
const tl = (n: number) => formatIntTR(n) + ' TL';
const sTl = (n: number) => formatSignedIntTR(n, 'TL');

const go = (tab: NavTab, label: string, metric?: 'tutar' | 'kwh' | 'gunluk' | 'reaktif') => ({ tab, label, metric });

function facilityName(ctx: AssistantContext, id: string) {
  return ctx.facilities.find(f => f.id === id)?.name ?? 'Seçili tesis';
}

function shortName(name: string) {
  return name.split('·')[0].trim();
}

export function mentionedFacility(ctx: AssistantContext, nq: string): string | undefined {
  return ctx.facilities.find(f => {
    const short = normalize(shortName(f.name));
    return short.length >= 3 && nq.includes(short);
  })?.id;
}

export function mentionedMonth(nq: string, fallbackYear: number): number | undefined {
  const idx = MONTHS.findIndex(m => nq.includes(m));
  if (idx < 0) return undefined;
  const year = /\b(20\d\d)\b/.exec(nq)?.[1];
  return Date.UTC(year ? Number(year) : fallbackYear, idx, 1);
}

function findInvoice(ctx: AssistantContext, facilityId: string, month: number) {
  return ctx.invoices.find(i => facilityOf(i) === facilityId && parseInvoiceMonth(i.period) === month);
}

function missing(ctx: AssistantContext, facilityId: string, month: number, why: string): AssistantAnswer {
  const name = facilityName(ctx, facilityId);
  return {
    kind: 'missing',
    text: `${why} Bunun için ${name} tesisinin ${monthLabel(month)} faturası gerekiyor.`,
    evidence: [{ label: 'Eksik fatura', value: `${shortName(name)} · ${monthLabel(month)}` }],
    target: go('genel', 'Fatura ekle (Genel Bakış)'),
  };
}

function noData(): AssistantAnswer {
  return {
    kind: 'missing',
    text: 'Bu tesis için henüz fatura yok. Fatura ekledikten sonra yanıtlayabilirim.',
    evidence: [],
    target: go('genel', 'Fatura ekle (Genel Bakış)'),
  };
}

type Resolved = { facilityId: string; invoice: InvoiceRecord } | AssistantAnswer;
const isAnswer = (r: Resolved): r is AssistantAnswer => 'text' in r;

function resolveInvoice(ctx: AssistantContext, nq: string): Resolved {
  const mentioned = mentionedFacility(ctx, nq);
  const facilityId = mentioned ?? ctx.facilityId;
  const selected = ctx.selectedInvoice;
  const selMonth = selected ? parseInvoiceMonth(selected.period) : null;
  const year = selMonth !== null ? new Date(selMonth).getUTCFullYear() : 2026;
  const month = mentionedMonth(nq, year);
  if (month !== undefined) {
    const found = findInvoice(ctx, facilityId, month);
    return found ? { facilityId, invoice: found } : missing(ctx, facilityId, month, 'Bu dönem için kayıt bulamadım.');
  }
  if (mentioned && mentioned !== ctx.facilityId) {
    const cm = selMonth;
    const found = cm !== null ? findInvoice(ctx, facilityId, cm) : undefined;
    if (found) return { facilityId, invoice: found };
    return cm !== null ? missing(ctx, facilityId, cm, 'Bu tesis için seçili dönemde kayıt bulamadım.') : noData();
  }
  return selected ? { facilityId, invoice: selected } : noData();
}

export function explainIncrease(ctx: AssistantContext, nq: string): AssistantAnswer {
  const r = resolveInvoice(ctx, nq);
  if (isAnswer(r)) return r;
  const cur = r.invoice;
  const curMonth = parseInvoiceMonth(cur.period);
  if (curMonth === null) return { kind: 'missing', text: `${cur.period} dönemi bir takvim ayı olarak okunamadı; fark hesaplanamıyor.`, evidence: [], target: go('genel', 'Genel Bakış') };
  const d = new Date(curMonth);
  const prevMonth = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1);
  const prev = findInvoice(ctx, r.facilityId, prevMonth);
  if (!prev) return missing(ctx, r.facilityId, prevMonth, `${cur.period} faturasını kıyaslamak için önceki ay faturası bulunamadı.`);
  const cmp = comparePeriods(cur, prev);
  const ch = getBillChange(cmp)!;
  const dir = ch.total > 0 ? 'arttı' : ch.total < 0 ? 'azaldı' : 'değişmedi';
  const main = Math.abs(ch.reactive) >= Math.abs(ch.other) ? 'reaktif bedelde' : 'reaktif dışı kalemlerde';
  const evidence: Evidence[] = [
    { label: `${prev.period} → ${cur.period}`, value: `${tl(prev.totalAmount)} → ${tl(cur.totalAmount)}` },
    { label: 'Net fark', value: `${sTl(ch.total)}${cmp.amountPct !== null ? ` (${formatSignedPercentTR(cmp.amountPct)})` : ''}` },
    { label: 'Reaktif bedel farkı', value: sTl(ch.reactive) },
    { label: 'Diğer tutar farkı', value: sTl(ch.other) },
    { label: 'Okuma süresi', value: `${prev.readingDays} → ${cur.readingDays} gün` },
  ];
  return {
    kind: 'live',
    text: `${shortName(facilityName(ctx, r.facilityId))} ${cur.period} faturası ${prev.period} ayına göre ${sTl(ch.total).replace(/^\+/, '')} ${dir}. Değişimde ağırlık ${main}; reaktif bedel ${sTl(ch.reactive)}, diğer kalemler ${sTl(ch.other)} oynadı.`,
    evidence,
    target: go('bugun', 'Enerji Panosu · Aylık fark'),
    suggestedTask: {
      title: `${cur.period} fatura farkı ve ${Math.abs(ch.reactive) >= Math.abs(ch.other) ? 'reaktif bedel' : 'maliyet'} kontrolü`,
      agentId: Math.abs(ch.reactive) >= Math.abs(ch.other) ? 'reactive' : 'cost',
      invoiceId: cur.id,
    },
    suggestedReport: { template: 'yonetici', invoiceId: cur.id },
  };
}

export function reactiveShare(ctx: AssistantContext, nq: string): AssistantAnswer {
  const r = resolveInvoice(ctx, nq);
  if (isAnswer(r)) return r;
  const inv = r.invoice;
  const share = inv.totalAmount > 0 ? (inv.reactiveFee / inv.totalAmount) * 100 : 0;
  const level = inv.reactiveFee === 0 ? 'Bu dönemde reaktif bedel görünmüyor.' : share >= 20 ? 'Pay yüksek; kompanzasyon kontrolü öncelikli.' : share >= 10 ? 'Pay orta düzeyde; izlemeye devam edin.' : 'Pay düşük.';
  return {
    kind: 'live',
    text: `${shortName(facilityName(ctx, r.facilityId))} ${inv.period} faturasında reaktif bedel ${tl(inv.reactiveFee)}; toplam ${tl(inv.totalAmount)} faturanın %${formatDecimalTR(share, 1)}'i. ${level}`,
    evidence: [
      { label: 'Reaktif bedel', value: tl(inv.reactiveFee) },
      { label: 'Toplam fatura', value: tl(inv.totalAmount) },
      { label: 'Reaktif pay', value: `%${formatDecimalTR(share, 1)}` },
    ],
    target: go('kayip', 'Kayıp Kaynakları'),
    suggestedTask: inv.reactiveFee > 0 ? {
      title: `${inv.period} reaktif bedel (${tl(inv.reactiveFee)}) ve kompanzasyon kontrolü`,
      agentId: 'reactive',
      invoiceId: inv.id,
    } : undefined,
    suggestedReport: { template: 'kayip', invoiceId: inv.id },
  };
}

export function consumptionTrend(ctx: AssistantContext, nq: string): AssistantAnswer {
  const facilityId = mentionedFacility(ctx, nq) ?? ctx.facilityId;
  const all = orderInvoices(ctx.invoices.filter(i => facilityOf(i) === facilityId && parseInvoiceMonth(i.period) !== null));
  if (!all.length) return noData();
  const selMonth = ctx.selectedInvoice && facilityOf(ctx.selectedInvoice) === facilityId ? parseInvoiceMonth(ctx.selectedInvoice.period) : null;
  const upto = selMonth === null ? all : all.filter(i => (parseInvoiceMonth(i.period) as number) <= selMonth);
  const rows = upto.slice(-6);
  const name = shortName(facilityName(ctx, facilityId));
  if (rows.length < 2) {
    const last = rows[0];
    return {
      kind: 'missing',
      text: `${name} için trend gösterebilmem için en az iki ayın faturası gerekiyor; şu an yalnızca ${last.period} var. Başka bir ayın faturasını ekleyin.`,
      evidence: [{ label: last.period, value: `${formatIntTR(last.totalKwh)} kWh` }],
      target: go('genel', 'Fatura ekle (Genel Bakış)'),
    };
  }
  const first = rows[0];
  const last = rows[rows.length - 1];
  const pct = first.totalKwh > 0 ? ((last.totalKwh - first.totalKwh) / first.totalKwh) * 100 : 0;
  const peak = rows.reduce((a, b) => (b.totalKwh > a.totalKwh ? b : a));
  const dailyFirst = Math.round(first.totalKwh / first.readingDays);
  const dailyLast = Math.round(last.totalKwh / last.readingDays);
  const short = rows.length < 6 ? ` (elimde ${rows.length} aylık fatura var)` : '';
  return {
    kind: 'live',
    text: `${name} tüketimi ${first.period} ${formatIntTR(first.totalKwh)} kWh → ${last.period} ${formatIntTR(last.totalKwh)} kWh (${formatSignedPercentTR(pct)})${short}. Zirve ${peak.period}. Günlük ortalama ${formatIntTR(dailyFirst)} → ${formatIntTR(dailyLast)} kWh.`,
    evidence: [
      { label: first.period, value: `${formatIntTR(first.totalKwh)} kWh` },
      { label: last.period, value: `${formatIntTR(last.totalKwh)} kWh` },
      { label: 'Değişim', value: `${formatSignedIntTR(last.totalKwh - first.totalKwh, 'kWh')} (${formatSignedPercentTR(pct)})` },
      { label: 'Zirve ay', value: `${peak.period} · ${formatIntTR(peak.totalKwh)} kWh` },
      { label: 'Günlük kWh', value: `${formatIntTR(dailyFirst)} → ${formatIntTR(dailyLast)}` },
    ],
    target: go('analiz', 'Analiz & Trendler · Tüketim', 'kwh'),
    suggestedTask: {
      title: `${last.period} tüketim ve sayaç okuma kontrolü`,
      agentId: 'reading',
      invoiceId: last.id,
    },
    suggestedReport: { template: 'teknik', invoiceId: last.id },
  };
}

export function facilityCompare(ctx: AssistantContext, nq: string): AssistantAnswer {
  const selMonth = ctx.selectedInvoice ? parseInvoiceMonth(ctx.selectedInvoice.period) : null;
  const explicit = mentionedMonth(nq, selMonth !== null ? new Date(selMonth).getUTCFullYear() : 2026);
  const month = explicit ?? selMonth;
  if (month === null || month === undefined) return noData();
  const rows = ctx.facilities.flatMap(f => {
    const inv = findInvoice(ctx, f.id, month);
    return inv ? [{ f, inv, unit: inv.totalKwh > 0 ? inv.totalAmount / inv.totalKwh : 0 }] : [];
  });
  const absent = ctx.facilities.filter(f => !rows.some(r => r.f.id === f.id));
  if (rows.length < 2) {
    const need = absent[0] ?? ctx.facilities[0];
    return missing(ctx, need.id, month, 'Tesisleri kıyaslamak için en az iki tesisin aynı ay faturası gerekir.');
  }
  const byAmount = [...rows].sort((a, b) => b.inv.totalAmount - a.inv.totalAmount);
  const byUnit = [...rows].sort((a, b) => b.unit - a.unit);
  const note = absent.length ? ` (${absent.map(a => shortName(a.name)).join(', ')} için ${monthLabel(month)} faturası yok, kıyasa dahil değil.)` : '';
  return {
    kind: 'live',
    text: `${monthLabel(month)} döneminde toplam fatura en yüksek ${shortName(byAmount[0].f.name)} (${tl(byAmount[0].inv.totalAmount)}); birim maliyet (TL/kWh) en yüksek ${shortName(byUnit[0].f.name)} (${formatDecimalTR(byUnit[0].unit)} TL/kWh).${note}`,
    evidence: byAmount.map(r => ({ label: shortName(r.f.name), value: `${tl(r.inv.totalAmount)} · ${formatDecimalTR(r.unit)} TL/kWh` })),
    target: go('bugun', 'Enerji Panosu · Tesis Karşılaştırması'),
    suggestedReport: { template: 'yonetici', invoiceId: byAmount[0].inv.id },
  };
}

export function taskPriorities(ctx: AssistantContext): AssistantAnswer {
  const name = shortName(facilityName(ctx, ctx.facilityId));
  const rank = { todo: 0, doing: 1, done: 2 } as const;
  const open = ctx.tasks.filter(t => t.status !== 'done').sort((a, b) => rank[a.status] - rank[b.status] || a.dueDate.localeCompare(b.dueDate));
  if (!ctx.tasks.length) {
    return { kind: 'live', text: `${name} için kayıtlı görev yok. Bulgulardan görev açabilirsiniz.`, evidence: [], target: go('kayip', 'Kayıp Kaynakları') };
  }
  if (!open.length) {
    return { kind: 'live', text: `${name} tesisindeki ${ctx.tasks.length} görevin tamamı tamamlandı.`, evidence: [{ label: 'Görev', value: `${ctx.tasks.length} tamamlandı` }], target: go('gorevler', 'Görevler') };
  }
  const label = { todo: 'açık', doing: 'işlemde' } as const;
  const top = open.slice(0, 3);
  return {
    kind: 'live',
    text: `${name} için ${open.length} görev bekliyor. Önce açık olanlardan, sonra vadesi yakın işlemdekilerden başlayın: ${top.map(t => t.title).join('; ')}.`,
    evidence: top.map(t => ({ label: `${label[t.status as 'todo' | 'doing']} · vade ${t.dueDate}`, value: `${t.title} (${t.owner})` })),
    target: go('gorevler', 'Görevler'),
  };
}
