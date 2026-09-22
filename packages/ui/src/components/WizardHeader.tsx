export interface WizardStep {
  /** 1-based step position. */
  step: number;
  label: string;
}

export interface WizardHeaderProps {
  steps: string[];
  /** 1-based index of the active step. */
  current: number;
  /** Marks steps < current as completed (checkmark). */
  checkmark?: boolean;
}

export function WizardHeader({ steps, current, checkmark = true }: WizardHeaderProps) {
  return (
    <nav className="fl-wizard-header" aria-label="Progress">
      {steps.map((label, i) => {
        const position = i + 1;
        const state = position < current ? 'done' : position === current ? 'active' : 'idle';
        return (
          <div key={label} className={`fl-wizard-step fl-wizard-step--${state}`} aria-current={state === 'active' ? 'step' : undefined}>
            <span className="fl-wizard-step__check">
              {state === 'done' && checkmark ? '✓' : position}
            </span>
            <span className="fl-wizard-step__label">{label}</span>
          </div>
        );
      })}
    </nav>
  );
}
