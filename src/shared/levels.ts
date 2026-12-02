import {
  compareShadowboxGrids,
  compositeShadowboxGrid,
  encodeShadowboxCode,
  isSheetStrictlyChiral,
  scrambleCustomShadowbox,
} from './vellumEngine.ts';
import type { CommunityPuzzleItem } from './api.ts';
import {
  DAILY_EXTRA_ARTWORKS,
  materializeArtworkSheets,
  STUDIO_ARTWORKS,
  type IllustratedArtwork,
} from './artworks.ts';
import { COMMUNITY_SIGNATURE_PAINTINGS, materializeBlueprintSheets } from './paintings.ts';
import {
  DAILY_STAGE_COUNT,
  type PaperSheet,
  type PlayMode,
  type RotationSteps,
  type ShadowboxLevel,
} from './types.ts';

export const EPOCH_DAY_KEY = '2026-11-11';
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

/**
 * All 30 Bespoke Hand-Illustrated Exhibition Works across 6 Difficulty Tiers (coprime/phase-shifted pools: 5, 4, 7, 4, 5, 5).
 * Every painting preserves its authentic natural palette (red fox, green cactus, blue whale, crimson torii, etc.)
 * and guarantees zero consecutive-day tier repeats and 100% distinct 6-stage Daily lineups across Dec 1–15+!
 */
const DAILY_TIER_ARTWORKS: readonly (readonly IllustratedArtwork[])[] = [
  // Tier 1 (5 works — 3 sheets: Vellum + Vellum + Card)
  [
    DAILY_EXTRA_ARTWORKS['d-sailboat']!,
    DAILY_EXTRA_ARTWORKS['d-umbrella']!,
    DAILY_EXTRA_ARTWORKS['d-windmill']!,
    DAILY_EXTRA_ARTWORKS['d-cabin']!,
    STUDIO_ARTWORKS[0]!, // Desert Saguaro
  ],
  // Tier 2 (4 works — 3 sheets: Vellum + Cream Cutout + Card)
  [
    DAILY_EXTRA_ARTWORKS['d-teapot']!,
    DAILY_EXTRA_ARTWORKS['d-ramen']!,
    DAILY_EXTRA_ARTWORKS['d-swan']!,
    STUDIO_ARTWORKS[1]!, // Red Torii at Miyajima
  ],
  // Tier 3 (7 works — 4 sheets: Rich Optical Color Separation & Pigment Craft)
  [
    DAILY_EXTRA_ARTWORKS['d-camera']!,
    DAILY_EXTRA_ARTWORKS['d-piano']!,
    STUDIO_ARTWORKS[2]!, // Botanical Monstera
    STUDIO_ARTWORKS[3]!, // The Red Fox
    STUDIO_ARTWORKS[4]!, // Coastal Lighthouse
    STUDIO_ARTWORKS[5]!, // Koi in the Lotus Pond
    STUDIO_ARTWORKS[7]!, // Morning Espresso
  ],
  // Tier 4 (4 works — 4–5 sheets: Window Mat Invert ◩)
  [
    DAILY_EXTRA_ARTWORKS['d-submarine']!,
    STUDIO_ARTWORKS[6]!, // Kyoto Moon-Gate Pagoda
    STUDIO_ARTWORKS[9]!, // Hot Air Balloon Over Alps
    STUDIO_ARTWORKS[15]!, // The Retro Rocket
  ],
  // Tier 5 (5 works — 4–5 sheets: Chiral Flip ⇄ & Five-Sheet Craft)
  [
    DAILY_EXTRA_ARTWORKS['d-flamingo']!,
    STUDIO_ARTWORKS[8]!, // The Blue Whale
    STUDIO_ARTWORKS[10]!, // The Jazz Saxophone
    STUDIO_ARTWORKS[12]!, // Toucan in the Canopy
    STUDIO_ARTWORKS[13]!, // The Paper Crane
  ],
  // Tier 6 (5 works — 4–5 sheets: Exhibition Finale)
  [
    DAILY_EXTRA_ARTWORKS['d-polarbear']!,
    STUDIO_ARTWORKS[11]!, // The Midnight Cat
    STUDIO_ARTWORKS[14]!, // The Great Horned Owl
    STUDIO_ARTWORKS[16]!, // Mediterranean Villa
    STUDIO_ARTWORKS[17]!, // The Vintage Bicycle
  ],
];

function selectDailyTierArtworkIndex(dayNumber: number, tierIdx: number, poolLen: number): number {
  const dayIdx = Math.max(0, dayNumber - 1);
  switch (tierIdx) {
    case 0:
      return dayIdx % poolLen;
    case 1:
      return (dayIdx + 1) % poolLen;
    case 2:
      return (dayIdx * 2 + 1) % poolLen;
    case 3:
      return (dayIdx + Math.floor(dayIdx / poolLen) + 2) % poolLen;
    case 4:
      return (dayIdx * 2 + Math.floor(dayIdx / poolLen) + 1) % poolLen;
    default:
      return (dayIdx * 3 + Math.floor(dayIdx / poolLen) + 2) % poolLen;
  }
}

export const DAILY_STAGE_META: readonly { name: string }[] = [
  { name: 'Plate I · Light & Depth' },
  { name: 'Plate II · Paper Cutout' },
  { name: 'Plate III · Color Separation' },
  { name: 'Plate IV · Window Mat' },
  { name: 'Plate V · Chiral Mirror' },
  { name: 'Plate VI · Exhibition Finale' },
];

function scrambleArtworkSheets(
  targetSheets: readonly PaperSheet[],
  opts: { allowFlip: boolean; allowInvert: boolean; allowColorSwap: boolean },
  rng: () => number
): PaperSheet[] {
  const targetGrid = compositeShadowboxGrid(targetSheets, 40);

  for (let attempt = 0; attempt < 60; attempt++) {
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
      if (opts.allowFlip && isSheetStrictlyChiral(p)) {
        p.flipped = p.flipped ? false : rng() < 0.35;
      }
      if (opts.allowInvert && p.inverted) {
        p.inverted = false;
      }
    });

    if (opts.allowColorSwap && cloned.length >= 3) {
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
    if (!diff.exactMatch && diff.matchPercent <= 76) {
      return cloned;
    }
  }

  return [...targetSheets].reverse().map((p) => ({
    ...p,
    rotation: ((p.rotation + 1) % 4) as RotationSteps,
    flipped: opts.allowFlip && isSheetStrictlyChiral(p) ? !p.flipped : p.flipped,
    inverted: false,
  }));
}

function buildIllustratedLevel(cfg: {
  id: string;
  mode: PlayMode;
  dayKey: string;
  dayNumber: number;
  stageIndex: number;
  catalogCode: string;
  seedKey: string;
  artwork: IllustratedArtwork;
}): ShadowboxLevel {
  const { artwork } = cfg;
  const targetSheets = materializeArtworkSheets(artwork);
  const rng = createRng(cfg.seedKey);
  const initialSheets = scrambleArtworkSheets(
    targetSheets,
    {
      allowFlip: artwork.allowFlip,
      allowInvert: artwork.allowInvert,
      allowColorSwap: artwork.allowColorSwap,
    },
    rng
  );

  return {
    id: cfg.id,
    mode: cfg.mode,
    dayKey: cfg.dayKey,
    dayNumber: cfg.dayNumber,
    stageIndex: cfg.stageIndex,
    chapterLabel: artwork.chapterLabel,
    stageName: artwork.title,
    subtitle: artwork.curatorNote,
    curatorNote: artwork.curatorNote,
    artMovement: artwork.artMovement,
    catalogCode: cfg.catalogCode,
    allowFlip: artwork.allowFlip,
    allowInvert: artwork.allowInvert,
    allowColorSwap: artwork.allowColorSwap,
    parMoves: artwork.parMoves,
    targetSheets,
    initialSheets,
  };
}

export function getDailyShadowboxes(dayKey: string): ShadowboxLevel[] {
  const dayNumber = getDayNumber(dayKey);
  const out: ShadowboxLevel[] = [];
  for (let tierIdx = 0; tierIdx < DAILY_STAGE_COUNT; tierIdx++) {
    const tierPool = DAILY_TIER_ARTWORKS[tierIdx]!;
    const artIdx = selectDailyTierArtworkIndex(dayNumber, tierIdx, tierPool.length);
    const artwork = tierPool[artIdx]!;

    out.push(
      buildIllustratedLevel({
        id: `daily-${dayKey}-s${tierIdx + 1}`,
        mode: 'daily',
        dayKey,
        dayNumber,
        stageIndex: tierIdx,
        catalogCode: `D.${String(dayNumber).padStart(3, '0')}-${tierIdx + 1}`,
        seedKey: `VELLUM::DAILY::ILLUS::V3::${dayKey}::${tierIdx}`,
        artwork,
      })
    );
  }
  return out;
}

let cachedStudioSeries: ShadowboxLevel[] | null = null;

export function getStudioSeriesLevels(): ShadowboxLevel[] {
  if (cachedStudioSeries) return cachedStudioSeries;
  cachedStudioSeries = STUDIO_ARTWORKS.map((artwork, idx) =>
    buildIllustratedLevel({
      id: artwork.id,
      mode: 'studio',
      dayKey: 'studio-series',
      dayNumber: idx + 1,
      stageIndex: idx,
      catalogCode: `ST.${String(idx + 1).padStart(2, '0')}`,
      seedKey: `VELLUM::STUDIO::ILLUS::V3::${artwork.id}`,
      artwork,
    })
  );
  return cachedStudioSeries;
}

/**
 * Six hand-composed signature Community Exhibition Shadowboxes (100% ?box= URL-shareable!).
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
