import React, { useEffect, useRef } from 'react';
import {
  compositeShadowboxGrid,
  getCutoutSvgPath,
  INVERT_FRAME_SVG,
  VELLUM_PALETTE,
} from '../../shared/vellumEngine.ts';
import type { PaperSheet } from '../../shared/types.ts';

type ShadowboxCanvasProps = {
  sheets: readonly PaperSheet[];
  /** Optional target sheets for Compare overlay + exact mismatch highlight! */
  compareSheets?: readonly PaperSheet[] | null;
  showCompare?: boolean;
  /** Optional hovered sheet ID to draw a delicate dashed locator outline on Studio Box */
  hoveredSheetId?: string | null;
  /** Incrementing pulse counter animates the freshly changed sheet sliding softly into the shadowbox */
  slidePulse?: number;
  lastChangedSheetId?: string | null;
  solved?: boolean;
  ariaLabel: string;
};

const RENDER_DIM = 480;

// Fine archival cotton/vellum fiber grain lookup (256x256 deterministic)
const FIBER_GRAIN = (() => {
  const arr = new Int8Array(256 * 256);
  let seed = 948271;
  for (let i = 0; i < arr.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    arr[i] = ((seed >>> 24) % 17) - 8;
  }
  return arr;
})();

const C000 = VELLUM_PALETTE[0].rgb;
const C001 = VELLUM_PALETTE[1].rgb;
const C010 = VELLUM_PALETTE[2].rgb;
const C011 = VELLUM_PALETTE[3].rgb;
const C100 = VELLUM_PALETTE[4].rgb;
const C101 = VELLUM_PALETTE[5].rgb;
const C110 = VELLUM_PALETTE[6].rgb;
const C111 = VELLUM_PALETTE[7].rgb;

/**
 * Build a Path2D for a single sheet in `0..dim` pixel coordinates (with exact transform + evenodd invert support).
 */
function buildTransformedSheetPath(
  ctx: CanvasRenderingContext2D,
  sheet: PaperSheet,
  dim: number,
  extraOffsetX = 0,
  extraOffsetY = 0
): { path: Path2D; fillRule: CanvasFillRule } {
  const scale = dim / 240;
  const rawD = getCutoutSvgPath(sheet.shape);

  // Apply transform on canvas state to create a world-space Path2D via DOMMatrix!
  const m = new DOMMatrix()
    .translate(dim * 0.5 + extraOffsetX, dim * 0.5 + extraOffsetY)
    .rotate(sheet.rotation * 90)
    .scale(sheet.flipped ? -scale : scale, scale)
    .translate(-120, -120);

  const shapePath = new Path2D();
  shapePath.addPath(new Path2D(rawD), m);

  if (!sheet.inverted) {
    return { path: shapePath, fillRule: 'nonzero' };
  }

  // Inverted Window Mat: outer inner-cavity mount [14.4..225.6] minus the transformed stencil shape!
  const frameM = new DOMMatrix().translate(extraOffsetX, extraOffsetY).scale(scale, scale);
  const combined = new Path2D();
  combined.addPath(new Path2D(INVERT_FRAME_SVG), frameM);
  combined.addPath(shapePath);
  void ctx;
  return { path: combined, fillRule: 'evenodd' };
}

/**
 * Render an authentic Matisse/Bauhaus layered Vellum & Cardstock Shadowbox bitmap:
 * Pass 1: Exact 3-channel subtractive trilinear Pantone LUT + subtle cotton/vellum fiber grain.
 * Pass 2: Crisp physical directional cast shadows + cut-paper edge bevel highlights between sheets!
 */
function renderShadowboxBitmap(
  sheets: readonly PaperSheet[],
  dim: number,
  animSheetId: string | null = null,
  animShiftX = 0,
  animShiftY = 0
): HTMLCanvasElement {
  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = dim;
  baseCanvas.height = dim;
  const ctx = baseCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return baseCanvas;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, dim, dim);

  const builtPaths: Array<{ sheet: PaperSheet; path: Path2D; fillRule: CanvasFillRule }> = [];

  for (let i = 0; i < sheets.length; i++) {
    const sheet = sheets[i]!;
    const ox = sheet.id === animSheetId ? animShiftX : 0;
    const oy = sheet.id === animSheetId ? animShiftY : 0;
    const built = buildTransformedSheetPath(ctx, sheet, dim, ox, oy);
    builtPaths.push({ sheet, ...built });

    ctx.save();
    if (sheet.material === 'cutout') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#000000';
    } else {
      ctx.globalCompositeOperation = sheet.material === 'vellum' ? 'lighter' : 'source-over';
      if (sheet.pigment === 4) ctx.fillStyle = '#FF0000';
      else if (sheet.pigment === 1) ctx.fillStyle = '#00FF00';
      else ctx.fillStyle = '#0000FF';
    }
    ctx.fill(built.path, built.fillRule);
    ctx.restore();
  }

  // Pass 1: Trilinear Pantone LUT + delicate frosted vellum & cotton paper grain
  const img = ctx.getImageData(0, 0, dim, dim);
  const d = img.data;
  for (let y = 0; y < dim; y++) {
    const rowOff = (y & 255) << 8;
    for (let x = 0; x < dim; x++) {
      const idx = (y * dim + x) << 2;
      const r = d[idx]! / 255;
      const g = d[idx + 1]! / 255;
      const b = d[idx + 2]! / 255;
      const ir = 1 - r;
      const ig = 1 - g;
      const ib = 1 - b;

      const w000 = ir * ig * ib;
      const w001 = ir * g * ib;
      const w010 = ir * ig * b;
      const w011 = ir * g * b;
      const w100 = r * ig * ib;
      const w101 = r * g * ib;
      const w110 = r * ig * b;
      const w111 = r * g * b;

      const outR =
        w000 * C000[0] +
        w001 * C001[0] +
        w010 * C010[0] +
        w011 * C011[0] +
        w100 * C100[0] +
        w101 * C101[0] +
        w110 * C110[0] +
        w111 * C111[0];
      const outG =
        w000 * C000[1] +
        w001 * C001[1] +
        w010 * C010[1] +
        w011 * C011[1] +
        w100 * C100[1] +
        w101 * C101[1] +
        w110 * C110[1] +
        w111 * C111[1];
      const outB =
        w000 * C000[2] +
        w001 * C001[2] +
        w010 * C010[2] +
        w011 * C011[2] +
        w100 * C100[2] +
        w101 * C101[2] +
        w110 * C110[2] +
        w111 * C111[2];

      const inkAmount = 1 - w000;
      const grain = FIBER_GRAIN[rowOff | (x & 255)]! * (0.28 + inkAmount * 0.55);
      d[idx] = Math.max(0, Math.min(255, outR + grain));
      d[idx + 1] = Math.max(0, Math.min(255, outG + grain));
      d[idx + 2] = Math.max(0, Math.min(255, outB + grain));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Pass 2: True Layered Cut-Paper Depth Shadows & Tactile Cut-Edge Bevels!
  // Each sheet casts a crisp warm gallery drop shadow strictly OUTSIDE its own body (and beneath any higher opaque sheets),
  // making back-to-front Z-order visually legible at a single glance!
  const shadowScratch = document.createElement('canvas');
  shadowScratch.width = dim;
  shadowScratch.height = dim;
  const sCtx = shadowScratch.getContext('2d');

  if (sCtx) {
    for (let i = 0; i < builtPaths.length; i++) {
      const { sheet, path, fillRule } = builtPaths[i]!;
      const isThick = sheet.material === 'card' || sheet.material === 'cutout';
      const depthBoost = 1 + i * 0.16;

      sCtx.clearRect(0, 0, dim, dim);
      sCtx.save();
      sCtx.shadowColor = isThick
        ? 'rgba(30, 20, 10, 0.28)'
        : 'rgba(30, 20, 10, 0.14)';
      sCtx.shadowBlur = (isThick ? 7.5 : 4.2) * depthBoost;
      sCtx.shadowOffsetX = (isThick ? 3.2 : 1.8) * depthBoost;
      sCtx.shadowOffsetY = (isThick ? 4.8 : 2.6) * depthBoost;
      sCtx.fillStyle = '#000000';
      sCtx.fill(path, fillRule);

      // Erase interior of sheet i so only the cast shadow falling OUTSIDE sheet i remains
      sCtx.shadowColor = 'transparent';
      sCtx.globalCompositeOperation = 'destination-out';
      sCtx.fill(path, fillRule);

      // Also erase anywhere covered by a HIGHER opaque card/cutout sheet j > i (shadows cannot float on top of higher layers!)
      for (let j = i + 1; j < builtPaths.length; j++) {
        const upper = builtPaths[j]!;
        if (upper.sheet.material !== 'vellum') {
          sCtx.fill(upper.path, upper.fillRule);
        }
      }
      sCtx.restore();

      ctx.drawImage(shadowScratch, 0, 0);

      // Subtle cut-paper edge highlight / rim line so Cream Cutout windows & Card edges feel tangibly thick!
      ctx.save();
      // Clip out higher opaque sheets so bevel stays cleanly behind upper layers
      if (i < builtPaths.length - 1) {
        sCtx.clearRect(0, 0, dim, dim);
        sCtx.save();
        sCtx.strokeStyle =
          sheet.material === 'cutout'
            ? 'rgba(72, 58, 40, 0.24)'
            : sheet.material === 'card'
              ? 'rgba(255, 253, 248, 0.36)'
              : 'rgba(255, 253, 248, 0.28)';
        sCtx.lineWidth = sheet.material === 'cutout' ? 1.6 : 1.25;
        sCtx.stroke(path);
        sCtx.globalCompositeOperation = 'destination-out';
        for (let j = i + 1; j < builtPaths.length; j++) {
          const upper = builtPaths[j]!;
          if (upper.sheet.material !== 'vellum') {
            sCtx.fill(upper.path, upper.fillRule);
          }
        }
        sCtx.restore();
        ctx.drawImage(shadowScratch, 0, 0);
      } else {
        ctx.strokeStyle =
          sheet.material === 'cutout'
            ? 'rgba(72, 58, 40, 0.24)'
            : sheet.material === 'card'
              ? 'rgba(255, 253, 248, 0.38)'
              : 'rgba(255, 253, 248, 0.28)';
        ctx.lineWidth = sheet.material === 'cutout' ? 1.6 : 1.25;
        ctx.stroke(path);
      }
      ctx.restore();
    }
  }

  return baseCanvas;
}

/**
 * Precompute exact pixel-mismatch overlay mask for the upgraded Compare mode!
 */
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
  ctx.fillStyle = 'rgba(224, 66, 49, 0.26)';
  ctx.strokeStyle = 'rgba(224, 66, 49, 0.72)';
  ctx.lineWidth = 1.4;

  for (let r = 0; r < gSize; r++) {
    for (let c = 0; c < gSize; c++) {
      const idx = r * gSize + c;
      if (tGrid[idx] === cGrid[idx]) continue;
      const x = c * cell;
      const y = r * cell;
      ctx.fillRect(x, y, cell + 0.5, cell + 0.5);

      // Draw crisp boundary edge where mismatched cell meets matched neighbor!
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
  hoveredSheetId = null,
  slidePulse = 0,
  lastChangedSheetId = null,
  solved = false,
  ariaLabel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const compareBmpRef = useRef<HTMLCanvasElement | null>(null);
  const lastPulseRef = useRef<number>(slidePulse);

  useEffect(() => {
    compareBmpRef.current = compareSheets
      ? renderShadowboxBitmap(compareSheets, RENDER_DIM)
      : null;
  }, [compareSheets]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== RENDER_DIM || canvas.height !== RENDER_DIM) {
      canvas.width = RENDER_DIM;
      canvas.height = RENDER_DIM;
    }

    const shouldSlide = slidePulse > lastPulseRef.current && lastChangedSheetId !== null;
    lastPulseRef.current = slidePulse;

    const finalBmp = renderShadowboxBitmap(sheets, RENDER_DIM);
    const diffMask =
      showCompare && compareSheets ? buildDiffMaskCanvas(compareSheets, sheets, RENDER_DIM) : null;

    const drawOverlay = (ctx: CanvasRenderingContext2D, pulsePhase: number) => {
      // 1. Compare Target Ghost + Exact Pulsing Mismatch Contour!
      if (showCompare && compareBmpRef.current) {
        ctx.save();
        ctx.globalAlpha = 0.36;
        ctx.drawImage(compareBmpRef.current, 0, 0);
        ctx.restore();

        if (diffMask) {
          ctx.save();
          ctx.globalAlpha = 0.65 + 0.3 * Math.sin(pulsePhase * 0.008);
          ctx.drawImage(diffMask, 0, 0);
          ctx.restore();
        }

        ctx.save();
        ctx.fillStyle = 'rgba(30, 27, 24, 0.84)';
        const bw = 186;
        const bh = 26;
        ctx.beginPath();
        ctx.roundRect((RENDER_DIM - bw) * 0.5, 14, bw, bh, 13);
        ctx.fill();
        ctx.fillStyle = '#F6F1E6';
        ctx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('MISMATCH HIGHLIGHT', RENDER_DIM * 0.5, 27.5);
        ctx.restore();
      }

      // 2. Hover Sheet Locator Outline (when hovering a sheet card in PAPER SHEETS rack!)
      if (hoveredSheetId && !showCompare) {
        const hovered = sheets.find((s) => s.id === hoveredSheetId);
        if (hovered) {
          const { path } = buildTransformedSheetPath(ctx, hovered, RENDER_DIM);
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 253, 248, 0.92)';
          ctx.lineWidth = 4;
          ctx.setLineDash([10, 8]);
          ctx.lineDashOffset = -(pulsePhase * 0.03);
          ctx.stroke(path);

          ctx.strokeStyle = '#1E1B18';
          ctx.lineWidth = 2;
          ctx.stroke(path);
          ctx.restore();
        }
      }
    };

    if (!shouldSlide && !showCompare && !hoveredSheetId) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, RENDER_DIM, RENDER_DIM);
        ctx.drawImage(finalBmp, 0, 0);
      }
      return;
    }

    let rafId = 0;
    const startMs = performance.now();
    const slideDurMs = 210;

    const tick = (now: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, RENDER_DIM, RENDER_DIM);

      const t = shouldSlide ? Math.min(1, (now - startMs) / slideDurMs) : 1;
      if (shouldSlide && t < 1) {
        const ease = 1 - Math.pow(1 - t, 3);
        const shiftY = (1 - ease) * -22;
        const shiftX = (1 - ease) * 10;
        const animBmp = renderShadowboxBitmap(sheets, RENDER_DIM, lastChangedSheetId, shiftX, shiftY);
        ctx.drawImage(animBmp, 0, 0);
      } else {
        ctx.drawImage(finalBmp, 0, 0);
      }

      drawOverlay(ctx, now);

      if (t < 1 || showCompare || hoveredSheetId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [sheets, compareSheets, showCompare, hoveredSheetId, slidePulse, lastChangedSheetId]);

  return (
    <div
      className={`shadowbox-frame aspect-square w-full transition-shadow duration-300 ${
        solved ? 'ring-2 ring-[#148052]/65' : ''
      }`}
    >
      <div className="shadowbox-cavity aspect-square w-full">
        <canvas
          ref={canvasRef}
          className="block h-full w-full select-none"
          aria-label={ariaLabel}
        />
      </div>
    </div>
  );
};
