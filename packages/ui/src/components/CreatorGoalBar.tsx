import type { ReactNode } from 'react';
import { cn } from '../cn';

export interface CreatorGoalBarProps {
  label: string;
  /** Tokens the creator is aiming for. */
  target: number;
  /** Tokens earned toward the goal so far. */
  raised: number;
  /**
   * Rendered below the figures — the "Support this goal" button on a profile,
   * nothing on a video tile. Kept as a slot so the bar stays presentational and
   * the page keeps ownership of what a click actually does.
   */
  action?: ReactNode;
  /** Heading above the bar, for the standalone card. */
  heading?: ReactNode;
  className?: string;
}

/** 0–100, clamped: a creator who overshoots their target must not overflow. */
export function goalPercent(raised: number, target: number): number {
  if (target <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((raised / target) * 100)));
}

/**
 * A creator's fundraising progress. `raised` arrives already summed from the
 * ledger, so this only has to present it — there is no counter here to fall out
 * of sync with the money.
 */
export function CreatorGoalBar({
  label,
  target,
  raised,
  action,
  heading,
  className,
}: CreatorGoalBarProps) {
  const pct = goalPercent(raised, target);

  return (
    <div className={cn('fl-goal', className)}>
      {heading ? <p className="fl-goal__heading">{heading}</p> : null}
      <p className="fl-goal__label">{label}</p>
      <div
        className="fl-goal__track"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${label} progress`}
      >
        <span className="fl-goal__fill" style={{ width: `${pct}%` }} />
      </div>
      <p className="fl-goal__figures fl-num">
        <b>{raised.toLocaleString()}</b> / {target.toLocaleString()} tokens · {pct}%
      </p>
      {action ? <div className="fl-goal__action">{action}</div> : null}
    </div>
  );
}

export interface CreatorGoalPillProps {
  label: string;
  target: number;
  raised: number;
  className?: string;
}

/**
 * The goal compressed to one line, for overlays that sit on top of media and
 * have no room for a card. Non-interactive on purpose — video tiles are often
 * themselves buttons, and a button inside a button is invalid HTML.
 */
export function CreatorGoalPill({ label, target, raised, className }: CreatorGoalPillProps) {
  const pct = goalPercent(raised, target);
  return (
    <span className={cn('fl-goal-pill', className)}>
      <span className="fl-goal-pill__label">{label}</span>
      <span className="fl-goal-pill__track" aria-hidden="true">
        <span className="fl-goal-pill__fill" style={{ width: `${pct}%` }} />
      </span>
      <span className="fl-goal-pill__pct fl-num">{pct}%</span>
    </span>
  );
}