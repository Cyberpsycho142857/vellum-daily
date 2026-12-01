export const DAILY_STAGE_COUNT = 6;
export const STUDIO_SERIES_COUNT = 18;
export const VERIFY_GRID_SIZE = 56;

export type StageTier = 0 | 1 | 2 | 3 | 4 | 5;
export type PlayMode = 'daily' | 'studio' | 'community';

/**
 * 36 museum-grade cut-paper stencil forms (24 Bauhaus/Matisse geometric + 12 figurative Art Stamps).
 * Append-only order preserves 100% backward compatibility for ?box= share codes.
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
  // 8 original strictly chiral forms:
  | 'bauhaus-arch'
  | 'crescent-cut'
  | 'l-hook'
  | 'flag-banner'
  | 'comma-leaf'
  | 'offset-stairs'
  | 'dot-triad'
  | 'skew-fin'
  // 6 expressive modernist abstract-figurative forms (appended for 100% URL compatibility):
  | 'peak-cone'
  | 'horizon-slab'
  | 'arch-bridge'
  | 'twin-peaks'
  | 'sail-wing'
  | 'chalice-stem'
  // 12 expressive figurative Art Stamps for the Community Atelier Composer (indices 24..35):
  | 'stamp-pine'
  | 'stamp-cloud'
  | 'stamp-wave'
  | 'stamp-leaf'
  | 'stamp-cat'
  | 'stamp-bird'
  | 'stamp-fish'
  | 'stamp-fox'
  | 'stamp-torii'
  | 'stamp-house'
  | 'stamp-cup'
  | 'stamp-sailboat';

export type PigmentBit = 0 | 1 | 2 | 4;
export type CompositeSwatchCode = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type PaperMaterial = 'vellum' | 'card' | 'cutout';
export type RotationSteps = 0 | 1 | 2 | 3;

export type PaperSheet = {
  id: string;
  shape: CutoutShapeId;
  /** Optional bespoke illustrated paper-cut layer id (used by curated figurative-abstract works) */
  customLayerId?: string | undefined;
  /** Optional semantic display name for the plate (e.g. "Fox Coat", "Torii Gate", "Monstera Slits") */
  layerLabel?: string | undefined;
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
  stageIndex: number;
  chapterLabel?: string | undefined;
  author?: string | undefined;
  stageName: string;
  subtitle: string;
  /** Optional curatorial movement / gallery note displayed on the solved museum wall plaque */
  curatorNote?: string | undefined;
  /** Optional art movement / exhibition tag (e.g. "After Matisse · Cut-Outs", "Bauhaus Study") */
  artMovement?: string | undefined;
  catalogCode: string;
  allowFlip: boolean;
  allowInvert: boolean;
  allowColorSwap: boolean;
  parMoves: number;
  targetSheets: PaperSheet[];
  initialSheets: PaperSheet[];
};

export type SheetAnimKind = 'rotate' | 'flip' | 'invert' | 'reorder';

export type SheetAnimationCue = {
  pulse: number;
  sheetId: string | null;
  kind: SheetAnimKind;
};
