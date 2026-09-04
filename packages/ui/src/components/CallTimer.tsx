import { useEffect, useState } from 'react';

export interface CallTimerProps {
  startedAt: string | null;
  ratePerMinTokens: number;
  totalTokens: number;
}

function formatDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function CallTimer({ startedAt, ratePerMinTokens, totalTokens }: CallTimerProps) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const elapsedSec = startedAt ? Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000)) : 0;
  const liveUsage = Math.ceil(elapsedSec / 60) * ratePerMinTokens;

  return (
    <div
      className="fl-card"
      style={{
        padding: 'var(--fl-space-3)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--fl-space-4)',
        background: 'var(--fl-neutral-900)',
        color: 'var(--fl-neutral-0)',
      }}
    >
      <span className="fl-num" style={{ fontSize: 'var(--fl-font-lg)', fontWeight: 700 }}>
        {formatDuration(elapsedSec)}
      </span>
      <span style={{ fontSize: 'var(--fl-font-sm)', color: 'var(--fl-neutral-300)' }}>
        {ratePerMinTokens} tokens/min
      </span>
      <span className="fl-num" style={{ fontSize: 'var(--fl-font-sm)', color: 'var(--fl-accent-text)' }}>
        {liveUsage.toLocaleString()} tokens
      </span>
      {totalTokens > 0 ? (
        <span className="fl-num" style={{ fontSize: 'var(--fl-font-xs)', color: 'var(--fl-neutral-400)' }}>
          (billed {totalTokens.toLocaleString()})
        </span>
      ) : null}
    </div>
  );
}
