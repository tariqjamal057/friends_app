import type { StepState } from '../../lib/broadcastChecklist';

/**
 * The readiness ring — the one element on the Broadcast Center meant to be
 * remembered, and the only circular progress meter in the studio.
 *
 * Every other progress surface in this app is a linear bar, so the circle is
 * the departure. What keeps it from being decoration is the track: instead of
 * a plain ring, it is divided into one tick per checklist step, and a tick
 * fills as its step is measured complete. The ring is not a scale of
 * "readiness" — it *is* the eleven steps, drawn as a dial. Eleven of them
 * light, you are eleven of eleven ready.
 *
 * Geometry: a 120-unit box with the dial inscribed at r=52 and the sweep
 * animated by `stroke-dashoffset`, rotated -90deg so progress starts at
 * twelve o'clock rather than three.
 */

const VIEW = 120;
const CENTER = VIEW / 2;
const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Half-length of a tick's radial stroke — centred on the dial, not inside it. */
const TICK_HALF = 3.4;

export interface ReadinessRingProps {
  percent: number;
  done: number;
  total: number;
  /** One entry per step, in checklist order. The dial mirrors this array. */
  steps: StepState[];
  loading: boolean;
}

function point(angleDeg: number, radius: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return [CENTER + radius * Math.cos(rad), CENTER + radius * Math.sin(rad)] as const;
}

export function ReadinessRing({ percent, done, total, steps, loading }: ReadinessRingProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const count = Math.max(steps.length, 1);
  // A full ring's offset is zero, so 100% ends exactly on the seam.
  const offset = CIRCUMFERENCE * (1 - clamped / 100);
  const label = loading
    ? 'Working out how ready your broadcast is'
    : `${clamped}% ready — ${done} of ${total} steps complete`;

  return (
    <div
      className="studio-bc-ring"
      role="progressbar"
      aria-valuenow={loading ? undefined : clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <svg viewBox={`0 0 ${VIEW} ${VIEW}`} aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="studio-bc-sweep" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--fl-brand-300)" />
            <stop offset="0.55" stopColor="var(--fl-brand-500)" />
            <stop offset="1" stopColor="var(--fl-accent-400)" />
          </linearGradient>
        </defs>

        {/* The track: one tick per step, unlit while the step is outstanding. */}
        <g className="studio-bc-ring__ticks">
          {steps.map((state, i) => {
            const angle = (360 / count) * i - 90;
            const [x1, y1] = point(angle, RADIUS - TICK_HALF);
            const [x2, y2] = point(angle, RADIUS + TICK_HALF);
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                className={`studio-bc-ring__tick is-${state}`}
              />
            );
          })}
        </g>

        {/* The sweep rides the same circle, so it reads as the arc between
            ticks rather than a second, competing gauge. */}
        <g transform={`rotate(-90 ${CENTER} ${CENTER})`}>
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            className="studio-bc-ring__track"
            strokeWidth={4}
          />
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            className="studio-bc-ring__sweep"
            strokeWidth={6}
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={loading ? CIRCUMFERENCE : offset}
            strokeLinecap="round"
          />
        </g>
      </svg>

      <div className="studio-bc-ring__readout">
        <strong className="studio-bc-ring__percent">{loading ? '—' : `${clamped}%`}</strong>
        <span className="studio-bc-ring__steps">
          <b>{done}</b> / {total} steps
        </span>
      </div>
    </div>
  );
}
