import type {
  ComputedMachineLoss,
  InvoiceRecord,
  MachineMeasurementRecord,
} from '../types/voltshield';
import { invoicePeriodKey } from './operations';

export const MACHINE_LOSS_COLORS = [
  'var(--chart-1)',
  'var(--chart-4)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-5)',
];

export function buildMachineTaskId(facilityId: string, period: string, machineId: string): string {
  return (
    'manager-machine-' +
    [facilityId, String(invoicePeriodKey(period)), machineId]
      .map(v => encodeURIComponent(String(v)))
      .join(':')
  );
}

export function resolveInvoiceEnergyUnitCost(invoice: InvoiceRecord | null | undefined): number | null {
  if (!invoice || !Number.isFinite(invoice.totalKwh) || invoice.totalKwh <= 0) return null;
  // Never include reactive penalty as machine-level energy loss cost.
  const activeCost = Math.max(0, invoice.totalAmount - Math.max(0, invoice.reactiveFee));
  if (activeCost <= 0) return null;
  return Number((activeCost / invoice.totalKwh).toFixed(2));
}

function isValidNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isValidPositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function computeMachineLosses(
  records: readonly MachineMeasurementRecord[],
  invoice: InvoiceRecord | null | undefined,
): {
  items: ComputedMachineLoss[];
  reliableItems: ComputedMachineLoss[];
  incompleteItems: ComputedMachineLoss[];
  totalLossPowerW: number;
  totalLossKwh: number;
  totalEstimatedCostTl: number;
} {
  const invoiceUnitCost = resolveInvoiceEnergyUnitCost(invoice);

  const preliminary = records.map((record, index) => {
    const missingFields: string[] = [];
    if (!isValidNonNegative(record.measuredPowerW)) missingFields.push('Ölçülen güç (W)');
    if (!isValidNonNegative(record.referencePowerW)) missingFields.push('Referans güç (W)');
    if (!isValidPositive(record.operatingHours)) missingFields.push('Çalışma süresi (saat)');

    const color = MACHINE_LOSS_COLORS[index % MACHINE_LOSS_COLORS.length];

    if (missingFields.length > 0) {
      return {
        record,
        isReliable: false,
        missingFields,
        lossPowerW: null,
        lossEnergyKwh: null,
        unitCostTlPerKwh: null,
        unitCostSource: 'missing' as const,
        estimatedCostTl: null,
        sharePct: null,
        color,
      };
    }

    const lossPowerW = Math.max(0, Number((record.measuredPowerW! - record.referencePowerW!).toFixed(2)));
    const lossEnergyKwh = Number(((lossPowerW * record.operatingHours!) / 1000).toFixed(2));

    let unitCostTlPerKwh: number | null = null;
    let unitCostSource: 'override' | 'invoice' | 'missing' = 'missing';
    if (isValidPositive(record.unitCostOverrideTlPerKwh)) {
      unitCostTlPerKwh = Number(record.unitCostOverrideTlPerKwh.toFixed(2));
      unitCostSource = 'override';
    } else if (invoiceUnitCost !== null) {
      unitCostTlPerKwh = invoiceUnitCost;
      unitCostSource = 'invoice';
    }

    const estimatedCostTl =
      unitCostTlPerKwh !== null ? Number((lossEnergyKwh * unitCostTlPerKwh).toFixed(2)) : null;

    return {
      record,
      isReliable: true,
      missingFields: [],
      lossPowerW,
      lossEnergyKwh,
      unitCostTlPerKwh,
      unitCostSource,
      estimatedCostTl,
      sharePct: null as number | null,
      color,
    };
  });

  const reliableItems = preliminary
    .filter(item => item.isReliable)
    .sort((a, b) => (b.lossEnergyKwh ?? 0) - (a.lossEnergyKwh ?? 0))
    .map((item, idx) => ({
      ...item,
      color: MACHINE_LOSS_COLORS[idx % MACHINE_LOSS_COLORS.length],
    }));

  const totalLossPowerW = Number(
    reliableItems.reduce((sum, item) => sum + (item.lossPowerW ?? 0), 0).toFixed(2),
  );
  const totalLossKwh = Number(
    reliableItems.reduce((sum, item) => sum + (item.lossEnergyKwh ?? 0), 0).toFixed(2),
  );
  const totalEstimatedCostTl = Number(
    reliableItems.reduce((sum, item) => sum + (item.estimatedCostTl ?? 0), 0).toFixed(2),
  );

  const reliableWithShares: ComputedMachineLoss[] = reliableItems.map(item => ({
    ...item,
    sharePct:
      totalLossKwh > 0 && item.lossEnergyKwh !== null
        ? Number(((item.lossEnergyKwh / totalLossKwh) * 100).toFixed(1))
        : 0,
  }));

  const incompleteItems: ComputedMachineLoss[] = preliminary.filter(item => !item.isReliable);

  return {
    items: [...reliableWithShares, ...incompleteItems],
    reliableItems: reliableWithShares,
    incompleteItems,
    totalLossPowerW,
    totalLossKwh,
    totalEstimatedCostTl,
  };
}

export const SAMPLE_MACHINE_MEASUREMENTS: MachineMeasurementRecord[] = [
  {
    id: 'sample-m-dokuma-aug-1',
    facilityId: 'demo-dokuma',
    machineId: 'kompresor-1',
    machineName: 'Hava Kompresörü #1',
    period: 'Ağustos 2026',
    periodKey: String(invoicePeriodKey('Ağustos 2026')),
    operatingCondition: '7 bar sürekli hat basıncı · tam yük',
    measuredPowerW: 19200,
    referencePowerW: 17400,
    operatingHours: 360,
    isSynthetic: true,
    recordedAt: '2026-08-29T09:00:00Z',
    notes: 'Hava kaçakları ve emiş filtresi basınç düşümü nedeniyle ek güç çekimi gözlendi.',
  },
  {
    id: 'sample-m-dokuma-aug-2',
    facilityId: 'demo-dokuma',
    machineId: 'tezgah-hat-a',
    machineName: 'Dokuma Tezgâhı Hattı A',
    period: 'Ağustos 2026',
    periodKey: String(invoicePeriodKey('Ağustos 2026')),
    operatingCondition: 'Standart atkı hızı · çift vardiya',
    measuredPowerW: 14650,
    referencePowerW: 13800,
    operatingHours: 320,
    isSynthetic: true,
    recordedAt: '2026-08-29T09:10:00Z',
    notes: 'Tahrik kayışı gerginliği ve yatak sürtünmesi kontrol edilmeli.',
  },
  {
    id: 'sample-m-dokuma-aug-3',
    facilityId: 'demo-dokuma',
    machineId: 'kurutma-fani',
    machineName: 'Kurutma Fırını Sirkülasyon Fanı',
    period: 'Ağustos 2026',
    periodKey: String(invoicePeriodKey('Ağustos 2026')),
    operatingCondition: 'Sabit debi · 110 °C kurutma rejimi',
    measuredPowerW: 6250,
    referencePowerW: 6000,
    operatingHours: 120,
    unitCostOverrideTlPerKwh: 4,
    isSynthetic: true,
    recordedAt: '2026-08-29T09:15:00Z',
    notes: '250 W sabit kayıp gücü, 120 saat çalışma (30 kWh · 4 TL/kWh = 120 TL sentetik referans ölçümü).',
  },
  {
    id: 'sample-m-dokuma-aug-4',
    facilityId: 'demo-dokuma',
    machineId: 'sogutma-pompasi',
    machineName: 'Soğutma Suyu Pompası #2',
    period: 'Ağustos 2026',
    periodKey: String(invoicePeriodKey('Ağustos 2026')),
    operatingCondition: 'Nominal debi kontrolü',
    measuredPowerW: 4850,
    referencePowerW: null,
    operatingHours: 240,
    isSynthetic: true,
    recordedAt: '2026-08-29T09:20:00Z',
    notes: 'Referans güç değeri henüz sisteme girilmediği için kayıp hesaplanmıyor.',
  },
  {
    id: 'sample-m-dokuma-oct-1',
    facilityId: 'demo-dokuma',
    machineId: 'kompresor-1',
    machineName: 'Hava Kompresörü #1',
    period: 'Ekim 2026',
    periodKey: String(invoicePeriodKey('Ekim 2026')),
    operatingCondition: '7 bar sürekli hat basıncı · tam yük',
    measuredPowerW: 18500,
    referencePowerW: 17400,
    operatingHours: 340,
    isSynthetic: true,
    recordedAt: '2026-10-30T09:00:00Z',
    notes: 'Filtre değişimi sonrası kayıp güç 1.800 W’tan 1.100 W’a geriledi.',
  },
  {
    id: 'sample-m-dokuma-oct-2',
    facilityId: 'demo-dokuma',
    machineId: 'kurutma-fani',
    machineName: 'Kurutma Fırını Sirkülasyon Fanı',
    period: 'Ekim 2026',
    periodKey: String(invoicePeriodKey('Ekim 2026')),
    operatingCondition: 'Sabit debi · 110 °C kurutma rejimi',
    measuredPowerW: 6250,
    referencePowerW: 6000,
    operatingHours: 120,
    unitCostOverrideTlPerKwh: 4,
    isSynthetic: true,
    recordedAt: '2026-10-30T09:10:00Z',
    notes: '250 W kayıp gücü, 120 saat çalışma (30 kWh · 4 TL/kWh = 120 TL).',
  },
];
