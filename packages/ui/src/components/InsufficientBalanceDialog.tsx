import { Button } from './Button';
import { Modal } from './Modal';

export interface InsufficientBalanceDialogProps {
  open: boolean;
  price: number;
  balance: number;
  onAddBalance: () => void;
  onClose: () => void;
}

export function InsufficientBalanceDialog({
  open,
  price,
  balance,
  onAddBalance,
  onClose,
}: InsufficientBalanceDialogProps) {
  const shortfall = Math.max(0, price - balance);
  return (
    <Modal open={open} onClose={onClose} title="Insufficient balance">
      <div className="fl-stack">
        <p className="fl-hint">
          You need <strong>{price.toLocaleString()} tokens</strong> but have {balance.toLocaleString()}.
          Add {shortfall.toLocaleString()} more tokens to continue.
        </p>
        <div className="fl-row" style={{ justifyContent: 'flex-end', gap: 'var(--fl-space-2)' }}>
          <Button variant="secondary" onClick={onClose}>
            Not now
          </Button>
          <Button onClick={onAddBalance}>Add wallet balance</Button>
        </div>
      </div>
    </Modal>
  );
}
