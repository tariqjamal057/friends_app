import { useEffect, useId, useRef, useState } from 'react';
import { cn } from '../cn';

export interface DropdownOption {
  value: string;
  label: string;
}

export interface DropdownProps {
  value?: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  error?: string;
  hint?: string;
  disabled?: boolean;
}

export function Dropdown({
  value,
  options,
  onChange,
  placeholder = 'Select…',
  label,
  error,
  hint,
  disabled,
}: DropdownProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listboxId = useId();

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  useEffect(() => {
    if (open && activeIndex >= 0 && listRef.current) {
      const el = listRef.current.children[activeIndex] as HTMLElement | undefined;
      el?.scrollIntoView({ block: 'nearest' });
    }
  }, [open, activeIndex]);

  const openList = () => {
    if (disabled) return;
    const idx = options.findIndex((o) => o.value === value);
    setActiveIndex(idx >= 0 ? idx : 0);
    setOpen(true);
  };

  const commit = (index: number) => {
    const opt = options[index];
    if (opt) onChange(opt.value);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        openList();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0) commit(activeIndex);
    }
  };

  return (
    <div className="fl-field" ref={rootRef}>
      {label ? <span className="fl-label">{label}</span> : null}
      <div className={cn('fl-dropdown', disabled && 'fl-dropdown--disabled')} onKeyDown={onKeyDown}>
        <button
          type="button"
          className="fl-input fl-dropdown__trigger"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-invalid={error ? 'true' : undefined}
          disabled={disabled}
          onClick={() => (open ? setOpen(false) : openList())}
        >
          <span className={cn(!selected && 'fl-dropdown__placeholder')}>
            {selected?.label ?? placeholder}
          </span>
          <span className="fl-dropdown__caret" aria-hidden="true">
            ▾
          </span>
        </button>
        {open ? (
          <ul className="fl-dropdown__menu" role="listbox" id={listboxId} ref={listRef}>
            {options.map((o, i) => (
              <li
                key={o.value}
                role="option"
                aria-selected={o.value === value}
                className={cn(
                  'fl-dropdown__item',
                  i === activeIndex && 'fl-dropdown__item--active',
                  o.value === value && 'fl-dropdown__item--selected',
                )}
                onMouseEnter={() => setActiveIndex(i)}
                onClick={() => commit(i)}
              >
                {o.label}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {error ? (
        <span className="fl-error" role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="fl-hint">{hint}</span>
      ) : null}
    </div>
  );
}
