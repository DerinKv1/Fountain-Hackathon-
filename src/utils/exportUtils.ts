import type { Facility, InvoiceRecord } from '../types/voltshield';
import { computeDailyKwh, computeUnitCost } from './calculations';
import { facilityOf } from './operations';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries: { name: string; content: string }[]): Blob {
  const enc = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const data = enc.encode(entry.content);
    const crc = crc32(data);

    const local = new Uint8Array(30 + nameBytes.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true); // STORE
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);
    locals.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centrals.push(central);

    offset += local.length;
  }

  const centralSize = centrals.reduce((s, c) => s + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const parts: BlobPart[] = [...locals, ...centrals, eocd].map(u => {
    const copy = new Uint8Array(u.byteLength);
    copy.set(u);
    return copy.buffer;
  });
  return new Blob(parts, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

function colRef(idx: number): string {
  let s = '';
  let n = idx + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadInvoicesXlsx(invoices: InvoiceRecord[], facilities: Facility[], filename = 'voltshield-faturalar.xlsx') {
  const siteMap = new Map(facilities.map(f => [f.id, f.name]));
  const headers = ['Tesis', 'Dönem', 'Okuma Süresi (gün)', 'Toplam Tüketim (kWh)', 'Günlük Tüketim (kWh)', 'Toplam Fatura (TL)', 'Reaktif Bedel (TL)', 'Reaktif Pay (%)', 'Birim Maliyet (TL/kWh)'];
  const rows: (string | number)[][] = [
    headers,
    ...invoices.map(inv => {
      const share = inv.totalAmount > 0 ? Number(((inv.reactiveFee / inv.totalAmount) * 100).toFixed(1)) : 0;
      return [
        siteMap.get(facilityOf(inv)) ?? facilityOf(inv),
        inv.period,
        inv.readingDays,
        inv.totalKwh,
        computeDailyKwh(inv),
        inv.totalAmount,
        inv.reactiveFee,
        share,
        computeUnitCost(inv),
      ];
    }),
  ];

  const sheetRows = rows.map((row, rIdx) => {
    const cells = row.map((val, cIdx) => {
      const ref = `${colRef(cIdx)}${rIdx + 1}`;
      if (typeof val === 'number') return `<c r="${ref}"><v>${val}</v></c>`;
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(val))}</t></is></c>`;
    }).join('');
    return `<row r="${rIdx + 1}">${cells}</row>`;
  }).join('');

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`;
  const wbXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Faturalar" sheetId="1" r:id="rId1"/></sheets></workbook>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`;

  const blob = buildZip([
    { name: '[Content_Types].xml', content: contentTypes },
    { name: '_rels/.rels', content: rels },
    { name: 'xl/workbook.xml', content: wbXml },
    { name: 'xl/_rels/workbook.xml.rels', content: wbRels },
    { name: 'xl/worksheets/sheet1.xml', content: sheetXml },
  ]);
  triggerDownload(blob, filename);
}

export function downloadTextReport(title: string, body: string) {
  const safe = title.toLowerCase().replace(/[^a-z0-9ğüşıöç]+/gi, '-').replace(/^-|-$/g, '') || 'voltshield-rapor';
  const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, `${safe}.txt`);
}

const BACKUP_KEYS = [
  'voltshield_user_invoices_v1',
  'voltshield_settings_v1',
  'voltshield_facilities_v1',
  'voltshield_control_tasks_v1',
  'voltshield_reports_v1',
  'voltshield_active_facility',
  'voltshield_assistant_chat_v1',
] as const;

export function exportVoltShieldBackup() {
  const data: Record<string, unknown> = {};
  for (const key of BACKUP_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) data[key] = JSON.parse(raw);
    } catch {
      const raw = localStorage.getItem(key);
      if (raw !== null) data[key] = raw;
    }
  }
  const payload = { app: 'VoltShield', exportedAt: new Date().toISOString(), data };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  triggerDownload(blob, `voltshield-yedek-${new Date().toISOString().slice(0, 10)}.json`);
}

export function restoreVoltShieldBackup(jsonText: string): { ok: boolean; restoredKeys: number; error?: string } {
  try {
    const parsed = JSON.parse(jsonText) as { app?: string; data?: Record<string, unknown> };
    if (!parsed || parsed.app !== 'VoltShield' || !parsed.data || typeof parsed.data !== 'object') {
      return { ok: false, restoredKeys: 0, error: 'Geçersiz VoltShield yedek dosyası.' };
    }
    let restoredKeys = 0;
    for (const key of BACKUP_KEYS) {
      if (key in parsed.data) {
        const val = parsed.data[key];
        localStorage.setItem(key, typeof val === 'string' && key === 'voltshield_active_facility' ? val : JSON.stringify(val));
        restoredKeys += 1;
      }
    }
    return { ok: true, restoredKeys };
  } catch {
    return { ok: false, restoredKeys: 0, error: 'JSON dosyası okunamadı.' };
  }
}
