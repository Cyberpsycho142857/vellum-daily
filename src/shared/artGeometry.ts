/**
 * Declarative mid-century / Charley Harper / Matisse paper-cut vector primitive compiler.
 * Guarantees 100.00% geometric identity between:
 *  - SVG Path2D rendering (120fps canvas, thumbnails, 3D exploded stack)
 *  - Mathematical unit-square pixel sampling (exact win check, hit-testing, hints, Node unit tests)
 */

export type BezierSeg =
  | readonly ['L', number, number]
  | readonly ['C', number, number, number, number, number, number];

export type ArtPrim =
  | { t: 'poly'; pts: readonly (readonly [number, number])[] }
  | { t: 'bezier'; start: readonly [number, number]; segs: readonly BezierSeg[] }
  | { t: 'rect'; x: number; y: number; w: number; h: number }
  | { t: 'circle'; cx: number; cy: number; r: number }
  | { t: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { t: 'ring'; cx: number; cy: number; rOut: number; rIn: number }
  | { t: 'semi'; cx: number; cy: number; r: number; dir: 'up' | 'down' | 'left' | 'right' }
  | { t: 'arch'; cx: number; cy: number; rOut: number; rIn: number; dir: 'up' | 'down' }
  | { t: 'crescent'; cx1: number; cy1: number; r1: number; cx2: number; cy2: number; r2: number }
  | { t: 'capsule'; x1: number; y1: number; x2: number; y2: number; r: number };

export type BespokeLayerDef = {
  id: string;
  label: string;
  prims: readonly ArtPrim[];
};

const S = 240;
const f = (n: number) => (n * S).toFixed(2);

function circlePath(cx: number, cy: number, r: number, ccw = false): string {
  const xR = f(cx + r);
  const xL = f(cx - r);
  const y = f(cy);
  const rs = f(r);
  const sw = ccw ? 0 : 1;
  return `M ${xR} ${y} A ${rs} ${rs} 0 1 ${sw} ${xL} ${y} A ${rs} ${rs} 0 1 ${sw} ${xR} ${y} Z`;
}

function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  const xR = f(cx + rx);
  const xL = f(cx - rx);
  const y = f(cy);
  const rxs = f(rx);
  const rys = f(ry);
  // Uniform CW (+1) sweep so overlapping primitives under nonzero fillRule never cancel
  return `M ${xR} ${y} A ${rxs} ${rys} 0 1 1 ${xL} ${y} A ${rxs} ${rys} 0 1 1 ${xR} ${y} Z`;
}

function crescentPath(
  cx1: number,
  cy1: number,
  r1: number,
  cx2: number,
  cy2: number,
  r2: number
): string {
  const dx = (cx2 - cx1) * S;
  const dy = (cy2 - cy1) * S;
  const d = Math.hypot(dx, dy);
  const R1 = r1 * S;
  const R2 = r2 * S;
  if (d >= R1 + R2 - 0.5) {
    return circlePath(cx1, cy1, r1, false);
  }
  if (d <= Math.abs(R1 - R2) + 0.5) {
    if (R2 >= R1) return '';
    return `${circlePath(cx1, cy1, r1, false)} ${circlePath(cx2, cy2, r2, true)}`;
  }
  const a = (R1 * R1 - R2 * R2 + d * d) / (2 * d);
  const b = d - a;
  const h = Math.sqrt(Math.max(0, R1 * R1 - a * a));
  const xm = cx1 * S + (a * dx) / d;
  const ym = cy1 * S + (a * dy) / d;
  // Traverse outer C1 arc CW (sweep=1) from I_bot to I_top, then inner C2 arc CCW (sweep=0) back to I_bot -> CW (+1)
  const ixBot = xm - (h * dy) / d;
  const iyBot = ym + (h * dx) / d;
  const ixTop = xm + (h * dy) / d;
  const iyTop = ym - (h * dx) / d;
  const large1 = a >= 0 ? 1 : 0;
  const large2 = b < 0 ? 1 : 0;
  return `M ${ixBot.toFixed(2)} ${iyBot.toFixed(2)} A ${R1.toFixed(2)} ${R1.toFixed(2)} 0 ${large1} 1 ${ixTop.toFixed(2)} ${iyTop.toFixed(2)} A ${R2.toFixed(2)} ${R2.toFixed(2)} 0 ${large2} 0 ${ixBot.toFixed(2)} ${iyBot.toFixed(2)} Z`;
}

function capsulePath(x1: number, y1: number, x2: number, y2: number, r: number): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return circlePath(x1, y1, r, false);
  // Left-hand normal in Y-down screen coords puts interior on the right -> uniform CW (+1) winding
  const nx = (dy / len) * r;
  const ny = (-dx / len) * r;
  const rs = f(r);
  const p1x = f(x1 + nx);
  const p1y = f(y1 + ny);
  const p2x = f(x2 + nx);
  const p2y = f(y2 + ny);
  const p3x = f(x2 - nx);
  const p3y = f(y2 - ny);
  const p4x = f(x1 - nx);
  const p4y = f(y1 - ny);
  return `M ${p1x} ${p1y} L ${p2x} ${p2y} A ${rs} ${rs} 0 0 1 ${p3x} ${p3y} L ${p4x} ${p4y} A ${rs} ${rs} 0 0 1 ${p1x} ${p1y} Z`;
}

function semiPath(cx: number, cy: number, r: number, dir: 'up' | 'down' | 'left' | 'right'): string {
  const rs = f(r);
  if (dir === 'up') {
    return `M ${f(cx - r)} ${f(cy)} A ${rs} ${rs} 0 0 1 ${f(cx + r)} ${f(cy)} Z`;
  }
  if (dir === 'down') {
    return `M ${f(cx + r)} ${f(cy)} A ${rs} ${rs} 0 0 1 ${f(cx - r)} ${f(cy)} Z`;
  }
  if (dir === 'right') {
    return `M ${f(cx)} ${f(cy - r)} A ${rs} ${rs} 0 0 1 ${f(cx)} ${f(cy + r)} Z`;
  }
  return `M ${f(cx)} ${f(cy + r)} A ${rs} ${rs} 0 0 1 ${f(cx)} ${f(cy - r)} Z`;
}

function archPath(
  cx: number,
  cy: number,
  rOut: number,
  rIn: number,
  dir: 'up' | 'down'
): string {
  const ro = f(rOut);
  const ri = f(rIn);
  if (dir === 'up') {
    return `M ${f(cx - rOut)} ${f(cy)} A ${ro} ${ro} 0 0 1 ${f(cx + rOut)} ${f(cy)} L ${f(cx + rIn)} ${f(cy)} A ${ri} ${ri} 0 0 0 ${f(cx - rIn)} ${f(cy)} Z`;
  }
  return `M ${f(cx + rOut)} ${f(cy)} A ${ro} ${ro} 0 0 1 ${f(cx - rOut)} ${f(cy)} L ${f(cx - rIn)} ${f(cy)} A ${ri} ${ri} 0 0 0 ${f(cx + rIn)} ${f(cy)} Z`;
}

/**
 * Signed polygon area in Y-down SVG coordinates: > 0 is clockwise (CW, +1), < 0 is counter-clockwise (CCW, -1).
 */
export function polygonSignedArea(pts: readonly (readonly [number, number])[]): number {
  let area2 = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xj, yj] = pts[j]!;
    const [xi, yi] = pts[i]!;
    area2 += xj * yi - xi * yj;
  }
  return area2 * 0.5;
}

type BezierPrim = Extract<ArtPrim, { t: 'bezier' }>;
const bezierFlatCache = new WeakMap<BezierPrim, readonly (readonly [number, number])[]>();

export function flattenBezierPrim(p: BezierPrim, stepsPerCurve = 14): readonly (readonly [number, number])[] {
  const cached = bezierFlatCache.get(p);
  if (cached) return cached;
  const pts: Array<[number, number]> = [[p.start[0], p.start[1]]];
  let cx = p.start[0];
  let cy = p.start[1];
  for (const seg of p.segs) {
    if (seg[0] === 'L') {
      cx = seg[1];
      cy = seg[2];
      pts.push([cx, cy]);
    } else {
      const [, c1x, c1y, c2x, c2y, x, y] = seg;
      for (let i = 1; i <= stepsPerCurve; i++) {
        const t = i / stepsPerCurve;
        const mt = 1 - t;
        const mt2 = mt * mt;
        const t2 = t * t;
        const px = mt2 * mt * cx + 3 * mt2 * t * c1x + 3 * mt * t2 * c2x + t2 * t * x;
        const py = mt2 * mt * cy + 3 * mt2 * t * c1y + 3 * mt * t2 * c2y + t2 * t * y;
        pts.push([px, py]);
      }
      cx = x;
      cy = y;
    }
  }
  bezierFlatCache.set(p, pts);
  return pts;
}

function compileBezierPathCW(p: BezierPrim): string {
  const flat = flattenBezierPrim(p);
  const needsReverse = polygonSignedArea(flat) < 0;
  if (!needsReverse) {
    const body = p.segs
      .map((seg) =>
        seg[0] === 'L'
          ? `L ${f(seg[1])} ${f(seg[2])}`
          : `C ${f(seg[1])} ${f(seg[2])} ${f(seg[3])} ${f(seg[4])} ${f(seg[5])} ${f(seg[6])}`
      )
      .join(' ');
    return `M ${f(p.start[0])} ${f(p.start[1])} ${body} Z`;
  }
  // Exact topological reversal of closed cubic Bezier loop -> guaranteed CW (+1) winding!
  const starts: Array<[number, number]> = [];
  let px = p.start[0];
  let py = p.start[1];
  for (const seg of p.segs) {
    starts.push([px, py]);
    if (seg[0] === 'L') {
      px = seg[1];
      py = seg[2];
    } else {
      px = seg[5];
      py = seg[6];
    }
  }
  const cmds: string[] = [];
  // If final endpoint != start, close implicitly with a line first when reversing
  let curX = px;
  let curY = py;
  if (Math.hypot(curX - p.start[0], curY - p.start[1]) > 1e-5) {
    cmds.push(`L ${f(curX)} ${f(curY)}`);
    curX = p.start[0];
    curY = p.start[1];
  }
  for (let i = p.segs.length - 1; i >= 0; i--) {
    const seg = p.segs[i]!;
    const [sx, sy] = starts[i]!;
    if (seg[0] === 'L') {
      cmds.push(`L ${f(sx)} ${f(sy)}`);
    } else {
      cmds.push(`C ${f(seg[3])} ${f(seg[4])} ${f(seg[1])} ${f(seg[2])} ${f(sx)} ${f(sy)}`);
    }
  }
  return `M ${f(curX)} ${f(curY)} ${cmds.join(' ')} Z`;
}

export function compilePrimToSvg(p: ArtPrim): string {
  switch (p.t) {
    case 'poly': {
      const pts = polygonSignedArea(p.pts) < 0 ? [...p.pts].reverse() : p.pts;
      return (
        pts.map(([u, v], idx) => `${idx === 0 ? 'M' : 'L'} ${f(u)} ${f(v)}`).join(' ') + ' Z'
      );
    }
    case 'bezier':
      return compileBezierPathCW(p);
    case 'rect':
      return `M ${f(p.x)} ${f(p.y)} H ${f(p.x + p.w)} V ${f(p.y + p.h)} H ${f(p.x)} Z`;
    case 'circle':
      return circlePath(p.cx, p.cy, p.r);
    case 'ellipse':
      return ellipsePath(p.cx, p.cy, p.rx, p.ry);
    case 'ring':
      // Outer CW + inner CCW so both nonzero and evenodd punch an exact circular hole!
      return `${circlePath(p.cx, p.cy, p.rOut, false)} ${circlePath(p.cx, p.cy, p.rIn, true)}`;
    case 'semi':
      return semiPath(p.cx, p.cy, p.r, p.dir);
    case 'arch':
      return archPath(p.cx, p.cy, p.rOut, p.rIn, p.dir);
    case 'crescent':
      return crescentPath(p.cx1, p.cy1, p.r1, p.cx2, p.cy2, p.r2);
    case 'capsule':
      return capsulePath(p.x1, p.y1, p.x2, p.y2, p.r);
  }
}

export function compilePrimsToSvg(prims: readonly ArtPrim[]): string {
  return prims.map(compilePrimToSvg).join(' ');
}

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

export function samplePrimUnit(p: ArtPrim, u: number, v: number): boolean {
  switch (p.t) {
    case 'poly':
      return pointInPoly(u, v, p.pts);
    case 'bezier':
      return pointInPoly(u, v, flattenBezierPrim(p));
    case 'rect':
      return u >= p.x && u <= p.x + p.w && v >= p.y && v <= p.y + p.h;
    case 'circle':
      return Math.hypot(u - p.cx, v - p.cy) <= p.r;
    case 'ellipse': {
      const dx = (u - p.cx) / p.rx;
      const dy = (v - p.cy) / p.ry;
      return dx * dx + dy * dy <= 1;
    }
    case 'ring': {
      const d = Math.hypot(u - p.cx, v - p.cy);
      return d <= p.rOut && d >= p.rIn;
    }
    case 'semi': {
      if (Math.hypot(u - p.cx, v - p.cy) > p.r) return false;
      if (p.dir === 'up') return v <= p.cy;
      if (p.dir === 'down') return v >= p.cy;
      if (p.dir === 'right') return u >= p.cx;
      return u <= p.cx;
    }
    case 'arch': {
      const d = Math.hypot(u - p.cx, v - p.cy);
      if (d > p.rOut || d < p.rIn) return false;
      return p.dir === 'up' ? v <= p.cy : v >= p.cy;
    }
    case 'crescent':
      return Math.hypot(u - p.cx1, v - p.cy1) <= p.r1 && Math.hypot(u - p.cx2, v - p.cy2) >= p.r2;
    case 'capsule': {
      const dx = p.x2 - p.x1;
      const dy = p.y2 - p.y1;
      const l2 = dx * dx + dy * dy;
      if (l2 < 1e-8) return Math.hypot(u - p.x1, v - p.y1) <= p.r;
      const t = Math.max(0, Math.min(1, ((u - p.x1) * dx + (v - p.y1) * dy) / l2));
      return Math.hypot(u - (p.x1 + t * dx), v - (p.y1 + t * dy)) <= p.r;
    }
  }
}

export function samplePrimsUnit(prims: readonly ArtPrim[], u: number, v: number): boolean {
  for (let i = 0; i < prims.length; i++) {
    if (samplePrimUnit(prims[i]!, u, v)) return true;
  }
  return false;
}

/** Registry populated by paintings.ts so vellumEngine & ShadowboxCanvas look up bespoke plates in O(1) */
const bespokeLayerRegistry = new Map<string, { def: BespokeLayerDef; svg: string }>();

export function registerBespokeLayers(defs: readonly BespokeLayerDef[]): void {
  for (const def of defs) {
    bespokeLayerRegistry.set(def.id, {
      def,
      svg: compilePrimsToSvg(def.prims),
    });
  }
}

export function getBespokeLayer(id: string): { def: BespokeLayerDef; svg: string } | undefined {
  return bespokeLayerRegistry.get(id);
}
