import {
  BusinessSettings,
  FindingItem,
  InvoiceRecord,
  PeriodComparison,
  ReportTemplateKey,
} from '../types/voltshield';

export function formatIntTR(value: number): string {
  return Math.round(value).toLocaleString('tr-TR');
}

export function formatDecimalTR(value: number, decimals = 2): string {
  return value.toLocaleString('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatSignedIntTR(value: number, unit = ''): string {
  const rounded = Math.round(value);
  const sign = rounded > 0 ? '+' : rounded < 0 ? '-' : '';
  const absFormatted = Math.abs(rounded).toLocaleString('tr-TR');
  return `${sign}${absFormatted}${unit ? ' ' + unit : ''}`;
}

export function formatSignedPercentTR(pct: number): string {
  const sign = pct > 0 ? '+' : pct < 0 ? '-' : '';
  const absFormatted = Math.abs(pct).toLocaleString('tr-TR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return `${sign}%${absFormatted}`;
}

export function formatSignedDecimalTR(value: number, decimals = 2, unit = ''): string {
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  const absFormatted = Math.abs(value).toLocaleString('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${sign}${absFormatted}${unit ? ' ' + unit : ''}`;
}

export function computeDailyKwh(inv: InvoiceRecord): number {
  if (inv.readingDays <= 0) return 0;
  return Math.round(inv.totalKwh / inv.readingDays);
}

export function computeUnitCost(inv: InvoiceRecord): number {
  if (inv.totalKwh <= 0) return 0;
  return Number((inv.totalAmount / inv.totalKwh).toFixed(2));
}

export function comparePeriods(
  current: InvoiceRecord,
  previous: InvoiceRecord | null
): PeriodComparison {
  const currentDailyKwh = computeDailyKwh(current);
  const currentUnitCost = computeUnitCost(current);
  const reactiveSharePct =
    current.totalAmount > 0 ? (current.reactiveFee / current.totalAmount) * 100 : 0;

  if (!previous) {
    return {
      current,
      previous: null,
      currentDailyKwh,
      previousDailyKwh: null,
      currentUnitCost,
      previousUnitCost: null,
      amountDiff: null,
      amountPct: null,
      kwhDiff: null,
      kwhPct: null,
      daysDiff: null,
      daysPct: null,
      dailyKwhDiff: null,
      dailyKwhPct: null,
      reactiveDiff: null,
      reactivePct: null,
      reactiveSharePct,
      unitCostDiff: null,
      unitCostPct: null,
    };
  }

  const previousDailyKwh = computeDailyKwh(previous);
  const previousUnitCost = computeUnitCost(previous);

  const amountDiff = current.totalAmount - previous.totalAmount;
  const amountPct =
    previous.totalAmount > 0 ? (amountDiff / previous.totalAmount) * 100 : null;

  const kwhDiff = current.totalKwh - previous.totalKwh;
  const kwhPct = previous.totalKwh > 0 ? (kwhDiff / previous.totalKwh) * 100 : null;

  const daysDiff = current.readingDays - previous.readingDays;
  const daysPct =
    previous.readingDays > 0 ? (daysDiff / previous.readingDays) * 100 : null;

  const dailyKwhDiff = currentDailyKwh - previousDailyKwh;
  const dailyKwhPct =
    previousDailyKwh > 0 ? (dailyKwhDiff / previousDailyKwh) * 100 : null;

  const reactiveDiff = current.reactiveFee - previous.reactiveFee;
  const reactivePct =
    previous.reactiveFee > 0 ? (reactiveDiff / previous.reactiveFee) * 100 : null;

  const unitCostDiff = Number((currentUnitCost - previousUnitCost).toFixed(2));
  const unitCostPct =
    previousUnitCost > 0 ? (unitCostDiff / previousUnitCost) * 100 : null;

  return {
    current,
    previous,
    currentDailyKwh,
    previousDailyKwh,
    currentUnitCost,
    previousUnitCost,
    amountDiff,
    amountPct,
    kwhDiff,
    kwhPct,
    daysDiff,
    daysPct,
    dailyKwhDiff,
    dailyKwhPct,
    reactiveDiff,
    reactivePct,
    reactiveSharePct,
    unitCostDiff,
    unitCostPct,
  };
}

export function buildFindings(comp: PeriodComparison): FindingItem[] {
  const { current, previous } = comp;
  const prevLabel = previous ? previous.period : 'Önceki dönem';
  const prevReactive = previous ? previous.reactiveFee : 0;
  const prevDays = previous ? previous.readingDays : 30;
  const prevUnit = comp.previousUnitCost ?? comp.currentUnitCost;
  const prevDaily = comp.previousDailyKwh ?? comp.currentDailyKwh;

  const hasReactive = current.reactiveFee > 0;
  const daysDelta = comp.daysDiff ?? 0;
  const reactiveShare = formatDecimalTR(comp.reactiveSharePct, 1);

  const reaktifItem: FindingItem = {
    key: 'reaktif',
    priority: hasReactive ? 'Yüksek' : 'Bilgi',
    priorityBadge: hasReactive ? 'Yüksek öncelik' : 'Bilgi',
    priorityTone: hasReactive ? 'warning' : 'neutral',
    title: 'Reaktif bedel',
    detailTitle: `Reaktif bedel (${formatIntTR(current.reactiveFee)} TL)`,
    evidence: previous
      ? `${formatIntTR(prevReactive)} → ${formatIntTR(current.reactiveFee)} TL`
      : `${formatIntTR(current.reactiveFee)} TL`,
    observedAmount: hasReactive
      ? `${formatIntTR(current.reactiveFee)} TL (fatura içi)`
      : '0 TL (fatura içi)',
    recommendedAction: hasReactive
      ? 'Kompanzasyon sistemi ve sayaç kayıtlarını incele'
      : 'Kompanzasyon takibini mevcut düzende sürdür',
    observedData: previous
      ? `${prevLabel} faturasında ${formatIntTR(prevReactive)} TL olan reaktif bedel, ${current.period} faturasında ${formatIntTR(current.reactiveFee)} TL olarak göründü. Bu tutar ${formatIntTR(current.totalAmount)} TL toplam faturanın içindedir (%${reactiveShare}).`
      : `${current.period} faturasında ${formatIntTR(current.reactiveFee)} TL reaktif bedel göründü (${formatIntTR(current.totalAmount)} TL toplam faturanın içinde).`,
    neededInfo: `${current.period} faturasındaki endüktif/kapasitif reaktif oranları, sayaç okuma dökümü ve kompanzasyon panosunun son bakım tarihi.`,
    controlDetail: hasReactive
      ? 'Teknik sorumlu ile fatura dönemindeki sayaç kayıtlarını ve kompanzasyon sistemini kontrol edin; kesin arıza nedeni için saha ölçümü gereklidir.'
      : 'Bu dönemde reaktif ceza görünmemektedir; rutin pano gözlemlerine devam edilebilir.',
  };

  const okumaItem: FindingItem = {
    key: 'okuma',
    priority: Math.abs(daysDelta) >= 3 ? 'Orta' : 'Bilgi',
    priorityBadge: Math.abs(daysDelta) >= 3 ? 'Orta öncelik' : 'Bilgi',
    priorityTone: 'neutral',
    title: daysDelta > 0 ? 'Uzun okuma dönemi' : daysDelta < 0 ? 'Kısa okuma dönemi' : 'Standart okuma dönemi',
    detailTitle: previous
      ? `${daysDelta > 0 ? 'Uzun okuma dönemi' : daysDelta < 0 ? 'Kısa okuma dönemi' : 'Okuma dönemi'} (${prevDays} → ${current.readingDays} gün)`
      : `Okuma dönemi (${current.readingDays} gün)`,
    evidence: previous
      ? `${prevDays} → ${current.readingDays} gün${daysDelta !== 0 ? ` (${formatSignedIntTR(daysDelta, 'gün')})` : ''}`
      : `${current.readingDays} gün`,
    observedAmount: 'Ayrı tutar ölçülmedi',
    recommendedAction: 'Fatura dönemlerini gün bazında normalize et',
    observedData: previous
      ? `${prevLabel} faturası ${prevDays} günlük okumayı kapsarken ${current.period} faturası ${current.readingDays} günlük okumayı kapsıyor. Günlük tüketim ${formatIntTR(prevDaily)} kWh’den ${formatIntTR(comp.currentDailyKwh)} kWh’ye ${comp.dailyKwhDiff !== null && comp.dailyKwhDiff < 0 ? 'düştü' : 'geldi'}.`
      : `${current.period} faturası ${current.readingDays} günlük okumayı kapsıyor; günlük ortalama tüketim ${formatIntTR(comp.currentDailyKwh)} kWh.`,
    neededInfo: `Dağıtım şirketinin sayaç okuma başlangıç/bitiş tarihleri ve ${current.period} içindeki üretim gün sayısı.`,
    controlDetail:
      'Aylık faturaları karşılaştırırken toplam tutar yerine günlük ortalama kWh ve gün başı maliyeti esas alın.',
  };

  const maliyetItem: FindingItem = {
    key: 'maliyet',
    priority: 'Bilgi',
    priorityBadge: 'Bilgi',
    priorityTone: 'neutral',
    title: 'Ortalama fatura maliyeti değişimi',
    detailTitle: previous
      ? `Ortalama fatura maliyeti değişimi (${formatDecimalTR(prevUnit)} → ${formatDecimalTR(comp.currentUnitCost)} TL/kWh)`
      : `Ortalama fatura maliyeti (${formatDecimalTR(comp.currentUnitCost)} TL/kWh)`,
    evidence: previous
      ? `${formatDecimalTR(prevUnit)} → ${formatDecimalTR(comp.currentUnitCost)} TL/kWh`
      : `${formatDecimalTR(comp.currentUnitCost)} TL/kWh`,
    observedAmount: 'Ayrı tutar ölçülmedi',
    recommendedAction: 'Resmî tarife ve reaktif kalem etkisini ayır',
    observedData: previous
      ? `Toplam fatura / toplam kWh oranı ${prevLabel}’da ${formatDecimalTR(prevUnit)} TL/kWh iken ${current.period}’da ${formatDecimalTR(comp.currentUnitCost)} TL/kWh oldu. Bu değer resmî tarife fiyatı değildir.`
      : `${current.period} için toplam fatura / toplam kWh oranı ${formatDecimalTR(comp.currentUnitCost)} TL/kWh olarak hesaplandı. Bu değer resmî tarife fiyatı değildir.`,
    neededInfo:
      'Fatura üzerindeki aktif enerji birim fiyatı, dağıtım bedeli ve vergi kalemlerinin ayrıntılı dökümü.',
    controlDetail: hasReactive
      ? `${formatIntTR(current.reactiveFee)} TL reaktif bedeli toplamdan düşerek aktif birim maliyetin değişip değişmediğini kontrol edin.`
      : 'Fatura üzerindeki birim enerji ve dağıtım kalemlerini önceki dönem faturasıyla satır bazında karşılaştırın.',
  };

  return [reaktifItem, okumaItem, maliyetItem];
}

export function generateReportDraft(
  template: ReportTemplateKey,
  comp: PeriodComparison,
  settings: BusinessSettings,
  isAI = false
): { heading: string; body: string } {
  const { current, previous } = comp;
  const sampleTag = current.isSample ? ' (Sentetik veri)' : '';
  const facilityLine = `${settings.businessShortName} — ${settings.facilityShortName}`;

  if (template === 'teknik') {
    const heading = `Teknik Servis Kontrol Notu — ${current.period}`;
    const reactiveShare =
      current.totalAmount > 0 ? formatDecimalTR(comp.reactiveSharePct, 1) : '0,0';
    const prevReactiveLine = previous
      ? `- Önceki dönem olan ${previous.period} faturasında reaktif bedel ${formatIntTR(previous.reactiveFee)} TL idi.`
      : `- Karşılaştırma için önceki dönem kaydı henüz girilmemiştir.`;

    const body = isAI
      ? `KONU: ${current.period} Fatura Dönemi Reaktif Bedel ve Kompanzasyon Kontrol Talebi${sampleTag}
TESİS: ${facilityLine}
FATURA DÖNEMİ: ${current.period} (${current.readingDays} günlük okuma)

1. GÖZLENEN FATURA VERİSİ
- ${current.period} faturasında ${formatIntTR(current.reactiveFee)} TL reaktif bedel görünmektedir (Toplam ${formatIntTR(current.totalAmount)} TL faturanın %${reactiveShare}’i).
${prevReactiveLine}
- Dönem içi aktif tüketim ${formatIntTR(current.totalKwh)} kWh, günlük ortalama tüketim ${formatIntTR(comp.currentDailyKwh)} kWh olarak gerçekleşmiştir.

2. ÖNCELİKLİ KONTROL TALEBİ
1. ${current.period} fatura dönemine ait ilgili sayaç kayıtlarının (endüktif ve kapasitif reaktif endeksler) incelenmesi.
2. Kompanzasyon sisteminin (kondansatör grupları, kontaktörler ve röle ayarları) çalışma durumunun yerinde kontrol edilmesi.
3. Gerekli görülen ölçüm ve ayar tespitlerinin bakım kaydıyla birlikte operasyon birimine raporlanması.

NOT: Bu metin yalnızca fatura verilerinden üretilmiş bir teknik kontrol taslağıdır; kesin arıza teşhisi için saha ölçümü gereklidir.`
      : `KONU: ${current.period} Fatura Dönemi Reaktif Bedel Kontrol Talebi${sampleTag}
TESİS: ${facilityLine}
FATURA DÖNEMİ: ${current.period} (${current.readingDays} günlük okuma)

GÖZLENEN FATURA VERİSİ
- ${current.period} faturasında ${formatIntTR(current.reactiveFee)} TL reaktif bedel görünmektedir (${formatIntTR(current.totalAmount)} TL toplam faturanın içindedir).
${prevReactiveLine}

KONTROL TALEBİ
1. ${current.period} fatura dönemine ait ilgili sayaç kayıtlarının (endüktif ve kapasitif reaktif endeksler) incelenmesi.
2. Kompanzasyon sisteminin (kondansatör grupları, kontaktörler ve röle ayarları) çalışma durumunun kontrol edilmesi.
3. Kontrol sonrası tespit edilen durumun operasyon birimine raporlanması.`;

    return { heading, body };
  }

  // Yönetici Özeti
  const heading = `Yönetici Özeti — ${current.period}`;
  const diffHeader = previous
    ? `1. DÖNEM FARKLARI (${previous.period} ↔ ${current.period})`
    : `1. DÖNEM ÖZETİ (${current.period})`;

  const lines = previous
    ? `- Toplam fatura tutarı: ${formatIntTR(previous.totalAmount)} TL → ${formatIntTR(current.totalAmount)} TL (${formatSignedIntTR(comp.amountDiff ?? 0, 'TL')} / ${comp.amountPct !== null ? formatSignedPercentTR(comp.amountPct) : '—'})
- Toplam tüketim: ${formatIntTR(previous.totalKwh)} kWh → ${formatIntTR(current.totalKwh)} kWh (${formatSignedIntTR(comp.kwhDiff ?? 0, 'kWh')})
- Okuma süresi: ${previous.readingDays} gün → ${current.readingDays} gün (${formatSignedIntTR(comp.daysDiff ?? 0, 'gün')})
- Günlük ortalama tüketim: ${formatIntTR(comp.previousDailyKwh ?? 0)} kWh → ${formatIntTR(comp.currentDailyKwh)} kWh (${comp.dailyKwhPct !== null ? formatSignedPercentTR(comp.dailyKwhPct) : '—'}${comp.dailyKwhDiff !== null && comp.dailyKwhDiff < 0 ? ' düşüş' : ''})
- Ortalama fatura maliyeti: ${formatDecimalTR(comp.previousUnitCost ?? 0)} → ${formatDecimalTR(comp.currentUnitCost)} TL/kWh (Resmî tarife fiyatı değildir)`
    : `- Toplam fatura tutarı: ${formatIntTR(current.totalAmount)} TL
- Toplam tüketim: ${formatIntTR(current.totalKwh)} kWh
- Okuma süresi: ${current.readingDays} gün
- Günlük ortalama tüketim: ${formatIntTR(comp.currentDailyKwh)} kWh
- Ortalama fatura maliyeti: ${formatDecimalTR(comp.currentUnitCost)} TL/kWh (Resmî tarife fiyatı değildir)`;

  const finding1 =
    comp.daysDiff && comp.daysDiff > 0 && comp.dailyKwhDiff && comp.dailyKwhDiff < 0
      ? `- Günlük tüketim düşmesine rağmen ${current.readingDays} günlük uzun okuma süresi toplam tüketimi yukarı çekmiştir.`
      : `- Günlük ortalama tüketim ${formatIntTR(comp.currentDailyKwh)} kWh (${current.readingDays} günlük dönem) olarak gerçekleşmiştir.`;

  const finding2 =
    current.reactiveFee > 0
      ? `- ${current.period} faturası içinde ${formatIntTR(current.reactiveFee)} TL tutarında reaktif bedel yer almaktadır${previous ? ` (${previous.period}: ${formatIntTR(previous.reactiveFee)} TL)` : ''}.`
      : `- ${current.period} faturasında reaktif bedel 0 TL olarak görünmektedir.`;

  const action2 =
    current.reactiveFee > 0
      ? `- ${formatIntTR(current.reactiveFee)} TL reaktif bedel için teknik sorumlu ile sayaç kayıtlarının ve kompanzasyon sisteminin kontrol edilmesi.`
      : `- Rutin kompanzasyon ve sayaç takibinin sürdürülmesi.`;

  const body = isAI
    ? `KONU: ${current.period} Elektrik Faturası Yönetici Özeti${sampleTag}
TESİS: ${facilityLine}

${diffHeader}
${lines}

2. ETKİLİ BULGULAR
${finding1}
${finding2}

3. ÖNERİLEN KONTROLLER
- Fatura karşılaştırmalarının gün bazında normalize edilerek değerlendirilmesi.
${action2}

NOT: Bu taslak hesaplanan fatura verilerinden oluşturulmuştur; resmî tarife analizi veya tasarruf garantisi içermez.`
    : `KONU: ${current.period} Elektrik Faturası Yönetici Özeti${sampleTag}
TESİS: ${facilityLine}

${diffHeader}
${lines}

2. ETKİLİ BULGULAR
${finding1}
${finding2}

3. ÖNERİLEN KONTROLLER
- Fatura karşılaştırmalarının gün bazında normalize edilerek değerlendirilmesi.
${action2}`;

  return { heading, body };
}
