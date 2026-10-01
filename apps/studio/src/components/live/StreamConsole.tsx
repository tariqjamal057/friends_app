import { useEffect, useState } from 'react';
import { useBroadcast, type StreamStats } from '../../broadcast/BroadcastContext';

/** How often the console samples the producer. Fast enough to feel live,
 *  slow enough that a long session does not spin the CPU. */
const SAMPLE_MS = 2000;

type Tone = 'good' | 'warn' | 'neutral';

function row(label: string, value: string, tone: Tone = 'neutral') {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={tone === 'neutral' ? undefined : `is-${tone}`}>{value}</dd>
    </div>
  );
}

/**
 * A metric the browser refused to report. Rendered as an em dash rather than
 * a zero: a missing stat is not the same as a broken stream, and a creator
 * should not chase a problem that isn't there.
 */
function dash(): string {
  return '—';
}

/**
 * Stream health, read live off the producer's WebRTC stats. Every figure
 * here is measured, not decorated — the console exists to tell a creator
 * when to change their camera or move rooms, and a fake number would
 * actively mislead them.
 */
export function StreamConsole({ onSimulateReconnect }: { onSimulateReconnect: () => void }) {
  const { getStreamStats, state } = useBroadcast();
  const [stats, setStats] = useState<StreamStats | null>(null);

  useEffect(() => {
    if (state === 'ended') {
      setStats(null);
      return undefined;
    }
    let cancelled = false;
    const sample = async () => {
      const next = await getStreamStats();
      if (!cancelled) setStats(next);
    };
    void sample();
    const id = setInterval(() => void sample(), SAMPLE_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [getStreamStats, state]);

  // `stats` is null until the first sample lands; every figure below falls
  // back to the em dash rather than a zero.
  const video = stats?.videoKbps ?? null;
  const audio = stats?.audioKbps ?? null;
  const bitrate = video === null ? null : video + (audio ?? 0);
  const resolution = stats?.resolution ?? null;
  const latency = stats?.latencySec ?? null;
  const loss = stats?.packetLossPct ?? null;

  const lossTone: Tone = loss === null ? 'neutral' : loss > 3 ? 'warn' : 'good';
  const latencyTone: Tone = latency === null ? 'neutral' : latency > 0.4 ? 'warn' : 'good';

  return (
    <aside className="studio-deck__console" aria-label="Stream console">
      <h3>Stream console</h3>
      <dl>
        {row('Bitrate', bitrate === null ? dash() : `${bitrate.toLocaleString()} kbps`)}
        {row('Resolution', resolution ?? dash())}
        {row('Latency', latency === null ? dash() : `${latency.toFixed(2)} s`, latencyTone)}
        {row('Dropped frames', loss === null ? dash() : `${loss}%`, lossTone)}
      </dl>
      <button type="button" onClick={onSimulateReconnect}>
        Simulate reconnect
      </button>
    </aside>
  );
}
