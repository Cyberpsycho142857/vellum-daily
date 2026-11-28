import type {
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
  StudioSeriesProgress,
} from '../../shared/api.ts';
import { buildCuratedCommunityPuzzles, getDayNumber } from '../../shared/levels.ts';
import {
  encodeShadowboxCode,
  scrambleCustomShadowbox,
  validateCustomShadowbox,
} from '../../shared/vellumEngine.ts';
import { DAILY_STAGE_COUNT, STUDIO_SERIES_COUNT, type PaperSheet } from '../../shared/types.ts';

const LS_STATS_KEY = 'vellum:v1:stats';
const LS_PROG_PREFIX = 'vellum:v1:prog:';
const LS_STUDIO_KEY = 'vellum:v1:studio18';
const LS_COMMUNITY_PUZZLES_KEY = 'vellum:v1:communityPuzzles';
const LS_COMMUNITY_PROG_KEY = 'vellum:v1:communityProg';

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

export async function fetchGameState(dayKey: string): Promise<GameStateResponse> {
  try {
    const res = await fetch(`/api/state?dayKey=${encodeURIComponent(dayKey)}`);
    if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
      return (await res.json()) as GameStateResponse;
    }
  } catch {
    // Standalone preview fallback
  }

  const player = readJson<PlayerStats>(LS_STATS_KEY, {
    username: 'you',
    currentStreak: 1,
    bestStreak: 1,
    totalDaysSolved: 0,
    lastSolvedDayKey: null,
  });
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
    totalCraftersToday: 84,
  };
}

export async function saveDailyStageWork(payload: SaveStageRequest): Promise<SaveStageResponse> {
  try {
    const res = await fetch('/api/save-stage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
      return (await res.json()) as SaveStageResponse;
    }
  } catch {
    // Local fallback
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
}

export async function completeDailyShadowboxes(
  payload: CompleteDailyRequest
): Promise<CompleteDailyResponse> {
  try {
    const res = await fetch('/api/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
      return (await res.json()) as CompleteDailyResponse;
    }
  } catch {
    // Local fallback
  }

  const player = readJson<PlayerStats>(LS_STATS_KEY, {
    username: 'you',
    currentStreak: 0,
    bestStreak: 0,
    totalDaysSolved: 0,
    lastSolvedDayKey: null,
  });

  if (player.lastSolvedDayKey !== payload.dayKey) {
    player.currentStreak += 1;
    player.bestStreak = Math.max(player.bestStreak, player.currentStreak);
    player.totalDaysSolved += 1;
    player.lastSolvedDayKey = payload.dayKey;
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
    .sort((a, b) => a.totalMoves - b.totalMoves)
    .map((r, i) => ({ ...r, rank: i + 1 }));

  return {
    ok: true,
    percentile: totalMoves <= totalPar ? 96 : 84,
    player,
    leaderboard,
    totalCraftersToday: 85,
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
    if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
      return (await res.json()) as PublishCommunityPuzzleResponse;
    }
  } catch {
    // Local fallback
  }

  const check = validateCustomShadowbox(payload.targetSheets);
  const id = `usr-${Date.now()}`;
  const puzzle: CommunityPuzzleItem = {
    id,
    title: payload.title.trim() || 'Untitled Study',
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

export async function recordCommunitySolve(puzzleId: string): Promise<void> {
  try {
    await fetch('/api/community/solve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ puzzleId, solved: true }),
    });
  } catch {
    // Local fallback handled optimistically in UI
  }
}

export async function upvoteCommunityPuzzle(puzzleId: string): Promise<void> {
  try {
    await fetch('/api/community/upvote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ puzzleId }),
    });
  } catch {
    // Local fallback handled optimistically in UI
  }
}

export async function shareShadowboxFolio(payload: ShareBoxRequest): Promise<ShareBoxResponse> {
  try {
    const res = await fetch('/api/share-comment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
      return (await res.json()) as ShareBoxResponse;
    }
  } catch {
    // Local fallback
  }

  const pips = payload.stageMoves
    .map((m, i) => (m <= 0 ? '⬜' : m <= (payload.stagePars[i] ?? 6) ? '🟩' : '🟨'))
    .join('');
  const sumMoves = payload.stageMoves.reduce((a, b) => a + b, 0);
  const sumPar = payload.stagePars.reduce((a, b) => a + b, 0);
  const commentText = `VELLUM #${String(payload.dayNumber).padStart(3, '0')} · Cut-Paper Shadowbox\n${pips} (${sumMoves}/${sumPar} moves · Streak ${payload.streak})`;

  try {
    await navigator.clipboard.writeText(commentText);
  } catch {
    // Ignore
  }

  return {
    ok: true,
    postedToReddit: false,
    commentText,
    message: 'Copied spoiler-free shadowbox stamp to clipboard!',
  };
}
