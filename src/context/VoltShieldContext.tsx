import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  BusinessSettings,
  ControlAgentId,
  ControlTask,
  ControlTaskActivity,
  ControlTaskStatus,
  ControlTaskStep,
  Facility,
  SavedReport,
  FindingKey,
  InvoiceRecord,
  MetricKey,
  NavTab,
  PeriodComparison,
  ReportTemplateKey,
} from '../types/voltshield';
import { buildFindings } from '../utils/calculations';
import { facilityOf, getInvoiceComparison, invoicePeriodKey, latestInvoice, orderInvoices, PRIMARY_FACILITY } from '../utils/operations';
import { FIRST_SAMPLE_FACILITY, SAMPLE_FACILITIES, SAMPLE_INVOICES, SAMPLE_REPORTS, SAMPLE_TASKS } from '../utils/sampleData';
import { analyzeControlTask, controlAgents, getTaskRoadmap, taskStatuses } from '../utils/taskAnalysis';

function taskEntry(text: string, kind: ControlTaskActivity['kind'] = 'event'): ControlTaskActivity {
  return { id: crypto.randomUUID(), text, kind, createdAt: new Date().toISOString() };
}

export const DEFAULT_SETTINGS: BusinessSettings = {
  businessName: 'Marmara Kalıp ve Talaşlı İmalat A.Ş.',
  businessShortName: 'Marmara Kalıp A.Ş.',
  facilityName: 'Ana Üretim Tesisi — Bursa OSB',
  facilityShortName: 'Ana Üretim Tesisi',
  comparisonMode: 'consecutive',
  defaultTemplate: 'yonetici',
  showSampleData: true,
};

interface VoltShieldContextValue {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  analysisMetric: MetricKey;
  setAnalysisMetric: (metric: MetricKey) => void;
  invoices: InvoiceRecord[];
  companyInvoices: InvoiceRecord[];
  facilities: Facility[];
  facilityId: string;
  isSampleFacility: boolean;
  setFacilityId: (id: string) => void;
  addFacility: (name: string) => boolean;
  tasks: ControlTask[];
  addTask: (input: { title: string; owner: string; dueDate: string; invoiceId?: string; agentId?: ControlAgentId }) => boolean;
  updateTaskStatus: (id: string, status: ControlTaskStatus) => void;
  runTaskAnalysis: (id: string) => void;
  setTaskStep: (id: string, step: ControlTaskStep, checked: boolean) => void;
  addTaskNote: (id: string, note: string) => void;
  reassignTask: (id: string, owner: string, agentId?: ControlAgentId, invoiceId?: string) => boolean;
  navigateToTask: (finding: FindingKey) => void;
  taskDraft: string;
  setTaskDraft: (title: string) => void;
  reports: SavedReport[];
  saveReport: (input: Omit<SavedReport, 'id' | 'facilityId' | 'createdAt'>) => SavedReport;
  visibleInvoices: InvoiceRecord[];
  selectedInvoiceId: string;
  setSelectedInvoiceId: (id: string) => void;
  comparison: PeriodComparison | null;
  selectedFinding: FindingKey;
  setSelectedFinding: (key: FindingKey) => void;
  selectedTemplate: ReportTemplateKey;
  setSelectedTemplate: (tpl: ReportTemplateKey) => void;
  settings: BusinessSettings;
  updateSettings: (next: BusinessSettings) => void;
  isAddModalOpen: boolean;
  openAddModal: () => void;
  closeAddModal: () => void;
  addOrUpdateInvoice: (input: Omit<InvoiceRecord, 'id' | 'isSample'>) => void;
  addOrUpdateInvoices: (inputs: Omit<InvoiceRecord, 'id' | 'isSample'>[]) => void;
  openSampleData: () => void;
  setSampleDataVisible: (visible: boolean) => void;
  navigateToFinding: (key: FindingKey, options?: { focusDetail?: boolean }) => void;
  takeFindingDetailFocus: () => boolean;
  navigateToReport: (template?: ReportTemplateKey, periodId?: string) => void;
}

const VoltShieldContext = createContext<VoltShieldContextValue | null>(null);

const STORAGE_KEY_INVOICES = 'voltshield_user_invoices_v1';
const STORAGE_KEY_SETTINGS = 'voltshield_settings_v1';

function useStoredList<T>(key: string) {
  const [items, setItems] = useState<T[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(key) ?? '[]');
      return Array.isArray(stored) ? stored : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(items)); } catch { /* storage unavailable */ }
  }, [key, items]);
  return [items, setItems] as const;
}

function extractShortFacility(full: string): string {
  const idx = full.indexOf('—');
  if (idx > 0) return full.slice(0, idx).trim();
  return full.trim() || 'Ana Üretim Tesisi';
}

function extractShortBusiness(full: string): string {
  if (full.includes('Marmara Kalıp ve Talaşlı İmalat A.Ş.')) {
    return 'Marmara Kalıp A.Ş.';
  }
  return full.trim() || 'Marmara Kalıp A.Ş.';
}

export function VoltShieldProvider({ children }: { children: React.ReactNode }) {
  const [activeTab, setActiveTab] = useState<NavTab>('genel');
  const [analysisMetric, setAnalysisMetric] = useState<MetricKey>('tutar');
  const [userInvoices, setUserInvoices] = useState<InvoiceRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_INVOICES);
      const invoices = saved ? JSON.parse(saved) : [];
      return Array.isArray(invoices) ? invoices : [];
    } catch {
      return [];
    }
  });

  const [settings, setSettings] = useState<BusinessSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SETTINGS);
      return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const [selectedFinding, setSelectedFinding] = useState<FindingKey>('reaktif');
  const findingDetailFocus = useRef(false);
  const takeFindingDetailFocus = useCallback(() => {
    const requested = findingDetailFocus.current;
    findingDetailFocus.current = false;
    return requested;
  }, []);
  const [selectedTemplate, setSelectedTemplate] = useState<ReportTemplateKey>(
    settings.defaultTemplate
  );
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const [extraFacilities, setExtraFacilities] = useStoredList<Facility>('voltshield_facilities_v1');
  const [allTasks, setAllTasks] = useStoredList<ControlTask>('voltshield_control_tasks_v1');
  const [allReports, setAllReports] = useStoredList<SavedReport>('voltshield_reports_v1');
  const [activeFacilityId, setActiveFacilityId] = useState(() => {
    const initial = settings.showSampleData && userInvoices.length === 0 ? FIRST_SAMPLE_FACILITY : PRIMARY_FACILITY;
    try { return localStorage.getItem('voltshield_active_facility') ?? initial; }
    catch { return initial; }
  });
  const [taskDraft, setTaskDraft] = useState('');
  const facilities = useMemo(() => [
    { id: PRIMARY_FACILITY, name: settings.facilityName, isSample: false },
    ...extraFacilities,
    ...(settings.showSampleData ? SAMPLE_FACILITIES : []),
  ], [extraFacilities, settings.facilityName, settings.showSampleData]);
  const activeFacility = facilities.find(site => site.id === activeFacilityId) ?? facilities[0];
  const facilityId = activeFacility.id;
  const isSampleFacility = Boolean(activeFacility.isSample);
  const activeSettings = useMemo(() => ({
    ...settings, facilityName: activeFacility.name, facilityShortName: extractShortFacility(activeFacility.name),
  }), [settings, activeFacility.name]);
  const companyInvoices = useMemo(() => {
    const visibleSites = new Set(facilities.map(site => site.id));
    const manual = userInvoices.filter(invoice => visibleSites.has(facilityOf(invoice)));
    const key = (invoice: InvoiceRecord) => `${facilityOf(invoice)}:${invoicePeriodKey(invoice.period)}`;
    const manualKeys = new Set(manual.map(key));
    const samples = settings.showSampleData ? SAMPLE_INVOICES.filter(invoice => !manualKeys.has(key(invoice))) : [];
    return orderInvoices([...samples, ...manual]);
  }, [facilities, settings.showSampleData, userInvoices]);
  const visibleInvoices = useMemo(() => companyInvoices.filter(invoice => facilityOf(invoice) === facilityId), [companyInvoices, facilityId]);
  const tasks = allTasks.filter(task => task.facilityId === facilityId);
  if (isSampleFacility) {
    const savedTaskIds = new Set(tasks.map(task => task.id));
    tasks.push(...SAMPLE_TASKS.filter(task => task.facilityId === facilityId && !savedTaskIds.has(task.id)));
  }
  const reports = allReports.filter(report => report.facilityId === facilityId);
  if (isSampleFacility) reports.push(...SAMPLE_REPORTS.filter(report => report.facilityId === facilityId));
  const [requestedInvoiceId, setSelectedInvoiceId] = useState('');
  const current = visibleInvoices.find(invoice => invoice.id === requestedInvoiceId) ?? latestInvoice(visibleInvoices);
  const selectedInvoiceId = current?.id ?? '';
  const comparison = useMemo<PeriodComparison | null>(() => current
    ? getInvoiceComparison(visibleInvoices, current, settings.comparisonMode)
    : null, [current, visibleInvoices, settings.comparisonMode]);

  const selectFacility = (id: string) => {
    setSelectedInvoiceId('');
    setTaskDraft('');
    setActiveFacilityId(id);
  };
  const setFacilityId = (id: string) => {
    if (facilities.some(site => site.id === id)) selectFacility(id);
  };
  useEffect(() => {
    try { localStorage.setItem('voltshield_active_facility', facilityId); } catch { /* storage unavailable */ }
  }, [facilityId]);

  const addFacility = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed || facilities.some(site => site.name.toLocaleLowerCase('tr') === trimmed.toLocaleLowerCase('tr'))) return false;
    const id = crypto.randomUUID();
    setExtraFacilities(previous => [...previous, { id, name: trimmed }]);
    selectFacility(id);
    return true;
  };

  const addTask: VoltShieldContextValue['addTask'] = input => {
    const title = input.title.trim();
    const owner = input.agentId ? controlAgents[input.agentId].name : input.owner.trim();
    const invoice = visibleInvoices.find(item => item.id === input.invoiceId);
    if (!title || !owner || !input.dueDate || (input.agentId && !invoice)) return false;
    const task: ControlTask = {
      id: crypto.randomUUID(), facilityId, title, owner, dueDate: input.dueDate, status: 'todo',
      agentId: input.agentId,
      invoiceId: invoice?.id,
      period: invoice?.period,
      activity: [taskEntry('Görev ' + owner + ' sorumluluğuna verildi.')],
    };
    setAllTasks(previous => [task, ...previous]);
    setTaskDraft('');
    return true;
  };

  const editTask = (id: string, update: (task: ControlTask) => ControlTask) => {
    const task = tasks.find(item => item.id === id);
    if (!task) return;
    setAllTasks(previous => {
      const existing = previous.findIndex(item => item.id === id && item.facilityId === facilityId);
      const currentTask = previous[existing] ?? task;
      const updated = update(currentTask);
      if (updated === currentTask) return previous;
      return existing < 0 ? [...previous, updated] : previous.map((item, index) => index === existing ? updated : item);
    });
  };

  const updateTaskStatus: VoltShieldContextValue['updateTaskStatus'] = (id, status) => {
    const entry = taskEntry('Durum güncellendi: ' + taskStatuses[status] + '.');
    editTask(id, task => task.status === status ? task
      : { ...task, status, activity: [...(task.activity ?? []), entry] });
  };

  const setTaskStep: VoltShieldContextValue['setTaskStep'] = (id, step, checked) => {
    const label = getTaskRoadmap().find(item => item.id === step)?.label;
    const entry = taskEntry((label ?? '') + (checked ? ' adımı tamamlandı.' : ' adımı yeniden açıldı.'));
    editTask(id, task => {
      const steps = task.completedSteps ?? [];
      if (steps.includes(step) === checked) return task;
      return {
        ...task, completedSteps: checked ? [...steps, step] : steps.filter(item => item !== step),
        status: checked && task.status === 'todo' ? 'doing' : task.status,
        activity: [...(task.activity ?? []), entry],
      };
    });
  };

  const addTaskNote: VoltShieldContextValue['addTaskNote'] = (id, note) => {
    const text = note.trim().slice(0, 2000);
    if (!text) return;
    const entry = taskEntry(text, 'note');
    editTask(id, task => ({ ...task, activity: [...(task.activity ?? []), entry] }));
  };

  const reassignTask: VoltShieldContextValue['reassignTask'] = (id, name, agentId, invoiceId) => {
    const task = tasks.find(item => item.id === id);
    const owner = agentId ? controlAgents[agentId].name : name.trim().slice(0, 100);
    const invoice = visibleInvoices.find(item => item.id === task?.invoiceId)
      ?? visibleInvoices.find(item => item.id === invoiceId);
    if (!task || !owner || (agentId && !invoice)) return false;
    const entry = taskEntry('Sorumlu değişti. Yeni sorumlu ' + owner + '.');
    editTask(id, currentTask => currentTask.owner === owner && currentTask.agentId === agentId && (!invoice || currentTask.invoiceId === invoice.id) ? currentTask : ({
      ...currentTask, owner, agentId,
      invoiceId: invoice?.id ?? currentTask.invoiceId, period: invoice?.period ?? currentTask.period,
      agentResult: invoice && currentTask.invoiceId !== invoice.id ? undefined : currentTask.agentResult,
      agentResultBy: currentTask.agentResult && (!invoice || currentTask.invoiceId === invoice.id) ? currentTask.agentResultBy ?? currentTask.agentId : undefined,
      activity: [...(currentTask.activity ?? []), entry],
    }));
    return true;
  };

  const runTaskAnalysis: VoltShieldContextValue['runTaskAnalysis'] = id => {
    const task = tasks.find(item => item.id === id);
    const invoice = visibleInvoices.find(item => item.id === task?.invoiceId);
    if (!task?.agentId || !invoice) return;
    const baseline = getInvoiceComparison(visibleInvoices, invoice, 'consecutive');
    const agentResult = analyzeControlTask(task.agentId, baseline, visibleInvoices);
    const entry = taskEntry(controlAgents[task.agentId].name + ' yerel analizi tamamladı.');
    editTask(id, currentTask => ({
      ...currentTask, agentResult, agentResultBy: task.agentId,
      status: currentTask.status === 'todo' ? 'doing' : currentTask.status,
      activity: [...(currentTask.activity ?? []), entry],
    }));
  };

  const navigateToTask = (finding: FindingKey) => {
    const title = comparison && buildFindings(comparison).find(item => item.key === finding)?.recommendedAction;
    setTaskDraft(title || '');
    setActiveTab('gorevler');
  };

  const saveReport: VoltShieldContextValue['saveReport'] = input => {
    const report = { ...input, id: crypto.randomUUID(), facilityId, createdAt: new Date().toISOString() };
    setAllReports(previous => [report, ...previous]);
    return report;
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_INVOICES, JSON.stringify(userInvoices));
    } catch {
      // ignore storage errors
    }
  }, [userInvoices]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  const updateSettings = (next: BusinessSettings) => {
    const name = next.facilityName.trim();
    setSettings({
      ...next,
      businessShortName: extractShortBusiness(next.businessName),
      facilityName: facilityId === PRIMARY_FACILITY ? name : settings.facilityName,
      facilityShortName: facilityId === PRIMARY_FACILITY ? extractShortFacility(name) : settings.facilityShortName,
    });
    if (facilityId !== PRIMARY_FACILITY && !isSampleFacility) {
      setExtraFacilities(list => list.map(site => site.id === facilityId ? { ...site, name } : site));
    }
    setSelectedTemplate(next.defaultTemplate);
  };

  const addOrUpdateInvoices: VoltShieldContextValue['addOrUpdateInvoices'] = inputs => {
    if (!inputs.length) return;
    const next = [...userInvoices];
    const activePeriods = new Map<number | string, number>();
    next.forEach((invoice, index) => {
      if (facilityOf(invoice) === facilityId) activePeriods.set(invoicePeriodKey(invoice.period), index);
    });
    const imported: InvoiceRecord[] = [];
    for (const input of inputs) {
      const period = input.period.trim();
      const key = invoicePeriodKey(period);
      const index = activePeriods.get(key);
      const sampleId = isSampleFacility
        ? SAMPLE_INVOICES.find(invoice => invoice.facilityId === facilityId && invoicePeriodKey(invoice.period) === key)?.id
        : undefined;
      const record: InvoiceRecord = {
        ...input, id: index === undefined ? sampleId ?? crypto.randomUUID() : next[index].id, facilityId, period, isSample: false,
      };
      if (index === undefined) {
        activePeriods.set(key, next.length);
        next.push(record);
      } else next[index] = record;
      imported.push(record);
    }
    setUserInvoices(next);
    setSelectedInvoiceId(latestInvoice(orderInvoices(imported))?.id ?? '');
    setIsAddModalOpen(false);
  };
  const addOrUpdateInvoice: VoltShieldContextValue['addOrUpdateInvoice'] = input => addOrUpdateInvoices([input]);

  const setSampleDataVisible = (visible: boolean) => {
    if (!visible && isSampleFacility) selectFacility(PRIMARY_FACILITY);
    setSettings(prev => ({ ...prev, showSampleData: visible }));
  };

  const openSampleData = () => {
    setSettings(prev => ({ ...prev, showSampleData: true }));
    selectFacility(FIRST_SAMPLE_FACILITY);
  };

  const navigateToFinding: VoltShieldContextValue['navigateToFinding'] = (key, options) => {
    findingDetailFocus.current = options?.focusDetail ?? false;
    setSelectedFinding(key);
    setActiveTab('kayip');
  };

  const navigateToReport = (template?: ReportTemplateKey, periodId?: string) => {
    if (template) setSelectedTemplate(template);
    if (periodId) setSelectedInvoiceId(periodId);
    setActiveTab('raporlar');
  };

  return (
    <VoltShieldContext.Provider
      value={{
        activeTab,
        setActiveTab,
        analysisMetric,
        setAnalysisMetric,
        invoices: visibleInvoices,
        companyInvoices, facilities, facilityId, isSampleFacility, setFacilityId, addFacility,
        tasks,
        addTask, updateTaskStatus, runTaskAnalysis, setTaskStep, addTaskNote, reassignTask, navigateToTask, taskDraft, setTaskDraft,
        reports, saveReport,
        visibleInvoices,
        selectedInvoiceId,
        setSelectedInvoiceId,
        comparison,
        selectedFinding,
        setSelectedFinding,
        selectedTemplate,
        setSelectedTemplate,
        settings: activeSettings,
        updateSettings,
        isAddModalOpen,
        openAddModal: () => setIsAddModalOpen(true),
        closeAddModal: () => setIsAddModalOpen(false),
        addOrUpdateInvoice,
        addOrUpdateInvoices,
        openSampleData,
        setSampleDataVisible,
        navigateToFinding,
        takeFindingDetailFocus,
        navigateToReport,
      }}
    >
      {children}
    </VoltShieldContext.Provider>
  );
}

export function useVoltShield(): VoltShieldContextValue {
  const ctx = useContext(VoltShieldContext);
  if (!ctx) {
    throw new Error('useVoltShield must be used within VoltShieldProvider');
  }
  return ctx;
}
