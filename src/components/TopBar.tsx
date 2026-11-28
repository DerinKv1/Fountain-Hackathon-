import React from 'react';
import { Factory, Menu, Plus } from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';

interface TopBarProps {
  onOpenMobileMenu: () => void;
}

export function TopBar({ onOpenMobileMenu }: TopBarProps) {
  const { settings, comparison, openAddModal } = useVoltShield();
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

        <div className="flex items-center gap-2 min-w-0">
          <Factory
            className="w-[18px] h-[18px] text-on-surface-variant shrink-0"
            aria-hidden="true"
          />
          <span className="font-label text-[14px] font-semibold text-on-surface truncate">
            {settings.businessShortName} — {settings.facilityShortName}
          </span>
        </div>

        {current && (
          <>
            <span className="hidden sm:inline text-outline-variant" aria-hidden="true">
              |
            </span>
            <div className="flex items-center gap-2">
              <span className="font-body text-[12px] text-on-surface-variant whitespace-nowrap">
                Son incelenen dönem:
              </span>
              <span className="font-mono text-[13px] font-medium text-on-surface tabular-nums whitespace-nowrap">
                {current.period} ({current.readingDays} gün)
              </span>
            </div>
            <span className="font-label text-[12px] font-semibold px-2 py-0.5 rounded-[6px] bg-surface-container text-on-surface-variant border border-outline-variant whitespace-nowrap shrink-0">
              {current.isSample ? 'Örnek veri' : 'Manuel kayıt'}
            </span>
          </>
        )}
      </div>

      <button
        type="button"
        onClick={openAddModal}
        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-on-primary font-label text-[14px] font-semibold hover:bg-on-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-120 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Plus className="w-[18px] h-[18px]" aria-hidden="true" />
        <span>Fatura ekle</span>
      </button>
    </header>
  );
}
