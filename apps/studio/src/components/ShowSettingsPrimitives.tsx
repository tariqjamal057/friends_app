import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, ChevronDown } from 'lucide-react';
import { Toggle } from '@friend-live/ui';

/**
 * "Saved just now" is the only feedback these cards give on success — there
 * are no toasts in the settings console, because a creator saving five
 * cards in a row should not be five interruptions. The note appears where
 * they are already looking and fades on its own.
 */
export function useSavedFlash(timeout = 2200) {
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const flash = useCallback(() => {
    setVisible(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setVisible(false), timeout);
  }, [timeout]);
  return { visible, flash };
}

export function SavedNote({ visible }: { visible: boolean }) {
  return (
    <span className="studio-show__saved" hidden={!visible} role="status">
      <CheckCircle2 aria-hidden="true" />
      Saved just now
    </span>
  );
}

/** A settings card. `icon` is a lucide element, rendered in a tinted tile. */
export function Panel({
  title,
  icon,
  tone = 'orchid',
  brand,
  action,
  children,
  iconGradient,
}: {
  title: string;
  icon: ReactNode;
  tone?: 'orchid' | 'amber' | 'sky' | 'emerald' | 'rose' | 'fuchsia' | 'violet' | 'slate';
  /** Tinted panel treatment for the two cards that earn emphasis. */
  brand?: 'brand' | 'amber';
  action?: ReactNode;
  children: ReactNode;
  /**
   * CSS gradient for the icon tile. Cards whose icon carries brand identity
   * (the extension tiles) opt out of the flat tone swatch in favour of this,
   * so the icon appears once, at full size, in the header.
   */
  iconGradient?: string;
}) {
  return (
    <article className={`studio-panel${brand ? ` studio-panel--${brand}` : ''}`}>
      <div className="studio-panel__head studio-panel__head--split">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          {iconGradient ? (
            <span
              className="studio-tile studio-tile--gradient"
              style={{ background: iconGradient }}
              aria-hidden="true"
            >
              {icon}
            </span>
          ) : (
            <span className={`studio-tile studio-tile--${tone}`} aria-hidden="true">
              {icon}
            </span>
          )}
          <h2 className="studio-panel__title">{title}</h2>
        </div>
        {action}
      </div>
      <div className="studio-panel__body">{children}</div>
    </article>
  );
}

/**
 * Collapsible option set. The design uses these to keep long lists (show
 * activities, pricing tiers, preview media) out of the way until wanted.
 */
export function Accordion({
  label,
  children,
  defaultOpen = false,
  icon,
  summary,
}: {
  /** Fallback text when no `summary` is given. */
  label?: string;
  children: ReactNode;
  defaultOpen?: boolean;
  icon?: ReactNode;
  /** The visible row text — usually a live count of what is selected. */
  summary?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <>
      <button
        type="button"
        className="studio-accordion__trigger"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {icon}
        <span>{summary ?? label}</span>
        <ChevronDown className="studio-accordion__chevron" aria-hidden="true" />
      </button>
      <div className="studio-accordion__region" hidden={!open}>
        {children}
      </div>
    </>
  );
}

/** A two-state switch row: a label with its explanation, and a toggle. */
export function SwitchRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="studio-switch-row">
      <div>
        <b>{label}</b>
        {hint ? <span>{hint}</span> : null}
      </div>
      <Toggle checked={checked} onChange={onChange} label={label} />
    </div>
  );
}
