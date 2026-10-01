import {
  CalendarClock,
  Images,
  RadioTower,
  SlidersHorizontal,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { MediaPage } from '../pages/MediaPage';
import { RatesPage } from '../pages/RatesPage';
import { MembershipsPage } from '../pages/MembershipsPage';
import { ModerationPage } from '../pages/ModerationPage';
import { SchedulePage } from '../pages/SchedulePage';
import { NotificationsPage } from '../pages/NotificationsPage';
import { EarningsPage } from '../pages/EarningsPage';
import { SessionsPage } from '../pages/SessionsPage';
import { BroadcastCenter } from './broadcast/BroadcastCenter';
import type { ConsoleCameraState } from './broadcast/PreFlightModal';
import type { CreatorRates, StudioOverview } from '../api/resources';

/**
 * The console page (`/`) keeps its own leaner tab set — broadcast, media,
 * schedule, money. The live room uses the wider "My Show Settings" set in
 * `ShowSettings.tsx`, which is a different surface for a different job.
 *
 * Broadcast leads the list and is the default: it is where a creator lands
 * and the one tab that answers "am I ready, and how do I start?".
 */
const TABS: { id: ConsoleTab; label: string; icon: LucideIcon }[] = [
  { id: 'broadcast', label: 'Broadcast Center', icon: RadioTower },
  { id: 'controls', label: 'Show controls', icon: SlidersHorizontal },
  { id: 'content', label: 'My content', icon: Images },
  { id: 'feed', label: 'Feed', icon: CalendarClock },
  { id: 'money', label: 'Money', icon: Wallet },
];

export type ConsoleTab = 'broadcast' | 'controls' | 'content' | 'feed' | 'money';

export function normalizeTab(value: string | null): ConsoleTab {
  return TABS.some((tab) => tab.id === value) ? (value as ConsoleTab) : 'broadcast';
}

export function ConsoleTabs({
  value,
  onChange,
}: {
  value: ConsoleTab;
  onChange: (tab: ConsoleTab) => void;
}) {
  return (
    <div className="studio-tabs studio-console-tabs" role="tablist" aria-label="Studio sections">
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={tab.id === value}
          className={tab.id === value ? 'is-active' : ''}
          onClick={() => onChange(tab.id)}
        >
          <tab.icon size={14} strokeWidth={1.8} aria-hidden="true" />
          <span>{tab.label}</span>
        </button>
      ))}
    </div>
  );
}

export function ConsolePanels({
  tab,
  overview,
  rates,
  previewStream,
  cameraState,
}: {
  tab: ConsoleTab;
  overview: StudioOverview | null;
  rates: CreatorRates | null;
  previewStream: MediaStream | null;
  cameraState: ConsoleCameraState;
}) {
  return (
    <div className="studio-console__panel" role="tabpanel">
      {tab === 'broadcast' ? (
        <BroadcastCenter
          overview={overview}
          rates={rates}
          previewStream={previewStream}
          cameraState={cameraState}
        />
      ) : null}
      {tab === 'content' ? (
        <div className="studio-console__grid">
          <MediaPage />
        </div>
      ) : null}
      {tab === 'controls' ? (
        <div className="studio-console__grid">
          <RatesPage />
          <MembershipsPage />
          <ModerationPage />
        </div>
      ) : null}
      {tab === 'feed' ? (
        <div className="studio-console__grid">
          <SchedulePage />
          <NotificationsPage />
        </div>
      ) : null}
      {tab === 'money' ? (
        <div className="studio-console__grid">
          <EarningsPage />
          <SessionsPage />
        </div>
      ) : null}
    </div>
  );
}
