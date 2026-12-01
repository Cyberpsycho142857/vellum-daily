import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PlayerStats } from '../../shared/api.ts';
import {
  applyDailyCompletionToStats,
  buildSpoilerFreeStamp,
  computeLeaderboardPercentile,
  encodeLeaderboardScore,
  getActiveStreak,
  getPostNavigateUrl,
  resolveDayKeyFromRequest,
  sanitizePaperSheets,
  sanitizePuzzleTitle,
  validateDayKey,
} from './validation.ts';

void describe('VELLUM server validation, streak math, leaderboard & sanitization', async () => {
  await it('validates dayKey format, real calendar dates, archive floor, and blocks future days', () => {
    const today = '2026-12-01';
    assert.deepEqual(validateDayKey('2026-12-01', today), { ok: true, dayKey: '2026-12-01' });
    assert.deepEqual(validateDayKey('2026-11-11', today), { ok: true, dayKey: '2026-11-11' });

    assert.equal(validateDayKey('2026-12-02', today).ok, false);
    assert.equal(validateDayKey('2026-02-30', today).ok, false);
    assert.equal(validateDayKey('not-a-date', today).ok, false);
    assert.equal(validateDayKey('2025-12-31', today).ok, false);

    // postData fallback works when query param is omitted
    assert.deepEqual(resolveDayKeyFromRequest(undefined, '2026-11-29', today), {
      ok: true,
      dayKey: '2026-11-29',
    });
    // invalid postData falls back safely to today
    assert.deepEqual(resolveDayKeyFromRequest(undefined, '2099-01-01', today), {
      ok: true,
      dayKey: today,
    });
  });

  await it('handles streak increments, missed-day resets, replays, and past-day solves accurately', () => {
    let stats: PlayerStats = {
      username: 'artisan',
      currentStreak: 0,
      bestStreak: 0,
      totalDaysSolved: 0,
      lastSolvedDayKey: null,
    };

    // Solve an older archive day first: credits totalDaysSolved, does NOT inflate active streak
    stats = applyDailyCompletionToStats(stats, '2026-11-28', '2026-12-01', true);
    assert.equal(stats.totalDaysSolved, 1);
    assert.equal(stats.currentStreak, 0);
    assert.equal(stats.lastSolvedDayKey, null);

    // Solve today (Dec 1)
    stats = applyDailyCompletionToStats(stats, '2026-12-01', '2026-12-01', true);
    assert.equal(stats.totalDaysSolved, 2);
    assert.equal(stats.currentStreak, 1);
    assert.equal(stats.bestStreak, 1);
    assert.equal(stats.lastSolvedDayKey, '2026-12-01');

    // Replay Dec 1 (already solved): no change
    stats = applyDailyCompletionToStats(stats, '2026-12-01', '2026-12-01', false);
    assert.equal(stats.totalDaysSolved, 2);
    assert.equal(stats.currentStreak, 1);

    // Consecutive day Dec 2 (diffDays === 1)
    stats = applyDailyCompletionToStats(stats, '2026-12-02', '2026-12-02', true);
    assert.equal(stats.totalDaysSolved, 3);
    assert.equal(stats.currentStreak, 2);
    assert.equal(stats.bestStreak, 2);
    assert.equal(stats.lastSolvedDayKey, '2026-12-02');

    // Go back and solve Nov 30 while lastSolvedDayKey is Dec 2: totalDaysSolved increments, streak stays 2
    stats = applyDailyCompletionToStats(stats, '2026-11-30', '2026-12-02', true);
    assert.equal(stats.totalDaysSolved, 4);
    assert.equal(stats.currentStreak, 2);
    assert.equal(stats.lastSolvedDayKey, '2026-12-02');

    // Active streak check on Dec 3 (1 day later, still alive) vs Dec 4 (missed Dec 3 -> 0)
    assert.equal(getActiveStreak(stats, '2026-12-03'), 2);
    assert.equal(getActiveStreak(stats, '2026-12-04'), 0);

    // Solve Dec 4 after missing Dec 3 (diffDays === 2 > 1): resets streak to 1, preserves bestStreak 2
    stats = applyDailyCompletionToStats(stats, '2026-12-04', '2026-12-04', true);
    assert.equal(stats.currentStreak, 1);
    assert.equal(stats.bestStreak, 2);
    assert.equal(stats.lastSolvedDayKey, '2026-12-04');
  });

  await it('ranks leaderboard scores monotonically and fixes rank >= 13 percentile calculation', () => {
    // Fewer moves always wins
    assert.ok(encodeLeaderboardScore(38, 5) < encodeLeaderboardScore(39, 6));
    // Same moves: more par stages wins
    assert.ok(encodeLeaderboardScore(40, 6) < encodeLeaderboardScore(40, 5));

    // Percentiles across 20 players (rank 13 must NOT wrap to 100 / Top 1%)
    assert.equal(computeLeaderboardPercentile(1, 20), 100);
    assert.equal(computeLeaderboardPercentile(13, 20), 40);
    assert.equal(computeLeaderboardPercentile(20, 20), 5);
    assert.equal(computeLeaderboardPercentile(1, 1), 100);
  });

  await it('sanitizes puzzle titles against Reddit Markdown and user/subreddit pings', () => {
    assert.equal(
      sanitizePuzzleTitle('[Click](https://evil.test) **u/spez** r/all `code`'),
      'Clickevil.test spez all code'
    );
    assert.equal(sanitizePuzzleTitle('   ***___###   '), 'Untitled Study');
    assert.equal(sanitizePuzzleTitle('Sunset Over Kyoto Pagoda With Extra Words').length, 28);
  });

  await it('sanitizes PaperSheet arrays and rejects malformed payloads', () => {
    const valid = sanitizePaperSheets(
      [
        {
          id: 's1',
          shape: 'offset-orb',
          pigment: 1,
          material: 'vellum',
          rotation: 0,
          flipped: false,
          inverted: false,
          extraField: 'dropped',
        },
        {
          id: 's2',
          shape: 'crescent-cut',
          pigment: 0,
          material: 'cutout',
          rotation: 2,
          flipped: true,
          inverted: false,
        },
        {
          id: 's3',
          shape: 'sail-wing',
          pigment: 4,
          material: 'card',
          rotation: 1,
          flipped: false,
          inverted: true,
        },
      ],
      3,
      5
    );
    assert.ok(valid);
    assert.equal(valid.length, 3);
    assert.equal('extraField' in valid[0]!, false);

    // Cutout with non-zero pigment rejected
    assert.equal(
      sanitizePaperSheets(
        [
          {
            id: 's1',
            shape: 'offset-orb',
            pigment: 2,
            material: 'cutout',
            rotation: 0,
            flipped: false,
            inverted: false,
          },
        ],
        1,
        5
      ),
      null
    );

    // Unknown shape rejected
    assert.equal(
      sanitizePaperSheets(
        [
          {
            id: 's1',
            shape: 'not-a-shape',
            pigment: 1,
            material: 'vellum',
            rotation: 0,
            flipped: false,
            inverted: false,
          },
        ],
        1,
        5
      ),
      null
    );
  });

  await it('builds attributed spoiler-free stamps capped at 6 stages and strips t3_ in post URLs', () => {
    const stamp = buildSpoilerFreeStamp({
      username: 'paper_crafter',
      dayNumber: 29,
      stageMoves: [4, 6, 7, 5, 8, 9, 1, 1, 1, 1],
      stagePars: [5, 6, 6, 6, 7, 8, 5, 5, 5, 5],
      streak: 4,
    });
    assert.equal(stamp.ok, true);
    if (stamp.ok) {
      assert.ok(stamp.text.startsWith('u/paper_crafter · VELLUM #029'));
      assert.ok(stamp.text.includes('🟩🟩🟨🟩🟨🟨 (39/38 moves · Streak 4)'));
    }

    // Rejects 0-solved stamp
    assert.equal(
      buildSpoilerFreeStamp({
        username: 'paper_crafter',
        dayNumber: 29,
        stageMoves: [0, 0, 0, 0, 0, 0],
        stagePars: [5, 6, 6, 6, 7, 8],
        streak: 0,
      }).ok,
      false
    );

    // Post URL helper strips t3_ fallback and prefers post.url
    assert.equal(
      getPostNavigateUrl({ id: 't3_abc123', url: 'https://www.reddit.com/r/VellumDaily/comments/abc123/vellum/' }),
      'https://www.reddit.com/r/VellumDaily/comments/abc123/vellum/'
    );
    assert.equal(
      getPostNavigateUrl({ id: 't3_abc123' }, 'VellumDaily'),
      'https://www.reddit.com/r/VellumDaily/comments/abc123/'
    );
  });
});
