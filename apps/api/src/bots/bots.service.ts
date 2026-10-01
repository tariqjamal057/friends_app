import { HttpStatus, Injectable } from '@nestjs/common';
import type { BotAudience, BotKey } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';

/** The welcome bot's rule cap — enforced in the service, not just the UI. */
const MAX_RULES = 6;
const MAX_RULE_AUDIENCES = 8;
const MAX_MESSAGE_LEN = 300;

export const BOT_KEYS: BotKey[] = [
  'welcome',
  'wheel',
  'reaction',
  'tips',
  'announcement',
  'chat_guard',
];

export interface BotRuleInput {
  audiences: BotAudience[];
  message: string;
}

export interface WelcomeContext {
  /** Active membership plan name, if the viewer subscribes to this creator. */
  hasMembership: boolean;
  /** The viewer follows this creator. */
  isFollower: boolean;
  /** The viewer is a moderator of the room. */
  isModerator: boolean;
  /** The viewer holds a non-zero token balance. */
  hasTokens: boolean;
  /** Highest membership tier name (used for `ultimates` / `knights`). */
  topPlanName?: string | null;
}

/**
 * Which BotAudience values a viewer satisfies, given their live state. Kept
 * as a pure function so the same logic can be unit-tested without a socket
 * or a database.
 */
export function audiencesFor(ctx: WelcomeContext): BotAudience[] {
  const out = new Set<BotAudience>();
  if (ctx.isFollower) out.add('followers');
  if (ctx.isModerator) out.add('moderators');
  if (ctx.hasTokens) out.add('token_holders');
  if (ctx.hasMembership) {
    out.add('fan_club');
    const plan = (ctx.topPlanName ?? '').toLowerCase();
    if (plan.includes('ultimat') || plan.includes('legend') || plan.includes('diamond')) {
      out.add('ultimates');
    }
    if (plan.includes('knight')) out.add('knights');
  }
  // A viewer with no tokens is a guest; everyone else is not.
  if (ctx.hasTokens) out.delete('no_tokens');
  else {
    out.add('no_tokens');
    out.add('guests');
  }
  return [...out];
}

/**
 * Emoji shortcodes a creator can type in a welcome message. Kept short and
 * few on purpose — the studio's composer offers exactly these as buttons.
 */
const WELCOME_EMOJI: Record<string, string> = {
  ':inlove:': '😍',
  ':wave:': '👋',
  ':heart:': '💜',
  ':fire:': '🔥',
  ':sparkles:': '✨',
  ':clap:': '👏',
};

/**
 * Fill a welcome template for one viewer. `{username}` becomes their display
 * name and the emoji shortcodes expand; anything else is left verbatim so a
 * creator can write `{` freely in prose.
 */
export function renderWelcome(template: string, displayName: string): string {
  let out = template.replace(/\{username\}/g, displayName);
  for (const [code, emoji] of Object.entries(WELCOME_EMOJI)) {
    out = out.split(code).join(emoji);
  }
  return out;
}

@Injectable()
export class BotsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Every bot the creator has, with defaults filled in for the ones they
   * have never touched — the Extensions grid shows all six whether or not
   * the row exists yet.
   */
  async list(creatorId: string) {
    const rows = await this.prisma.creatorBot.findMany({
      where: { creatorId },
      include: { rules: { orderBy: { position: 'asc' } } },
    });
    return BOT_KEYS.map((key) => {
      const found = rows.find((r) => r.key === key);
      return {
        key,
        enabled: found?.enabled ?? false,
        config: found?.config ? (JSON.parse(found.config) as Record<string, unknown>) : {},
        rules: (found?.rules ?? []).map((r) => ({ id: r.id, audiences: r.audiences, message: r.message })),
      };
    });
  }

  async setEnabled(creatorId: string, key: BotKey, enabled: boolean) {
    await this.prisma.creatorBot.upsert({
      where: { creatorId_key: { creatorId, key } },
      create: { creatorId, key, enabled },
      update: { enabled },
    });
    return { key, enabled };
  }

  /**
   * Replace a bot's rule set wholesale. Positions are reindexed from the
   * submitted order, so the client's tab order is the stored order.
   */
  async setRules(creatorId: string, key: BotKey, rules: BotRuleInput[]) {
    if (rules.length > MAX_RULES) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: `A bot can hold at most ${MAX_RULES} rules.`,
      });
    }
    for (const rule of rules) {
      if (rule.message.trim().length === 0) {
        throw new AppError({
          status: HttpStatus.BAD_REQUEST,
          code: ErrorCode.VALIDATION_FAILED,
          detail: 'Every rule needs a message.',
        });
      }
      if (rule.message.length > MAX_MESSAGE_LEN) {
        throw new AppError({
          status: HttpStatus.BAD_REQUEST,
          code: ErrorCode.VALIDATION_FAILED,
          detail: `Rule messages are limited to ${MAX_MESSAGE_LEN} characters.`,
        });
      }
      if (rule.audiences.length === 0) {
        throw new AppError({
          status: HttpStatus.BAD_REQUEST,
          code: ErrorCode.VALIDATION_FAILED,
          detail: 'Every rule needs at least one audience.',
        });
      }
    }

    const bot = await this.prisma.creatorBot.upsert({
      where: { creatorId_key: { creatorId, key } },
      create: { creatorId, key },
      update: {},
    });
    await this.prisma.$transaction([
      this.prisma.botRule.deleteMany({ where: { botId: bot.id } }),
      ...rules.map((rule, i) =>
        this.prisma.botRule.create({
          data: {
            botId: bot.id,
            position: i,
            // The first MAX_RULE_AUDIENCES values, deduped — the enum array
            // column cannot store a repeated value usefully.
            audiences: [...new Set(rule.audiences)].slice(0, MAX_RULE_AUDIENCES),
            message: rule.message.trim(),
          },
        }),
      ),
    ]);
    return { key, count: rules.length };
  }

  /**
   * Resolve the greeting a joining viewer should receive, or null when the
   * welcome bot is off or no rule targets them. Rules are tried in order, so
   * the first match wins — that is how a creator expresses "my highest tier
   * gets this instead of the default".
   */
  async welcomeFor(creatorId: string, viewerId: string, ctx: WelcomeContext): Promise<string | null> {
    const bot = await this.prisma.creatorBot.findUnique({
      where: { creatorId_key: { creatorId, key: 'welcome' } },
      include: { rules: { orderBy: { position: 'asc' } } },
    });
    if (!bot?.enabled || bot.rules.length === 0) return null;
    const match = audiencesFor(ctx);
    const rule = bot.rules.find((r) => r.audiences.some((a) => match.includes(a)));
    return rule?.message ?? null;
  }

  /**
   * The room's participant role map for the join snapshot, so a creator's
   * chat can tint bubbles by who is speaking. Memberships resolve to `vip`;
   * moderators come from the existing `RoomParticipant` role.
   */
  async rolesFor(creatorId: string, roomId: string, viewerIds: string[]) {
    if (viewerIds.length === 0) return {};
    const [participants, memberships] = await Promise.all([
      this.prisma.roomParticipant.findMany({
        where: { roomId, userId: { in: viewerIds } },
        select: { userId: true, role: true },
      }),
      this.prisma.membership.findMany({
        where: { userId: { in: viewerIds }, plan: { creatorId }, status: 'active' },
        select: { userId: true },
      }),
    ]);
    const isVip = new Set(memberships.map((m) => m.userId));
    const roles: Record<string, 'creator' | 'moderator' | 'vip' | 'viewer'> = {};
    for (const p of participants) {
      roles[p.userId] =
        p.role === 'creator' ? 'creator' : p.role === 'moderator' ? 'moderator' : isVip.has(p.userId) ? 'vip' : 'viewer';
    }
    for (const id of viewerIds) if (!roles[id]) roles[id] = isVip.has(id) ? 'vip' : 'viewer';
    return roles;
  }
}
