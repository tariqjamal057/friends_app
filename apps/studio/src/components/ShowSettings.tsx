import { useCallback } from 'react';
import {
  Gift,
  IdCard,
  LayoutGrid,
  Puzzle,
  Sliders,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Skeleton } from '@friend-live/ui';
import { CheckCircle2 } from 'lucide-react';
import { studioApi } from '../api/resources';
import { useApi } from '../lib/useApi';
import { EarningsPage } from '../pages/EarningsPage';
import { SessionsPage } from '../pages/SessionsPage';
import { ShowDetailsTab } from './show/ShowDetailsTab';
import { ShowControlsTab } from './show/ShowControlsTab';
import { FeedTab } from './show/FeedTab';
import { ExtensionsTab } from './show/ExtensionsTab';
import { ReferralTab } from './show/ReferralTab';
import { useSavedFlash } from './ShowSettingsPrimitives';

export type ShowTab = 'details' | 'controls' | 'feed' | 'extensions' | 'referral' | 'earnings';

const TABS: { id: ShowTab; label: string; Icon: LucideIcon }[] = [
  { id: 'details', label: 'My Details', Icon: IdCard },
  { id: 'controls', label: 'My Show Controls', Icon: Sliders },
  { id: 'feed', label: 'Feed', Icon: LayoutGrid },
  { id: 'extensions', label: 'Extensions', Icon: Puzzle },
  { id: 'referral', label: 'Referral Program', Icon: Gift },
  { id: 'earnings', label: 'Earnings', Icon: Wallet },
];

export function normalizeShowTab(value: string | null): ShowTab {
  return TABS.some((t) => t.id === value) ? (value as ShowTab) : 'details';
}

export interface ShowSettingsProps {
  tab: ShowTab;
  onTabChange: (tab: ShowTab) => void;
  /** The tip modal lives on the deck, where it is used mid-show. */
  onOpenTipMenu: () => void;
}

/**
 * "My Show Settings" — the tuned console under the deck. It is a different
 * surface from the deck above on purpose: the deck is performance and is
 * always dark, this is paperwork and follows the app's light/dark toggle.
 */
export function ShowSettings({ tab, onTabChange, onOpenTipMenu }: ShowSettingsProps) {
  const settingsApi = useApi(() => studioApi.showSettings());
  const overview = useApi(() => studioApi.overview());
  const { visible, flash } = useSavedFlash();

  const onSaved = useCallback(() => {
    settingsApi.refetch();
    overview.refetch();
    flash();
  }, [settingsApi, overview, flash]);

  // Only the first load gets a skeleton. A refetch keeps the current cards on
  // screen and swaps the fresh data in behind them, so saving one card never
  // blanks the whole tab and re-collapses every accordion.
  if (!settingsApi.data) {
    return (
      <section className="studio-show">
        <Skeleton height={420} />
      </section>
    );
  }

  return (
    <section className="studio-show" id="show-settings">
      <div className="studio-show__head">
        <h1>My Show Settings</h1>
        <span className="studio-show__live-badge">Changes apply live during broadcast</span>
        <span className="studio-show__saved" hidden={!visible} role="status">
          <CheckCircle2 aria-hidden="true" />
          Saved just now
        </span>
      </div>

      <nav className="studio-tabs--show" role="tablist" aria-label="Show settings sections">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'is-active' : undefined}
            onClick={() => onTabChange(id)}
          >
            <Icon aria-hidden="true" />
            {label}
          </button>
        ))}
      </nav>

      <div role="tabpanel">
        {tab === 'details' ? <ShowDetailsTab settings={settingsApi.data} onSaved={onSaved} /> : null}
        {tab === 'controls' ? (
          <ShowControlsTab
            settings={settingsApi.data}
            onSaved={onSaved}
            onOpenTipMenu={onOpenTipMenu}
          />
        ) : null}
        {tab === 'feed' ? <FeedTab /> : null}
        {tab === 'extensions' ? <ExtensionsTab /> : null}
        {tab === 'referral' ? <ReferralTab /> : null}
        {tab === 'earnings' ? (
          <div className="studio-show__grid studio-show__grid--wide-first">
            <EarningsPage />
            <SessionsPage />
          </div>
        ) : null}
      </div>
    </section>
  );
}
