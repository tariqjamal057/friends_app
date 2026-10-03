import type { CreatorGoal, LedgerReason } from '@friend-live/contracts';
import type { PrismaService } from '../prisma/prisma.module';

/**
 * The ledger reasons that pay a creator — anything a viewer spends that reaches
 * one. Declared here, inside the API, rather than in the contracts package:
 * the API is built without inlining its workspace dependencies, so it may only
 * take *types* from `@friend-live/contracts` — a runtime import there would
 * point Node at TypeScript source it cannot load. Types are erased at compile
 * time, values are not.
 */
export const CREATOR_EARNINGS_REASONS: LedgerReason[] = [
  'gift',
  'group_room',
  'private_session',
  'membership',
];

/** The goal columns every reader needs, so callers can pass a trimmed select. */
export interface GoalRow {
  userId: string;
  showGoalLabel: string | null;
  showGoalTokens: number;
  showGoalStartedAt: Date | null;
}

/**
 * Read a creator's goal with its progress, or null when no goal is running.
 *
 * `raised` is summed from the same `earnings_daily` rollups the studio's own
 * earnings screen reads rather than kept in a counter. That is what lets the
 * fan-facing bar, the host's deck and the wallet all agree without any of them
 * writing anything.
 *
 * Shared on purpose: three surfaces read this (the public profile, the studio
 * settings card, and the post-contribution response), and a goal whose number
 * differed by surface would be worse than no goal at all.
 */
export async function readCreatorGoal(
  prisma: PrismaService,
  row: GoalRow,
): Promise<CreatorGoal | null> {
  const target = row.showGoalTokens;
  if (target <= 0) return null;

  // A goal row written before `showGoalStartedAt` existed has no anchor. Read
  // it as "counting from now" rather than inventing a date — any guessed past
  // start would silently credit the goal with money that predates it.
  const startedAt = row.showGoalStartedAt ?? new Date();
  // The rollup is keyed by UTC day, so the boundary snaps to midnight: a goal
  // published mid-afternoon also counts that morning's earnings. Rounded to
  // the day on purpose, and documented rather than hidden.
  const since = new Date(
    Date.UTC(startedAt.getUTCFullYear(), startedAt.getUTCMonth(), startedAt.getUTCDate()),
  );
  const rows = await prisma.earningsDaily.groupBy({
    by: ['reason'],
    where: {
      creatorId: row.userId,
      day: { gte: since },
      reason: { in: CREATOR_EARNINGS_REASONS },
    },
    _sum: { tokens: true },
  });

  return {
    // Same fallback the studio deck uses — a creator can publish a bare number
    // with no label, and the bar still needs something to call itself.
    label: row.showGoalLabel?.trim() || 'Show goal',
    target,
    raised: rows.reduce((sum, r) => sum + (r._sum.tokens ?? 0), 0),
    startedAt: startedAt.toISOString(),
  };
}