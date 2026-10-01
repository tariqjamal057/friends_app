import { useMemo, useState } from 'react';
import {
  Disc3,
  Hand,
  Megaphone,
  Search,
  Settings2,
  Shield,
  SmilePlus,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import type { BotKey } from '@friend-live/contracts';
import { Toggle, useToast } from '@friend-live/ui';
import { studioBotsApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';
import { Panel } from '../ShowSettingsPrimitives';
import { WelcomeBotModal, type BotToConfigure } from './WelcomeBotModal';

/** The fixed extension catalogue. Only the welcome bot is configurable
 *  today; the rest render with an honest "not set up yet" state rather than
 *  a toggle that would silently do nothing. */
const CATALOG: {
  key: BotKey;
  title: string;
  description: string;
  Icon: LucideIcon;
  gradient: string;
  configurable: boolean;
}[] = [
  {
    key: 'welcome',
    title: 'Welcome Bot',
    description:
      'Sends a custom greeting to everyone who enters your room, with a different message per user type.',
    Icon: Hand,
    gradient: 'linear-gradient(135deg, #da70d6, #5b2056)',
    configurable: true,
  },
  {
    key: 'wheel',
    title: 'Wheel of Fortune',
    description: 'Viewers spin for prizes you set. Tokens go to you for every spin.',
    Icon: Disc3,
    gradient: 'linear-gradient(135deg, #fbbf24, #ea580c)',
    configurable: false,
  },
  {
    key: 'reaction',
    title: 'Reaction Bot',
    description: 'Auto-reacts with emojis to chat milestones like follows and joins.',
    Icon: SmilePlus,
    gradient: 'linear-gradient(135deg, #38bdf8, #2563eb)',
    configurable: false,
  },
  {
    key: 'tips',
    title: 'Tips Reaction Bot',
    description: 'Posts a thank-you and animation when a viewer tips above a set amount.',
    Icon: Sparkles,
    gradient: 'linear-gradient(135deg, #e879f9, #db2777)',
    configurable: false,
  },
  {
    key: 'announcement',
    title: 'Announcement Bot',
    description: 'Repeats your announcement or tip-menu reminder every few minutes.',
    Icon: Megaphone,
    gradient: 'linear-gradient(135deg, #34d399, #0d9488)',
    configurable: false,
  },
  {
    key: 'chat_guard',
    title: 'Chat Guard',
    description: 'Filters spam, links and blocked words automatically.',
    Icon: Shield,
    gradient: 'linear-gradient(135deg, #64748b, #1e293b)',
    configurable: false,
  },
];

/**
 * "Extensions" — the bots a creator can switch on. Only the welcome bot has
 * a configuration surface today; the other five are listed with their
 * status so the grid reads as a roadmap rather than five broken toggles.
 */
export function ExtensionsTab() {
  const { toast } = useToast();
  const bots = useApi(() => studioBotsApi.list());
  const [query, setQuery] = useState('');
  const [configuring, setConfiguring] = useState<BotToConfigure | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CATALOG;
    return CATALOG.filter(
      (b) => b.title.toLowerCase().includes(q) || b.description.toLowerCase().includes(q),
    );
  }, [query]);

  async function toggle(key: BotKey, enabled: boolean) {
    // Optimistic: the switch should feel instant, and a failure rolls back.
    const previous = bots.data;
    bots.setData((prev) =>
      prev?.map((b) => (b.key === key ? { ...b, enabled } : b)) ?? prev,
    );
    try {
      await studioBotsApi.setEnabled(key, enabled);
    } catch (e) {
      bots.setData(previous);
      toast(e instanceof Error ? e.message : 'Could not update the bot.', 'error');
    }
  }

  return (
    <>
      <div className="studio-show__section-head">
        <div>
          <h2>Bots &amp; features</h2>
          <p>Automate your room. Turn bots on or off any time, even mid-show.</p>
        </div>
        <div className="studio-show__search">
          <Search aria-hidden="true" />
          <input
            className="studio-field"
            placeholder="Search extensions"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search extensions"
          />
        </div>
      </div>

      <div className="studio-bot-grid">
        {filtered.map(({ key, title, description, Icon, gradient, configurable }) => {
          const state = bots.data?.find((b) => b.key === key);
          return (
            <Panel
              key={key}
              title={title}
              icon={<Icon strokeWidth={1.7} />}
              iconGradient={gradient}
              brand={key === 'welcome' ? 'brand' : undefined}
              action={
                configurable ? (
                  <Toggle
                    checked={state?.enabled ?? false}
                    onChange={(on) => void toggle(key, on)}
                    label={`${title} enabled`}
                  />
                ) : undefined
              }
            >
              <p className="studio-panel__note" style={{ minHeight: 40 }}>
                {description}
              </p>
              <div className="studio-bot__foot">
                <span>
                  {configurable
                    ? state?.rules.length
                      ? `${state.rules.length} rule${state.rules.length === 1 ? '' : 's'}`
                      : 'No rules yet'
                    : 'Coming soon'}
                </span>
                {configurable ? (
                  <button
                    type="button"
                    className="studio-bot__configure"
                    onClick={() => setConfiguring({ key, title, icon: gradient })}
                  >
                    <Settings2 aria-hidden="true" /> Configure
                  </button>
                ) : null}
              </div>
            </Panel>
          );
        })}
        {filtered.length === 0 ? (
          <p className="studio-panel__note">No extension matches “{query}”.</p>
        ) : null}
      </div>

      <WelcomeBotModal
        bot={configuring}
        rules={bots.data?.find((b) => b.key === 'welcome')?.rules ?? []}
        onClose={() => setConfiguring(null)}
        onSaved={() => bots.refetch()}
      />
    </>
  );
}
