import { InvoiceRecord } from '../types/voltshield';
import { parseInvoiceMonth } from './invoiceHistory';

export interface ParsedCsvRow {
  rowNumber: number;
  rawPeriod: string;
  period: string;
  readingDays: number;
  totalKwh: number;
  totalAmount: number;
  reactiveFee: number;
  isValid: boolean;
  error?: string;
}

export interface CsvParseResult {
  rows: ParsedCsvRow[];
  validCount: number;
  errorCount: number;
  fatalError?: string;
}

export const SAMPLE_CSV_CONTENT = [
  'Dönem;Okuma Süresi (gün);Toplam Tüketim (kWh);Toplam Fatura (TL);Reaktif Bedel (TL)',
  'Aralık 2026;31;3920;17100;0',
  'Ocak 2027;30;4150;18650;1250',
  'Şubat 2027;28;3740;16200;0',
].join('\n');

function normalizeHeader(header: string): string {
  return header
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function detectDelimiter(headerLine: string): string {
  const semicolons = (headerLine.match(/;/g) || []).length;
  const commas = (headerLine.match(/,/g) || []).length;
  const tabs = (headerLine.match(/\t/g) || []).length;
  if (tabs >= semicolons && tabs >= commas && tabs > 0) return '\t';
  if (semicolons >= commas && semicolons > 0) return ';';
  return ',';
}

/**
 * Parses numbers in standard (16500, 16500.50) or Turkish Excel format (16.500, 16.500,50, "16.500 TL").
 */
function parseFlexibleNumber(raw: string): number {
  const cleaned = raw
    .trim()
    .replace(/(tl|₺|kwh|gün|gun)/gi, '')
    .replace(/\s+/g, '');

  if (!cleaned) return NaN;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    // Whichever appears last is the decimal separator
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      return Number(cleaned.replace(/\./g, '').replace(',', '.'));
    }
    return Number(cleaned.replace(/,/g, ''));
  }

  if (hasComma) {
    const parts = cleaned.split(',');
    // Single comma with 1-2 decimal digits -> decimal comma; 3 digits -> thousands separator
    if (parts.length === 2 && parts[1].length <= 2) {
      return Number(cleaned.replace(',', '.'));
    }
    return Number(cleaned.replace(/,/g, ''));
  }

  if (hasDot) {
    const parts = cleaned.split('.');
    // Turkish thousands separator e.g. 2.400 or 19.800 (all trailing groups length 3)
    if (parts.length >= 2 && parts.slice(1).every((p) => p.length === 3)) {
      return Number(cleaned.replace(/\./g, ''));
    }
    return Number(cleaned);
  }

  return Number(cleaned);
}

interface ColumnMap {
  period: number;
  readingDays: number;
  totalKwh: number;
  totalAmount: number;
  reactiveFee: number;
}

function detectColumns(cells: string[]): { map: ColumnMap; isHeaderRow: boolean } {
  const normalized = cells.map(normalizeHeader);

  const findIndex = (keywords: string[]) =>
    normalized.findIndex((h) => keywords.some((kw) => h.includes(kw)));

  const periodIdx = findIndex(['donem', 'period', 'ay', 'tarih', 'fatura donem']);
  const daysIdx = findIndex(['okuma', 'gun', 'sure', 'day']);
  const kwhIdx = findIndex(['tuketim', 'kwh', 'aktif', 'enerji']);
  const amountIdx = findIndex(['tutar', 'fatura', 'toplam tl', 'bedel tl', 'amount', 'total']);
  const reactiveIdx = findIndex(['reaktif', 'reactive', 'ceza']);

  const matchedCount = [periodIdx, daysIdx, kwhIdx, amountIdx, reactiveIdx].filter(
    (idx) => idx >= 0
  ).length;

  if (matchedCount >= 2) {
    // Disambiguate if amountIdx accidentally matched 'fatura donem' or 'reaktif bedel'
    let resolvedAmountIdx = amountIdx;
    if (resolvedAmountIdx === periodIdx || resolvedAmountIdx === reactiveIdx) {
      resolvedAmountIdx = normalized.findIndex(
        (h, i) =>
          i !== periodIdx &&
          i !== reactiveIdx &&
          i !== kwhIdx &&
          i !== daysIdx &&
          (h.includes('tutar') || h.includes('fatura') || h.includes('toplam') || h.includes('amount'))
      );
    }

    return {
      isHeaderRow: true,
      map: {
        period: periodIdx >= 0 ? periodIdx : 0,
        readingDays: daysIdx >= 0 ? daysIdx : 1,
        totalKwh: kwhIdx >= 0 ? kwhIdx : 2,
        totalAmount: resolvedAmountIdx >= 0 ? resolvedAmountIdx : 3,
        reactiveFee: reactiveIdx >= 0 ? reactiveIdx : 4,
      },
    };
  }

  // No header row recognized: assume standard positional order
  return {
    isHeaderRow: false,
    map: {
      period: 0,
      readingDays: 1,
      totalKwh: 2,
      totalAmount: 3,
      reactiveFee: 4,
    },
  };
}

export function parseInvoiceCsv(content: string): CsvParseResult {
  const cleanContent = content.replace(/^\uFEFF/, '').trim();
  if (!cleanContent) {
    return {
      rows: [],
      validCount: 0,
      errorCount: 0,
      fatalError: 'CSV dosyası boş görünüyor.',
    };
  }

  const lines = cleanContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return {
      rows: [],
      validCount: 0,
      errorCount: 0,
      fatalError: 'CSV dosyasında işlenecek satır bulunamadı.',
    };
  }

  const delimiter = detectDelimiter(lines[0]);
  const firstCells = splitCsvLine(lines[0], delimiter);
  const { map, isHeaderRow } = detectColumns(firstCells);

  const dataLines = isHeaderRow ? lines.slice(1) : lines;
  if (dataLines.length === 0) {
    return {
      rows: [],
      validCount: 0,
      errorCount: 0,
      fatalError: 'Başlık satırından sonra fatura verisi bulunamadı.',
    };
  }

  const rows: ParsedCsvRow[] = dataLines.map((line, index) => {
    const rowNumber = isHeaderRow ? index + 2 : index + 1;
    const cells = splitCsvLine(line, delimiter);

    const rawPeriod = (cells[map.period] ?? '').trim();
    const daysRaw = cells[map.readingDays] ?? '';
    const kwhRaw = cells[map.totalKwh] ?? '';
    const amountRaw = cells[map.totalAmount] ?? '';
    const reactiveRaw = cells[map.reactiveFee] ?? '0';

    const readingDays = parseFlexibleNumber(daysRaw);
    const totalKwh = parseFlexibleNumber(kwhRaw);
    const totalAmount = parseFlexibleNumber(amountRaw);
    const reactiveFee = reactiveRaw.trim() === '' ? 0 : parseFlexibleNumber(reactiveRaw);

    let error: string | undefined;
    if (!rawPeriod) {
      error = 'Dönem bilgisi eksik.';
    } else if (parseInvoiceMonth(rawPeriod) === null) {
      error = 'Ay okunamadı. Örnek: Kasım 2026 veya 2026-11.';
    } else if (!Number.isInteger(readingDays) || readingDays <= 0) {
      error = 'Okuma süresi 0’dan büyük olmalıdır.';
    } else if (!Number.isFinite(totalKwh) || totalKwh <= 0) {
      error = 'Toplam tüketim (kWh) 0’dan büyük olmalıdır.';
    } else if (!Number.isFinite(totalAmount) || totalAmount < 0) {
      error = 'Toplam fatura tutarı geçersiz.';
    } else if (!Number.isFinite(reactiveFee) || reactiveFee < 0) {
      error = 'Reaktif bedel geçersiz.';
    } else if (reactiveFee > totalAmount) {
      error = 'Reaktif bedel toplam faturadan büyük olamaz.';
    }

    return {
      rowNumber,
      rawPeriod,
      period: rawPeriod,
      readingDays: Number.isFinite(readingDays) ? Math.round(readingDays) : 0,
      totalKwh: Number.isFinite(totalKwh) ? Math.round(totalKwh) : 0,
      totalAmount: Number.isFinite(totalAmount) ? Math.round(totalAmount) : 0,
      reactiveFee: Number.isFinite(reactiveFee) ? Math.round(reactiveFee) : 0,
      isValid: !error,
      error,
    };
  });

  const validCount = rows.filter((r) => r.isValid).length;
  const errorCount = rows.length - validCount;

  return { rows, validCount, errorCount };
}

export function toInvoiceInput(
  row: ParsedCsvRow
): Omit<InvoiceRecord, 'id' | 'isSample'> {
  return {
    period: row.period,
    readingDays: row.readingDays,
    totalKwh: row.totalKwh,
    totalAmount: row.totalAmount,
    reactiveFee: row.reactiveFee,
  };
}

export function downloadSampleCsv(): void {
  downloadInvoiceCsv(SAMPLE_CSV_CONTENT, 'voltshield-ornek-faturalar.csv');
}

export function downloadInvoiceCsv(content: string, filename: string): void {
  const blob = new Blob(['\uFEFF' + content], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
