import { useState } from 'react';
import { Badge, Button, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Select, Skeleton, useToast } from '@friend-live/ui';
import type { AdminCategoryRow, AdminUserRow, HomeSectionConfig, HomeSectionType } from '@friend-live/contracts';
import { adminApi } from '../api/resources';
import { useApi } from '../lib/useApi';

const TYPE_OPTIONS: Array<{ value: HomeSectionType; label: string }> = [
  { value: 'top_viewed', label: 'Top Viewed (constant)' },
  { value: 'recently_opened', label: 'Recently Opened (constant)' },
  { value: 'recommendations', label: 'App Recommendation (constant)' },
  { value: 'category', label: 'Category (pick a category)' },
  { value: 'subcategory', label: 'Subcategory (pick a subcategory)' },
  { value: 'models', label: 'Models (pick specific creators)' },
];

const TYPE_BADGE: Record<HomeSectionType, string> = {
  top_viewed: 'Top Viewed',
  recently_opened: 'Recently Opened',
  recommendations: 'Recommendation',
  category: 'Category',
  subcategory: 'Subcategory',
  models: 'Models',
};

interface SectionDraft {
  id?: string;
  title: string;
  type: HomeSectionType;
  categoryId: string;
  subcategoryId: string;
  creatorIds: string[];
  creators: Array<{ id: string; displayName?: string | null; handle?: string | null }>;
  take: number;
  active: boolean;
}

const EMPTY_DRAFT: SectionDraft = {
  title: '',
  type: 'top_viewed',
  categoryId: '',
  subcategoryId: '',
  creatorIds: [],
  creators: [],
  take: 12,
  active: true,
};

export function HomeSectionsPage() {
  const { toast } = useToast();
  const sections = useApi(() => adminApi.homeSections());
  const categories = useApi(() => adminApi.categories());

  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<SectionDraft>(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);
  const [reordering, setReordering] = useState(false);

  // Creator search state
  const [creatorQuery, setCreatorQuery] = useState('');
  const [creatorResults, setCreatorResults] = useState<AdminUserRow[]>([]);
  const [creatorSearching, setCreatorSearching] = useState(false);

  const openCreate = () => {
    setDraft(EMPTY_DRAFT);
    setModalOpen(true);
  };

  const openEdit = (s: HomeSectionConfig) => {
    setDraft({
      id: s.id,
      title: s.title,
      type: s.type,
      categoryId: s.categoryId ?? '',
      subcategoryId: s.subcategoryId ?? '',
      creatorIds: s.creatorIds,
      creators: s.creators ?? [],
      take: s.take,
      active: s.active,
    });
    setModalOpen(true);
  };

  const save = async () => {
    if (!draft.title.trim()) return;
    setBusy(true);
    try {
      const input = {
        title: draft.title.trim(),
        type: draft.type,
        categoryId: ['category', 'subcategory'].includes(draft.type) && draft.categoryId ? draft.categoryId : undefined,
        subcategoryId: draft.type === 'subcategory' && draft.subcategoryId ? draft.subcategoryId : undefined,
        creatorIds: draft.type === 'models' ? draft.creatorIds : undefined,
        take: draft.take,
        active: draft.active,
      };
      if (draft.id) {
        await adminApi.updateHomeSection(draft.id, input);
        toast('Section updated.', 'success');
      } else {
        await adminApi.createHomeSection(input);
        toast('Section created.', 'success');
      }
      setModalOpen(false);
      sections.refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save section.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (s: HomeSectionConfig) => {
    try {
      await adminApi.updateHomeSection(s.id, { active: !s.active });
      sections.refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not update section.', 'error');
    }
  };

  const remove = async (s: HomeSectionConfig) => {
    if (!window.confirm(`Delete section "${s.title}"?`)) return;
    try {
      await adminApi.deleteHomeSection(s.id);
      toast('Section deleted.', 'success');
      sections.refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not delete section.', 'error');
    }
  };

  const move = async (index: number, dir: -1 | 1) => {
    const list = sections.data ?? [];
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    const ids = list.map((s) => s.id);
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    setReordering(true);
    try {
      await adminApi.reorderHomeSections(ids);
      await sections.refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not reorder sections.', 'error');
    } finally {
      setReordering(false);
    }
  };

  const searchCreators = async () => {
    if (!creatorQuery.trim()) return;
    setCreatorSearching(true);
    try {
      const res = await adminApi.users({ role: 'creator', query: creatorQuery.trim() });
      setCreatorResults(res.items);
    } catch {
      setCreatorResults([]);
    } finally {
      setCreatorSearching(false);
    }
  };

  const addCreator = (u: AdminUserRow) => {
    if (draft.creatorIds.includes(u.id)) return;
    setDraft((d) => ({
      ...d,
      creatorIds: [...d.creatorIds, u.id],
      creators: [...d.creators, { id: u.id, displayName: u.displayName, handle: null }],
    }));
  };

  const removeCreator = (id: string) => {
    setDraft((d) => ({
      ...d,
      creatorIds: d.creatorIds.filter((c) => c !== id),
      creators: d.creators.filter((c) => c.id !== id),
    }));
  };

  const categoryList: AdminCategoryRow[] = categories.data ?? [];
  const selectedCategory = categoryList.find((c) => c.id === draft.categoryId);

  const scopeLabel = (s: HomeSectionConfig): string => {
    if (s.type === 'category') return s.categoryName ?? '—';
    if (s.type === 'subcategory') return [s.categoryName, s.subcategoryName].filter(Boolean).join(' · ') || '—';
    if (s.type === 'models') return `${s.creatorIds.length} model(s)`;
    return 'Dynamic';
  };

  return (
    <div className="fl-page fl-page--md">
      <PageHeader title="Home Sections" subtitle="Configure the dynamic sections shown on the viewer homepage." />

      <div className="fl-toolbar">
        <span className="fl-muted">Sections render top to bottom in this order.</span>
        <Button size="sm" onClick={openCreate}>New section</Button>
      </div>

      {sections.loading ? (
        <Skeleton height={320} />
      ) : sections.error ? (
        <ErrorState message={sections.error} retryLabel="Retry" onRetry={sections.refetch} />
      ) : !sections.data || sections.data.length === 0 ? (
        <EmptyState title="No sections" description="Create the first homepage section." actionLabel="New section" onAction={openCreate} />
      ) : (
        sections.data.map((s, i) => (
          <section key={s.id} className="fl-card" style={{ marginBottom: 'var(--fl-space-3)' }}>
            <div className="fl-card__body fl-stack">
              <div className="fl-toolbar">
                <strong>{s.title}</strong>
                <div className="fl-row">
                  <Badge variant="neutral">{TYPE_BADGE[s.type]}</Badge>
                  <Badge variant={s.active ? 'verified' : 'neutral'}>{s.active ? 'active' : 'hidden'}</Badge>
                  <code>{s.slug}</code>
                  <span className="fl-muted fl-num">{String(s.take)} items</span>
                  <span className="fl-muted">{scopeLabel(s)}</span>
                  <Button size="sm" variant="ghost" disabled={reordering || i === 0} onClick={() => void move(i, -1)}>↑</Button>
                  <Button size="sm" variant="ghost" disabled={reordering || i === (sections.data?.length ?? 0) - 1} onClick={() => void move(i, 1)}>↓</Button>
                  <Button size="sm" variant="ghost" onClick={() => void toggleActive(s)}>{s.active ? 'Hide' : 'Show'}</Button>
                  <Button size="sm" variant="secondary" onClick={() => openEdit(s)}>Edit</Button>
                  <Button size="sm" variant="danger" onClick={() => void remove(s)}>Delete</Button>
                </div>
              </div>
            </div>
          </section>
        ))
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={draft.id ? 'Edit section' : 'New section'}>
        <div className="fl-stack">
          <Field label="Title">
            <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Top Viewed" />
          </Field>

          <Field label="Type">
            <Select
              value={draft.type}
              onChange={(e) => setDraft({ ...draft, type: e.target.value as HomeSectionType })}
              options={TYPE_OPTIONS}
            />
          </Field>

          {['category', 'subcategory'].includes(draft.type) && (
            <Field label="Category">
              <Select
                value={draft.categoryId}
                onChange={(e) => setDraft({ ...draft, categoryId: e.target.value, subcategoryId: '' })}
                options={[{ value: '', label: 'Select a category…' }, ...categoryList.map((c) => ({ value: c.id, label: c.name }))]}
              />
            </Field>
          )}

          {draft.type === 'subcategory' && (
            <Field label="Subcategory">
              <Select
                value={draft.subcategoryId}
                onChange={(e) => setDraft({ ...draft, subcategoryId: e.target.value })}
                options={[
                  { value: '', label: 'Select a subcategory…' },
                  ...(selectedCategory?.subcategories ?? []).map((sub) => ({ value: sub.id, label: sub.name })),
                ]}
              />
            </Field>
          )}

          {draft.type === 'models' && (
            <div className="fl-stack">
              <Field label="Models (creators shown in this section)">
                <div className="fl-row">
                  <Input
                    value={creatorQuery}
                    onChange={(e) => setCreatorQuery(e.target.value)}
                    placeholder="Search creators by name or email"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void searchCreators();
                      }
                    }}
                  />
                  <Button size="sm" variant="secondary" loading={creatorSearching} onClick={() => void searchCreators()}>
                    Search
                  </Button>
                </div>
              </Field>
              {draft.creators.length > 0 && (
                <div className="fl-row fl-row--wrap">
                  {draft.creators.map((c) => (
                    <button key={c.id} type="button" className="fl-chip-btn" onClick={() => removeCreator(c.id)} title="Click to remove">
                      {c.displayName || c.handle || c.id} ×
                    </button>
                  ))}
                </div>
              )}
              {creatorResults.length > 0 && (
                <div className="fl-stack" style={{ maxHeight: 200, overflowY: 'auto' }}>
                  {creatorResults.map((u) => (
                    <div key={u.id} className="fl-row fl-row--end">
                      <span>{u.displayName || u.email || u.id}</span>
                      <Button size="sm" variant="ghost" disabled={draft.creatorIds.includes(u.id)} onClick={() => addCreator(u)}>
                        {draft.creatorIds.includes(u.id) ? 'Added' : 'Add'}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <Field label="Items to show">
            <Input
              type="number"
              min={1}
              max={40}
              value={String(draft.take)}
              onChange={(e) => setDraft({ ...draft, take: Math.max(1, Math.min(40, Number(e.target.value) || 12)) })}
            />
          </Field>

          <div className="fl-row fl-row--end">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button loading={busy} onClick={() => void save()}>{draft.id ? 'Save changes' : 'Create section'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
