import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Button,
  CreatorGoalBar,
  InsufficientBalanceDialog,
  Modal,
  useToast,
} from '@friend-live/ui';
import type { CreatorGoal } from '@friend-live/contracts';
import { ApiClientError } from '@friend-live/contracts/client';
import { goalApi } from '../../api/resources';
import { useWallet } from '../../lib/useWallet';

const PRESETS = [1000, 5000, 10000];
const DEFAULT_AMOUNT = 5000;

/**
 * Back a creator's goal. Works from anywhere — a profile page, a VOD, a live
 * room — because the goal-support endpoint does not need a live room, which is
 * the whole point: people decide to chip in while watching a replay, not only
 * during the show.
 */
export function GoalSupportDialog({
  open,
  onClose,
  creatorId,
  creatorName,
  goal,
  onSupported,
}: {
  open: boolean;
  onClose: () => void;
  creatorId: string;
  creatorName: string;
  goal: CreatorGoal;
  /** Receives the goal as the server now reads it, so the bar updates in place. */
  onSupported: (goal: CreatorGoal) => void;
}) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { balance, refresh } = useWallet({ enabled: open });
  const [amount, setAmount] = useState<number>(DEFAULT_AMOUNT);
  const [sending, setSending] = useState(false);
  const [shortfall, setShortfall] = useState(0);
  const [showShortfall, setShowShortfall] = useState(false);

  const remaining = Math.max(0, goal.target - goal.raised);
  const reached = remaining === 0;

  async function send() {
    if (amount <= 0) return;
    // Caught here as well as server-side so the dialog explains the problem
    // rather than surfacing a raw INSUFFICIENT_BALANCE.
    if (amount > balance) {
      setShortfall(amount);
      setShowShortfall(true);
      return;
    }
    setSending(true);
    try {
      const res = await goalApi.support(creatorId, amount);
      onSupported(res.goal);
      refresh();
      toast(`Sent ${amount.toLocaleString()} tokens to ${creatorName}.`, 'success');
      onClose();
    } catch (e) {
      // A server-side rejection can still land between the balance check and
      // the transfer landing, so re-run the check to report the real cause.
      if (e instanceof ApiClientError && e.code === 'INSUFFICIENT_BALANCE') {
        setShortfall(amount);
        setShowShortfall(true);
      } else {
        toast(e instanceof Error ? e.message : 'Could not send your support.', 'error');
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <Modal open={open} onClose={onClose} title={`Support ${creatorName}'s goal`}>
        <div className="fl-stack">
          <CreatorGoalBar label={goal.label} target={goal.target} raised={goal.raised} />

          {reached ? (
            <p className="fl-hint">This goal is fully funded — thank you.</p>
          ) : (
            <>
              <p className="fl-hint">
                {remaining.toLocaleString()} tokens to go. Your balance is{' '}
                <strong>{balance.toLocaleString()}</strong>.
              </p>
              <div className="fl-row" style={{ gap: 'var(--fl-space-2)', flexWrap: 'wrap' }}>
                {PRESETS.map((preset) => (
                  <Button
                    key={preset}
                    variant={amount === preset ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => setAmount(preset)}
                  >
                    {preset.toLocaleString()}
                  </Button>
                ))}
                <input
                  className="fl-input"
                  style={{ width: '7rem' }}
                  type="number"
                  min={1}
                  step={100}
                  aria-label="Custom token amount"
                  value={amount}
                  onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
            </>
          )}

          <div className="fl-row" style={{ justifyContent: 'flex-end', gap: 'var(--fl-space-2)' }}>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button loading={sending} disabled={reached || amount <= 0} onClick={() => void send()}>
              {reached ? 'Goal reached' : `Send ${amount.toLocaleString()} tokens`}
            </Button>
          </div>
        </div>
      </Modal>

      <InsufficientBalanceDialog
        open={showShortfall}
        price={shortfall}
        balance={balance}
        onAddBalance={() => {
          setShowShortfall(false);
          onClose();
          navigate('/wallet');
        }}
        onClose={() => setShowShortfall(false)}
      />
    </>
  );
}