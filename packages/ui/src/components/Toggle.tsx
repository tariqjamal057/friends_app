import { cn } from '../cn';

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
}

export function Toggle({ checked, onChange, disabled, label }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      style={{
        position: 'relative',
        width: 40,
        height: 22,
        borderRadius: 'var(--fl-radius-full)',
        border: 'none',
        cursor: disabled ? 'not-allowed' : 'pointer',
        background: checked ? 'var(--fl-brand-600)' : 'var(--fl-neutral-300)',
        opacity: disabled ? 0.5 : 1,
        transition: 'background var(--fl-motion-fast)',
      }}
    >
      <span
        className={cn()}
        style={{
          position: 'absolute',
          top: 2,
          left: checked ? 20 : 2,
          width: 18,
          height: 18,
          borderRadius: 'var(--fl-radius-full)',
          background: 'var(--fl-neutral-0)',
          transition: 'left var(--fl-motion-fast)',
        }}
      />
    </button>
  );
}
