import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import type {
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
  UpvoteCommunityPuzzleRequest,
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
import { DAILY_STAGE_COUNT } from '../../shared/types.ts';

export const api = new Hono();

function emptyProgress(dayKey: string): PlayerDailyProgress {
  return {
    dayKey,
    completedStages: Array.from({ length: DAILY_STAGE_COUNT }, () => false),
    stageMoves: Array.from({ length: DAILY_STAGE_COUNT }, () => 0),
    stageSolvedSheets: Array.from({ length: DAILY_STAGE_COUNT }, () => null),
    completedAll: false,
  };
}

async function loadLeaderboard(dayKey: string): Promise<LeaderboardRow[]> {
  const raw = await redis.hGetAll(`vellum:lb:${dayKey}`);
  const rows: LeaderboardRow[] = Object.entries(raw ?? {})
    .map(([username, json]) => {
      try {
        const parsed = JSON.parse(json) as Omit<LeaderboardRow, 'rank' | 'username'>;
        return {
          username,
          totalMoves: parsed.totalMoves ?? 42,
          totalPar: parsed.totalPar ?? 40,
          parStages: parsed.parStages ?? 5,
          rank: 1,
        };
      } catch {
        return null;
      }
    })
    .filter((r): r is LeaderboardRow => r !== null);

  if (rows.length === 0) {
    rows.push(
      { username: 'matisse_studio', totalMoves: 38, totalPar: 40, parStages: 6, rank: 1 },
      { username: 'albers_glass', totalMoves: 40, totalPar: 40, parStages: 6, rank: 2 },
      { username: 'nordic_ash', totalMoves: 43, totalPar: 40, parStages: 5, rank: 3 }
    );
  }

  rows.sort((a, b) => a.totalMoves - b.totalMoves || b.parStages - a.parStages);
  return rows.slice(0, 12).map((row, idx) => ({ ...row, rank: idx + 1 }));
}

async function loadCommunityPuzzles(): Promise<CommunityPuzzleItem[]> {
  const raw = await redis.hGetAll('vellum:community:puzzles');
  const userCreated = Object.values(raw ?? {})
    .map((json) => {
      try {
        return JSON.parse(json) as CommunityPuzzleItem;
      } catch {
        return null;
      }
    })
    .filter((x): x is CommunityPuzzleItem => x !== null)
    .sort((a, b) => b.createdAt - a.createdAt);

  const seeded = buildCuratedCommunityPuzzles().filter(
    (s) => !userCreated.some((u) => u.id === s.id)
  );
  return [...userCreated, ...seeded].slice(0, 24);
}

api.get('/state', async (c) => {
  const dayKey = c.req.query('dayKey') || getTodayUtcDayKey();
  const dayNumber = getDayNumber(dayKey);
  const username = (await reddit.getCurrentUsername()) ?? 'guest_artisan';

  const [statsJson, progJson, communityPuzzles, leaderboard] = await Promise.all([
    redis.get(`vellum:stats:${username}`),
    redis.get(`vellum:prog:${dayKey}:${username}`),
    loadCommunityPuzzles(),
    loadLeaderboard(dayKey),
  ]);

  const player: PlayerStats = statsJson
    ? (JSON.parse(statsJson) as PlayerStats)
    : { username, currentStreak: 0, bestStreak: 0, totalDaysSolved: 0, lastSolvedDayKey: null };

  const progress: PlayerDailyProgress = progJson
    ? (JSON.parse(progJson) as PlayerDailyProgress)
    : emptyProgress(dayKey);

  return c.json<GameStateResponse>({
    dayKey,
    dayNumber,
    postId: context.postId ?? 'local-post',
    subredditName: context.subredditName ?? 'VellumDaily',
    player,
    progress,
    communityPuzzles,
    leaderboard,
    totalCraftersToday: Math.max(leaderboard.length, 28),
  });
});

api.post('/save-stage', async (c) => {
  const body = await c.req.json<SaveStageRequest>();
  const username = (await reddit.getCurrentUsername()) ?? 'guest_artisan';
  const progKey = `vellum:prog:${body.dayKey}:${username}`;
  const raw = await redis.get(progKey);
  const prog: PlayerDailyProgress = raw ? (JSON.parse(raw) as PlayerDailyProgress) : emptyProgress(body.dayKey);

  prog.completedStages[body.stageIndex] = true;
  prog.stageMoves[body.stageIndex] =
    prog.stageMoves[body.stageIndex]! > 0
      ? Math.min(prog.stageMoves[body.stageIndex]!, body.movesUsed)
      : body.movesUsed;
  prog.stageSolvedSheets[body.stageIndex] = body.sheets;
  prog.completedAll = prog.completedStages.every(Boolean);

  await redis.set(progKey, JSON.stringify(prog));
  return c.json<SaveStageResponse>({ ok: true });
});

api.post('/complete', async (c) => {
  const body = await c.req.json<CompleteDailyRequest>();
  const username = (await reddit.getCurrentUsername()) ?? 'guest_artisan';
  const statsKey = `vellum:stats:${username}`;
  const raw = await redis.get(statsKey);

  const player: PlayerStats = raw
    ? (JSON.parse(raw) as PlayerStats)
    : { username, currentStreak: 0, bestStreak: 0, totalDaysSolved: 0, lastSolvedDayKey: null };

  if (player.lastSolvedDayKey !== body.dayKey) {
    player.currentStreak += 1;
    player.bestStreak = Math.max(player.bestStreak, player.currentStreak);
    player.totalDaysSolved += 1;
    player.lastSolvedDayKey = body.dayKey;
    await redis.set(statsKey, JSON.stringify(player));
  }

  const totalMoves = body.stageMoves.reduce((a, b) => a + b, 0);
  const totalPar = body.stagePars.reduce((a, b) => a + b, 0);
  const parStages = body.stageMoves.filter((m, i) => m > 0 && m <= (body.stagePars[i] ?? 6)).length;

  await redis.hSet(`vellum:lb:${body.dayKey}`, {
    [username]: JSON.stringify({ totalMoves, totalPar, parStages }),
  });

  const leaderboard = await loadLeaderboard(body.dayKey);
  const myRank = leaderboard.find((r) => r.username === username)?.rank ?? 1;
  const percentile = Math.max(1, Math.min(99, Math.round((1 - (myRank - 1) / Math.max(12, leaderboard.length)) * 100)));

  return c.json<CompleteDailyResponse>({
    ok: true,
    percentile,
    player,
    leaderboard,
    totalCraftersToday: Math.max(leaderboard.length, 29),
  });
});

api.post('/community/publish', async (c) => {
  const body = await c.req.json<PublishCommunityPuzzleRequest>();
  const check = validateCustomShadowbox(body.targetSheets);
  if (!check.valid) {
    return c.json({ ok: false, error: check.reason }, 400);
  }

  const username = (await reddit.getCurrentUsername()) ?? 'guest_artisan';
  const id = `usr-${Date.now()}-${username.slice(0, 6)}`;
  const puzzle: CommunityPuzzleItem = {
    id,
    title: (body.title || 'Untitled Study').trim().slice(0, 28),
    author: username,
    targetSheets: body.targetSheets,
    initialSheets: scrambleCustomShadowbox(body.targetSheets, id),
    allowFlip: check.allowFlip,
    allowInvert: check.allowInvert,
    parMoves: check.parMoves,
    attempts: 1,
    solves: 1,
    upvotes: 1,
    createdAt: Date.now(),
    shareCode: encodeShadowboxCode(body.targetSheets),
  };

  await redis.hSet('vellum:community:puzzles', { [puzzle.id]: JSON.stringify(puzzle) });

  let postedToReddit = false;
  if (body.postComment && context.postId) {
    try {
      await reddit.submitComment({
        id: context.postId,
        text: `🎨 New VELLUM Community Shadowbox by u/${username}: **"${puzzle.title}"** (${puzzle.targetSheets.length} sheets · Par ${puzzle.parMoves})\nOpen the **Community** tab in this post to try reconstructing it!`,
      });
      postedToReddit = true;
    } catch {
      // Ignore comment failure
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
  const body = await c.req.json<RecordCommunitySolveRequest>();
  const raw = await redis.hGet('vellum:community:puzzles', body.puzzleId);
  if (raw) {
    const item = JSON.parse(raw) as CommunityPuzzleItem;
    item.attempts += 1;
    if (body.solved) item.solves += 1;
    await redis.hSet('vellum:community:puzzles', { [item.id]: JSON.stringify(item) });
  }
  return c.json({ ok: true });
});

api.post('/community/upvote', async (c) => {
  const body = await c.req.json<UpvoteCommunityPuzzleRequest>();
  const raw = await redis.hGet('vellum:community:puzzles', body.puzzleId);
  if (raw) {
    const item = JSON.parse(raw) as CommunityPuzzleItem;
    item.upvotes += 1;
    await redis.hSet('vellum:community:puzzles', { [item.id]: JSON.stringify(item) });
  }
  return c.json({ ok: true });
});

api.post('/share-comment', async (c) => {
  const body = await c.req.json<ShareBoxRequest>();
  const pips = body.stageMoves
    .map((m, i) => (m <= 0 ? '⬜' : m <= (body.stagePars[i] ?? 6) ? '🟩' : '🟨'))
    .join('');
  const sumMoves = body.stageMoves.reduce((a, b) => a + b, 0);
  const sumPar = body.stagePars.reduce((a, b) => a + b, 0);
  const commentText = `VELLUM #${String(body.dayNumber).padStart(3, '0')} · Cut-Paper Shadowbox\n${pips} (${sumMoves}/${sumPar} moves · Streak ${body.streak})`;

  if (context.postId) {
    try {
      await reddit.submitComment({ id: context.postId, text: commentText });
      return c.json<ShareBoxResponse>({
        ok: true,
        postedToReddit: true,
        commentText,
        message: 'Posted spoiler-free shadowbox stamp to Reddit thread!',
      });
    } catch {
      // Fallback
    }
  }

  return c.json<ShareBoxResponse>({
    ok: true,
    postedToReddit: false,
    commentText,
    message: 'Copied spoiler-free shadowbox stamp to clipboard!',
  });
});
