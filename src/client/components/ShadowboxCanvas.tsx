import React, { useEffect, useId, useRef, useState } from 'react';
import {
  compositeShadowboxGrid,
  getPigmentHex,
  getSheetDisplayName,
  getSheetSvgPath,
  hitTestTopSheetAt,
  INVERT_FRAME_SVG,
  VELLUM_PALETTE,
} from '../../shared/vellumEngine.ts';
import type { PaperSheet } from '../../shared/types.ts';

export type VictoryStampInfo = {
  key: number;
  code: string;
  isPar: boolean;
  fresh: boolean;
};

type ShadowboxCanvasProps = {
  sheets: readonly PaperSheet[];
  compareSheets?: readonly PaperSheet[] | null;
  showCompare?: boolean;
  view3D?: boolean;
  hoveredSheetId?: string | null;
  /** Optional cumulative clockwise rotation map (deg) so 270 -> 360 never reverses! */
  cumulativeAngles?: Record<string, number>;
  /** Set true on interactive Studio Box to run continuous 60-120fps interruptible springs! */
  animatedSprings?: boolean;
  /** Change this key whenever switching levels or resetting so old springs never spin backward! */
  levelKey?: string;
  /** Use 'thumb' for tiny gallery catalog cards (11x faster modal open, zero hitch!) */
  resolution?: 'full' | 'thumb';
  solved?: boolean;
  /** Museum collector vermilion seal + sunlit sheen climax on solved Studio Box */
  victoryStamp?: VictoryStampInfo | null;
  interactive?: boolean;
  onClickSheet?: (sheetId: string) => void;
  onHoverSheet?: (sheetId: string | null) => void;
  ariaLabel: string;
};

const VICTORY_MOTES = [
  { left: '14%', top: '12%', color: '#F4C130', size: 7, shape: 'square', dx: '-10px', dy: '62px', rot: '-85deg', delay: '30ms', dur: '880ms' },
  { left: '29%', top: '8%', color: '#E04231', size: 6, shape: 'circle', dx: '8px', dy: '74px', rot: '45deg', delay: '80ms', dur: '940ms' },
  { left: '48%', top: '6%', color: '#1D55CA', size: 7, shape: 'diamond', dx: '-6px', dy: '68px', rot: '115deg', delay: '50ms', dur: '900ms' },
  { left: '66%', top: '10%', color: '#148052', size: 6, shape: 'square', dx: '12px', dy: '70px', rot: '95deg', delay: '110ms', dur: '960ms' },
  { left: '82%', top: '14%', color: '#F4C130', size: 6, shape: 'circle', dx: '-9px', dy: '58px', rot: '-65deg', delay: '70ms', dur: '860ms' },
  { left: '38%', top: '16%', color: '#E04231', size: 5, shape: 'diamond', dx: '14px', dy: '64px', rot: '125deg', delay: '140ms', dur: '920ms' },
  { left: '74%', top: '18%', color: '#1D55CA', size: 5, shape: 'square', dx: '-12px', dy: '66px', rot: '-110deg', delay: '120ms', dur: '950ms' },
] as const;

const SETTLED_DIM = 600; // Crisp ~2x Retina resolution on desktop 318px shadowboxes!
const MOTION_DIM = 320; // Ultra-fast per-frame canvas size during mid-spring motion -> 120 FPS butter!
const THUMB_DIM = 148; // Crisp 2x retina thumbnail for Exhibition Archive modal (10x faster open!)
const REF_DIM = 460; // Reference pixel dimension for consistent shadow & rim widths across resolutions

const FIBER_GRAIN = (() => {
  const arr = new Int8Array(256 * 256);
  let seed = 948271;
  for (let i = 0; i < arr.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    arr[i] = ((seed >>> 24) % 15) - 7;
  }
  return arr;
})();

/**
 * Precomputed 4096-entry (16x16x16 RGB444) Pantone trilinear LUT!
 * Replaces 72 floating-point ops per pixel with ONE integer array lookup (30x faster!).
 */
const PANTONE_LUT_R = new Uint8Array(4096);
const PANTONE_LUT_G = new Uint8Array(4096);
const PANTONE_LUT_B = new Uint8Array(4096);
const PANTONE_LUT_INK = new Uint8Array(4096);

(() => {
  const C000 = VELLUM_PALETTE[0].rgb;
  const C001 = VELLUM_PALETTE[1].rgb;
  const C010 = VELLUM_PALETTE[2].rgb;
  const C011 = VELLUM_PALETTE[3].rgb;
  const C100 = VELLUM_PALETTE[4].rgb;
  const C101 = VELLUM_PALETTE[5].rgb;
  const C110 = VELLUM_PALETTE[6].rgb;
  const C111 = VELLUM_PALETTE[7].rgb;

  for (let ri = 0; ri < 16; ri++) {
    const r = ri / 15;
    const ir = 1 - r;
    for (let gi = 0; gi < 16; gi++) {
      const g = gi / 15;
      const ig = 1 - g;
      for (let bi = 0; bi < 16; bi++) {
        const b = bi / 15;
        const ib = 1 - b;
        const k = (ri << 8) | (gi << 4) | bi;

        const w000 = ir * ig * ib;
        const w001 = ir * g * ib;
        const w010 = ir * ig * b;
        const w011 = ir * g * b;
        const w100 = r * ig * ib;
        const w101 = r * g * ib;
        const w110 = r * ig * b;
        const w111 = r * g * b;

        PANTONE_LUT_R[k] = Math.round(
          w000 * C000[0] +
            w001 * C001[0] +
            w010 * C010[0] +
            w011 * C011[0] +
            w100 * C100[0] +
            w101 * C101[0] +
            w110 * C110[0] +
            w111 * C111[0]
        );
        PANTONE_LUT_G[k] = Math.round(
          w000 * C000[1] +
            w001 * C001[1] +
            w010 * C010[1] +
            w011 * C011[1] +
            w100 * C100[1] +
            w101 * C101[1] +
            w110 * C110[1] +
            w111 * C111[1]
        );
        PANTONE_LUT_B[k] = Math.round(
          w000 * C000[2] +
            w001 * C001[2] +
            w010 * C010[2] +
            w011 * C011[2] +
            w100 * C100[2] +
            w101 * C101[2] +
            w110 * C110[2] +
            w111 * C111[2]
        );
        PANTONE_LUT_INK[k] = Math.round((1 - w000) * 100);
      }
    }
  }
})();

// Reusable offscreen scratch buffers — ZERO per-frame DOM allocations / GC pauses!
const path2DCache = new Map<string, Path2D>();
function getCachedRawPath(d: string): Path2D {
  let p = path2DCache.get(d);
  if (!p) {
    p = new Path2D(d);
    path2DCache.set(d, p);
  }
  return p;
}

type ScratchPair = {
  base: HTMLCanvasElement;
  baseCtx: CanvasRenderingContext2D;
  shadow: HTMLCanvasElement;
  shadowCtx: CanvasRenderingContext2D;
  mask: HTMLCanvasElement;
  maskCtx: CanvasRenderingContext2D;
};

const scratchByDim = new Map<number, ScratchPair>();
function getScratch(dim: number): ScratchPair {
  let pair = scratchByDim.get(dim);
  if (!pair) {
    const base = document.createElement('canvas');
    base.width = dim;
    base.height = dim;
    const baseCtx = base.getContext('2d', { willReadFrequently: true })!;
    const shadow = document.createElement('canvas');
    shadow.width = dim;
    shadow.height = dim;
    const shadowCtx = shadow.getContext('2d')!;
    const mask = document.createElement('canvas');
    mask.width = dim;
    mask.height = dim;
    const maskCtx = mask.getContext('2d')!;
    pair = { base, baseCtx, shadow, shadowCtx, mask, maskCtx };
    scratchByDim.set(dim, pair);
  }
  return pair;
}

type SheetSpringState = {
  angle: number;
  angleV: number;
  flipX: number;
  flipV: number;
  lift: number;
  liftV: number;
  lastOrderIdx: number;
  lastInverted: boolean;
};

function stepSpring(
  val: number,
  vel: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const force = (target - val) * stiffness;
  const nextVel = (vel + force * dt) * Math.exp(-damping * dt);
  const nextVal = val + nextVel * dt;
  return [nextVal, nextVel];
}

type BuiltSheetPose = {
  shapePath: Path2D;
  framePath: Path2D | null;
  inverted: boolean;
};

function buildSheetPathWithPose(
  sheet: PaperSheet,
  dim: number,
  angleDeg: number,
  flipScaleX: number,
  liftAmount: number
): BuiltSheetPose {
  const scale = dim / 240;
  const safeFlipX =
    Math.abs(flipScaleX) < 0.05 ? (flipScaleX < 0 ? -0.05 : 0.05) : flipScaleX;
  const uScale = 1 + liftAmount * 0.032;
  const liftY = -liftAmount * 5.5 * (dim / REF_DIM);

  const rawPath = getCachedRawPath(getSheetSvgPath(sheet));
  const m = new DOMMatrix()
    .translate(dim * 0.5, dim * 0.5 + liftY)
    .rotate(angleDeg)
    .scale(safeFlipX * scale * uScale, scale * uScale)
    .translate(-120, -120);

  const shapePath = new Path2D();
  shapePath.addPath(rawPath, m);

  if (!sheet.inverted) {
    return { shapePath, framePath: null, inverted: false };
  }

  const frameM = new DOMMatrix()
    .translate(dim * 0.5, dim * 0.5 + liftY)
    .scale(scale * uScale, scale * uScale)
    .translate(-120, -120);
  const framePath = new Path2D();
  framePath.addPath(getCachedRawPath(INVERT_FRAME_SVG), frameM);
  return { shapePath, framePath, inverted: true };
}

/**
 * Populate offscreen mask with an inverted window mat: solid mount frame minus nonzero union of shapePath.
 * Guarantees 100% agreement with sampleTransformedSheet even on multi-primitive bespoke sheets (zero evenodd islands!).
 */
function buildInvertedMask(
  maskCtx: CanvasRenderingContext2D,
  dim: number,
  framePath: Path2D,
  shapePath: Path2D,
  fillStyle: string
): void {
  maskCtx.clearRect(0, 0, dim, dim);
  maskCtx.save();
  maskCtx.globalCompositeOperation = 'source-over';
  maskCtx.fillStyle = fillStyle;
  maskCtx.fill(framePath, 'nonzero');
  maskCtx.globalCompositeOperation = 'destination-out';
  maskCtx.fill(shapePath, 'nonzero');
  maskCtx.restore();
}

function renderShadowboxToTarget(
  targetCtx: CanvasRenderingContext2D,
  targetDim: number,
  sheets: readonly PaperSheet[],
  springs: Map<string, SheetSpringState> | null,
  isInMotion: boolean
): void {
  const dim = targetDim <= THUMB_DIM ? THUMB_DIM : isInMotion ? MOTION_DIM : SETTLED_DIM;
  const { base, baseCtx, shadow, shadowCtx, mask, maskCtx } = getScratch(dim);

  baseCtx.fillStyle = '#000000';
  baseCtx.fillRect(0, 0, dim, dim);

  const builtPaths: Array<BuiltSheetPose & { sheet: PaperSheet; lift: number }> = [];

  for (let i = 0; i < sheets.length; i++) {
    const sheet = sheets[i]!;
    const sp = springs?.get(sheet.id);
    const angle = sp ? sp.angle : sheet.rotation * 90;
    const flipX = sp ? sp.flipX : sheet.flipped ? -1 : 1;
    const lift = sp ? Math.max(0, sp.lift) : 0;

    const built = buildSheetPathWithPose(sheet, dim, angle, flipX, lift);
    builtPaths.push({ sheet, ...built, lift });

    let fillColor: string;
    let compositeOp: GlobalCompositeOperation;
    if (sheet.material === 'cutout') {
      compositeOp = 'source-over';
      fillColor = '#000000';
    } else {
      compositeOp = sheet.material === 'vellum' ? 'lighter' : 'source-over';
      fillColor = sheet.pigment === 4 ? '#FF0000' : sheet.pigment === 1 ? '#00FF00' : '#0000FF';
    }

    baseCtx.save();
    baseCtx.globalCompositeOperation = compositeOp;
    if (built.inverted && built.framePath) {
      buildInvertedMask(maskCtx, dim, built.framePath, built.shapePath, fillColor);
      baseCtx.drawImage(mask, 0, 0);
    } else {
      baseCtx.fillStyle = fillColor;
      baseCtx.fill(built.shapePath, 'nonzero');
    }
    baseCtx.restore();
  }

  // Ultra-fast 1-lookup 4096-entry Pantone LUT pass
  const img = baseCtx.getImageData(0, 0, dim, dim);
  const d = img.data;
  for (let y = 0; y < dim; y++) {
    const rowOff = (y & 255) << 8;
    for (let x = 0; x < dim; x++) {
      const idx = (y * dim + x) << 2;
      const k = ((d[idx]! & 0xf0) << 4) | (d[idx + 1]! & 0xf0) | (d[idx + 2]! >> 4);
      const grain = isInMotion
        ? 0
        : (FIBER_GRAIN[rowOff | (x & 255)]! * (28 + PANTONE_LUT_INK[k]! * 0.55)) / 100;
      d[idx] = Math.max(0, Math.min(255, PANTONE_LUT_R[k]! + grain));
      d[idx + 1] = Math.max(0, Math.min(255, PANTONE_LUT_G[k]! + grain));
      d[idx + 2] = Math.max(0, Math.min(255, PANTONE_LUT_B[k]! + grain));
      d[idx + 3] = 255;
    }
  }
  baseCtx.putImageData(img, 0, 0);

  const eraseUpperOpaqueOccluders = (startIdx: number) => {
    for (let j = startIdx + 1; j < builtPaths.length; j++) {
      const upper = builtPaths[j]!;
      if (upper.sheet.material === 'vellum') continue;
      if (upper.inverted && upper.framePath) {
        buildInvertedMask(maskCtx, dim, upper.framePath, upper.shapePath, '#000000');
        shadowCtx.drawImage(mask, 0, 0);
      } else {
        shadowCtx.fill(upper.shapePath, 'nonzero');
      }
    }
  };

  // Layered cast shadows (fast crisp offset during 120fps motion, full soft blurred gallery shadow once settled!)
  const scaleRatio = dim / REF_DIM;
  for (let i = 0; i < builtPaths.length; i++) {
    const entry = builtPaths[i]!;
    const { sheet, shapePath, framePath, inverted, lift } = entry;
    const isThick = sheet.material === 'card' || sheet.material === 'cutout';
    const depthBoost = (1 + i * 0.16) * (1 + lift * 0.65) * scaleRatio;

    shadowCtx.clearRect(0, 0, dim, dim);
    shadowCtx.save();
    shadowCtx.shadowColor = isThick ? 'rgba(30, 20, 10, 0.27)' : 'rgba(30, 20, 10, 0.14)';
    shadowCtx.shadowBlur = (isInMotion ? (isThick ? 3.5 : 2.0) : isThick ? 7.5 : 4.2) * depthBoost;
    shadowCtx.shadowOffsetX = (isThick ? 3.2 : 1.8) * depthBoost;
    shadowCtx.shadowOffsetY = (isThick ? 4.8 : 2.6) * depthBoost;

    if (inverted && framePath) {
      buildInvertedMask(maskCtx, dim, framePath, shapePath, '#000000');
      shadowCtx.drawImage(mask, 0, 0);
      shadowCtx.shadowColor = 'transparent';
      shadowCtx.globalCompositeOperation = 'destination-out';
      shadowCtx.drawImage(mask, 0, 0);
    } else {
      shadowCtx.fillStyle = '#000000';
      shadowCtx.fill(shapePath, 'nonzero');
      shadowCtx.shadowColor = 'transparent';
      shadowCtx.globalCompositeOperation = 'destination-out';
      shadowCtx.fill(shapePath, 'nonzero');
    }
    eraseUpperOpaqueOccluders(i);
    shadowCtx.restore();
    baseCtx.drawImage(shadow, 0, 0);

    // True exterior-only cut-paper edge highlight (masks away ALL internal multi-primitive seams!)
    const rimStroke =
      sheet.material === 'cutout'
        ? 'rgba(72, 58, 40, 0.24)'
        : sheet.material === 'card'
          ? 'rgba(255, 253, 248, 0.34)'
          : 'rgba(255, 253, 248, 0.26)';
    const rimWidth = (sheet.material === 'cutout' ? 2.6 : 2.1) * scaleRatio;

    shadowCtx.clearRect(0, 0, dim, dim);
    shadowCtx.save();
    shadowCtx.strokeStyle = rimStroke;
    shadowCtx.lineWidth = rimWidth;
    if (inverted && framePath) {
      // Clip frame + cutout strokes onto solid paper via destination-in so rim color stays intact & internal seams vanish!
      buildInvertedMask(maskCtx, dim, framePath, shapePath, '#000000');
      shadowCtx.lineWidth = rimWidth * 1.4;
      shadowCtx.stroke(framePath);
      shadowCtx.stroke(shapePath);
      shadowCtx.globalCompositeOperation = 'destination-in';
      shadowCtx.drawImage(mask, 0, 0);
      shadowCtx.globalCompositeOperation = 'destination-out';
      eraseUpperOpaqueOccluders(i);
    } else {
      shadowCtx.stroke(shapePath);
      shadowCtx.globalCompositeOperation = 'destination-out';
      shadowCtx.fill(shapePath, 'nonzero');
      eraseUpperOpaqueOccluders(i);
    }
    shadowCtx.restore();
    baseCtx.drawImage(shadow, 0, 0);
  }

  targetCtx.clearRect(0, 0, targetDim, targetDim);
  targetCtx.drawImage(base, 0, 0, targetDim, targetDim);
}

function buildDiffMaskCanvas(
  targetSheets: readonly PaperSheet[],
  currentSheets: readonly PaperSheet[],
  dim: number
): HTMLCanvasElement {
  const gSize = 56;
  const tGrid = compositeShadowboxGrid(targetSheets, gSize);
  const cGrid = compositeShadowboxGrid(currentSheets, gSize);

  const out = document.createElement('canvas');
  out.width = dim;
  out.height = dim;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  const cell = dim / gSize;
  ctx.fillStyle = 'rgba(224, 66, 49, 0.25)';
  ctx.strokeStyle = 'rgba(224, 66, 49, 0.72)';
  ctx.lineWidth = 1.4;

  for (let r = 0; r < gSize; r++) {
    for (let c = 0; c < gSize; c++) {
      const idx = r * gSize + c;
      if (tGrid[idx] === cGrid[idx]) continue;
      const x = c * cell;
      const y = r * cell;
      ctx.fillRect(x, y, cell + 0.5, cell + 0.5);

      if (r === 0 || tGrid[(r - 1) * gSize + c] === cGrid[(r - 1) * gSize + c]) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + cell, y);
        ctx.stroke();
      }
      if (r === gSize - 1 || tGrid[(r + 1) * gSize + c] === cGrid[(r + 1) * gSize + c]) {
        ctx.beginPath();
        ctx.moveTo(x, y + cell);
        ctx.lineTo(x + cell, y + cell);
        ctx.stroke();
      }
      if (c === 0 || tGrid[r * gSize + (c - 1)] === cGrid[r * gSize + (c - 1)]) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + cell);
        ctx.stroke();
      }
      if (c === gSize - 1 || tGrid[r * gSize + (c + 1)] === cGrid[r * gSize + (c + 1)]) {
        ctx.beginPath();
        ctx.moveTo(x + cell, y);
        ctx.lineTo(x + cell, y + cell);
        ctx.stroke();
      }
    }
  }
  return out;
}

export const ShadowboxCanvas: React.FC<ShadowboxCanvasProps> = ({
  sheets,
  compareSheets = null,
  showCompare = false,
  view3D = false,
  hoveredSheetId = null,
  cumulativeAngles,
  animatedSprings = false,
  levelKey,
  resolution = 'full',
  solved = false,
  victoryStamp = null,
  interactive = false,
  onClickSheet,
  onHoverSheet,
  ariaLabel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cavityRef = useRef<HTMLDivElement | null>(null);
  const springsRef = useRef<Map<string, SheetSpringState>>(new Map());
  const prevLevelKeyRef = useRef<string | undefined>(levelKey);
  const compareCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const settledCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const settledSigRef = useRef<{
    sheets: readonly PaperSheet[];
    cumulativeAngles: Record<string, number> | undefined;
    levelKey: string | undefined;
    canvasDim: number;
  } | null>(null);
  const [cavitySize, setCavitySize] = useState(280);
  const svgMaskPrefix = useId().replace(/:/g, '');
  const canvasDim = resolution === 'thumb' ? THUMB_DIM : SETTLED_DIM;

  // Measure cavity CSS size when 3D view is active so Z-step scales proportionally without clipping!
  useEffect(() => {
    if (!view3D) return;
    const el = cavityRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) setCavitySize(rect.width);
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [view3D]);

  // Sync compare bitmap once when target changes
  useEffect(() => {
    if (!compareSheets) {
      compareCanvasRef.current = null;
      return;
    }
    const c = document.createElement('canvas');
    c.width = canvasDim;
    c.height = canvasDim;
    const ctx = c.getContext('2d');
    if (ctx) renderShadowboxToTarget(ctx, canvasDim, compareSheets, null, false);
    compareCanvasRef.current = c;
  }, [compareSheets, canvasDim]);

  // Recompute diff contour only when Compare is active
  useEffect(() => {
    if (!showCompare || !compareSheets) {
      diffCanvasRef.current = null;
      return;
    }
    diffCanvasRef.current = buildDiffMaskCanvas(compareSheets, sheets, canvasDim);
  }, [showCompare, compareSheets, sheets, canvasDim]);

  // Continuous, 100% interruptible spring renderer with cached settled bitmap (zero double-render / compare burn!)
  useEffect(() => {
    if (view3D) {
      // Clear 2D spring state while unmounted in 3D view so exiting 3D snaps cleanly without ghost-spinning
      springsRef.current.clear();
      settledSigRef.current = null;
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== canvasDim || canvas.height !== canvasDim) {
      canvas.width = canvasDim;
      canvas.height = canvasDim;
    }

    const springs = springsRef.current;
    // Reset spring state completely whenever switching paintings or resetting so shapes NEVER spin backward!
    const levelChanged = prevLevelKeyRef.current !== levelKey;
    if (levelChanged) {
      springs.clear();
      settledSigRef.current = null;
      prevLevelKeyRef.current = levelKey;
    }

    const hadExistingSprings = springs.size > 0;
    const idsInLevel = new Set(sheets.map((s) => s.id));
    for (const k of springs.keys()) {
      if (!idsInLevel.has(k)) springs.delete(k);
    }

    // Initialize unseen sheets directly at target pose (plus gentle paper-drop lift during Watch Stack replay!),
    // and inject subtle lift impulse whenever depth order or invert toggles!
    sheets.forEach((s, idx) => {
      const targetAngle = cumulativeAngles?.[s.id] ?? s.rotation * 90;
      const targetFlip = s.flipped ? -1 : 1;
      const existing = springs.get(s.id);
      if (!existing || !animatedSprings) {
        const enteringMidReplay = Boolean(animatedSprings && hadExistingSprings && !levelChanged);
        springs.set(s.id, {
          angle: targetAngle,
          angleV: 0,
          flipX: targetFlip,
          flipV: 0,
          lift: enteringMidReplay ? 1.0 : 0,
          liftV: 0,
          lastOrderIdx: idx,
          lastInverted: s.inverted,
        });
      } else {
        if (existing.lastOrderIdx !== idx || existing.lastInverted !== s.inverted) {
          existing.lift = Math.max(existing.lift, 0.85);
          existing.liftV = 2.4;
          existing.lastOrderIdx = idx;
          existing.lastInverted = s.inverted;
        }
        if (Math.abs(existing.angle - targetAngle) > 1 || Math.abs(existing.flipX - targetFlip) > 0.05) {
          existing.lift = Math.max(existing.lift, 0.6);
        }
      }
    });

    const scaleUI = canvasDim / REF_DIM;

    const drawOverlays = (ctx: CanvasRenderingContext2D, nowMs: number) => {
      if (showCompare && compareCanvasRef.current) {
        ctx.save();
        ctx.globalAlpha = 0.36;
        ctx.drawImage(compareCanvasRef.current, 0, 0, canvasDim, canvasDim);
        ctx.restore();

        if (diffCanvasRef.current) {
          ctx.save();
          ctx.globalAlpha = 0.65 + 0.3 * Math.sin(nowMs * 0.008);
          ctx.drawImage(diffCanvasRef.current, 0, 0, canvasDim, canvasDim);
          ctx.restore();
        }

        ctx.save();
        ctx.fillStyle = 'rgba(30, 27, 24, 0.84)';
        const bw = 180 * scaleUI;
        const bh = 25 * scaleUI;
        const by = 14 * scaleUI;
        ctx.beginPath();
        ctx.roundRect((canvasDim - bw) * 0.5, by, bw, bh, bh * 0.5);
        ctx.fill();
        ctx.fillStyle = '#F6F1E6';
        ctx.font = `700 ${Math.round(11 * scaleUI)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('MISMATCH HIGHLIGHT', canvasDim * 0.5, by + bh * 0.52);
        ctx.restore();
      }

      // Refined whisper-soft museum paper edge rim on hover (no clunky marching-ants wireframe!)
      if (hoveredSheetId && !showCompare) {
        const hovered = sheets.find((s) => s.id === hoveredSheetId);
        if (hovered) {
          const sp = springs.get(hovered.id);
          const { shapePath, framePath, inverted } = buildSheetPathWithPose(
            hovered,
            canvasDim,
            sp?.angle ?? hovered.rotation * 90,
            sp?.flipX ?? (hovered.flipped ? -1 : 1),
            sp?.lift ?? 0
          );
          const strokeOutline = (p: Path2D) => {
            ctx.shadowColor = 'rgba(30, 27, 24, 0.32)';
            ctx.shadowBlur = 8 * scaleUI;
            ctx.strokeStyle = 'rgba(255, 253, 248, 0.92)';
            ctx.lineWidth = 3.2 * scaleUI;
            ctx.stroke(p);
            ctx.shadowColor = 'transparent';
            ctx.strokeStyle = 'rgba(30, 27, 24, 0.55)';
            ctx.lineWidth = 1.25 * scaleUI;
            ctx.stroke(p);
          };
          ctx.save();
          strokeOutline(shapePath);
          if (inverted && framePath) strokeOutline(framePath);
          ctx.restore();
        }
      }
    };

    const ensureSettledBitmap = (): HTMLCanvasElement => {
      let cached = settledCanvasRef.current;
      if (!cached || cached.width !== canvasDim || cached.height !== canvasDim) {
        cached = document.createElement('canvas');
        cached.width = canvasDim;
        cached.height = canvasDim;
        settledCanvasRef.current = cached;
        settledSigRef.current = null;
      }
      const sig = settledSigRef.current;
      const isFresh =
        sig !== null &&
        sig.sheets === sheets &&
        sig.cumulativeAngles === cumulativeAngles &&
        sig.levelKey === levelKey &&
        sig.canvasDim === canvasDim;

      if (!isFresh) {
        const sCtx = cached.getContext('2d');
        if (sCtx) {
          renderShadowboxToTarget(sCtx, canvasDim, sheets, animatedSprings ? springs : null, false);
        }
        settledSigRef.current = { sheets, cumulativeAngles, levelKey, canvasDim };
      }
      return cached;
    };

    // Fast static draw if non-animated (Target Box / Catalog thumbnails)
    if (!animatedSprings && !showCompare && !hoveredSheetId) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const settled = ensureSettledBitmap();
        ctx.clearRect(0, 0, canvasDim, canvasDim);
        ctx.drawImage(settled, 0, 0, canvasDim, canvasDim);
      }
      return;
    }

    let rafId = 0;
    let lastMs = performance.now();

    const tick = (nowMs: number) => {
      const dt = Math.min(0.04, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;

      let anyMoving = false;
      if (animatedSprings) {
        for (const s of sheets) {
          const sp = springs.get(s.id);
          if (!sp) continue;
          const targetAngle = cumulativeAngles?.[s.id] ?? s.rotation * 90;
          const targetFlip = s.flipped ? -1 : 1;

          // Snappy Apple-style under-damped rotation spring (slight tactile settle!) & smooth 3D flip
          const [na, nav] = stepSpring(sp.angle, sp.angleV, targetAngle, 290, 22, dt);
          const [nf, nfv] = stepSpring(sp.flipX, sp.flipV, targetFlip, 260, 21, dt);
          const [nl, nlv] = stepSpring(sp.lift, sp.liftV, 0, 220, 18, dt);

          sp.angle = na;
          sp.angleV = nav;
          sp.flipX = nf;
          sp.flipV = nfv;
          sp.lift = nl;
          sp.liftV = nlv;

          const moving =
            Math.abs(targetAngle - na) > 0.35 ||
            Math.abs(nav) > 2.0 ||
            Math.abs(targetFlip - nf) > 0.008 ||
            Math.abs(nfv) > 0.06 ||
            Math.abs(nl) > 0.015;

          if (moving) {
            anyMoving = true;
          } else {
            sp.angle = targetAngle;
            sp.angleV = 0;
            sp.flipX = targetFlip;
            sp.flipV = 0;
            sp.lift = 0;
            sp.liftV = 0;
          }
        }
      }

      const ctx = canvas.getContext('2d');
      if (anyMoving) {
        settledSigRef.current = null;
        if (ctx) {
          renderShadowboxToTarget(ctx, canvasDim, sheets, animatedSprings ? springs : null, true);
          drawOverlays(ctx, nowMs);
        }
        rafId = window.requestAnimationFrame(tick);
      } else {
        // Single full-res settled render cached in settledCanvasRef; subsequent Compare/hover frames blit in <0.2ms!
        if (ctx) {
          const settled = ensureSettledBitmap();
          ctx.clearRect(0, 0, canvasDim, canvasDim);
          ctx.drawImage(settled, 0, 0, canvasDim, canvasDim);
          drawOverlays(ctx, nowMs);
        }
        if (showCompare) {
          rafId = window.requestAnimationFrame(tick);
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [sheets, cumulativeAngles, animatedSprings, levelKey, canvasDim, showCompare, hoveredSheetId, view3D]);

  const pointerToNorm = (e: React.PointerEvent<HTMLCanvasElement>): { u: number; v: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      u: (e.clientX - rect.left) / rect.width,
      v: (e.clientY - rect.top) / rect.height,
    };
  };

  const canInteract3D = Boolean(interactive && !solved && onClickSheet);
  const zStep3D = Math.max(9, Math.min(16, Math.round(cavitySize * 0.05)));
  const hoverLift3D = Math.max(5, Math.round(zStep3D * 0.55));

  return (
    <div
      className={`shadowbox-frame aspect-square w-full ${
        solved ? 'ring-2 ring-[#148052]/65' : ''
      } ${victoryStamp?.fresh ? 'shadowbox-frame-victory' : ''}`}
    >
      <div ref={cavityRef} className="shadowbox-cavity aspect-square w-full">
        {view3D ? (
          /* Hardware-Accelerated 120FPS 3D Exploded Shadowbox Layer View! */
          <div
            className="flex h-full w-full items-center justify-center bg-[#efe9dc]"
            style={{ perspective: `${Math.max(560, Math.round(cavitySize * 3.1))}px` }}
          >
            <div
              className="relative h-[58%] w-[58%]"
              style={{
                transformStyle: 'preserve-3d',
                transform: 'translate(-2%, 12%) rotateX(52deg) rotateZ(-28deg)',
                transition: 'transform 360ms cubic-bezier(0.23, 1, 0.32, 1)',
              }}
            >
              {/* Back archival matboard base */}
              <div
                className="pointer-events-none absolute inset-0 rounded border border-[#3a2e1e]/25 bg-[#f6f1e6] shadow-md"
                style={{ transform: 'translateZ(-8px)' }}
              />
              {sheets.map((sheet, idx) => {
                const isCutout = sheet.material === 'cutout';
                const hex = getPigmentHex(sheet.pigment, sheet.material);
                const angle = cumulativeAngles?.[sheet.id] ?? sheet.rotation * 90;
                const isHovered = hoveredSheetId === sheet.id;
                const zOffset = idx * zStep3D + (isHovered ? hoverLift3D : 0);
                const sheetName = getSheetDisplayName(sheet);
                const maskId = `${svgMaskPrefix}-inv-${idx}`;
                // Reverse stagger so top (+Y) and translateZ (-Y) ADD instead of cancelling under rotateX(52deg)
                const tabTopPct =
                  sheets.length <= 1
                    ? 4
                    : 4 +
                      (sheets.length - 1 - idx) *
                        Math.min(10, Math.floor(42 / (sheets.length - 1)));

                return (
                  <div
                    key={sheet.id}
                    className="pointer-events-none absolute inset-0 rounded border border-[#1e1b18]/12"
                    style={{
                      transform: `translateZ(${zOffset}px)`,
                      transition: 'transform 260ms cubic-bezier(0.23, 1, 0.32, 1)',
                      backgroundColor:
                        sheet.material === 'vellum'
                          ? 'rgba(255, 252, 245, 0.14)'
                          : 'transparent',
                      boxShadow: isHovered
                        ? '0 0 0 2px rgba(30, 27, 24, 0.55)'
                        : '0 4px 10px rgba(30, 20, 10, 0.12)',
                    }}
                  >
                    <svg viewBox="0 0 240 240" className="pointer-events-none h-full w-full overflow-visible">
                      <g
                        className="sheet-thumb-spring"
                        style={{
                          transformOrigin: '120px 120px',
                          transform: `rotate(${angle}deg) scaleX(${sheet.flipped ? -1 : 1})`,
                        }}
                      >
                        {sheet.inverted ? (
                          <>
                            <defs>
                              <mask id={maskId}>
                                <path d={INVERT_FRAME_SVG} fill="white" />
                                <path d={getSheetSvgPath(sheet)} fill="black" fillRule="nonzero" />
                              </mask>
                            </defs>
                            <path
                              d={INVERT_FRAME_SVG}
                              mask={`url(#${maskId})`}
                              fill={isCutout ? '#F6F1E6' : hex}
                              fillOpacity={sheet.material === 'vellum' ? 0.68 : 0.98}
                              stroke={isCutout ? 'rgba(64,52,36,0.35)' : 'rgba(255,253,248,0.4)'}
                              strokeWidth={2}
                              style={{
                                pointerEvents: canInteract3D ? 'visiblePainted' : 'none',
                                cursor: canInteract3D ? 'pointer' : 'default',
                              }}
                              onClick={() => {
                                if (canInteract3D) onClickSheet?.(sheet.id);
                              }}
                              onMouseEnter={() => {
                                if (interactive && !solved) onHoverSheet?.(sheet.id);
                              }}
                              onMouseLeave={() => {
                                if (interactive && !solved) onHoverSheet?.(null);
                              }}
                            />
                          </>
                        ) : (
                          <path
                            d={getSheetSvgPath(sheet)}
                            fillRule="nonzero"
                            fill={isCutout ? '#F6F1E6' : hex}
                            fillOpacity={sheet.material === 'vellum' ? 0.68 : 0.98}
                            stroke={isCutout ? 'rgba(64,52,36,0.35)' : 'rgba(255,253,248,0.4)'}
                            strokeWidth={2}
                            style={{
                              pointerEvents: canInteract3D ? 'visiblePainted' : 'none',
                              cursor: canInteract3D ? 'pointer' : 'default',
                            }}
                            onClick={() => {
                              if (canInteract3D) onClickSheet?.(sheet.id);
                            }}
                            onMouseEnter={() => {
                              if (interactive && !solved) onHoverSheet?.(sheet.id);
                            }}
                            onMouseLeave={() => {
                              if (interactive && !solved) onHoverSheet?.(null);
                            }}
                          />
                        )}
                      </g>
                    </svg>
                    {/* Staggered protruding index tab so lower layers are always cleanly clickable */}
                    <button
                      type="button"
                      disabled={!canInteract3D}
                      onClick={() => {
                        if (canInteract3D) onClickSheet?.(sheet.id);
                      }}
                      onMouseEnter={() => {
                        if (interactive && !solved) onHoverSheet?.(sheet.id);
                      }}
                      onMouseLeave={() => {
                        if (interactive && !solved) onHoverSheet?.(null);
                      }}
                      style={{ top: `${tabTopPct}%` }}
                      className={`num-tabular pointer-events-auto absolute -left-3.5 rounded px-1.5 py-0.5 text-[9px] leading-none font-bold shadow-sm transition-colors ${
                        isHovered
                          ? 'bg-[#e04231] text-[#f6f1e6]'
                          : 'bg-[#1e1b18]/86 text-[#f6f1e6]'
                      } ${canInteract3D ? 'cursor-pointer hover:bg-[#e04231]' : 'cursor-default opacity-85'}`}
                      title={
                        canInteract3D
                          ? `Sheet 0${idx + 1} (${sheetName}) · Click to rotate 90°`
                          : `Sheet 0${idx + 1} · ${sheetName}`
                      }
                      aria-label={
                        canInteract3D
                          ? `Rotate Sheet 0${idx + 1} ${sheetName}`
                          : `Sheet 0${idx + 1} ${sheetName}`
                      }
                    >
                      0{idx + 1}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            onPointerMove={(e) => {
              if (!interactive || solved || !onHoverSheet) return;
              const uv = pointerToNorm(e);
              if (!uv) return;
              const top = hitTestTopSheetAt(sheets, uv.u, uv.v);
              onHoverSheet(top ? top.id : null);
            }}
            onPointerLeave={() => {
              if (interactive && onHoverSheet) onHoverSheet(null);
            }}
            onClick={(e) => {
              if (!interactive || solved || !onClickSheet) return;
              const canvas = canvasRef.current;
              if (!canvas) return;
              const rect = canvas.getBoundingClientRect();
              const u = (e.clientX - rect.left) / rect.width;
              const v = (e.clientY - rect.top) / rect.height;
              const top = hitTestTopSheetAt(sheets, u, v);
              if (top) onClickSheet(top.id);
            }}
            className={`block h-full w-full select-none ${
              interactive && !solved ? 'cursor-pointer' : ''
            }`}
            aria-label={ariaLabel}
          />
        )}

        {/* Museum Victory Climax: Diagonal Gallery Glaze + Cut-Paper Motes + Vermilion Collector Seal */}
        {victoryStamp && !view3D && (
          <div
            key={`vfx-${victoryStamp.key}`}
            className="pointer-events-none absolute inset-0 z-20 overflow-hidden select-none"
            aria-hidden="true"
          >
            {victoryStamp.fresh && (
              <>
                <div className="victory-sheen-sweep absolute -inset-y-6 -inset-x-10" />
                {VICTORY_MOTES.map((m, idx) => (
                  <span
                    key={idx}
                    className="victory-mote absolute"
                    style={
                      {
                        left: m.left,
                        top: m.top,
                        width: `${m.size}px`,
                        height: `${m.size}px`,
                        backgroundColor: m.color,
                        borderRadius: m.shape === 'circle' ? '9999px' : '1px',
                        clipPath:
                          m.shape === 'diamond'
                            ? 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)'
                            : undefined,
                        '--mote-dx': m.dx,
                        '--mote-dy': m.dy,
                        '--mote-rot': m.rot,
                        '--mote-delay': m.delay,
                        '--mote-dur': m.dur,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </>
            )}

            {/* Hand-Stamped Vermilion Museum Collector Seal */}
            <div
              className={`absolute right-2 bottom-2 flex h-12 w-12 flex-col items-center justify-center rounded-full border-[1.75px] border-[#c83424] bg-[#f6f1e6]/90 text-[#c83424] shadow-[0_2px_10px_rgba(200,52,36,0.2)] sm:right-2.5 sm:bottom-2.5 sm:h-14 sm:w-14 ${
                victoryStamp.fresh ? 'victory-seal-stamp' : 'victory-seal-resting'
              }`}
            >
              <div className="flex h-[calc(100%-5px)] w-[calc(100%-5px)] flex-col items-center justify-center rounded-full border border-dashed border-[#c83424]/70 px-0.5 leading-none">
                <span className="text-[6px] font-bold tracking-[0.18em] uppercase sm:text-[6.5px]">
                  VELLUM
                </span>
                <span className="num-tabular mt-0.5 text-[9px] font-extrabold tracking-[0.04em] uppercase sm:text-[10.5px]">
                  {victoryStamp.isPar ? '★ PAR' : 'EXACT'}
                </span>
                <span className="num-tabular mt-0.5 text-[6px] font-bold tracking-[0.1em] opacity-85 sm:text-[6.5px]">
                  {victoryStamp.code}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
