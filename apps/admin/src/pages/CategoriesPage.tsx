import { useState } from 'react';
import { Badge, Button, EmptyState, ErrorState, Field, Input, PageHeader, Skeleton, useToast } from '@friend-live/ui';
import type { AdminCategoryRow } from '@friend-live/contracts';
import { adminApi } from '../api/resources';
import { useApi } from '../lib/useApi';

export function CategoriesPage() {
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi(() => adminApi.categories());
  const [draft, setDraft] = useState({ name: '', icon: '' });
  const [busy, setBusy] = useState(false);
  const [subDrafts, setSubDrafts] = useState<Record<string, string>>({});
  const [subBusy, setSubBusy] = useState<string | null>(null);

  const create = async () => {
    if (!draft.name.trim()) return;
    setBusy(true);
    try {
      await adminApi.createCategory({ name: draft.name.trim(), icon: draft.icon.trim() || undefined });
      toast('Category created.', 'success');
      setDraft({ name: '', icon: '' });
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not create category.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (row: AdminCategoryRow) => {
    try {
      await adminApi.updateCategory(row.id, { active: !row.active });
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not update category.', 'error');
    }
  };

  const addSubcategory = async (row: AdminCategoryRow) => {
    const name = (subDrafts[row.id] ?? '').trim();
    if (!name) return;
    setSubBusy(row.id);
    try {
      await adminApi.createSubcategory(row.id, { name });
      setSubDrafts((d) => ({ ...d, [row.id]: '' }));
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not create subcategory.', 'error');
    } finally {
      setSubBusy(null);
    }
  };

  const toggleSub = async (row: AdminCategoryRow, slug: string, active: boolean) => {
    const sub = row.subcategories.find((s) => s.slug === slug);
    if (!sub) return;
    setSubBusy(sub.id);
    try {
      await adminApi.updateSubcategory(sub.id, { active: !active });
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not update subcategory.', 'error');
    } finally {
      setSubBusy(null);
    }
  };

  return (
    <div className="fl-page fl-page--md">
      <PageHeader title="Categories" subtitle="Discovery taxonomy for streams and creators." />

      <div className="fl-card">
        <div className="fl-card__body fl-stack">
          <strong>New category</strong>
          <div className="fl-form-grid">
            <Field label="Name">
              <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Comedy" />
            </Field>
            <Field label="Icon (emoji)">
              <Input value={draft.icon} onChange={(e) => setDraft({ ...draft, icon: e.target.value })} placeholder="🎭" maxLength={4} />
            </Field>
          </div>
          <div className="fl-row fl-row--end">
            <Button loading={busy} onClick={() => void create()}>
              Add category
            </Button>
          </div>
        </div>
      </div>

      {loading ? (
        <Skeleton height={240} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="No categories" />
      ) : (
        data.map((c) => (
          <section key={c.id} className="fl-card" style={{ marginBottom: 'var(--fl-space-4)' }}>
            <div className="fl-card__body fl-stack">
              <div className="fl-toolbar">
                <strong>{`${c.icon ?? ''} ${c.name}`.trim()}</strong>
                <div className="fl-row">
                  <Badge variant={c.active ? 'verified' : 'neutral'}>{c.active ? 'active' : 'hidden'}</Badge>
                  <code>{c.slug}</code>
                  <span className="fl-muted fl-num">{String(c.roomCount ?? 0)} rooms</span>
                  <Button size="sm" variant="ghost" onClick={() => void toggleActive(c)}>
                    {c.active ? 'Hide' : 'Show'}
                  </Button>
                </div>
              </div>

              {c.subcategories.length > 0 ? (
                <div className="fl-row fl-row--wrap">
                  {c.subcategories.map((s) => (
                    <span key={s.id} className="fl-row" style={{ gap: 'var(--fl-space-1)' }}>
                      <button
                        type="button"
                        className={`fl-chip-btn${s.active ? '' : ' is-dim'}`}
                        title={s.active ? 'Click to hide' : 'Click to show'}
                        onClick={() => void toggleSub(c, s.slug, s.active)}
                      >
                        {s.name}
                        {!s.active ? ' ·' : ''}
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="fl-muted" style={{ margin: 0, fontSize: 'var(--fl-font-sm)' }}>
                  No subcategories yet.
                </p>
              )}

              <div className="fl-row">
                <Input
                  value={subDrafts[c.id] ?? ''}
                  onChange={(e) => setSubDrafts((d) => ({ ...d, [c.id]: e.target.value }))}
                  placeholder={`New subcategory in ${c.name}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void addSubcategory(c);
                    }
                  }}
                />
                <Button size="sm" variant="secondary" loading={subBusy === c.id} onClick={() => void addSubcategory(c)}>
                  Add
                </Button>
              </div>
            </div>
          </section>
        ))
      )}
    </div>
  );
}
