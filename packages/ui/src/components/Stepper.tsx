export interface StepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  label?: string;
}

export function Stepper({ value, onChange, min = 0, max = 100000, step = 1, disabled, label }: StepperProps) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <div className="fl-field">
      {label ? <label className="fl-label">{label}</label> : null}
      <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
        <button
          type="button"
          className="fl-button fl-button--secondary fl-button--sm"
          disabled={disabled || value <= min}
          onClick={() => onChange(clamp(value - step))}
          aria-label="Decrease"
        >
          −
        </button>
        <span style={{ minWidth: 48, textAlign: 'center', fontWeight: 600 }}>{value}</span>
        <button
          type="button"
          className="fl-button fl-button--secondary fl-button--sm"
          disabled={disabled || value >= max}
          onClick={() => onChange(clamp(value + step))}
          aria-label="Increase"
        >
          +
        </button>
      </div>
    </div>
  );
}
