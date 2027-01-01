import React, { useMemo, useState } from 'react';
import { Archive, CheckCircle2, Copy, MessageSquare, Plus } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  DisclaimerBar,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Textarea,
  statusTone,
} from '../components/ui/Primitives';
import { canAccess } from '../domain/permissions';
import { usePaintMixStore } from '../store/usePaintMixStore';

export function CommunicationsPage() {
  const { db, saveCommunication, markCommunicationSimulatedSent, toggleArchiveCommunication, addToast } =
    usePaintMixStore();
  const role = db.settings.activeRole;
  const activeBranchId = db.settings.activeBranchId;
  const canCreate = canAccess(role, 'communications', 'create');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    channel: 'WhatsApp Demo' as 'WhatsApp Demo' | 'Local Reminder',
    recipientAlias: 'Pallava Homes (Demo)',
    contactPlaceholder: '90000-10101',
    templateKey: db.settings.notificationTemplates[0]?.key ?? 'tint_ready',
    subject: 'Tint Job Update — Demo Preview',
    message: db.settings.notificationTemplates[0]?.body ?? '',
    relatedRefCode: 'TNT-501',
    branchId: activeBranchId === 'all' ? db.branches[0]?.id ?? 'br_chn' : activeBranchId,
  });

  const drafts = useMemo(() => {
    return db.communications.filter((c) => activeBranchId === 'all' || c.branchId === activeBranchId);
  }, [db.communications, activeBranchId]);

  const applyTemplate = (key: string) => {
    const tpl = db.settings.notificationTemplates.find((t) => t.key === key);
    if (!tpl) return;
    const filled = tpl.body
      .replace('{{recipient}}', form.recipientAlias)
      .replace('{{ref}}', form.relatedRefCode || 'REF-DEMO')
      .replace('{{detail}}', 'Status updated in local desk')
      .replace('{{branch}}', db.branches.find((b) => b.id === form.branchId)?.name ?? 'Branch')
      .replace('{{company}}', db.settings.companyName)
      .replace('{{amount}}', '₹0.00');
    setForm((f) => ({ ...f, templateKey: key, subject: `${tpl.name} (${f.relatedRefCode || 'Demo'})`, message: filled }));
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Local Communications & WhatsApp Demo"
        subtitle="Preview, edit, and copy notification drafts locally — nothing is sent externally"
        actions={
          canCreate && (
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="w-3.5 h-3.5" /> New Draft Preview
            </Button>
          )
        }
      />

      <DisclaimerBar>
        <strong>WhatsApp notification demo:</strong> Drafts are stored strictly inside your browser. Clicking &ldquo;Mark Simulated Sent&rdquo; updates only the local status badge — no WhatsApp API, SMS gateway, or real external message is sent.
      </DisclaimerBar>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {drafts.map((d) => (
          <Card key={d.id} className="p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-semibold text-brand-700 dark:text-brand-400">{d.refCode}</span>
                    <Badge tone={statusTone(d.status)}>{d.status}</Badge>
                    <Badge tone="neutral">{d.channel}</Badge>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-1">{d.subject}</h3>
                  <div className="text-xs text-slate-500">To: {d.recipientAlias} ({d.contactPlaceholder})</div>
                </div>
                <MessageSquare className="w-4 h-4 text-slate-400 shrink-0" />
              </div>

              <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/50 p-3 text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                {d.message}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  navigator.clipboard?.writeText(d.message).catch(() => undefined);
                  addToast('Copied draft', 'Message text copied to clipboard.', 'success');
                }}
              >
                <Copy className="w-3.5 h-3.5" /> Copy Text
              </Button>
              {d.status === 'Draft' && (
                <Button
                  size="sm"
                  onClick={() => {
                    markCommunicationSimulatedSent(d.id);
                    addToast('Simulated status updated', 'Marked as Simulated Sent locally (no external delivery).', 'info');
                  }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Mark Simulated Sent
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => toggleArchiveCommunication(d.id)}
              >
                <Archive className="w-3.5 h-3.5" /> {d.status === 'Archived' ? 'Restore' : 'Archive'}
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Notification Draft Preview"
        subtitle="Fictional recipient aliases and placeholder contact labels only."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button
              onClick={() => {
                saveCommunication({ ...form, status: 'Draft' });
                addToast('Draft saved locally', form.subject, 'success');
                setModalOpen(false);
              }}
            >
              Save Draft
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Channel">
              <Select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value as typeof form.channel })}>
                <option value="WhatsApp Demo">WhatsApp Demo</option>
                <option value="Local Reminder">Local Reminder</option>
              </Select>
            </Field>
            <Field label="Template">
              <Select value={form.templateKey} onChange={(e) => applyTemplate(e.target.value)}>
                {db.settings.notificationTemplates.map((t) => (
                  <option key={t.key} value={t.key}>{t.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Recipient Alias" required>
              <Input value={form.recipientAlias} onChange={(e) => setForm({ ...form, recipientAlias: e.target.value })} />
            </Field>
            <Field label="Contact Placeholder">
              <Input value={form.contactPlaceholder} onChange={(e) => setForm({ ...form, contactPlaceholder: e.target.value })} />
            </Field>
            <Field label="Subject" required>
              <Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
            </Field>
            <Field label="Related Ref Code">
              <Input value={form.relatedRefCode} onChange={(e) => setForm({ ...form, relatedRefCode: e.target.value })} />
            </Field>
          </div>
          <Field label="Message Preview" required>
            <Textarea rows={4} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
