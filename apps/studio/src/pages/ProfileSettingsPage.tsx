import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Input, Select, Skeleton, Toggle, useToast } from '@friend-live/ui';
import { ApiClientError } from '@friend-live/contracts/client';
import type { CategoryNode } from '@friend-live/contracts';
import { api } from '../api/client';
import { studioApi } from '../api/resources';

const AGE_GROUP_OPTIONS = ['18-24', '25-34', '35-44', '45+'].map((v) => ({ value: v, label: v }));
const ETHNICITY_OPTIONS = ['Asian', 'Black', 'Latina', 'Middle Eastern', 'Mixed', 'South Asian', 'White'].map((v) => ({
  value: v,
  label: v,
}));
const BODY_TYPE_OPTIONS = ['Slim', 'Athletic', 'Curvy', 'Average', 'BBW'].map((v) => ({ value: v, label: v }));
const HAIR_COLOR_OPTIONS = ['Black', 'Brown', 'Blonde', 'Red', 'Other'].map((v) => ({ value: v, label: v }));
const COUNTRY_OPTIONS = [
  'India', 'United States', 'United Kingdom', 'Canada', 'Australia',
  'Brazil', 'Colombia', 'Mexico', 'Spain', 'Italy', 'France',
  'Germany', 'Russia', 'Ukraine', 'Romania', 'Czech Republic',
  'Philippines', 'Thailand', 'Vietnam', 'Japan', 'South Korea',
  'China', 'Nigeria', 'South Africa', 'Kenya', 'Egypt',
  'Turkey', 'UAE', 'Pakistan', 'Bangladesh', 'Indonesia', 'Other',
].map((v) => ({ value: v, label: v }));

export function ProfileSettingsPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [subcategories, setSubcategories] = useState<string[]>([]);
  const [country, setCountry] = useState('');
  const [ageGroup, setAgeGroup] = useState('');
  const [ethnicity, setEthnicity] = useState('');
  const [bodyType, setBodyType] = useState('');
  const [hairColor, setHairColor] = useState('');
  const [privateShows, setPrivateShows] = useState(false);
  const [tree, setTree] = useState<CategoryNode[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [status, treeData] = await Promise.all([
          studioApi.creatorStatus(),
          api.get<CategoryNode[]>('/categories/tree'),
        ]);
        setDisplayName(status.displayName);
        setBio(status.bio ?? '');
        setCategories(status.categories);
        setCountry(status.country ?? '');
        setAgeGroup(status.ageGroup ?? '');
        setEthnicity(status.ethnicity ?? '');
        setBodyType(status.bodyType ?? '');
        setHairColor(status.hairColor ?? '');
        setPrivateShows(status.privateShows);
        // Drop stale subcategory tags whose parent category is no longer selected.
        const validSlugs = new Set(treeData.filter((c) => status.categories.includes(c.slug)).flatMap((c) => c.subcategories.map((s) => s.slug)));
        setSubcategories(status.subcategories.filter((s) => validSlugs.has(s)));
        setTree(treeData);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Could not load profile');
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  const availableSubs = useMemo(() => {
    const selected = new Set(categories);
    return tree.filter((c) => selected.has(c.slug));
  }, [tree, categories]);

  const toggleCategory = (slug: string) => {
    if (categories.includes(slug)) {
      const cat = tree.find((c) => c.slug === slug);
      const removed = new Set((cat?.subcategories ?? []).map((s) => s.slug));
      setCategories(categories.filter((c) => c !== slug));
      setSubcategories(subcategories.filter((s) => !removed.has(s)));
      return;
    }
    setCategories([...categories, slug]);
  };

  const toggleSubcategory = (catSlug: string, subSlug: string) => {
    if (subcategories.includes(subSlug)) {
      setSubcategories(subcategories.filter((s) => s !== subSlug));
      return;
    }
    if (!categories.includes(catSlug)) setCategories([...categories, catSlug]);
    setSubcategories([...subcategories, subSlug]);
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await studioApi.updateProfile({
        displayName,
        bio,
        categories,
        subcategories,
        country,
        ageGroup,
        ethnicity,
        bodyType,
        hairColor,
        privateShows,
      });
      toast('Profile updated.', 'success');
      navigate('/');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Update failed');
    } finally {
      setLoading(false);
    }
  }

  if (!loaded) return <Skeleton height={320} />;

  return (
    <div className="studio-page studio-settings-page">
      <div className="studio-page-heading studio-page-heading--compact">
        <div>
          <p className="studio-kicker">Your public presence</p>
          <h1>My details</h1>
          <p className="studio-page-heading__sub">Shape how viewers discover and remember you.</p>
        </div>
        <button type="button" className="studio-outline-button">Preview profile ↗</button>
      </div>
      <div className="studio-tabs" role="tablist" aria-label="Profile sections">
        <button type="button" className="is-active" role="tab" aria-selected="true">My details</button>
        <button type="button" role="tab" aria-selected="false">My show controls</button>
        <button type="button" role="tab" aria-selected="false">Feed</button>
        <button type="button" role="tab" aria-selected="false">Extensions</button>
        <button type="button" role="tab" aria-selected="false">Referral program</button>
      </div>
      <div className="studio-settings-grid">
      <form onSubmit={onSubmit} className="studio-settings-form">
        {error ? <p className="fl-error" role="alert">{error}</p> : null}
        <section className="studio-form-card">
          <div className="studio-card-heading"><div><p className="studio-kicker">Profile identity</p><h2>How viewers see you</h2></div><span className="studio-card-heading__icon">✎</span></div>
          <div className="studio-form-card__body">
            <Input label="Display name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            <Input label="Bio" value={bio} onChange={(e) => setBio(e.target.value)} />
          </div>
        </section>

        <fieldset className="studio-form-card studio-fieldset">
          <legend className="fl-eyebrow">Specials</legend>
          <div className="fl-stack" style={{ gap: 'var(--fl-space-3)' }}>
            <Select
              label="Country"
              value={country}
              options={[{ value: '', label: 'Select country' }, ...COUNTRY_OPTIONS]}
              onChange={(e) => setCountry(e.target.value)}
            />
            <Select
              label="Age"
              value={ageGroup}
              options={[{ value: '', label: 'Select age range' }, ...AGE_GROUP_OPTIONS]}
              onChange={(e) => setAgeGroup(e.target.value)}
            />
            <Select
              label="Ethnicity"
              value={ethnicity}
              options={[{ value: '', label: 'Select ethnicity' }, ...ETHNICITY_OPTIONS]}
              onChange={(e) => setEthnicity(e.target.value)}
            />
            <Select
              label="Body type"
              value={bodyType}
              options={[{ value: '', label: 'Select body type' }, ...BODY_TYPE_OPTIONS]}
              onChange={(e) => setBodyType(e.target.value)}
            />
            <Select
              label="Hair color"
              value={hairColor}
              options={[{ value: '', label: 'Select hair color' }, ...HAIR_COLOR_OPTIONS]}
              onChange={(e) => setHairColor(e.target.value)}
            />
            <div className="fl-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="fl-label">Private shows</span>
              <Toggle checked={privateShows} onChange={setPrivateShows} label="Private shows" />
            </div>
          </div>
        </fieldset>

        <fieldset className="studio-form-card studio-fieldset">
          <legend className="fl-eyebrow">Categories</legend>
          <div className="fl-row fl-row--wrap">
            {tree.map((c) => (
              <button
                key={c.slug}
                type="button"
                className={`fl-chip-btn${categories.includes(c.slug) ? ' is-active' : ''}`}
                aria-pressed={categories.includes(c.slug)}
                onClick={() => toggleCategory(c.slug)}
              >
                {c.icon ? `${c.icon} ` : ''}
                {c.name}
              </button>
            ))}
          </div>
        </fieldset>

        {availableSubs.length > 0 ? (
          <fieldset className="studio-form-card studio-fieldset">
            <legend className="fl-eyebrow">Subcategories</legend>
            {availableSubs.map((c) => (
              <div key={c.slug} className="fl-stack" style={{ gap: 'var(--fl-space-2)' }}>
                <strong>{c.name}</strong>
                <div className="fl-row fl-row--wrap">
                  {c.subcategories.map((s) => (
                    <button
                      key={s.slug}
                      type="button"
                      className={`fl-chip-btn${subcategories.includes(s.slug) ? ' is-active' : ''}`}
                      aria-pressed={subcategories.includes(s.slug)}
                      onClick={() => toggleSubcategory(c.slug, s.slug)}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </fieldset>
        ) : null}

        <div className="studio-form-actions">
          <Button type="submit" loading={loading}>Save</Button>
          <Button type="button" variant="ghost" onClick={() => navigate('/')}>Cancel</Button>
        </div>
      </form>
      <aside className="studio-settings-aside">
        <section className="studio-side-card studio-profile-preview-card">
          <div className="studio-card-heading"><div><p className="studio-kicker">Live preview</p><h2>Your profile card</h2></div><span className="studio-card-heading__icon">↗</span></div>
          <div className="studio-profile-preview">
            <div className="studio-profile-preview__avatar"><span>{displayName.slice(0, 1).toUpperCase() || 'C'}</span></div>
            <strong>{displayName || 'Your display name'}</strong>
            <span>@{displayName ? displayName.toLowerCase().replace(/\s+/g, '') : 'yourhandle'}</span>
            <p>{bio || 'Add a short bio so viewers know what makes your room worth staying for.'}</p>
            <div className="studio-preview-tags"><span>{country || 'Location'}</span><span>{ageGroup || 'Age range'}</span></div>
          </div>
        </section>
        <section className="studio-side-card">
          <div className="studio-card-heading"><div><p className="studio-kicker">Profile checklist</p><h2>Build trust faster</h2></div></div>
          <div className="studio-check-list"><div><span className="studio-check-list__done">✓</span><span>Display name</span></div><div><span className={bio ? 'studio-check-list__done' : 'studio-check-list__pending'}>{bio ? '✓' : '!'}</span><span>Add a bio</span></div><div><span className={categories.length ? 'studio-check-list__done' : 'studio-check-list__pending'}>{categories.length ? '✓' : '!'}</span><span>Choose interests</span></div><div><span className={country ? 'studio-check-list__done' : 'studio-check-list__pending'}>{country ? '✓' : '!'}</span><span>Add your location</span></div></div>
        </section>
        <section className="studio-side-card studio-tip-card"><span className="studio-tip-card__mark">✦</span><div><strong>Make your first impression count</strong><p>A clear profile and a specific interest help the right viewers find you.</p></div></section>
      </aside>
      </div>
    </div>
  );
}
