import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  BusinessSettings,
  FindingKey,
  InvoiceRecord,
  NavTab,
  PeriodComparison,
  ReportTemplateKey,
} from '../types/voltshield';
import { comparePeriods } from '../utils/calculations';

export const SAMPLE_INVOICES: InvoiceRecord[] = [
  {
    id: 'sample-ekim-2026',
    period: 'Ekim 2026',
    readingDays: 30,
    totalKwh: 3600,
    totalAmount: 14400,
    reactiveFee: 0,
    isSample: true,
  },
  {
    id: 'sample-kasim-2026',
    period: 'Kasım 2026',
    readingDays: 39,
    totalKwh: 4290,
    totalAmount: 19800,
    reactiveFee: 2400,
    isSample: true,
  },
];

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
  invoices: InvoiceRecord[];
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
  resetToSampleData: () => void;
  navigateToFinding: (key: FindingKey) => void;
  navigateToReport: (template?: ReportTemplateKey, periodId?: string) => void;
}

const VoltShieldContext = createContext<VoltShieldContextValue | null>(null);

const STORAGE_KEY_INVOICES = 'voltshield_user_invoices_v1';
const STORAGE_KEY_SETTINGS = 'voltshield_settings_v1';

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
  const [activeTab, setActiveTab] = useState<NavTab>('bugun');
  const [userInvoices, setUserInvoices] = useState<InvoiceRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_INVOICES);
      return saved ? (JSON.parse(saved) as InvoiceRecord[]) : [];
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
  const [selectedTemplate, setSelectedTemplate] = useState<ReportTemplateKey>(
    settings.defaultTemplate
  );
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const visibleInvoices = useMemo(() => {
    if (!settings.showSampleData) {
      return userInvoices;
    }
    // Merge sample invoices with user invoices; if user entered a period matching a sample period, user's overrides sample
    const userPeriodSet = new Set(
      userInvoices.map((inv) => inv.period.trim().toLowerCase())
    );
    const filteredSamples = SAMPLE_INVOICES.filter(
      (s) => !userPeriodSet.has(s.period.trim().toLowerCase())
    );
    return [...filteredSamples, ...userInvoices];
  }, [settings.showSampleData, userInvoices]);

  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>(
    'sample-kasim-2026'
  );

  // Keep selectedInvoiceId valid when visibleInvoices changes
  useEffect(() => {
    if (visibleInvoices.length === 0) {
      setSelectedInvoiceId('');
      return;
    }
    const exists = visibleInvoices.some((inv) => inv.id === selectedInvoiceId);
    if (!exists) {
      setSelectedInvoiceId(visibleInvoices[visibleInvoices.length - 1].id);
    }
  }, [visibleInvoices, selectedInvoiceId]);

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

  const comparison = useMemo<PeriodComparison | null>(() => {
    if (visibleInvoices.length === 0) return null;
    const currentIndex = visibleInvoices.findIndex(
      (inv) => inv.id === selectedInvoiceId
    );
    const resolvedIndex =
      currentIndex >= 0 ? currentIndex : visibleInvoices.length - 1;
    const current = visibleInvoices[resolvedIndex];
    const previous = resolvedIndex > 0 ? visibleInvoices[resolvedIndex - 1] : null;
    return comparePeriods(current, previous);
  }, [visibleInvoices, selectedInvoiceId]);

  const updateSettings = (next: BusinessSettings) => {
    const normalized: BusinessSettings = {
      ...next,
      businessShortName: extractShortBusiness(next.businessName),
      facilityShortName: extractShortFacility(next.facilityName),
    };
    setSettings(normalized);
    setSelectedTemplate(normalized.defaultTemplate);
  };

  const addOrUpdateInvoice = (input: Omit<InvoiceRecord, 'id' | 'isSample'>) => {
    const normalizedPeriod = input.period.trim();
    const existingIdx = userInvoices.findIndex(
      (inv) => inv.period.trim().toLowerCase() === normalizedPeriod.toLowerCase()
    );
    const newId =
      existingIdx >= 0
        ? userInvoices[existingIdx].id
        : `user-${Date.now()}`;

    const record: InvoiceRecord = {
      id: newId,
      period: normalizedPeriod,
      readingDays: input.readingDays,
      totalKwh: input.totalKwh,
      totalAmount: input.totalAmount,
      reactiveFee: input.reactiveFee,
      isSample: false,
    };

    setUserInvoices((prev) => {
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = record;
        return copy;
      }
      return [...prev, record];
    });
    setSelectedInvoiceId(newId);
    setIsAddModalOpen(false);
  };

  const addOrUpdateInvoices = (inputs: Omit<InvoiceRecord, 'id' | 'isSample'>[]) => {
    if (inputs.length === 0) return;

    const baseTs = Date.now();
    const next = [...userInvoices];
    let lastImportedId = '';

    inputs.forEach((input, idx) => {
      const normalizedPeriod = input.period.trim();
      const existingIdx = next.findIndex(
        (inv) => inv.period.trim().toLowerCase() === normalizedPeriod.toLowerCase()
      );
      const id =
        existingIdx >= 0 ? next[existingIdx].id : `user-${baseTs}-${idx}`;

      const record: InvoiceRecord = {
        id,
        period: normalizedPeriod,
        readingDays: input.readingDays,
        totalKwh: input.totalKwh,
        totalAmount: input.totalAmount,
        reactiveFee: input.reactiveFee,
        isSample: false,
      };

      if (existingIdx >= 0) {
        next[existingIdx] = record;
      } else {
        next.push(record);
      }
      lastImportedId = id;
    });

    setUserInvoices(next);
    if (lastImportedId) {
      setSelectedInvoiceId(lastImportedId);
    }
    setIsAddModalOpen(false);
  };

  const resetToSampleData = () => {
    setUserInvoices([]);
    setSettings((prev) => ({ ...prev, showSampleData: true }));
    setSelectedInvoiceId('sample-kasim-2026');
  };

  const navigateToFinding = (key: FindingKey) => {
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
        invoices: visibleInvoices,
        visibleInvoices,
        selectedInvoiceId,
        setSelectedInvoiceId,
        comparison,
        selectedFinding,
        setSelectedFinding,
        selectedTemplate,
        setSelectedTemplate,
        settings,
        updateSettings,
        isAddModalOpen,
        openAddModal: () => setIsAddModalOpen(true),
        closeAddModal: () => setIsAddModalOpen(false),
        addOrUpdateInvoice,
        addOrUpdateInvoices,
        resetToSampleData,
        navigateToFinding,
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
