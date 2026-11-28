import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildCuratedCommunityPuzzles,
  getDailyShadowboxes,
  getDayNumber,
  getStudioSeriesLevels,
} from './levels.ts';
import {
  CHIRAL_SHAPES,
  compareShadowboxGrids,
  compositeShadowboxGrid,
  computeSingleHint,
  countDistinctSwatches,
  countVisibleContribution,
  decodeShadowboxCode,
  encodeShadowboxCode,
  isShapeStrictlyChiral,
  isSheetStrictlyChiral,
  validateCustomShadowbox,
} from './vellumEngine.ts';
import { DAILY_STAGE_COUNT, STUDIO_SERIES_COUNT, type ShadowboxLevel } from './types.ts';

function verifySingleLevel(level: ShadowboxLevel): void {
  const targetGrid = compositeShadowboxGrid(level.targetSheets);
  const initialGrid = compositeShadowboxGrid(level.initialSheets);

  // 1. Starts unsolved
  const initDiff = compareShadowboxGrids(targetGrid, initialGrid);
  assert.equal(initDiff.exactMatch, false, `${level.id} started already solved`);
  assert.ok(initDiff.matchPercent <= 80, `${level.id} started too close (${initDiff.matchPercent}%)`);

  // 2. Zero dead/buried sheets
  for (let i = 0; i < level.targetSheets.length; i++) {
    const c = countVisibleContribution(level.targetSheets, i);
    assert.ok(c >= 35, `${level.id} sheet ${i + 1} (${level.targetSheets[i]!.shape}) is buried (${c})`);
  }

  // 3. Rich color output
  assert.ok(countDistinctSwatches(targetGrid) >= 2, `${level.id} has < 2 distinct colors`);

  // 4. Genuine chiral requirement on Flip stages (at least one strictly chiral sheet is flipped & non-redundant)
  if (level.allowFlip) {
    const flippedChiral = level.targetSheets.filter(
      (s) => s.flipped && isSheetStrictlyChiral(s)
    );
    assert.ok(
      flippedChiral.length >= 1,
      `${level.id} Flip stage has no flipped strictly chiral sheet`
    );
    const unflippedAny = level.targetSheets.map((s) =>
      s.id === flippedChiral[0]!.id ? { ...s, flipped: false } : s
    );
    const flipDiff = compareShadowboxGrids(targetGrid, compositeShadowboxGrid(unflippedAny));
    assert.ok(
      flipDiff.mismatchedCells >= 30,
      `${level.id} flipped sheet ${flippedChiral[0]!.layerLabel ?? flippedChiral[0]!.shape} barely affects visual (${flipDiff.mismatchedCells})`
    );
  }

  // 5. Inverted window sheet used on Invert stages
  if (level.allowInvert) {
    assert.ok(
      level.targetSheets.some((s) => s.inverted),
      `${level.id} Invert stage does not actually use inverted=true`
    );
  }

  // 6. Hint solver converges cleanly to 100.0% exact match
  let working = level.initialSheets.map((s) => ({ ...s }));
  for (let step = 0; step < 26; step++) {
    if (compareShadowboxGrids(targetGrid, compositeShadowboxGrid(working)).exactMatch) break;
    const hint = computeSingleHint(level.targetSheets, working);
    assert.ok(hint, `${level.id} hint returned null before solved`);
    if (hint.action === 'color') {
      const donor = working.find(
        (s) => s.id !== hint.sheetId && s.pigment === hint.targetPigment && s.material === hint.targetMaterial
      );
      const cur = working.find((s) => s.id === hint.sheetId)!;
      working = working.map((s) => {
        if (s.id === cur.id) return { ...s, pigment: hint.targetPigment, material: hint.targetMaterial };
        if (donor && s.id === donor.id) return { ...s, pigment: cur.pigment, material: cur.material };
        return s;
      });
    } else if (hint.action === 'invert') {
      working = working.map((s) =>
        s.id === hint.sheetId ? { ...s, inverted: hint.targetInverted } : s
      );
    } else if (hint.action === 'flip') {
      working = working.map((s) =>
        s.id === hint.sheetId ? { ...s, flipped: hint.targetFlipped } : s
      );
    } else if (hint.action === 'rotate') {
      working = working.map((s) =>
        s.id === hint.sheetId ? { ...s, rotation: hint.targetRotation } : s
      );
    } else if (hint.action === 'reorder') {
      const idx = working.findIndex((s) => s.id === hint.sheetId);
      const [item] = working.splice(idx, 1);
      working.splice(hint.targetIndex, 0, item!);
    }
  }
  assert.equal(
    compareShadowboxGrids(targetGrid, compositeShadowboxGrid(working)).exactMatch,
    true,
    `${level.id} failed to reach 100% exact match via hints`
  );
}

void describe('VELLUM 24-shape chirality, 18 Studio Paintings & 25-day Daily Exhibition verification', async () => {
  await it('proves all 11 CHIRAL_SHAPES are mathematically non-mirror-symmetric', () => {
    assert.equal(CHIRAL_SHAPES.length, 11);
    for (const shape of CHIRAL_SHAPES) {
      assert.equal(
        isShapeStrictlyChiral(shape),
        true,
        `Shape ${shape} is NOT strictly chiral — a rotation matches its mirror!`
      );
    }
  });

  await it('verifies all 18 curated Studio Series shadowboxes', () => {
    const studio = getStudioSeriesLevels();
    assert.equal(studio.length, STUDIO_SERIES_COUNT);
    for (const lvl of studio) {
      verifySingleLevel(lvl);
    }
  });

  await it('verifies 25 consecutive days x 6 daily shadowboxes (150 stages)', () => {
    const startUtc = Date.UTC(2026, 10, 11);
    for (let offset = 0; offset < 25; offset++) {
      const d = new Date(startUtc + offset * 86400000);
      const dayKey = d.toISOString().slice(0, 10);
      assert.equal(getDayNumber(dayKey), offset + 1);

      const stages = getDailyShadowboxes(dayKey);
      assert.equal(stages.length, DAILY_STAGE_COUNT);
      for (const lvl of stages) {
        verifySingleLevel(lvl);
      }
    }
  });

  await it('validates all 6 curated Community Signature Shadowboxes and shareCode roundtrip', () => {
    const items = buildCuratedCommunityPuzzles();
    assert.equal(items.length, 6);
    for (const item of items) {
      const check = validateCustomShadowbox(item.targetSheets);
      assert.equal(check.valid, true, `${item.title} failed custom validation: ${check.reason}`);

      const decoded = decodeShadowboxCode(item.shareCode);
      assert.ok(decoded, `${item.title} shareCode failed to decode`);
      assert.equal(encodeShadowboxCode(decoded), item.shareCode);

      const tGrid = compositeShadowboxGrid(item.targetSheets);
      const iGrid = compositeShadowboxGrid(item.initialSheets);
      assert.equal(compareShadowboxGrids(tGrid, iGrid).exactMatch, false);
    }
  });
});
