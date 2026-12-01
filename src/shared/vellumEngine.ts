import { getBespokeLayer, samplePrimsUnit } from './artGeometry.ts';
import {
  VERIFY_GRID_SIZE,
  type CompositeSwatchCode,
  type CutoutShapeId,
  type PaperMaterial,
  type PaperSheet,
  type PigmentBit,
  type RotationSteps,
} from './types.ts';

/**
 * Curated museum Matisse / Bauhaus translucent vellum & matte gouache pigments.
 */
export const VELLUM_PALETTE: Record<
  CompositeSwatchCode,
  { name: string; hex: string; rgb: readonly [number, number, number] }
> = {
  0: { name: 'Archival Cream', hex: '#F6F1E6', rgb: [246, 241, 230] },
  1: { name: 'Amber Vellum', hex: '#F0B318', rgb: [240, 179, 24] },
  2: { name: 'Cobalt Vellum', hex: '#1D55CA', rgb: [29, 85, 202] },
  3: { name: 'Botanical Emerald', hex: '#148052', rgb: [20, 128, 82] },
  4: { name: 'Vermilion', hex: '#E04231', rgb: [224, 66, 49] },
  5: { name: 'Persimmon', hex: '#EE6C1B', rgb: [238, 108, 27] },
  6: { name: 'Velvet Plum', hex: '#5E2E87', rgb: [94, 46, 135] },
  7: { name: 'Obsidian', hex: '#1E1B18', rgb: [30, 27, 24] },
};

export const SHAPE_LABELS: Record<CutoutShapeId, string> = {
  'half-disc': 'Hemisphere',
  'offset-orb': 'Solar Disc',
  'diag-wedge': 'Diagonal Cut',
  'pillar-bar': 'Pillar Strip',
  'quarter-fan': 'Quarter Fan',
  'swiss-ring': 'Split Ring',
  'step-stairs': 'Ziggurat',
  'twin-bars': 'Twin Slats',
  'corner-notch': 'Notched Square',
  'double-dome': 'Twin Arches',
  'bauhaus-arch': 'Portal Arch',
  'crescent-cut': 'Crescent',
  'l-hook': 'L-Bracket',
  'flag-banner': 'Pennant',
  'comma-leaf': 'P-Leaf',
  'offset-stairs': 'Asym Steps',
  'dot-triad': 'Triad Dots',
  'skew-fin': 'Angled Fin',
  'peak-cone': 'Mountain Peak',
  'horizon-slab': 'Horizon Band',
  'arch-bridge': 'Viaduct Arch',
  'twin-peaks': 'Twin Peaks',
  'sail-wing': 'Spinnaker Sail',
  'chalice-stem': 'Atelier Pitcher',
};

export const CHIRAL_SHAPES: readonly CutoutShapeId[] = [
  'bauhaus-arch',
  'crescent-cut',
  'l-hook',
  'flag-banner',
  'comma-leaf',
  'offset-stairs',
  'dot-triad',
  'skew-fin',
  'twin-peaks',
  'sail-wing',
  'chalice-stem',
];

export const ARCHITECTURAL_SHAPES: readonly CutoutShapeId[] = [
  'half-disc',
  'offset-orb',
  'diag-wedge',
  'pillar-bar',
  'quarter-fan',
  'swiss-ring',
  'step-stairs',
  'twin-bars',
  'corner-notch',
  'double-dome',
  'peak-cone',
  'horizon-slab',
  'arch-bridge',
];

/** Ordered append-only shape registry so ?box= share codes stay 100% backward-compatible */
export const ALL_SHAPES: readonly CutoutShapeId[] = [
  'half-disc',
  'offset-orb',
  'diag-wedge',
  'pillar-bar',
  'quarter-fan',
  'swiss-ring',
  'step-stairs',
  'twin-bars',
  'corner-notch',
  'double-dome',
  'bauhaus-arch',
  'crescent-cut',
  'l-hook',
  'flag-banner',
  'comma-leaf',
  'offset-stairs',
  'dot-triad',
  'skew-fin',
  'peak-cone',
  'horizon-slab',
  'arch-bridge',
  'twin-peaks',
  'sail-wing',
  'chalice-stem',
];

export function getMaterialLabel(pigment: PigmentBit, material: PaperMaterial): string {
  if (material === 'cutout') return 'Cream · Cutout';
  const base =
    pigment === 1 ? 'Amber' : pigment === 2 ? 'Cobalt' : pigment === 4 ? 'Vermilion' : 'Cream';
  return material === 'vellum' ? `${base} · Vellum` : `${base} · Card`;
}

export function getPigmentHex(pigment: PigmentBit, material: PaperMaterial): string {
  if (material === 'cutout') return VELLUM_PALETTE[0].hex;
  return VELLUM_PALETTE[pigment].hex;
}

/** Inner mount bounds for inverted full-bleed window mats (0.06..0.94 -> 14.4..225.6) */
export const INVERT_FRAME_SVG = 'M 14.4 14.4 H 225.6 V 225.6 H 14.4 Z';

function buildCrescentPath(): string {
  const cx1 = 0.46 * 240;
  const cy1 = 0.5 * 240;
  const r1 = 0.35 * 240;
  const cx2 = 0.63 * 240;
  const cy2 = 0.42 * 240;
  const r2 = 0.26 * 240;

  const dx = cx2 - cx1;
  const dy = cy2 - cy1;
  const d = Math.hypot(dx, dy);
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
  const xm = cx1 + (a * dx) / d;
  const ym = cy1 + (a * dy) / d;

  const ix1 = xm + (h * dy) / d;
  const iy1 = ym - (h * dx) / d;
  const ix2 = xm - (h * dy) / d;
  const iy2 = ym + (h * dx) / d;

  return `M ${ix1.toFixed(2)} ${iy1.toFixed(2)} A ${r1.toFixed(2)} ${r1.toFixed(2)} 0 1 0 ${ix2.toFixed(2)} ${iy2.toFixed(2)} A ${r2.toFixed(2)} ${r2.toFixed(2)} 0 0 1 ${ix1.toFixed(2)} ${iy1.toFixed(2)} Z`;
}

const CRESCENT_SVG = buildCrescentPath();

function circleSubpath(cx: number, cy: number, r: number): string {
  return `M ${(cx + r).toFixed(2)} ${cy.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(cx - r).toFixed(2)} ${cy.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(cx + r).toFixed(2)} ${cy.toFixed(2)} Z`;
}

const DOT_TRIAD_SVG = [
  circleSubpath(0.28 * 240, 0.28 * 240, 0.16 * 240),
  circleSubpath(0.28 * 240, 0.7 * 240, 0.13 * 240),
  circleSubpath(0.7 * 240, 0.72 * 240, 0.11 * 240),
].join(' ');

const CHALICE_POLY: readonly (readonly [number, number])[] = [
  [0.22, 0.18],
  [0.6, 0.18],
  [0.56, 0.38],
  [0.76, 0.56],
  [0.7, 0.88],
  [0.28, 0.88],
  [0.22, 0.56],
  [0.38, 0.38],
  [0.34, 0.28],
];

const CHALICE_SVG =
  CHALICE_POLY.map(
    ([u, v], idx) => `${idx === 0 ? 'M' : 'L'} ${(u * 240).toFixed(2)} ${(v * 240).toFixed(2)}`
  ).join(' ') + ' Z';

function pointInPoly(u: number, v: number, poly: readonly (readonly [number, number])[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    const intersect = yi > v !== yj > v && u < ((xj - xi) * (v - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Exact non-self-overlapping SVG paths inside viewBox 0..240 (100% safe for evenodd inverted window mats!).
 */
export function getCutoutSvgPath(shape: CutoutShapeId): string {
  switch (shape) {
    case 'half-disc':
      return 'M 19.2 14.4 A 105.6 105.6 0 0 1 19.2 225.6 Z';
    case 'offset-orb':
      return 'M 158.4 88.8 A 69.6 69.6 0 1 0 19.2 88.8 A 69.6 69.6 0 1 0 158.4 88.8 Z';
    case 'diag-wedge':
      return 'M 19.2 19.2 L 216 19.2 L 19.2 216 Z';
    case 'pillar-bar':
      return 'M 38.4 19.2 L 96 19.2 L 96 220.8 L 38.4 220.8 Z';
    case 'quarter-fan':
      return 'M 19.2 220.8 L 19.2 38.4 A 182.4 182.4 0 0 1 201.6 220.8 Z';
    case 'swiss-ring':
      return 'M 220.8 120 A 100.8 100.8 0 1 1 120 19.2 L 120 69.6 A 50.4 50.4 0 1 0 170.4 120 Z';
    case 'step-stairs':
      return 'M 19.2 220.8 L 19.2 48 L 86.4 48 L 86.4 110.4 L 153.6 110.4 L 153.6 168 L 220.8 168 L 220.8 220.8 Z';
    case 'twin-bars':
      return 'M 28.8 19.2 H 72 V 220.8 H 28.8 Z M 96 19.2 H 124.8 V 220.8 H 96 Z';
    case 'corner-notch':
      return 'M 24 24 H 158.4 V 100.8 A 57.6 57.6 0 0 0 100.8 158.4 H 24 Z';
    case 'double-dome':
      return 'M 19.2 19.2 A 50.4 50.4 0 0 1 19.2 120 Z M 19.2 120 A 50.4 50.4 0 0 1 19.2 220.8 Z';
    case 'bauhaus-arch':
      return 'M 28.8 220.8 L 28.8 100.8 A 60 60 0 0 1 148.8 100.8 L 148.8 220.8 Z';
    case 'crescent-cut':
      return CRESCENT_SVG;
    case 'l-hook':
      return 'M 28.8 24 H 86.4 V 153.6 H 177.6 V 211.2 H 28.8 Z';
    case 'flag-banner':
      return 'M 28.8 24 H 81.6 L 206.4 76.8 L 81.6 129.6 V 216 H 28.8 Z';
    case 'comma-leaf':
      return 'M 33.6 33.6 H 115.2 A 57.6 57.6 0 1 1 115.2 148.8 H 96 V 211.2 H 33.6 Z';
    case 'offset-stairs':
      return 'M 24 211.2 V 28.8 H 81.6 V 96 H 148.8 V 163.2 H 206.4 V 211.2 Z';
    case 'dot-triad':
      return DOT_TRIAD_SVG;
    case 'skew-fin':
      return 'M 33.6 24 L 96 24 L 206.4 168 L 206.4 211.2 L 33.6 211.2 Z';
    case 'peak-cone':
      return 'M 120 38.4 L 216 216 L 24 216 Z';
    case 'horizon-slab':
      return 'M 19.2 139.2 H 220.8 V 220.8 H 19.2 Z';
    case 'arch-bridge':
      return 'M 19.2 211.2 A 100.8 100.8 0 0 1 220.8 211.2 L 170.4 211.2 A 50.4 50.4 0 0 0 69.6 211.2 Z';
    case 'twin-peaks':
      return 'M 19.2 216 L 76.8 43.2 L 134.4 148.8 L 177.6 86.4 L 220.8 216 Z';
    case 'sail-wing':
      return 'M 52.80 35.41 A 177.60 177.60 0 0 1 182.40 206.40 L 52.80 206.40 Z';
    case 'chalice-stem':
      return CHALICE_SVG;
  }
}

export function sampleCutoutUnit(shape: CutoutShapeId, u: number, v: number): boolean {
  switch (shape) {
    case 'half-disc':
      return u >= 0.08 && Math.hypot(u - 0.08, v - 0.5) <= 0.44;
    case 'offset-orb':
      return Math.hypot(u - 0.37, v - 0.37) <= 0.29;
    case 'diag-wedge':
      return u >= 0.08 && v >= 0.08 && u + v <= 0.98;
    case 'pillar-bar':
      return u >= 0.16 && u <= 0.4 && v >= 0.08 && v <= 0.92;
    case 'quarter-fan':
      return u >= 0.08 && v <= 0.92 && Math.hypot(u - 0.08, v - 0.92) <= 0.76;
    case 'swiss-ring': {
      const d = Math.hypot(u - 0.5, v - 0.5);
      return d <= 0.42 && d >= 0.21 && !(u > 0.5 && v < 0.5);
    }
    case 'step-stairs':
      return (
        u >= 0.08 &&
        v <= 0.92 &&
        ((u <= 0.36 && v >= 0.2) || (u <= 0.64 && v >= 0.46) || (u <= 0.92 && v >= 0.7))
      );
    case 'twin-bars':
      return v >= 0.08 && v <= 0.92 && ((u >= 0.12 && u <= 0.3) || (u >= 0.4 && u <= 0.52));
    case 'corner-notch':
      return u >= 0.1 && u <= 0.66 && v >= 0.1 && v <= 0.66 && Math.hypot(u - 0.66, v - 0.66) >= 0.24;
    case 'double-dome':
      return (
        u >= 0.08 &&
        (Math.hypot(u - 0.08, v - 0.29) <= 0.21 || Math.hypot(u - 0.08, v - 0.71) <= 0.21)
      );
    case 'bauhaus-arch':
      return (
        (u >= 0.12 && u <= 0.62 && v >= 0.42 && v <= 0.92) ||
        (v <= 0.42 && Math.hypot(u - 0.37, v - 0.42) <= 0.25)
      );
    case 'crescent-cut':
      return Math.hypot(u - 0.46, v - 0.5) <= 0.35 && Math.hypot(u - 0.63, v - 0.42) >= 0.26;
    case 'l-hook':
      return (
        (u >= 0.12 && u <= 0.36 && v >= 0.1 && v <= 0.88) ||
        (u >= 0.12 && u <= 0.74 && v >= 0.64 && v <= 0.88)
      );
    case 'flag-banner':
      return (
        (u >= 0.12 && u <= 0.34 && v >= 0.1 && v <= 0.9) ||
        (u >= 0.34 &&
          u <= 0.86 &&
          v >= 0.1 + ((u - 0.34) * 0.22) / 0.52 &&
          v <= 0.54 - ((u - 0.34) * 0.22) / 0.52)
      );
    case 'comma-leaf':
      return (
        (u >= 0.14 && u <= 0.4 && v >= 0.14 && v <= 0.88) ||
        (u >= 0.4 && u <= 0.48 && v >= 0.14 && v <= 0.62) ||
        (u >= 0.48 && Math.hypot(u - 0.48, v - 0.38) <= 0.24)
      );
    case 'offset-stairs':
      return (
        (u >= 0.1 && u <= 0.34 && v >= 0.12 && v <= 0.88) ||
        (u >= 0.34 && u <= 0.62 && v >= 0.4 && v <= 0.88) ||
        (u >= 0.62 && u <= 0.86 && v >= 0.68 && v <= 0.88)
      );
    case 'dot-triad':
      return (
        Math.hypot(u - 0.28, v - 0.28) <= 0.16 ||
        Math.hypot(u - 0.28, v - 0.7) <= 0.13 ||
        Math.hypot(u - 0.7, v - 0.72) <= 0.11
      );
    case 'skew-fin':
      return (
        u >= 0.14 &&
        u <= 0.86 &&
        v >= 0.1 &&
        v <= 0.88 &&
        (u <= 0.4 || v >= 0.1 + ((u - 0.4) * 0.6) / 0.46)
      );
    case 'peak-cone':
      return v >= 0.16 && v <= 0.9 && Math.abs(u - 0.5) <= ((v - 0.16) / 0.74) * 0.4;
    case 'horizon-slab':
      return u >= 0.08 && u <= 0.92 && v >= 0.58 && v <= 0.92;
    case 'arch-bridge': {
      const d = Math.hypot(u - 0.5, v - 0.88);
      return v <= 0.88 && d <= 0.42 && d >= 0.21;
    }
    case 'twin-peaks': {
      if (u < 0.08 || u > 0.92 || v > 0.9) return false;
      let topV: number;
      if (u <= 0.32) topV = 0.9 - ((u - 0.08) / 0.24) * 0.72;
      else if (u <= 0.56) topV = 0.18 + ((u - 0.32) / 0.24) * 0.44;
      else if (u <= 0.74) topV = 0.62 - ((u - 0.56) / 0.18) * 0.26;
      else topV = 0.36 + ((u - 0.74) / 0.18) * 0.54;
      return v >= topV;
    }
    case 'sail-wing':
      return u >= 0.22 && v <= 0.86 && Math.hypot(u - 0.02, v - 0.86) <= 0.74;
    case 'chalice-stem':
      return pointInPoly(u, v, CHALICE_POLY);
  }
}

export function getSheetSvgPath(sheet: Pick<PaperSheet, 'shape' | 'customLayerId'>): string {
  if (sheet.customLayerId) {
    const entry = getBespokeLayer(sheet.customLayerId);
    if (entry) return entry.svg;
  }
  return getCutoutSvgPath(sheet.shape);
}

export function getSheetDisplayName(
  sheet: Pick<PaperSheet, 'shape' | 'customLayerId' | 'layerLabel'>
): string {
  if (sheet.layerLabel) return sheet.layerLabel;
  if (sheet.customLayerId) {
    const entry = getBespokeLayer(sheet.customLayerId);
    if (entry) return entry.def.label;
  }
  return SHAPE_LABELS[sheet.shape];
}

export function sampleTransformedSheet(sheet: PaperSheet, u: number, v: number): boolean {
  const dx = u - 0.5;
  const dy = v - 0.5;
  let fx: number;
  let fy: number;
  if (sheet.rotation === 0) {
    fx = dx;
    fy = dy;
  } else if (sheet.rotation === 1) {
    fx = dy;
    fy = -dx;
  } else if (sheet.rotation === 2) {
    fx = -dx;
    fy = -dy;
  } else {
    fx = -dy;
    fy = dx;
  }
  const sx = sheet.flipped ? -fx : fx;
  const lu = sx + 0.5;
  const lv = fy + 0.5;
  let insideShape: boolean;
  if (sheet.customLayerId) {
    const entry = getBespokeLayer(sheet.customLayerId);
    insideShape = entry ? samplePrimsUnit(entry.def.prims, lu, lv) : sampleCutoutUnit(sheet.shape, lu, lv);
  } else {
    insideShape = sampleCutoutUnit(sheet.shape, lu, lv);
  }
  if (!sheet.inverted) return insideShape;

  // Inverted window mat covers the inner shadowbox cavity [0.06, 0.94] EXCEPT inside the cutout shape!
  const inMount = u >= 0.06 && u <= 0.94 && v >= 0.06 && v <= 0.94;
  return inMount && !insideShape;
}

export function compositeShadowboxGrid(
  sheets: readonly PaperSheet[],
  size: number = VERIFY_GRID_SIZE
): Uint8Array {
  const out = new Uint8Array(size * size);
  for (let row = 0; row < size; row++) {
    const v = (row + 0.5) / size;
    for (let col = 0; col < size; col++) {
      const u = (col + 0.5) / size;
      let color = 0;
      for (let i = 0; i < sheets.length; i++) {
        const sheet = sheets[i]!;
        if (!sampleTransformedSheet(sheet, u, v)) continue;
        if (sheet.material === 'cutout') {
          color = 0;
        } else if (sheet.material === 'card') {
          color = sheet.pigment;
        } else {
          color = color | sheet.pigment;
        }
      }
      out[row * size + col] = color;
    }
  }
  return out;
}

export type ShadowboxDiffResult = {
  exactMatch: boolean;
  matchPercent: number;
  mismatchedCells: number;
  totalCells: number;
};

export function compareShadowboxGrids(
  target: Uint8Array,
  candidate: Uint8Array
): ShadowboxDiffResult {
  const total = target.length;
  let mismatched = 0;
  for (let i = 0; i < total; i++) {
    if (target[i] !== candidate[i]) mismatched++;
  }
  const rawPct = Math.round(((total - mismatched) / total) * 100);
  const matchPercent = mismatched === 0 ? 100 : Math.min(99, rawPct);
  return {
    exactMatch: mismatched === 0,
    matchPercent,
    mismatchedCells: mismatched,
    totalCells: total,
  };
}

export function countVisibleContribution(sheets: readonly PaperSheet[], skipIndex: number): number {
  const full = compositeShadowboxGrid(sheets, 40);
  const without = compositeShadowboxGrid(
    sheets.filter((_, i) => i !== skipIndex),
    40
  );
  let diff = 0;
  for (let i = 0; i < full.length; i++) {
    if (full[i] !== without[i]) diff++;
  }
  return diff;
}

export function countDistinctSwatches(grid: Uint8Array): number {
  const seen = new Set<number>();
  for (let i = 0; i < grid.length; i++) {
    if (grid[i]! !== 0) seen.add(grid[i]!);
  }
  return seen.size;
}

/**
 * Count blended secondary/tertiary optical tones (Emerald=3, Persimmon=5, Plum=6, Obsidian=7)
 * so generator favors lush Matisse/Bauhaus optical intersections over flat non-overlapping collages!
 */
export function countBlendedSwatchPixels(grid: Uint8Array): {
  blendedColors: number;
  blendedPixels: number;
} {
  const seen = new Set<number>();
  let pixels = 0;
  for (let i = 0; i < grid.length; i++) {
    const c = grid[i]!;
    if (c === 3 || c === 5 || c === 6 || c === 7) {
      seen.add(c);
      pixels++;
    }
  }
  return { blendedColors: seen.size, blendedPixels: pixels };
}

/**
 * Hit-test the frontmost visible paper sheet under normalized canvas coordinates (u, v) in [0, 1].
 * Enables direct clicking & hovering directly inside STUDIO BOX!
 */
export function hitTestTopSheetAt(
  sheets: readonly PaperSheet[],
  u: number,
  v: number
): PaperSheet | null {
  for (let i = sheets.length - 1; i >= 0; i--) {
    const s = sheets[i]!;
    if (sampleTransformedSheet(s, u, v)) {
      return s;
    }
  }
  return null;
}

export type CustomValidationResult = {
  valid: boolean;
  reason?: string;
  allowFlip: boolean;
  allowInvert: boolean;
  parMoves: number;
  colorsUsed: number;
};

/**
 * Validate a user-composed custom Shadowbox before publishing to the Reddit community!
 */
export function validateCustomShadowbox(targetSheets: readonly PaperSheet[]): CustomValidationResult {
  if (targetSheets.length < 3 || targetSheets.length > 5) {
    return {
      valid: false,
      reason: 'Use between 3 and 5 paper sheets for a playable shadowbox.',
      allowFlip: false,
      allowInvert: false,
      parMoves: 5,
      colorsUsed: 0,
    };
  }

  const grid = compositeShadowboxGrid(targetSheets, 40);
  const colorsUsed = countDistinctSwatches(grid);
  if (colorsUsed < 2) {
    return {
      valid: false,
      reason: 'Add at least 2 visible pigment colors so the shadowbox has contrast.',
      allowFlip: false,
      allowInvert: false,
      parMoves: 5,
      colorsUsed,
    };
  }

  for (let i = 0; i < targetSheets.length; i++) {
    const contrib = countVisibleContribution(targetSheets, i);
    if (contrib < 22) {
      return {
        valid: false,
        reason: `Sheet 0${i + 1} (${SHAPE_LABELS[targetSheets[i]!.shape]}) is hidden underneath — rotate or move it forward!`,
        allowFlip: false,
        allowInvert: false,
        parMoves: 5,
        colorsUsed,
      };
    }
  }

  const allowFlip = targetSheets.some((s) => s.flipped && isShapeStrictlyChiral(s.shape));
  const allowInvert = targetSheets.some((s) => s.inverted);
  const parMoves = targetSheets.length + (allowFlip ? 2 : 1) + (allowInvert ? 1 : 0);

  return {
    valid: true,
    allowFlip,
    allowInvert,
    parMoves,
    colorsUsed,
  };
}

/**
 * Deterministically scramble a custom user-created shadowbox into a clean playable challenge!
 */
export function scrambleCustomShadowbox(
  targetSheets: readonly PaperSheet[],
  seedStr: string
): PaperSheet[] {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let s = h >>> 0 || 1;
  const rng = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };

  const targetGrid = compositeShadowboxGrid(targetSheets, 40);
  const allowFlip = targetSheets.some((sh) => sh.flipped && isShapeStrictlyChiral(sh.shape));

  for (let attempt = 0; attempt < 30; attempt++) {
    const cloned = targetSheets.map((p) => ({ ...p }));
    for (let i = cloned.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = cloned[i]!;
      cloned[i] = cloned[j]!;
      cloned[j] = tmp;
    }
    cloned.forEach((p, idx) => {
      const delta = idx === 0 && attempt < 6 ? 0 : 1 + Math.floor(rng() * 3);
      p.rotation = ((p.rotation + delta) % 4) as RotationSteps;
      if (allowFlip && isSheetStrictlyChiral(p) && rng() < 0.55) p.flipped = !p.flipped;
      if (p.inverted) p.inverted = false;
    });

    const diff = compareShadowboxGrids(targetGrid, compositeShadowboxGrid(cloned, 40));
    if (!diff.exactMatch && diff.matchPercent <= 78) {
      return cloned;
    }
  }

  return [...targetSheets].reverse().map((p) => ({
    ...p,
    rotation: ((p.rotation + 1) % 4) as RotationSteps,
    inverted: false,
  }));
}

/**
 * Compact URL-safe challenge encoder (`shapeIdx-pigment-mat-rot-flip-inv;...`) for Reddit sharing!
 */
export function encodeShadowboxCode(sheets: readonly PaperSheet[]): string {
  return sheets
    .map((s) => {
      const sIdx = ALL_SHAPES.indexOf(s.shape);
      const mat = s.material === 'vellum' ? 'v' : s.material === 'card' ? 'c' : 'm';
      return `${sIdx}.${s.pigment}${mat}${s.rotation}${s.flipped ? 1 : 0}${s.inverted ? 1 : 0}`;
    })
    .join('-');
}

export function decodeShadowboxCode(code: string): PaperSheet[] | null {
  const parts = code.trim().split('-').filter(Boolean);
  if (parts.length < 3 || parts.length > 5) return null;
  const out: PaperSheet[] = [];
  for (let i = 0; i < parts.length; i++) {
    const [shapeTok, rest] = parts[i]!.split('.');
    const sIdx = Number(shapeTok);
    if (!Number.isInteger(sIdx) || sIdx < 0 || sIdx >= ALL_SHAPES.length || !rest || rest.length < 5) {
      return null;
    }
    const pigNum = Number(rest[0]);
    const matCh = rest[1];
    const rotNum = Number(rest[2]);
    if (![0, 1, 2, 4].includes(pigNum) || !['v', 'c', 'm'].includes(matCh!) || ![0, 1, 2, 3].includes(rotNum)) {
      return null;
    }
    out.push({
      id: `sheet-${i + 1}`,
      shape: ALL_SHAPES[sIdx]!,
      pigment: pigNum as PigmentBit,
      material: matCh === 'v' ? 'vellum' : matCh === 'c' ? 'card' : 'cutout',
      rotation: rotNum as RotationSteps,
      flipped: rest[3] === '1',
      inverted: rest[4] === '1',
    });
  }
  return out;
}

/**
 * Verify whether two states of a single sheet produce identical silhouettes (avoids redundant flip hints!).
 */
function sheetsVisuallyIdentical(a: PaperSheet, b: PaperSheet): boolean {
  if (a.shape !== b.shape || a.customLayerId !== b.customLayerId || a.inverted !== b.inverted) {
    return false;
  }
  const n = 28;
  for (let r = 0; r < n; r++) {
    const v = (r + 0.5) / n;
    for (let c = 0; c < n; c++) {
      const u = (c + 0.5) / n;
      if (sampleTransformedSheet(a, u, v) !== sampleTransformedSheet(b, u, v)) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Check if a cutout shape OR bespoke sheet layer is genuinely chiral (no 90° rotation of unflipped matches flipped=true).
 */
export function isSheetStrictlyChiral(sheet: Pick<PaperSheet, 'shape' | 'customLayerId'>): boolean {
  const flippedRef: PaperSheet = {
    id: 'ref',
    shape: sheet.shape,
    customLayerId: sheet.customLayerId,
    pigment: 1,
    material: 'card',
    rotation: 0,
    flipped: true,
    inverted: false,
  };
  for (const rot of [0, 1, 2, 3] as const) {
    const probe: PaperSheet = { ...flippedRef, flipped: false, rotation: rot };
    if (sheetsVisuallyIdentical(flippedRef, probe)) {
      return false;
    }
  }
  return true;
}

export function isShapeStrictlyChiral(shape: CutoutShapeId): boolean {
  return isSheetStrictlyChiral({ shape });
}

export type HintSuggestion = {
  sheetId: string;
  action: 'color' | 'invert' | 'flip' | 'rotate' | 'reorder';
  message: string;
  targetRotation: RotationSteps;
  targetFlipped: boolean;
  targetInverted: boolean;
  targetIndex: number;
  targetPigment: PigmentBit;
  targetMaterial: PaperMaterial;
};

export function computeSingleHint(
  targetSheets: readonly PaperSheet[],
  currentSheets: readonly PaperSheet[]
): HintSuggestion | null {
  // 1. Check pigment/material swap first
  for (let tIdx = 0; tIdx < targetSheets.length; tIdx++) {
    const t = targetSheets[tIdx]!;
    const cur = currentSheets.find((c) => c.id === t.id);
    if (!cur) continue;
    if (cur.pigment !== t.pigment || cur.material !== t.material) {
      return {
        sheetId: cur.id,
        action: 'color',
        message: `Assign ${getMaterialLabel(t.pigment, t.material)} to ${getSheetDisplayName(cur)}`,
        targetRotation: t.rotation,
        targetFlipped: t.flipped,
        targetInverted: t.inverted,
        targetIndex: tIdx,
        targetPigment: t.pigment,
        targetMaterial: t.material,
      };
    }
  }

  // 2. Check window inversion (Positive vs Negative Window Mat)
  for (let tIdx = 0; tIdx < targetSheets.length; tIdx++) {
    const t = targetSheets[tIdx]!;
    const cur = currentSheets.find((c) => c.id === t.id);
    if (!cur) continue;
    if (cur.inverted !== t.inverted) {
      return {
        sheetId: cur.id,
        action: 'invert',
        message: t.inverted
          ? `Invert ${getSheetDisplayName(cur)} into a Window Frame (◩)`
          : `Switch ${getSheetDisplayName(cur)} back to a Solid Cutout (◩)`,
        targetRotation: t.rotation,
        targetFlipped: t.flipped,
        targetInverted: t.inverted,
        targetIndex: tIdx,
        targetPigment: t.pigment,
        targetMaterial: t.material,
      };
    }
  }

  // 3. Check flip / rotation (skipping redundant flip if visually identical via rotation!)
  for (let tIdx = 0; tIdx < targetSheets.length; tIdx++) {
    const t = targetSheets[tIdx]!;
    const cur = currentSheets.find((c) => c.id === t.id);
    if (!cur) continue;
    if (sheetsVisuallyIdentical(cur, t)) continue;

    if (cur.flipped !== t.flipped) {
      // Check if a simple rotation without flipping already matches target!
      let canJustRotate: RotationSteps | null = null;
      for (const r of [0, 1, 2, 3] as const) {
        if (sheetsVisuallyIdentical({ ...cur, rotation: r }, t)) {
          canJustRotate = r;
          break;
        }
      }
      if (canJustRotate !== null) {
        const cwSteps = ((canJustRotate - cur.rotation + 4) % 4) as 1 | 2 | 3;
        return {
          sheetId: cur.id,
          action: 'rotate',
          message: `Rotate ${getSheetDisplayName(cur)} ${cwSteps}× clockwise`,
          targetRotation: canJustRotate,
          targetFlipped: cur.flipped,
          targetInverted: t.inverted,
          targetIndex: tIdx,
          targetPigment: t.pigment,
          targetMaterial: t.material,
        };
      }
      return {
        sheetId: cur.id,
        action: 'flip',
        message: `Flip ${getSheetDisplayName(cur)} horizontally (⇄)`,
        targetRotation: t.rotation,
        targetFlipped: t.flipped,
        targetInverted: t.inverted,
        targetIndex: tIdx,
        targetPigment: t.pigment,
        targetMaterial: t.material,
      };
    }

    if (cur.rotation !== t.rotation) {
      const cwSteps = ((t.rotation - cur.rotation + 4) % 4) as 1 | 2 | 3;
      return {
        sheetId: cur.id,
        action: 'rotate',
        message: `Rotate ${getSheetDisplayName(cur)} ${cwSteps}× clockwise`,
        targetRotation: t.rotation,
        targetFlipped: t.flipped,
        targetInverted: t.inverted,
        targetIndex: tIdx,
        targetPigment: t.pigment,
        targetMaterial: t.material,
      };
    }
  }

  // 4. Check back-to-front layer order
  for (let tIdx = 0; tIdx < targetSheets.length; tIdx++) {
    const t = targetSheets[tIdx]!;
    const curIdx = currentSheets.findIndex((c) => c.id === t.id);
    if (curIdx !== tIdx) {
      return {
        sheetId: t.id,
        action: 'reorder',
        message: `Move ${getSheetDisplayName(t)} to Sheet 0${tIdx + 1}`,
        targetRotation: t.rotation,
        targetFlipped: t.flipped,
        targetInverted: t.inverted,
        targetIndex: tIdx,
        targetPigment: t.pigment,
        targetMaterial: t.material,
      };
    }
  }

  return null;
}
