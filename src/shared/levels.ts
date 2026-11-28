import {
  compareShadowboxGrids,
  compositeShadowboxGrid,
  encodeShadowboxCode,
  isShapeStrictlyChiral,
  scrambleCustomShadowbox,
} from './vellumEngine.ts';
import type { CommunityPuzzleItem } from './api.ts';
import {
  COMMUNITY_SIGNATURE_PAINTINGS,
  DAILY_TIER_PAINTINGS,
  materializeBlueprintSheets,
  STUDIO_PAINTINGS,
  type PaintingBlueprint,
} from './paintings.ts';
import {
  DAILY_STAGE_COUNT,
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

/** Curated archival colorway editions so Daily exhibitions stay fresh across the entire year */
const COLORWAY_EDITIONS: readonly {
  suffix: string;
  map: Record<PigmentBit, PigmentBit>;
  swapPair?: readonly [RegExp, string, RegExp, string];
}[] = [
  { suffix: '', map: { 0: 0, 1: 1, 2: 2, 4: 4 } },
  {
    suffix: ' (Nocturne)',
    map: { 0: 0, 1: 4, 2: 2, 4: 1 },
    swapPair: [/\b(amber|golden|gold)\b/gi, 'crimson', /\b(crimson|vermilion|terracotta)\b/gi, 'amber'],
  },
  {
    suffix: ' (Ochre Study)',
    map: { 0: 0, 1: 2, 2: 1, 4: 4 },
    swapPair: [/\b(amber|golden|gold)\b/gi, 'cobalt', /\b(cobalt|indigo|blue)\b/gi, 'ochre'],
  },
  {
    suffix: ' (Crimson Dusk)',
    map: { 0: 0, 1: 1, 2: 4, 4: 2 },
    swapPair: [/\b(cobalt|indigo|blue)\b/gi, 'crimson', /\b(crimson|vermilion|terracotta)\b/gi, 'cobalt'],
  },
];

function adaptCuratorNoteForEdition(
  note: string,
  swapPair?: readonly [RegExp, string, RegExp, string]
): string {
  if (!swapPair) return note;
  const [reA, toA, reB, toB] = swapPair;
  const matchCase = (orig: string, rep: string) =>
    orig[0] && orig[0] === orig[0].toUpperCase() ? rep[0]!.toUpperCase() + rep.slice(1) : rep;
  // Two-pass sentinel swap so A->B and B->A never collide
  const step1 = note.replace(reA, (m) => `@@A_${matchCase(m, toA)}@@`);
  const step2 = step1.replace(reB, (m) => matchCase(m, toB));
  return step2.replace(/@@A_([^@]+)@@/g, '$1');
}

export const DAILY_STAGE_META: readonly { name: string }[] = [
  { name: 'Study I · Light & Depth' },
  { name: 'Study II · Negative Cut' },
  { name: 'Study III · Stained Glass' },
  { name: 'Study IV · Window Mat' },
  { name: 'Study V · Mirrored Form' },
  { name: 'Study VI · Gallery Finale' },
];

function scrambleBlueprintSheets(
  targetSheets: readonly PaperSheet[],
  opts: { allowFlip: boolean; allowInvert: boolean; allowColorSwap: boolean },
  rng: () => number
): PaperSheet[] {
  const targetGrid = compositeShadowboxGrid(targetSheets, 40);

  for (let attempt = 0; attempt < 55; attempt++) {
    const cloned = targetSheets.map((p) => ({ ...p }));

    // Shuffle Z-order
    for (let i = cloned.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = cloned[i]!;
      cloned[i] = cloned[j]!;
      cloned[j] = tmp;
    }

    // Rotate / flip / un-invert so every unlocked mechanic is genuinely exercised
    cloned.forEach((p, idx) => {
      const delta = idx === 0 && attempt < 12 ? 0 : 1 + Math.floor(rng() * 3);
      p.rotation = ((p.rotation + delta) % 4) as RotationSteps;
      if (opts.allowFlip && isShapeStrictlyChiral(p.shape)) {
        // Start flipped sheets unflipped so player discovers the chiral mirror cleanly!
        p.flipped = p.flipped ? false : rng() < 0.35;
      }
      if (opts.allowInvert && p.inverted) {
        p.inverted = false;
      }
    });

    if (opts.allowColorSwap && cloned.length >= 3) {
      // Find two sheets with distinct pigment/material to swap
      const iA = 0;
      const iB = cloned.findIndex(
        (s, idx) => idx > 0 && (s.pigment !== cloned[iA]!.pigment || s.material !== cloned[iA]!.material)
      );
      if (iB > 0) {
        const tmpPig = cloned[iA]!.pigment;
        const tmpMat = cloned[iA]!.material;
        cloned[iA]!.pigment = cloned[iB]!.pigment;
        cloned[iA]!.material = cloned[iB]!.material;
        cloned[iB]!.pigment = tmpPig;
        cloned[iB]!.material = tmpMat;
      }
    }

    const diff = compareShadowboxGrids(targetGrid, compositeShadowboxGrid(cloned, 40));
    if (!diff.exactMatch && diff.matchPercent <= 74) {
      return cloned;
    }
  }

  return [...targetSheets].reverse().map((p) => ({
    ...p,
    rotation: ((p.rotation + 1) % 4) as RotationSteps,
    flipped: opts.allowFlip && isShapeStrictlyChiral(p.shape) ? !p.flipped : p.flipped,
    inverted: false,
  }));
}

function buildCuratedLevel(cfg: {
  id: string;
  mode: PlayMode;
  dayKey: string;
  dayNumber: number;
  stageIndex: number;
  catalogCode: string;
  seedKey: string;
  blueprint: PaintingBlueprint;
  editionIndex?: number;
}): ShadowboxLevel {
  const { blueprint } = cfg;
  const edition = COLORWAY_EDITIONS[(cfg.editionIndex ?? 0) % COLORWAY_EDITIONS.length]!;
  const targetSheets = materializeBlueprintSheets(blueprint).map((s) => ({
    ...s,
    pigment: s.material === 'cutout' ? 0 : edition.map[s.pigment],
  }));

  const rng = createRng(cfg.seedKey);
  const initialSheets = scrambleBlueprintSheets(
    targetSheets,
    {
      allowFlip: blueprint.allowFlip,
      allowInvert: blueprint.allowInvert,
      allowColorSwap: blueprint.allowColorSwap,
    },
    rng
  );

  const adaptedNote = adaptCuratorNoteForEdition(blueprint.curatorNote, edition.swapPair);

  return {
    id: cfg.id,
    mode: cfg.mode,
    dayKey: cfg.dayKey,
    dayNumber: cfg.dayNumber,
    stageIndex: cfg.stageIndex,
    chapterLabel: blueprint.chapterLabel,
    stageName: `${blueprint.title}${edition.suffix}`,
    subtitle: adaptedNote,
    curatorNote: adaptedNote,
    artMovement: blueprint.artMovement,
    catalogCode: cfg.catalogCode,
    allowFlip: blueprint.allowFlip,
    allowInvert: blueprint.allowInvert,
    allowColorSwap: blueprint.allowColorSwap,
    parMoves: blueprint.parMoves,
    targetSheets,
    initialSheets,
  };
}

export function getDailyShadowboxes(dayKey: string): ShadowboxLevel[] {
  const dayNumber = getDayNumber(dayKey);
  const out: ShadowboxLevel[] = [];
  for (let tierIdx = 0; tierIdx < DAILY_STAGE_COUNT; tierIdx++) {
    const tierPool = DAILY_TIER_PAINTINGS[tierIdx]!;
    // Offset per tier so adjacent tiers never feel cyclic on the same cadence
    const paintingIdx = (dayNumber - 1 + tierIdx) % tierPool.length;
    const cycleNum = Math.floor((dayNumber - 1) / tierPool.length);
    const editionIndex = cycleNum === 0 ? 0 : (cycleNum + tierIdx) % COLORWAY_EDITIONS.length;
    const blueprint = tierPool[paintingIdx]!;

    out.push(
      buildCuratedLevel({
        id: `daily-${dayKey}-s${tierIdx + 1}`,
        mode: 'daily',
        dayKey,
        dayNumber,
        stageIndex: tierIdx,
        catalogCode: `D.${String(dayNumber).padStart(3, '0')}-${tierIdx + 1}`,
        seedKey: `VELLUM::DAILY::ART::V2::${dayKey}::${tierIdx}`,
        blueprint,
        editionIndex,
      })
    );
  }
  return out;
}

let cachedStudioSeries: ShadowboxLevel[] | null = null;

export function getStudioSeriesLevels(): ShadowboxLevel[] {
  if (cachedStudioSeries) return cachedStudioSeries;
  cachedStudioSeries = STUDIO_PAINTINGS.map((blueprint, idx) =>
    buildCuratedLevel({
      id: blueprint.id,
      mode: 'studio',
      dayKey: 'studio-series',
      dayNumber: idx + 1,
      stageIndex: idx,
      catalogCode: `ST.${String(idx + 1).padStart(2, '0')}`,
      seedKey: `VELLUM::STUDIO::ART::V2::${blueprint.id}`,
      blueprint,
      editionIndex: 0,
    })
  );
  return cachedStudioSeries;
}

/**
 * Six hand-composed signature Matisse / Bauhaus Community Exhibition Shadowboxes!
 */
export function buildCuratedCommunityPuzzles(): CommunityPuzzleItem[] {
  return COMMUNITY_SIGNATURE_PAINTINGS.map((bp, idx) => {
    const targetSheets = materializeBlueprintSheets(bp);
    const code = encodeShadowboxCode(targetSheets);
    return {
      id: bp.id,
      title: bp.title,
      author: bp.author,
      targetSheets,
      initialSheets: scrambleCustomShadowbox(targetSheets, `COMMUNITY::ART::${bp.id}`),
      allowFlip: bp.allowFlip,
      allowInvert: bp.allowInvert,
      parMoves: bp.parMoves,
      attempts: bp.attempts,
      solves: bp.solves,
      upvotes: bp.upvotes,
      createdAt: Date.UTC(2026, 10, 20 + idx),
      shareCode: code,
    };
  });
}
