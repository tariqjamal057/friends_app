import { useRef, useState } from 'react';
import { CalendarClock, CloudUpload, Eye, Globe, Heart, Lock, Play, Star, Trash2, UserCheck } from 'lucide-react';
import type { FeedAudience, FeedMediaType } from '@friend-live/contracts';
import { Button } from '@friend-live/ui';
import { studioFeedApi } from '../../api/resources';
import { mediaUrl, uploadFile } from '../../api/client';
import { useApi } from '../../lib/useApi';
import { MediaPage } from '../../pages/MediaPage';
import { useToast } from '@friend-live/ui';

const AUDIENCES: { id: FeedAudience; label: string; Icon: typeof Globe }[] = [
  { id: 'public', label: 'Public', Icon: Globe },
  { id: 'followers', label: 'Followers', Icon: UserCheck },
  { id: 'fan_club', label: 'Fan Club', Icon: Star },
  { id: 'paid', label: 'Pay to unlock', Icon: Lock },
];

type Filter = 'all' | FeedMediaType | 'locked';

/**
 * "Feed" — the creator's posts, plus the media library and the schedule that
 * used to sit on their own tabs. One place for "what I have told people
 * about", which is what a creator actually comes here to check.
 */
export function FeedTab() {
  const { toast } = useToast();
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const query = useApi(
    () =>
      studioFeedApi.posts({
        page,
        size: 12,
        ...(filter === 'photo' || filter === 'video' ? { mediaType: filter } : {}),
        ...(filter === 'locked' ? { audience: 'paid' } : {}),
      }),
    [page, filter],
  );

  return (
    <>
      <div className="studio-show__grid studio-show__grid--feed">
        <div className="studio-show__col">
          <PostComposer onPublished={() => query.refetch()} />
        </div>

        <div className="studio-show__col">
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div className="studio-filters" role="group" aria-label="Filter posts">
              {(
                [
                  ['all', 'All'],
                  ['photo', 'Photos'],
                  ['video', 'Videos'],
                  ['locked', 'Locked'],
                ] as [Filter, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={filter === id ? 'is-active' : undefined}
                  aria-pressed={filter === id}
                  onClick={() => {
                    setFilter(id);
                    setPage(1);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="studio-panel__note" style={{ margin: 0 }}>
              <b style={{ color: 'var(--studio-text)' }}>{query.data?.total ?? 0}</b> posts ·{' '}
              <b style={{ color: 'var(--studio-text)' }}>
                {(query.data?.totalViews ?? 0).toLocaleString()}
              </b>{' '}
              total views
            </p>
          </div>

          <div className="studio-feed">
            {(query.data?.items ?? []).map((post) => (
              <article key={post.id} className="studio-feed__card">
                <div className="studio-feed__media">
                  {post.mediaType === 'video' ? (
                    <video src={mediaUrl(post.mediaUrl)} muted playsInline preload="metadata" />
                  ) : (
                    <img src={mediaUrl(post.mediaUrl)} alt={post.caption ?? 'Feed post'} />
                  )}
                  {post.mediaType === 'video' ? (
                    <span className="studio-feed__play" aria-hidden="true">
                      <span>
                        <Play size={16} fill="currentColor" />
                      </span>
                    </span>
                  ) : null}
                  <span className="studio-feed__badge">
                    {post.audience === 'paid' ? `🔒 ${post.priceTokens} tk` : post.audience}
                  </span>
                  <button
                    type="button"
                    className="studio-feed__delete"
                    aria-label="Delete post"
                    onClick={() =>
                      void studioFeedApi
                        .remove(post.id)
                        .then(() => {
                          toast('Post deleted.', 'success');
                          query.refetch();
                        })
                        .catch((e) => toast(e instanceof Error ? e.message : 'Could not delete.', 'error'))
                    }
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
                <div className="studio-feed__meta">
                  <span>
                    <Eye aria-hidden="true" />
                    {post.viewCount}
                  </span>
                  <span>
                    <Heart aria-hidden="true" />
                    {post.likeCount}
                  </span>
                </div>
              </article>
            ))}
            {query.data && query.data.items.length === 0 ? (
              <p className="studio-panel__note" style={{ gridColumn: '1 / -1' }}>
                Nothing here yet. Publish your first post with the composer.
              </p>
            ) : null}
          </div>

          {(query.data?.pages ?? 1) > 1 ? (
            <div className="studio-pager">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Prev
              </button>
              {Array.from({ length: query.data!.pages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={p === page ? 'is-active' : undefined}
                  aria-current={p === page ? 'page' : undefined}
                  onClick={() => setPage(p)}
                >
                  {p}
                </button>
              ))}
              <button
                type="button"
                disabled={page >= query.data!.pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <div style={{ marginTop: 24 }}>
        <MediaPage />
      </div>
    </>
  );
}

/** Create-a-post: media, caption, audience gate, optional schedule. */
function PostComposer({ onPublished }: { onPublished: () => void }) {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [audience, setAudience] = useState<FeedAudience>('public');
  const [price, setPrice] = useState(80);
  const [scheduledFor, setScheduledFor] = useState('');
  const [saving, setSaving] = useState(false);

  function pick(next: File | null) {
    if (!next) return;
    setFile(next);
    setPreview(URL.createObjectURL(next));
  }

  async function publish() {
    if (!file) {
      toast('Choose a photo or video first.', 'error');
      return;
    }
    setSaving(true);
    try {
      const url = await uploadFile(file);
      await studioFeedApi.create({
        mediaUrl: url,
        mediaType: file.type.startsWith('video') ? 'video' : 'photo',
        caption,
        audience,
        priceTokens: audience === 'paid' ? price : 0,
        scheduledFor: scheduledFor || undefined,
      });
      setFile(null);
      setPreview(null);
      setCaption('');
      setScheduledFor('');
      toast(scheduledFor ? 'Post scheduled.' : 'Post published.', 'success');
      onPublished();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not publish.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="studio-panel">
      <div className="studio-panel__head">
        <span className="studio-tile studio-tile--orchid" aria-hidden="true">
          <CalendarClock size={16} />
        </span>
        <h2 className="studio-panel__title">Create a post</h2>
      </div>
      <div className="studio-panel__body">
        <label className="studio-upload-tile">
          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/*"
            className="fl-sr-only"
            style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 }}
            onChange={(e) => pick(e.target.files?.[0] ?? null)}
          />
          {preview ? (
            <img
              src={preview}
              alt="Selected upload preview"
              style={{ width: '100%', maxHeight: 180, borderRadius: 10, objectFit: 'cover' }}
            />
          ) : (
            <>
              <CloudUpload aria-hidden="true" />
              <b>Drop a photo or video here</b>
              <span>JPG, PNG, MP4 · up to 500 MB each</span>
            </>
          )}
        </label>

        <textarea
          className="studio-field"
          rows={3}
          placeholder="Write a caption for your followers…"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          aria-label="Post caption"
        />

        <p className="studio-panel__label">Who can see this?</p>
        <div className="studio-audience-grid">
          {AUDIENCES.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`studio-audience${audience === id ? ' is-active' : ''}`}
              aria-pressed={audience === id}
              onClick={() => setAudience(id)}
            >
              <Icon aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        {audience === 'paid' ? (
          <label style={{ display: 'block' }}>
            <span className="studio-panel__label">Unlock price (tokens)</span>
            <input
              className="studio-field"
              type="number"
              min={0}
              value={price}
              onChange={(e) => setPrice(Number(e.target.value) || 0)}
            />
          </label>
        ) : null}

        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span className="studio-panel__label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <CalendarClock size={16} className="studio-tile--orchid" aria-hidden="true" /> Schedule for later
          </span>
          <input
            type="datetime-local"
            className="studio-field"
            style={{ maxWidth: 220, fontSize: 12 }}
            value={scheduledFor}
            onChange={(e) => setScheduledFor(e.target.value)}
            aria-label="Schedule for later"
          />
        </label>

        <div className="studio-panel__actions">
          <Button onClick={() => void publish()} loading={saving}>
            Publish post
          </Button>
        </div>
      </div>
    </article>
  );
}
