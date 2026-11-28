import { useState } from 'react';
import { Bot, CalendarClock, Play } from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import type { ControlAgentId } from '../types/voltshield';
import { getInvoiceComparison, latestInvoice } from '../utils/operations';
import { analyzeControlTask, controlAgents, inspectInvoiceQuality, morningAgents } from '../utils/taskAnalysis';

interface MorningResult {
  ranAt: string;
  period: string;
  invoiceId: string;
  priority: string;
  qualityIssue: boolean;
  outputs: { id: ControlAgentId; text: string }[];
}

const localDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' });
const timestamp = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'medium', timeStyle: 'short' });
const followUpTitle = 'Fatura veri kalitesi bulgularını doğrula';

export function MorningReview() {
  const { facilityId, visibleInvoices, addTask, tasks } = useVoltShield();
  const storageKey = 'voltshield_morning_review_' + facilityId;
  const [result, setResult] = useState<MorningResult | null>(() => {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
      return value?.period && Array.isArray(value.outputs) ? value : null;
    } catch {
      return null;
    }
  });
  const invoice = latestInvoice(visibleInvoices);
  const [notice, setNotice] = useState('');
  const linkedInvoice = result && visibleInvoices.some(item => item.id === result.invoiceId);
  const followUpExists = result && tasks.some(task => task.invoiceId === result.invoiceId && task.title === followUpTitle);

  const run = () => {
    if (!invoice) return;
    const comparison = getInvoiceComparison(visibleInvoices, invoice, 'consecutive');
    const qualityIssue = inspectInvoiceQuality(visibleInvoices).needsReview;
    let priority = 'Olağan takip. Okuma gününü ve günlük tüketimi bir sonraki faturada yeniden karşılaştır.';
    if (qualityIssue) priority = 'Önce fatura verisini doğrula. Kalite bulgularını fatura sorumlusuna ilet.';
    else if (invoice.reactiveFee > 0) priority = 'Reaktif bedeli incele. Sayaç ve kompanzasyon kayıtlarını elektrik bakım ekibine doğrulat.';
    else if ((comparison.amountDiff ?? 0) > 0) priority = 'Fatura artışını incele. Tarife ve dağıtım kalemlerini finans ekibine doğrulat.';
    const next = {
      ranAt: new Date().toISOString(), period: invoice.period, invoiceId: invoice.id, priority, qualityIssue,
      outputs: morningAgents.map(id => ({ id, text: analyzeControlTask(id, comparison, visibleInvoices) })),
    };
    setResult(next);
    setNotice('');
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* storage unavailable */ }
  };

  return <section aria-labelledby="morning-review" className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="flex items-center gap-2 text-sm font-medium text-primary"><CalendarClock size={17} aria-hidden="true" /> 09.00 TSİ · Sabah oturumu</p>
        <h2 id="morning-review" className="mt-1 font-headline text-xl font-semibold">Sabah Enerji Kontrolü</h2>
        <p className="mt-1 flex items-center gap-2 text-sm text-on-surface-variant"><Bot size={17} aria-hidden="true" /> Yönetici Ajanı · 4 uzman ajan</p>
      </div>
      <button type="button" onClick={run} disabled={!invoice}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50">
        <Play size={15} aria-hidden="true" /> {result ? 'Kontrolü yeniden çalıştır' : 'Sabah kontrolünü başlat'}
      </button>
    </div>
    <p className="mt-3 text-sm text-on-surface-variant">
      {invoice ? 'Yönetici Ajanı bu tesiste önce veri kalitesini tarar, ardından uzman bulgularını sıralar. Oturumu düğmeden başlatabilirsin.'
        : 'Kontrolü başlatmak için bu tesise bir fatura ekle.'}
    </p>
    {result && <div className="mt-4 border-t border-outline-variant pt-4">
      <p className="text-xs text-on-surface-variant">Son çalışma · {timestamp.format(new Date(result.ranAt))} TSİ · {result.period}</p>
      <p className="mt-2 rounded-lg bg-primary-container/50 p-3 text-sm" role="status"><strong>Yönetici özeti</strong><br />{result.priority}</p>
      <ol className="mt-3 grid gap-2 sm:grid-cols-2">{result.outputs.map(output => <li key={output.id} className="rounded-lg border border-outline-variant p-3 text-sm">
        <strong>{controlAgents[output.id].name}</strong>
        <p className="mt-1 text-on-surface-variant">{output.text}</p>
      </li>)}</ol>
      {result.qualityIssue && linkedInvoice && <button type="button" disabled={Boolean(followUpExists)} onClick={() => {
        if (followUpExists) return;
        const created = addTask({ title: followUpTitle, owner: 'Fatura sorumlusu', dueDate: localDate.format(new Date()), invoiceId: result.invoiceId });
        if (created) setNotice('Takip görevi Fatura sorumlusuna atandı.');
      }} className="mt-3 min-h-11 rounded-lg border border-outline-variant px-3 text-sm font-semibold text-primary focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50">
        {followUpExists ? 'Takip görevi oluşturuldu' : 'Fatura sorumlusuna görev oluştur'}
      </button>}
      {notice && <p role="status" className="mt-2 text-sm text-success">{notice}</p>}
    </div>}
  </section>;
}
