import { useState } from 'react';
import {
  Button,
  ConfirmationDialog,
  Dropdown,
  EmptyState,
  ErrorState,
  Field,
  Input,
  ModerationQueueRow,
  PageHeader,
  Skeleton,
  useToast,
} from '@friend-live/ui';
import type { AdminReportView } from '@friend-live/contracts';
import { adminApi } from '../api/resources';
import { useApi } from '../lib/useApi';

const DURATIONS = [
  { value: '', label: 'Permanent' },
  { value: '3600', label: '1 hour' },
  { value: '86400', label: '1 day' },
  { value: '604800', label: '1 week' },
];

export function ReportsPage() {
  const { toast } = useToast();
  const [status, setStatus] = useState('open');
  const { data, loading, error, refetch } = useApi(() => adminApi.reports(status || undefined), [status]);

  const [selected, setSelected] = useState<AdminReportView | null>(null);
  const [action, setAction] = useState('warn');
  const [durationSec, setDurationSec] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const openFor = (report: AdminReportView) => {
    setSelected(report);
    setAction('warn');
    setDurationSec('');
    setReason('');
  };

  const submitAction = async () => {
    if (!selected || !reason.trim()) return;
    setBusy(true);
    try {
      await adminApi.actionReport(selected.id, {
        action: action as 'warn' | 'mute' | 'ban' | 'block' | 'suspend',
        durationSec: durationSec ? Number(durationSec) : undefined,
        reason: reason.trim(),
      });
      toast('Action applied and user notified.', 'success');
      setSelected(null);
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Action failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const dismiss = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await adminApi.dismissReport(selected.id, reason.trim() || 'No violation found.');
      toast('Report dismissed.', 'success');
      setSelected(null);
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not dismiss.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fl-page fl-page--lg">
      <div className="fl-toolbar">
        <PageHeader title="Moderation queue" subtitle="Review reports and apply actions." />
        <Dropdown
          label="Status"
          value={status}
          options={[
            { value: 'open', label: 'Open' },
            { value: 'in_review', label: 'In review' },
            { value: 'actioned', label: 'Actioned' },
            { value: 'dismissed', label: 'Dismissed' },
          ]}
          onChange={setStatus}
        />
      </div>

      {loading ? (
        <Skeleton height={280} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="Queue is clear" description="No reports with this status." />
      ) : (
        <div className="fl-table-wrap">
          <table className="fl-table">
            <thead>
              <tr>
                <th>Filed</th>
                <th>Reporter</th>
                <th>Target</th>
                <th>Reason</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((r) => (
                <ModerationQueueRow key={r.id} report={r} onOpen={openFor} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(selected)}
        title={`Review report · ${selected?.targetPreview?.title ?? ''}`}
        price={0}
        balance={0}
        confirmLabel={`Apply ${action}`}
        loading={busy}
        onConfirm={() => void submitAction()}
        onCancel={() => setSelected(null)}
      >
        <div className="fl-stack" style={{ textAlign: 'left', marginTop: 'var(--fl-space-3)' }}>
          <p className="fl-muted" style={{ fontSize: 'var(--fl-font-sm)' }}>
            Reason: <code>{selected?.reason}</code>
            {selected?.description ? <> — “{selected.description}”</> : null}
          </p>
          <Field label="Action">
            <select className="fl-input" value={action} onChange={(e) => setAction(e.target.value)}>
              <option value="warn">Warn</option>
              <option value="mute">Mute</option>
              <option value="suspend">Suspend</option>
              <option value="ban">Ban</option>
            </select>
          </Field>
          {action !== 'warn' && action !== 'block' ? (
            <Dropdown label="Duration" value={durationSec} options={DURATIONS} onChange={setDurationSec} />
          ) : null}
          <Input
            label="Reason (shared with the user)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why is this action being taken?"
          />
          {status === 'open' || status === 'in_review' ? (
            <Button variant="ghost" type="button" onClick={() => void dismiss()}>
              No violation — dismiss report
            </Button>
          ) : null}
        </div>
      </ConfirmationDialog>
    </div>
  );
}
