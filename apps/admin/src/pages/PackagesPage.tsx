import { useState } from 'react';
import { Badge, Button, DataTable, EmptyState, ErrorState, Field, Input, PageHeader, Skeleton, useToast } from '@friend-live/ui';
import type { TokenPackage } from '@friend-live/contracts';
import { adminApi } from '../api/resources';
import { useApi } from '../lib/useApi';

export function PackagesPage() {
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi(() => adminApi.packages());
  const [draft, setDraft] = useState({ name: '', tokens: '', bonusTokens: '', priceInr: '' });
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({ priceInr: '', active: true });

  const create = async () => {
    if (!draft.name || !Number(draft.tokens) || !Number(draft.priceInr)) return;
    setBusy(true);
    try {
      await adminApi.createPackage({
        name: draft.name,
        tokens: Number(draft.tokens),
        bonusTokens: Number(draft.bonusTokens) || 0,
        priceInr: Number(draft.priceInr),
      });
      toast('Package created.', 'success');
      setDraft({ name: '', tokens: '', bonusTokens: '', priceInr: '' });
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not create package.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async (pkg: TokenPackage) => {
    try {
      await adminApi.updatePackage(pkg.id, {
        priceInr: editDraft.priceInr ? Number(editDraft.priceInr) : pkg.priceInr,
        active: editDraft.active,
      });
      toast('Package updated.', 'success');
      setEditingId(null);
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not update package.', 'error');
    }
  };

  return (
    <div className="fl-page fl-page--lg">
      <PageHeader title="Token packages" subtitle="What viewers can buy in the wallet." />

      <div className="fl-card">
        <div className="fl-card__body fl-stack">
          <strong>New package</strong>
          <div className="fl-form-grid">
            <Field label="Name">
              <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Mega Fan" />
            </Field>
            <Field label="Tokens">
              <Input type="number" min={1} value={draft.tokens} onChange={(e) => setDraft({ ...draft, tokens: e.target.value })} />
            </Field>
            <Field label="Bonus tokens">
              <Input type="number" min={0} value={draft.bonusTokens} onChange={(e) => setDraft({ ...draft, bonusTokens: e.target.value })} />
            </Field>
            <Field label="Price (₹)">
              <Input type="number" min={1} value={draft.priceInr} onChange={(e) => setDraft({ ...draft, priceInr: e.target.value })} />
            </Field>
          </div>
          <div className="fl-row fl-row--end">
            <Button loading={busy} onClick={() => void create()}>
              Create package
            </Button>
          </div>
        </div>
      </div>

      {loading ? (
        <Skeleton height={240} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="No packages" description="Create the first token package." />
      ) : (
        <DataTable<TokenPackage>
          columns={[
            { key: 'name', header: 'Name', render: (p) => <strong>{p.name}</strong> },
            { key: 'tokens', header: 'Tokens', render: (p) => `${p.tokens.toLocaleString()} + ${p.bonusTokens} bonus` },
            { key: 'price', header: 'Price', render: (p) => `₹${p.priceInr}` },
            { key: 'active', header: 'Status', render: (p) => <Badge variant={p.popular ? 'live' : p.active ? 'verified' : 'neutral'}>{p.popular ? 'popular' : p.active ? 'active' : 'inactive'}</Badge> },
            {
              key: 'actions',
              header: '',
              render: (p) =>
                editingId === p.id ? (
                  <span className="fl-row" style={{ gap: 8 }}>
                    <Input
                      type="number"
                      value={editDraft.priceInr}
                      placeholder={`₹${p.priceInr}`}
                      onChange={(e) => setEditDraft({ ...editDraft, priceInr: e.target.value })}
                      style={{ width: 100 }}
                    />
                    <Button size="sm" onClick={() => void saveEdit(p)}>
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                      Cancel
                    </Button>
                  </span>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditingId(p.id);
                      setEditDraft({ priceInr: String(p.priceInr), active: p.active });
                    }}
                  >
                    Edit
                  </Button>
                ),
            },
          ]}
          rows={data}
          rowKey={(p) => p.id}
        />
      )}
    </div>
  );
}
