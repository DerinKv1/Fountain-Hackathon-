import { useVoltShield } from '../context/VoltShieldContext';
import { formatIntTR } from '../utils/calculations';
import { parseInvoiceMonth } from '../utils/invoiceHistory';
import { facilityOf } from '../utils/operations';

export function FacilityComparison() {
  const { facilities, companyInvoices, comparison, facilityId, isSampleFacility, setFacilityId, setSelectedInvoiceId } = useVoltShield();
  const peers = facilities.filter(site => Boolean(site.isSample) === isSampleFacility);
  if (peers.length < 2) return null;
  const period = comparison?.current.period;
  const month = period ? parseInvoiceMonth(period) : null;
  return <section aria-labelledby="facility-comparison" className="min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5">
    <h2 id="facility-comparison" className="font-headline text-lg font-semibold">Tesis karşılaştırması</h2>
    {month === null ? <p className="mt-1 text-sm text-on-surface-variant">Ortak dönemi görmek için tarihli bir fatura seç.</p>
      : <div className="mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label="Tesis karşılaştırma tablosu">
        <table className="w-full min-w-[560px] border-collapse text-left text-sm tabular-nums">
          <caption className="mb-2 text-left text-xs text-on-surface-variant">{period} · Aynı fatura ayı</caption>
          <thead className="text-xs text-on-surface-variant"><tr>
            {['Tesis', 'Toplam fatura', 'Tüketim', 'Reaktif bedel'].map(text => <th scope="col" key={text} className="p-2">{text}</th>)}
          </tr></thead>
          <tbody>{peers.map(site => {
            const invoice = companyInvoices.filter(item => facilityOf(item) === site.id && parseInvoiceMonth(item.period) === month).at(-1);
            return <tr key={site.id} className="border-t border-outline-variant">
              <th scope="row" className="p-2">
                <button type="button" aria-current={site.id === facilityId ? 'true' : undefined}
                  className="min-h-10 text-left font-semibold text-primary hover:underline"
                  onClick={() => { setFacilityId(site.id); if (invoice) setSelectedInvoiceId(invoice.id); }}>{site.name}</button>
              </th>
              {invoice ? <><td className="p-2">{formatIntTR(invoice.totalAmount)} TL</td><td className="p-2">{formatIntTR(invoice.totalKwh)} kWh</td>
                <td className="p-2">{formatIntTR(invoice.reactiveFee)} TL</td></>
                : <td colSpan={3} className="p-2 text-on-surface-variant">Bu ay için fatura yok.</td>}
            </tr>;
          })}</tbody>
        </table>
      </div>}
  </section>;
}
