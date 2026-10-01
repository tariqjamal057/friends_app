import { useState } from 'react';
import {
  BadgeCheck,
  Copy,
  Download,
  Gift,
  Link as LinkIcon,
  Mail,
  MessageCircle,
  MousePointerClick,
  QrCode,
  Send,
  UserPlus,
} from 'lucide-react';
import { Button, Skeleton, ErrorState } from '@friend-live/ui';
import { referralApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';
import { mediaUrl } from '../../api/client';
import { Panel } from '../ShowSettingsPrimitives';

const STATUS_CLASS: Record<string, string> = {
  live: 'studio-status--live',
  verifying: 'studio-status--verifying',
  signed_up: 'studio-status--signed_up',
};

/** Share targets. Each opens the invite link with a prefilled message. */
const SHARE = [
  { id: 'whatsapp', label: 'WhatsApp', Icon: MessageCircle },
  { id: 'telegram', label: 'Telegram', Icon: Send },
  { id: 'x', label: 'X', Icon: XIcon },
  { id: 'email', label: 'Email', Icon: Mail },
  { id: 'qr', label: 'QR code', Icon: QrCode },
] as const;

function XIcon(props: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={props.size ?? 14} height={props.size ?? 14} fill="currentColor" aria-hidden="true">
      <path d="M18.9 2H22l-7.3 8.4L23.2 22h-6.7l-5.2-6.9L5.4 22H2.3l7.8-8.9L1.6 2h6.9l4.7 6.3L18.9 2Zm-1.1 18h1.7L7.3 3.8H5.5L17.8 20Z" />
    </svg>
  );
}

function shareUrl(target: string, url: string, code: string) {
  const text = `Join me on Friend Live — use my creator code ${code}: ${url}`;
  switch (target) {
    case 'whatsapp':
      return `https://wa.me/?text=${encodeURIComponent(text)}`;
    case 'telegram':
      return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
    case 'x':
      return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    case 'email':
      return `mailto:?subject=${encodeURIComponent('Join me on Friend Live')}&body=${encodeURIComponent(text)}`;
    default:
      return url;
  }
}

/**
 * "Referral Program" — invite other creators, earn tokens when they go
 * live. The funnel is the pitch (signed up → verified → went live), so the
 * numbers are reported as a funnel rather than dressed up as growth.
 */
export function ReferralTab() {
  const link = useApi(() => referralApi.link());
  const summary = useApi(() => referralApi.summary());
  const [page, setPage] = useState(1);
  const referrals = useApi(() => referralApi.list(page, 20));
  const [copied, setCopied] = useState(false);

  const url = link.data ? `${window.location.origin}${link.data.url}` : '';
  const code = link.data?.code ?? '';

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked (insecure context) — the link field is selectable.
    }
  }

  if (summary.error) {
    return <ErrorState message={summary.error} retryLabel="Retry" onRetry={summary.refetch} />;
  }
  if (!summary.data) return <Skeleton height={280} />;

  const s = summary.data;

  return (
    <div className="studio-show__grid studio-show__grid--referral">
      <div className="studio-show__col">
        <article className="studio-referral-hero">
          <p className="studio-referral-hero__kicker">Referral program</p>
          <h2>Invite creators. Earn tokens.</h2>
          <p className="studio-referral-hero__copy">
            Share your personal link. When a new creator joins and goes live for the first time,
            you earn tokens from their activity — automatically.
          </p>

          <div className="studio-referral-link">
            <LinkIcon aria-hidden="true" />
            <input
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Your referral link"
            />
            <button type="button" className="studio-referral-copy" onClick={() => void copy()}>
              <Copy size={14} aria-hidden="true" />
              {copied ? 'Copied!' : 'Copy link'}
            </button>
          </div>

          <div className="studio-referral-share">
            {SHARE.map(({ id, label, Icon }) => (
              <a
                key={id}
                className="studio-referral-share__link"
                href={id === 'qr' ? undefined : shareUrl(id, url, code)}
                target="_blank"
                rel="noreferrer"
                onClick={id === 'qr' ? (e) => e.preventDefault() : undefined}
              >
                <Icon size={14} />
                {label}
              </a>
            ))}
          </div>
        </article>

        <div className="studio-metrics">
          <Metric icon={<UserPlus />} value={s.signedUp} label="Creators signed up" />
          <Metric icon={<BadgeCheck />} value={s.verifying} label="Verifying" />
          <Metric icon={<Gift />} value={s.wentLive} label="Went live" />
          <Metric
            icon={<BadgeCheck />}
            value={s.tokensEarned.toLocaleString()}
            label="Tokens earned"
            brand
          />
        </div>

        <Panel
          title="Your referrals"
          icon={<UserPlus />}
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                const rows = (referrals.data?.items ?? [])
                  .map((r) => `${r.displayName},${r.status},${r.tokensEarned}`)
                  .join('\n');
                const blob = new Blob(
                  [`Creator,Status,Tokens earned\n${rows}`],
                  { type: 'text/csv' },
                );
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'referrals.csv';
                a.click();
                URL.revokeObjectURL(url);
              }}
            >
              <Download size={13} aria-hidden="true" /> Export
            </Button>
          }
        >
          <div style={{ overflowX: 'auto' }}>
            <table className="studio-table">
              <thead>
                <tr>
                  <th>Creator</th>
                  <th>Joined</th>
                  <th>Status</th>
                  <th>Tokens earned</th>
                </tr>
              </thead>
              <tbody>
                {(referrals.data?.items ?? []).map((r) => (
                  <tr key={r.id}>
                    <td>
                      <span className="studio-table__who">
                        {r.avatarUrl ? (
                          <img src={mediaUrl(r.avatarUrl)} alt="" />
                        ) : (
                          <span
                            className="studio-table__who"
                            style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--fl-neutral-100)' }}
                            aria-hidden="true"
                          />
                        )}
                        <b>{r.displayName}</b>
                      </span>
                    </td>
                    <td style={{ color: 'var(--studio-muted)' }}>
                      {new Date(r.joinedAt).toLocaleDateString()}
                    </td>
                    <td>
                      <span className={`studio-status ${STATUS_CLASS[r.status] ?? ''}`}>
                        {r.status === 'signed_up' ? 'Signed up' : r.status === 'verifying' ? 'Verifying' : 'Live'}
                      </span>
                    </td>
                    <td className="studio-table__tokens">{r.tokensEarned.toLocaleString()} tk</td>
                  </tr>
                ))}
                {referrals.data && referrals.data.items.length === 0 ? (
                  <tr>
                    <td colSpan={4}>
                      <p className="studio-panel__note">
                        No referrals yet. Share your link and they will show up here.
                      </p>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          {(referrals.data?.pages ?? 1) > 1 ? (
            <div className="studio-pager">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Prev
              </button>
              {Array.from({ length: referrals.data!.pages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={p === page ? 'is-active' : undefined}
                  onClick={() => setPage(p)}
                >
                  {p}
                </button>
              ))}
              <button
                type="button"
                disabled={page >= referrals.data!.pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          ) : null}
        </Panel>
      </div>

      <div className="studio-show__col">
        <Panel title="How it works" icon={<MousePointerClick />}>
          <ol className="studio-steps">
            <li>
              <span>1</span>
              <div>
                <b>Share your link</b>
                <p>Send it to other creators.</p>
              </div>
            </li>
            <li>
              <span>2</span>
              <div>
                <b>They sign up &amp; verify</b>
                <p>They complete identity verification.</p>
              </div>
            </li>
            <li>
              <span>3</span>
              <div>
                <b>They go live</b>
                <p>Their first stream activates your reward.</p>
              </div>
            </li>
            <li>
              <span>4</span>
              <div>
                <b>You earn tokens</b>
                <p>Credited to your wallet automatically.</p>
              </div>
            </li>
          </ol>
        </Panel>

        <Panel title="Reward tiers" icon={<Gift />} tone="amber">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Tier
              medal="🥉"
              label="1–5 creators"
              tokens={500}
              current={s.tier.min === 1}
            />
            <Tier
              medal="🥈"
              label="6–15 creators"
              tokens={800}
              current={s.tier.min === 6}
            />
            <Tier
              medal="🥇"
              label="16+ creators"
              tokens={1200}
              current={s.tier.min === 16}
            />
          </div>
          <p className="studio-panel__note">
            Plus {s.earningsSharePct}% of a referred creator's token earnings for{' '}
            {Math.round(s.earningsShareDays / 30)} months.
          </p>
        </Panel>
      </div>
    </div>
  );
}

function Metric({
  icon,
  value,
  label,
  brand,
}: {
  icon: React.ReactNode;
  value: number | string;
  label: string;
  brand?: boolean;
}) {
  return (
    <div className={`studio-metric${brand ? ' studio-metric--success' : ''}`}>
      {icon}
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

function Tier({
  medal,
  label,
  tokens,
  current,
}: {
  medal: string;
  label: string;
  tokens: number;
  current: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: 12,
        borderRadius: 12,
        border: current ? '1px solid var(--fl-brand-200)' : '1px solid transparent',
        background: current ? 'var(--fl-brand-wash)' : 'var(--studio-panel-raised)',
        fontSize: 12,
      }}
    >
      <b>
        {medal} {label}
      </b>
      <b style={{ color: 'var(--fl-brand-700)' }}>{tokens.toLocaleString()} tk each</b>
    </div>
  );
}
