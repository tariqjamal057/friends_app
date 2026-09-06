import { cn } from '../cn';
import { useTheme } from './ThemeProvider';
import type { ResolvedTheme } from './ThemeProvider';
import type { ThemeMode } from '../tokens';

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
    </svg>
  );
}

function SystemIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

const NEXT_MODE: Record<ThemeMode, ThemeMode> = {
  light: 'dark',
  dark: 'system',
  system: 'light',
};

const LABEL: Record<string, string> = {
  light: 'Light theme',
  dark: 'Dark theme',
  system: 'Follow system theme',
};

function Icon({ resolved }: { resolved: ResolvedTheme }) {
  if (resolved === 'dark') return <MoonIcon />;
  return <SunIcon />;
}

export function ThemeToggle({ className, includeSystem = true }: { className?: string; includeSystem?: boolean }) {
  const { mode, resolvedMode, setMode } = useTheme();
  const nextMode = includeSystem ? NEXT_MODE[mode] : resolvedMode === 'dark' ? 'light' : 'dark';

  return (
    <button
      type="button"
      className={cn('fl-icon-btn', className)}
      onClick={() => setMode(nextMode)}
      aria-label={`Theme: ${LABEL[mode]}. Click to change.`}
      title={LABEL[mode]}
    >
      {mode === 'system' ? <SystemIcon /> : <Icon resolved={resolvedMode} />}
    </button>
  );
}
