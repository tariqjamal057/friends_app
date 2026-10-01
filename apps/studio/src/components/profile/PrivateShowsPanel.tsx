import { HeartHandshake } from 'lucide-react';
import { Toggle } from '@friend-live/ui';

export interface PrivateShowsPanelProps {
  enabled: boolean;
  ratePerMinTokens: number;
  busy: boolean;
  onToggle: (next: boolean) => void;
}

/**
 * "My Private Shows" — the pricing line and the switch, both real.
 *
 * The design also carries a free-text description of what viewers can expect
 * and a "Users' Reviews" block. Neither has anywhere to live yet — there is no
 * description column on the profile and no review model anywhere in the API —
 * so both are rendered in their empty state rather than wired to a field that
 * would throw the text away on save.
 */
export function PrivateShowsPanel({
  enabled,
  ratePerMinTokens,
  busy,
  onToggle,
}: PrivateShowsPanelProps) {
  return (
    <article className="studio-profile-panel studio-profile-panel--accent">
      <div className="studio-profile-panel__head">
        <div className="studio-profile-panel__titles">
          <span className="studio-profile-panel__mark">
            <HeartHandshake size={17} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div>
            <h2 className="studio-profile-panel__title">My Private Shows</h2>
            {ratePerMinTokens > 0 ? (
              <p className="studio-profile-money">from {ratePerMinTokens} tk/min</p>
            ) : (
              <p className="studio-profile-money">Set a private rate to go live on this panel</p>
            )}
          </div>
        </div>
        <Toggle
          checked={enabled}
          onChange={onToggle}
          disabled={busy}
          label="Accept private show requests"
        />
      </div>

      <div className="studio-profile-panel__body">
        <textarea
          className="studio-profile-textarea"
          rows={2}
          disabled
          value=""
          placeholder="Describe what viewers can expect in your private shows..."
          aria-label="Private shows description"
        />
        <p className="studio-profile-panel__note studio-profile-panel__note--tight">
          Show descriptions arrive with private-show reviews. Neither is stored yet, so there is
          nowhere to keep this text.
        </p>

        <div className="studio-profile-reviews">
          <h3 className="studio-profile-reviews__title">Users' Reviews</h3>
          <p className="studio-profile-reviews__empty">No reviews yet.</p>
          <p className="studio-profile-reviews__hint">
            Encourage viewers to take you private and give it your all!
          </p>
        </div>
      </div>
    </article>
  );
}
