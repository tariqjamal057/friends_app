import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, ChevronDown } from 'lucide-react';
import { Button, Input, Select, Skeleton, useToast } from '@friend-live/ui';
import { ApiClientError } from '@friend-live/contracts/client';
import type {
  CategoryNode,
  ScheduledStreamDto,
  ShowSettings,
  VerificationStatus,
} from '@friend-live/contracts';
import { api, mediaUrl, uploadFile } from '../api/client';
import { authApi, studioApi, type CreatorRates } from '../api/resources';
import { useApi } from '../lib/useApi';
import { useProfileMedia } from '../lib/useProfileMedia';
import { ProfileHero } from '../components/profile/ProfileHero';
import { ProfileInfoPanel } from '../components/profile/ProfileInfoPanel';
import { PrivateShowsPanel } from '../components/profile/PrivateShowsPanel';
import { EpicGoalPanel } from '../components/profile/EpicGoalPanel';
import { BroadcastSchedulePanel } from '../components/profile/BroadcastSchedulePanel';
import { CustomPanelsPanel } from '../components/profile/CustomPanelsPanel';
import { FlirtingModePanel } from '../components/profile/FlirtingModePanel';
import { MediaRail } from '../components/profile/MediaRail';
import { PhotosTab, VideosTab } from '../components/profile/ProfileMediaTabs';

const AGE_GROUP_OPTIONS = ['18-24', '25-34', '35-44', '45+'].map((value) => ({
  value,
  label: value,
}));
const ETHNICITY_OPTIONS = [
  'Asian',
  'Black',
  'Latina',
  'Middle Eastern',
  'Mixed',
  'South Asian',
  'White',
].map((value) => ({ value, label: value }));
const BODY_TYPE_OPTIONS = ['Slim', 'Athletic', 'Curvy', 'Average', 'BBW'].map((value) => ({
  value,
  label: value,
}));
const HAIR_COLOR_OPTIONS = ['Black', 'Brown', 'Blonde', 'Red', 'Other'].map((value) => ({
  value,
  label: value,
}));
const COUNTRY_OPTIONS = [
  'India',
  'United States',
  'United Kingdom',
  'Canada',
  'Australia',
  'Brazil',
  'Colombia',
  'Mexico',
  'Spain',
  'Italy',
  'France',
  'Germany',
  'Russia',
  'Ukraine',
  'Romania',
  'Czech Republic',
  'Philippines',
  'Thailand',
  'Vietnam',
  'Japan',
  'South Korea',
  'China',
  'Nigeria',
  'South Africa',
  'Kenya',
  'Egypt',
  'Turkey',
  'UAE',
  'Pakistan',
  'Bangladesh',
  'Indonesia',
  'Other',
].map((value) => ({ value, label: value }));
const LANGUAGE_OPTIONS = [
  'English',
  'Spanish',
  'French',
  'German',
  'Portuguese',
  'Italian',
  'Russian',
  'Hindi',
  'Bengali',
  'Arabic',
  'Mandarin',
  'Japanese',
  'Korean',
].map((value) => ({ value, label: value }));

type ProfileTab = 'profile' | 'videos' | 'photos';
type CreatorStatus = Awaited<ReturnType<typeof studioApi.creatorStatus>>;

interface ProfileForm {
  displayName: string;
  bio: string;
  avatarUrl: string;
  bannerUrl: string;
  categories: string[];
  subcategories: string[];
  languages: string[];
  country: string;
  ageGroup: string;
  ethnicity: string;
  bodyType: string;
  hairColor: string;
}

const TABS: { id: ProfileTab; label: string }[] = [
  { id: 'profile', label: 'Profile' },
  { id: 'videos', label: 'Videos' },
  { id: 'photos', label: 'Photos' },
];

function fromStatus(status: CreatorStatus): ProfileForm {
  return {
    displayName: status.displayName,
    bio: status.bio ?? '',
    avatarUrl: status.avatarUrl ?? '',
    bannerUrl: status.bannerUrl ?? '',
    categories: status.categories,
    subcategories: status.subcategories,
    languages: status.languages,
    country: status.country ?? '',
    ageGroup: status.ageGroup ?? '',
    ethnicity: status.ethnicity ?? '',
    bodyType: status.bodyType ?? '',
    hairColor: status.hairColor ?? '',
  };
}

function toggleValue(values: string[], value: string): string[] {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}

function labelFromSlug(slug: string): string {
  return slug
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function publicProfileUrl(handle: string): string {
  const path = `/creator/${encodeURIComponent(handle)}`;
  const configuredBase = import.meta.env.VITE_WEB_BASE_URL?.trim().replace(/\/$/, '');
  if (configuredBase) return `${configuredBase}${path}`;

  const origin = new URL(window.location.origin);
  if (origin.port === '5174') origin.port = '5173';
  return `${origin.origin}${path}`;
}

/**
 * The creator's own profile, laid out the way viewers see it with the edit
 * affordances sitting on top. Three tabs because the reference splits profile
 * facts from media, and the counts on the tab labels come from the same media
 * hook the tabs read — so a number never disagrees with the grid behind it.
 */
export function ProfileSettingsPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [tab, setTab] = useState<ProfileTab>('profile');
  const [editing, setEditing] = useState(true);

  const [form, setForm] = useState<ProfileForm | null>(null);
  const [savedForm, setSavedForm] = useState<ProfileForm | null>(null);
  const [profileStatus, setProfileStatus] = useState<CreatorStatus | null>(null);
  const [show, setShow] = useState<ShowSettings | null>(null);
  const [rates, setRates] = useState<CreatorRates | null>(null);
  const [streams, setStreams] = useState<ScheduledStreamDto[]>([]);
  const [tree, setTree] = useState<CategoryNode[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null);
  const [goalBusy, setGoalBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // The creator id keys the media endpoints, so it resolves first and the rest
  // fan out behind it rather than waiting on it one call at a time.
  const { data: me, loading: meLoading } = useApi(() => authApi.me());
  const creatorId = me?.id ?? null;
  const media = useProfileMedia(creatorId);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    void (async () => {
      try {
        const [status, categoryTree, showSettings, rateCard, schedule] = await Promise.all([
          studioApi.creatorStatus(),
          api.get<CategoryNode[]>('/categories/tree'),
          studioApi.showSettings().catch(() => null),
          studioApi.rates().catch(() => null),
          studioApi.schedule().catch(() => [] as ScheduledStreamDto[]),
        ]);
        if (cancelled) return;

        const nextForm = fromStatus(status);
        const validSlugs = new Set(
          categoryTree
            .filter((category) => status.categories.includes(category.slug))
            .flatMap((category) => category.subcategories.map((subcategory) => subcategory.slug)),
        );
        nextForm.subcategories = nextForm.subcategories.filter((slug) => validSlugs.has(slug));

        setProfileStatus(status);
        setForm(nextForm);
        setSavedForm(nextForm);
        setTree(categoryTree);
        setShow(showSettings);
        setRates(rateCard);
        setStreams(schedule);
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            error instanceof ApiClientError ? error.message : 'Could not load your profile.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const dirty = Boolean(form && savedForm && JSON.stringify(form) !== JSON.stringify(savedForm));

  const availableSubs = useMemo(() => {
    if (!form) return [];
    const selected = new Set(form.categories);
    return tree.filter((category) => selected.has(category.slug));
  }, [form, tree]);

  const completion = useMemo(() => {
    if (!form) return { done: 0, total: 0, percent: 0 };
    const items = [
      Boolean(form.avatarUrl),
      Boolean(form.bannerUrl),
      Boolean(form.displayName.trim()),
      Boolean(form.bio.trim()),
      form.categories.length > 0,
      Boolean(form.country),
      form.languages.length > 0,
      form.subcategories.length > 0,
    ];
    const done = items.filter(Boolean).length;
    return { done, total: items.length, percent: Math.round((done / items.length) * 100) };
  }, [form]);

  const handle = profileStatus?.handle ?? '';
  const verified: VerificationStatus = profileStatus?.verificationStatus ?? 'unverified';

  function patch(update: Partial<ProfileForm>) {
    setForm((current) => (current ? { ...current, ...update } : current));
    setSaveError(null);
  }

  function toggleCategory(slug: string) {
    if (!form) return;
    if (form.categories.includes(slug)) {
      const category = tree.find((item) => item.slug === slug);
      const removed = new Set(category?.subcategories.map((item) => item.slug));
      patch({
        categories: form.categories.filter((item) => item !== slug),
        subcategories: form.subcategories.filter((item) => !removed.has(item)),
      });
      return;
    }
    patch({ categories: [...form.categories, slug] });
  }

  function toggleSubcategory(categorySlug: string, subcategorySlug: string) {
    if (!form) return;
    patch({
      categories: form.categories.includes(categorySlug)
        ? form.categories
        : [...form.categories, categorySlug],
      subcategories: toggleValue(form.subcategories, subcategorySlug),
    });
  }

  async function onMediaUpload(kind: 'avatar' | 'banner', file: File) {
    if (!form) return;
    if (!file.type.startsWith('image/')) {
      setSaveError('Choose a valid image file.');
      return;
    }
    setUploading(kind);
    setSaveError(null);
    try {
      const url = await uploadFile(file);
      patch(kind === 'avatar' ? { avatarUrl: url } : { bannerUrl: url });
      // Persist to the database immediately so the upload survives reloads.
      await studioApi.updateProfile({
        ...form,
        displayName: form.displayName.trim(),
        bio: form.bio.trim(),
        avatarUrl: kind === 'avatar' ? url : form.avatarUrl || undefined,
        bannerUrl: kind === 'banner' ? url : form.bannerUrl || undefined,
      });
      setForm((current) => (current ? { ...current, [kind === 'avatar' ? 'avatarUrl' : 'bannerUrl']: url } : current));
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Image upload failed.');
    } finally {
      setUploading(null);
    }
  }

  async function saveProfile() {
    if (!form) return;

    const normalized: ProfileForm = {
      ...form,
      displayName: form.displayName.trim(),
      bio: form.bio.trim(),
    };
    if (!normalized.displayName) {
      setSaveError('Add a display name before saving.');
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      await studioApi.updateProfile({
        ...normalized,
        avatarUrl: normalized.avatarUrl || undefined,
        bannerUrl: normalized.bannerUrl || undefined,
      });
      setForm(normalized);
      setSavedForm(normalized);
      setEditing(false);
      toast('Profile saved.', 'success');
    } catch (error) {
      setSaveError(
        error instanceof ApiClientError ? error.message : 'Could not save your profile.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function patchShow(update: Partial<ShowSettings>, message: string) {
    setGoalBusy(true);
    try {
      const next = await studioApi.updateShowSettings(update);
      setShow(next);
      toast(message, 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not save.', 'error');
    } finally {
      setGoalBusy(false);
    }
  }

  async function shareProfile() {
    if (!handle) return;
    try {
      await navigator.clipboard.writeText(publicProfileUrl(handle));
      toast('Profile link copied.', 'success');
    } catch {
      toast('Could not copy the profile link.', 'error');
    }
  }

  const upcomingStreams = streams.filter(
    (stream) =>
      stream.status === 'scheduled' && new Date(stream.scheduledAt).getTime() > Date.now(),
  );

  if (loading || meLoading) {
    return (
      <div className="studio-page studio-profile-page">
        <Skeleton height={520} />
      </div>
    );
  }

  if (loadError || !form || !savedForm) {
    return (
      <div className="studio-page studio-profile-page">
        <div className="studio-profile-load-error" role="alert">
          <strong>We could not open your profile.</strong>
          <span>{loadError ?? 'Something went wrong.'}</span>
          <Button onClick={() => setReloadKey((value) => value + 1)}>Try again</Button>
        </div>
      </div>
    );
  }

  const privateShowsOn = show?.privateShows ?? false;
  const upcoming = upcomingStreams.length;

  return (
    <div className="studio-page studio-profile-page">
      <button type="button" className="studio-profile-back" onClick={() => navigate('/')}>
        <ArrowLeft size={15} strokeWidth={1.9} aria-hidden="true" />
        <span>Back to studio</span>
      </button>

      <ProfileHero
        displayName={form.displayName}
        handle={handle}
        avatarUrl={form.avatarUrl}
        bannerUrl={form.bannerUrl}
        verified={verified === 'verified'}
        ageGroup={form.ageGroup}
        country={form.country}
        languages={form.languages}
        busy={uploading === 'banner'}
        onBannerUpload={(file) => void onMediaUpload('banner', file)}
        onAvatarUpload={(file) => void onMediaUpload('avatar', file)}
        onShare={() => void shareProfile()}
      />

      <div className="studio-profile-tabs">
        <div className="studio-profile-tabs__list" role="tablist" aria-label="Profile sections">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`profile-tab-${id}`}
              aria-selected={tab === id}
              aria-controls="profile-tabpanel"
              tabIndex={tab === id ? 0 : -1}
              className="studio-profile-tabs__tab"
              onClick={() => setTab(id)}
              onKeyDown={(event) => {
                const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
                if (delta === 0) return;
                event.preventDefault();
                const index = TABS.findIndex((t) => t.id === tab);
                const next = TABS[(index + delta + TABS.length) % TABS.length];
                if (!next) return;
                setTab(next.id);
                document.getElementById(`profile-tab-${next.id}`)?.focus();
              }}
            >
              {label}
              {id !== 'profile' ? (
                <span className="studio-profile-tabs__count">
                  {id === 'videos' ? media.videos.length : media.photos.length}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      <div id="profile-tabpanel" role="tabpanel" aria-labelledby={`profile-tab-${tab}`}>
        {tab === 'profile' ? (
          <div className="studio-profile-layout">
            <div className="studio-profile-main">
              <ProfileInfoPanel
                country={form.country}
                languages={form.languages}
                ageGroup={form.ageGroup}
                bodyType={form.bodyType}
                ethnicity={form.ethnicity}
                hairColor={form.hairColor}
                interestedIn={show?.publicActivities ?? []}
                specifics={show?.privateActivities ?? []}
                interests={form.subcategories.map(
                  (slug) =>
                    tree
                      .flatMap((category) => category.subcategories)
                      .find((subcategory) => subcategory.slug === slug)?.name ??
                    labelFromSlug(slug),
                )}
                completion={completion}
                editing={editing}
                onToggleEdit={() => setEditing((value) => !value)}
                onChooseInterests={() => setEditing(true)}
              />

              {editing ? (
                <form
                  id="creator-profile-fields"
                  className="studio-profile-panel"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void saveProfile();
                  }}
                >
                  <div className="studio-profile-panel__head studio-profile-panel__head--bordered">
                    <div>
                      <h2 className="studio-profile-panel__title">Edit my information</h2>
                      <p className="studio-profile-panel__note">
                        Changes go live when you save. Everything else on this page updates on its
                        own.
                      </p>
                    </div>
                    {saveError ? (
                      <span className="studio-profile-error" role="alert">
                        {saveError}
                      </span>
                    ) : null}
                  </div>

                  <div className="studio-profile-panel__body">
                    <div className="studio-profile-fields">
                      <div className="studio-profile-fields__two">
                        <Input
                          label="Display name"
                          value={form.displayName}
                          maxLength={60}
                          required
                          onChange={(event) => patch({ displayName: event.target.value })}
                        />
                        <Input
                          label="Profile handle"
                          value={handle ? `@${handle}` : ''}
                          readOnly
                          hint="This is your permanent public address."
                          onChange={() => undefined}
                        />
                      </div>

                      <div className="studio-profile-avatar-row">
                        <div className="studio-profile-avatar-edit">
                          {form.avatarUrl ? (
                            <img src={mediaUrl(form.avatarUrl)} alt="Current profile photo" />
                          ) : null}
                        </div>
                        <button
                          type="button"
                          className="studio-profile-chip studio-profile-chip--add"
                          disabled={uploading !== null}
                          onClick={() => document.getElementById('studio-avatar-input')?.click()}
                        >
                          {uploading === 'avatar'
                            ? 'Uploading…'
                            : form.avatarUrl
                              ? 'Change profile photo'
                              : 'Add profile photo'}
                        </button>
                        <input
                          id="studio-avatar-input"
                          type="file"
                          accept="image/*"
                          className="studio-profile-upload-input"
                          aria-label="Profile photo"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (file) void onMediaUpload('avatar', file);
                            event.target.value = '';
                          }}
                        />
                      </div>

                      <div className="studio-profile-field">
                        <div className="studio-profile-field__label-row">
                          <label className="fl-label" htmlFor="creator-profile-bio">
                            Bio
                          </label>
                          <span>{form.bio.length}/500</span>
                        </div>
                        <textarea
                          id="creator-profile-bio"
                          className="studio-profile-textarea"
                          value={form.bio}
                          maxLength={500}
                          rows={4}
                          placeholder="Tell viewers what makes your room worth staying for."
                          onChange={(event) => patch({ bio: event.target.value })}
                        />
                      </div>

                      <div className="studio-profile-fields__two">
                        <Select
                          label="Country"
                          value={form.country}
                          options={[{ value: '', label: 'Select country' }, ...COUNTRY_OPTIONS]}
                          onChange={(event) => patch({ country: event.target.value })}
                        />
                        <div className="studio-profile-field">
                          <span className="fl-label">Languages</span>
                          <div
                            className="studio-profile-choices studio-profile-choices--compact"
                            role="group"
                            aria-label="Languages"
                          >
                            {LANGUAGE_OPTIONS.map((language) => (
                              <button
                                key={language.value}
                                type="button"
                                className={`studio-profile-choice${form.languages.includes(language.value) ? ' is-active' : ''}`}
                                aria-pressed={form.languages.includes(language.value)}
                                onClick={() =>
                                  patch({ languages: toggleValue(form.languages, language.value) })
                                }
                              >
                                {language.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="studio-profile-field">
                        <span className="fl-label">Categories</span>
                        <div
                          className="studio-profile-choices"
                          role="group"
                          aria-label="Categories"
                        >
                          {tree.map((category) => (
                            <button
                              key={category.slug}
                              type="button"
                              className={`studio-profile-choice${form.categories.includes(category.slug) ? ' is-active' : ''}`}
                              aria-pressed={form.categories.includes(category.slug)}
                              onClick={() => toggleCategory(category.slug)}
                            >
                              <span>{category.name}</span>
                              {form.categories.includes(category.slug) ? (
                                <Check size={14} strokeWidth={2} aria-hidden="true" />
                              ) : null}
                            </button>
                          ))}
                        </div>
                      </div>

                      {availableSubs.map((category) => (
                        <div key={category.slug} className="studio-profile-field">
                          <span className="fl-label">{category.name}</span>
                          <div
                            className="studio-profile-choices studio-profile-choices--compact"
                            role="group"
                            aria-label={`${category.name} subcategories`}
                          >
                            {category.subcategories.map((subcategory) => (
                              <button
                                key={subcategory.slug}
                                type="button"
                                className={`studio-profile-choice${form.subcategories.includes(subcategory.slug) ? ' is-active' : ''}`}
                                aria-pressed={form.subcategories.includes(subcategory.slug)}
                                onClick={() => toggleSubcategory(category.slug, subcategory.slug)}
                              >
                                {subcategory.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}

                      <details className="studio-profile-details">
                        <summary>
                          <span className="studio-profile-details__label">
                            <strong>Additional details</strong>
                            <small>Only add what you are comfortable showing publicly.</small>
                          </span>
                          <ChevronDown
                            className="studio-profile-details__chevron"
                            size={17}
                            strokeWidth={1.8}
                            aria-hidden="true"
                          />
                        </summary>
                        <div className="studio-profile-details__body">
                          <div className="studio-profile-fields__two">
                            <Select
                              label="Age range"
                              value={form.ageGroup}
                              options={[
                                { value: '', label: 'Prefer not to say' },
                                ...AGE_GROUP_OPTIONS,
                              ]}
                              onChange={(event) => patch({ ageGroup: event.target.value })}
                            />
                            <Select
                              label="Ethnicity"
                              value={form.ethnicity}
                              options={[
                                { value: '', label: 'Prefer not to say' },
                                ...ETHNICITY_OPTIONS,
                              ]}
                              onChange={(event) => patch({ ethnicity: event.target.value })}
                            />
                            <Select
                              label="Body type"
                              value={form.bodyType}
                              options={[
                                { value: '', label: 'Prefer not to say' },
                                ...BODY_TYPE_OPTIONS,
                              ]}
                              onChange={(event) => patch({ bodyType: event.target.value })}
                            />
                            <Select
                              label="Hair color"
                              value={form.hairColor}
                              options={[
                                { value: '', label: 'Prefer not to say' },
                                ...HAIR_COLOR_OPTIONS,
                              ]}
                              onChange={(event) => patch({ hairColor: event.target.value })}
                            />
                          </div>
                        </div>
                      </details>

                      <div className="studio-profile-panel__actions">
                        <Button
                          type="submit"
                          disabled={!dirty || uploading !== null}
                          loading={saving}
                        >
                          Save changes
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          disabled={saving}
                          onClick={() => {
                            setForm(savedForm);
                            setSaveError(null);
                            setEditing(false);
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  </div>
                </form>
              ) : null}

              <PrivateShowsPanel
                enabled={privateShowsOn}
                ratePerMinTokens={rates?.privateRatePerMinTokens ?? 0}
                busy={goalBusy}
                onToggle={(next) =>
                  void patchShow(
                    { privateShows: next },
                    next ? 'Private shows are open.' : 'Private shows are paused.',
                  )
                }
              />

              <EpicGoalPanel
                label={show?.showGoalLabel ?? ''}
                tokens={show?.showGoalTokens ?? 0}
                busy={goalBusy}
                onPublish={async (goalLabel, goalTokens) => {
                  await patchShow(
                    { showGoalLabel: goalLabel || null, showGoalTokens: goalTokens },
                    goalTokens > 0 ? 'Goal published.' : 'Goal cleared.',
                  );
                }}
              />

              <BroadcastSchedulePanel
                streams={streams}
                upcoming={upcoming}
                onManage={() => navigate('/?tab=feed')}
              />

              <CustomPanelsPanel
                onAdd={() => toast('Custom panels are not available yet.', 'info')}
              />
            </div>

            <aside className="studio-profile-rail">
              <MediaRail
                albums={media.albums}
                photos={media.photos}
                busy={media.busy}
                onUploadVideo={media.addVideo}
                onCreateAlbum={media.addAlbum}
                onManage={() => navigate('/?tab=content')}
              />
              <FlirtingModePanel onLearnMore={() => navigate('/?tab=controls')} />
            </aside>
          </div>
        ) : null}

        {tab === 'videos' ? (
          <div className="studio-profile-layout">
            <div className="studio-profile-main">
              <VideosTab
                videos={media.videos}
                loading={media.loading}
                busy={media.busy}
                onUpload={media.addVideo}
                onRemove={media.removeVideo}
              />
            </div>
          </div>
        ) : null}

        {tab === 'photos' ? (
          <div className="studio-profile-layout">
            <div className="studio-profile-main">
              <PhotosTab
                photos={media.photos}
                loading={media.loading}
                busy={media.busy}
                onUpload={media.addPhotos}
                onRemove={media.removePhoto}
              />
            </div>
          </div>
        ) : null}
      </div>

      <div className="studio-profile-save">
        <div className="studio-profile-save__copy" aria-live="polite">
          <strong>{dirty ? 'Unsaved changes' : 'Everything is saved'}</strong>
          <span>
            {uploading
              ? 'Finishing image upload…'
              : dirty
                ? 'Review and save when ready.'
                : 'Your public profile is up to date.'}
          </span>
        </div>
        {editing ? (
          <Button
            onClick={() => void saveProfile()}
            disabled={!dirty || uploading !== null}
            loading={saving}
          >
            Save changes
          </Button>
        ) : null}
      </div>
    </div>
  );
}
