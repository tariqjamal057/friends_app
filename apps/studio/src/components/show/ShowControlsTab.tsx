import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Gamepad2,
  ListMusic,
  MessageSquare,
  Mic2,
  Settings,
  RadioTower,
  Target,
  Video,
} from 'lucide-react';
import { CHAT_AUDIENCE_OPTIONS, type ShowSettings as ShowSettingsDoc } from '@friend-live/contracts';
import { Button } from '@friend-live/ui';
import { studioApi } from '../../api/resources';
import { Panel, SwitchRow, useSavedFlash } from '../ShowSettingsPrimitives';

/** Toy integrations. Connection state is honest about what is wired up. */
const TOYS = [
  { name: 'Lovense', tag: 'EXTENSION', connected: true },
  { name: 'Kiiroo', tag: null, connected: false },
] as const;

/**
 * "My Show Controls" — everything about the room itself rather than the
 * show's identity: the goal you point viewers at, recording, who may type,
 * and the tip menu. Each card saves on its own button so a creator can
 * change one thing without committing the rest.
 */
export function ShowControlsTab({
  settings,
  tokensToday,
  onSaved,
  onOpenTipMenu,
}: {
  settings: ShowSettingsDoc;
  /** Creator earnings since midnight — the goal bar climbs with real money. */
  tokensToday: number;
  onSaved: () => void;
  onOpenTipMenu: () => void;
}) {
  const [draft, setDraft] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [topic, setTopic] = useState(settings.todayTopic ?? '');
  const { visible, flash } = useSavedFlash();

  useEffect(() => {
    setDraft(settings);
    setTopic(settings.todayTopic ?? '');
  }, [settings]);

  const patch = (next: Partial<typeof settings>) => setDraft((d) => ({ ...d, ...next }));

  /** Save a slice of the show settings, then flash. */
  async function save(input: Parameters<typeof studioApi.updateShowSettings>[0]) {
    setSaving(true);
    try {
      const saved = await studioApi.updateShowSettings(input);
      setDraft(saved);
      flash();
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  // The goal bar tracks today's actual earnings, so it climbs on its own
  // instead of showing a number the creator typed twice.
  const raisedPct =
    draft.showGoalTokens > 0
      ? Math.min(100, Math.round((tokensToday / draft.showGoalTokens) * 100))
      : 0;

  return (
    <div className="studio-show__grid">
      <div className="studio-show__col">
        <Panel
          title="Goal"
          icon={<Target />}
          tone="emerald"
          action={
            <SwitchRow
              label="Show goal"
              checked={draft.showGoalTokens > 0}
              onChange={(on) => patch({ showGoalTokens: on ? 30000 : 0 })}
            />
          }
        >
          {draft.showGoalTokens > 0 ? (
            <div className="studio-progress">
              <div className="studio-progress__top">
                <b>{draft.showGoalLabel || 'Show goal'}</b>
                <b>{raisedPct}%</b>
              </div>
              <div className="studio-progress__bar">
                <span style={{ width: `${raisedPct}%` }} />
              </div>
              <p>
                {tokensToday.toLocaleString()} / {draft.showGoalTokens.toLocaleString()} tokens today
              </p>
            </div>
          ) : null}

          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="studio-field"
              placeholder="What are you saving for?"
              maxLength={80}
              value={draft.showGoalLabel ?? ''}
              onChange={(e) => patch({ showGoalLabel: e.target.value })}
              aria-label="Goal label"
            />
            <input
              className="studio-field"
              style={{ maxWidth: 110 }}
              type="number"
              min={0}
              placeholder="Tokens"
              value={draft.showGoalTokens || ''}
              onChange={(e) => patch({ showGoalTokens: Number(e.target.value) || 0 })}
              aria-label="Goal tokens"
            />
          </div>
          <Button
            size="sm"
            loading={saving}
            onClick={() =>
              void save({
                showGoalLabel: draft.showGoalLabel,
                showGoalTokens: draft.showGoalTokens,
              })
            }
          >
            Save goal
          </Button>
        </Panel>

        <Panel title="Interactive toys" icon={<Gamepad2 />}>
          {TOYS.map((toy) => (
            <div key={toy.name} className="studio-toy-row">
              <div>
                <b>
                  {toy.name}
                  {toy.tag ? <span className="studio-toy-tag">{toy.tag}</span> : null}
                </b>
                <span className={toy.connected ? 'is-connected' : undefined}>
                  {toy.connected ? '● Connected' : 'Not connected'}
                </span>
              </div>
              {toy.connected ? (
                <CheckCircle2 className="is-connected" aria-label="Connected" />
              ) : (
                <Settings aria-hidden="true" />
              )}
            </div>
          ))}
        </Panel>

        <Panel title="X autopost" icon={<RadioTower />} tone="slate">
          <SwitchRow
            label="Post to X when you go live"
            hint="Automatically announces each new stream on your X account."
            checked={draft.xAutopost}
            onChange={(xAutopost) => void save({ xAutopost })}
          />
        </Panel>
      </div>

      <div className="studio-show__col">
        <Panel title="Topic of today's show" icon={<Mic2 />} tone="sky">
          <textarea
            className="studio-field"
            rows={2}
            maxLength={200}
            placeholder="Tell viewers what you are going to perform today…"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            aria-label="Topic of today's show"
          />
          <div className="studio-panel__actions">
            <Button size="sm" loading={saving} onClick={() => void save({ todayTopic: topic })}>
              Save topic
            </Button>
            <SavedFlash visible={visible} />
          </div>
        </Panel>

        <Panel title="Record show" icon={<Video />} tone="rose">
          <SwitchRow
            label="Allow recording public shows"
            checked={draft.recordPublic}
            onChange={(recordPublic) => void save({ recordPublic })}
          />
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              marginTop: 12,
              fontSize: 13,
            }}
          >
            <b>Replay price</b>
            <select
              className="studio-select"
              style={{ maxWidth: 110, textAlign: 'center' }}
              value={draft.recordPricePerMinToken}
              onChange={(e) => void save({ recordPricePerMinToken: Number(e.target.value) })}
              aria-label="Replay price per minute"
            >
              {[0, 4, 8, 12, 16, 24].map((v) => (
                <option key={v} value={v}>
                  {v} tk/min
                </option>
              ))}
            </select>
          </div>
          <SwitchRow
            label="Allow recording private shows"
            checked={draft.recordPrivate}
            onChange={(recordPrivate) => void save({ recordPrivate })}
          />
        </Panel>

        <Panel title="Who can chat" icon={<MessageSquare />} tone="violet">
          <select
            className="studio-field"
            value={draft.whoCanChat}
            onChange={(e) =>
              void save({
                whoCanChat: e.target.value as ShowSettingsDoc['whoCanChat'],
              })
            }
            aria-label="Who can chat"
          >
            {CHAT_AUDIENCE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <div className="studio-panel__actions">
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                void save({ whoCanChat: 'verified_users' })
              }
            >
              Use recommended
            </Button>
          </div>
        </Panel>
      </div>

      <div className="studio-show__col">
        <Panel
          title="Tip menu"
          icon={<ListMusic />}
          brand="brand"
        >
          <p className="studio-panel__note">
            The one-tap amounts and stickers viewers see in your room. Open the tip menu to
            arrange the amounts and toggle the platform stickers — it is the same panel the
            Tips tab on your live deck opens.
          </p>
          <Button size="sm" onClick={onOpenTipMenu}>
            Open tip menu
          </Button>
        </Panel>

        <Panel title="King of the room" icon={<Crown />} brand="amber" tone="amber">
          <p className="studio-panel__note">
            How much a viewer must tip to wear the crown in your room.
          </p>
          <select
            className="studio-field"
            value={draft.kingOfRoomTokens}
            onChange={(e) => void save({ kingOfRoomTokens: Number(e.target.value) })}
            aria-label="King of the room threshold"
          >
            <option value={0}>Off</option>
            <option value={500}>From 500 tokens (recommended)</option>
            <option value={1000}>From 1,000 tokens</option>
            <option value={2500}>From 2,500 tokens</option>
          </select>
          <div className="studio-panel__actions">
            <Button size="sm" loading={saving} onClick={() => void save({ kingOfRoomTokens: draft.kingOfRoomTokens })}>
              Save
            </Button>
            <SavedFlash visible={visible} />
          </div>
        </Panel>
      </div>
    </div>
  );
}

function SavedFlash({ visible }: { visible: boolean }) {
  return (
    <span className="studio-show__saved" hidden={!visible} role="status">
      <CheckCircle2 aria-hidden="true" />
      Saved just now
    </span>
  );
}
