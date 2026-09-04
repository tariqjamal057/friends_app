import type { InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '../cn';

export interface FieldProps {
  label?: string;
  error?: string;
  hint?: string;
  id?: string;
  children: ReactNode;
}

export function Field({ label, error, hint, id, children }: FieldProps) {
  return (
    <div className="fl-field">
      {label ? (
        <label className="fl-label" htmlFor={id}>
          {label}
        </label>
      ) : null}
      {children}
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

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Input({ label, error, hint, id, className, ...rest }: InputProps) {
  const inputId = id ?? (label ? `fl-input-${label.replace(/\s+/g, '-').toLowerCase()}` : undefined);
  return (
    <Field label={label} error={error} hint={hint} id={inputId}>
      <input
        id={inputId}
        className={cn('fl-input', className)}
        aria-invalid={error ? 'true' : undefined}
        {...rest}
      />
    </Field>
  );
}
