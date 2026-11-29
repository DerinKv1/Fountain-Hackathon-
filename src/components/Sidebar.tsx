import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bot,
  Calendar,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Settings,
  X,
} from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import { NavTab } from '../types/voltshield';
import { BrandLogo } from './BrandLogo';
import { useAssistantUi } from './assistant/AssistantUiContext';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'genel', label: 'Genel Bakış', icon: LayoutDashboard },
  { id: 'bugun', label: 'Enerji Panosu', icon: Calendar },
  { id: 'analiz', label: 'Analiz & Trendler', icon: BarChart3 },
  { id: 'kayip', label: 'Kayıp Kaynakları', icon: AlertTriangle },
  { id: 'gorevler', label: 'Görevler', icon: ClipboardList },
  { id: 'raporlar', label: 'Raporlar', icon: FileText },
  { id: 'ayarlar', label: 'Ayarlar', icon: Settings },
];

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const { activeTab, setActiveTab } = useVoltShield();
  const { openAssistant } = useAssistantUi();

  const handleSelect = (tab: NavTab) => {
    setActiveTab(tab);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full">
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between gap-1 pt-1">
          <BrandLogo className="h-auto w-[156px] md:w-full" />
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Menüyü kapat"
            className="md:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg text-on-surface-variant hover:bg-surface-container"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Ana menü" className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg font-label text-[14px] font-semibold text-left transition-colors duration-120 whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-outline-variant pt-3">
          <button
            type="button"
            onClick={() => { openAssistant(); onCloseMobile(); }}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg font-label text-[14px] font-semibold text-left text-on-primary-container bg-primary-container hover:bg-primary/15 cursor-pointer"
          >
            <Bot className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>VoltShield Asistanı</span>
          </button>
        </div>
      </div>

    </div>
  );

  return (
    <>
      <aside className="hidden md:flex w-60 shrink-0 min-h-screen bg-surface-container-low border-r border-outline-variant flex-col justify-between p-4 sticky top-0 self-start">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Gezinme menüsü"
        >
          <div
            className="fixed inset-0 bg-secondary/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 max-w-[80vw] min-h-screen bg-surface-container-low border-r border-outline-variant p-4 flex flex-col justify-between">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
