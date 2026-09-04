import type { SelectHTMLAttributes } from 'react';
import { cn } from '../cn';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  options: SelectOption[];
  label?: string;
  error?: string;
  hint?: string;
}

export function Select({ options, label, error, hint, id, className, ...rest }: SelectProps) {
  const selectId = id ?? (label ? `fl-select-${label.replace(/\s+/g, '-').toLowerCase()}` : undefined);
  return (
    <div className="fl-field">
      {label ? (
        <label className="fl-label" htmlFor={selectId}>
          {label}
        </label>
      ) : null}
      <select
        id={selectId}
        className={cn('fl-input', className)}
        aria-invalid={error ? 'true' : undefined}
        {...rest}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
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
