import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface AuthLayoutProps {
  title: string;
  subtitle?: string;
  brand?: string;
  brandTo?: string;
  /** Replaces the default brand-panel content (desktop only). */
  aside?: ReactNode;
  children: ReactNode;
  /** Content below the form, e.g. "No account? Sign up". */
  footer?: ReactNode;
}

/**
 * Shared split auth layout used by the user, studio and admin apps.
 * Desktop: dark brand panel on the left ("the venue"), form on the right.
 * Mobile: form only.
 */
export function AuthLayout({
  title,
  subtitle,
  brand = 'Friend Live',
  brandTo = '/',
  aside,
  children,
  footer,
}: AuthLayoutProps) {
  return (
    <div className="fl-auth">
      <div className="fl-auth__panel">
        <Link to={brandTo} className="fl-brand-mark fl-auth__brand">
          {brand}
        </Link>
        {aside ?? (
          <div className="fl-auth__pitch">
            <p className="fl-auth__eyebrow">Live rooms &middot; real people</p>
            <h2 className="fl-auth__headline">Someone&rsquo;s live right&nbsp;now.</h2>
            <p className="fl-auth__tagline">
              Pull up a chair or start your own room — conversation, gaming,
              music and learning, live.
            </p>
          </div>
        )}
        <p className="fl-auth__fineprint">Follow creators you trust &middot; report anything unsafe</p>
      </div>
      <div className="fl-auth__main">
        <div className="fl-auth__card">
          <Link to={brandTo} className="fl-brand-mark fl-auth__brand fl-auth__brand--mobile">
            {brand}
          </Link>
          <h1 className="fl-auth__title">{title}</h1>
          {subtitle ? <p className="fl-auth__subtitle">{subtitle}</p> : null}
          <div className="fl-auth__form fl-stack">{children}</div>
          {footer ? <div className="fl-auth__footer">{footer}</div> : null}
        </div>
      </div>
    </div>
  );
}
