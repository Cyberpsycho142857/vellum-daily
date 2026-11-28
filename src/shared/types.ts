export const DAILY_STAGE_COUNT = 6;
export const STUDIO_SERIES_COUNT = 18;
export const VERIFY_GRID_SIZE = 56;

export type StageTier = 0 | 1 | 2 | 3 | 4 | 5;
export type PlayMode = 'daily' | 'studio';

/**
 * 18 museum-grade Bauhaus & Matisse cut-paper stencil forms (10 architectural + 8 strictly chiral).
 */
export type CutoutShapeId =
  | 'half-disc'
  | 'offset-orb'
  | 'diag-wedge'
  | 'pillar-bar'
  | 'quarter-fan'
  | 'swiss-ring'
  | 'step-stairs'
  | 'twin-bars'
  | 'corner-notch'
  | 'double-dome'
  // 8 Strictly Chiral (Handed) Forms for Flip ⇄ stages:
  | 'bauhaus-arch'
  | 'crescent-cut'
  | 'l-hook'
  | 'flag-banner'
  | 'comma-leaf'
  | 'offset-stairs'
  | 'dot-triad'
  | 'skew-fin';

/**
 * 3-bit Subtractive Vellum Optical Pigment Bitmask:
 * 0 = Archival Cream Matboard (#F6F1E6)
 * 1 = Amber Vellum (#F0B318)
 * 2 = Cobalt Vellum (#1D55CA)
 * 3 = Botanical Emerald (Amber + Cobalt -> #148052)
 * 4 = Vermilion Gouache / Vellum (#E04231)
 * 5 = Persimmon Orange (Vermilion + Amber -> #EE6C1B)
 * 6 = Velvet Plum (Vermilion + Cobalt -> #5E2E87)
 * 7 = Obsidian Ink (All 3 -> #1E1B18)
 */
export type PigmentBit = 0 | 1 | 2 | 4;
export type CompositeSwatchCode = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

/**
 * Material finish of a paper sheet inside the shadowbox:
 * - 'vellum': Translucent colored tracing vellum (blends subtractively with sheets below)
 * - 'card': Thick matte opaque gouache cardstock (covers sheets below + casts crisp depth shadow)
 * - 'cutout': Cream archival matboard cutout sheet (knocks out back to warm cream paper + casts shadow)
 */
export type PaperMaterial = 'vellum' | 'card' | 'cutout';

export type RotationSteps = 0 | 1 | 2 | 3;

export type PaperSheet = {
  id: string;
  shape: CutoutShapeId;
  pigment: PigmentBit; // 0 when material === 'cutout'
  material: PaperMaterial;
  rotation: RotationSteps;
  flipped: boolean;
  /** When true, sheet becomes a full-bleed window mat covering everything EXCEPT the stencil shape! */
  inverted: boolean;
};

export type ShadowboxLevel = {
  id: string;
  mode: PlayMode;
  dayKey: string;
  dayNumber: number;
  stageIndex: number; // 0..5 for daily, 0..17 for studio
  chapterLabel?: string | undefined; // e.g. 'I · Craft', 'II · Aperture', 'III · Master'
  stageName: string;
  subtitle: string;
  catalogCode: string;
  allowFlip: boolean;
  allowInvert: boolean;
  allowColorSwap: boolean;
  parMoves: number;
  targetSheets: PaperSheet[];
  initialSheets: PaperSheet[];
};
