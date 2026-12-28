import { AreaZone, BBox, Point } from '../types';

/** Shoelace formula: area of polygon in cm² */
export function polygonAreaCm2(points: Point[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function ellipseAreaCm2(rx: number, ry: number): number {
  return Math.PI * Math.abs(rx) * Math.abs(ry);
}

export function polygonCentroid(points: Point[]): Point {
  if (points.length === 0) return { x: 0, y: 0 };
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return { x: x / points.length, y: y / points.length };
}

export function getAreaZoneAreaCm2(zone: AreaZone): number {
  return zone.shape === 'ellipse'
    ? ellipseAreaCm2(zone.rx, zone.ry)
    : polygonAreaCm2(zone.points);
}

export function getAreaZoneAreaM2(zone: AreaZone): number {
  return getAreaZoneAreaCm2(zone) / 10000;
}

export function getAreaZoneCentroid(zone: AreaZone): Point {
  if (zone.shape === 'ellipse') return { x: zone.cx, y: zone.cy };
  return polygonCentroid(zone.points);
}

export function pointInPolygon(pt: Point, points: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i].x;
    const yi = points[i].y;
    const xj = points[j].x;
    const yj = points[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointInEllipse(pt: Point, cx: number, cy: number, rx: number, ry: number): boolean {
  if (rx <= 0 || ry <= 0) return false;
  const nx = (pt.x - cx) / rx;
  const ny = (pt.y - cy) / ry;
  return nx * nx + ny * ny <= 1;
}

export function scalePolygonToArea(points: Point[], targetCm2: number): Point[] {
  const curArea = polygonAreaCm2(points);
  if (curArea < 1e-3 || targetCm2 <= 0) return points;
  const scale = Math.sqrt(targetCm2 / curArea);
  const c = polygonCentroid(points);
  return points.map((p) => ({
    x: c.x + (p.x - c.x) * scale,
    y: c.y + (p.y - c.y) * scale,
  }));
}

/** Smallest positive angle (0..180°) between rays V->P1 and V->P2 */
export function computeAngleDeg(
  vx: number,
  vy: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const a1 = Math.atan2(y1 - vy, x1 - vx);
  const a2 = Math.atan2(y2 - vy, x2 - vx);
  let diff = a2 - a1;
  while (diff <= -Math.PI) diff += Math.PI * 2;
  while (diff > Math.PI) diff -= Math.PI * 2;
  return Math.abs((diff * 180) / Math.PI);
}

/** Compute the smaller directed sweep from startAngle to endAngle */
export function getSweepAngles(
  vx: number,
  vy: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): { start: number; end: number; anticlockwise: boolean; deg: number } {
  const a1 = Math.atan2(y1 - vy, x1 - vx);
  const a2 = Math.atan2(y2 - vy, x2 - vx);
  let diff = a2 - a1;
  while (diff <= -Math.PI) diff += Math.PI * 2;
  while (diff > Math.PI) diff -= Math.PI * 2;
  return {
    start: a1,
    end: a1 + diff,
    anticlockwise: diff < 0,
    deg: Math.abs((diff * 180) / Math.PI),
  };
}

/** Compute average center of all walls on a floor (used to place dimensions outside) */
export function getWallsCenter(walls: { x1: number; y1: number; x2: number; y2: number }[]): Point | null {
  if (walls.length === 0) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const w of walls) {
    minX = Math.min(minX, w.x1, w.x2);
    maxX = Math.max(maxX, w.x1, w.x2);
    minY = Math.min(minY, w.y1, w.y2);
    maxY = Math.max(maxY, w.y1, w.y2);
  }
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

/** Axis-aligned bounding box of an AreaZone (rect/polygon or ellipse) */
export function getAreaZoneBBox(zone: AreaZone): BBox {
  if (zone.shape === 'ellipse') {
    return {
      minX: zone.cx - zone.rx,
      minY: zone.cy - zone.ry,
      maxX: zone.cx + zone.rx,
      maxY: zone.cy + zone.ry,
    };
  }
  if (zone.points.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of zone.points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY };
}

/** Map polygon points proportionally from oldBox into newBox */
export function scalePointsToBBox(points: Point[], oldBox: BBox, newBox: BBox): Point[] {
  const oldW = oldBox.maxX - oldBox.minX;
  const oldH = oldBox.maxY - oldBox.minY;
  const newW = newBox.maxX - newBox.minX;
  const newH = newBox.maxY - newBox.minY;
  return points.map((p) => {
    const nx = oldW > 1e-4 ? (p.x - oldBox.minX) / oldW : 0.5;
    const ny = oldH > 1e-4 ? (p.y - oldBox.minY) / oldH : 0.5;
    return {
      x: newBox.minX + nx * newW,
      y: newBox.minY + ny * newH,
    };
  });
}

/** Convert an ellipse into a smooth editable polygon with N vertices */
export function ellipseToPolygon(cx: number, cy: number, rx: number, ry: number, segments = 12): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < segments; i++) {
    const angle = (i * Math.PI * 2) / segments - Math.PI / 2;
    pts.push({
      x: Math.round((cx + Math.cos(angle) * rx) * 10) / 10,
      y: Math.round((cy + Math.sin(angle) * ry) * 10) / 10,
    });
  }
  return pts;
}

/** Return the 4 cardinal anchor points of an ellipse: N, E, S, W */
export function getEllipseAnchors(zone: AreaZone): Point[] {
  return [
    { x: zone.cx, y: zone.cy - zone.ry },
    { x: zone.cx + zone.rx, y: zone.cy },
    { x: zone.cx, y: zone.cy + zone.ry },
    { x: zone.cx - zone.rx, y: zone.cy },
  ];
}

/** Resize one polygon edge from point[edgeIndex] -> point[edgeIndex+1] to an exact target length */
export function setPolygonEdgeLength(points: Point[], edgeIndex: number, targetLenCm: number): Point[] {
  if (points.length < 3 || edgeIndex < 0 || edgeIndex >= points.length || targetLenCm < 1) return points;
  const i1 = edgeIndex;
  const i2 = (edgeIndex + 1) % points.length;
  const p1 = points[i1];
  const p2 = points[i2];
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const curLen = Math.hypot(dx, dy);
  if (curLen < 1e-4) return points;
  const scale = targetLenCm / curLen;
  const newP2 = {
    x: Math.round((p1.x + dx * scale) * 10) / 10,
    y: Math.round((p1.y + dy * scale) * 10) / 10,
  };
  return points.map((p, idx) => (idx === i2 ? newP2 : p));
}
