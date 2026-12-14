import type { ReactNode } from 'react';
import { Button } from './Button';
import { Modal } from './Modal';

export interface ConfirmationDialogProps {
  open: boolean;
  title?: string;
  /** Token price — pass 0 for non-purchase confirmations. */
  price?: number;
  balance?: number;
  loading?: boolean;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  /**
   * Optional extra body. When provided, the purchase breakdown is hidden and
   * the dialog becomes a generic confirmation with custom content.
   */
  children?: ReactNode;
}

export function ConfirmationDialog({
  open,
  title = 'Confirm purchase',
  price,
  balance,
  loading,
  confirmLabel = 'Confirm',
  onConfirm,
  onCancel,
  children,
}: ConfirmationDialogProps) {
  const afterBalance = (balance ?? 0) - (price ?? 0);
  const insufficient = afterBalance < 0;
  const generic = Boolean(children);
  return (
    <Modal open={open} onClose={onCancel} title={title}>
      {generic ? (
        <div className="fl-stack">
          {children}
          <div className="fl-row" style={{ justifyContent: 'flex-end', gap: 'var(--fl-space-2)' }}>
            <Button variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
            <Button onClick={onConfirm} loading={loading}>
              {confirmLabel}
            </Button>
          </div>
        </div>
      ) : (
        <div className="fl-stack">
          <div className="fl-row" style={{ justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--fl-neutral-500)' }}>Price</span>
            <strong>{(price ?? 0).toLocaleString()} tokens</strong>
          </div>
          <div className="fl-row" style={{ justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--fl-neutral-500)' }}>Current balance</span>
            <strong>{(balance ?? 0).toLocaleString()} tokens</strong>
          </div>
          <div className="fl-row" style={{ justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--fl-neutral-500)' }}>Balance after</span>
            <strong style={{ color: insufficient ? 'var(--fl-danger-500)' : 'var(--fl-neutral-900)' }}>
              {afterBalance.toLocaleString()} tokens
            </strong>
          </div>
          {insufficient ? (
            <span className="fl-error">Insufficient balance — top up your tokens first.</span>
          ) : null}
          <div className="fl-row" style={{ justifyContent: 'flex-end', gap: 'var(--fl-space-2)' }}>
            <Button variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
            <Button onClick={onConfirm} disabled={insufficient} loading={loading}>
              {confirmLabel}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
