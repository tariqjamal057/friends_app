import { useCallback, useEffect, useState } from 'react';
import { walletApi } from '../api/resources';
import { useSocket } from './useSocket';

const LOW_BALANCE_THRESHOLD = 50;

export interface WalletState {
  balance: number;
  loading: boolean;
  low: boolean;
  refresh: () => void;
}

/** Holds the live token balance, updated via the `wallet:balance` socket event. */
export function useWallet(): WalletState {
  const socket = useSocket();
  const [balance, setBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    walletApi
      .overview()
      .then((data) => {
        if (active) setBalance(data.balance);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [nonce]);

  useEffect(() => {
    const handler = ({ balance: next }: { balance: number }) => setBalance(next);
    socket.on('wallet:balance', handler);
    return () => {
      socket.off('wallet:balance', handler);
    };
  }, [socket]);

  return { balance, loading, low: balance < LOW_BALANCE_THRESHOLD, refresh };
}
