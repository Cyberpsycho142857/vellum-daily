import type {
  CommunityActionResponse,
  CommunityPlayerProgress,
  CommunityPuzzleItem,
  CompleteDailyRequest,
  CompleteDailyResponse,
  GameStateResponse,
  LeaderboardRow,
  PlayerDailyProgress,
  PlayerStats,
  PublishCommunityPuzzleRequest,
  PublishCommunityPuzzleResponse,
  SaveStageRequest,
  SaveStageResponse,
  ShareBoxRequest,
  ShareBoxResponse,
  SplashSummaryResponse,
  StudioSeriesProgress,
} from '../../shared/api.ts';
import {
  buildCuratedCommunityPuzzles,
  getDayNumber,
  getTodayUtcDayKey,
} from '../../shared/levels.ts';
import {
  encodeShadowboxCode,
  scrambleCustomShadowbox,
  validateCustomShadowbox,
} from '../../shared/vellumEngine.ts';
import { DAILY_STAGE_COUNT, STUDIO_SERIES_COUNT, type PaperSheet } from '../../shared/types.ts';

const LS_STATS_KEY = 'vellum:v3:stats';
const LS_PROG_PREFIX = 'vellum:v3:prog:';
const LS_STUDIO_KEY = 'vellum:v3:studio18';
const LS_COMMUNITY_PUZZLES_KEY = 'vellum:v3:communityPuzzles';
const LS_COMMUNITY_PROG_KEY = 'vellum:v3:communityProg';
const LS_SOLVED_DAYS_KEY = 'vellum:v3:solvedDays';

type ApiErrorBody = {
  error?: string;
  message?: string;
};

// Track in-flight stage saves per dayKey so `/api/complete` always runs after the 6th `/api/save-stage` persists.
const pendingStageSaves = new Map<string, Promise<unknown>>();

// Cache last server-returned snapshot so 401/4xx errors on `/api/complete` never wipe loaded state in the UI.
let lastServerSnapshot: {
  player: PlayerStats;
  leaderboard: LeaderboardRow[];
  totalCraftersToday: number;
} | null = null;

function isJsonResponse(res: Response): boolean {
  return res.headers.get('content-type')?.toLowerCase().includes('application/json') ?? false;
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as ApiErrorBody;
    if (typeof body?.error === 'string' && body.error.trim().length > 0) return body.error;
    if (typeof body?.message === 'string' && body.message.trim().length > 0) return body.message;
  } catch {
    // Ignore parse failure
  }
  return fallback;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Clipboard blocked or unavailable in iframe context
  }
  return false;
}

function diffLocalUtcDays(fromDayKey: string, toDayKey: string): number | null {
  const fromParts = fromDayKey.split('-').map(Number);
  const toParts = toDayKey.split('-').map(Number);
  if (fromParts.length !== 3 || toParts.length !== 3) return null;
  const fromMs = Date.UTC(fromParts[0]!, fromParts[1]! - 1, fromParts[2]!);
  const toMs = Date.UTC(toParts[0]!, toParts[1]! - 1, toParts[2]!);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return null;
  return Math.round((toMs - fromMs) / 86400000);
}

function getActiveLocalStreak(player: PlayerStats, todayUtc: string): number {
  if (!player.lastSolvedDayKey || player.currentStreak <= 0) return 0;
  const delta = diffLocalUtcDays(player.lastSolvedDayKey, todayUtc);
  if (delta === null || delta > 1) return 0;
  return player.currentStreak;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, val: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Ignore storage quota / webview restriction
  }
}

function emptyDailyProgress(dayKey: string): PlayerDailyProgress {
  return {
    dayKey,
    completedStages: Array.from({ length: DAILY_STAGE_COUNT }, () => false),
    stageMoves: Array.from({ length: DAILY_STAGE_COUNT }, () => 0),
    stageSolvedSheets: Array.from({ length: DAILY_STAGE_COUNT }, () => null),
    completedAll: false,
  };
}

function defaultGuestPlayer(): PlayerStats {
  return {
    username: 'you',
    currentStreak: 0,
    bestStreak: 0,
    totalDaysSolved: 0,
    lastSolvedDayKey: null,
  };
}

export function loadStudioSeriesProgress(): StudioSeriesProgress {
  return readJson<StudioSeriesProgress>(LS_STUDIO_KEY, {
    completed: Array.from({ length: STUDIO_SERIES_COUNT }, () => false),
    bestMoves: Array.from({ length: STUDIO_SERIES_COUNT }, () => 0),
    solvedSheets: Array.from({ length: STUDIO_SERIES_COUNT }, () => null),
  });
}

export function saveStudioStageProgress(
  stageIndex: number,
  movesUsed: number,
  sheets: PaperSheet[]
): StudioSeriesProgress {
  const prev = loadStudioSeriesProgress();
  prev.completed[stageIndex] = true;
  prev.bestMoves[stageIndex] =
    prev.bestMoves[stageIndex]! > 0
      ? Math.min(prev.bestMoves[stageIndex]!, movesUsed)
      : movesUsed;
  prev.solvedSheets[stageIndex] = sheets;
  writeJson(LS_STUDIO_KEY, prev);
  return prev;
}

export function loadCommunityPlayerProgress(): CommunityPlayerProgress {
  return readJson<CommunityPlayerProgress>(LS_COMMUNITY_PROG_KEY, {
    solvedIds: [],
    upvotedIds: [],
  });
}

export function saveCommunityPlayerProgress(next: CommunityPlayerProgress): void {
  writeJson(LS_COMMUNITY_PROG_KEY, next);
}

export async function fetchSplashSummary(dayKey?: string): Promise<SplashSummaryResponse> {
  const query = dayKey ? `?dayKey=${encodeURIComponent(dayKey)}` : '';
  try {
    const res = await fetch(`/api/splash${query}`);
    if (res.ok && isJsonResponse(res)) {
      return (await res.json()) as SplashSummaryResponse;
    }
  } catch {
    // Standalone preview fallback
  }

  const todayUtc = getTodayUtcDayKey();
  const resolvedDayKey = dayKey || todayUtc;
  const storedPlayer = readJson<PlayerStats>(LS_STATS_KEY, defaultGuestPlayer());

  return {
    dayKey: resolvedDayKey,
    dayNumber: getDayNumber(resolvedDayKey),
    postId: 'preview',
    subredditName: 'VellumDaily',
    craftersToday: 0,
    streak: getActiveLocalStreak(storedPlayer, todayUtc),
    authenticated: false,
  };
}

export async function fetchGameState(dayKey: string): Promise<GameStateResponse> {
  try {
    const res = await fetch(`/api/state?dayKey=${encodeURIComponent(dayKey)}`);
    if (res.ok && isJsonResponse(res)) {
      const data = (await res.json()) as GameStateResponse;
      lastServerSnapshot = {
        player: data.player,
        leaderboard: data.leaderboard,
        totalCraftersToday: data.totalCraftersToday,
      };
      return data;
    }
  } catch {
    // Standalone preview fallback
  }

  const todayUtc = getTodayUtcDayKey();
  const storedPlayer = readJson<PlayerStats>(LS_STATS_KEY, defaultGuestPlayer());
  const player: PlayerStats = {
    ...storedPlayer,
    currentStreak: getActiveLocalStreak(storedPlayer, todayUtc),
  };
  const progress = readJson<PlayerDailyProgress>(
    `${LS_PROG_PREFIX}${dayKey}`,
    emptyDailyProgress(dayKey)
  );
  const customLocal = readJson<CommunityPuzzleItem[]>(LS_COMMUNITY_PUZZLES_KEY, []);
  const seeded = buildCuratedCommunityPuzzles();
  const mergedCommunity = [
    ...customLocal,
    ...seeded.filter((s) => !customLocal.some((c) => c.id === s.id)),
  ].slice(0, 24);

  const leaderboard: LeaderboardRow[] = [
    { username: 'matisse_studio', totalMoves: 38, totalPar: 40, parStages: 6, rank: 1 },
    { username: 'albers_glass', totalMoves: 40, totalPar: 40, parStages: 6, rank: 2 },
    { username: 'nordic_ash', totalMoves: 43, totalPar: 40, parStages: 5, rank: 3 },
  ];

  return {
    dayKey,
    dayNumber: getDayNumber(dayKey),
    postId: 'preview',
    subredditName: 'VellumDaily',
    player,
    progress,
    communityPuzzles: mergedCommunity,
    leaderboard,
    totalCraftersToday: 0,
    authenticated: false,
  };
}

export function saveDailyStageWork(payload: SaveStageRequest): Promise<SaveStageResponse> {
  const prevPending = pendingStageSaves.get(payload.dayKey);
  const task = (async (): Promise<SaveStageResponse> => {
    if (prevPending) {
      await prevPending.catch(() => undefined);
    }

    try {
      const res = await fetch('/api/save-stage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (isJsonResponse(res)) {
        if (res.ok) {
          return (await res.json()) as SaveStageResponse;
        }
        const error = await readErrorMessage(res, 'Could not save stage progress.');
        return { ok: false, error };
      }
    } catch {
      // Network/offline preview fallback below
    }

    const key = `${LS_PROG_PREFIX}${payload.dayKey}`;
    const prog = readJson<PlayerDailyProgress>(key, emptyDailyProgress(payload.dayKey));
    prog.completedStages[payload.stageIndex] = true;
    prog.stageMoves[payload.stageIndex] =
      prog.stageMoves[payload.stageIndex]! > 0
        ? Math.min(prog.stageMoves[payload.stageIndex]!, payload.movesUsed)
        : payload.movesUsed;
    prog.stageSolvedSheets[payload.stageIndex] = payload.sheets;
    prog.completedAll = prog.completedStages.every(Boolean);
    writeJson(key, prog);
    return { ok: true };
  })();

  pendingStageSaves.set(payload.dayKey, task);
  void task.finally(() => {
    if (pendingStageSaves.get(payload.dayKey) === task) {
      pendingStageSaves.delete(payload.dayKey);
    }
  });

  return task;
}

export async function completeDailyShadowboxes(
  payload: CompleteDailyRequest
): Promise<CompleteDailyResponse> {
  // Yield one microtask so a sibling synchronous `saveDailyStageWork` call registers first, then wait for it.
  await Promise.resolve();
  const inFlightSave = pendingStageSaves.get(payload.dayKey);
  if (inFlightSave) {
    await inFlightSave.catch(() => undefined);
  }

  try {
    const res = await fetch('/api/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (isJsonResponse(res)) {
      if (res.ok) {
        const data = (await res.json()) as CompleteDailyResponse;
        lastServerSnapshot = {
          player: data.player,
          leaderboard: data.leaderboard,
          totalCraftersToday: data.totalCraftersToday,
        };
        return data;
      }
      const error = await readErrorMessage(res, 'Sign in to Reddit to save scores or publish.');
      return {
        ok: false,
        error,
        percentile: 0,
        player: lastServerSnapshot?.player ?? defaultGuestPlayer(),
        leaderboard: lastServerSnapshot?.leaderboard ?? [],
        totalCraftersToday: lastServerSnapshot?.totalCraftersToday ?? 0,
      };
    }
  } catch {
    // Local preview fallback below
  }

  const todayUtc = getTodayUtcDayKey();
  const player = readJson<PlayerStats>(LS_STATS_KEY, defaultGuestPlayer());
  const solvedDays = readJson<string[]>(LS_SOLVED_DAYS_KEY, []);
  const isFirstSolve = !solvedDays.includes(payload.dayKey);

  if (isFirstSolve) {
    solvedDays.push(payload.dayKey);
    writeJson(LS_SOLVED_DAYS_KEY, solvedDays.slice(-365));
    player.totalDaysSolved += 1;

    if (player.lastSolvedDayKey === null) {
      if (payload.dayKey === todayUtc) {
        player.currentStreak = 1;
        player.bestStreak = Math.max(player.bestStreak, 1);
        player.lastSolvedDayKey = payload.dayKey;
      }
    } else {
      const delta = diffLocalUtcDays(player.lastSolvedDayKey, payload.dayKey);
      if (delta === 1) {
        player.currentStreak = Math.max(0, player.currentStreak) + 1;
        player.bestStreak = Math.max(player.bestStreak, player.currentStreak);
        player.lastSolvedDayKey = payload.dayKey;
      } else if (delta !== null && delta > 1) {
        player.currentStreak = 1;
        player.bestStreak = Math.max(player.bestStreak, 1);
        player.lastSolvedDayKey = payload.dayKey;
      }
    }
    writeJson(LS_STATS_KEY, player);
  }

  const totalMoves = payload.stageMoves.reduce((a, b) => a + b, 0);
  const totalPar = payload.stagePars.reduce((a, b) => a + b, 0);
  const parStages = payload.stageMoves.filter(
    (m, i) => m > 0 && m <= (payload.stagePars[i] ?? 6)
  ).length;

  const leaderboard: LeaderboardRow[] = [
    { username: 'you', totalMoves, totalPar, parStages, rank: 1 },
    { username: 'matisse_studio', totalMoves: 38, totalPar, parStages: 6, rank: 2 },
    { username: 'albers_glass', totalMoves: 40, totalPar, parStages: 6, rank: 3 },
    { username: 'nordic_ash', totalMoves: 43, totalPar, parStages: 5, rank: 4 },
  ]
    .sort((a, b) => a.totalMoves - b.totalMoves || b.parStages - a.parStages)
    .map((r, i) => ({ ...r, rank: i + 1 }));

  const myRank = leaderboard.find((r) => r.username === 'you')?.rank ?? 1;
  const percentile = Math.max(
    1,
    Math.min(100, Math.round((1 - (myRank - 1) / leaderboard.length) * 100))
  );

  return {
    ok: true,
    percentile,
    player: {
      ...player,
      currentStreak: getActiveLocalStreak(player, todayUtc),
    },
    leaderboard,
    totalCraftersToday: 1,
  };
}

export async function publishCommunityPuzzle(
  payload: PublishCommunityPuzzleRequest
): Promise<PublishCommunityPuzzleResponse> {
  try {
    const res = await fetch('/api/community/publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (isJsonResponse(res)) {
      if (res.ok) {
        return (await res.json()) as PublishCommunityPuzzleResponse;
      }
      const error = await readErrorMessage(res, 'Could not publish community shadowbox.');
      return { ok: false, error, message: error };
    }
  } catch {
    // Local preview fallback below
  }

  const check = validateCustomShadowbox(payload.targetSheets);
  if (!check.valid) {
    const error = check.reason ?? 'Shadowbox did not pass craftability validation.';
    return { ok: false, error, message: error };
  }

  const id = `usr-${Date.now()}`;
  const puzzle: CommunityPuzzleItem = {
    id,
    title: payload.title.trim().slice(0, 28) || 'Untitled Study',
    author: 'you',
    targetSheets: payload.targetSheets,
    initialSheets: scrambleCustomShadowbox(payload.targetSheets, id),
    allowFlip: check.allowFlip,
    allowInvert: check.allowInvert,
    parMoves: check.parMoves,
    attempts: 1,
    solves: 1,
    upvotes: 1,
    createdAt: Date.now(),
    shareCode: encodeShadowboxCode(payload.targetSheets),
  };

  const prev = readJson<CommunityPuzzleItem[]>(LS_COMMUNITY_PUZZLES_KEY, []);
  writeJson(LS_COMMUNITY_PUZZLES_KEY, [puzzle, ...prev].slice(0, 18));

  return {
    ok: true,
    puzzle,
    postedToReddit: false,
    message: `"${puzzle.title}" published to Community Exhibition!`,
  };
}

export async function recordCommunitySolve(puzzleId: string): Promise<CommunityActionResponse> {
  try {
    const res = await fetch('/api/community/solve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ puzzleId, solved: true }),
    });
    if (isJsonResponse(res)) {
      if (res.ok) {
        return (await res.json()) as CommunityActionResponse;
      }
      const error = await readErrorMessage(res, 'Could not record solve.');
      return { ok: false, error };
    }
  } catch {
    // Local fallback handled optimistically in UI
  }
  return { ok: true };
}

export async function upvoteCommunityPuzzle(puzzleId: string): Promise<CommunityActionResponse> {
  try {
    const res = await fetch('/api/community/upvote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ puzzleId }),
    });
    if (isJsonResponse(res)) {
      if (res.ok) {
        return (await res.json()) as CommunityActionResponse;
      }
      const error = await readErrorMessage(res, 'Could not record upvote.');
      return { ok: false, error };
    }
  } catch {
    // Local fallback handled optimistically in UI
  }
  return { ok: true };
}

export async function shareShadowboxFolio(payload: ShareBoxRequest): Promise<ShareBoxResponse> {
  try {
    const res = await fetch('/api/share-comment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (isJsonResponse(res)) {
      if (res.ok) {
        const data = (await res.json()) as ShareBoxResponse;
        if (!data.postedToReddit && data.commentText) {
          const copied = await copyTextToClipboard(data.commentText);
          return {
            ...data,
            message: copied
              ? 'Copied spoiler-free shadowbox stamp to clipboard!'
              : 'Reddit comment unavailable and clipboard access was blocked.',
          };
        }
        return data;
      }

      const error = await readErrorMessage(res, 'Could not share shadowbox stamp.');
      return {
        ok: false,
        postedToReddit: false,
        commentText: '',
        message: error,
        error,
      };
    }
  } catch {
    // Standalone preview fallback below
  }

  const cappedMoves = payload.stageMoves.slice(0, DAILY_STAGE_COUNT);
  const cappedPars = payload.stagePars.slice(0, DAILY_STAGE_COUNT);
  const pips = cappedMoves
    .map((m, i) => (m <= 0 ? '⬜' : m <= (cappedPars[i] ?? 6) ? '🟩' : '🟨'))
    .join('');
  const sumMoves = cappedMoves.reduce((a, b) => a + b, 0);
  const sumPar = cappedPars.reduce((a, b) => a + b, 0);
  const commentText = `VELLUM #${String(payload.dayNumber).padStart(3, '0')} · Cut-Paper Shadowbox\n${pips} (${sumMoves}/${sumPar} moves · Streak ${payload.streak})`;

  const copied = await copyTextToClipboard(commentText);

  return {
    ok: true,
    postedToReddit: false,
    commentText,
    message: copied
      ? 'Copied spoiler-free shadowbox stamp to clipboard!'
      : 'Clipboard access unavailable in this view.',
  };
}
