import type { InputHTMLAttributes } from 'react';

export interface CurrencyInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  value: number;
  onChange: (value: number) => void;
  currency: 'tokens' | 'inr';
  label?: string;
  min?: number;
  max?: number;
  disabled?: boolean;
}

export function CurrencyInput({
  value,
  onChange,
  currency,
  label,
  min,
  max,
  disabled,
  ...rest
}: CurrencyInputProps) {
  const symbol = currency === 'inr' ? '₹' : '⛁';
  return (
    <div className="fl-field">
      {label ? <label className="fl-label">{label}</label> : null}
      <div style={{ position: 'relative' }}>
        <span
          style={{
            position: 'absolute',
            left: 12,
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--fl-neutral-500)',
            fontSize: 'var(--fl-font-sm)',
            pointerEvents: 'none',
          }}
        >
          {symbol}
        </span>
        <input
          type="number"
          className="fl-input"
          style={{ paddingLeft: 32 }}
          value={Number.isFinite(value) ? value : 0}
          min={min}
          max={max}
          disabled={disabled}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            onChange(Number.isFinite(parsed) ? parsed : 0);
          }}
          {...rest}
        />
      </div>
    </div>
  );
}
