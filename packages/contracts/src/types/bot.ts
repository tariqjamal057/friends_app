export type BotKey = 'welcome' | 'wheel' | 'reaction' | 'tips' | 'announcement' | 'chat_guard';

export type BotAudience =
  | 'ultimates'
  | 'fan_club'
  | 'knights'
  | 'token_holders'
  | 'guests'
  | 'no_tokens'
  | 'moderators'
  | 'followers';

/** The welcome bot holds at most this many rules. */
export const MAX_BOT_RULES = 6;

export interface BotRule {
  id?: string;
  audiences: BotAudience[];
  message: string;
}

export interface StudioBot {
  key: BotKey;
  enabled: boolean;
  config: Record<string, unknown>;
  rules: BotRule[];
}

export interface BotCatalogEntry {
  key: BotKey;
  title: string;
  description: string;
  /** Tailwind-ish gradient pair, resolved to a CSS gradient by the studio. */
  gradient: string;
  /** Short status line shown on the card footer, e.g. "6 rules · 1,204 sent". */
  statusKey: string;
}

/** Emoji shortcodes the welcome-bot composer offers as insert buttons. */
export const BOT_EMOJI: { code: string; emoji: string }[] = [
  { code: ' :inlove:', emoji: '😍' },
  { code: ' :wave:', emoji: '👋' },
  { code: ' :heart:', emoji: '💜' },
  { code: ' :fire:', emoji: '🔥' },
  { code: ' :sparkles:', emoji: '✨' },
];

export const BOT_AUDIENCE_LABELS: Record<BotAudience, string> = {
  ultimates: 'Ultimates',
  fan_club: 'Fan Club subscribers',
  knights: 'Knights',
  token_holders: 'Users with tokens',
  guests: 'Guests',
  no_tokens: 'Users without tokens',
  moderators: 'Moderators',
  followers: 'Followers',
};
