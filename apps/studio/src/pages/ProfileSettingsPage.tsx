import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Input, PageHeader, Skeleton, useToast } from '@friend-live/ui';
import { ApiClientError } from '@friend-live/contracts/client';
import type { CategoryNode } from '@friend-live/contracts';
import { api } from '../api/client';
import { studioApi } from '../api/resources';

export function ProfileSettingsPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [subcategories, setSubcategories] = useState<string[]>([]);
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
      await studioApi.updateProfile({ displayName, bio, categories, subcategories });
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
    <div className="fl-page fl-page--sm">
      <PageHeader title="Profile settings" subtitle="How viewers find you in Discover." />
      <form onSubmit={onSubmit} className="fl-stack">
        {error ? <p className="fl-error" role="alert">{error}</p> : null}
        <Input label="Display name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        <Input label="Bio" value={bio} onChange={(e) => setBio(e.target.value)} />

        <fieldset className="fl-picker">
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
          <fieldset className="fl-picker">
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

        <div className="fl-row">
          <Button type="submit" loading={loading}>Save</Button>
          <Button type="button" variant="ghost" onClick={() => navigate('/')}>Cancel</Button>
        </div>
      </form>
    </div>
  );
}
