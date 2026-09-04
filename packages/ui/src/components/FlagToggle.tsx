import type { FeatureFlagDto } from '@friend-live/contracts';
import { Toggle } from './Toggle';

export interface FlagToggleProps {
  flag: FeatureFlagDto;
  onToggle: (flag: FeatureFlagDto, next: boolean) => void;
  disabled?: boolean;
}

export function FlagToggle({ flag, onToggle, disabled }: FlagToggleProps) {
  return (
    <div className="fl-flag-toggle">
      <div className="fl-flag-toggle__meta">
        <code className="fl-flag-toggle__key">{flag.key}</code>
        {flag.description ? <p className="fl-flag-toggle__desc">{flag.description}</p> : null}
        {flag.roles.length > 0 ? (
          <p className="fl-flag-toggle__roles">Roles: {flag.roles.join(', ')}</p>
        ) : null}
      </div>
      <Toggle
        checked={flag.enabled}
        label={`Toggle ${flag.key}`}
        disabled={disabled}
        onChange={(next) => onToggle(flag, next)}
      />
    </div>
  );
}
