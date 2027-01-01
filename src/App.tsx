import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { AppShell } from './components/layout/AppShell';
import { Card } from './components/ui/Primitives';
import { canAccess, getRoleLabel } from './domain/permissions';
import { AssistantPage } from './pages/AssistantPage';
import { BillingPage } from './pages/BillingPage';
import { CataloguePage } from './pages/CataloguePage';
import { CommunicationsPage } from './pages/CommunicationsPage';
import { ContractorsPage } from './pages/ContractorsPage';
import { DashboardPage } from './pages/DashboardPage';
import { FormulasPage } from './pages/FormulasPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { StockPage } from './pages/StockPage';
import { TintDeskPage } from './pages/TintDeskPage';
import { usePaintMixStore } from './store/usePaintMixStore';
import type { ModuleKey } from './types/domain';

function RoleGuard({ module, children }: { module: ModuleKey; children: React.ReactNode }) {
  const role = usePaintMixStore((s) => s.db.settings.activeRole);
  if (!canAccess(role, module, 'view')) {
    return (
      <Card className="p-8 text-center max-w-lg mx-auto mt-10 space-y-2">
        <ShieldAlert className="w-8 h-8 text-amber-500 mx-auto" />
        <h2 className="text-base font-semibold">Module Restricted for Current Demo Role</h2>
        <p className="text-xs text-slate-500">
          Your active demo session (<strong>{getRoleLabel(role)}</strong>) does not have view access to this module. Switch roles in the top bar to preview it (demo roles — not real authentication).
        </p>
      </Card>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<RoleGuard module="dashboard"><DashboardPage /></RoleGuard>} />
          <Route path="/catalogue" element={<RoleGuard module="catalogue"><CataloguePage /></RoleGuard>} />
          <Route path="/formulas" element={<RoleGuard module="formulas"><FormulasPage /></RoleGuard>} />
          <Route path="/tint-desk" element={<RoleGuard module="tint_desk"><TintDeskPage /></RoleGuard>} />
          <Route path="/stock" element={<RoleGuard module="stock"><StockPage /></RoleGuard>} />
          <Route path="/contractors" element={<RoleGuard module="contractors"><ContractorsPage /></RoleGuard>} />
          <Route path="/billing" element={<RoleGuard module="billing"><BillingPage /></RoleGuard>} />
          <Route path="/reports" element={<RoleGuard module="reports"><ReportsPage /></RoleGuard>} />
          <Route path="/assistant" element={<RoleGuard module="assistant"><AssistantPage /></RoleGuard>} />
          <Route path="/communications" element={<RoleGuard module="communications"><CommunicationsPage /></RoleGuard>} />
          <Route path="/settings" element={<RoleGuard module="settings"><SettingsPage /></RoleGuard>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}
