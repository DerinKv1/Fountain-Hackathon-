import { parseInvoiceMonth } from './invoiceHistory';

export interface ParsedInvoiceFields {
  period?: string;
  readingDays?: number;
  totalKwh?: number;
  totalAmount?: number;
  reactiveFee?: number;
  rawText: string;
  detectedCount: number;
}

const MONTHS_TR = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

function parseTurkishNumber(raw: string): number | undefined {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return undefined;
  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    normalized = cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')
      ? cleaned.replace(/\./g, '').replace(',', '.')
      : cleaned.replace(/,/g, '');
  } else if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    normalized = parts[1] && parts[1].length <= 2 ? cleaned.replace(',', '.') : cleaned.replace(/,/g, '');
  } else if (cleaned.includes('.')) {
    const parts = cleaned.split('.');
    if (parts.length > 2 || (parts[1] && parts[1].length === 3)) {
      normalized = cleaned.replace(/\./g, '');
    }
  }
  const num = Number(normalized);
  return Number.isFinite(num) && num >= 0 ? num : undefined;
}

export function parseInvoiceText(rawText: string): ParsedInvoiceFields {
  const text = rawText.replace(/\r\n/g, '\n');
  let period: string | undefined;
  let readingDays: number | undefined;
  let totalKwh: number | undefined;
  let totalAmount: number | undefined;
  let reactiveFee: number | undefined;

  const monthWordRe = /(Ocak|Şubat|Subat|Mart|Nisan|Mayıs|Mayis|Haziran|Temmuz|Ağustos|Agustos|Eylül|Eylul|Ekim|Kasım|Kasim|Aralık|Aralik)\s+(20\d{2})/i;
  const mw = monthWordRe.exec(text);
  if (mw) {
    const cand = `${mw[1]} ${mw[2]}`;
    const ms = parseInvoiceMonth(cand);
    if (ms !== null) {
      const d = new Date(ms);
      period = `${MONTHS_TR[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    }
  }
  if (!period) {
    const ym = /\b(20\d{2})[-./](0?[1-9]|1[0-2])\b/.exec(text);
    const my = /\b(0?[1-9]|1[0-2])[-./](20\d{2})\b/.exec(text);
    if (ym) period = `${MONTHS_TR[Number(ym[2]) - 1]} ${ym[1]}`;
    else if (my) period = `${MONTHS_TR[Number(my[1]) - 1]} ${my[2]}`;
  }

  const daysMatch = /(?:okuma\s*(?:s[uü]resi|g[uü]n(?:\s*say[iı]s[iı])?)|g[uü]n\s*say[iı]s[iı])\s*[:\-]?\s*(\d{1,2})/i.exec(text)
    ?? /\b(\d{1,2})\s*g[uü]n(?:l[uü]k)?\b/i.exec(text);
  if (daysMatch) {
    const d = Number(daysMatch[1]);
    if (d >= 1 && d <= 60) readingDays = d;
  }

  const kwhMatch = /(?:toplam\s*t[uü]ketim|aktif\s*(?:enerji\s*)?t[uü]ketim(?:i)?|t[uü]ketim)\s*[:\-]?\s*([\d.,]+)\s*(?:kwh)?/i.exec(text)
    ?? /([\d.,]+)\s*kwh\b/i.exec(text);
  if (kwhMatch) {
    const val = parseTurkishNumber(kwhMatch[1]);
    if (val !== undefined && val > 0) totalKwh = Math.round(val);
  }

  const amountMatch = /(?:[öo]denecek\s*(?:tutar|toplam)|fatura\s*tutar[iı]|genel\s*toplam|toplam\s*fatura)\s*[:\-]?\s*([\d.,]+)\s*(?:tl|₺)?/i.exec(text)
    ?? /([\d.,]+)\s*(?:tl|₺)\b/i.exec(text);
  if (amountMatch) {
    const val = parseTurkishNumber(amountMatch[1]);
    if (val !== undefined && val > 0) totalAmount = Math.round(val * 100) / 100;
  }

  const reactiveMatch = /(?:reaktif\s*(?:enerji\s*)?(?:bedeli|tutar[iı]|ceza(?:s[iı])?)|reaktif\s*bedel)\s*[:\-]?\s*([\d.,]+)\s*(?:tl|₺)?/i.exec(text);
  if (reactiveMatch) {
    const val = parseTurkishNumber(reactiveMatch[1]);
    if (val !== undefined) reactiveFee = Math.round(val * 100) / 100;
  }

  const detectedCount = [period, readingDays, totalKwh, totalAmount, reactiveFee].filter(v => v !== undefined).length;
  return { period, readingDays, totalKwh, totalAmount, reactiveFee, rawText: text, detectedCount };
}

function decodePdfStrings(chunk: string): string {
  const parts: string[] = [];
  const parens = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
  let m: RegExpExecArray | null;
  while ((m = parens.exec(chunk)) !== null) {
    const s = m[1]
      .replace(/\\n/g, ' ')
      .replace(/\\r/g, ' ')
      .replace(/\\t/g, ' ')
      .replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')')
      .replace(/\\\\/g, '\\');
    if (/[a-zA-Z0-9ğüşıöçĞÜŞİÖÇ]/.test(s)) parts.push(s);
  }
  return parts.join(' ');
}

async function tryInflate(bytes: Uint8Array): Promise<string> {
  if (typeof DecompressionStream === 'undefined') return '';
  for (const fmt of ['deflate', 'deflate-raw'] as const) {
    try {
      const ds = new DecompressionStream(fmt);
      const writer = ds.writable.getWriter();
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      await writer.write(copy);
      await writer.close();
      const buf = await new Response(ds.readable).arrayBuffer();
      return new TextDecoder('utf-8', { fatal: false }).decode(buf);
    } catch {
      // try next format
    }
  }
  return '';
}

export async function extractTextFromFile(file: File): Promise<string> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.txt') || lower.endsWith('.csv') || lower.endsWith('.html') || lower.endsWith('.htm')) {
    const raw = await file.text();
    return raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  if (!lower.endsWith('.pdf') && file.type !== 'application/pdf') {
    return '';
  }
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const latin = new TextDecoder('latin1').decode(bytes);
  const collected: string[] = [decodePdfStrings(latin)];

  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  let count = 0;
  while ((match = streamRe.exec(latin)) !== null && count < 40) {
    count += 1;
    const start = match.index + match[0].indexOf('stream') + 6;
    const sliceStart = latin[start] === '\r' && latin[start + 1] === '\n' ? start + 2 : latin[start] === '\n' ? start + 1 : start;
    const end = match.index + match[0].lastIndexOf('endstream');
    if (end <= sliceStart) continue;
    const sub = bytes.subarray(sliceStart, end);
    const inflated = await tryInflate(sub);
    if (inflated) collected.push(decodePdfStrings(inflated));
  }
  return collected.join('\n').replace(/\s+/g, ' ').trim();
}
