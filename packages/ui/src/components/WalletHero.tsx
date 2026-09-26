import type { ReactNode } from 'react';
import { cn } from '../cn';

export interface WalletHeroStat {
  label: string;
  value: ReactNode;
}

export interface WalletHeroProps {
  balance: number;
  /** Server-supplied rupees-per-token estimate, or 0 when no package is priced. */
  tokenRateInr?: number;
  /** e.g. "last top-up 2 days ago" — omitted while unknown. */
  note?: ReactNode;
  low?: boolean;
  loading?: boolean;
  actions?: ReactNode;
  stats?: WalletHeroStat[];
}

/**
 * The wallet's opening statement: one authoritative balance, its estimated
 * value, and the month at a glance.
 *
 * The surface is the brand texture, which is deliberately fixed across themes
 * (see the `--fl-hero-*` tokens) — the dark theme inverts the brand ramp, so a
 * gradient built from `--fl-brand-*` would render lighter in dark mode and its
 * white text would lose contrast. Everything here is therefore white-on-plum
 * rather than the amber money voice used on flipping surfaces.
 */
export function WalletHero({
  balance,
  tokenRateInr = 0,
  note,
  low = false,
  loading = false,
  actions,
  stats = [],
}: WalletHeroProps) {
  return (
    <section className="fl-wallet-hero">
      <div className="fl-wallet-hero__head">
        <div>
          <p className="fl-eyebrow fl-wallet-hero__eyebrow">Wallet balance</p>
          <div className="fl-wallet-hero__balance">
            <span className="fl-wallet-hero__figure">
              {loading ? '—' : balance.toLocaleString()}
            </span>
            <span className="fl-wallet-hero__unit">tokens</span>
          </div>
          <p className="fl-wallet-hero__note">
            {tokenRateInr > 0 ? (
              <>
                ≈ ₹{(balance * tokenRateInr).toLocaleString(undefined, { maximumFractionDigits: 0 })}{' '}
                estimated value
              </>
            ) : null}
            {tokenRateInr > 0 && note ? ' · ' : null}
            {note}
            {low && !loading ? ' · low balance, top up soon' : null}
          </p>
        </div>
        {actions ? <div className="fl-wallet-hero__actions">{actions}</div> : null}
      </div>

      {stats.length ? (
        <div className="fl-wallet-hero__stats">
          {stats.map((stat) => (
            <div key={stat.label} className="fl-wallet-hero__stat">
              <span className="fl-wallet-hero__stat-label">{stat.label}</span>
              <span className="fl-wallet-hero__stat-value">{stat.value}</span>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export interface StepCardProps {
  /** 1-based position; renders as the filled index circle. */
  step: number;
  title: ReactNode;
  hint?: ReactNode;
  className?: string;
  children?: ReactNode;
}

/** One numbered step of a flow — the index circle is the anchor, not decoration. */
export function StepCard({ step, title, hint, className, children }: StepCardProps) {
  return (
    <section className={cn('fl-step-card', className)}>
      <div className="fl-step-card__head">
        <span className="fl-step-card__index" aria-hidden="true">
          {step}
        </span>
        <h2 className="fl-step-card__title">{title}</h2>
      </div>
      {hint ? <p className="fl-step-card__hint">{hint}</p> : null}
      {children ? <div className="fl-step-card__body">{children}</div> : null}
    </section>
  );
}

export interface StepRailItem {
  title: ReactNode;
  description: ReactNode;
}

export interface StepRailProps {
  items: StepRailItem[];
}

/**
 * A vertical, numbered explainer — used for "how this works" copy where the
 * order is the point. The connector fades down the brand ramp.
 */
export function StepRail({ items }: StepRailProps) {
  return (
    <ol className="fl-step-rail">
      {items.map((item, i) => (
        <li key={i} className="fl-step-rail__item">
          <span className="fl-step-rail__marker">
            <span className="fl-step-card__index" aria-hidden="true">
              {i + 1}
            </span>
            {i < items.length - 1 ? <span className="fl-step-rail__line" aria-hidden="true" /> : null}
          </span>
          <div>
            <p className="fl-step-rail__title">{item.title}</p>
            <p className="fl-step-rail__desc">{item.description}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
