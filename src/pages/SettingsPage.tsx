import React, { useState } from 'react';
import {
  Download,
  Moon,
  Plus,
  RotateCcw,
  Save,
  ShieldAlert,
  Sun,
  Upload,
} from 'lucide-react';
import { BrandLogo } from '../components/ui/BrandLogo';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DisclaimerBar,
  Field,
  Input,
  PageHeader,
  Select,
} from '../components/ui/Primitives';
import { ROLE_LIST, canAccess } from '../domain/permissions';
import { usePaintMixStore } from '../store/usePaintMixStore';
import type { ModuleKey } from '../types/domain';
import { exportToJson } from '../utils/exporters';

const MATRIX_MODULES: { key: ModuleKey; label: string }[] = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'catalogue', label: 'Colour Catalogue' },
  { key: 'formulas', label: 'Formula Records' },
  { key: 'tint_desk', label: 'Tint Job Desk' },
  { key: 'stock', label: 'Stock & Purchases' },
  { key: 'contractors', label: 'Contractors & Orders' },
  { key: 'billing', label: 'Billing & Invoices' },
  { key: 'reports', label: 'Reports' },
  { key: 'communications', label: 'Communications' },
  { key: 'settings', label: 'Settings' },
];

export function SettingsPage() {
  const { db, updateSettings, saveBranch, restoreBackup, resetDemoData, addToast } = usePaintMixStore();
  const [tab, setTab] = useState<'profile' | 'branches' | 'roles' | 'backup' | 'audit'>('profile');
  const [profile, setProfile] = useState({ ...db.settings });
  const [resetOpen, setResetOpen] = useState(false);

  const [newBranch, setNewBranch] = useState({
    code: '',
    name: '',
    city: '',
    addressLabel: '',
    managerAlias: '',
    phonePlaceholder: '0000-0000',
    active: true,
  });

  const handleRestoreFile = async (file?: File) => {
    if (!file) return;
    const text = await file.text();
    const res = restoreBackup(text);
    if (!res.ok) addToast('Restore failed safely', res.error, 'error');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings, Roles & Data Management"
        subtitle="Configure brand profile, branches, demo permissions matrix, local backup/restore, and audit log"
      />

      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'profile', label: 'Company & Policies' },
          { id: 'branches', label: 'Branches / Sites' },
          { id: 'roles', label: 'Demo Roles & RBAC' },
          { id: 'backup', label: 'Backup / Reset' },
          { id: 'audit', label: `Audit Log (${db.auditLogs.length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
              tab === t.id
                ? 'bg-brand-700 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <Card className="p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
            <BrandLogo />
            <div className="flex items-center gap-2">
              <Button
                variant={profile.theme === 'light' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setProfile({ ...profile, theme: 'light' })}
              >
                <Sun className="w-3.5 h-3.5" /> Light
              </Button>
              <Button
                variant={profile.theme === 'dark' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setProfile({ ...profile, theme: 'dark' })}
              >
                <Moon className="w-3.5 h-3.5" /> Dark
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Company / Dealer Name (shown on printouts)">
              <Input value={profile.companyName} onChange={(e) => setProfile({ ...profile, companyName: e.target.value })} />
            </Field>
            <Field label="GSTIN Placeholder (Demo Only)">
              <Input value={profile.gstinPlaceholder} onChange={(e) => setProfile({ ...profile, gstinPlaceholder: e.target.value })} />
            </Field>
            <Field label="Address Label">
              <Input value={profile.addressLabel} onChange={(e) => setProfile({ ...profile, addressLabel: e.target.value })} />
            </Field>
            <Field label="Working Hours">
              <Input value={profile.workingHoursLabel} onChange={(e) => setProfile({ ...profile, workingHoursLabel: e.target.value })} />
            </Field>
            <Field label="Default Tax Label">
              <Input value={profile.defaultTaxLabel} onChange={(e) => setProfile({ ...profile, defaultTaxLabel: e.target.value })} />
            </Field>
            <Field label="Default Tax Rate (%) — user-configured">
              <Input type="number" min="0" max="50" value={profile.defaultTaxRatePercent} onChange={(e) => setProfile({ ...profile, defaultTaxRatePercent: Number(e.target.value) })} />
            </Field>
            <Field label="Currency Symbol">
              <Select value={profile.currencySymbol} onChange={(e) => setProfile({ ...profile, currencySymbol: e.target.value })}>
                <option value="₹">₹ (INR)</option>
                <option value="$">$ (USD)</option>
                <option value="€">€ (EUR)</option>
              </Select>
            </Field>
            <Field label="Low Stock Alert Threshold (packs)">
              <Input type="number" min="1" value={profile.lowStockThreshold} onChange={(e) => setProfile({ ...profile, lowStockThreshold: Math.max(1, Number(e.target.value)) })} />
            </Field>
          </div>

          <div className="flex justify-end">
            <Button onClick={() => updateSettings(profile)}>
              <Save className="w-4 h-4" /> Save Local Settings
            </Button>
          </div>
        </Card>
      )}

      {tab === 'branches' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {db.branches.map((b) => (
              <Card key={b.id} className="p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-brand-700 dark:text-brand-400">{b.code}</span>
                  <Badge tone={b.active ? 'emerald' : 'neutral'}>{b.active ? 'Active' : 'Inactive'}</Badge>
                </div>
                <div className="text-sm font-semibold">{b.name}</div>
                <div className="text-xs text-slate-500">{b.city} · Mgr: {b.managerAlias}</div>
                <div className="text-[11px] text-slate-400">{b.addressLabel}</div>
              </Card>
            ))}
          </div>

          <Card className="p-4 space-y-3">
            <h3 className="text-sm font-semibold">Add New Branch / Site</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input placeholder="Code (e.g. TRY-01)" value={newBranch.code} onChange={(e) => setNewBranch({ ...newBranch, code: e.target.value })} />
              <Input placeholder="Branch Name" value={newBranch.name} onChange={(e) => setNewBranch({ ...newBranch, name: e.target.value })} />
              <Input placeholder="City" value={newBranch.city} onChange={(e) => setNewBranch({ ...newBranch, city: e.target.value })} />
              <Input placeholder="Address Label (Demo)" value={newBranch.addressLabel} onChange={(e) => setNewBranch({ ...newBranch, addressLabel: e.target.value })} />
              <Input placeholder="Manager Alias" value={newBranch.managerAlias} onChange={(e) => setNewBranch({ ...newBranch, managerAlias: e.target.value })} />
              <Button
                onClick={() => {
                  const r = saveBranch(newBranch);
                  if (!r.ok) addToast('Error', r.error, 'error');
                  else {
                    addToast('Branch added', r.data?.code, 'success');
                    setNewBranch({ code: '', name: '', city: '', addressLabel: '', managerAlias: '', phonePlaceholder: '0000-0000', active: true });
                  }
                }}
              >
                <Plus className="w-4 h-4" /> Add Branch
              </Button>
            </div>
          </Card>
        </div>
      )}

      {tab === 'roles' && (
        <div className="space-y-3">
          <DisclaimerBar>
            <ShieldAlert className="w-3.5 h-3.5 inline mr-1.5" />
            <strong>Demo roles — not secure authentication:</strong> Role switching only previews UI permissions inside this standalone frontend demonstration.
          </DisclaimerBar>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Module</th>
                    {ROLE_LIST.map((r) => (
                      <th key={r.id} className="px-2 py-2 font-semibold text-center whitespace-nowrap">{r.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {MATRIX_MODULES.map((m) => (
                    <tr key={m.key}>
                      <td className="px-3 py-2 font-medium">{m.label}</td>
                      {ROLE_LIST.map((r) => {
                        const v = canAccess(r.id, m.key, 'view');
                        const e = canAccess(r.id, m.key, 'edit');
                        const a = canAccess(r.id, m.key, 'approve');
                        return (
                          <td key={r.id} className="px-2 py-2 text-center">
                            {a ? <Badge tone="emerald">Full</Badge> : e ? <Badge tone="indigo">Edit</Badge> : v ? <Badge tone="neutral">View</Badge> : <span className="text-slate-300">—</span>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'backup' && (
        <Card className="p-5 space-y-5">
          <div>
            <h3 className="text-sm font-semibold">Local Data Privacy & Persistence Notice</h3>
            <p className="text-xs text-slate-500 mt-1">
              All data is stored locally in browser <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">localStorage</code>. Schema version: <strong>v{db.schemaVersion}</strong>. Last saved: <strong>{db.lastUpdated.slice(0, 19).replace('T', ' ')}</strong>. Do not enter real personal, financial, or sensitive production credentials.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="text-sm font-semibold">Export JSON Backup</div>
              <p className="text-xs text-slate-500">Download a complete snapshot of all modules, settings, and history.</p>
              <Button size="sm" onClick={() => { exportToJson(`leo-paintmix-backup-${new Date().toISOString().slice(0, 10)}.json`, db); addToast('Backup downloaded', 'Keep this JSON file for local restore.', 'success'); }}>
                <Download className="w-3.5 h-3.5" /> Download JSON
              </Button>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="text-sm font-semibold">Restore JSON Backup</div>
              <p className="text-xs text-slate-500">Validates schema & relationship integrity before overwriting local data.</p>
              <label className="inline-flex items-center gap-2 text-xs font-medium px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                <Upload className="w-3.5 h-3.5" /> Choose Backup File
                <input type="file" accept=".json" className="hidden" onChange={(e) => handleRestoreFile(e.target.files?.[0])} />
              </label>
            </div>

            <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 space-y-2.5">
              <div className="text-sm font-semibold text-rose-800 dark:text-rose-200">Reset Demo Data</div>
              <p className="text-xs text-rose-700/80 dark:text-rose-300/80">Replaces all local edits with the initial fictional dataset.</p>
              <Button variant="danger" size="sm" onClick={() => setResetOpen(true)}>
                <RotateCcw className="w-3.5 h-3.5" /> Reset Demo Data
              </Button>
            </div>
          </div>
        </Card>
      )}

      {tab === 'audit' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Actor / Role</th>
                  <th className="px-4 py-2.5">Module</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Ref</th>
                  <th className="px-4 py-2.5">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {db.auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{log.timestamp.slice(0, 16).replace('T', ' ')}</td>
                    <td className="px-4 py-2">{log.actorAlias} <span className="text-[10px] text-slate-400">({log.role})</span></td>
                    <td className="px-4 py-2 capitalize">{log.module.replace('_', ' ')}</td>
                    <td className="px-4 py-2 font-medium">{log.action}</td>
                    <td className="px-4 py-2 font-mono text-brand-700 dark:text-brand-400">{log.entityRef}</td>
                    <td className="px-4 py-2">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={resetOpen}
        title="Reset all demo data?"
        message="This will erase any custom SKUs, jobs, invoices, and settings saved in this browser and restore the original LEO PaintMix seed dataset."
        confirmLabel="Yes, Reset Data"
        danger
        onCancel={() => setResetOpen(false)}
        onConfirm={() => {
          resetDemoData();
          setResetOpen(false);
        }}
      />
    </div>
  );
}
