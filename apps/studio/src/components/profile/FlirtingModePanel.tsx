import { Sparkles } from 'lucide-react';
import { Toggle } from '@friend-live/ui';

export interface FlirtingModePanelProps {
  onLearnMore: () => void;
}

/**
 * "Flirting Mode" — a switch with no switch behind it.
 *
 * The nearest real setting is who may chat in a room
 * (`ChatAudienceMode`, driven from Show controls), which is a different thing
 * wearing a similar name. The control stays visible and disabled so the rail
 * keeps the reference's shape, with the real setting one click away.
 */
export function FlirtingModePanel({ onLearnMore }: FlirtingModePanelProps) {
  return (
    <article className="studio-profile-panel studio-profile-panel--accent">
      <div className="studio-profile-panel__head">
        <div className="studio-profile-panel__titles">
          <span className="studio-profile-panel__mark">
            <Sparkles size={17} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <h2 className="studio-profile-panel__title">Flirting Mode</h2>
        </div>
        <Toggle
          checked={false}
          onChange={() => undefined}
          disabled
          label="Flirting mode (not yet available)"
        />
      </div>
      <div className="studio-profile-panel__body">
        <p className="studio-profile-panel__note">
          Flirting mode is not available yet. Who may chat in your room is set under{' '}
          <button type="button" className="studio-profile-panel__link" onClick={onLearnMore}>
            Show controls
          </button>
          .
        </p>
      </div>
    </article>
  );
}
