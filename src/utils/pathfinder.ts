import { AreaZone, BBox, FloorPlanLayer, Point, SelectionItem, Wall } from '../types';
import { uid } from './units';
import { pointInPolygon } from './geometry';

/** Compute axis-aligned bounding box of a single selection item in world coordinates (cm) */
export function getItemBBox(floor: FloorPlanLayer, item: SelectionItem): BBox | null {
  if (item.kind === 'wall') {
    const w = floor.walls.find((x) => x.id === item.id);
    if (!w) return null;
    const pad = w.thickness / 2;
    return {
      minX: Math.min(w.x1, w.x2) - pad,
      maxX: Math.max(w.x1, w.x2) + pad,
      minY: Math.min(w.y1, w.y2) - pad,
      maxY: Math.max(w.y1, w.y2) + pad,
    };
  }
  if (item.kind === 'furniture') {
    const f = floor.furniture.find((x) => x.id === item.id);
    if (!f) return null;
    const rad = (f.rotation * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const hw = (f.width * cos + f.depth * sin) / 2;
    const hh = (f.width * sin + f.depth * cos) / 2;
    return { minX: f.x - hw, maxX: f.x + hw, minY: f.y - hh, maxY: f.y + hh };
  }
  if (item.kind === 'label') {
    const l = floor.labels.find((x) => x.id === item.id);
    if (!l) return null;
    const hw = Math.max(24, l.text.length * l.fontSize * 0.32);
    const hh = l.fontSize * 0.65;
    return { minX: l.x - hw, maxX: l.x + hw, minY: l.y - hh, maxY: l.y + hh };
  }
  if (item.kind === 'section') {
    const sec = (floor.sections || []).find((x) => x.id === item.id);
    if (!sec) return null;
    return { minX: sec.x, maxX: sec.x + sec.width, minY: sec.y, maxY: sec.y + sec.height };
  }
  if (item.kind === 'area') {
    const z = (floor.areas || []).find((x) => x.id === item.id);
    if (!z) return null;
    if (z.shape === 'ellipse') {
      return { minX: z.cx - z.rx, maxX: z.cx + z.rx, minY: z.cy - z.ry, maxY: z.cy + z.ry };
    }
    if (z.points.length === 0) return null;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of z.points) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    return { minX, maxX, minY, maxY };
  }
  if (item.kind === 'compass') {
    const c = floor.compasses.find((x) => x.id === item.id);
    if (!c) return null;
    return { minX: c.x - c.radius, maxX: c.x + c.radius, minY: c.y - c.radius, maxY: c.y + c.radius };
  }
  if (item.kind === 'flyingStar') {
    const fs = floor.flyingStars.find((x) => x.id === item.id);
    if (!fs) return null;
    return {
      minX: fs.x - fs.width / 2,
      maxX: fs.x + fs.width / 2,
      minY: fs.y - fs.height / 2,
      maxY: fs.y + fs.height / 2,
    };
  }
  if (item.kind === 'opening') {
    const o = floor.openings.find((x) => x.id === item.id);
    const w = o ? floor.walls.find((x) => x.id === o.wallId) : null;
    if (!o || !w) return null;
    const cx = w.x1 + (w.x2 - w.x1) * o.t;
    const cy = w.y1 + (w.y2 - w.y1) * o.t;
    const r = Math.max(w.thickness, o.width / 2);
    return { minX: cx - r, maxX: cx + r, minY: cy - r, maxY: cy + r };
  }
  return null;
}

export function getSelectionBBox(floor: FloorPlanLayer, items: SelectionItem[]): BBox | null {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let found = false;
  for (const it of items) {
    const b = getItemBBox(floor, it);
    if (!b) continue;
    found = true;
    minX = Math.min(minX, b.minX);
    minY = Math.min(minY, b.minY);
    maxX = Math.max(maxX, b.maxX);
    maxY = Math.max(maxY, b.maxY);
  }
  return found ? { minX, minY, maxX, maxY } : null;
}

/** Check if two wall segments are collinear within tolerances */
function areWallsCollinear(a: Wall, b: Wall): boolean {
  const adx = a.x2 - a.x1;
  const ady = a.y2 - a.y1;
  const alen = Math.hypot(adx, ady);
  const bdx = b.x2 - b.x1;
  const bdy = b.y2 - b.y1;
  const blen = Math.hypot(bdx, bdy);
  if (alen < 1e-4 || blen < 1e-4) return false;

  // Cross product of unit vectors ~ 0 means parallel (relaxed for freehand drawing)
  const cross = Math.abs((adx * bdy - ady * bdx) / (alen * blen));
  if (cross > 0.08) return false;

  // Perpendicular distance from b.x1,b.y1 to line A must be small
  const distToLine = Math.abs((b.x1 - a.x1) * ady - (b.y1 - a.y1) * adx) / alen;
  return distToLine <= Math.max(a.thickness, b.thickness, 12);
}

/** Merge two collinear overlapping/touching walls into one single wall */
export function mergeTwoCollinearWalls(a: Wall, b: Wall): Wall | null {
  if (!areWallsCollinear(a, b)) return null;
  const adx = a.x2 - a.x1;
  const ady = a.y2 - a.y1;
  const alen = Math.hypot(adx, ady);
  const ux = adx / alen;
  const uy = ady / alen;

  const project = (x: number, y: number) => (x - a.x1) * ux + (y - a.y1) * uy;
  const pa1 = 0;
  const pa2 = alen;
  const pb1 = project(b.x1, b.y1);
  const pb2 = project(b.x2, b.y2);

  const aMin = Math.min(pa1, pa2);
  const aMax = Math.max(pa1, pa2);
  const bMin = Math.min(pb1, pb2);
  const bMax = Math.max(pb1, pb2);

  // Must overlap or nearly touch (gap <= 25cm)
  if (bMin > aMax + 25 || aMin > bMax + 25) return null;

  const mergedMin = Math.min(aMin, bMin);
  const mergedMax = Math.max(aMax, bMax);
  return {
    ...a,
    x1: Math.round((a.x1 + ux * mergedMin) * 10) / 10,
    y1: Math.round((a.y1 + uy * mergedMin) * 10) / 10,
    x2: Math.round((a.x1 + ux * mergedMax) * 10) / 10,
    y2: Math.round((a.y1 + uy * mergedMax) * 10) / 10,
    thickness: Math.max(a.thickness, b.thickness),
  };
}

/** Unite all collinear touching/overlapping walls in the selected set */
export function uniteSelectedWalls(walls: Wall[]): Wall[] {
  const pool = walls.map((w) => ({ ...w }));
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < pool.length; i++) {
      for (let j = i + 1; j < pool.length; j++) {
        const merged = mergeTwoCollinearWalls(pool[i], pool[j]);
        if (merged) {
          pool[i] = merged;
          pool.splice(j, 1);
          changed = true;
          break;
        }
      }
      if (changed) break;
    }
  }
  return pool;
}

/** Exact interior intersection parameter t in (0.02, 0.98) between two wall segments */
function interiorIntersection(a: Wall, b: Wall): { t: number; u: number; pt: Point } | null {
  const denom = (a.x1 - a.x2) * (b.y1 - b.y2) - (a.y1 - a.y2) * (b.x1 - b.x2);
  if (Math.abs(denom) < 1e-6) return null;
  const t = ((a.x1 - b.x1) * (b.y1 - b.y2) - (a.y1 - b.y1) * (b.x1 - b.x2)) / denom;
  const u = -((a.x1 - a.x2) * (a.y1 - b.y1) - (a.y1 - a.y2) * (a.x1 - b.x1)) / denom;
  if (t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98) {
    return {
      t,
      u,
      pt: {
        x: Math.round((a.x1 + t * (a.x2 - a.x1)) * 10) / 10,
        y: Math.round((a.y1 + t * (a.y2 - a.y1)) * 10) / 10,
      },
    };
  }
  return null;
}

/** Split selected walls at all intersections among them */
export function splitWallsAtIntersections(selectedWalls: Wall[]): Wall[] {
  const splitMap = new Map<string, number[]>();
  for (const w of selectedWalls) splitMap.set(w.id, []);

  for (let i = 0; i < selectedWalls.length; i++) {
    for (let j = i + 1; j < selectedWalls.length; j++) {
      const a = selectedWalls[i];
      const b = selectedWalls[j];
      const ip = interiorIntersection(a, b);
      if (ip) {
        splitMap.get(a.id)!.push(ip.t);
        splitMap.get(b.id)!.push(ip.u);
      }
    }
  }

  const out: Wall[] = [];
  for (const w of selectedWalls) {
    const ts = splitMap.get(w.id)!.sort((x, y) => x - y);
    if (ts.length === 0) {
      out.push(w);
      continue;
    }
    const pts: Point[] = [{ x: w.x1, y: w.y1 }];
    for (const t of ts) {
      pts.push({
        x: Math.round((w.x1 + t * (w.x2 - w.x1)) * 10) / 10,
        y: Math.round((w.y1 + t * (w.y2 - w.y1)) * 10) / 10,
      });
    }
    pts.push({ x: w.x2, y: w.y2 });
    for (let k = 0; k < pts.length - 1; k++) {
      if (Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].y - pts[k].y) >= 2) {
        out.push({
          ...w,
          id: k === 0 ? w.id : uid('w'),
          x1: pts[k].x,
          y1: pts[k].y,
          x2: pts[k + 1].x,
          y2: pts[k + 1].y,
        });
      }
    }
  }
  return out;
}

/** Split a single wall cleanly into 2 halves at its midpoint */
export function splitWallAtMidpoint(w: Wall): [Wall, Wall] {
  const mx = Math.round(((w.x1 + w.x2) / 2) * 10) / 10;
  const my = Math.round(((w.y1 + w.y2) / 2) * 10) / 10;
  return [
    { ...w, x2: mx, y2: my },
    { ...w, id: uid('w'), x1: mx, y1: my },
  ];
}

/** Sample an AreaZone into a simple polygon (ellipse -> 24-gon) */
function areaZoneToPolygon(z: AreaZone): Point[] {
  if (z.shape === 'ellipse') {
    const pts: Point[] = [];
    const steps = 24;
    for (let i = 0; i < steps; i++) {
      const a = (i * Math.PI * 2) / steps;
      pts.push({
        x: Math.round((z.cx + Math.cos(a) * z.rx) * 10) / 10,
        y: Math.round((z.cy + Math.sin(a) * z.ry) * 10) / 10,
      });
    }
    return pts;
  }
  return ensureCCW(z.points.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 })));
}

function signedArea(poly: Point[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

function ensureCCW(poly: Point[]): Point[] {
  return signedArea(poly) < 0 ? [...poly].reverse() : poly;
}

/** Strict check: is point strictly inside polygon (not on boundary)? */
function isStrictlyInside(pt: Point, poly: Point[]): boolean {
  const eps = 0.05;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-9) continue;
    const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
    const px = a.x + t * dx;
    const py = a.y + t * dy;
    if (Math.hypot(pt.x - px, pt.y - py) < eps) return false;
  }
  return pointInPolygon(pt, poly);
}

interface Seg {
  a: Point;
  b: Point;
}

function segKey(p: Point): string {
  return `${Math.round(p.x * 2) / 2},${Math.round(p.y * 2) / 2}`;
}

function splitPolygonEdgesAgainst(subject: Point[], clipper: Point[]): Seg[] {
  const out: Seg[] = [];
  for (let i = 0; i < subject.length; i++) {
    const a = subject[i];
    const b = subject[(i + 1) % subject.length];
    const ts: number[] = [0, 1];
    for (let j = 0; j < clipper.length; j++) {
      const c = clipper[j];
      const d = clipper[(j + 1) % clipper.length];
      const denom = (a.x - b.x) * (c.y - d.y) - (a.y - b.y) * (c.x - d.x);
      if (Math.abs(denom) < 1e-6) {
        // Collinear overlap: project c and d onto segment ab
        const adx = b.x - a.x;
        const ady = b.y - a.y;
        const lenSq = adx * adx + ady * ady;
        if (lenSq > 1e-6) {
          for (const p of [c, d]) {
            const dist = Math.abs((p.x - a.x) * ady - (p.y - a.y) * adx) / Math.sqrt(lenSq);
            if (dist < 0.05) {
              const t = ((p.x - a.x) * adx + (p.y - a.y) * ady) / lenSq;
              if (t > 1e-4 && t < 1 - 1e-4) ts.push(t);
            }
          }
        }
        continue;
      }
      const t = ((a.x - c.x) * (c.y - d.y) - (a.y - c.y) * (c.x - d.x)) / denom;
      const u = -((a.x - b.x) * (a.y - c.y) - (a.y - b.y) * (a.x - c.x)) / denom;
      if (t > 1e-4 && t < 1 - 1e-4 && u >= -1e-4 && u <= 1 + 1e-4) {
        ts.push(t);
      }
    }
    ts.sort((x, y) => x - y);
    const unique: number[] = [];
    for (const t of ts) {
      if (unique.length === 0 || t - unique[unique.length - 1] > 1e-4) unique.push(t);
    }
    for (let k = 0; k < unique.length - 1; k++) {
      const p1 = { x: a.x + unique[k] * (b.x - a.x), y: a.y + unique[k] * (b.y - a.y) };
      const p2 = { x: a.x + unique[k + 1] * (b.x - a.x), y: a.y + unique[k + 1] * (b.y - a.y) };
      if (Math.hypot(p2.x - p1.x, p2.y - p1.y) > 0.2) {
        out.push({ a: p1, b: p2 });
      }
    }
  }
  return out;
}

/** Chain directed boundary segments into closed polygon loops and simplify collinear vertices */
function chainSegmentsToPolygons(segs: Seg[]): Point[][] {
  // Remove exact opposite duplicate segments
  const used = new Array<boolean>(segs.length).fill(false);
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    for (let j = i + 1; j < segs.length; j++) {
      if (used[j]) continue;
      const sameFwd = segKey(segs[i].a) === segKey(segs[j].a) && segKey(segs[i].b) === segKey(segs[j].b);
      const sameRev = segKey(segs[i].a) === segKey(segs[j].b) && segKey(segs[i].b) === segKey(segs[j].a);
      if (sameRev) {
        used[i] = true;
        used[j] = true;
        break;
      } else if (sameFwd) {
        used[j] = true;
      }
    }
  }

  const active = segs.filter((_, i) => !used[i]);
  const visited = new Array<boolean>(active.length).fill(false);
  const loops: Point[][] = [];

  for (let i = 0; i < active.length; i++) {
    if (visited[i]) continue;
    const loop: Point[] = [];
    let cur = active[i];
    visited[i] = true;
    loop.push(cur.a);
    const startKey = segKey(cur.a);
    let safety = active.length + 5;
    while (safety-- > 0) {
      const endKey = segKey(cur.b);
      if (endKey === startKey) break;
      loop.push(cur.b);
      // Find next segment starting at cur.b (prefer turning right-most/CCW outer)
      let nextIdx = -1;
      for (let j = 0; j < active.length; j++) {
        if (!visited[j] && segKey(active[j].a) === endKey) {
          nextIdx = j;
          break;
        }
      }
      if (nextIdx === -1) break;
      visited[nextIdx] = true;
      cur = active[nextIdx];
    }
    if (loop.length >= 3) {
      loops.push(simplifyCollinear(loop));
    }
  }
  return loops;
}

function simplifyCollinear(poly: Point[]): Point[] {
  let pts = [...poly];
  let changed = true;
  while (changed && pts.length > 3) {
    changed = false;
    const next: Point[] = [];
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[(i - 1 + pts.length) % pts.length];
      const cur = pts[i];
      const nxt = pts[(i + 1) % pts.length];
      const cross = Math.abs((cur.x - prev.x) * (nxt.y - prev.y) - (cur.y - prev.y) * (nxt.x - prev.x));
      const len = Math.hypot(nxt.x - prev.x, nxt.y - prev.y);
      if (len > 1e-4 && cross / len < 0.15) {
        changed = true;
      } else {
        next.push(cur);
      }
    }
    pts = next;
  }
  return pts;
}

function booleanPolygons(polyA: Point[], polyB: Point[], op: 'union' | 'intersect' | 'minus'): Point[][] {
  const A = ensureCCW(polyA);
  const B = ensureCCW(polyB);
  const segsA = splitPolygonEdgesAgainst(A, B);
  const segsB = splitPolygonEdgesAgainst(B, A);

  const kept: Seg[] = [];
  for (const s of segsA) {
    const mid = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 };
    const inB = isStrictlyInside(mid, B);
    if (op === 'union' && !inB) kept.push(s);
    else if (op === 'intersect' && inB) kept.push(s);
    else if (op === 'minus' && !inB) kept.push(s);
  }
  for (const s of segsB) {
    const mid = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 };
    const inA = isStrictlyInside(mid, A);
    if (op === 'union' && !inA) kept.push(s);
    else if (op === 'intersect' && inA) kept.push(s);
    else if (op === 'minus' && inA) kept.push({ a: s.b, b: s.a }); // reverse winding for hole/cut
  }

  return chainSegmentsToPolygons(kept);
}

/** Combine multiple AreaZones using REAL 2D Polygon Boolean Union (preserves L/T/custom shapes!) */
export function uniteAreaZones(zones: AreaZone[]): AreaZone {
  let acc = areaZoneToPolygon(zones[0]);
  for (let i = 1; i < zones.length; i++) {
    const next = areaZoneToPolygon(zones[i]);
    const loops = booleanPolygons(acc, next, 'union');
    if (loops.length > 0) {
      // Pick loop with largest absolute area
      loops.sort((x, y) => Math.abs(signedArea(y)) - Math.abs(signedArea(x)));
      acc = loops[0];
    }
  }
  const base = zones[0];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of acc) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return {
    id: uid('area'),
    name: base.name,
    shape: 'rect',
    color: base.color,
    opacity: base.opacity,
    points: acc.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 })),
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    rx: (maxX - minX) / 2,
    ry: (maxY - minY) / 2,
  };
}

/** REAL 2D Polygon Intersection of multiple AreaZones */
export function intersectAreaZones(zones: AreaZone[]): AreaZone | null {
  let acc = areaZoneToPolygon(zones[0]);
  for (let i = 1; i < zones.length; i++) {
    const next = areaZoneToPolygon(zones[i]);
    const loops = booleanPolygons(acc, next, 'intersect');
    if (loops.length === 0) return null;
    loops.sort((x, y) => Math.abs(signedArea(y)) - Math.abs(signedArea(x)));
    acc = loops[0];
  }
  const base = zones[0];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of acc) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return {
    id: uid('area'),
    name: base.name,
    shape: 'rect',
    color: base.color,
    opacity: base.opacity,
    points: acc.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 })),
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    rx: (maxX - minX) / 2,
    ry: (maxY - minY) / 2,
  };
}

/** REAL 2D Polygon Subtract (back minus front) */
export function minusFrontAreaZones(back: AreaZone, front: AreaZone): AreaZone[] {
  const loops = booleanPolygons(areaZoneToPolygon(back), areaZoneToPolygon(front), 'minus');
  if (loops.length === 0) return [];
  return loops.map((pts) => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    return {
      id: uid('area'),
      name: back.name,
      shape: 'rect' as const,
      color: back.color,
      opacity: back.opacity,
      points: pts.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 })),
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      rx: (maxX - minX) / 2,
      ry: (maxY - minY) / 2,
    };
  });
}
