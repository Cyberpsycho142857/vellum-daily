import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  compilePrimToSvg,
  polygonSignedArea,
  samplePrimsUnit,
  samplePrimUnit,
} from './artGeometry.ts';
import { DAILY_EXTRA_ARTWORKS, STUDIO_ARTWORKS } from './artworks.ts';
import {
  buildCuratedCommunityPuzzles,
  EPOCH_DAY_KEY,
  getDailyShadowboxes,
  getDayNumber,
  getStudioSeriesLevels,
} from './levels.ts';
import {
  ART_STAMP_PRIMS,
  ART_STAMP_SHAPES,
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
  scrambleCustomShadowbox,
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

void describe('VELLUM 36-shape chirality, 12 Art Stamps, 18 Studio Paintings & 25-day Daily Exhibition verification', async () => {
  await it('proves all 21 CHIRAL_SHAPES are mathematically non-mirror-symmetric and all 12 Art Stamps stay inside mount bounds', () => {
    assert.equal(CHIRAL_SHAPES.length, 21);
    for (const shape of CHIRAL_SHAPES) {
      assert.equal(
        isShapeStrictlyChiral(shape),
        true,
        `Shape ${shape} is NOT strictly chiral — a rotation matches its mirror!`
      );
    }
    assert.equal(ART_STAMP_SHAPES.length, 12);
    for (const [stampId, prims] of Object.entries(ART_STAMP_PRIMS)) {
      let outOfMount = 0;
      for (let r = 0; r < 60; r++) {
        const v = (r + 0.5) / 60;
        for (let c = 0; c < 60; c++) {
          const u = (c + 0.5) / 60;
          if ((u < 0.06 || u > 0.94 || v < 0.06 || v > 0.94) && samplePrimsUnit(prims, u, v)) {
            outOfMount++;
          }
        }
      }
      assert.equal(outOfMount, 0, `Art stamp ${stampId} protrudes outside [0.06, 0.94] mount`);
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

  await it('enforces uniform CW winding on all 30 bespoke artworks, dynamic crescent arcs, and clean mount/invert bounds', () => {
    const allArtworks = [...STUDIO_ARTWORKS, ...Object.values(DAILY_EXTRA_ARTWORKS)];
    assert.equal(allArtworks.length, 30);

    for (const art of allArtworks) {
      for (const sheet of art.sheets) {
        // 1. Verify every primitive compiles to uniform CW (+1) SVG winding
        for (const prim of sheet.prims) {
          const svg = compilePrimToSvg(prim);
          if (prim.t === 'poly') {
            const matches = [...svg.matchAll(/[ML]\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g)];
            const pts: [number, number][] = matches.map((m) => [Number(m[1]), Number(m[2])]);
            assert.ok(pts.length >= 3, `${art.id}/${sheet.layerId} poly must have >=3 points`);
            assert.ok(
              polygonSignedArea(pts) > 0,
              `${art.id}/${sheet.layerId} compiled poly must be strictly CW (>0)`
            );
          } else if (prim.t === 'bezier') {
            // Parse & flatten actual emitted SVG M/L/C commands to verify strict CW (+1) winding
            const tokens = svg.match(/[MLC]|-?\d+(?:\.\d+)?/g) ?? [];
            const pts: [number, number][] = [];
            let i = 0;
            let cx = 0;
            let cy = 0;
            while (i < tokens.length) {
              const cmd = tokens[i++];
              if (cmd === 'M' || cmd === 'L') {
                cx = Number(tokens[i++]);
                cy = Number(tokens[i++]);
                pts.push([cx, cy]);
              } else if (cmd === 'C') {
                const c1x = Number(tokens[i++]);
                const c1y = Number(tokens[i++]);
                const c2x = Number(tokens[i++]);
                const c2y = Number(tokens[i++]);
                const x = Number(tokens[i++]);
                const y = Number(tokens[i++]);
                for (let s = 1; s <= 10; s++) {
                  const t = s / 10;
                  const mt = 1 - t;
                  pts.push([
                    mt * mt * mt * cx + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * x,
                    mt * mt * mt * cy + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * y,
                  ]);
                }
                cx = x;
                cy = y;
              }
            }
            assert.ok(pts.length >= 4, `${art.id}/${sheet.layerId} bezier must emit valid curves`);
            assert.ok(
              polygonSignedArea(pts) > 0,
              `${art.id}/${sheet.layerId} compiled bezier SVG must be strictly CW (>0)`
            );
          } else if (prim.t === 'ellipse' || prim.t === 'capsule' || prim.t === 'semi' || prim.t === 'circle') {
            const arcs = [...svg.matchAll(/A\s+[\d.]+\s+[\d.]+\s+0\s+([01])\s+([01])\s+/g)];
            assert.ok(arcs.length >= 1, `${art.id}/${sheet.layerId} ${prim.t} missing SVG arc`);
            for (const arc of arcs) {
              assert.equal(
                arc[2],
                '1',
                `${art.id}/${sheet.layerId} ${prim.t} arc sweep must be CW (1), got ${arc[2]}`
              );
            }
          } else if (prim.t === 'ring') {
            const arcs = [...svg.matchAll(/A\s+[\d.]+\s+[\d.]+\s+0\s+([01])\s+([01])\s+/g)];
            assert.equal(arcs.length, 4, `${art.id}/${sheet.layerId} ring must have 4 arcs`);
            assert.equal(arcs[0]![2], '1');
            assert.equal(arcs[1]![2], '1');
            assert.equal(arcs[2]![2], '0');
            assert.equal(arcs[3]![2], '0');
          } else if (prim.t === 'crescent') {
            const arcs = [...svg.matchAll(/A\s+[\d.]+\s+[\d.]+\s+0\s+([01])\s+([01])\s+/g)];
            assert.equal(arcs.length, 2, `${art.id}/${sheet.layerId} crescent must emit 2 arcs`);
            assert.equal(arcs[0]![2], '1', `${art.id}/${sheet.layerId} crescent outer arc must be CW (1)`);
            assert.equal(arcs[1]![2], '0', `${art.id}/${sheet.layerId} crescent inner arc must be CCW (0)`);
            const d = Math.hypot(prim.cx2 - prim.cx1, prim.cy2 - prim.cy1);
            const a = (prim.r1 * prim.r1 - prim.r2 * prim.r2 + d * d) / (2 * d);
            const b = d - a;
            assert.equal(arcs[0]![1], a >= 0 ? '1' : '0', `${art.id}/${sheet.layerId} crescent large1 mismatch`);
            assert.equal(arcs[1]![1], b < 0 ? '1' : '0', `${art.id}/${sheet.layerId} crescent large2 mismatch`);
          }
        }

        // 2. Verify all 30 artworks stay strictly inside inner mount [0.06, 0.94]
        let outOfMount = 0;
        for (let r = 0; r < 60; r++) {
          const v = (r + 0.5) / 60;
          for (let c = 0; c < 60; c++) {
            const u = (c + 0.5) / 60;
            if ((u < 0.06 || u > 0.94 || v < 0.06 || v > 0.94) && samplePrimsUnit(sheet.prims, u, v)) {
              outOfMount++;
            }
          }
        }
        assert.equal(outOfMount, 0, `${art.id}/${sheet.layerId} protrudes outside [0.06, 0.94] mount`);

        // 3. Verify inverted target layers have non-overlapping primitives
        if (sheet.inverted && sheet.prims.length > 1) {
          let overlapCells = 0;
          for (let r = 0; r < 60; r++) {
            const v = (r + 0.5) / 60;
            for (let c = 0; c < 60; c++) {
              const u = (c + 0.5) / 60;
              let hits = 0;
              for (const prim of sheet.prims) {
                if (samplePrimUnit(prim, u, v)) hits++;
              }
              if (hits > 1) overlapCells++;
            }
          }
          assert.equal(overlapCells, 0, `${art.id}/${sheet.layerId} inverted target layer has overlapping primitives`);
        }
      }
    }
  });

  await it('delivers 15 distinct Daily 6-stage suites across Dec 1–15, 2026 with zero consecutive tier repeats', () => {
    const suites = new Set<string>();
    const seenTitles = new Set<string>();
    let prevTitles: string[] | null = null;

    for (let day = 1; day <= 15; day++) {
      const dayKey = `2026-12-${String(day).padStart(2, '0')}`;
      const stages = getDailyShadowboxes(dayKey);
      assert.equal(stages.length, DAILY_STAGE_COUNT);
      const titles = stages.map((s) => s.stageName);
      suites.add(titles.join('|'));
      for (const title of titles) seenTitles.add(title);

      if (prevTitles) {
        for (let tier = 0; tier < DAILY_STAGE_COUNT; tier++) {
          assert.notEqual(
            titles[tier],
            prevTitles[tier],
            `${dayKey} tier ${tier + 1} repeated "${titles[tier]}" from previous day`
          );
        }
      }
      prevTitles = titles;
    }

    assert.equal(suites.size, 15, 'Expected 15 distinct Daily lineups across Dec 1–15, 2026');

    // Verify all 6 previously unused flagship Studio artworks now appear in the Daily schedule
    for (const flagship of [
      'Desert Saguaro',
      'Botanical Monstera',
      'Coastal Lighthouse',
      'Morning Espresso',
      'Toucan in the Canopy',
      'The Great Horned Owl',
    ]) {
      assert.ok(seenTitles.has(flagship), `Expected flagship "${flagship}" in Dec 1–15 Daily schedule`);
    }
  });

  await it('generates clockwise step rotate hints and only flips strictly chiral shapes in custom scrambles', () => {
    const level = getDailyShadowboxes('2026-12-01')[0]!;
    const rotated = level.targetSheets.map((s, idx) =>
      idx === 0 ? { ...s, rotation: ((s.rotation + 2) % 4) as 0 | 1 | 2 | 3 } : { ...s }
    );
    const hint = computeSingleHint(level.targetSheets, rotated);
    assert.ok(hint);
    assert.equal(hint.action, 'rotate');
    assert.match(hint.message, /2× clockwise$/);

    // Custom scramble must not flip symmetric (non-chiral) shapes even when allowFlip is true
    const customTarget = [
      { id: 'sheet-1', shape: 'offset-orb' as const, pigment: 1 as const, material: 'vellum' as const, rotation: 0 as const, flipped: false, inverted: false },
      { id: 'sheet-2', shape: 'pillar-bar' as const, pigment: 2 as const, material: 'vellum' as const, rotation: 0 as const, flipped: false, inverted: false },
      { id: 'sheet-3', shape: 'l-hook' as const, pigment: 4 as const, material: 'card' as const, rotation: 0 as const, flipped: true, inverted: false },
    ];
    for (let trial = 0; trial < 20; trial++) {
      const scrambled = scrambleCustomShadowbox(customTarget, `CHIRAL-CHECK-${trial}`);
      const orb = scrambled.find((s) => s.id === 'sheet-1')!;
      const bar = scrambled.find((s) => s.id === 'sheet-2')!;
      assert.equal(orb.flipped, false, 'Symmetric offset-orb should never be flipped');
      assert.equal(bar.flipped, false, 'Symmetric pillar-bar should never be flipped');
    }

    // Archive epoch floor & symmetric Art Stamp chirality guard (Pine & Torii must NOT be chiral)
    assert.equal(getDayNumber(EPOCH_DAY_KEY), 1);
    assert.equal(isShapeStrictlyChiral('stamp-pine'), false);
    assert.equal(isShapeStrictlyChiral('stamp-torii'), false);
    assert.equal(isShapeStrictlyChiral('stamp-cat'), true);
    assert.equal(isShapeStrictlyChiral('stamp-sailboat'), true);
  });
});
