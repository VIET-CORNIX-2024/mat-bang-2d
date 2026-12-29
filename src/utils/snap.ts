import { BBox, FloorPlanLayer, OsnapConfig, OsnapMode, Point, Selection, SmartGuide, SnapResult } from '../types';
import { getAreaZoneBBox } from './geometry';
import { pointToSegment } from './units';

export const OSNAP_LABELS: Record<OsnapMode, string> = {
  endpoint: 'Endpoint',
  midpoint: 'Midpoint',
  center: 'Center',
  quadrant: 'Quadrant',
  intersection: 'Intersection',
  perpendicular: 'Perpendicular',
  nearest: 'Nearest',
};

/** Exact segment-segment intersection in 2D */
function segmentIntersection(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  x4: number,
  y4: number
): Point | null {
  const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (Math.abs(denom) < 1e-6) return null;
  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
  const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) };
  }
  return null;
}

/** Collect bounding boxes of all snap-eligible objects on the floor (optionally excluding selected items). */
export function collectSnapTargets(floor: FloorPlanLayer, exclude?: Selection): BBox[] {
  const exWall = new Set<string>();
  const exArea = new Set<string>();
  const exFurn = new Set<string>();
  const exSec = new Set<string>();
  const exComp = new Set<string>();
  const exFs = new Set<string>();
  const exLbl = new Set<string>();
  if (exclude) {
    for (const s of exclude) {
      if (s.kind === 'wall') exWall.add(s.id);
      else if (s.kind === 'area') exArea.add(s.id);
      else if (s.kind === 'furniture') exFurn.add(s.id);
      else if (s.kind === 'section') exSec.add(s.id);
      else if (s.kind === 'compass') exComp.add(s.id);
      else if (s.kind === 'flyingStar') exFs.add(s.id);
      else if (s.kind === 'label') exLbl.add(s.id);
    }
  }

  const boxes: BBox[] = [];
  for (const w of floor.walls) {
    if (exWall.has(w.id)) continue;
    // Snap strictly to wall centerline so adjacent rooms/walls align seamlessly without 3-line offset jitter
    boxes.push({
      minX: Math.min(w.x1, w.x2),
      maxX: Math.max(w.x1, w.x2),
      minY: Math.min(w.y1, w.y2),
      maxY: Math.max(w.y1, w.y2),
    });
  }
  for (const z of floor.areas || []) {
    if (exArea.has(z.id)) continue;
    boxes.push(getAreaZoneBBox(z));
  }
  for (const f of floor.furniture) {
    if (exFurn.has(f.id)) continue;
    const hw = f.width / 2;
    const hh = f.depth / 2;
    boxes.push({ minX: f.x - hw, maxX: f.x + hw, minY: f.y - hh, maxY: f.y + hh });
  }
  for (const s of floor.sections || []) {
    if (exSec.has(s.id)) continue;
    boxes.push({ minX: s.x, maxX: s.x + s.width, minY: s.y, maxY: s.y + s.height });
  }
  for (const c of floor.compasses) {
    if (exComp.has(c.id)) continue;
    boxes.push({ minX: c.x - c.radius, maxX: c.x + c.radius, minY: c.y - c.radius, maxY: c.y + c.radius });
  }
  for (const fs of floor.flyingStars) {
    if (exFs.has(fs.id)) continue;
    boxes.push({ minX: fs.x - fs.width / 2, maxX: fs.x + fs.width / 2, minY: fs.y - fs.height / 2, maxY: fs.y + fs.height / 2 });
  }
  for (const l of floor.labels) {
    if (exLbl.has(l.id)) continue;
    boxes.push({ minX: l.x, maxX: l.x + (l.boxWidth || 0), minY: l.y, maxY: l.y + (l.boxHeight || 0) });
  }
  return boxes;
}

/**
 * Illustrator-style Smart Guides for a single point (used while drawing walls/rooms/areas/resizing).
 * Uses screen-space tolerance converted to world units so snapping feels exact at ANY zoom level.
 */
export function findPointSmartGuides(
  raw: Point,
  floor: FloorPlanLayer,
  tolCm: number,
  exclude?: Selection
): { x: number; y: number; guides: SmartGuide[] } {
  const targets = collectSnapTargets(floor, exclude);
  let bestDx = tolCm;
  let bestDy = tolCm;
  let snapX: number | null = null;
  let snapY: number | null = null;
  let xTarget: BBox | null = null;
  let yTarget: BBox | null = null;

  for (const b of targets) {
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    for (const tx of [b.minX, cx, b.maxX]) {
      const d = Math.abs(tx - raw.x);
      if (d < bestDx) {
        bestDx = d;
        snapX = tx;
        xTarget = b;
      }
    }
    for (const ty of [b.minY, cy, b.maxY]) {
      const d = Math.abs(ty - raw.y);
      if (d < bestDy) {
        bestDy = d;
        snapY = ty;
        yTarget = b;
      }
    }
  }

  const x = snapX !== null ? snapX : raw.x;
  const y = snapY !== null ? snapY : raw.y;
  const guides: SmartGuide[] = [];
  if (snapX !== null && xTarget) {
    guides.push({
      axis: 'x',
      pos: snapX,
      from: Math.min(xTarget.minY, y),
      to: Math.max(xTarget.maxY, y),
    });
  }
  if (snapY !== null && yTarget) {
    guides.push({
      axis: 'y',
      pos: snapY,
      from: Math.min(xTarget ? xTarget.minX : x, yTarget.minX, x),
      to: Math.max(xTarget ? xTarget.maxX : x, yTarget.maxX, x),
    });
  }
  return { x, y, guides };
}

/**
 * Illustrator-style Smart Guides for moving object(s): snaps moving bounding box edges & center
 * to all other objects' edges & centers with consistent screen-space precision at any zoom level.
 */
export function findMoveSmartGuides(
  movingBox: BBox,
  floor: FloorPlanLayer,
  tolCm: number,
  exclude: Selection
): { dx: number; dy: number; guides: SmartGuide[] } {
  const targets = collectSnapTargets(floor, exclude);
  const mCx = (movingBox.minX + movingBox.maxX) / 2;
  const mCy = (movingBox.minY + movingBox.maxY) / 2;
  const mXs = [movingBox.minX, mCx, movingBox.maxX];
  const mYs = [movingBox.minY, mCy, movingBox.maxY];

  let bestDxAbs = tolCm;
  let bestDx = 0;
  let guideX: { pos: number; target: BBox } | null = null;

  let bestDyAbs = tolCm;
  let bestDy = 0;
  let guideY: { pos: number; target: BBox } | null = null;

  for (const b of targets) {
    const tCx = (b.minX + b.maxX) / 2;
    const tCy = (b.minY + b.maxY) / 2;
    for (const tx of [b.minX, tCx, b.maxX]) {
      for (const mx of mXs) {
        const diff = tx - mx;
        const abs = Math.abs(diff);
        if (abs < bestDxAbs) {
          bestDxAbs = abs;
          bestDx = diff;
          guideX = { pos: tx, target: b };
        }
      }
    }
    for (const ty of [b.minY, tCy, b.maxY]) {
      for (const my of mYs) {
        const diff = ty - my;
        const abs = Math.abs(diff);
        if (abs < bestDyAbs) {
          bestDyAbs = abs;
          bestDy = diff;
          guideY = { pos: ty, target: b };
        }
      }
    }
  }

  const guides: SmartGuide[] = [];
  if (guideX) {
    guides.push({
      axis: 'x',
      pos: guideX.pos,
      from: Math.min(guideX.target.minY, movingBox.minY + bestDy),
      to: Math.max(guideX.target.maxY, movingBox.maxY + bestDy),
    });
  }
  if (guideY) {
    guides.push({
      axis: 'y',
      pos: guideY.pos,
      from: Math.min(guideY.target.minX, movingBox.minX + bestDx),
      to: Math.max(guideY.target.maxX, movingBox.maxX + bestDx),
    });
  }
  return { dx: bestDx, dy: bestDy, guides };
}

/**
 * Priority-ordered AutoCAD Object Snap resolver:
 * 1. Endpoint -> Intersection -> Midpoint -> Quadrant -> Center -> Perpendicular -> Nearest
 */
export function findBestSnap(
  raw: Point,
  floor: FloorPlanLayer,
  osnap: OsnapConfig,
  tolCm: number,
  anchor?: Point | null
): SnapResult | null {
  const walls = floor.walls;
  const areas = floor.areas || [];
  const sections = floor.sections || [];

  const checkCandidates = (pts: Point[], mode: OsnapMode): SnapResult | null => {
    if (!osnap[mode]) return null;
    let bestD = tolCm;
    let best: Point | null = null;
    for (const p of pts) {
      const d = Math.hypot(p.x - raw.x, p.y - raw.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best ? { x: best.x, y: best.y, mode } : null;
  };

  // 1. Endpoint (walls, area polygon vertices, section corners, furniture corners, existing measure endpoints)
  if (osnap.endpoint) {
    const pts: Point[] = [];
    for (const w of walls) {
      pts.push({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 });
    }
    for (const z of areas) {
      if (z.shape === 'rect') pts.push(...z.points);
    }
    for (const s of sections) {
      pts.push(
        { x: s.x, y: s.y },
        { x: s.x + s.width, y: s.y },
        { x: s.x + s.width, y: s.y + s.height },
        { x: s.x, y: s.y + s.height }
      );
    }
    for (const f of floor.furniture) {
      const hw = f.width / 2;
      const hh = f.depth / 2;
      const rad = (f.rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      for (const [lx, ly] of [
        [-hw, -hh],
        [hw, -hh],
        [hw, hh],
        [-hw, hh],
      ]) {
        pts.push({ x: f.x + lx * cos - ly * sin, y: f.y + lx * sin + ly * cos });
      }
    }
    for (const m of floor.measures) {
      pts.push({ x: m.x1, y: m.y1 }, { x: m.x2, y: m.y2 });
    }
    const hit = checkCandidates(pts, 'endpoint');
    if (hit) return hit;
  }

  // 2. Intersection (between any pair of walls)
  if (osnap.intersection && walls.length >= 2) {
    const pts: Point[] = [];
    for (let i = 0; i < walls.length; i++) {
      for (let j = i + 1; j < walls.length; j++) {
        const a = walls[i];
        const b = walls[j];
        const ip = segmentIntersection(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1, b.x2, b.y2);
        if (ip) pts.push(ip);
      }
    }
    const hit = checkCandidates(pts, 'intersection');
    if (hit) return hit;
  }

  // 3. Midpoint (walls, area polygon edges & section edges)
  if (osnap.midpoint) {
    const pts: Point[] = [];
    for (const w of walls) {
      pts.push({ x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2 });
    }
    for (const z of areas) {
      if (z.shape === 'rect' && z.points.length >= 3) {
        for (let i = 0; i < z.points.length; i++) {
          const a = z.points[i];
          const b = z.points[(i + 1) % z.points.length];
          pts.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        }
      }
    }
    for (const s of sections) {
      pts.push(
        { x: s.x + s.width / 2, y: s.y },
        { x: s.x + s.width, y: s.y + s.height / 2 },
        { x: s.x + s.width / 2, y: s.y + s.height },
        { x: s.x, y: s.y + s.height / 2 }
      );
    }
    const hit = checkCandidates(pts, 'midpoint');
    if (hit) return hit;
  }

  // 4. Quadrant (NSEW points of ellipse area zones & La Kinh compasses)
  if (osnap.quadrant) {
    const pts: Point[] = [];
    for (const z of areas) {
      if (z.shape === 'ellipse') {
        pts.push(
          { x: z.cx, y: z.cy - z.ry },
          { x: z.cx + z.rx, y: z.cy },
          { x: z.cx, y: z.cy + z.ry },
          { x: z.cx - z.rx, y: z.cy }
        );
      }
    }
    for (const c of floor.compasses) {
      pts.push(
        { x: c.x, y: c.y - c.radius },
        { x: c.x + c.radius, y: c.y },
        { x: c.x, y: c.y + c.radius },
        { x: c.x - c.radius, y: c.y }
      );
    }
    const hit = checkCandidates(pts, 'quadrant');
    if (hit) return hit;
  }

  // 5. Center (ellipse & rect area zones, compasses, flying stars, furniture, sections)
  if (osnap.center) {
    const pts: Point[] = [];
    for (const z of areas) {
      if (z.shape === 'ellipse') {
        pts.push({ x: z.cx, y: z.cy });
      } else {
        const b = getAreaZoneBBox(z);
        pts.push({ x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 });
      }
    }
    for (const s of sections) pts.push({ x: s.x + s.width / 2, y: s.y + s.height / 2 });
    for (const c of floor.compasses) pts.push({ x: c.x, y: c.y });
    for (const fs of floor.flyingStars) pts.push({ x: fs.x, y: fs.y });
    for (const f of floor.furniture) pts.push({ x: f.x, y: f.y });
    const hit = checkCandidates(pts, 'center');
    if (hit) return hit;
  }

  // 6. Perpendicular (foot of perpendicular from anchor onto any wall segment)
  if (osnap.perpendicular && anchor) {
    const pts: Point[] = [];
    for (const w of walls) {
      const proj = pointToSegment(anchor.x, anchor.y, w.x1, w.y1, w.x2, w.y2);
      if (proj.t > 0.01 && proj.t < 0.99) {
        pts.push({ x: proj.projX, y: proj.projY });
      }
    }
    const hit = checkCandidates(pts, 'perpendicular');
    if (hit) return hit;
  }

  // 7. Nearest (lowest priority fallback along any wall segment or polygon edge)
  if (osnap.nearest) {
    let bestD = tolCm * 0.9;
    let best: Point | null = null;
    for (const w of walls) {
      const proj = pointToSegment(raw.x, raw.y, w.x1, w.y1, w.x2, w.y2);
      if (proj.distance < bestD) {
        bestD = proj.distance;
        best = { x: proj.projX, y: proj.projY };
      }
    }
    for (const z of areas) {
      if (z.shape === 'rect' && z.points.length >= 3) {
        for (let i = 0; i < z.points.length; i++) {
          const a = z.points[i];
          const b = z.points[(i + 1) % z.points.length];
          const proj = pointToSegment(raw.x, raw.y, a.x, a.y, b.x, b.y);
          if (proj.distance < bestD) {
            bestD = proj.distance;
            best = { x: proj.projX, y: proj.projY };
          }
        }
      }
    }
    if (best) return { x: best.x, y: best.y, mode: 'nearest' };
  }

  return null;
}
