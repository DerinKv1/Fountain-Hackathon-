import { useState } from 'react';
import { useVoltShield } from '../context/VoltShieldContext';
import { parseInvoiceMonth } from '../utils/invoiceHistory';
import { facilityOf } from '../utils/operations';
import { chartNumber, DashboardBarChart, viewButton } from './DashboardBarChart';

export function FacilityComparison() {
  const { facilities, companyInvoices, comparison, facilityId, isSampleFacility, setFacilityId, setSelectedInvoiceId } = useVoltShield();
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const [unit, setUnit] = useState<'TL' | 'kWh'>('TL');
  const peers = facilities.filter(site => Boolean(site.isSample) === isSampleFacility);
  const period = comparison?.current.period;
  const month = period ? parseInvoiceMonth(period) : null;
  const sites = peers.map(site => ({
    ...site, invoice: month === null ? undefined
      : companyInvoices.filter(item => facilityOf(item) === site.id && parseInvoiceMonth(item.period) === month).at(-1),
  }));
  const absent = sites.filter(site => !site.invoice).map(site => site.name);
  const labels = sites.map(site => site.name.split(' · ')[0].slice(0, 10));
  const rows = sites.map(({ id, name, invoice }, index) => ({
    id, label: name, category: labels.indexOf(labels[index]) === labels.lastIndexOf(labels[index]) ? labels[index] : `${index + 1}. ${labels[index]}`,
    primary: unit === 'TL' ? invoice?.totalAmount : invoice?.totalKwh,
    secondary: unit === 'TL' ? invoice?.reactiveFee : undefined,
  }));
  const selectSite = (id: string) => {
    const invoice = sites.find(site => site.id === id)?.invoice;
    if (!invoice) return;
    setFacilityId(id);
    setSelectedInvoiceId(invoice.id);
  };

  return <section aria-labelledby="facility-comparison">
    <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
      <div><h2 id="facility-comparison" className="font-headline text-xl font-semibold">Tesis karşılaştırması</h2>
        {month !== null && <p className="mt-1 text-sm text-on-surface-variant">{period} · Aynı fatura ayı</p>}</div>
      {peers.length >= 2 && month !== null && <div className="flex flex-wrap gap-2">
        {view === 'chart' && <div role="group" aria-label="Karşılaştırma birimi" className="flex rounded-lg bg-surface-container-low p-1">
          <button type="button" className={viewButton} aria-pressed={unit === 'TL'} onClick={() => setUnit('TL')}>TL</button>
          <button type="button" className={viewButton} aria-pressed={unit === 'kWh'} onClick={() => setUnit('kWh')}>kWh</button>
        </div>}
        <div role="group" aria-label="Tesis karşılaştırma görünümü" className="flex rounded-lg bg-surface-container-low p-1">
          <button type="button" className={viewButton} aria-pressed={view === 'chart'} onClick={() => setView('chart')}>Grafik</button>
          <button type="button" className={viewButton} aria-pressed={view === 'table'} onClick={() => setView('table')}>Tablo</button>
        </div>
      </div>}
    </div>
    {peers.length < 2 ? <p className="text-sm text-on-surface-variant">Karşılaştırma için en az iki tesis gerekli.</p>
      : month === null ? <p className="text-sm text-on-surface-variant">Ortak dönemi görmek için tarihli bir fatura seç.</p>
        : view === 'chart' ? <>
          <DashboardBarChart rows={rows} selectedId={facilityId} unit={unit} primary={unit === 'TL' ? 'Toplam fatura' : 'Toplam tüketim'}
            secondary={unit === 'TL' ? 'Reaktif bedel' : undefined} missing="Fatura yok" onSelect={selectSite} />
          {absent.length > 0 && <p className="mt-2 text-sm text-on-surface-variant">Fatura yok · {absent.join(', ')}</p>}
        </> : <div className="overflow-x-auto rounded-lg border border-outline-variant focus-visible:outline-2 focus-visible:outline-primary" tabIndex={0} role="region" aria-label="Tesis karşılaştırma tablosu">
          <table className="w-full min-w-[520px] text-left text-sm tabular-nums">
            <thead className="bg-surface-container-low text-xs text-on-surface-variant"><tr>
              {['Tesis', 'Toplam fatura', 'Tüketim', 'Reaktif bedel'].map(text => <th scope="col" key={text} className="p-3">{text}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-outline-variant">{sites.map(({ id, name, invoice }) => <tr key={id}>
              <th scope="row" className="p-2">{invoice ? <button type="button" aria-current={id === facilityId ? 'true' : undefined}
                className="min-h-10 px-1 text-left text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                onClick={() => selectSite(id)}>{name}</button> : name}</th>
              {invoice ? <><td className="p-3">{chartNumber(invoice.totalAmount)} TL</td><td className="p-3">{chartNumber(invoice.totalKwh)} kWh</td>
                <td className="p-3">{chartNumber(invoice.reactiveFee)} TL</td></>
                : <td colSpan={3} className="p-3 text-on-surface-variant">Fatura yok</td>}
            </tr>)}</tbody>
          </table>
        </div>}
  </section>;
}
