import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Coins,
  Heart,
  Inbox,
  Lightbulb,
  RadioTower,
  UserRound,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Button, Skeleton } from '@friend-live/ui';
import type { CreatorRates, StudioOverview } from '../../api/resources';
import { CHECKLIST, CHECKLIST_GROUPS, type ChecklistStep } from '../../lib/broadcastChecklist';
import { useBroadcastReadiness } from '../../lib/useBroadcastReadiness';
import { useGoLive } from '../../lib/useGoLive';
import { Panel } from '../ShowSettingsPrimitives';
import { ReadinessRing } from './ReadinessRing';
import { PreFlightModal, type ConsoleCameraState } from './PreFlightModal';

/**
 * The Broadcast Center — the studio's landing surface, and the answer to
 * "am I ready, and how do I start?"
 *
 * It is a readiness instrument first and a launcher second. That ordering is
 * deliberate: the studio already has a GO LIVE button in the topbar and a
 * launchpad on the other tabs, so what is genuinely missing here is the
 * honest accounting — which steps are done, which are outstanding, and where
 * to go for each. Every number on this page is read from the API; nothing is
 * a placeholder, because a meter that lies is worse than no meter.
 */

export interface BroadcastCenterProps {
  overview: StudioOverview | null;
  rates: CreatorRates | null;
  /** The console's pre-warmed camera stream, so pre-flight previews for free. */
  previewStream: MediaStream | null;
  cameraState: ConsoleCameraState;
}

export function BroadcastCenter({ overview, rates, previewStream, cameraState }: BroadcastCenterProps) {
  const { steps, done, total, percent, groups, stats, languages, loading } =
    useBroadcastReadiness(overview, rates);
  const { goLive, starting, error: goLiveError } = useGoLive();
  const [preflightOpen, setPreflightOpen] = useState(false);
  const navigate = useNavigate();

  const liveRoom = overview?.liveRoom ?? null;
  const ready = percent >= 80;
  const ringSteps = CHECKLIST.map((step) => steps[step.id] ?? 'unknown');

  if (loading && done === 0) {
    return (
      <div className="studio-bc">
        <Skeleton height={260} />
        <Skeleton height={150} />
      </div>
    );
  }

  return (
    <div className="studio-bc">
      {/* --- Hero: the readiness dial, and the one honest summary ---------- */}
      <section className="studio-bc-hero" aria-label="Broadcast readiness">
        <div className="studio-bc-hero__body">
          <p className="studio-bc-hero__eyebrow">Broadcast center</p>
          <h1>Welcome back{overview?.displayName ? `, ${overview.displayName}` : ''}</h1>
          <p className="studio-bc-hero__lede">
            {ready
              ? 'Your setup is where it needs to be. Go on air whenever you like.'
              : 'You can go live at any time — the steps below are the ones that most reliably raise what your first show earns.'}
          </p>
          <div className="studio-bc-hero__pills">
            {overview?.handle ? (
              <span className="studio-bc-pill">
                <Users aria-hidden="true" /> @{overview.handle}
              </span>
            ) : null}
            <span className="studio-bc-pill studio-bc-pill--state">
              {ready ? (
                <>
                  <Sparkles aria-hidden="true" /> Ready to go live
                </>
              ) : (
                <>
                  <Lightbulb aria-hidden="true" /> {done} of {total} steps done
                </>
              )}
            </span>
          </div>
        </div>

        <ReadinessRing
          percent={percent}
          done={done}
          total={total}
          steps={ringSteps}
          loading={loading}
        />

        <dl className="studio-bc-hero__metrics">
          <Metric label="Profile steps" value={`${groups.profile.done}/${groups.profile.total}`} />
          <Metric label="Broadcast steps" value={`${groups.broadcast.done}/${groups.broadcast.total}`} />
          <Metric label="Tokens today" value={stats.tokensToday.toLocaleString()} tone="token" />
          <Metric label="Ready to go live" value={ready ? 'Yes' : percent >= 50 ? 'Almost' : 'Not yet'} />
        </dl>
      </section>

      {/* --- Stats: the six numbers a creator steers by ------------------- */}
      <section className="studio-bc-stats" aria-label="Your numbers">
        <StatCard icon={Coins} label="Tokens today" value={stats.tokensToday.toLocaleString()} tone="token" />
        <StatCard icon={Wallet} label="Tokens this month" value={stats.tokensMonth.toLocaleString()} />
        <StatCard icon={Heart} label="Followers" value={stats.followers.toLocaleString()} />
        <StatCard icon={UserPlus} label="New today" value={stats.newFollowersToday.toLocaleString()} />
        <StatCard icon={Inbox} label="Pending requests" value={stats.pendingRequests.toLocaleString()} />
        <StatCard
          icon={Users}
          label="Viewers in room"
          value={stats.viewers === null ? 'Not live' : stats.viewers.toLocaleString()}
          hint={stats.viewers === null ? 'Go live to see your audience' : undefined}
        />
      </section>

      {/* --- The checklist, in the two groups it belongs to --------------- */}
      <div className="studio-bc-grid">
        {CHECKLIST_GROUPS.map((group) => (
          <Panel
            key={group.id}
            title={group.title}
            icon={group.id === 'profile' ? <UserRound /> : <RadioTower />}
            tone={group.id === 'profile' ? 'orchid' : 'sky'}
            action={
              <span className="studio-bc-badge">
                {groups[group.id].done}/{groups[group.id].total}
              </span>
            }
          >
            <div className="studio-bc-progress" aria-hidden="true">
              <span style={{ width: `${groupPercent(groups[group.id])}%` }} />
            </div>
            <ul className="studio-bc-steps">
              {CHECKLIST.filter((step) => step.group === group.id).map((step) => (
                <StepRow
                  key={step.id}
                  step={step}
                  state={steps[step.id] ?? 'unknown'}
                  liveRoomId={liveRoom?.id ?? null}
                  onGo={navigate}
                />
              ))}
            </ul>
            {group.id === 'broadcast' ? (
              <p className="studio-note studio-bc-tip">
                <Lightbulb aria-hidden="true" />
                <span>
                  Adding a tip menu and a few public photos before your first show is the single
                  biggest lift to what that session earns.
                </span>
              </p>
            ) : null}
          </Panel>
        ))}
      </div>

      {/* --- Sticky launcher: the go-live path for this page -------------- */}
      <div className="studio-bc-cta">
        <div className="studio-bc-cta__readout">
          <span className="studio-bc-cta__spark" aria-hidden="true">
            <Sparkles />
          </span>
          <p>
            <b>{percent}% ready</b> ·{' '}
            {ready ? 'everything is in place' : 'you can still go live now'}
          </p>
        </div>
        <Button size="lg" onClick={() => setPreflightOpen(true)}>
          Set up broadcast
          <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
        </Button>
      </div>

      <PreFlightModal
        open={preflightOpen}
        onClose={() => setPreflightOpen(false)}
        percent={percent}
        liveTitle={liveRoom?.title ?? null}
        previewStream={previewStream}
        cameraState={cameraState}
        languages={languages}
        starting={starting}
        error={goLiveError}
        onGoLive={(overrides) => void goLive(overrides)}
      />
    </div>
  );
}

function groupPercent({ done, total }: { done: number; total: number }): number {
  return total > 0 ? Math.round((done / total) * 100) : 0;
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: 'token' }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={tone === 'token' ? 'studio-bc-metric--token' : undefined}>{value}</dd>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
  tone?: 'token';
}) {
  return (
    <article className="studio-bc-stat">
      <span className={`studio-bc-stat__icon${tone === 'token' ? ' studio-bc-stat__icon--token' : ''}`}>
        <Icon aria-hidden="true" />
      </span>
      <p>{label}</p>
      <strong className={value === 'Not live' ? 'studio-bc-stat__value--idle' : undefined}>{value}</strong>
      {hint ? <span className="studio-bc-stat__hint">{hint}</span> : null}
    </article>
  );
}

/**
 * One checklist row. The circle is a status indicator, not a checkbox: these
 * steps are measured from the API, so offering a tick that toggles nothing
 * would be the mock's trick — a control that lies about what it changes.
 */
function StepRow({
  step,
  state,
  liveRoomId,
  onGo,
}: {
  step: ChecklistStep;
  state: 'done' | 'todo' | 'unknown';
  liveRoomId: string | null;
  onGo: (to: string) => void;
}) {
  const { target } = step;
  // An on-air step points into the live room, so it is only a link while a
  // room actually exists. Offline it reads as a note rather than a dead link.
  const href =
    target.kind === 'console'
      ? target.to
      : target.kind === 'show-settings' && liveRoomId
        ? `/live/${liveRoomId}?settings=${target.tab}`
        : null;

  return (
    <li className={`studio-bc-step is-${state}`}>
      <span className="studio-bc-step__mark" aria-hidden="true" />
      <span className={`studio-tile studio-tile--${step.tone}`} aria-hidden="true">
        <step.Icon />
      </span>
      <div className="studio-bc-step__copy">
        <p>{step.label}</p>
        <span>{step.hint}</span>
      </div>
      {state === 'done' ? (
        <span className="studio-bc-step__done">Done</span>
      ) : href ? (
        <button type="button" className="studio-bc-step__go" onClick={() => onGo(href)}>
          {target.label}
          <ArrowRight size={12} strokeWidth={2.2} aria-hidden="true" />
        </button>
      ) : (
        <span className="studio-bc-step__later">
          {state === 'unknown' ? 'Could not check' : 'Set up while live'}
        </span>
      )}
    </li>
  );
}
