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

export interface UseWalletOptions {
  /**
   * Skip fetching and socket subscription entirely. The wallet endpoint is
   * JWT-guarded, so a caller mounted on public pages (the app shell header)
   * must opt out or its request would 401 and sign the user out.
   */
  enabled?: boolean;
}

/** Holds the live token balance, updated via the `wallet:balance` socket event. */
export function useWallet({ enabled = true }: UseWalletOptions = {}): WalletState {
  const socket = useSocket();
  const [balance, setBalance] = useState(0);
  const [loading, setLoading] = useState(enabled);
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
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
  }, [nonce, enabled]);

  useEffect(() => {
    if (!enabled) return;
    const handler = ({ balance: next }: { balance: number }) => setBalance(next);
    socket.on('wallet:balance', handler);
    return () => {
      socket.off('wallet:balance', handler);
    };
  }, [socket, enabled]);

  return { balance, loading, low: balance < LOW_BALANCE_THRESHOLD, refresh };
}
