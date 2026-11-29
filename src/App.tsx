/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AddInvoiceModal } from './components/AddInvoiceModal';
import { AnalizTrendlerView } from './components/AnalizTrendlerView';
import { AssistantDrawer } from './components/assistant/AssistantDrawer';
import { AssistantFloatingButton } from './components/assistant/AssistantFloatingButton';
import { AssistantUiProvider } from './components/assistant/AssistantUiContext';
import { AyarlarView } from './components/AyarlarView';
import { BugunView } from './components/BugunView';
import { GenelBakisView } from './components/GenelBakisView';
import { GorevlerView } from './components/GorevlerView';
import { KayipKaynaklariView } from './components/KayipKaynaklariView';
import { RaporlarView } from './components/RaporlarView';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { VoltShieldProvider, useVoltShield } from './context/VoltShieldContext';

function VoltShieldShell() {
  const { activeTab, facilityId } = useVoltShield();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-surface text-on-surface font-body">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />

        {activeTab === 'genel' && <GenelBakisView />}
        {activeTab === 'bugun' && <BugunView />}
        {activeTab === 'analiz' && <AnalizTrendlerView />}
        {activeTab === 'kayip' && <KayipKaynaklariView />}
        {activeTab === 'gorevler' && <GorevlerView key={facilityId} />}
        {activeTab === 'raporlar' && <RaporlarView key={facilityId} />}
        {activeTab === 'ayarlar' && <AyarlarView />}
      </div>

      <AddInvoiceModal key={facilityId} />
      <AssistantFloatingButton />
      <AssistantDrawer />
    </div>
  );
}

export default function App() {
  return (
    <VoltShieldProvider>
      <AssistantUiProvider>
        <VoltShieldShell />
      </AssistantUiProvider>
    </VoltShieldProvider>
  );
}
