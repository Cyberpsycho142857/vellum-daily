import { context, reddit, redis } from '@devvit/web/server';
import { getDayNumber, getTodayUtcDayKey } from '../../shared/levels.ts';
import { getPostNavigateUrl, parseUtcDayMs } from './validation.ts';

const DAILY_POST_LOCK_TTL_MS = 72 * 60 * 60 * 1000; // 72 hours

function dailyPostKey(dayKey: string): string {
  return `vellum:dailyPost:${dayKey}`;
}

export type DailyPostResult = {
  created: boolean;
  dayKey: string;
  dayNumber: number;
  postId: string;
  url?: string;
};

export async function createPost(requestedDayKey?: string) {
  const dayKey =
    requestedDayKey && parseUtcDayMs(requestedDayKey) !== null
      ? requestedDayKey
      : getTodayUtcDayKey();
  const dayNumber = getDayNumber(dayKey);
  const paddedDay = String(dayNumber).padStart(3, '0');

  const post = await reddit.submitCustomPost({
    ...(context.subredditName ? { subredditName: context.subredditName } : {}),
    title: `VELLUM #${paddedDay} — Daily Cut-Paper Shadowbox`,
    postData: { dayKey, dayNumber },
    textFallback: {
      text: `VELLUM #${paddedDay} — Daily Cut-Paper Shadowbox (${dayKey} UTC). Layer translucent colored vellum, opaque gouache cardstock, and die-cut window mats across 6 daily shadowboxes, 18 Studio studies, and the Community Atelier. Open this post on reddit.com or the Reddit app to play.`,
    },
  });

  // Record today's post ID so the midnight scheduler does not duplicate an edition already created today.
  await redis.set(dailyPostKey(dayKey), post.id, {
    expiration: new Date(Date.now() + DAILY_POST_LOCK_TTL_MS),
  });

  return {
    post,
    dayKey,
    dayNumber,
    navigateUrl: getPostNavigateUrl(post, context.subredditName),
  };
}

/**
 * Idempotent daily post helper used by the UTC midnight scheduler and onAppInstall trigger.
 * Uses an atomic Redis SET NX lock on `vellum:dailyPost:${dayKey}` so a given UTC day is never double-posted.
 */
export async function ensureDailyPost(requestedDayKey?: string): Promise<DailyPostResult> {
  const dayKey =
    requestedDayKey && parseUtcDayMs(requestedDayKey) !== null
      ? requestedDayKey
      : getTodayUtcDayKey();
  const dayNumber = getDayNumber(dayKey);
  const lockKey = dailyPostKey(dayKey);

  const acquired = await redis.set(lockKey, 'pending', {
    nx: true,
    expiration: new Date(Date.now() + DAILY_POST_LOCK_TTL_MS),
  });

  if (acquired !== 'OK') {
    const existingPostId = (await redis.get(lockKey)) ?? 'existing';
    return {
      created: false,
      dayKey,
      dayNumber,
      postId: existingPostId,
    };
  }

  try {
    const { post, navigateUrl } = await createPost(dayKey);
    return {
      created: true,
      dayKey,
      dayNumber,
      postId: post.id,
      url: navigateUrl,
    };
  } catch (error) {
    // Release lock on failure so a subsequent retry can succeed.
    await redis.del(lockKey);
    throw error;
  }
}
