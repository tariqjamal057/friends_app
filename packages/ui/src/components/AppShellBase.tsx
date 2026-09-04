import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { cn } from '../cn';
import { ThemeToggle } from './ThemeToggle';

export interface AppShellNavItem {
  to: string;
  label: string;
}

export interface AppShellBaseProps {
  brand: string;
  brandTo?: string;
  navItems: AppShellNavItem[];
  /**
   * Primary destinations for the mobile bottom tab bar (consumer apps).
   * When provided, the mobile hamburger/drawer is replaced by a fixed
   * tab bar; desktop keeps the top nav. Omit for console-style apps.
   */
  tabItems?: AppShellNavItem[];
  /** Header right slot — shown on desktop, hidden inside the mobile drawer. */
  actions?: ReactNode;
  /** Rendered inside the mobile drawer below the nav links. */
  mobileActions?: ReactNode;
  children: ReactNode;
}

/**
 * Shared responsive application shell used by the user web app, creator
 * studio and admin console. Provides a sticky header with a desktop nav,
 * a hamburger drawer (or bottom tab bar) on small screens and a built-in
 * theme toggle.
 */
export function AppShellBase({
  brand,
  brandTo = '/',
  navItems,
  tabItems,
  actions,
  mobileActions,
  children,
}: AppShellBaseProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  return (
    <div className={cn('fl-app-shell__frame', tabItems && 'fl-app-shell__frame--tabbar')}>
      <header className="fl-app-shell__header">
        <div className="fl-container fl-app-shell__inner">
          <Link to={brandTo} className="fl-brand-mark fl-app-shell__brand">
            {brand}
          </Link>
          <nav className="fl-app-nav" aria-label="Primary">
            {navItems.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.to === '/'}>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="fl-row fl-app-shell__right" style={{ gap: 'var(--fl-space-2)' }}>
            <ThemeToggle />
            {actions}
            {tabItems ? null : (
              <button
                type="button"
                className="fl-app-shell__toggle"
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
              >
                <span />
                <span />
                <span />
              </button>
            )}
          </div>
        </div>

        {menuOpen ? (
          <nav className={cn('fl-app-shell__menu')} aria-label="Mobile">
            {navItems.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.to === '/'}>
                {item.label}
              </NavLink>
            ))}
            {mobileActions ? (
              <>
                <div className="fl-app-shell__menu-divider" />
                {mobileActions}
              </>
            ) : null}
          </nav>
        ) : null}
      </header>
      <main className="fl-app-shell__content">{children}</main>
      {tabItems ? (
        <nav className="fl-tabbar" aria-label="Primary mobile">
          {tabItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className="fl-tabbar__item"
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
