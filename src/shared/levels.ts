import {
  ALL_SHAPES,
  ARCHITECTURAL_SHAPES,
  CHIRAL_SHAPES,
  compareShadowboxGrids,
  compositeShadowboxGrid,
  countBlendedSwatchPixels,
  countDistinctSwatches,
  countVisibleContribution,
  encodeShadowboxCode,
  scrambleCustomShadowbox,
} from './vellumEngine.ts';
import type { CommunityPuzzleItem } from './api.ts';
import {
  DAILY_STAGE_COUNT,
  type CutoutShapeId,
  type PaperMaterial,
  type PaperSheet,
  type PigmentBit,
  type PlayMode,
  type RotationSteps,
  type ShadowboxLevel,
} from './types.ts';

const EPOCH_UTC_MS = Date.UTC(2026, 10, 11); // Nov 11, 2026 = Daily #001

export function getTodayUtcDayKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDayNumber(dayKey: string): number {
  const parts = dayKey.split('-').map(Number);
  const utc = Date.UTC(parts[0] ?? 2026, (parts[1] ?? 11) - 1, parts[2] ?? 11);
  return Math.max(1, Math.floor((utc - EPOCH_UTC_MS) / 86400000) + 1);
}

function createRng(seedStr: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function pickDistinct<T>(arr: readonly T[], count: number, rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy.slice(0, count);
}

type LevelSpec = {
  name: string;
  subtitle: string;
  chapterLabel?: string;
  parMoves: number;
  allowFlip: boolean;
  allowInvert: boolean;
  allowColorSwap: boolean;
  sheetSpecs: Array<{ pigment: PigmentBit; material: PaperMaterial; invertCandidate?: boolean }>;
  minColors: number;
  minContribution: number;
  requireInvertUsed?: boolean;
};

export const DAILY_STAGE_META: readonly LevelSpec[] = [
  {
    name: 'First Layer',
    subtitle: 'Overlap Amber + Cobalt Vellum into Emerald, then lay Solid Vermilion Card on top',
    parMoves: 4,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 1, material: 'vellum' },
      { pigment: 2, material: 'vellum' },
      { pigment: 4, material: 'card' },
    ],
    minColors: 4,
    minContribution: 85,
  },
  {
    name: 'Negative Cut',
    subtitle: 'Sandwich the Cream Cutout sheet between layers to carve clean openings',
    parMoves: 5,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 2, material: 'vellum' },
      { pigment: 0, material: 'cutout' },
      { pigment: 4, material: 'card' },
    ],
    minColors: 2,
    minContribution: 75,
  },
  {
    name: 'Chromatic Glass',
    subtitle: 'Stack three translucent vellum sheets to reveal Emerald, Plum & Persimmon',
    parMoves: 6,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 1, material: 'vellum' },
      { pigment: 2, material: 'vellum' },
      { pigment: 4, material: 'vellum' },
      { pigment: 1, material: 'card' },
    ],
    minColors: 5,
    minContribution: 68,
  },
  {
    name: 'Aperture Frame',
    subtitle: 'Toggle Invert (◩) to turn a sheet into a full-bleed window mat',
    parMoves: 7,
    allowFlip: false,
    allowInvert: true,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 1, material: 'vellum' },
      { pigment: 2, material: 'vellum', invertCandidate: true },
      { pigment: 4, material: 'card' },
      { pigment: 0, material: 'cutout' },
    ],
    minColors: 4,
    minContribution: 65,
    requireInvertUsed: true,
  },
  {
    name: 'Chiral Mirror',
    subtitle: 'Flip (⇄) asymmetric Matisse cutouts that rotation alone can never match',
    parMoves: 8,
    allowFlip: true,
    allowInvert: false,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 2, material: 'vellum' },
      { pigment: 4, material: 'vellum' },
      { pigment: 1, material: 'card' },
      { pigment: 0, material: 'cutout' },
    ],
    minColors: 4,
    minContribution: 60,
  },
  {
    name: 'Atelier Finale',
    subtitle: 'Five-sheet gallery shadowbox combining Vellum, Card, Cutout & Window Mat',
    parMoves: 10,
    allowFlip: true,
    allowInvert: true,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 1, material: 'vellum' },
      { pigment: 2, material: 'vellum', invertCandidate: true },
      { pigment: 4, material: 'vellum' },
      { pigment: 0, material: 'cutout' },
      { pigment: 4, material: 'card' },
    ],
    minColors: 5,
    minContribution: 52,
    requireInvertUsed: true,
  },
];

/**
 * 18 Curated Progressive Exhibition Prints across 3 Chapters for deep playtesting & mastery!
 */
export const STUDIO_SERIES_SPECS: readonly LevelSpec[] = [
  // Chapter I · Craft (01-06)
  {
    chapterLabel: 'I · Craft',
    name: 'Warmth & Sky',
    subtitle: 'Blend Amber + Cobalt Vellum into Emerald beneath Vermilion Card',
    parMoves: 4,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 1, material: 'vellum' },
      { pigment: 2, material: 'vellum' },
      { pigment: 4, material: 'card' },
    ],
    minColors: 4,
    minContribution: 90,
  },
  {
    chapterLabel: 'I · Craft',
    name: 'Paper Portal',
    subtitle: 'Place the Cream Cutout sheet in the middle to frame the foreground card',
    parMoves: 5,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 2, material: 'vellum' },
      { pigment: 0, material: 'cutout' },
      { pigment: 4, material: 'card' },
    ],
    minColors: 2,
    minContribution: 80,
  },
  {
    chapterLabel: 'I · Craft',
    name: 'Triad Light',
    subtitle: 'Three translucent vellums create up to seven luminous museum tones',
    parMoves: 5,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 1, material: 'vellum' },
      { pigment: 2, material: 'vellum' },
      { pigment: 4, material: 'vellum' },
    ],
    minColors: 5,
    minContribution: 85,
  },
  {
    chapterLabel: 'I · Craft',
    name: 'Twin Cutouts',
    subtitle: 'Two Cream Cutout sheets carve layered negative-space windows',
    parMoves: 6,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 2, material: 'card' },
      { pigment: 0, material: 'cutout' },
      { pigment: 1, material: 'vellum' },
      { pigment: 0, material: 'cutout' },
    ],
    minColors: 3,
    minContribution: 68,
  },
  {
    chapterLabel: 'I · Craft',
    name: 'Card Interrupt',
    subtitle: 'Slip an opaque Card sheet between two translucent Vellum layers',
    parMoves: 6,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 1, material: 'vellum' },
      { pigment: 4, material: 'card' },
      { pigment: 2, material: 'vellum' },
      { pigment: 1, material: 'card' },
    ],
    minColors: 5,
    minContribution: 65,
  },
  {
    chapterLabel: 'I · Craft',
    name: 'Bauhaus Study',
    subtitle: 'Four architectural sheets uniting Vellum, Cardstock & Negative Cutout',
    parMoves: 7,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 1, material: 'vellum' },
      { pigment: 2, material: 'vellum' },
      { pigment: 0, material: 'cutout' },
      { pigment: 4, material: 'card' },
    ],
    minColors: 4,
    minContribution: 65,
  },

  // Chapter II · Aperture (07-12)
  {
    chapterLabel: 'II · Aperture',
    name: 'Window Mat I',
    subtitle: 'Tap Invert (◩) to turn a cutout into a full-bleed colored window frame',
    parMoves: 6,
    allowFlip: false,
    allowInvert: true,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 1, material: 'vellum' },
      { pigment: 2, material: 'vellum', invertCandidate: true },
      { pigment: 4, material: 'card' },
    ],
    minColors: 4,
    minContribution: 75,
    requireInvertUsed: true,
  },
  {
    chapterLabel: 'II · Aperture',
    name: 'Pigment Swap I',
    subtitle: 'Tap two material pills at the bottom of cards to swap their paper pigments',
    parMoves: 7,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: true,
    sheetSpecs: [
      { pigment: 1, material: 'vellum' },
      { pigment: 2, material: 'vellum' },
      { pigment: 0, material: 'cutout' },
      { pigment: 4, material: 'card' },
    ],
    minColors: 4,
    minContribution: 65,
  },
  {
    chapterLabel: 'II · Aperture',
    name: 'Handed Cutouts',
    subtitle: 'Use Flip (⇄) on strictly chiral silhouettes that rotation alone cannot reach',
    parMoves: 7,
    allowFlip: true,
    allowInvert: false,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 1, material: 'vellum' },
      { pigment: 2, material: 'vellum' },
      { pigment: 4, material: 'card' },
      { pigment: 0, material: 'cutout' },
    ],
    minColors: 4,
    minContribution: 62,
  },
  {
    chapterLabel: 'II · Aperture',
    name: 'Framed Cutout',
    subtitle: 'An inverted Cream Mat crops the entire border into a sculptural peephole',
    parMoves: 7,
    allowFlip: false,
    allowInvert: true,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 1, material: 'vellum' },
      { pigment: 2, material: 'vellum' },
      { pigment: 4, material: 'vellum' },
      { pigment: 0, material: 'cutout', invertCandidate: true },
    ],
    minColors: 4,
    minContribution: 62,
    requireInvertUsed: true,
  },
  {
    chapterLabel: 'II · Aperture',
    name: 'Mirror & Pigment',
    subtitle: 'Combine Pigment Swap with horizontal Flip (⇄) across four chiral forms',
    parMoves: 8,
    allowFlip: true,
    allowInvert: false,
    allowColorSwap: true,
    sheetSpecs: [
      { pigment: 2, material: 'vellum' },
      { pigment: 4, material: 'vellum' },
      { pigment: 1, material: 'card' },
      { pigment: 0, material: 'cutout' },
    ],
    minColors: 4,
    minContribution: 60,
  },
  {
    chapterLabel: 'II · Aperture',
    name: 'Double Aperture',
    subtitle: 'Interlock a full-bleed colored window with chiral Matisse cutouts',
    parMoves: 8,
    allowFlip: true,
    allowInvert: true,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 1, material: 'vellum', invertCandidate: true },
      { pigment: 2, material: 'vellum' },
      { pigment: 4, material: 'card' },
      { pigment: 0, material: 'cutout' },
    ],
    minColors: 4,
    minContribution: 58,
    requireInvertUsed: true,
  },

  // Chapter III · Master (13-18) — Five-Sheet Museum Showstoppers!
  {
    chapterLabel: 'III · Master',
    name: 'Five-Sheet Study',
    subtitle: 'Five interlocking vellums & cards — hover any sheet card to trace its outline',
    parMoves: 9,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 1, material: 'vellum' },
      { pigment: 2, material: 'vellum' },
      { pigment: 4, material: 'vellum' },
      { pigment: 0, material: 'cutout' },
      { pigment: 4, material: 'card' },
    ],
    minColors: 5,
    minContribution: 52,
  },
  {
    chapterLabel: 'III · Master',
    name: 'Eclipse Gallery',
    subtitle: 'Five chiral sheets with Flip (⇄) — watch the layered cast shadows for Z-order clues',
    parMoves: 9,
    allowFlip: true,
    allowInvert: false,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 1, material: 'vellum' },
      { pigment: 2, material: 'vellum' },
      { pigment: 0, material: 'cutout' },
      { pigment: 4, material: 'vellum' },
      { pigment: 1, material: 'card' },
    ],
    minColors: 5,
    minContribution: 50,
  },
  {
    chapterLabel: 'III · Master',
    name: 'Pigment Atelier',
    subtitle: 'Five sheets with Swappable Pigments — deduce both material & print depth',
    parMoves: 10,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: true,
    sheetSpecs: [
      { pigment: 1, material: 'vellum' },
      { pigment: 2, material: 'vellum' },
      { pigment: 4, material: 'vellum' },
      { pigment: 0, material: 'cutout' },
      { pigment: 2, material: 'card' },
    ],
    minColors: 5,
    minContribution: 50,
  },
  {
    chapterLabel: 'III · Master',
    name: 'Cobalt Window',
    subtitle: 'Full-bleed inverted Cobalt Vellum transforms every cutout behind it',
    parMoves: 10,
    allowFlip: false,
    allowInvert: true,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 1, material: 'vellum' },
      { pigment: 4, material: 'vellum' },
      { pigment: 2, material: 'vellum', invertCandidate: true },
      { pigment: 0, material: 'cutout' },
      { pigment: 1, material: 'card' },
    ],
    minColors: 5,
    minContribution: 48,
    requireInvertUsed: true,
  },
  {
    chapterLabel: 'III · Master',
    name: 'Constructivist',
    subtitle: 'Five chiral forms combining Flip (⇄) and Inverted Aperture (◩)',
    parMoves: 10,
    allowFlip: true,
    allowInvert: true,
    allowColorSwap: false,
    sheetSpecs: [
      { pigment: 4, material: 'vellum', invertCandidate: true },
      { pigment: 2, material: 'vellum' },
      { pigment: 1, material: 'vellum' },
      { pigment: 0, material: 'cutout' },
      { pigment: 4, material: 'card' },
    ],
    minColors: 5,
    minContribution: 48,
    requireInvertUsed: true,
  },
  {
    chapterLabel: 'III · Master',
    name: 'Grand Exhibition',
    subtitle: 'Masterpiece finale: Flip (⇄), Invert (◩), and Pigment Swap all unlocked',
    parMoves: 11,
    allowFlip: true,
    allowInvert: true,
    allowColorSwap: true,
    sheetSpecs: [
      { pigment: 1, material: 'vellum' },
      { pigment: 2, material: 'vellum', invertCandidate: true },
      { pigment: 4, material: 'vellum' },
      { pigment: 0, material: 'cutout' },
      { pigment: 1, material: 'card' },
    ],
    minColors: 5,
    minContribution: 46,
    requireInvertUsed: true,
  },
];

function scrambleSheets(
  targetSheets: readonly PaperSheet[],
  spec: LevelSpec,
  rng: () => number
): PaperSheet[] {
  const targetGrid = compositeShadowboxGrid(targetSheets, 40);

  for (let attempt = 0; attempt < 45; attempt++) {
    const cloned = targetSheets.map((p) => ({ ...p }));

    // Shuffle Z-order
    for (let i = cloned.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = cloned[i]!;
      cloned[i] = cloned[j]!;
      cloned[j] = tmp;
    }

    // Rotate / flip / un-invert so player genuinely solves each unlocked mechanic
    cloned.forEach((p, idx) => {
      const delta = idx === 0 && attempt < 10 ? 0 : 1 + Math.floor(rng() * 3);
      p.rotation = ((p.rotation + delta) % 4) as RotationSteps;
      if (spec.allowFlip && rng() < 0.6) {
        p.flipped = !p.flipped;
      }
      if (spec.allowInvert && p.inverted) {
        p.inverted = false; // Always start non-inverted so discovering the Window Mat is an "Aha!"
      }
    });

    if (spec.allowColorSwap && cloned.length >= 3) {
      const iA = 0;
      const iB = 1;
      const tmpPig = cloned[iA]!.pigment;
      const tmpMat = cloned[iA]!.material;
      cloned[iA]!.pigment = cloned[iB]!.pigment;
      cloned[iA]!.material = cloned[iB]!.material;
      cloned[iB]!.pigment = tmpPig;
      cloned[iB]!.material = tmpMat;
    }

    const diff = compareShadowboxGrids(targetGrid, compositeShadowboxGrid(cloned, 40));
    if (!diff.exactMatch && diff.matchPercent <= 74) {
      return cloned;
    }
  }

  return [...targetSheets].reverse().map((p) => ({
    ...p,
    rotation: ((p.rotation + 1) % 4) as RotationSteps,
    inverted: false,
  }));
}

function synthesizeShadowboxLevel(cfg: {
  id: string;
  mode: PlayMode;
  dayKey: string;
  dayNumber: number;
  stageIndex: number;
  catalogCode: string;
  seedKey: string;
  spec: LevelSpec;
}): ShadowboxLevel {
  const { spec } = cfg;
  const rng = createRng(cfg.seedKey);

  let bestTarget: PaperSheet[] | null = null;
  let bestScore = -1;

  for (let attempt = 0; attempt < 110; attempt++) {
    const count = spec.sheetSpecs.length;
    let shapes: CutoutShapeId[];
    if (spec.allowFlip) {
      // Strictly use CHIRAL shapes when Flip ⇄ is enabled so Flip is NEVER redundant!
      shapes = pickDistinct(CHIRAL_SHAPES, count, rng);
    } else if (attempt % 2 === 0) {
      shapes = [
        ...pickDistinct(ARCHITECTURAL_SHAPES, Math.ceil(count / 2), rng),
        ...pickDistinct(CHIRAL_SHAPES, Math.floor(count / 2), rng),
      ];
    } else {
      shapes = pickDistinct(ALL_SHAPES, count, rng);
    }

    const candidate: PaperSheet[] = spec.sheetSpecs.map((ss, idx) => ({
      id: `sheet-${idx + 1}`,
      shape: shapes[idx]!,
      pigment: ss.pigment,
      material: ss.material,
      rotation: Math.floor(rng() * 4) as RotationSteps,
      flipped: spec.allowFlip ? idx === 0 || rng() < 0.5 : false,
      inverted: Boolean(spec.allowInvert && ss.invertCandidate),
    }));

    const grid = compositeShadowboxGrid(candidate, 40);
    const colors = countDistinctSwatches(grid);
    if (colors < spec.minColors) continue;

    // Require every single sheet to visibly contribute
    let minContrib = Infinity;
    for (let i = 0; i < candidate.length; i++) {
      const c = countVisibleContribution(candidate, i);
      if (c < minContrib) minContrib = c;
    }
    if (minContrib < spec.minContribution) continue;

    // If inverted sheet is required, verify toggling inverted off visibly changes >= 120 cells!
    if (spec.requireInvertUsed) {
      const invIdx = candidate.findIndex((s) => s.inverted);
      if (invIdx === -1) continue;
      const unInv = candidate.map((s, idx) => (idx === invIdx ? { ...s, inverted: false } : s));
      const invDiff = compareShadowboxGrids(grid, compositeShadowboxGrid(unInv, 40));
      if (invDiff.mismatchedCells < 120) continue;
    }

    // Balanced archival negative space (34% .. 84% pigmented — crisp museum breathing room!)
    let inked = 0;
    for (let i = 0; i < grid.length; i++) {
      if (grid[i]! !== 0) inked++;
    }
    const coverage = inked / grid.length;
    if (coverage < 0.34 || coverage > 0.85) continue;

    // Require genuine Z-order dependence
    const revDiff = compareShadowboxGrids(grid, compositeShadowboxGrid([...candidate].reverse(), 40));
    if (revDiff.mismatchedCells < 52) continue;

    // Reward iconic translucent optical blends (Emerald / Plum / Persimmon) & clean framing!
    const { blendedColors, blendedPixels } = countBlendedSwatchPixels(grid);
    const blendBonus = blendedColors * 185 + Math.min(240, blendedPixels * 0.7);
    const framingBonus = candidate.some((s) => s.inverted) ? 140 : 0;
    const score =
      colors * 220 + minContrib * 1.15 + blendBonus + framingBonus - Math.abs(coverage - 0.6) * 420;
    if (score > bestScore) {
      bestScore = score;
      bestTarget = candidate;
      if (attempt >= 26 && score > 1420) break;
    }
  }

  const targetSheets: PaperSheet[] = bestTarget ?? [
    { id: 'sheet-1', shape: 'bauhaus-arch', pigment: 1, material: 'vellum', rotation: 0, flipped: false, inverted: false },
    { id: 'sheet-2', shape: 'l-hook', pigment: 2, material: 'vellum', rotation: 1, flipped: spec.allowFlip, inverted: Boolean(spec.requireInvertUsed) },
    { id: 'sheet-3', shape: 'flag-banner', pigment: 4, material: 'card', rotation: 2, flipped: false, inverted: false },
  ];

  const initialSheets = scrambleSheets(targetSheets, spec, rng);

  return {
    id: cfg.id,
    mode: cfg.mode,
    dayKey: cfg.dayKey,
    dayNumber: cfg.dayNumber,
    stageIndex: cfg.stageIndex,
    chapterLabel: spec.chapterLabel,
    stageName: spec.name,
    subtitle: spec.subtitle,
    catalogCode: cfg.catalogCode,
    allowFlip: spec.allowFlip,
    allowInvert: spec.allowInvert,
    allowColorSwap: spec.allowColorSwap,
    parMoves: spec.parMoves,
    targetSheets,
    initialSheets,
  };
}

export function getDailyShadowboxes(dayKey: string): ShadowboxLevel[] {
  const dayNumber = getDayNumber(dayKey);
  const out: ShadowboxLevel[] = [];
  for (let i = 0; i < DAILY_STAGE_COUNT; i++) {
    out.push(
      synthesizeShadowboxLevel({
        id: `daily-${dayKey}-s${i + 1}`,
        mode: 'daily',
        dayKey,
        dayNumber,
        stageIndex: i,
        catalogCode: `D.${String(dayNumber).padStart(3, '0')}-${i + 1}`,
        seedKey: `VELLUM::DAILY::V1::${dayKey}::${i}`,
        spec: DAILY_STAGE_META[i]!,
      })
    );
  }
  return out;
}

let cachedStudioSeries: ShadowboxLevel[] | null = null;

export function getStudioSeriesLevels(): ShadowboxLevel[] {
  if (cachedStudioSeries) return cachedStudioSeries;
  cachedStudioSeries = STUDIO_SERIES_SPECS.map((spec, idx) =>
    synthesizeShadowboxLevel({
      id: `studio-${String(idx + 1).padStart(2, '0')}`,
      mode: 'studio',
      dayKey: 'studio-series',
      dayNumber: idx + 1,
      stageIndex: idx,
      catalogCode: `ST.${String(idx + 1).padStart(2, '0')}`,
      seedKey: `VELLUM::STUDIO::V1::CURATED::${idx + 1}`,
      spec,
    })
  );
  return cachedStudioSeries;
}

/**
 * Six hand-composed signature Matisse / Bauhaus Community Exhibition Shadowboxes!
 * Every single one is intentionally framed like a gallery poster (Eclipse Lantern, Midnight Portal, etc.).
 */
export function buildCuratedCommunityPuzzles(): CommunityPuzzleItem[] {
  const blueprintWorks: Array<{
    id: string;
    title: string;
    author: string;
    attempts: number;
    solves: number;
    upvotes: number;
    targetSheets: PaperSheet[];
  }> = [
    {
      id: 'comm-eclipse-lantern',
      title: 'Eclipse Lantern',
      author: 'matisse_studio',
      attempts: 142,
      solves: 118,
      upvotes: 64,
      targetSheets: [
        { id: 'sheet-1', shape: 'half-disc', pigment: 1, material: 'vellum', rotation: 0, flipped: false, inverted: false },
        { id: 'sheet-2', shape: 'bauhaus-arch', pigment: 2, material: 'vellum', rotation: 0, flipped: false, inverted: false },
        { id: 'sheet-3', shape: 'crescent-cut', pigment: 0, material: 'cutout', rotation: 2, flipped: false, inverted: false },
        { id: 'sheet-4', shape: 'pillar-bar', pigment: 4, material: 'card', rotation: 1, flipped: false, inverted: false },
      ],
    },
    {
      id: 'comm-midnight-portal',
      title: 'Midnight Portal',
      author: 'albers_glass',
      attempts: 119,
      solves: 74,
      upvotes: 82,
      targetSheets: [
        { id: 'sheet-1', shape: 'quarter-fan', pigment: 1, material: 'vellum', rotation: 0, flipped: false, inverted: false },
        { id: 'sheet-2', shape: 'offset-orb', pigment: 4, material: 'vellum', rotation: 1, flipped: false, inverted: false },
        { id: 'sheet-3', shape: 'bauhaus-arch', pigment: 2, material: 'vellum', rotation: 0, flipped: false, inverted: true },
        { id: 'sheet-4', shape: 'dot-triad', pigment: 0, material: 'cutout', rotation: 0, flipped: false, inverted: false },
      ],
    },
    {
      id: 'comm-nordic-stair',
      title: 'Ziggurat Sunrise',
      author: 'nordic_ash',
      attempts: 96,
      solves: 68,
      upvotes: 49,
      targetSheets: [
        { id: 'sheet-1', shape: 'offset-orb', pigment: 1, material: 'vellum', rotation: 1, flipped: false, inverted: false },
        { id: 'sheet-2', shape: 'step-stairs', pigment: 2, material: 'vellum', rotation: 0, flipped: false, inverted: false },
        { id: 'sheet-3', shape: 'swiss-ring', pigment: 4, material: 'vellum', rotation: 3, flipped: false, inverted: false },
        { id: 'sheet-4', shape: 'twin-bars', pigment: 0, material: 'cutout', rotation: 2, flipped: false, inverted: false },
      ],
    },
    {
      id: 'comm-crimson-window',
      title: 'Crimson Aperture',
      author: 'bauhaus_box',
      attempts: 87,
      solves: 41,
      upvotes: 91,
      targetSheets: [
        { id: 'sheet-1', shape: 'diag-wedge', pigment: 1, material: 'vellum', rotation: 0, flipped: false, inverted: false },
        { id: 'sheet-2', shape: 'swiss-ring', pigment: 2, material: 'vellum', rotation: 1, flipped: false, inverted: false },
        { id: 'sheet-3', shape: 'crescent-cut', pigment: 4, material: 'vellum', rotation: 0, flipped: true, inverted: true },
        { id: 'sheet-4', shape: 'l-hook', pigment: 1, material: 'card', rotation: 2, flipped: true, inverted: false },
      ],
    },
    {
      id: 'comm-triad-garden',
      title: 'Triad Garden',
      author: 'washi_craft',
      attempts: 108,
      solves: 83,
      upvotes: 57,
      targetSheets: [
        { id: 'sheet-1', shape: 'double-dome', pigment: 2, material: 'vellum', rotation: 1, flipped: false, inverted: false },
        { id: 'sheet-2', shape: 'quarter-fan', pigment: 1, material: 'vellum', rotation: 2, flipped: false, inverted: false },
        { id: 'sheet-3', shape: 'corner-notch', pigment: 4, material: 'card', rotation: 0, flipped: false, inverted: false },
        { id: 'sheet-4', shape: 'dot-triad', pigment: 0, material: 'cutout', rotation: 1, flipped: true, inverted: false },
      ],
    },
    {
      id: 'comm-atelier-klee',
      title: 'Atelier Klee',
      author: 'atelier_klee',
      attempts: 74,
      solves: 29,
      upvotes: 105,
      targetSheets: [
        { id: 'sheet-1', shape: 'flag-banner', pigment: 1, material: 'vellum', rotation: 0, flipped: false, inverted: false },
        { id: 'sheet-2', shape: 'comma-leaf', pigment: 2, material: 'vellum', rotation: 2, flipped: true, inverted: false },
        { id: 'sheet-3', shape: 'offset-stairs', pigment: 4, material: 'vellum', rotation: 0, flipped: false, inverted: false },
        { id: 'sheet-4', shape: 'crescent-cut', pigment: 0, material: 'cutout', rotation: 1, flipped: false, inverted: true },
        { id: 'sheet-5', shape: 'skew-fin', pigment: 1, material: 'card', rotation: 3, flipped: true, inverted: false },
      ],
    },
  ];

  return blueprintWorks.map((item, idx) => {
    const allowFlip = item.targetSheets.some((s) => s.flipped);
    const allowInvert = item.targetSheets.some((s) => s.inverted);
    const initialSheets = scrambleCustomShadowbox(item.targetSheets, `SEED::${item.id}`);
    return {
      id: item.id,
      title: item.title,
      author: item.author,
      targetSheets: item.targetSheets,
      initialSheets,
      allowFlip,
      allowInvert,
      parMoves: item.targetSheets.length + (allowFlip ? 2 : 1) + (allowInvert ? 1 : 0),
      attempts: item.attempts,
      solves: item.solves,
      upvotes: item.upvotes,
      createdAt: Date.now() - (6 - idx) * 900000,
      shareCode: encodeShadowboxCode(item.targetSheets),
    };
  });
}
