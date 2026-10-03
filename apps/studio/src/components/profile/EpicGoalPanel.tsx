import { useEffect, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { Button, Input } from '@friend-live/ui';

export interface EpicGoalPanelProps {
  label: string;
  tokens: number;
  busy: boolean;
  onPublish: (label: string, tokens: number) => Promise<void>;
}

export interface EpicGoalDraft {
  label: string;
  tokens: string;
}

/**
 * "X's Epic Goal" — the fundraising bar a creator points viewers at. It is
 * public: fans see it on the creator's profile and on their videos, and can
 * back it from a replay as well as during a show. Unlike the rest of this page
 * it keeps its own Publish button, because goal label and target live on the
 * show-settings document rather than the profile, and the two are saved
 * independently.
 */
export function EpicGoalPanel({ label, tokens, busy, onPublish }: EpicGoalPanelProps) {
  const [draft, setDraft] = useState<EpicGoalDraft>({
    label,
    tokens: tokens ? String(tokens) : '',
  });
  const [touched, setTouched] = useState(false);

  // Re-seed when the server document changes underneath us (first load, or a
  // save that came back with normalised values) — but never clobber typing.
  useEffect(() => {
    if (!touched) setDraft({ label, tokens: tokens ? String(tokens) : '' });
  }, [label, tokens, touched]);

  const dirty = draft.label !== label || (Number(draft.tokens) || 0) !== tokens;

  async function publish() {
    const nextTokens = Number(draft.tokens) || 0;
    await onPublish(draft.label.trim(), nextTokens);
    setTouched(false);
  }

  return (
    <article className="studio-profile-panel">
      <div className="studio-profile-panel__head studio-profile-panel__head--bordered">
        <div>
          <h2 className="studio-profile-panel__title">
            {label.trim() ? `${label.trim()}'s Epic Goal` : 'Your Epic Goal'}
          </h2>
          <p className="studio-profile-panel__note">
            Dream BIG and raise money to buy a car, pay for college, etc.
          </p>
        </div>
        <span className="studio-profile-panel__edit" aria-hidden="true">
          <HelpCircle size={15} strokeWidth={1.8} />
        </span>
      </div>

      <div className="studio-profile-panel__body">
        <div className="studio-profile-goal__fields">
          <Input
            value={draft.label}
            maxLength={80}
            placeholder="Write your Epic goal"
            aria-label="Epic goal"
            onChange={(event) => {
              setTouched(true);
              setDraft((d) => ({ ...d, label: event.target.value }));
            }}
          />
          <Input
            className="studio-profile-goal__tokens"
            value={draft.tokens}
            inputMode="numeric"
            min={0}
            placeholder="Tokens"
            aria-label="Token target"
            onChange={(event) => {
              setTouched(true);
              setDraft((d) => ({ ...d, tokens: event.target.value.replace(/[^\d]/g, '') }));
            }}
          />
        </div>

        <div className="studio-profile-panel__actions">
          <Button onClick={() => void publish()} disabled={!dirty || busy} loading={busy}>
            Publish goal
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setDraft({ label, tokens: tokens ? String(tokens) : '' });
              setTouched(false);
            }}
            disabled={!dirty || busy}
          >
            Cancel
          </Button>
        </div>
      </div>
    </article>
  );
}
