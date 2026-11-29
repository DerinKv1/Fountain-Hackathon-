import { askVoltShieldAssistant } from '../src/lib/assistant/assistantEngine';
import { KNOWLEDGE_BASE } from '../src/lib/assistant/knowledgeMatcher';
import { parseInvoiceText } from '../src/utils/invoiceFileParser';
import { SAMPLE_FACILITIES, SAMPLE_INVOICES, SAMPLE_TASKS } from '../src/utils/sampleData';
import { orderInvoices } from '../src/utils/operations';

const invoices = orderInvoices(SAMPLE_INVOICES);
const bursa = SAMPLE_FACILITIES[0].id;
const mk = (facilityId: string, period: string, inv = invoices, tasks = SAMPLE_TASKS) => ({
  facilities: SAMPLE_FACILITIES, invoices: inv, facilityId,
  selectedInvoice: inv.find(i => i.facilityId === facilityId && i.period === period),
  tasks: tasks.filter(t => t.facilityId === facilityId),
});
let fail = 0;
const check = (name: string, cond: boolean, detail: unknown) => { if (!cond) fail++; console.log(cond ? 'PASS' : 'FAIL', name, '\n   ', JSON.stringify(detail)); };
const ctx = mk(bursa, 'Ağustos 2026');
let a = askVoltShieldAssistant('Faturam neden arttı?', ctx);
check('1 Bursa Ağustos neden arttı', a.kind === 'live' && a.text.includes('8.900') && a.text.includes('15.500') && a.text.includes('6.600') && Boolean(a.suggestedTask) && Boolean(a.suggestedReport), a.text);
const parsedInv = parseInvoiceText('Fatura Dönemi: Kasım 2026\nOkuma Süresi: 31 gün\nToplam Tüketim: 18.400 kWh\nÖdenecek Tutar: 76.200,50 TL\nReaktif Bedel: 4.500 TL');
check('PDF/Metin fatura ayrıştırma', parsedInv.period === 'Kasım 2026' && parsedInv.readingDays === 31 && parsedInv.totalKwh === 18400 && parsedInv.totalAmount === 76200.5 && parsedInv.reactiveFee === 4500 && parsedInv.detectedCount === 5, parsedInv);
a = askVoltShieldAssistant('Reaktif bedel faturamın yüzde kaçı?', ctx);
check('2 reaktif pay', a.kind === 'live' && a.text.includes('29.800') && a.text.includes('%28,5'), a.text);
a = askVoltShieldAssistant('Son altı ayda tüketim nasıl değişti?', mk(bursa, 'Ekim 2026'));
check('3 tüketim trendi', a.kind === 'live' && a.text.includes('18.200') && a.text.includes('21.100'), a.text);
a = askVoltShieldAssistant('Hangi tesisin enerji maliyeti daha yüksek?', ctx);
check('4 tesis kıyası', a.kind === 'live' && a.text.includes('Bursa') && a.text.includes('104.500'), a.text);
a = askVoltShieldAssistant('Hangi görevleri önce ele almalıyım?', ctx);
check('5 görevler', a.kind === 'live' && a.text.includes('Kompanzasyon'), a.text);
// eksik veri: Bursa Mayıs için önceki ay yok
a = askVoltShieldAssistant('Faturam neden arttı?', mk(bursa, 'Mayıs 2026'));
check('eksik önceki ay', a.kind === 'missing' && a.text.includes('Nisan 2026'), a.text);
// eksik: Temmuz faturası silinmiş
const noJul = invoices.filter(i => !(i.facilityId === bursa && i.period === 'Temmuz 2026'));
a = askVoltShieldAssistant('Faturam neden arttı?', mk(bursa, 'Ağustos 2026', noJul));
check('eksik Temmuz', a.kind === 'missing' && a.text.includes('Temmuz 2026') && a.text.includes('Bursa'), a.text);
// serbest metin 500 set
a = askVoltShieldAssistant('Reaktif enerji nedir?', ctx);
check('KB: reaktif enerji nedir', a.kind === 'kb' && a.text.includes('manyetik'), a.text);
a = askVoltShieldAssistant('kompanzasyon panosu ne işe yarar', ctx);
check('KB fuzzy', a.kind === 'kb' && a.text.includes('kondansatör'), a.text);
a = askVoltShieldAssistant('Ankara Ağustos 2026 neden 39 günlük okuma var?', ctx);
check('KB Ankara 39 gün', a.kind === 'kb' && a.text.includes('10.140'), a.text);
a = askVoltShieldAssistant('Bursa Ağustos 2026 reaktif bedeli kaç TL?', ctx);
check('Bursa Ağustos reaktif kaç TL', a.text.includes('29.800'), a.text);
a = askVoltShieldAssistant('Merhaba', ctx);
check('smalltalk: Merhaba', a.kind === 'kb' && a.text.includes('Merhaba'), a.text);
a = askVoltShieldAssistant('Sen nesin, amacın ne, ne yaparsın?', ctx);
check('smalltalk: kimlik/amac', a.kind === 'kb' && a.text.includes('VoltShield Asistanı'), a.text);
a = askVoltShieldAssistant('Teşekkürler', ctx);
check('smalltalk: tesekkur', a.kind === 'kb' && a.text.includes('Rica ederim'), a.text);
a = askVoltShieldAssistant('asdf qwer', ctx);
check('fallback', a.kind === 'fallback', a.text);
// tüm 500 soru: kendi sorusuyla eşleşmeli ve boş olmamalı
let bad = 0;
for (const e of KNOWLEDGE_BASE) { const r = askVoltShieldAssistant(e.question, ctx); if (!r.text) bad++; }
check('500 soru yanıt veriyor', bad === 0, { toplam: KNOWLEDGE_BASE.length, bos: bad });
let exactKb = 0;
for (const e of KNOWLEDGE_BASE) { const r = askVoltShieldAssistant(e.question, ctx); if (r.kind === 'kb' && r.text === e.answer) exactKb++; }
console.log('KB cevabıyla birebir dönen:', exactKb, '/ 500 (kalanlar canlı hesaba yönlendirilen sorular)');
process.exit(fail ? 1 : 0);
