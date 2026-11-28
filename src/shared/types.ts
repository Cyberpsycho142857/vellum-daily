export const DAILY_STAGE_COUNT = 6;
export const STUDIO_SERIES_COUNT = 18;
export const VERIFY_GRID_SIZE = 56;

export type StageTier = 0 | 1 | 2 | 3 | 4 | 5;
export type PlayMode = 'daily' | 'studio' | 'community';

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

export type PigmentBit = 0 | 1 | 2 | 4;
export type CompositeSwatchCode = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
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
  stageIndex: number;
  chapterLabel?: string | undefined;
  author?: string | undefined;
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

export type SheetAnimKind = 'rotate' | 'flip' | 'invert' | 'reorder';

export type SheetAnimationCue = {
  pulse: number;
  sheetId: string | null;
  kind: SheetAnimKind;
};
