import { useState, type KeyboardEvent } from 'react';
import { cn } from '../cn';

export interface TagInputProps {
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  label?: string;
  hint?: string;
  error?: string;
  max?: number;
  disabled?: boolean;
}

export function TagInput({
  values,
  onChange,
  placeholder = 'Add and press Enter',
  label,
  hint,
  error,
  max,
  disabled,
}: TagInputProps) {
  const [draft, setDraft] = useState('');

  const addDraft = () => {
    const v = draft.trim().toLowerCase();
    if (!v || disabled) return;
    if (values.includes(v)) {
      setDraft('');
      return;
    }
    if (max !== undefined && values.length >= max) return;
    onChange([...values, v]);
    setDraft('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addDraft();
    } else if (e.key === 'Backspace' && !draft && values.length > 0) {
      onChange(values.slice(0, -1));
    }
  };

  return (
    <div className="fl-field">
      {label ? <span className="fl-label">{label}</span> : null}
      <div className={cn('fl-taginput', disabled && 'fl-taginput--disabled')}>
        {values.map((v) => (
          <span key={v} className="fl-taginput__chip">
            {v}
            {!disabled ? (
              <button
                type="button"
                className="fl-taginput__remove"
                aria-label={`Remove ${v}`}
                onClick={() => onChange(values.filter((t) => t !== v))}
              >
                ✕
              </button>
            ) : null}
          </span>
        ))}
        <input
          className="fl-taginput__input"
          value={draft}
          placeholder={values.length === 0 ? placeholder : ''}
          disabled={disabled || (max !== undefined && values.length >= max)}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={addDraft}
          aria-label={label ?? 'Add tag'}
        />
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
