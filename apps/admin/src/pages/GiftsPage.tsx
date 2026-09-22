import { useState } from 'react';
import { Badge, Button, DataTable, EmptyState, ErrorState, Field, Input, PageHeader, Skeleton, useToast } from '@friend-live/ui';
import type { AdminGiftOption } from '../api/resources';
import { adminApi } from '../api/resources';
import { useApi } from '../lib/useApi';

/** Platform sticker/tip options creators can offer in their rooms. */
export function GiftsPage() {
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi(() => adminApi.gifts());
  const [draft, setDraft] = useState({ name: '', icon: '', tokenPrice: '' });
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({ icon: '', tokenPrice: '', active: true });

  const create = async () => {
    if (!draft.name || !Number(draft.tokenPrice)) return;
    setBusy(true);
    try {
      await adminApi.createGift({
        name: draft.name.trim(),
        iconUrl: draft.icon.trim() || undefined,
        tokenPrice: Number(draft.tokenPrice),
      });
      toast('Sticker option created.', 'success');
      setDraft({ name: '', icon: '', tokenPrice: '' });
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not create sticker option.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async (gift: AdminGiftOption) => {
    try {
      await adminApi.updateGift(gift.id, {
        iconUrl: editDraft.icon || gift.iconUrl || undefined,
        tokenPrice: editDraft.tokenPrice ? Number(editDraft.tokenPrice) : gift.tokenPrice,
        active: editDraft.active,
      });
      toast('Sticker option updated.', 'success');
      setEditId(null);
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not update sticker option.', 'error');
    }
  };

  return (
    <div className="fl-page fl-page--lg">
      <PageHeader
        title="Tip stickers"
        subtitle="Standard tip options creators can offer in their rooms — viewers send these as chat stickers."
      />

      <div className="fl-card">
        <div className="fl-card__body fl-stack">
          <strong>New sticker option</strong>
          <div className="fl-form-grid">
            <Field label="Name">
              <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Roses" />
            </Field>
            <Field label="Sticker (emoji)">
              <Input value={draft.icon} onChange={(e) => setDraft({ ...draft, icon: e.target.value })} placeholder="🌹" maxLength={8} />
            </Field>
            <Field label="Price (tokens)">
              <Input
                type="number"
                min={1}
                value={draft.tokenPrice}
                onChange={(e) => setDraft({ ...draft, tokenPrice: e.target.value })}
              />
            </Field>
          </div>
          <div className="fl-row fl-row--end">
            <Button loading={busy} onClick={() => void create()}>
              Create option
            </Button>
          </div>
        </div>
      </div>

      {loading ? (
        <Skeleton height={240} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="No sticker options" description="Create the first standard tip option." />
      ) : (
        <DataTable<AdminGiftOption>
          columns={[
            { key: 'icon', header: 'Sticker', render: (g) => <span style={{ fontSize: 20 }}>{g.iconUrl ?? '🎁'}</span> },
            { key: 'name', header: 'Name', render: (g) => <strong>{g.name}</strong> },
            { key: 'price', header: 'Price', render: (g) => `${g.tokenPrice.toLocaleString()} tokens` },
            { key: 'active', header: 'Status', render: (g) => <Badge variant={g.active ? 'verified' : 'neutral'}>{g.active ? 'active' : 'inactive'}</Badge> },
            {
              key: 'actions',
              header: '',
              render: (g) =>
                editId === g.id ? (
                  <span className="fl-row" style={{ gap: 8 }}>
                    <Input
                      value={editDraft.icon}
                      placeholder="🌹"
                      maxLength={8}
                      onChange={(e) => setEditDraft({ ...editDraft, icon: e.target.value })}
                      style={{ width: 70 }}
                    />
                    <Input
                      type="number"
                      value={editDraft.tokenPrice}
                      onChange={(e) => setEditDraft({ ...editDraft, tokenPrice: e.target.value })}
                      style={{ width: 90 }}
                    />
                    <label className="fl-row" style={{ gap: 4, fontSize: 12 }}>
                      <input type="checkbox" checked={editDraft.active} onChange={(e) => setEditDraft({ ...editDraft, active: e.target.checked })} />
                      active
                    </label>
                    <Button size="sm" onClick={() => void saveEdit(g)}>
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditId(null)}>
                      Cancel
                    </Button>
                  </span>
                ) : (
                  <span className="fl-row" style={{ gap: 8 }}>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditId(g.id);
                        setEditDraft({ icon: g.iconUrl ?? '', tokenPrice: String(g.tokenPrice), active: g.active });
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        try {
                          await adminApi.deleteGift(g.id);
                          refetch();
                        } catch (e) {
                          toast(e instanceof Error ? e.message : 'Could not delete.', 'error');
                        }
                      }}
                    >
                      Delete
                    </Button>
                  </span>
                ),
            },
          ]}
          rows={data}
          rowKey={(g) => g.id}
        />
      )}
    </div>
  );
}
