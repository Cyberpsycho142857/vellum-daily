import type { PlayerStats } from '../../shared/api.ts';
import {
  DAILY_STAGE_COUNT,
  type CutoutShapeId,
  type PaperMaterial,
  type PaperSheet,
  type PigmentBit,
  type RotationSteps,
} from '../../shared/types.ts';
import { ALL_SHAPES } from '../../shared/vellumEngine.ts';

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MIN_DAY_KEY = '2026-01-01';
const VALID_SHAPES = new Set<string>(ALL_SHAPES);
const VALID_MATERIALS = new Set<PaperMaterial>(['vellum', 'card', 'cutout']);
const VALID_PIGMENTS = new Set<PigmentBit>([0, 1, 2, 4]);

export function parseUtcDayMs(dayKey: string): number | null {
  if (typeof dayKey !== 'string' || !DAY_KEY_RE.test(dayKey)) return null;
  const parts = dayKey.split('-').map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (year === undefined || month === undefined || day === undefined) return null;
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  const ms = Date.UTC(year, month - 1, day);
  if (!Number.isFinite(ms)) return null;
  const roundTrip = new Date(ms).toISOString().slice(0, 10);
  if (roundTrip !== dayKey) return null;
  return ms;
}

export function diffUtcDays(fromDayKey: string, toDayKey: string): number | null {
  const fromMs = parseUtcDayMs(fromDayKey);
  const toMs = parseUtcDayMs(toDayKey);
  if (fromMs === null || toMs === null) return null;
  return Math.round((toMs - fromMs) / 86400000);
}

export function validateDayKey(
  raw: unknown,
  todayUtc: string
): { ok: true; dayKey: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Invalid dayKey format (expected YYYY-MM-DD).' };
  }
  const trimmed = raw.trim();
  const parsed = parseUtcDayMs(trimmed);
  if (parsed === null) {
    return { ok: false, error: 'Invalid dayKey calendar date (expected YYYY-MM-DD).' };
  }
  if (trimmed < MIN_DAY_KEY) {
    return { ok: false, error: 'Requested dayKey precedes the VELLUM archive.' };
  }
  if (trimmed > todayUtc) {
    return { ok: false, error: 'Future daily shadowboxes are not unlocked yet.' };
  }
  return { ok: true, dayKey: trimmed };
}

export function resolveDayKeyFromRequest(
  queryDayKey: string | undefined,
  postDataDayKey: unknown,
  todayUtc: string
): { ok: true; dayKey: string } | { ok: false; error: string } {
  if (queryDayKey !== undefined && queryDayKey.trim().length > 0) {
    return validateDayKey(queryDayKey, todayUtc);
  }
  if (typeof postDataDayKey === 'string') {
    const check = validateDayKey(postDataDayKey, todayUtc);
    if (check.ok) return check;
  }
  return { ok: true, dayKey: todayUtc };
}

/**
 * Returns the player's currently active streak relative to `todayUtc`.
 * If the player missed more than 1 full UTC day since `lastSolvedDayKey`, active streak is 0.
 */
export function getActiveStreak(player: PlayerStats, todayUtc: string): number {
  if (!player.lastSolvedDayKey || player.currentStreak <= 0) return 0;
  const delta = diffUtcDays(player.lastSolvedDayKey, todayUtc);
  if (delta === null || delta > 1) return 0;
  return player.currentStreak;
}

/**
 * Pure deterministic streak & total-days updater.
 * - Re-completing an already solved day does not re-increment anything.
 * - Completing an older archive day (`dayKey < todayUtc` or `dayKey < lastSolvedDayKey`)
 *   credits `totalDaysSolved` once without inflating or resetting the active streak.
 * - `diffDays === 1` increments streak; `diffDays > 1` resets streak to 1.
 */
export function applyDailyCompletionToStats(
  prev: PlayerStats,
  dayKey: string,
  todayUtc: string,
  isFirstSolveForDay: boolean
): PlayerStats {
  const next: PlayerStats = { ...prev };
  if (!isFirstSolveForDay) {
    return next;
  }

  next.totalDaysSolved += 1;

  if (next.lastSolvedDayKey === null) {
    if (dayKey === todayUtc) {
      next.currentStreak = 1;
      next.bestStreak = Math.max(next.bestStreak, 1);
      next.lastSolvedDayKey = dayKey;
    }
    return next;
  }

  const delta = diffUtcDays(next.lastSolvedDayKey, dayKey);
  if (delta === null || delta <= 0) {
    // Same day or historical past day: never inflate or rewind streak
    return next;
  }

  if (delta === 1) {
    next.currentStreak = Math.max(0, next.currentStreak) + 1;
  } else {
    next.currentStreak = 1;
  }
  next.bestStreak = Math.max(next.bestStreak, next.currentStreak);
  next.lastSolvedDayKey = dayKey;
  return next;
}

/**
 * Encodes `(totalMoves ASC, parStages DESC)` into a single monotonic Redis ZSET score.
 * Lower score = better leaderboard rank.
 */
export function encodeLeaderboardScore(totalMoves: number, parStages: number): number {
  const clampedMoves = Math.max(1, Math.min(9999, Math.floor(totalMoves)));
  const clampedPars = Math.max(0, Math.min(DAILY_STAGE_COUNT, Math.floor(parStages)));
  return clampedMoves * 100 + (DAILY_STAGE_COUNT - clampedPars);
}

/**
 * Computes 1..100 standing percentile from 1-based `rank` and `totalPlayers`.
 * Matches FolioModal display `Top ${100 - percentile + 1}%`:
 * rank 1 -> 100 ("Top 1%"), rank 13 of 20 -> 40 ("Top 61%"), last place -> >= 1.
 */
export function computeLeaderboardPercentile(rank: number, totalPlayers: number): number {
  const safeTotal = Math.max(1, Math.floor(totalPlayers));
  const safeRank = Math.max(1, Math.min(safeTotal, Math.floor(rank)));
  return Math.max(1, Math.min(100, Math.round((1 - (safeRank - 1) / safeTotal) * 100)));
}

function stripControlChars(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    out += code < 32 || code === 127 ? ' ' : input[i]!;
  }
  return out;
}

/**
 * Strips Reddit Markdown formatting, URLs, and u/ or r/ ping syntax from user-supplied puzzle titles.
 */
export function sanitizePuzzleTitle(raw: unknown): string {
  if (typeof raw !== 'string') return 'Untitled Study';
  let cleaned = stripControlChars(raw)
    // Strip Reddit Markdown & mention meta-characters
    .replace(/[[\]()*_~`@#<>\\|]/g, '')
    // Neutralize Reddit user/subreddit pings (u/foo, /u/foo, r/bar, /r/bar)
    .replace(/(^|\s)\/?[ur]\//gi, '$1')
    // Neutralize URL schemes
    .replace(/https?:\/\//gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 28)
    .trim();

  if (cleaned.length === 0) {
    cleaned = 'Untitled Study';
  }
  return cleaned;
}

export function sanitizePaperSheets(
  raw: unknown,
  minLen: number,
  maxLen: number
): PaperSheet[] | null {
  if (!Array.isArray(raw) || raw.length < minLen || raw.length > maxLen) {
    return null;
  }

  const out: PaperSheet[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const rec = item as Record<string, unknown>;

    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    if (id.length === 0 || id.length > 48) return null;

    if (typeof rec.shape !== 'string' || !VALID_SHAPES.has(rec.shape)) return null;
    const shape = rec.shape as CutoutShapeId;

    if (typeof rec.material !== 'string' || !VALID_MATERIALS.has(rec.material as PaperMaterial)) {
      return null;
    }
    const material = rec.material as PaperMaterial;

    if (typeof rec.pigment !== 'number' || !VALID_PIGMENTS.has(rec.pigment as PigmentBit)) {
      return null;
    }
    const pigment = rec.pigment as PigmentBit;
    if (material === 'cutout' && pigment !== 0) return null;

    if (
      typeof rec.rotation !== 'number' ||
      !Number.isInteger(rec.rotation) ||
      rec.rotation < 0 ||
      rec.rotation > 3
    ) {
      return null;
    }
    const rotation = rec.rotation as RotationSteps;

    if (typeof rec.flipped !== 'boolean' || typeof rec.inverted !== 'boolean') {
      return null;
    }

    const sanitized: PaperSheet = {
      id,
      shape,
      pigment,
      material,
      rotation,
      flipped: rec.flipped,
      inverted: rec.inverted,
    };

    if (rec.customLayerId !== undefined) {
      if (typeof rec.customLayerId !== 'string' || rec.customLayerId.length > 64) return null;
      sanitized.customLayerId = rec.customLayerId;
    }
    if (rec.layerLabel !== undefined) {
      if (typeof rec.layerLabel !== 'string' || rec.layerLabel.length > 48) return null;
      sanitized.layerLabel = rec.layerLabel;
    }

    out.push(sanitized);
  }

  return out;
}

export function buildSpoilerFreeStamp(opts: {
  username?: string;
  dayNumber: number;
  stageMoves: readonly number[];
  stagePars: readonly number[];
  streak: number;
}): { ok: true; text: string } | { ok: false; error: string } {
  if (!Array.isArray(opts.stageMoves) || !Array.isArray(opts.stagePars)) {
    return { ok: false, error: 'Invalid stage moves payload.' };
  }
  const count = Math.min(DAILY_STAGE_COUNT, opts.stageMoves.length);
  if (count === 0) {
    return { ok: false, error: 'No completed stages to share.' };
  }

  const moves: number[] = [];
  const pars: number[] = [];
  let completedCount = 0;

  for (let i = 0; i < count; i++) {
    const rawMove = opts.stageMoves[i];
    const rawPar = opts.stagePars[i] ?? 6;
    if (typeof rawMove !== 'number' || !Number.isFinite(rawMove) || rawMove < 0 || rawMove > 999) {
      return { ok: false, error: 'Invalid move count in share stamp.' };
    }
    if (typeof rawPar !== 'number' || !Number.isFinite(rawPar) || rawPar < 1 || rawPar > 99) {
      return { ok: false, error: 'Invalid par value in share stamp.' };
    }
    const m = Math.floor(rawMove);
    const p = Math.floor(rawPar);
    if (m > 0) completedCount += 1;
    moves.push(m);
    pars.push(p);
  }

  if (completedCount === 0) {
    return { ok: false, error: 'Craft at least one Daily shadowbox before sharing a stamp.' };
  }

  const safeDayNumber =
    typeof opts.dayNumber === 'number' && Number.isFinite(opts.dayNumber)
      ? Math.max(1, Math.min(99999, Math.floor(opts.dayNumber)))
      : 1;
  const safeStreak =
    typeof opts.streak === 'number' && Number.isFinite(opts.streak)
      ? Math.max(0, Math.min(99999, Math.floor(opts.streak)))
      : 0;

  const pips = moves.map((m, i) => (m <= 0 ? '⬜' : m <= pars[i]! ? '🟩' : '🟨')).join('');
  const sumMoves = moves.reduce((a, b) => a + b, 0);
  const sumPar = pars.reduce((a, b) => a + b, 0);
  const prefix = opts.username ? `u/${opts.username} · ` : '';

  return {
    ok: true,
    text: `${prefix}VELLUM #${String(safeDayNumber).padStart(3, '0')} · Cut-Paper Shadowbox\n${pips} (${sumMoves}/${sumPar} moves · Streak ${safeStreak})`,
  };
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getPostNavigateUrl(
  post: { id: string; url?: string; permalink?: string },
  subredditName?: string
): string {
  if (post.url && (post.url.startsWith('https://') || post.url.startsWith('http://'))) {
    return post.url;
  }
  if (post.permalink && post.permalink.length > 0) {
    const normalizedPath = post.permalink.startsWith('/') ? post.permalink : `/${post.permalink}`;
    return `https://www.reddit.com${normalizedPath}`;
  }
  const bareId = post.id.replace(/^t3_/, '');
  const sub = subredditName || 'VellumDaily';
  return `https://www.reddit.com/r/${sub}/comments/${bareId}/`;
}
