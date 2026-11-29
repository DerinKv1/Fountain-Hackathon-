import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  BusinessSettings,
  ControlAgentId,
  ControlTask,
  ControlTaskActivity,
  ControlTaskStatus,
  ControlTaskStep,
  ExternalEvidenceRecord,
  Facility,
  SavedReport,
  FindingKey,
  InvoiceRecord,
  MachineMeasurementRecord,
  ManagerRun,
  MetricKey,
  NavTab,
  PeriodComparison,
  ReportTemplateKey,
} from '../types/voltshield';
import {
  AddExternalRecordPayload,
  fetchAutonomousState,
  patchServerTask,
  runAutonomousManager,
  saveMachineMeasurement,
  submitExternalRecord,
  triggerMachineLossTask,
} from '../lib/autonomousClient';
import { buildFindings } from '../utils/calculations';
import { SAMPLE_MACHINE_MEASUREMENTS } from '../utils/machineLoss';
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
  managerRun: ManagerRun | null;
  runManager: () => Promise<void>;
  externalRecords: ExternalEvidenceRecord[];
  addExternalRecord: (input: Omit<AddExternalRecordPayload, 'facilityId'>) => Promise<{ resumedCount: number }>;
  machineMeasurements: MachineMeasurementRecord[];
  addMachineMeasurement: (input: {
    machineId: string;
    machineName: string;
    period: string;
    operatingCondition: string;
    measuredPowerW?: number | null;
    referencePowerW?: number | null;
    operatingHours?: number | null;
    unitCostOverrideTlPerKwh?: number | null;
    isSynthetic?: boolean;
    notes?: string;
  }) => Promise<MachineMeasurementRecord>;
  createMachineLossTask: (
    measurement: MachineMeasurementRecord,
    invoice: InvoiceRecord,
  ) => Promise<{ task: ControlTask; outcome: 'created' | 'refreshed' | 'unchanged' }>;
  openTaskById: (taskId: string) => void;
  consumeFocusedTaskId: () => string | null;
  refreshAutonomousState: () => Promise<void>;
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
  const [activeTab, setActiveTabState] = useState<NavTab>(() => {
    try {
      const saved = sessionStorage.getItem('voltshield_active_tab');
      if (saved && ['genel', 'bugun', 'analiz', 'kayip', 'gorevler', 'raporlar', 'asistan', 'ayarlar'].includes(saved)) {
        return saved as NavTab;
      }
    } catch { /* ignore */ }
    return 'genel';
  });
  const setActiveTab = useCallback((tab: NavTab) => {
    setActiveTabState(tab);
    try { sessionStorage.setItem('voltshield_active_tab', tab); } catch { /* ignore */ }
  }, []);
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
  const [serverTasks, setServerTasks] = useState<ControlTask[]>([]);
  const [serverRuns, setServerRuns] = useState<ManagerRun[]>([]);
  const [externalRecords, setExternalRecords] = useState<ExternalEvidenceRecord[]>([]);
  const [serverMachineMeasurements, setServerMachineMeasurements] = useState<MachineMeasurementRecord[]>([]);
  const focusedTaskRef = useRef<string | null>(null);
  const [managerSessions, setManagerSessions] = useState(new Map<string, ManagerRun>());
  const runningFacilities = useRef(new Set<string>());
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

  const refreshAutonomousState = useCallback(async () => {
    try {
      const data = await fetchAutonomousState(facilityId);
      setServerTasks(data.tasks);
      setServerRuns(data.runs);
      setExternalRecords(data.externalRecords);
      setServerMachineMeasurements(data.machineMeasurements ?? []);
    } catch {
      // Server state fetch failed; keep existing local state
    }
  }, [facilityId]);

  useEffect(() => {
    let active = true;
    fetchAutonomousState(facilityId)
      .then(data => {
        if (!active) return;
        setServerTasks(data.tasks);
        setServerRuns(data.runs);
        setExternalRecords(data.externalRecords);
        setServerMachineMeasurements(data.machineMeasurements ?? []);
      })
      .catch(() => {
        if (!active) return;
        setServerTasks([]);
        setServerRuns([]);
        setExternalRecords([]);
        setServerMachineMeasurements([]);
      });
    return () => { active = false; };
  }, [facilityId]);

  const machineMeasurements = useMemo(() => {
    const byKey = new Map<string, MachineMeasurementRecord>();
    const makeKey = (m: MachineMeasurementRecord) =>
      `${m.facilityId}:${m.periodKey ?? String(invoicePeriodKey(m.period))}:${m.machineId}`;
    for (const m of serverMachineMeasurements) {
      if (m.facilityId === facilityId) byKey.set(makeKey(m), m);
    }
    if (isSampleFacility) {
      for (const m of SAMPLE_MACHINE_MEASUREMENTS) {
        if (m.facilityId === facilityId && !byKey.has(makeKey(m))) {
          byKey.set(makeKey(m), m);
        }
      }
    }
    return [...byKey.values()];
  }, [serverMachineMeasurements, facilityId, isSampleFacility]);

  const tasks = useMemo(() => {
    const byId = new Map<string, ControlTask>();
    for (const task of serverTasks) {
      if (task.facilityId === facilityId) byId.set(task.id, task);
    }
    for (const task of allTasks) {
      if (task.facilityId === facilityId && !byId.has(task.id)) byId.set(task.id, task);
    }
    if (isSampleFacility) {
      for (const task of SAMPLE_TASKS) {
        if (task.facilityId === facilityId && !byId.has(task.id)) byId.set(task.id, task);
      }
    }
    return [...byId.values()];
  }, [serverTasks, allTasks, facilityId, isSampleFacility]);

  const reports = allReports.filter(report => report.facilityId === facilityId);
  if (isSampleFacility) reports.push(...SAMPLE_REPORTS.filter(report => report.facilityId === facilityId));
  const [requestedInvoiceId, setSelectedInvoiceId] = useState('');
  const current = visibleInvoices.find(invoice => invoice.id === requestedInvoiceId) ?? latestInvoice(visibleInvoices);
  const selectedInvoiceId = current?.id ?? '';
  const managerSession = managerSessions.get(facilityId);
  const selectedPeriodKey = current ? String(invoicePeriodKey(current.period)) : null;
  const persistedRun = serverRuns.find(
    item => item.facilityId === facilityId && (item.periodKey ?? String(invoicePeriodKey(item.period))) === selectedPeriodKey,
  ) ?? null;
  const managerRun = managerSession && (managerSession.status === 'running' || String(invoicePeriodKey(managerSession.period)) === selectedPeriodKey)
    ? managerSession
    : persistedRun;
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

  const isServerTask = (id: string) => serverTasks.some(t => t.id === id && t.facilityId === facilityId);

  const syncTaskPatch = (id: string, payload: Parameters<typeof patchServerTask>[1]) => {
    if (!isServerTask(id)) return;
    patchServerTask(id, payload)
      .then(({ task }) => {
        setServerTasks(prev => prev.map(item => (item.id === task.id && item.facilityId === facilityId ? task : item)));
      })
      .catch(() => { /* keep optimistic state if network fails */ });
  };

  const updateTaskStatus: VoltShieldContextValue['updateTaskStatus'] = (id, status) => {
    const entry = taskEntry('Durum güncellendi: ' + taskStatuses[status] + '.');
    editTask(id, task => task.status === status ? task
      : { ...task, status, activity: [...(task.activity ?? []), entry] });
    setServerTasks(prev => prev.map(task => task.id === id && task.facilityId === facilityId && task.status !== status
      ? { ...task, status, activity: [...(task.activity ?? []), entry] } : task));
    syncTaskPatch(id, { facilityId, status });
  };

  const setTaskStep: VoltShieldContextValue['setTaskStep'] = (id, step, checked) => {
    const label = getTaskRoadmap().find(item => item.id === step)?.label;
    const entry = taskEntry((label ?? '') + (checked ? ' adımı tamamlandı.' : ' adımı yeniden açıldı.'));
    const apply = (task: ControlTask) => {
      const steps = task.completedSteps ?? [];
      if (steps.includes(step) === checked) return task;
      const updatedPlan = task.managerPlan ? {
        ...task.managerPlan,
        steps: task.managerPlan.steps.map(s => s.id === step ? { ...s, status: checked ? ('completed' as const) : ('pending' as const) } : s),
      } : task.managerPlan;
      return {
        ...task, completedSteps: checked ? [...steps, step] : steps.filter(item => item !== step),
        status: checked && task.status === 'todo' ? 'doing' : task.status,
        managerPlan: updatedPlan,
        activity: [...(task.activity ?? []), entry],
      };
    };
    editTask(id, apply);
    setServerTasks(prev => prev.map(task => (task.id === id && task.facilityId === facilityId ? apply(task) : task)));
    syncTaskPatch(id, { facilityId, toggleStep: { step, checked } });
  };

  const addTaskNote: VoltShieldContextValue['addTaskNote'] = (id, note) => {
    const text = note.trim().slice(0, 2000);
    if (!text) return;
    const entry = taskEntry(text, 'note');
    editTask(id, task => ({ ...task, activity: [...(task.activity ?? []), entry] }));
    setServerTasks(prev => prev.map(task => (task.id === id && task.facilityId === facilityId
      ? { ...task, activity: [...(task.activity ?? []), entry] } : task)));
    syncTaskPatch(id, { facilityId, note: text });
  };

  const reassignTask: VoltShieldContextValue['reassignTask'] = (id, name, agentId, invoiceId) => {
    const task = tasks.find(item => item.id === id);
    const owner = agentId ? controlAgents[agentId].name : name.trim().slice(0, 100);
    const invoice = visibleInvoices.find(item => item.id === task?.invoiceId)
      ?? visibleInvoices.find(item => item.id === invoiceId);
    if (!task || !owner || (agentId && !invoice)) return false;
    const entry = taskEntry('Sorumlu değişti. Yeni sorumlu ' + owner + '.');
    const apply = (currentTask: ControlTask) => currentTask.owner === owner && currentTask.agentId === agentId && (!invoice || currentTask.invoiceId === invoice.id) ? currentTask : ({
      ...currentTask, owner, agentId,
      invoiceId: invoice?.id ?? currentTask.invoiceId, period: invoice?.period ?? currentTask.period,
      agentResult: invoice && currentTask.invoiceId !== invoice.id ? undefined : currentTask.agentResult,
      agentResultBy: currentTask.agentResult && (!invoice || currentTask.invoiceId === invoice.id) ? currentTask.agentResultBy ?? currentTask.agentId : undefined,
      activity: [...(currentTask.activity ?? []), entry],
    });
    editTask(id, apply);
    setServerTasks(prev => prev.map(item => (item.id === id && item.facilityId === facilityId ? apply(item) : item)));
    syncTaskPatch(id, { facilityId, reassign: { owner, agentId, invoiceId: invoice?.id, period: invoice?.period } });
    return true;
  };

  const runTaskAnalysis: VoltShieldContextValue['runTaskAnalysis'] = id => {
    const task = tasks.find(item => item.id === id);
    const invoice = visibleInvoices.find(item => item.id === task?.invoiceId);
    if (!task?.agentId || !invoice || task.managerPlan) return;
    const baseline = getInvoiceComparison(visibleInvoices, invoice, 'consecutive');
    const agentResult = analyzeControlTask(task.agentId, baseline, visibleInvoices);
    const entry = taskEntry(controlAgents[task.agentId].name + ' yerel analizi tamamladı.');
    editTask(id, currentTask => ({
      ...currentTask, agentResult, agentResultBy: task.agentId,
      status: currentTask.status === 'todo' ? 'doing' : currentTask.status,
      activity: [...(currentTask.activity ?? []), entry],
    }));
  };

  const runManager: VoltShieldContextValue['runManager'] = async () => {
    if (!current || runningFacilities.current.has(facilityId)) return;
    const activeFac = facilityId;
    const period = current.period;
    runningFacilities.current.add(activeFac);
    const setSession = (result: ManagerRun) => {
      setManagerSessions(previous => new Map(previous).set(activeFac, result));
    };
    setSession({
      facilityId: activeFac,
      status: 'running',
      period,
      periodKey: String(invoicePeriodKey(period)),
      taskIds: [],
      createdCount: 0,
      message: 'Yönetici ajan sunucuda çalışıyor: faturalar okunuyor, uzmanlar paralel ve sıralı olarak yürütülüyor…',
    });

    try {
      const response = await runAutonomousManager({
        facilityId: activeFac,
        invoice: current,
        invoices: visibleInvoices,
        machineMeasurements,
      });
      setServerTasks(response.tasks);
      setExternalRecords(response.externalRecords);
      setServerRuns(prev => [
        response.run,
        ...prev.filter(r => !(r.facilityId === activeFac && r.periodKey === response.run.periodKey)),
      ]);
      setSession(response.run);
    } catch {
      setSession({
        facilityId: activeFac,
        status: 'error',
        period,
        periodKey: String(invoicePeriodKey(period)),
        taskIds: [],
        createdCount: 0,
        message: 'Sunucu tarafı yönetici yürütücüsüne erişilemedi. Bağlantıyı kontrol edip yeniden deneyebilirsiniz.',
      });
    } finally {
      runningFacilities.current.delete(activeFac);
    }
  };

  const addExternalRecord: VoltShieldContextValue['addExternalRecord'] = async input => {
    const response = await submitExternalRecord({
      ...input,
      facilityId,
    });
    setServerTasks(response.tasks);
    setExternalRecords(response.externalRecords);
    if (response.run) {
      const updatedRun = response.run;
      setServerRuns(prev => [
        updatedRun,
        ...prev.filter(r => !(r.facilityId === facilityId && r.periodKey === updatedRun.periodKey)),
      ]);
      setManagerSessions(prev => new Map(prev).set(facilityId, updatedRun));
    }
    return { resumedCount: response.resumedTasks.length };
  };

  const addMachineMeasurement: VoltShieldContextValue['addMachineMeasurement'] = async input => {
    const response = await saveMachineMeasurement({
      ...input,
      facilityId,
    });
    setServerMachineMeasurements(response.machineMeasurements);
    return response.measurement;
  };

  const createMachineLossTask: VoltShieldContextValue['createMachineLossTask'] = async (measurement, invoice) => {
    const response = await triggerMachineLossTask({
      facilityId,
      invoice,
      measurement,
    });
    setServerTasks(response.tasks);
    return { task: response.task, outcome: response.outcome };
  };

  const openTaskById = useCallback(
    (taskId: string) => {
      focusedTaskRef.current = taskId;
      setActiveTab('gorevler');
    },
    [setActiveTab],
  );

  const consumeFocusedTaskId = useCallback(() => {
    const id = focusedTaskRef.current;
    focusedTaskRef.current = null;
    return id;
  }, []);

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
        addTask, updateTaskStatus, runTaskAnalysis, managerRun, runManager, externalRecords, addExternalRecord, machineMeasurements, addMachineMeasurement, createMachineLossTask, openTaskById, consumeFocusedTaskId, refreshAutonomousState, setTaskStep, addTaskNote, reassignTask, navigateToTask, taskDraft, setTaskDraft,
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
