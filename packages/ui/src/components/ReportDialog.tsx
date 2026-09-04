import { useState } from 'react';
import type { ReportTargetType } from '@friend-live/contracts';
import { Button } from './Button';
import { Modal } from './Modal';

export const REPORT_REASONS = [
  { value: 'spam', label: 'Spam or scam' },
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'inappropriate_content', label: 'Inappropriate content' },
  { value: 'hate_speech', label: 'Hate speech' },
  { value: 'impersonation', label: 'Impersonation' },
  { value: 'other', label: 'Something else' },
] as const;

export interface ReportDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: { reason: string; description?: string }) => Promise<void> | void;
  targetType: ReportTargetType;
  targetLabel?: string;
}

export function ReportDialog({ open, onClose, onSubmit, targetType, targetLabel }: ReportDialogProps) {
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const reset = () => {
    setReason('');
    setDescription('');
    setSubmitting(false);
    setDone(false);
    setError('');
  };

  const close = () => {
    onClose();
    setTimeout(reset, 200);
  };

  const submit = async () => {
    if (!reason) {
      setError('Pick a reason so we can route this to the right team.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onSubmit({ reason, description: description.trim() || undefined });
      setDone(true);
    } catch {
      setError('Could not file the report. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={close} title={done ? 'Report received' : `Report ${targetLabel ?? targetType}`}>
      {done ? (
        <div className="fl-stack">
          <p className="fl-report-dialog__success">
            Thanks for helping keep Friend Live safe. Our moderation team will review this and take
            action if needed.
          </p>
          <Button block onClick={close}>
            Done
          </Button>
        </div>
      ) : (
        <form
          className="fl-stack"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <fieldset className="fl-report-dialog__reasons">
            <legend className="fl-label">Why are you reporting this?</legend>
            {REPORT_REASONS.map((r) => (
              <label key={r.value} className="fl-report-dialog__reason">
                <input
                  type="radio"
                  name="report-reason"
                  value={r.value}
                  checked={reason === r.value}
                  onChange={() => setReason(r.value)}
                />
                <span>{r.label}</span>
              </label>
            ))}
          </fieldset>
          <label className="fl-field">
            <span className="fl-label">Additional details (optional)</span>
            <textarea
              className="fl-input"
              rows={3}
              maxLength={500}
              placeholder="Anything that helps our moderators understand the issue."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          {error ? (
            <span className="fl-error" role="alert">
              {error}
            </span>
          ) : null}
          <div className="fl-row fl-row--end">
            <Button variant="ghost" type="button" onClick={close}>
              Cancel
            </Button>
            <Button variant="danger" type="submit" loading={submitting}>
              Submit report
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
