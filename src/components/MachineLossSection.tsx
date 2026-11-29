import { useMemo, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  Cpu,
  Plus,
  X,
} from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import type { ComputedMachineLoss, InvoiceRecord } from '../types/voltshield';
import { formatDecimalTR, formatIntTR } from '../utils/calculations';
import { buildMachineTaskId, computeMachineLosses } from '../utils/machineLoss';
import { invoicePeriodKey } from '../utils/operations';
import { taskStatuses } from '../utils/taskAnalysis';
import { PieChart } from './charts/pie-chart';
import { PieSlice } from './charts/pie-slice';

type LossMetricMode = 'kwh' | 'tl';

const control =
  'min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary';

function fmtNum(value: number, maxDecimals = 2) {
  return formatDecimalTR(value, Number.isInteger(value) ? 0 : maxDecimals);
}

export function MachineLossSection({ invoice }: { invoice: InvoiceRecord }) {
  const reduceMotion = useReducedMotion();
  const {
    facilityId,
    settings,
    machineMeasurements,
    addMachineMeasurement,
    createMachineLossTask,
    tasks,
    openTaskById,
  } = useVoltShield();

  const [metric, setMetric] = useState<LossMetricMode>('kwh');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [selectedMachineId, setSelectedMachineId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [taskBusy, setTaskBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Form state for adding a machine measurement
  const [mName, setMName] = useState('');
  const [mCondition, setMCondition] = useState('');
  const [mMeasured, setMMeasured] = useState('');
  const [mReference, setMReference] = useState('');
  const [mHours, setMHours] = useState('');
  const [mUnitCost, setMUnitCost] = useState('');
  const [mNotes, setMNotes] = useState('');

  const periodKey = String(invoicePeriodKey(invoice.period));
  const periodRecords = useMemo(
    () =>
      machineMeasurements.filter(
        rec => rec.facilityId === facilityId && (rec.periodKey ?? String(invoicePeriodKey(rec.period))) === periodKey,
      ),
    [machineMeasurements, facilityId, periodKey],
  );

  const computed = useMemo(() => computeMachineLosses(periodRecords, invoice), [periodRecords, invoice]);
  const chartItems = useMemo(
    () =>
      computed.reliableItems.filter(item =>
        metric === 'kwh' ? (item.lossEnergyKwh ?? 0) > 0 : (item.estimatedCostTl ?? 0) > 0,
      ),
    [computed.reliableItems, metric],
  );

  const slices = useMemo(
    () =>
      chartItems.map(item => ({
        label: item.record.machineName,
        value: metric === 'kwh' ? item.lossEnergyKwh ?? 0 : item.estimatedCostTl ?? 0,
        color: item.color,
      })),
    [chartItems, metric],
  );

  const selectedItem: ComputedMachineLoss | null = useMemo(() => {
    if (!computed.items.length) return null;
    if (selectedMachineId) {
      const match = computed.items.find(i => i.record.machineId === selectedMachineId);
      if (match) return match;
    }
    return computed.reliableItems[0] ?? computed.items[0] ?? null;
  }, [computed.items, computed.reliableItems, selectedMachineId]);

  const activeHoverItem = hoveredIndex !== null ? chartItems[hoveredIndex] ?? null : null;

  const relatedTask = useMemo(() => {
    if (!selectedItem) return null;
    const expectedId = buildMachineTaskId(facilityId, invoice.period, selectedItem.record.machineId);
    return (
      tasks.find(t => t.id === expectedId) ??
      tasks.find(
        t =>
          t.facilityId === facilityId &&
          t.machineId === selectedItem.record.machineId &&
          t.period &&
          String(invoicePeriodKey(t.period)) === periodKey,
      ) ??
      null
    );
  }, [selectedItem, tasks, facilityId, invoice.period, periodKey]);

  const handleSelectSlice = (index: number) => {
    const target = chartItems[index];
    if (target) {
      setSelectedMachineId(target.record.machineId);
      setFeedback('');
    }
  };

  const handleCreateTask = async (item: ComputedMachineLoss) => {
    if (!item.isReliable) return;
    setTaskBusy(true);
    setFeedback('');
    try {
      const res = await createMachineLossTask(item.record, invoice);
      if (res.outcome === 'created') {
        setFeedback(`${item.record.machineName} için yönetici görevi oluşturuldu.`);
      } else if (res.outcome === 'refreshed') {
        setFeedback(`${item.record.machineName} görevi güncel ölçümlerle güncellendi.`);
      } else {
        setFeedback(`${item.record.machineName} için mevcut görev zaten güncel.`);
      }
    } catch {
      setFeedback('Makine kayıp görevi oluşturulamadı. Ölçüm verilerini kontrol edin.');
    } finally {
      setTaskBusy(false);
    }
  };

  const fillSyntheticTest = () => {
    setMName('Sentetik Test Motoru #1');
    setMCondition('Sabit yük · 1.450 dev/dk');
    setMMeasured('1250');
    setMReference('1000');
    setMHours('120');
    setMUnitCost('4');
    setMNotes('250 W kayıp × 120 saat = 30 kWh; 4 TL/kWh ile 120 TL sentetik kabul testi.');
  };

  const handleAddMeasurement = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!mName.trim()) return;
    const machineId =
      mName
        .trim()
        .toLocaleLowerCase('tr')
        .replace(/[^a-z0-9ğüşıöç]+/gi, '-')
        .replace(/^-+|-+$/g, '') || 'makine-' + Date.now();
    const parseOpt = (val: string) => {
      const trimmed = val.trim().replace(',', '.');
      if (!trimmed) return null;
      const n = Number(trimmed);
      return Number.isFinite(n) ? n : null;
    };
    try {
      const saved = await addMachineMeasurement({
        machineId,
        machineName: mName.trim(),
        period: invoice.period,
        operatingCondition: mCondition.trim() || 'Standart çalışma koşulu',
        measuredPowerW: parseOpt(mMeasured),
        referencePowerW: parseOpt(mReference),
        operatingHours: parseOpt(mHours),
        unitCostOverrideTlPerKwh: parseOpt(mUnitCost),
        isSynthetic: true,
        notes: mNotes.trim() || undefined,
      });
      setSelectedMachineId(saved.machineId);
      setShowAddForm(false);
      setMName('');
      setMCondition('');
      setMMeasured('');
      setMReference('');
      setMHours('');
      setMUnitCost('');
      setMNotes('');
      setFeedback(`${saved.machineName} ölçüm kaydı eklendi.`);
    } catch {
      setFeedback('Ölçüm kaydı eklenemedi.');
    }
  };

  const centerPrimary = activeHoverItem
    ? metric === 'kwh'
      ? `${fmtNum(activeHoverItem.lossEnergyKwh ?? 0, 1)} kWh`
      : `${fmtNum(activeHoverItem.estimatedCostTl ?? 0, 0)} TL`
    : metric === 'kwh'
      ? `${fmtNum(computed.totalLossKwh, 1)} kWh`
      : `${fmtNum(computed.totalEstimatedCostTl, 0)} TL`;

  const centerCaption = activeHoverItem
    ? `${activeHoverItem.record.machineName} · %${formatDecimalTR(activeHoverItem.sharePct ?? 0, 1)}`
    : metric === 'kwh'
      ? 'Toplam kayıp enerji'
      : 'Tahmini toplam maliyet';

  return (
    <section
      aria-labelledby="machine-loss-heading"
      className="min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-6 space-y-5"
    >
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant pb-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Cpu size={18} className="text-primary shrink-0" aria-hidden="true" />
            <h2 id="machine-loss-heading" className="font-headline text-xl font-semibold text-on-surface">
              Makine Bazında Elektrik Kaybı
            </h2>
          </div>
          <p className="text-sm text-on-surface-variant">
            {settings.facilityShortName} · <strong>{invoice.period}</strong> · Ölçülen güç ile beklenen referans güç
            farkından hesaplanan makine kayıpları.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Halka grafik metriği"
            className="inline-flex rounded-lg border border-outline-variant bg-surface p-0.5"
          >
            <button
              type="button"
              aria-pressed={metric === 'kwh'}
              onClick={() => setMetric('kwh')}
              className={`min-h-9 rounded-md px-3 text-xs font-semibold transition-colors ${
                metric === 'kwh'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              kWh
            </button>
            <button
              type="button"
              aria-pressed={metric === 'tl'}
              onClick={() => setMetric('tl')}
              className={`min-h-9 rounded-md px-3 text-xs font-semibold transition-colors ${
                metric === 'tl'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              TL
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm(prev => !prev)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-outline-variant px-3 text-xs font-semibold text-primary hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary"
          >
            {showAddForm ? <X size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
            {showAddForm ? 'Formu kapat' : 'Makine ölçümü ekle'}
          </button>
        </div>
      </header>

      {showAddForm && (
        <form
          onSubmit={handleAddMeasurement}
          className="rounded-xl border border-outline-variant bg-surface p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-headline text-sm font-semibold text-on-surface">
              Yeni makine ölçüm kaydı ({invoice.period})
            </h3>
            <button
              type="button"
              onClick={fillSyntheticTest}
              className="rounded-md border border-primary/40 bg-primary-container/40 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary-container/70"
            >
              Sentetik test doldur (250 W · 120 sa · 4 TL/kWh)
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="grid gap-1 text-xs font-medium">
              Makine adı *
              <input
                className={control}
                required
                placeholder="ör. Hava Kompresörü #1"
                value={mName}
                onChange={e => setMName(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-xs font-medium">
              Çalışma koşulu
              <input
                className={control}
                placeholder="ör. 7 bar sabit yük"
                value={mCondition}
                onChange={e => setMCondition(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-xs font-medium">
              Ölçülen güç (W)
              <input
                className={control}
                type="number"
                step="any"
                min="0"
                placeholder="ör. 1250"
                value={mMeasured}
                onChange={e => setMMeasured(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-xs font-medium">
              Referans güç (W)
              <input
                className={control}
                type="number"
                step="any"
                min="0"
                placeholder="ör. 1000"
                value={mReference}
                onChange={e => setMReference(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-xs font-medium">
              Çalışma süresi (saat)
              <input
                className={control}
                type="number"
                step="any"
                min="0"
                placeholder="ör. 120"
                value={mHours}
                onChange={e => setMHours(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-xs font-medium">
              Birim maliyet (TL/kWh · isteğe bağlı)
              <input
                className={control}
                type="number"
                step="any"
                min="0"
                placeholder="Boş bırakılırsa fatura aktif birim maliyeti"
                value={mUnitCost}
                onChange={e => setMUnitCost(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-xs font-medium sm:col-span-2 lg:col-span-3">
              Not (isteğe bağlı)
              <input
                className={control}
                placeholder="Ölçüm kaynağı veya gözlem"
                value={mNotes}
                onChange={e => setMNotes(e.target.value)}
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              className="min-h-10 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:opacity-95"
            >
              Ölçümü kaydet
            </button>
            <span className="text-xs text-on-surface-variant">
              Eksik alan bırakılırsa grafik uydurma kayıp göstermez; eksik ölçüm olarak işaretler.
            </span>
          </div>
        </form>
      )}

      {slices.length === 0 ? (
        <div className="rounded-xl border border-dashed border-outline-variant bg-surface p-5 text-sm space-y-2">
          <div className="flex items-start gap-2 font-semibold text-on-surface">
            <AlertTriangle size={17} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
            <span>Bu tesis ve dönem için güvenilir makine ölçümü bulunmuyor</span>
          </div>
          <p className="text-on-surface-variant">
            Yalnızca tesisin toplam faturası mevcut olduğunda kayıp makinelere dağıtılmaz ve reaktif bedel makine
            düzeyinde ölçülmüş enerji kaybı olarak kullanılmaz.
          </p>
          <p className="text-xs text-on-surface-variant">
            Gerekli veriler: <strong>Ölçülen güç (W)</strong>, aynı çalışma koşulundaki{' '}
            <strong>Referans güç (W)</strong> ve <strong>Çalışma süresi (saat)</strong>.
          </p>
        </div>
      ) : (
        <div className="grid min-w-0 items-center gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
          {/* Sol: Sustina düzeninden esinlenen etkileşimli halka grafik */}
          <div className="flex flex-col items-center justify-center">
            <div className="relative grid size-[216px] place-items-center" data-machine-loss-donut>
              <PieChart
                data={slices}
                size={216}
                innerRadius={70}
                padAngle={0.025}
                cornerRadius={3}
                hoverOffset={6}
                hoveredIndex={hoveredIndex}
                onHoverChange={setHoveredIndex}
              >
                {slices.map((slice, index) => (
                  <PieSlice
                    key={slice.label}
                    index={index}
                    animate={!reduceMotion}
                    hoverEffect={reduceMotion ? 'none' : 'grow'}
                    onClick={handleSelectSlice}
                  />
                ))}
              </PieChart>
              <div className="pointer-events-none absolute inset-0 grid place-content-center px-6 text-center">
                <strong className="font-mono text-xl font-bold tracking-tight text-on-surface tabular-nums">
                  {centerPrimary}
                </strong>
                <span className="mt-0.5 line-clamp-2 text-[11px] leading-tight text-on-surface-variant">
                  {centerCaption}
                </span>
              </div>
            </div>
            <p className="mt-2 text-center text-xs text-on-surface-variant">
              Toplam kayıp güç: <strong className="font-mono tabular-nums">{fmtNum(computed.totalLossPowerW, 0)} W</strong> ·{' '}
              {metric === 'kwh' ? 'kWh görünümü' : 'Tahmini TL görünümü'}
            </p>
          </div>

          {/* Sağ: Halka dilimleriyle renk eşleşmeli makine listesi */}
          <ul aria-label="Makine bazında kayıp listesi" className="min-w-0 divide-y divide-outline-variant rounded-xl border border-outline-variant bg-surface">
            {chartItems.map((item, index) => {
              const isSelected = selectedItem?.record.machineId === item.record.machineId;
              return (
                <li key={item.record.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectSlice(index)}
                    onMouseEnter={() => setHoveredIndex(index)}
                    onMouseLeave={() => setHoveredIndex(null)}
                    aria-pressed={isSelected}
                    className={`flex w-full min-w-0 flex-wrap items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
                      isSelected ? 'bg-primary-container/35' : 'hover:bg-surface-container-low'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <span
                        className="mt-1 size-3 shrink-0 rounded-sm"
                        style={{ background: item.color }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <strong className="truncate text-sm font-semibold text-on-surface">
                            {item.record.machineName}
                          </strong>
                          {item.record.isSynthetic && (
                            <span className="rounded bg-surface-container px-1.5 py-0.5 text-[10px] font-semibold text-on-surface-variant">
                              Sentetik
                            </span>
                          )}
                        </div>
                        <span className="block truncate text-xs text-on-surface-variant">
                          {item.record.operatingCondition}
                        </span>
                      </div>
                    </div>

                    <div className="grid shrink-0 grid-cols-4 gap-3 text-right font-mono text-xs tabular-nums sm:gap-4">
                      <div>
                        <span className="block font-body text-[10px] text-on-surface-variant">Kayıp güç</span>
                        <strong className="text-on-surface">{fmtNum(item.lossPowerW ?? 0, 0)} W</strong>
                      </div>
                      <div>
                        <span className="block font-body text-[10px] text-on-surface-variant">Dönem kaybı</span>
                        <strong className="text-primary">{fmtNum(item.lossEnergyKwh ?? 0, 2)} kWh</strong>
                      </div>
                      <div>
                        <span className="block font-body text-[10px] text-on-surface-variant">Tahmini TL</span>
                        <strong className="text-on-surface">
                          {item.estimatedCostTl !== null ? `${fmtNum(item.estimatedCostTl, 2)} TL` : '—'}
                        </strong>
                      </div>
                      <div>
                        <span className="block font-body text-[10px] text-on-surface-variant">Pay</span>
                        <strong className="text-on-surface">%{formatDecimalTR(item.sharePct ?? 0, 1)}</strong>
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Seçili makine detayı: ölçümler, hesap dayanağı ve ilgili görev */}
      {selectedItem && (
        <div
          aria-labelledby="selected-machine-detail"
          className="rounded-xl border border-outline-variant bg-surface p-4 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant pb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="size-3.5 shrink-0 rounded-sm"
                style={{ background: selectedItem.isReliable ? selectedItem.color : 'var(--color-outline)' }}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <h3 id="selected-machine-detail" className="font-headline text-base font-semibold text-on-surface">
                  {selectedItem.record.machineName}
                </h3>
                <p className="text-xs text-on-surface-variant">{selectedItem.record.operatingCondition}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selectedItem.isReliable ? (
                <button
                  type="button"
                  disabled={taskBusy}
                  onClick={() => void handleCreateTask(selectedItem)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary disabled:opacity-50"
                >
                  <Bot size={14} aria-hidden="true" />
                  {relatedTask ? 'Yönetici görevini güncelle' : 'Yönetici ajanla görev aç'}
                </button>
              ) : (
                <span className="rounded-md bg-warning-container px-2.5 py-1 text-xs font-semibold text-on-warning-container">
                  Eksik ölçüm · Görev açılamaz
                </span>
              )}
              {relatedTask && (
                <button
                  type="button"
                  onClick={() => openTaskById(relatedTask.id)}
                  className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-xs font-semibold text-primary hover:bg-surface-container-low"
                >
                  İlgili görevi aç ({taskStatuses[relatedTask.status]}) <ArrowUpRight size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {feedback && (
            <p role="status" className="text-xs font-semibold text-success">
              {feedback}
            </p>
          )}

          {selectedItem.isReliable ? (
            <div className="grid gap-4 md:grid-cols-3 text-sm">
              <div className="space-y-1.5">
                <h4 className="font-label text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                  Ölçümler
                </h4>
                <ul className="space-y-1 text-xs text-on-surface">
                  <li>
                    <span className="text-on-surface-variant">Ölçülen güç (Ölçülen): </span>
                    <strong className="font-mono tabular-nums">
                      {formatIntTR(selectedItem.record.measuredPowerW!)} W
                    </strong>
                  </li>
                  <li>
                    <span className="text-on-surface-variant">Referans güç (Referans): </span>
                    <strong className="font-mono tabular-nums">
                      {formatIntTR(selectedItem.record.referencePowerW!)} W
                    </strong>
                  </li>
                  <li>
                    <span className="text-on-surface-variant">Çalışma süresi (Ölçülen): </span>
                    <strong className="font-mono tabular-nums">
                      {formatIntTR(selectedItem.record.operatingHours!)} saat
                    </strong>
                  </li>
                  <li>
                    <span className="text-on-surface-variant">Birim maliyet ({selectedItem.unitCostSource === 'override' ? 'Örnek / tanımlı' : 'Fatura aktif birim, reaktif hariç'}): </span>
                    <strong className="font-mono tabular-nums">
                      {selectedItem.unitCostTlPerKwh !== null ? `${fmtNum(selectedItem.unitCostTlPerKwh, 2)} TL/kWh` : 'Eksik'}
                    </strong>
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-label text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                  Hesap dayanağı
                </h4>
                <ul className="space-y-1 text-xs text-on-surface">
                  <li>
                    <span className="text-on-surface-variant">Kayıp güç (Hesaplanan): </span>
                    <strong className="font-mono tabular-nums">
                      {formatIntTR(selectedItem.record.measuredPowerW!)} − {formatIntTR(selectedItem.record.referencePowerW!)} ={' '}
                      {fmtNum(selectedItem.lossPowerW!, 0)} W
                    </strong>
                  </li>
                  <li>
                    <span className="text-on-surface-variant">Dönem kaybı (Hesaplanan): </span>
                    <strong className="font-mono tabular-nums">
                      {fmtNum(selectedItem.lossPowerW!, 0)} W × {formatIntTR(selectedItem.record.operatingHours!)} sa ÷ 1000 ={' '}
                      {fmtNum(selectedItem.lossEnergyKwh!, 2)} kWh
                    </strong>
                  </li>
                  <li>
                    <span className="text-on-surface-variant">Tahmini maliyet (Tahmini): </span>
                    <strong className="font-mono tabular-nums">
                      {selectedItem.estimatedCostTl !== null
                        ? `${fmtNum(selectedItem.lossEnergyKwh!, 2)} kWh × ${fmtNum(selectedItem.unitCostTlPerKwh!, 2)} TL/kWh = ${fmtNum(selectedItem.estimatedCostTl, 2)} TL`
                        : 'Birim maliyet eksik'}
                    </strong>
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-label text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                  Not ve ilgili görev
                </h4>
                <p className="text-xs text-on-surface-variant">
                  {selectedItem.record.notes || 'Makine ölçümü ve referans farkı saha bakımı ile doğrulanmalıdır.'}
                </p>
                {relatedTask ? (
                  <p className="text-xs font-medium text-primary">
                    Aktif görev: {relatedTask.title} ({taskStatuses[relatedTask.status]})
                  </p>
                ) : (
                  <p className="text-xs text-on-surface-variant">
                    Bu makine ve dönem için henüz görev açılmadı. Yukarıdaki düğmeyle yönetici ajanı tetikleyebilirsiniz.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="text-xs text-on-surface-variant space-y-1">
              <p className="font-semibold text-on-surface">
                Eksik veriler nedeniyle bu makine için kayıp hesaplanamadı:
              </p>
              <p>Gereken alanlar: {selectedItem.missingFields.join(', ')}.</p>
              {selectedItem.record.notes && <p>{selectedItem.record.notes}</p>}
            </div>
          )}
        </div>
      )}

      {/* Eksik ölçümlü makineler uyarısı */}
      {computed.incompleteItems.length > 0 && (
        <div className="rounded-lg border border-warning/30 bg-warning-container/40 p-3.5 text-xs space-y-1.5">
          <strong className="block text-on-warning-container">
            Eksik ölçüm nedeniyle grafiğe dahil edilmeyen makineler ({computed.incompleteItems.length})
          </strong>
          <ul className="space-y-1 text-on-surface">
            {computed.incompleteItems.map(item => (
              <li key={item.record.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong>{item.record.machineName}</strong> — Eksik: {item.missingFields.join(', ')}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedMachineId(item.record.machineId)}
                  className="font-semibold text-primary hover:underline"
                >
                  Ayrıntıyı gör
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
