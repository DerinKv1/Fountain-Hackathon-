import React from 'react';
import { Bot, Factory, Menu, Plus } from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';
import { useAssistantUi } from './assistant/AssistantUiContext';
import { SAMPLE_BUSINESS_SHORT_NAME } from '../utils/sampleData';
import { BrandLogo } from './BrandLogo';

interface TopBarProps {
  onOpenMobileMenu: () => void;
}

export function TopBar({ onOpenMobileMenu }: TopBarProps) {
  const { settings, comparison, openAddModal, facilities, facilityId, isSampleFacility, setFacilityId } = useVoltShield();
  const { openAssistant } = useAssistantUi();
  const current = comparison?.current ?? null;

  return (
    <header className="sticky top-0 z-20 bg-surface border-b border-outline-variant px-4 md:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
      <div className="flex flex-wrap items-center gap-3 md:gap-4 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Menüyü aç"
          className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>
        <BrandLogo className="h-auto w-32 md:hidden" />

        <div className="flex items-center gap-2 min-w-0">
          <Factory
            className="w-[18px] h-[18px] text-on-surface-variant shrink-0"
            aria-hidden="true"
          />
          <span className="font-label text-[14px] font-semibold text-on-surface truncate">
            {isSampleFacility ? SAMPLE_BUSINESS_SHORT_NAME : settings.businessShortName}
          </span>
        </div>

        <label className="flex min-w-0 max-w-full items-center gap-2 text-xs font-semibold">
          Tesis
          <select aria-label="Aktif tesis" value={facilityId} onChange={event => setFacilityId(event.target.value)}
            className="min-h-10 min-w-0 max-w-[220px] truncate rounded-lg border border-outline-variant bg-surface-container-lowest px-2 text-sm focus-visible:outline-2 focus-visible:outline-primary">
            {facilities.map(site => <option key={site.id} value={site.id}>{site.name}</option>)}
          </select>
        </label>

        {current && (
          <>
            <span className="hidden sm:inline text-outline-variant" aria-hidden="true">
              |
            </span>
            <div className="flex min-w-0 flex-wrap items-center gap-x-2">
              <span className="font-body text-[12px] text-on-surface-variant whitespace-nowrap">
                Son incelenen dönem:
              </span>
              <span className="font-mono text-[13px] font-medium text-on-surface tabular-nums break-words">
                {current.period} ({current.readingDays} gün)
              </span>
            </div>
          </>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
      <button
        type="button"
        onClick={() => openAssistant()}
        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-primary/30 bg-primary-container text-on-primary-container font-label text-[14px] font-semibold hover:bg-primary/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary whitespace-nowrap cursor-pointer"
      >
        <Bot className="w-[18px] h-[18px]" aria-hidden="true" />
        <span>Asistan</span>
      </button>
      <button
        type="button"
        onClick={openAddModal}
        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-on-primary font-label text-[14px] font-semibold hover:bg-on-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-120 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Plus className="w-[18px] h-[18px]" aria-hidden="true" />
        <span>Fatura ekle</span>
      </button>
      </div>
    </header>
  );
}
