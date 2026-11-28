import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import type {
  CompleteDailyRequest,
  CompleteDailyResponse,
  GameStateResponse,
  LeaderboardRow,
  PlayerDailyProgress,
  PlayerStats,
  SaveStageRequest,
  SaveStageResponse,
  SharedShadowboxWork,
  ShareBoxRequest,
  ShareBoxResponse,
} from '../../shared/api.ts';
import {
  DAILY_STAGE_META,
  getDailyShadowboxes,
  getDayNumber,
  getTodayUtcDayKey,
} from '../../shared/levels.ts';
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

function buildSeededWorks(dayKey: string): SharedShadowboxWork[] {
  const stages = getDailyShadowboxes(dayKey);
  const curators = ['matisse_studio', 'albers_glass', 'nordic_ash', 'washi_craft', 'bauhaus_box', 'atelier_klee'];
  return stages.map((st, idx) => ({
    id: `seed-${dayKey}-${idx}`,
    dayKey,
    stageIndex: idx as 0 | 1 | 2 | 3 | 4 | 5,
    username: curators[idx % curators.length]!,
    movesUsed: st.parMoves,
    parMoves: st.parMoves,
    title: DAILY_STAGE_META[idx]!.name,
    sheets: st.targetSheets,
    createdAt: Date.now() - (6 - idx) * 420000,
  }));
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

api.get('/state', async (c) => {
  const dayKey = c.req.query('dayKey') || getTodayUtcDayKey();
  const dayNumber = getDayNumber(dayKey);
  const username = (await reddit.getCurrentUsername()) ?? 'guest_artisan';

  const [statsJson, progJson, galleryRaw] = await Promise.all([
    redis.get(`vellum:stats:${username}`),
    redis.get(`vellum:prog:${dayKey}:${username}`),
    redis.hGetAll(`vellum:gallery:${dayKey}`),
  ]);

  const player: PlayerStats = statsJson
    ? (JSON.parse(statsJson) as PlayerStats)
    : { username, currentStreak: 0, bestStreak: 0, totalDaysSolved: 0, lastSolvedDayKey: null };

  const progress: PlayerDailyProgress = progJson
    ? (JSON.parse(progJson) as PlayerDailyProgress)
    : emptyProgress(dayKey);

  const community = Object.values(galleryRaw ?? {})
    .map((raw) => {
      try {
        return JSON.parse(raw) as SharedShadowboxWork;
      } catch {
        return null;
      }
    })
    .filter((x): x is SharedShadowboxWork => x !== null)
    .sort((a, b) => b.createdAt - a.createdAt);

  const merged = [...community, ...buildSeededWorks(dayKey)].slice(0, 12);
  const leaderboard = await loadLeaderboard(dayKey);

  return c.json<GameStateResponse>({
    dayKey,
    dayNumber,
    postId: context.postId ?? 'local-post',
    subredditName: context.subredditName ?? 'VellumDaily',
    player,
    progress,
    communityWorks: merged,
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

  const work: SharedShadowboxWork = {
    id: `${body.dayKey}-${body.stageIndex}-${username}`,
    dayKey: body.dayKey,
    stageIndex: body.stageIndex,
    username,
    movesUsed: body.movesUsed,
    parMoves: body.parMoves,
    title: DAILY_STAGE_META[body.stageIndex]!.name,
    sheets: body.sheets,
    createdAt: Date.now(),
  };

  await Promise.all([
    redis.set(progKey, JSON.stringify(prog)),
    redis.hSet(`vellum:gallery:${body.dayKey}`, { [work.id]: JSON.stringify(work) }),
  ]);

  return c.json<SaveStageResponse>({ ok: true, work });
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
