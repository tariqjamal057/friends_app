import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronDown,
  ExternalLink,
  LockKeyhole,
  MapPin,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { Button, Input, Select, Skeleton, Toggle, useToast } from '@friend-live/ui';
import { ApiClientError } from '@friend-live/contracts/client';
import type { CategoryNode, VerificationStatus } from '@friend-live/contracts';
import { api, mediaUrl, uploadFile } from '../api/client';
import { studioApi } from '../api/resources';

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
].map((value) => ({
  value,
  label: value,
}));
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

type CreatorStatus = Awaited<ReturnType<typeof studioApi.creatorStatus>>;
type MediaKind = 'avatar' | 'banner';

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
  privateShows: boolean;
}

const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  unverified: 'Not verified',
  pending: 'Under review',
  verified: 'Verified',
  rejected: 'Verification needs attention',
};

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
    privateShows: status.privateShows,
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

export function ProfileSettingsPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [savedForm, setSavedForm] = useState<ProfileForm | null>(null);
  const [profileStatus, setProfileStatus] = useState<CreatorStatus | null>(null);
  const [tree, setTree] = useState<CategoryNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<MediaKind | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    void (async () => {
      try {
        const [status, categoryTree] = await Promise.all([
          studioApi.creatorStatus(),
          api.get<CategoryNode[]>('/categories/tree'),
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

  const selectedCategoryLabels = useMemo(() => {
    if (!form) return [];
    return form.categories.map(
      (slug) => tree.find((category) => category.slug === slug)?.name ?? labelFromSlug(slug),
    );
  }, [form, tree]);

  const availableSubs = useMemo(() => {
    if (!form) return [];
    const selected = new Set(form.categories);
    return tree.filter((category) => selected.has(category.slug));
  }, [form, tree]);

  const completionItems = useMemo(() => {
    if (!form) return [];
    return [
      { label: 'Profile photo', complete: Boolean(form.avatarUrl) },
      { label: 'Display name', complete: Boolean(form.displayName.trim()) },
      { label: 'Short bio', complete: Boolean(form.bio.trim()) },
      { label: 'Category', complete: form.categories.length > 0 },
      { label: 'Location', complete: Boolean(form.country) },
      { label: 'Language', complete: form.languages.length > 0 },
    ];
  }, [form]);

  const completedCount = completionItems.filter((item) => item.complete).length;
  const completionPercent = completionItems.length
    ? Math.round((completedCount / completionItems.length) * 100)
    : 0;
  const handle = profileStatus?.handle ?? '';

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
    const categories = form.categories.includes(categorySlug)
      ? form.categories
      : [...form.categories, categorySlug];
    patch({
      categories,
      subcategories: toggleValue(form.subcategories, subcategorySlug),
    });
  }

  async function onMediaUpload(kind: MediaKind, files: FileList) {
    const file = files[0];
    if (!file || !form) return;
    if (!file.type.startsWith('image/')) {
      setSaveError('Choose a valid image file.');
      return;
    }

    setUploading(kind);
    setSaveError(null);
    try {
      const url = await uploadFile(file);
      patch(kind === 'avatar' ? { avatarUrl: url } : { bannerUrl: url });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Image upload failed.');
    } finally {
      setUploading(null);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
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
      toast('Profile saved.', 'success');
    } catch (error) {
      setSaveError(
        error instanceof ApiClientError ? error.message : 'Could not save your profile.',
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="studio-page studio-profile-page">
        <Skeleton height={560} />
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

  return (
    <div className="studio-page studio-profile-page">
      <header className="studio-profile-header">
        <div className="studio-profile-header__copy">
          <button type="button" className="studio-profile-back" onClick={() => navigate('/')}>
            <ArrowLeft size={15} strokeWidth={1.9} aria-hidden="true" />
            <span>Back to studio</span>
          </button>
          <p className="studio-kicker">Creator profile</p>
          <h1>Make your first impression feel like you.</h1>
          <p>
            Keep the public essentials clear. Optional details and availability stay tucked away
            until you need them.
          </p>
        </div>
        <div className="studio-profile-header__actions">
          <span
            className={`studio-profile-save-state${dirty ? ' is-dirty' : ''}`}
            aria-live="polite"
          >
            <i aria-hidden="true" />
            {dirty ? 'Unsaved changes' : 'Everything is saved'}
          </span>
          <Button
            type="submit"
            form="creator-profile-form"
            disabled={!dirty || uploading !== null}
            loading={saving}
          >
            Save changes
          </Button>
        </div>
      </header>

      <div className="studio-profile-layout">
        <form id="creator-profile-form" className="studio-profile-form" onSubmit={onSubmit}>
          {saveError ? (
            <p className="studio-profile-error" role="alert">
              {saveError}
            </p>
          ) : null}

          <section className="studio-profile-card">
            <div className="studio-profile-card__heading">
              <div>
                <p>Identity</p>
                <h2>Your profile, at a glance</h2>
              </div>
              <span className="studio-profile-card__icon">
                <UserRound size={18} strokeWidth={1.7} aria-hidden="true" />
              </span>
            </div>
            <div className="studio-profile-card__body">
              <div className="studio-profile-media-grid">
                <div className="studio-profile-media-item">
                  <div className="studio-profile-avatar-edit">
                    {form.avatarUrl ? (
                      <img src={mediaUrl(form.avatarUrl)} alt="Current profile photo" />
                    ) : (
                      <UserRound size={28} strokeWidth={1.5} aria-hidden="true" />
                    )}
                  </div>
                  <div className="studio-profile-media-item__copy">
                    <strong>Profile photo</strong>
                    <span>Your clearest, most recent photo.</span>
                    <label className="studio-profile-upload">
                      <Camera size={14} strokeWidth={1.8} aria-hidden="true" />
                      <span>
                        {uploading === 'avatar'
                          ? 'Uploading…'
                          : form.avatarUrl
                            ? 'Change photo'
                            : 'Add photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploading !== null}
                        onChange={(event) => {
                          if (event.target.files) void onMediaUpload('avatar', event.target.files);
                          event.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="studio-profile-media-item">
                  <div className="studio-profile-banner-edit">
                    {form.bannerUrl ? (
                      <img src={mediaUrl(form.bannerUrl)} alt="Current profile cover" />
                    ) : (
                      <Camera size={25} strokeWidth={1.5} aria-hidden="true" />
                    )}
                  </div>
                  <div className="studio-profile-media-item__copy">
                    <strong>Cover image</strong>
                    <span>A wide image gives your profile more room to breathe.</span>
                    <label className="studio-profile-upload">
                      <Camera size={14} strokeWidth={1.8} aria-hidden="true" />
                      <span>
                        {uploading === 'banner'
                          ? 'Uploading…'
                          : form.bannerUrl
                            ? 'Change cover'
                            : 'Add cover'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploading !== null}
                        onChange={(event) => {
                          if (event.target.files) void onMediaUpload('banner', event.target.files);
                          event.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="studio-profile-field-grid studio-profile-field-grid--two">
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

              <div className="studio-profile-field">
                <div className="studio-profile-field__label-row">
                  <label className="fl-label" htmlFor="creator-profile-bio">
                    Bio
                  </label>
                  <span>{form.bio.length}/500</span>
                </div>
                <textarea
                  id="creator-profile-bio"
                  className="fl-input studio-profile-textarea"
                  value={form.bio}
                  maxLength={500}
                  rows={4}
                  placeholder="Tell viewers what makes your room worth staying for."
                  onChange={(event) => patch({ bio: event.target.value })}
                />
                <span className="fl-hint">Keep it specific and conversational.</span>
              </div>
            </div>
          </section>

          <section className="studio-profile-card">
            <div className="studio-profile-card__heading">
              <div>
                <p>Discovery</p>
                <h2>Help the right viewers find you</h2>
              </div>
              <span className="studio-profile-card__icon">
                <MapPin size={18} strokeWidth={1.7} aria-hidden="true" />
              </span>
            </div>
            <div className="studio-profile-card__body">
              <div className="studio-profile-field-grid studio-profile-field-grid--two">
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
                <div className="studio-profile-choices" role="group" aria-label="Categories">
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
                {form.categories.length === 0 ? (
                  <span className="fl-hint">Choose at least one category.</span>
                ) : null}
              </div>

              {availableSubs.length > 0 ? (
                <div className="studio-profile-subcategories">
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
                </div>
              ) : null}
            </div>
          </section>

          <section className="studio-profile-card studio-profile-availability">
            <div className="studio-profile-card__heading">
              <div>
                <p>Availability</p>
                <h2>Private show requests</h2>
              </div>
              <span className="studio-profile-card__icon">
                <Camera size={18} strokeWidth={1.7} aria-hidden="true" />
              </span>
            </div>
            <div className="studio-profile-toggle-row">
              <div>
                <strong>{form.privateShows ? 'Open to requests' : 'Requests are paused'}</strong>
                <span>
                  {form.privateShows
                    ? 'Viewers can ask to book a private show.'
                    : 'Turn this on whenever you are ready to receive requests.'}
                </span>
              </div>
              <Toggle
                checked={form.privateShows}
                onChange={(checked) => patch({ privateShows: checked })}
                label="Accept private show requests"
              />
            </div>
          </section>

          <details className="studio-profile-card studio-profile-details">
            <summary>
              <span className="studio-profile-details__label">
                <span className="studio-profile-card__icon">
                  <LockKeyhole size={17} strokeWidth={1.7} aria-hidden="true" />
                </span>
                <span>
                  <strong>Additional details</strong>
                  <small>Optional profile information</small>
                </span>
              </span>
              <ChevronDown
                className="studio-profile-details__chevron"
                size={18}
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </summary>
            <div className="studio-profile-card__body">
              <p className="studio-profile-details__intro">
                Only add details you are comfortable sharing on your public profile.
              </p>
              <div className="studio-profile-field-grid studio-profile-field-grid--two">
                <Select
                  label="Age range"
                  value={form.ageGroup}
                  options={[{ value: '', label: 'Prefer not to say' }, ...AGE_GROUP_OPTIONS]}
                  onChange={(event) => patch({ ageGroup: event.target.value })}
                />
                <Select
                  label="Ethnicity"
                  value={form.ethnicity}
                  options={[{ value: '', label: 'Prefer not to say' }, ...ETHNICITY_OPTIONS]}
                  onChange={(event) => patch({ ethnicity: event.target.value })}
                />
                <Select
                  label="Body type"
                  value={form.bodyType}
                  options={[{ value: '', label: 'Prefer not to say' }, ...BODY_TYPE_OPTIONS]}
                  onChange={(event) => patch({ bodyType: event.target.value })}
                />
                <Select
                  label="Hair color"
                  value={form.hairColor}
                  options={[{ value: '', label: 'Prefer not to say' }, ...HAIR_COLOR_OPTIONS]}
                  onChange={(event) => patch({ hairColor: event.target.value })}
                />
              </div>
            </div>
          </details>
        </form>

        <aside className="studio-profile-aside">
          <section className="studio-profile-preview-card">
            <div className="studio-profile-preview-card__heading">
              <div>
                <p>Public preview</p>
                <h2>What viewers will see</h2>
              </div>
              <span
                className={`studio-profile-verification studio-profile-verification--${profileStatus?.verificationStatus ?? 'unverified'}`}
              >
                <ShieldCheck size={13} strokeWidth={1.9} aria-hidden="true" />
                {VERIFICATION_LABELS[profileStatus?.verificationStatus ?? 'unverified']}
              </span>
            </div>

            <div className="studio-public-preview">
              <div className="studio-public-preview__cover">
                {form.bannerUrl ? (
                  <img src={mediaUrl(form.bannerUrl)} alt="" />
                ) : (
                  <div className="studio-public-preview__cover-empty">
                    <Camera size={22} strokeWidth={1.5} aria-hidden="true" />
                  </div>
                )}
              </div>
              <div className="studio-public-preview__avatar">
                {form.avatarUrl ? (
                  <img src={mediaUrl(form.avatarUrl)} alt="" />
                ) : (
                  <span>{(form.displayName || 'C').slice(0, 1).toUpperCase()}</span>
                )}
              </div>
              <div className="studio-public-preview__body">
                <strong>{form.displayName || 'Your display name'}</strong>
                <span>{handle ? `@${handle}` : '@yourhandle'}</span>
                <p>{form.bio || 'Your short bio will appear here.'}</p>
                {selectedCategoryLabels.length > 0 ? (
                  <div className="studio-public-preview__tags">
                    {selectedCategoryLabels.slice(0, 3).map((label) => (
                      <span key={label}>{label}</span>
                    ))}
                    {selectedCategoryLabels.length > 3 ? (
                      <span>+{selectedCategoryLabels.length - 3}</span>
                    ) : null}
                  </div>
                ) : null}
                <div className="studio-public-preview__meta">
                  <span>
                    <MapPin size={13} strokeWidth={1.8} aria-hidden="true" />{' '}
                    {form.country || 'Add location'}
                  </span>
                  <span>{form.languages.slice(0, 2).join(', ') || 'Add languages'}</span>
                </div>
              </div>
            </div>

            {handle ? (
              <a
                className="studio-profile-preview-link"
                href={publicProfileUrl(handle)}
                target="_blank"
                rel="noreferrer"
              >
                View public profile
                <ExternalLink size={14} strokeWidth={1.8} aria-hidden="true" />
              </a>
            ) : null}
          </section>

          <section className="studio-profile-readiness">
            <div className="studio-profile-readiness__heading">
              <div>
                <p>Profile readiness</p>
                <h2>{completionPercent}% complete</h2>
              </div>
              <strong>
                {completedCount}/{completionItems.length}
              </strong>
            </div>
            <div className="studio-profile-progress" aria-label={`${completionPercent}% complete`}>
              <span style={{ width: `${completionPercent}%` }} />
            </div>
            <div className="studio-profile-check-list">
              {completionItems.map((item) => (
                <div key={item.label} className={item.complete ? 'is-complete' : ''}>
                  <span>
                    {item.complete ? (
                      <Check size={12} strokeWidth={2.2} aria-hidden="true" />
                    ) : null}
                  </span>
                  <strong>{item.label}</strong>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>

      <div className="studio-profile-mobile-save">
        <div aria-live="polite">
          <strong>{dirty ? 'Unsaved changes' : 'Profile saved'}</strong>
          <span>
            {uploading
              ? 'Finishing image upload…'
              : dirty
                ? 'Review and save when ready.'
                : 'Your public profile is up to date.'}
          </span>
        </div>
        <Button
          type="submit"
          form="creator-profile-form"
          disabled={!dirty || uploading !== null}
          loading={saving}
        >
          Save
        </Button>
      </div>
    </div>
  );
}
