import { FloorPlanLayer, OsnapConfig, OsnapMode, Point, SnapResult } from '../types';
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

/** Exact segment-segment intersection in 2D (excludes endpoints within epsilon) */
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

  // 1. Endpoint (walls, area polygon vertices, existing measure endpoints)
  if (osnap.endpoint) {
    const pts: Point[] = [];
    for (const w of walls) {
      pts.push({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 });
    }
    for (const z of areas) {
      if (z.shape === 'rect') pts.push(...z.points);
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

  // 3. Midpoint (walls & area polygon edges)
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

  // 5. Center (ellipse area zones, compasses, flying stars, furniture)
  if (osnap.center) {
    const pts: Point[] = [];
    for (const z of areas) {
      if (z.shape === 'ellipse') pts.push({ x: z.cx, y: z.cy });
    }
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
