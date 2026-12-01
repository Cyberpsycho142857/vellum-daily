import { randomUUID } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import type {
  CommunityActionResponse,
  CommunityPuzzleItem,
  CompleteDailyRequest,
  CompleteDailyResponse,
  GameStateResponse,
  LeaderboardRow,
  PlayerDailyProgress,
  PlayerStats,
  PublishCommunityPuzzleRequest,
  PublishCommunityPuzzleResponse,
  RecordCommunitySolveRequest,
  SaveStageRequest,
  SaveStageResponse,
  ShareBoxRequest,
  ShareBoxResponse,
  SplashSummaryResponse,
  UpvoteCommunityPuzzleRequest,
} from '../../shared/api.ts';
import {
  buildCuratedCommunityPuzzles,
  getDailyShadowboxes,
  getDayNumber,
  getTodayUtcDayKey,
} from '../../shared/levels.ts';
import {
  compareShadowboxGrids,
  compositeShadowboxGrid,
  encodeShadowboxCode,
  scrambleCustomShadowbox,
  validateCustomShadowbox,
} from '../../shared/vellumEngine.ts';
import { DAILY_STAGE_COUNT } from '../../shared/types.ts';
import {
  applyDailyCompletionToStats,
  buildSpoilerFreeStamp,
  computeLeaderboardPercentile,
  encodeLeaderboardScore,
  getActiveStreak,
  resolveDayKeyFromRequest,
  safeJsonParse,
  sanitizePaperSheets,
  sanitizePuzzleTitle,
  validateDayKey,
} from '../core/validation.ts';

export const api = new Hono();

const UNAUTH_ERROR = 'Sign in to Reddit to save scores or publish.';
const DAILY_KEY_TTL_SECONDS = 90 * 24 * 60 * 60; // 90 days
const RATE_LIMIT_WINDOW_SECONDS = 60 * 60; // 1 hour
const PUBLISH_RATE_LIMIT = 5;
const SHARE_RATE_LIMIT = 5;
const MAX_COMMUNITY_PUZZLES = 50;
const MAX_COMMUNITY_RETURNED = 24;
const LEADERBOARD_TOP_LIMIT = 12;

const COMMUNITY_PUZZLES_KEY = 'vellum:community:puzzles';
const COMMUNITY_ORDER_KEY = 'vellum:community:order';
const COMMUNITY_ATTEMPTS_KEY = 'vellum:community:attempts';
const COMMUNITY_SOLVES_KEY = 'vellum:community:solves';
const COMMUNITY_UPVOTES_KEY = 'vellum:community:upvotes';

const CURATED_COMMUNITY_LIST = buildCuratedCommunityPuzzles();
const CURATED_COMMUNITY_IDS = new Set(CURATED_COMMUNITY_LIST.map((item) => item.id));

const STUDIO_BENCHMARK_ROWS: readonly LeaderboardRow[] = [
  { username: 'matisse_studio', totalMoves: 38, totalPar: 40, parStages: 6, rank: 1 },
  { username: 'albers_glass', totalMoves: 40, totalPar: 40, parStages: 6, rank: 2 },
  { username: 'nordic_ash', totalMoves: 43, totalPar: 40, parStages: 5, rank: 3 },
];

type StoredLeaderboardMeta = {
  totalMoves: number;
  totalPar: number;
  parStages: number;
};

function statsKey(username: string): string {
  return `vellum:stats:${username}`;
}

function solvedDaysKey(username: string): string {
  return `vellum:solvedDays:${username}`;
}

function progressKey(dayKey: string, username: string): string {
  return `vellum:prog:${dayKey}:${username}`;
}

function leaderboardZSetKey(dayKey: string): string {
  return `vellum:lb:z:${dayKey}`;
}

function leaderboardMetaKey(dayKey: string): string {
  return `vellum:lb:meta:${dayKey}`;
}

function emptyProgress(dayKey: string): PlayerDailyProgress {
  return {
    dayKey,
    completedStages: Array.from({ length: DAILY_STAGE_COUNT }, () => false),
    stageMoves: Array.from({ length: DAILY_STAGE_COUNT }, () => 0),
    stageSolvedSheets: Array.from({ length: DAILY_STAGE_COUNT }, () => null),
    completedAll: false,
  };
}

function defaultPlayerStats(username: string): PlayerStats {
  return {
    username,
    currentStreak: 0,
    bestStreak: 0,
    totalDaysSolved: 0,
    lastSolvedDayKey: null,
  };
}

function normalizeProgress(raw: string | undefined, dayKey: string): PlayerDailyProgress {
  const fallback = emptyProgress(dayKey);
  const parsed = safeJsonParse<Partial<PlayerDailyProgress>>(raw, fallback);
  const completedStages = Array.from({ length: DAILY_STAGE_COUNT }, (_, i) =>
    Boolean(parsed.completedStages?.[i])
  );
  const stageMoves = Array.from({ length: DAILY_STAGE_COUNT }, (_, i) => {
    const val = parsed.stageMoves?.[i];
    return typeof val === 'number' && Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
  });
  const stageSolvedSheets = Array.from({ length: DAILY_STAGE_COUNT }, (_, i) => {
    const val = parsed.stageSolvedSheets?.[i];
    return Array.isArray(val) ? val : null;
  });

  return {
    dayKey,
    completedStages,
    stageMoves,
    stageSolvedSheets,
    completedAll: completedStages.every(Boolean),
  };
}

async function readJsonObject<T>(
  c: Context
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const parsed: unknown = await c.req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Expected a JSON object body.' };
    }
    return { ok: true, data: parsed as T };
  } catch {
    return { ok: false, error: 'Malformed JSON request body.' };
  }
}

async function checkHourlyRateLimit(key: string, maxRequests: number): Promise<boolean> {
  const count = await redis.incrBy(key, 1);
  if (count === 1) {
    await redis.expire(key, RATE_LIMIT_WINDOW_SECONDS);
  }
  return count <= maxRequests;
}

async function loadLeaderboard(
  dayKey: string
): Promise<{ leaderboard: LeaderboardRow[]; totalCraftersToday: number }> {
  const zKey = leaderboardZSetKey(dayKey);
  const metaKey = leaderboardMetaKey(dayKey);

  const [topMembers, totalCraftersToday] = await Promise.all([
    redis.zRange(zKey, 0, LEADERBOARD_TOP_LIMIT - 1, { by: 'rank' }),
    redis.zCard(zKey),
  ]);

  if (topMembers.length === 0) {
    return {
      leaderboard: STUDIO_BENCHMARK_ROWS.map((r) => ({ ...r })),
      totalCraftersToday: 0,
    };
  }

  const usernames = topMembers.map((entry) => entry.member);
  const metaValues = await redis.hMGet(metaKey, usernames);

  const leaderboard: LeaderboardRow[] = topMembers.map((entry, idx) => {
    const fallbackMoves = Math.max(1, Math.floor(entry.score / 100));
    const fallbackPars = Math.max(
      0,
      Math.min(DAILY_STAGE_COUNT, DAILY_STAGE_COUNT - Math.round(entry.score % 100))
    );
    const meta = safeJsonParse<Partial<StoredLeaderboardMeta>>(metaValues[idx], {});

    return {
      username: entry.member,
      totalMoves:
        typeof meta.totalMoves === 'number' && Number.isFinite(meta.totalMoves)
          ? meta.totalMoves
          : fallbackMoves,
      totalPar:
        typeof meta.totalPar === 'number' && Number.isFinite(meta.totalPar) ? meta.totalPar : 40,
      parStages:
        typeof meta.parStages === 'number' && Number.isFinite(meta.parStages)
          ? meta.parStages
          : fallbackPars,
      rank: idx + 1,
    };
  });

  return { leaderboard, totalCraftersToday };
}

async function loadCommunityPuzzles(): Promise<CommunityPuzzleItem[]> {
  const ordered = await redis.zRange(COMMUNITY_ORDER_KEY, 0, MAX_COMMUNITY_RETURNED - 1, {
    by: 'rank',
    reverse: true,
  });

  let userCreated: CommunityPuzzleItem[] = [];
  if (ordered.length > 0) {
    const ids = ordered.map((entry) => entry.member);
    const rawItems = await redis.hMGet(COMMUNITY_PUZZLES_KEY, ids);
    userCreated = rawItems
      .map((json) => safeJsonParse<CommunityPuzzleItem | null>(json, null))
      .filter((item): item is CommunityPuzzleItem => item !== null);
  } else {
    // Graceful migration if puzzles existed in hash before the order ZSET was introduced
    const legacy = await redis.hGetAll(COMMUNITY_PUZZLES_KEY);
    const parsedLegacy = Object.values(legacy ?? {})
      .map((json) => safeJsonParse<CommunityPuzzleItem | null>(json, null))
      .filter((item): item is CommunityPuzzleItem => item !== null)
      .sort((a, b) => b.createdAt - a.createdAt);

    if (parsedLegacy.length > 0) {
      await redis.zAdd(
        COMMUNITY_ORDER_KEY,
        ...parsedLegacy.map((item) => ({ member: item.id, score: item.createdAt }))
      );
      userCreated = parsedLegacy.slice(0, MAX_COMMUNITY_RETURNED);
    }
  }

  const userIds = new Set(userCreated.map((u) => u.id));
  const mergedBase = [
    ...userCreated,
    ...CURATED_COMMUNITY_LIST.filter((s) => !userIds.has(s.id)).map((s) => ({ ...s })),
  ].slice(0, MAX_COMMUNITY_RETURNED);

  if (mergedBase.length === 0) return [];

  const mergedIds = mergedBase.map((item) => item.id);
  const [attemptDeltas, solveDeltas, upvoteDeltas] = await Promise.all([
    redis.hMGet(COMMUNITY_ATTEMPTS_KEY, mergedIds),
    redis.hMGet(COMMUNITY_SOLVES_KEY, mergedIds),
    redis.hMGet(COMMUNITY_UPVOTES_KEY, mergedIds),
  ]);

  return mergedBase.map((item, idx) => {
    const addAttempts = Number(attemptDeltas[idx] ?? 0) || 0;
    const addSolves = Number(solveDeltas[idx] ?? 0) || 0;
    const addUpvotes = Number(upvoteDeltas[idx] ?? 0) || 0;
    return {
      ...item,
      attempts: item.attempts + Math.max(0, addAttempts),
      solves: item.solves + Math.max(0, addSolves),
      upvotes: item.upvotes + Math.max(0, addUpvotes),
    };
  });
}

async function puzzleExists(puzzleId: string): Promise<boolean> {
  if (CURATED_COMMUNITY_IDS.has(puzzleId)) return true;
  const raw = await redis.hGet(COMMUNITY_PUZZLES_KEY, puzzleId);
  return raw !== undefined;
}

api.get('/splash', async (c) => {
  const todayUtc = getTodayUtcDayKey();
  const resolved = resolveDayKeyFromRequest(c.req.query('dayKey'), context.postData?.dayKey, todayUtc);
  if (!resolved.ok) {
    return c.json({ ok: false, error: resolved.error }, 400);
  }

  const dayKey = resolved.dayKey;
  const dayNumber = getDayNumber(dayKey);
  const username = await reddit.getCurrentUsername();

  const [craftersToday, statsJson] = await Promise.all([
    redis.zCard(leaderboardZSetKey(dayKey)),
    username ? redis.get(statsKey(username)) : Promise.resolve(undefined),
  ]);

  const player = username
    ? safeJsonParse<PlayerStats>(statsJson, defaultPlayerStats(username))
    : defaultPlayerStats('guest');

  return c.json<SplashSummaryResponse>({
    dayKey,
    dayNumber,
    postId: context.postId ?? 'local-post',
    subredditName: context.subredditName ?? 'VellumDaily',
    craftersToday,
    streak: username ? getActiveStreak(player, todayUtc) : 0,
    authenticated: Boolean(username),
  });
});

api.get('/state', async (c) => {
  const todayUtc = getTodayUtcDayKey();
  const resolved = resolveDayKeyFromRequest(c.req.query('dayKey'), context.postData?.dayKey, todayUtc);
  if (!resolved.ok) {
    return c.json({ ok: false, error: resolved.error }, 400);
  }

  const dayKey = resolved.dayKey;
  const dayNumber = getDayNumber(dayKey);
  const username = await reddit.getCurrentUsername();

  const [statsJson, progJson, communityPuzzles, lbResult] = await Promise.all([
    username ? redis.get(statsKey(username)) : Promise.resolve(undefined),
    username ? redis.get(progressKey(dayKey, username)) : Promise.resolve(undefined),
    loadCommunityPuzzles(),
    loadLeaderboard(dayKey),
  ]);

  const storedPlayer = username
    ? safeJsonParse<PlayerStats>(statsJson, defaultPlayerStats(username))
    : defaultPlayerStats('guest');

  const player: PlayerStats = {
    ...storedPlayer,
    username: username ?? 'guest',
    currentStreak: username ? getActiveStreak(storedPlayer, todayUtc) : 0,
  };

  const progress = username ? normalizeProgress(progJson, dayKey) : emptyProgress(dayKey);

  return c.json<GameStateResponse>({
    dayKey,
    dayNumber,
    postId: context.postId ?? 'local-post',
    subredditName: context.subredditName ?? 'VellumDaily',
    player,
    progress,
    communityPuzzles,
    leaderboard: lbResult.leaderboard,
    totalCraftersToday: lbResult.totalCraftersToday,
    authenticated: Boolean(username),
  });
});

api.post('/save-stage', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) {
    return c.json<SaveStageResponse>({ ok: false, error: UNAUTH_ERROR }, 401);
  }

  const parsed = await readJsonObject<Partial<SaveStageRequest>>(c);
  if (!parsed.ok) {
    return c.json<SaveStageResponse>({ ok: false, error: parsed.error }, 400);
  }
  const body = parsed.data;

  const todayUtc = getTodayUtcDayKey();
  const dayCheck = validateDayKey(body.dayKey, todayUtc);
  if (!dayCheck.ok) {
    return c.json<SaveStageResponse>({ ok: false, error: dayCheck.error }, 400);
  }

  const stageIndex = body.stageIndex;
  if (
    typeof stageIndex !== 'number' ||
    !Number.isInteger(stageIndex) ||
    stageIndex < 0 ||
    stageIndex >= DAILY_STAGE_COUNT
  ) {
    return c.json<SaveStageResponse>({ ok: false, error: 'Invalid stageIndex (expected 0..5).' }, 400);
  }

  const movesUsed = body.movesUsed;
  if (
    typeof movesUsed !== 'number' ||
    !Number.isInteger(movesUsed) ||
    movesUsed < 1 ||
    movesUsed > 999
  ) {
    return c.json<SaveStageResponse>(
      { ok: false, error: 'Invalid movesUsed (expected integer 1..999).' },
      400
    );
  }

  const sheets = sanitizePaperSheets(body.sheets, 1, 8);
  if (!sheets) {
    return c.json<SaveStageResponse>({ ok: false, error: 'Invalid solved sheet state.' }, 400);
  }

  const expectedStage = getDailyShadowboxes(dayCheck.dayKey)[stageIndex];
  if (!expectedStage || sheets.length !== expectedStage.targetSheets.length) {
    return c.json<SaveStageResponse>({ ok: false, error: 'Sheet count does not match daily stage.' }, 400);
  }

  const verified = compareShadowboxGrids(
    compositeShadowboxGrid(expectedStage.targetSheets),
    compositeShadowboxGrid(sheets)
  );
  if (!verified.exactMatch) {
    return c.json<SaveStageResponse>(
      { ok: false, error: 'Submitted sheets do not match the target shadowbox.' },
      400
    );
  }

  const pKey = progressKey(dayCheck.dayKey, username);
  const raw = await redis.get(pKey);
  const prog = normalizeProgress(raw, dayCheck.dayKey);

  prog.completedStages[stageIndex] = true;
  prog.stageMoves[stageIndex] =
    prog.stageMoves[stageIndex]! > 0
      ? Math.min(prog.stageMoves[stageIndex]!, movesUsed)
      : movesUsed;
  prog.stageSolvedSheets[stageIndex] = sheets;
  prog.completedAll = prog.completedStages.every(Boolean);

  await redis.set(pKey, JSON.stringify(prog));
  await redis.expire(pKey, DAILY_KEY_TTL_SECONDS);

  return c.json<SaveStageResponse>({ ok: true });
});

api.post('/complete', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) {
    return c.json({ ok: false, error: UNAUTH_ERROR }, 401);
  }

  const parsed = await readJsonObject<Partial<CompleteDailyRequest>>(c);
  if (!parsed.ok) {
    return c.json({ ok: false, error: parsed.error }, 400);
  }

  const todayUtc = getTodayUtcDayKey();
  const dayCheck = validateDayKey(parsed.data.dayKey, todayUtc);
  if (!dayCheck.ok) {
    return c.json({ ok: false, error: dayCheck.error }, 400);
  }
  const dayKey = dayCheck.dayKey;

  const progRaw = await redis.get(progressKey(dayKey, username));
  const prog = normalizeProgress(progRaw, dayKey);
  const allSolvedAuthoritatively =
    prog.completedStages.length === DAILY_STAGE_COUNT &&
    prog.completedStages.every(Boolean) &&
    prog.stageMoves.every((m) => m >= 1);

  if (!allSolvedAuthoritatively) {
    return c.json(
      { ok: false, error: 'Complete all 6 daily shadowboxes before submitting your folio.' },
      400
    );
  }

  // Authoritative scoring derived strictly from persisted server progress + canonical stage pars.
  const serverStages = getDailyShadowboxes(dayKey);
  const stagePars = serverStages.map((s) => s.parMoves);
  const totalMoves = prog.stageMoves.reduce((sum, m) => sum + m, 0);
  const totalPar = stagePars.reduce((sum, p) => sum + p, 0);
  const parStages = prog.stageMoves.filter((m, i) => m > 0 && m <= (stagePars[i] ?? 6)).length;

  const sKey = statsKey(username);
  const [rawStats, firstSolveFlag] = await Promise.all([
    redis.get(sKey),
    redis.hSetNX(solvedDaysKey(username), dayKey, '1'),
  ]);

  const prevPlayer = safeJsonParse<PlayerStats>(rawStats, defaultPlayerStats(username));
  const updatedPlayer = applyDailyCompletionToStats(
    { ...prevPlayer, username },
    dayKey,
    todayUtc,
    firstSolveFlag === 1
  );

  if (firstSolveFlag === 1) {
    await redis.set(sKey, JSON.stringify(updatedPlayer));
  }

  const zKey = leaderboardZSetKey(dayKey);
  const metaKey = leaderboardMetaKey(dayKey);
  const compositeScore = encodeLeaderboardScore(totalMoves, parStages);
  const existingScore = await redis.zScore(zKey, username);

  if (existingScore === undefined || compositeScore < existingScore) {
    await Promise.all([
      redis.zAdd(zKey, { member: username, score: compositeScore }),
      redis.hSet(metaKey, {
        [username]: JSON.stringify({ totalMoves, totalPar, parStages } satisfies StoredLeaderboardMeta),
      }),
    ]);
    await Promise.all([
      redis.expire(zKey, DAILY_KEY_TTL_SECONDS),
      redis.expire(metaKey, DAILY_KEY_TTL_SECONDS),
    ]);
  }

  const [{ leaderboard, totalCraftersToday }, zeroRank] = await Promise.all([
    loadLeaderboard(dayKey),
    redis.zRank(zKey, username),
  ]);

  const myRank = zeroRank !== undefined ? zeroRank + 1 : Math.max(1, totalCraftersToday);
  const percentile = computeLeaderboardPercentile(myRank, Math.max(1, totalCraftersToday));

  return c.json<CompleteDailyResponse>({
    ok: true,
    percentile,
    player: {
      ...updatedPlayer,
      currentStreak: getActiveStreak(updatedPlayer, todayUtc),
    },
    leaderboard,
    totalCraftersToday,
  });
});

api.post('/community/publish', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) {
    return c.json<PublishCommunityPuzzleResponse>(
      { ok: false, error: UNAUTH_ERROR, message: UNAUTH_ERROR },
      401
    );
  }

  const parsed = await readJsonObject<Partial<PublishCommunityPuzzleRequest>>(c);
  if (!parsed.ok) {
    return c.json<PublishCommunityPuzzleResponse>(
      { ok: false, error: parsed.error, message: parsed.error },
      400
    );
  }
  const body = parsed.data;

  const sanitizedSheets = sanitizePaperSheets(body.targetSheets, 3, 5);
  if (!sanitizedSheets) {
    const err = 'Provide between 3 and 5 valid cut-paper sheets to publish.';
    return c.json<PublishCommunityPuzzleResponse>({ ok: false, error: err, message: err }, 400);
  }

  const check = validateCustomShadowbox(sanitizedSheets);
  if (!check.valid) {
    const err = check.reason ?? 'Shadowbox did not pass craftability validation.';
    return c.json<PublishCommunityPuzzleResponse>({ ok: false, error: err, message: err }, 400);
  }

  const allowed = await checkHourlyRateLimit(`vellum:rl:publish:${username}`, PUBLISH_RATE_LIMIT);
  if (!allowed) {
    const err = 'Publishing limit reached (5 shadowboxes/hour). Please try again shortly.';
    return c.json<PublishCommunityPuzzleResponse>({ ok: false, error: err, message: err }, 429);
  }

  const now = Date.now();
  const id = `usr-${now}-${randomUUID().slice(0, 8)}`;
  const cleanTitle = sanitizePuzzleTitle(body.title);
  const normalizedTarget = sanitizedSheets.map((s, idx) => ({ ...s, id: `sheet-${idx + 1}` }));

  const puzzle: CommunityPuzzleItem = {
    id,
    title: cleanTitle,
    author: username,
    targetSheets: normalizedTarget,
    initialSheets: scrambleCustomShadowbox(normalizedTarget, id),
    allowFlip: check.allowFlip,
    allowInvert: check.allowInvert,
    parMoves: check.parMoves,
    attempts: 1,
    solves: 1,
    upvotes: 1,
    createdAt: now,
    shareCode: encodeShadowboxCode(normalizedTarget),
  };

  await Promise.all([
    redis.hSet(COMMUNITY_PUZZLES_KEY, { [puzzle.id]: JSON.stringify(puzzle) }),
    redis.zAdd(COMMUNITY_ORDER_KEY, { member: puzzle.id, score: now }),
  ]);

  // Cap stored user-published puzzles to MAX_COMMUNITY_PUZZLES by evicting oldest entries.
  const storedCount = await redis.zCard(COMMUNITY_ORDER_KEY);
  if (storedCount > MAX_COMMUNITY_PUZZLES) {
    const overflow = storedCount - MAX_COMMUNITY_PUZZLES;
    const oldest = await redis.zRange(COMMUNITY_ORDER_KEY, 0, overflow - 1, { by: 'rank' });
    const evictIds = oldest.map((entry) => entry.member);
    if (evictIds.length > 0) {
      await Promise.all([
        redis.zRem(COMMUNITY_ORDER_KEY, evictIds),
        redis.hDel(COMMUNITY_PUZZLES_KEY, evictIds),
        redis.hDel(COMMUNITY_ATTEMPTS_KEY, evictIds),
        redis.hDel(COMMUNITY_SOLVES_KEY, evictIds),
        redis.hDel(COMMUNITY_UPVOTES_KEY, evictIds),
      ]);
    }
  }

  let postedToReddit = false;
  if (body.postComment && context.postId) {
    try {
      await reddit.submitComment({
        id: context.postId,
        text: `New VELLUM Community Shadowbox by u/${username}: "${puzzle.title}" (${puzzle.targetSheets.length} sheets · Par ${puzzle.parMoves})\nOpen the Community tab in this post to reconstruct it!`,
      });
      postedToReddit = true;
    } catch {
      // Non-fatal: puzzle is still published in the Community Exhibition
    }
  }

  return c.json<PublishCommunityPuzzleResponse>({
    ok: true,
    puzzle,
    postedToReddit,
    message: postedToReddit
      ? `Published "${puzzle.title}" to Community & Reddit thread!`
      : `Published "${puzzle.title}" to Community Exhibition!`,
  });
});

api.post('/community/solve', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) {
    return c.json<CommunityActionResponse>({ ok: false, error: UNAUTH_ERROR }, 401);
  }

  const parsed = await readJsonObject<Partial<RecordCommunitySolveRequest>>(c);
  if (!parsed.ok) {
    return c.json<CommunityActionResponse>({ ok: false, error: parsed.error }, 400);
  }

  const puzzleId = typeof parsed.data.puzzleId === 'string' ? parsed.data.puzzleId.trim() : '';
  if (puzzleId.length === 0 || puzzleId.length > 64) {
    return c.json<CommunityActionResponse>({ ok: false, error: 'Invalid puzzleId.' }, 400);
  }

  if (!(await puzzleExists(puzzleId))) {
    return c.json<CommunityActionResponse>({ ok: false, error: 'Community puzzle not found.' }, 404);
  }

  const firstAttempt = await redis.hSetNX(`vellum:community:attempted:${puzzleId}`, username, '1');
  if (firstAttempt === 1) {
    await redis.hIncrBy(COMMUNITY_ATTEMPTS_KEY, puzzleId, 1);
  }

  let alreadyRecorded = false;
  if (parsed.data.solved === true) {
    const firstSolve = await redis.hSetNX(`vellum:community:solved:${puzzleId}`, username, '1');
    if (firstSolve === 1) {
      await redis.hIncrBy(COMMUNITY_SOLVES_KEY, puzzleId, 1);
    } else {
      alreadyRecorded = true;
    }
  }

  return c.json<CommunityActionResponse>({ ok: true, alreadyRecorded });
});

api.post('/community/upvote', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) {
    return c.json<CommunityActionResponse>({ ok: false, error: UNAUTH_ERROR }, 401);
  }

  const parsed = await readJsonObject<Partial<UpvoteCommunityPuzzleRequest>>(c);
  if (!parsed.ok) {
    return c.json<CommunityActionResponse>({ ok: false, error: parsed.error }, 400);
  }

  const puzzleId = typeof parsed.data.puzzleId === 'string' ? parsed.data.puzzleId.trim() : '';
  if (puzzleId.length === 0 || puzzleId.length > 64) {
    return c.json<CommunityActionResponse>({ ok: false, error: 'Invalid puzzleId.' }, 400);
  }

  if (!(await puzzleExists(puzzleId))) {
    return c.json<CommunityActionResponse>({ ok: false, error: 'Community puzzle not found.' }, 404);
  }

  const added = await redis.hSetNX(`vellum:community:upvoted:${puzzleId}`, username, '1');
  if (added === 1) {
    await redis.hIncrBy(COMMUNITY_UPVOTES_KEY, puzzleId, 1);
  }

  return c.json<CommunityActionResponse>({ ok: true, alreadyRecorded: added === 0 });
});

api.post('/share-comment', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) {
    return c.json<ShareBoxResponse>(
      {
        ok: false,
        postedToReddit: false,
        commentText: '',
        message: UNAUTH_ERROR,
        error: UNAUTH_ERROR,
      },
      401
    );
  }

  const parsed = await readJsonObject<Partial<ShareBoxRequest>>(c);
  if (!parsed.ok) {
    return c.json<ShareBoxResponse>(
      {
        ok: false,
        postedToReddit: false,
        commentText: '',
        message: parsed.error,
        error: parsed.error,
      },
      400
    );
  }
  const body = parsed.data;

  const todayUtc = getTodayUtcDayKey();
  let dayNumber = typeof body.dayNumber === 'number' ? body.dayNumber : 1;
  if (typeof body.dayKey === 'string' && body.dayKey.trim().length > 0) {
    const dayCheck = validateDayKey(body.dayKey, todayUtc);
    if (!dayCheck.ok) {
      return c.json<ShareBoxResponse>(
        {
          ok: false,
          postedToReddit: false,
          commentText: '',
          message: dayCheck.error,
          error: dayCheck.error,
        },
        400
      );
    }
    dayNumber = getDayNumber(dayCheck.dayKey);
  }

  const stamp = buildSpoilerFreeStamp({
    username,
    dayNumber,
    stageMoves: body.stageMoves ?? [],
    stagePars: body.stagePars ?? [],
    streak: body.streak ?? 0,
  });
  if (!stamp.ok) {
    return c.json<ShareBoxResponse>(
      {
        ok: false,
        postedToReddit: false,
        commentText: '',
        message: stamp.error,
        error: stamp.error,
      },
      400
    );
  }

  const allowed = await checkHourlyRateLimit(`vellum:rl:share:${username}`, SHARE_RATE_LIMIT);
  if (!allowed) {
    const err = 'Share limit reached (5 comments/hour). Copy your stamp locally instead.';
    return c.json<ShareBoxResponse>(
      {
        ok: false,
        postedToReddit: false,
        commentText: stamp.text,
        message: err,
        error: err,
      },
      429
    );
  }

  if (context.postId) {
    try {
      await reddit.submitComment({ id: context.postId, text: stamp.text });
      return c.json<ShareBoxResponse>({
        ok: true,
        postedToReddit: true,
        commentText: stamp.text,
        message: 'Posted spoiler-free shadowbox stamp to Reddit thread!',
      });
    } catch {
      // Fall through so the client copies `commentText` to clipboard honestly
    }
  }

  return c.json<ShareBoxResponse>({
    ok: true,
    postedToReddit: false,
    commentText: stamp.text,
    message: 'Could not post directly to Reddit — copying stamp to clipboard.',
  });
});
