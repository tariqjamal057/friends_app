import { useEffect, useState } from 'react';
import {
  BadgePercent,
  Crown,
  Flame,
  Gem,
  Heart,
  Image as ImageIcon,
  Info,
  Megaphone,
  Percent,
  Users2,
  WalletCards,
} from 'lucide-react';
import {
  EXCLUSIVE_ACTIVITIES,
  FAN_CLUB_DISCOUNTS,
  PRICING_ROWS,
  PRIVATE_ACTIVITIES,
  PUBLIC_ACTIVITIES,
  type ShowSettings as ShowSettingsDoc,
  type UpdateShowSettingsInput,
} from '@friend-live/contracts';
import { Button } from '@friend-live/ui';
import { studioApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';
import { Accordion, Panel, SwitchRow, useSavedFlash } from '../ShowSettingsPrimitives';

/** A tickable activity inside an accordion grid. */
function ActivityGrid({
  options,
  selected,
  onToggle,
  accent,
}: {
  options: readonly string[];
  selected: string[];
  onToggle: (value: string) => void;
  accent?: string;
}) {
  return (
    <>
      {options.map((option) => (
        <label key={option} className="studio-check">
          <input
            type="checkbox"
            checked={selected.includes(option)}
            style={accent ? { accentColor: accent } : undefined}
            onChange={() => onToggle(option)}
          />
          {option}
        </label>
      ))}
    </>
  );
}

function toggleValue(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/**
 * Average private-show rating and how many reviews it is based on.
 *
 * There is no ratings API yet, so this returns `null` and the card says
 * "No reviews yet" rather than showing an invented score. `null` means "we
 * have nothing to show", which is not the same as a rating of zero — wire
 * the request up here when the endpoint lands.
 */
function creatorRating(): { average: number; count: number } | null {
  return null;
}

/**
 * "My Details" — what the show *is*: the activities in it, what it costs,
 * what viewers see when you are offline, and the offers you run. The public
 * and private activity lists are the same two arrays the onboarding wizard
 * filled, so a creator's answers carry forward instead of being re-asked.
 */
export function ShowDetailsTab({
  settings,
  onSaved,
}: {
  settings: ShowSettingsDoc;
  onSaved: () => void;
}) {
  const rates = useApi(() => studioApi.rates());
  const rating = creatorRating();
  const [draft, setDraft] = useState<ShowSettingsDoc>(settings);
  const [saving, setSaving] = useState(false);
  const [offline, setOffline] = useState(settings.offlineStatus ?? '');
  const { visible, flash } = useSavedFlash();

  useEffect(() => setDraft(settings), [settings]);

  function patch(next: Partial<UpdateShowSettingsInput>) {
    setDraft((d) => ({ ...d, ...next }));
  }

  async function save() {
    setSaving(true);
    try {
      const saved = await studioApi.updateShowSettings({
        publicActivities: draft.publicActivities,
        privateActivities: draft.privateActivities,
        offlineStatus: offline,
        personalOffersEnabled: draft.personalOffersEnabled,
        personalOfferDiscount: draft.personalOfferDiscount,
      });
      setDraft(saved);
      setOffline(saved.offlineStatus ?? '');
      flash();
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  const exclusiveSelected = draft.privateActivities.filter((a) =>
    (EXCLUSIVE_ACTIVITIES as readonly string[]).includes(a),
  );

  return (
    <div className="studio-show__grid">
      <div className="studio-show__col">
        <Panel title="My Show's activities" icon={<Flame />} tone="amber">
          <p className="studio-panel__label">In public shows I do</p>
          <Accordion
            icon={<Flame size={16} />}
            summary={`${draft.publicActivities.length} selected${
              draft.publicActivities.length
                ? ` · ${draft.publicActivities.slice(0, 3).join(', ')}${draft.publicActivities.length > 3 ? '…' : ''}`
                : ''
            }`}
          >
            <ActivityGrid
              options={PUBLIC_ACTIVITIES}
              selected={draft.publicActivities}
              onToggle={(v) => patch({ publicActivities: toggleValue(draft.publicActivities, v) })}
            />
          </Accordion>

          <div
            style={{
              marginTop: 8,
              padding: 14,
              border: '1px solid var(--studio-line)',
              borderRadius: 12,
            }}
          >
            <p style={{ display: 'flex', alignItems: 'center', gap: 6, margin: 0, fontSize: 14, fontWeight: 700 }}>
              <Heart size={14} className="studio-tile--rose" aria-hidden="true" /> In private shows I also do
            </p>
            <Accordion
              icon={<Users2 size={16} />}
              summary={`${draft.privateActivities.length} selected${
                draft.privateActivities.length
                  ? ` · ${draft.privateActivities.slice(0, 3).join(', ')}${draft.privateActivities.length > 3 ? '…' : ''}`
                  : ''
              }`}
            >
              <ActivityGrid
                options={PRIVATE_ACTIVITIES}
                selected={draft.privateActivities}
                onToggle={(v) => patch({ privateActivities: toggleValue(draft.privateActivities, v) })}
              />
            </Accordion>
            <p className="studio-note studio-note--muted" style={{ marginTop: 8 }}>
              <Info size={14} aria-hidden="true" /> Public and private show activities are
              included in the price.
            </p>
          </div>

          <div
            style={{
              marginTop: 4,
              padding: 14,
              border: '1px solid color-mix(in srgb, var(--fl-warning-500) 30%, transparent)',
              borderRadius: 12,
              background: 'var(--fl-warning-wash)',
            }}
          >
            <p
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                margin: 0,
                color: 'var(--fl-accent-text)',
                fontSize: 14,
                fontWeight: 700,
              }}
            >
              <Crown size={14} aria-hidden="true" /> Exclusive private
            </p>
            <p className="studio-note studio-note--muted" style={{ marginTop: 4 }}>
              Viewers can turn on Cam2Cam (video call) during the show.
            </p>
            <Accordion
              icon={<Crown size={16} />}
              summary={`${exclusiveSelected.length} selected${
                exclusiveSelected.length ? ` · ${exclusiveSelected.join(', ')}` : ''
              }`}
            >
              <ActivityGrid
                options={EXCLUSIVE_ACTIVITIES}
                selected={draft.privateActivities}
                onToggle={(v) => patch({ privateActivities: toggleValue(draft.privateActivities, v) })}
                accent="var(--fl-accent-500)"
              />
            </Accordion>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              marginTop: 4,
            }}
          >
            <div>
              <p className="studio-panel__label">Private show rating</p>
              {/* Reports the gap honestly rather than an invented score. */}
              <p style={{ margin: '4px 0 0', fontSize: 18, fontWeight: 700 }}>
                {rating ? (
                  <>
                    {rating.average.toFixed(1)}{' '}
                    <span className="studio-tile--amber" style={{ fontSize: 14 }}>
                      {'★'.repeat(Math.round(rating.average))}
                    </span>
                  </>
                ) : (
                  <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--studio-muted)' }}>
                    No reviews yet
                  </span>
                )}
              </p>
            </div>
            {rating ? <span className="studio-chip">{rating.count} reviews</span> : null}
          </div>

          <div className="studio-panel__actions">
            <Button size="sm" onClick={() => void save()} loading={saving}>
              Save activities
            </Button>
            <SavedInline visible={visible} />
          </div>
        </Panel>
      </div>

      <div className="studio-show__col">
        <Panel title="Your pricing" icon={<WalletCards />} tone="orchid">
          <Accordion
            icon={<BadgePercent size={16} />}
            summary="Set private show discounts for Fan Club"
          >
            <div className="studio-accordion__region--stack">
              {FAN_CLUB_DISCOUNTS.map((d) => (
                <div key={d.tier} className="studio-accordion__row">
                  <span>{d.tier}</span>
                  <b>{d.pct}% off</b>
                </div>
              ))}
            </div>
          </Accordion>

          <div style={{ marginTop: 4 }}>
            {rates.data
              ? PRICING_ROWS.map((row) => (
                  <div key={String(row.key)} className="studio-pricing-row">
                    <span>{row.label}</span>
                    <div>
                      <select
                        className="studio-select"
                        aria-label={`${row.label} price`}
                        defaultValue={rates.data![row.key] as number}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          void studioApi
                            .updateRates({ [row.key]: value } as Partial<typeof rates.data>)
                            .then(() => {
                              rates.refetch();
                              flash();
                              onSaved();
                            });
                        }}
                      >
                        {[0, 4, 8, 12, 16, 24, 32, 40, 60].map((v) => (
                          <option key={v} value={v}>
                            {v} tk{row.unit === 'per_minute' ? '/min' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))
              : null}
          </div>

          <Accordion icon={<Info size={16} />} summary="Show advanced settings">
            <div className="studio-accordion__region--stack">
              <div className="studio-accordion__row">
                <span className="studio-note--muted">Peak-hour pricing (8–11 PM)</span>
                <b>+15%</b>
              </div>
              <div className="studio-accordion__row">
                <span className="studio-note--muted">Weekend pricing</span>
                <b>+10%</b>
              </div>
              <div className="studio-accordion__row">
                <span className="studio-note--muted">Minimum private duration</span>
                <b>3 min</b>
              </div>
            </div>
          </Accordion>

          <div className="studio-panel__actions">
            <SavedInline visible={visible} />
          </div>
        </Panel>

        <Panel title="Offline status" icon={<Megaphone />} tone="sky">
          <textarea
            className="studio-field"
            rows={3}
            maxLength={300}
            placeholder="Write your offline status"
            value={offline}
            onChange={(e) => setOffline(e.target.value)}
            aria-label="Offline status"
          />
          <p className="studio-field--count">{offline.length}/300</p>
          <div className="studio-panel__actions">
            <Button
              size="sm"
              onClick={() =>
                void studioApi.updateShowSettings({ offlineStatus: offline }).then(() => {
                  flash();
                  onSaved();
                })
              }
            >
              Save status
            </Button>
            <SavedInline visible={visible} />
          </div>
        </Panel>
      </div>

      <div className="studio-show__col">
        <Panel
          title="Personal offers"
          icon={<Percent />}
          brand="brand"
          action={
            <SwitchRow
              label="Personal offers"
              checked={draft.personalOffersEnabled}
              onChange={(personalOffersEnabled: boolean) => patch({ personalOffersEnabled })}
            />
          }
        >
          <div
            style={{
              padding: 14,
              border: '1px solid var(--fl-brand-200)',
              borderRadius: 12,
              background: 'var(--studio-panel)',
            }}
          >
            <p style={{ margin: 0, color: 'var(--fl-brand-800)', fontSize: 14, fontWeight: 700 }}>
              Turn gray viewers into paying ones
            </p>
            <p className="studio-panel__note" style={{ marginTop: 4 }}>
              Give returning viewers {draft.personalOfferDiscount}% off their first private show.
            </p>
          </div>
          <div className="studio-metrics">
            <div className="studio-metric" style={{ textAlign: 'center' }}>
              <b style={{ color: 'var(--fl-brand-700)' }}>{draft.personalOffersShown}</b>
              <span>Offers shown</span>
            </div>
            <div className="studio-metric" style={{ textAlign: 'center' }}>
              <b style={{ color: 'var(--fl-brand-700)' }}>{draft.personalOffersActive}</b>
              <span>Activated</span>
            </div>
          </div>
        </Panel>

        <Panel title="Previews" icon={<ImageIcon />} tone="fuchsia">
          <p className="studio-panel__note">
            Used in regions with age verification. No nudity or sexual activity in previews.
          </p>
          <div className="studio-preview-media">
            <figure>
              <figcaption>Cover image</figcaption>
              {draft.coverImageUrl ? (
                <img src={draft.coverImageUrl} alt="Cover image" />
              ) : (
                <div className="studio-upload-tile">
                  <ImageIcon aria-hidden="true" />
                  <b>No cover yet</b>
                </div>
              )}
            </figure>
            <figure>
              <figcaption>Video teaser</figcaption>
              {draft.teaserVideoUrl ? (
                <video src={draft.teaserVideoUrl} controls playsInline />
              ) : (
                <div className="studio-upload-tile">
                  <Gem aria-hidden="true" />
                  <b>No teaser yet</b>
                </div>
              )}
            </figure>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function SavedInline({ visible }: { visible: boolean }) {
  return (
    <span className="studio-show__saved" hidden={!visible} role="status">
      Saved just now
    </span>
  );
}
