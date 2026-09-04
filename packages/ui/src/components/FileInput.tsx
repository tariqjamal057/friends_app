import { useRef, type InputHTMLAttributes } from 'react';
import { cn } from '../cn';

export interface FileInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  label?: string;
  hint?: string;
  error?: string;
  onFiles: (files: FileList) => void;
}

export function FileInput({
  label,
  hint,
  error,
  onFiles,
  id,
  className,
  ...rest
}: FileInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = id ?? (label ? `fl-file-${label.replace(/\s+/g, '-').toLowerCase()}` : undefined);

  return (
    <div className="fl-field">
      {label ? (
        <label className="fl-label" htmlFor={inputId}>
          {label}
        </label>
      ) : null}
      <button
        type="button"
        className={cn('fl-fileinput', className)}
        onClick={() => inputRef.current?.click()}
        aria-invalid={error ? 'true' : undefined}
        disabled={rest.disabled}
      >
        <span className="fl-fileinput__icon" aria-hidden="true">
          📎
        </span>
        <span className="fl-fileinput__text">Choose file…</span>
      </button>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        className="fl-visually-hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) onFiles(e.target.files);
          e.target.value = '';
        }}
        {...rest}
      />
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
