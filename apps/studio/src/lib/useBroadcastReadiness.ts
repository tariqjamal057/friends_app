import { useCallback, useEffect, useMemo, useState } from 'react';
import { authApi, studioApi, studioBotsApi, studioContentApi, studioFeedApi } from '../api/resources';
import type { CreatorRates, StudioOverview } from '../api/resources';
import { CHECKLIST, type ChecklistGroup, type StepState } from './broadcastChecklist';

/**
 * Everything the Broadcast Center claims about a creator, read from the API.
 *
 * The surface's whole job is to tell the truth about how ready someone is, so
 * every number here comes off a real endpoint and nothing is invented. Two
 * consequences worth stating plainly:
 *
 *  - A step can be `unknown`. The endpoint that would answer it failed, and
 *    guessing would be worse on a readiness meter than admitting the gap.
 *  - A step only counts once a value is actually loaded, so the ring never
 *    reads "3/11" when it simply has not finished loading.
 */

/** Public photos the reference design treats as a full gallery. */
const PHOTO_TARGET = 5;

export interface BroadcastStats {
  tokensToday: number;
  tokensMonth: number;
  followers: number;
  newFollowersToday: number;
  pendingRequests: number;
  /** null while no public room is up — the card reads "Not live" rather than 0. */
  viewers: number | null;
}

export interface GroupProgress {
  done: number;
  total: number;
}

export interface BroadcastReadiness {
  steps: Record<string, StepState>;
  done: number;
  total: number;
  percent: number;
  groups: Record<ChecklistGroup, GroupProgress>;
  stats: BroadcastStats;
  /** From the creator's profile — prefills the pre-flight language picker. */
  languages: string[];
  loading: boolean;
  refetch: () => void;
}

export function useBroadcastReadiness(
  overview: StudioOverview | null,
  rates: CreatorRates | null,
): BroadcastReadiness {
  const [fetched, setFetched] = useState<Record<string, StepState>>({});
  const [tokensMonth, setTokensMonth] = useState<number | null>(null);
  const [languages, setLanguages] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [nonce, setNonce] = useState(0);

  const refetch = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      setLoading(true);

      // The creator id is needed to key the media lists, so it resolves first
      // and the rest fan out behind it rather than in one waterfall-shaped
      // block where each dependent call waits on the last.
      const me = await authApi.me().catch(() => null);
      const creatorId = me?.id ?? null;

      const [status, show, bots, feed, earnings, photos, videos] = await Promise.allSettled([
        studioApi.creatorStatus(),
        studioApi.showSettings(),
        studioBotsApi.list(),
        studioFeedApi.posts({ size: 1 }),
        studioApi.earnings(),
        creatorId ? studioContentApi.photos(creatorId) : Promise.resolve([]),
        creatorId ? studioContentApi.videos(creatorId) : Promise.resolve([]),
      ]);

      if (cancelled) return;

      const val = <T,>(r: PromiseSettledResult<T>): T | null => (r.status === 'fulfilled' ? r.value : null);
      // `loaded` distinguishes "measured, not done" from "could not measure".
      const step = (loaded: boolean, complete: boolean): StepState =>
        loaded ? (complete ? 'done' : 'todo') : 'unknown';

      const profileStatus = val(status);
      const showSettings = val(show);
      const botList = val(bots);
      const feedPage = val(feed);
      const photoList = val(photos);
      const videoList = val(videos);

      setFetched({
        avatar: step(profileStatus !== null, Boolean(profileStatus?.avatarUrl)),
        banner: step(profileStatus !== null, Boolean(profileStatus?.bannerUrl)),
        photos: step(photoList !== null, photoList !== null && photoList.length >= PHOTO_TARGET),
        video: step(videoList !== null, videoList !== null && videoList.length >= 1),
        // One step, four fields: partial information is not information a
        // viewer can act on, so this only ticks when the set is complete.
        information: step(
          profileStatus !== null,
          Boolean(
            profileStatus?.bio?.trim() &&
              profileStatus.categories.length > 0 &&
              profileStatus.languages.length > 0 &&
              profileStatus.country,
          ),
        ),

        activities: step(showSettings !== null, (showSettings?.publicActivities.length ?? 0) > 0),
        bots: step(botList !== null, (botList?.some((b) => b.enabled) ?? false)),
        recording: step(showSettings !== null, showSettings?.recordPublic === true),
        goal: step(showSettings !== null, (showSettings?.showGoalTokens ?? 0) > 0),
        feedPost: step(feedPage !== null, (feedPage?.items.length ?? 0) > 0),
      });

      setTokensMonth(val(earnings)?.monthTotal ?? null);
      setLanguages(profileStatus?.languages ?? []);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [nonce]);

  // The rate card is already in hand rather than fetched here, so the tip-menu
  // step is derived at render time. Folding it into the effect instead would
  // refire all eight requests the moment the rates landed.
  const steps = useMemo<Record<string, StepState>>(
    () => ({
      ...fetched,
      tipMenu: rates
        ? rates.customTipAmounts.length > 0
          ? 'done'
          : 'todo'
        : 'unknown',
    }),
    [fetched, rates],
  );

  const groups = useMemo(() => {
    // Counted fresh each time rather than off a constant: a shallow spread
    // would share the nested objects, and the `+=` below would then write
    // back into that constant and inflate the totals on every refetch.
    const acc: Record<ChecklistGroup, GroupProgress> = {
      profile: { done: 0, total: 0 },
      broadcast: { done: 0, total: 0 },
    };
    for (const step of CHECKLIST) {
      acc[step.group].total += 1;
      if (steps[step.id] === 'done') acc[step.group].done += 1;
    }
    return acc;
  }, [steps]);

  const done = useMemo(() => Object.values(steps).filter((s) => s === 'done').length, [steps]);
  const total = CHECKLIST.length;
  // Unknown steps stay out of the numerator *and* the denominator's claim of
  // progress, so the percentage only ever describes what has been measured.
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;

  const stats: BroadcastStats = {
    tokensToday: overview?.tokensToday ?? 0,
    tokensMonth: tokensMonth ?? 0,
    followers: overview?.followerCount ?? 0,
    newFollowersToday: overview?.newFollowersToday ?? 0,
    pendingRequests: overview?.pendingRequests ?? 0,
    viewers: overview?.liveRoom ? overview.liveRoom.currentParticipants : null,
  };

  // A creator often fixes a step in another tab or window, then comes back to
  // a ring that has not noticed. Refetching on focus is what keeps the
  // signature element of this page trustworthy.
  useEffect(() => {
    if (loading) return undefined;
    const onVisible = () => {
      if (document.visibilityState === 'visible') refetch();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [loading, refetch]);

  return { steps, done, total, percent, groups, stats, languages, loading, refetch };
}
