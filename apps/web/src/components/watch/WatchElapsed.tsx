import { useEffect, useState } from 'react';

export interface WatchElapsedProps {
  startedAt?: string | null;
  /** Stops the clock once the room ends. */
  live: boolean;
  className?: string;
}

/** "just now" / "42 min ago" / "3 hr ago" — a coarse, re-ticking label. */
function agoLabel(startedAt: string | null | undefined): string {
  if (!startedAt) return 'a moment ago';
  const ms = Date.now() - new Date(startedAt).getTime();
  if (!Number.isFinite(ms) || ms < 0) return 'a moment ago';
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  return `${Math.floor(hours / 24)} days ago`;
}

/**
 * "started 42 min ago" under the creator name. Minute granularity is all a
 * viewer needs, so the interval matches the label instead of animating a
 * clock nobody reads.
 */
export function WatchElapsed({ startedAt, live, className }: WatchElapsedProps) {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, [live]);

  return <span className={className}>started {agoLabel(startedAt)}</span>;
}
