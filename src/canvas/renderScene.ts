import {
  CompassItem,
  FloorPlanLayer,
  FlyingStarGrid,
  FurnitureItem,
  Opening,
  Point,
  Selection,
  Unit,
  Wall,
  isSelected,
} from '../types';
import { Camera } from '../store/usePlanStore';
import { formatLength, pointToSegment } from '../utils/units';
import { DIRECTIONS_8, ELEMENT_COLORS, MOUNTAINS_24 } from '../data/fengshui';
import { calculateFlyingStars, getStarColor } from '../data/flyingStars';

export interface RenderOptions {
  width: number;
  height: number;
  dpr: number;
  camera: Camera;
  unit: Unit;
  floor: FloorPlanLayer;
  underlayFloor?: FloorPlanLayer | null;
  background?: {
    img: HTMLImageElement;
    x: number;
    y: number;
    width: number;
    height: number;
    opacity: number;
    visible: boolean;
  } | null;
  selection: Selection;
  showDimensions: boolean;
  gridSize: number;
  previewWall?: { x1: number; y1: number; x2: number; y2: number; thickness: number } | null;
  previewRoom?: { x1: number; y1: number; x2: number; y2: number } | null;
  previewMeasure?: { x1: number; y1: number; x2: number; y2: number } | null;
  hoverOpening?: { wall: Wall; t: number; width: number; type: Opening['type'] } | null;
  snapPoint?: Point | null;
  hoveredWallId?: string | null;
  marqueeRect?: { x1: number; y1: number; x2: number; y2: number } | null;
}

export function worldToScreen(wx: number, wy: number, cam: Camera, width: number, height: number): Point {
  return {
    x: (wx - cam.x) * cam.zoom + width / 2,
    y: (wy - cam.y) * cam.zoom + height / 2,
  };
}

export function screenToWorld(sx: number, sy: number, cam: Camera, width: number, height: number): Point {
  return {
    x: (sx - width / 2) / cam.zoom + cam.x,
    y: (sy - height / 2) / cam.zoom + cam.y,
  };
}

export function renderScene(ctx: CanvasRenderingContext2D, opts: RenderOptions) {
  const { width, height, dpr, camera, unit, floor, underlayFloor, selection, showDimensions } = opts;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Dark blueprint background
  ctx.fillStyle = '#0b1120';
  ctx.fillRect(0, 0, width, height);

  drawGrid(ctx, width, height, camera);

  // World coordinate space (1 unit = 1 cm)
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  // Origin crosshair
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 1.5 / camera.zoom;
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(40, 0);
  ctx.moveTo(0, -40);
  ctx.lineTo(0, 40);
  ctx.stroke();

  // Optional background image for tracing
  if (opts.background && opts.background.visible && opts.background.img.complete) {
    ctx.save();
    ctx.globalAlpha = opts.background.opacity;
    ctx.drawImage(
      opts.background.img,
      opts.background.x,
      opts.background.y,
      opts.background.width,
      opts.background.height
    );
    ctx.restore();
  }

  // Optional lower floor underlay (ghost)
  if (underlayFloor) {
    ctx.save();
    ctx.globalAlpha = 0.22;
    for (const w of underlayFloor.walls) {
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = w.thickness;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(w.x1, w.y1);
      ctx.lineTo(w.x2, w.y2);
      ctx.stroke();
    }
    for (const f of underlayFloor.furniture) {
      drawFurniture(ctx, f, false, camera.zoom, false, true);
    }
    ctx.restore();
  }

  // Furniture
  for (const item of floor.furniture) {
    const selected = isSelected(selection, 'furniture', item.id);
    drawFurniture(ctx, item, selected, camera.zoom, selection.length === 1, false);
  }

  // Walls
  for (const wall of floor.walls) {
    const selected = isSelected(selection, 'wall', wall.id);
    const hovered = opts.hoveredWallId === wall.id;
    drawWall(ctx, wall, selected, hovered, camera.zoom, selection.length === 1);
  }

  // Openings
  for (const opening of floor.openings) {
    const wall = floor.walls.find((w) => w.id === opening.wallId);
    if (!wall) continue;
    const selected = isSelected(selection, 'opening', opening.id);
    drawOpening(ctx, wall, opening, selected, camera.zoom, false);
  }

  if (opts.hoverOpening) {
    const { wall, t, width: ow, type } = opts.hoverOpening;
    drawOpening(
      ctx,
      wall,
      { id: 'preview', wallId: wall.id, t, width: ow, type, flipH: false, flipV: false },
      false,
      camera.zoom,
      true
    );
  }

  // Auto wall dimensions
  if (showDimensions) {
    for (const wall of floor.walls) {
      drawWallDimension(ctx, wall, unit, camera.zoom);
    }
  }

  // Manual measure lines
  for (const m of floor.measures) {
    const selected = isSelected(selection, 'measure', m.id);
    drawMeasureLine(ctx, m.x1, m.y1, m.x2, m.y2, unit, camera.zoom, selected);
  }

  // Text labels
  for (const label of floor.labels) {
    const selected = isSelected(selection, 'label', label.id);
    drawLabel(ctx, label.x, label.y, label.text, label.fontSize, label.color || '#cbd5e1', selected, camera.zoom);
  }

  // Cửu Cung Phi Tinh (Flying Stars 3×3 grids)
  for (const fs of floor.flyingStars) {
    const selected = isSelected(selection, 'flyingStar', fs.id);
    drawFlyingStarGrid(ctx, fs, selected, camera.zoom, selection.length === 1);
  }

  // Multiple La Kinh Compasses
  for (const c of floor.compasses) {
    const selected = isSelected(selection, 'compass', c.id);
    drawCompass(ctx, c, selected, camera.zoom, selection.length === 1);
  }

  // Previews
  if (opts.previewWall) {
    const pw = opts.previewWall;
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = pw.thickness;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pw.x1, pw.y1);
    ctx.lineTo(pw.x2, pw.y2);
    ctx.stroke();
    ctx.restore();
    drawMeasureLine(ctx, pw.x1, pw.y1, pw.x2, pw.y2, unit, camera.zoom, true);
  }

  if (opts.previewRoom) {
    const { x1, y1, x2, y2 } = opts.previewRoom;
    const minX = Math.min(x1, x2);
    const minY = Math.min(y1, y2);
    const rw = Math.abs(x2 - x1);
    const rh = Math.abs(y2 - y1);
    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.1)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2 / camera.zoom;
    ctx.setLineDash([8 / camera.zoom, 6 / camera.zoom]);
    ctx.fillRect(minX, minY, rw, rh);
    ctx.strokeRect(minX, minY, rw, rh);
    ctx.setLineDash([]);
    const areaM2 = (rw * rh) / 10000;
    const txt = `${formatLength(rw, unit)} × ${formatLength(rh, unit)}  (${areaM2.toFixed(2)} m²)`;
    drawPillText(ctx, minX + rw / 2, minY + rh / 2, txt, '#0ea5e9', '#ffffff', camera.zoom);
    ctx.restore();
  }

  if (opts.previewMeasure) {
    const pm = opts.previewMeasure;
    drawMeasureLine(ctx, pm.x1, pm.y1, pm.x2, pm.y2, unit, camera.zoom, true);
  }

  if (opts.marqueeRect) {
    const { x1, y1, x2, y2 } = opts.marqueeRect;
    const rx = Math.min(x1, x2);
    const ry = Math.min(y1, y2);
    const rw = Math.abs(x2 - x1);
    const rh = Math.abs(y2 - y1);
    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5 / camera.zoom;
    ctx.setLineDash([5 / camera.zoom, 4 / camera.zoom]);
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.restore();
  }

  // Snap point indicator
  if (opts.snapPoint) {
    const sp = opts.snapPoint;
    const r = 6 / camera.zoom;
    ctx.save();
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2 / camera.zoom;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
}

function drawGrid(ctx: CanvasRenderingContext2D, width: number, height: number, cam: Camera) {
  const targetPx = 36;
  const rawCm = targetPx / cam.zoom;
  const niceSteps = [5, 10, 20, 25, 50, 100, 200, 500];
  let minorCm = niceSteps[niceSteps.length - 1];
  for (const s of niceSteps) {
    if (s >= rawCm) {
      minorCm = s;
      break;
    }
  }
  const majorCm = minorCm * 5;
  const topLeft = screenToWorld(0, 0, cam, width, height);
  const botRight = screenToWorld(width, height, cam, width, height);

  const startX = Math.floor(topLeft.x / minorCm) * minorCm;
  const startY = Math.floor(topLeft.y / minorCm) * minorCm;

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = startX; x <= botRight.x; x += minorCm) {
    const sx = (x - cam.x) * cam.zoom + width / 2;
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, height);
  }
  for (let y = startY; y <= botRight.y; y += minorCm) {
    const sy = (y - cam.y) * cam.zoom + height / 2;
    ctx.moveTo(0, sy);
    ctx.lineTo(width, sy);
  }
  ctx.stroke();

  const majorStartX = Math.floor(topLeft.x / majorCm) * majorCm;
  const majorStartY = Math.floor(topLeft.y / majorCm) * majorCm;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = majorStartX; x <= botRight.x; x += majorCm) {
    const sx = (x - cam.x) * cam.zoom + width / 2;
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, height);
  }
  for (let y = majorStartY; y <= botRight.y; y += majorCm) {
    const sy = (y - cam.y) * cam.zoom + height / 2;
    ctx.moveTo(0, sy);
    ctx.lineTo(width, sy);
  }
  ctx.stroke();
}

function drawWall(
  ctx: CanvasRenderingContext2D,
  wall: Wall,
  selected: boolean,
  hovered: boolean,
  zoom: number,
  showHandles = true
) {
  ctx.save();
  ctx.strokeStyle = selected ? '#38bdf8' : hovered ? '#7dd3fc' : wall.groupId ? '#a5b4fc' : '#94a3b8';
  ctx.lineWidth = wall.thickness + (selected ? 4 : 2) / zoom;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(wall.x1, wall.y1);
  ctx.lineTo(wall.x2, wall.y2);
  ctx.stroke();

  ctx.strokeStyle = selected ? '#0c4a6e' : wall.color || '#cbd5e1';
  ctx.lineWidth = wall.thickness;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(wall.x1, wall.y1);
  ctx.lineTo(wall.x2, wall.y2);
  ctx.stroke();

  if (selected && showHandles) {
    const r = 6 / zoom;
    for (const pt of [
      { x: wall.x1, y: wall.y1 },
      { x: wall.x2, y: wall.y2 },
    ]) {
      ctx.fillStyle = '#0ea5e9';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 / zoom;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawOpening(
  ctx: CanvasRenderingContext2D,
  wall: Wall,
  op: Opening,
  selected: boolean,
  zoom: number,
  isPreview: boolean
) {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;

  const angle = Math.atan2(dy, dx);
  const cx = wall.x1 + dx * op.t;
  const cy = wall.y1 + dy * op.t;
  const halfW = Math.min(op.width, len - 4) / 2;
  const thick = wall.thickness;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  if (isPreview) ctx.globalAlpha = 0.7;

  ctx.fillStyle = '#0b1120';
  ctx.fillRect(-halfW, -thick / 2 - 2 / zoom, halfW * 2, thick + 4 / zoom);

  if (selected) {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2 / zoom;
    ctx.strokeRect(-halfW - 2 / zoom, -thick / 2 - 4 / zoom, halfW * 2 + 4 / zoom, thick + 8 / zoom);
  }

  const lineColor = selected ? '#38bdf8' : isPreview ? '#22d3ee' : '#f8fafc';
  const arcColor = selected ? 'rgba(56,189,248,0.8)' : 'rgba(148,163,184,0.65)';

  if (op.type === 'window') {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2 / zoom;
    ctx.strokeRect(-halfW, -thick / 2, halfW * 2, thick);
    ctx.beginPath();
    ctx.moveTo(-halfW, -thick * 0.15);
    ctx.lineTo(halfW, -thick * 0.15);
    ctx.moveTo(-halfW, thick * 0.15);
    ctx.lineTo(halfW, thick * 0.15);
    ctx.stroke();
  } else if (op.type === 'sliding-door') {
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 3 / zoom;
    ctx.beginPath();
    ctx.moveTo(-halfW, -thick * 0.2);
    ctx.lineTo(halfW * 0.1, -thick * 0.2);
    ctx.moveTo(-halfW * 0.1, thick * 0.2);
    ctx.lineTo(halfW, thick * 0.2);
    ctx.stroke();
  } else if (op.type === 'double-door') {
    const dirY = op.flipV ? -1 : 1;
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 3 / zoom;
    ctx.beginPath();
    ctx.moveTo(-halfW, 0);
    ctx.lineTo(-halfW, dirY * halfW);
    ctx.moveTo(halfW, 0);
    ctx.lineTo(halfW, dirY * halfW);
    ctx.stroke();
    ctx.strokeStyle = arcColor;
    ctx.lineWidth = 1.3 / zoom;
    ctx.setLineDash([4 / zoom, 3 / zoom]);
    ctx.beginPath();
    ctx.arc(-halfW, 0, halfW, dirY > 0 ? 0 : -Math.PI / 2, dirY > 0 ? Math.PI / 2 : 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(halfW, 0, halfW, dirY > 0 ? Math.PI / 2 : Math.PI, dirY > 0 ? Math.PI : Math.PI * 1.5);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    const dirX = op.flipH ? -1 : 1;
    const dirY = op.flipV ? -1 : 1;
    const hingeX = dirX > 0 ? -halfW : halfW;
    const leafLen = halfW * 2;
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 3 / zoom;
    ctx.beginPath();
    ctx.moveTo(hingeX, 0);
    ctx.lineTo(hingeX, dirY * leafLen);
    ctx.stroke();
    ctx.strokeStyle = arcColor;
    ctx.lineWidth = 1.3 / zoom;
    ctx.setLineDash([4 / zoom, 3 / zoom]);
    ctx.beginPath();
    if (dirX > 0 && dirY > 0) ctx.arc(hingeX, 0, leafLen, 0, Math.PI / 2);
    else if (dirX > 0 && dirY < 0) ctx.arc(hingeX, 0, leafLen, -Math.PI / 2, 0);
    else if (dirX < 0 && dirY > 0) ctx.arc(hingeX, 0, leafLen, Math.PI / 2, Math.PI);
    else ctx.arc(hingeX, 0, leafLen, Math.PI, Math.PI * 1.5);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function drawChair(ctx: CanvasRenderingContext2D, cx: number, cy: number, cw: number, ch: number, facing: 'down' | 'up' | 'right', stroke: string) {
  ctx.save();
  ctx.translate(cx, cy);
  if (facing === 'up') ctx.rotate(Math.PI);
  if (facing === 'right') ctx.rotate(-Math.PI / 2);
  // Seat
  ctx.fillStyle = '#57361d';
  ctx.strokeStyle = stroke;
  ctx.beginPath();
  ctx.roundRect(-cw / 2, -ch / 2, cw, ch, 4);
  ctx.fill();
  ctx.stroke();
  // Curved backrest bar
  ctx.fillStyle = '#92400e';
  ctx.beginPath();
  ctx.roundRect(-cw / 2, -ch / 2, cw, ch * 0.28, 3);
  ctx.fill();
  ctx.restore();
}

function drawSelectionBoxWithHandles(
  ctx: CanvasRenderingContext2D,
  w: number,
  d: number,
  zoom: number,
  showHandles: boolean,
  color = '#38bdf8'
) {
  const hw = w / 2;
  const hd = d / 2;
  const pad = 4 / zoom;

  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8 / zoom;
  ctx.setLineDash([5 / zoom, 4 / zoom]);
  ctx.strokeRect(-hw - pad, -hd - pad, w + pad * 2, d + pad * 2);
  ctx.setLineDash([]);

  if (!showHandles) return;

  // 4 corner resize handles (scale freely with mouse)
  const hs = 8 / zoom;
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8 / zoom;
  for (const [cx, cy] of [
    [-hw - pad, -hd - pad],
    [hw + pad, -hd - pad],
    [hw + pad, hd + pad],
    [-hw - pad, hd + pad],
  ]) {
    ctx.fillRect(cx - hs / 2, cy - hs / 2, hs, hs);
    ctx.strokeRect(cx - hs / 2, cy - hs / 2, hs, hs);
  }

  // Rotation knob at top
  const handleY = -hd - 24 / zoom;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -hd - pad);
  ctx.lineTo(0, handleY);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5 / zoom;
  ctx.beginPath();
  ctx.arc(0, handleY, 6 / zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawFurniture(
  ctx: CanvasRenderingContext2D,
  item: FurnitureItem,
  selected: boolean,
  zoom: number,
  showHandles = true,
  isGhost = false
) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate((item.rotation * Math.PI) / 180);

  const w = item.width;
  const d = item.depth;
  const hw = w / 2;
  const hd = d / 2;
  const strokeColor = selected ? '#38bdf8' : isGhost ? '#64748b' : item.stroke;

  ctx.lineWidth = (selected ? 2.2 : 1.4) / zoom;

  if (isGhost) {
    ctx.fillStyle = 'rgba(100,116,139,0.2)';
    ctx.strokeStyle = '#64748b';
    ctx.beginPath();
    ctx.roundRect(-hw, -hd, w, d, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  switch (item.icon) {
    case 'dining-6': {
      // Table + 6 chairs tucked cleanly on top & bottom (3 each side)
      const tableH = d * 0.56;
      const chairW = Math.min(w * 0.22, 34);
      const chairH = Math.min(d * 0.22, 26);
      const offsets = [-w * 0.3, 0, w * 0.3];
      for (const ox of offsets) {
        drawChair(ctx, ox, -tableH / 2 - chairH * 0.42, chairW, chairH, 'down', strokeColor);
        drawChair(ctx, ox, tableH / 2 + chairH * 0.42, chairW, chairH, 'up', strokeColor);
      }
      // Wooden table surface
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw + 2, -tableH / 2, w - 4, tableH, 6);
      ctx.fill();
      ctx.stroke();
      // Decorative table runner / beveled inner border
      ctx.strokeStyle = 'rgba(253,224,71,0.3)';
      ctx.strokeRect(-hw + 10, -tableH / 2 + 8, w - 20, tableH - 16);
      break;
    }

    case 'sofa-l': {
      // True L-shaped sectional sofa
      const arm = Math.min(18, w * 0.08);
      const back = Math.min(20, d * 0.14);
      const mainD = Math.min(82, d * 0.52);
      const chaiseW = Math.min(85, w * 0.33);

      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.moveTo(-hw, -hd);
      ctx.lineTo(hw, -hd);
      ctx.lineTo(hw, -hd + mainD);
      ctx.lineTo(-hw + chaiseW, -hd + mainD);
      ctx.lineTo(-hw + chaiseW, hd);
      ctx.lineTo(-hw, hd);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Backrests
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(-hw, -hd, w, back);
      ctx.fillRect(-hw, -hd, arm, d);
      ctx.fillRect(hw - arm, -hd, arm, mainD);

      // Seat cushion divider lines
      ctx.strokeStyle = 'rgba(226,232,240,0.32)';
      ctx.beginPath();
      const seatX1 = -hw + chaiseW;
      const seatX2 = -hw + chaiseW + (w - chaiseW - arm) / 2;
      ctx.moveTo(seatX1, -hd + back);
      ctx.lineTo(seatX1, -hd + mainD);
      ctx.moveTo(seatX2, -hd + back);
      ctx.lineTo(seatX2, -hd + mainD);
      ctx.stroke();

      // Throw pillows
      ctx.fillStyle = 'rgba(56,189,248,0.45)';
      ctx.beginPath();
      ctx.roundRect(-hw + arm + 4, -hd + back + 4, 22, 14, 4);
      ctx.roundRect(hw - arm - 26, -hd + back + 4, 22, 14, 4);
      ctx.fill();
      break;
    }

    case 'sofa': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d, 8);
      ctx.fill();
      ctx.stroke();
      const arm = Math.min(18, w * 0.09);
      const back = Math.min(20, d * 0.26);
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(-hw + 2, -hd + 2, w - 4, back);
      ctx.fillRect(-hw + 2, -hd + 2, arm, d - 4);
      ctx.fillRect(hw - arm - 2, -hd + 2, arm, d - 4);
      // 3 cushion seams
      const innerW = w - arm * 2;
      ctx.strokeStyle = 'rgba(226,232,240,0.32)';
      for (let i = 1; i < 3; i++) {
        const sx = -hw + arm + (innerW / 3) * i;
        ctx.beginPath();
        ctx.moveTo(sx, -hd + back);
        ctx.lineTo(sx, hd - 3);
        ctx.stroke();
      }
      // Throw pillows
      ctx.fillStyle = 'rgba(251,191,36,0.4)';
      ctx.beginPath();
      ctx.roundRect(-hw + arm + 4, -hd + back + 4, 20, 14, 4);
      ctx.roundRect(hw - arm - 24, -hd + back + 4, 20, 14, 4);
      ctx.fill();
      break;
    }

    case 'bed':
    case 'bed-single': {
      // Frame & headboard
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#475569';
      ctx.fillRect(-hw, -hd, w, 12);
      // Mattress
      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.roundRect(-hw + 4, -hd + 12, w - 8, d - 16, 4);
      ctx.fill();
      // Blanket with folded top sheet
      ctx.fillStyle = 'rgba(226,232,240,0.14)';
      ctx.beginPath();
      ctx.roundRect(-hw + 5, -hd + d * 0.34, w - 10, d * 0.62, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(226,232,240,0.45)';
      ctx.beginPath();
      ctx.moveTo(-hw + 6, -hd + d * 0.34);
      ctx.lineTo(hw - 6, -hd + d * 0.34);
      ctx.moveTo(-hw + 6, -hd + d * 0.42);
      ctx.lineTo(hw - 6, -hd + d * 0.42);
      ctx.stroke();
      // Pillows
      ctx.fillStyle = 'rgba(241,245,249,0.9)';
      const ph = d * 0.16;
      if (item.icon === 'bed-single') {
        ctx.beginPath();
        ctx.roundRect(-w * 0.34, -hd + 18, w * 0.68, ph, 5);
        ctx.fill();
      } else {
        const pw = (w - 28) / 2;
        ctx.beginPath();
        ctx.roundRect(-hw + 10, -hd + 18, pw, ph, 5);
        ctx.roundRect(4, -hd + 18, pw, ph, 5);
        ctx.fill();
      }
      break;
    }

    case 'desk': {
      // Desk surface
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d * 0.72, 4);
      ctx.fill();
      ctx.stroke();
      // Monitor & keyboard
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-w * 0.22, -hd + 6, w * 0.44, 7);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(-w * 0.18, -hd + 18, w * 0.36, 10);
      // Swivel office chair tucked in front
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(0, hd - 14, Math.min(18, d * 0.28), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'kitchen': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d, 3);
      ctx.fill();
      ctx.stroke();
      // 2-burner induction stove + grates
      const r = Math.min(11, d * 0.18);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-w * 0.38, -d * 0.38, w * 0.36, d * 0.76);
      ctx.strokeStyle = 'rgba(248,113,113,0.9)';
      for (const bx of [-w * 0.28, -w * 0.12]) {
        ctx.beginPath();
        ctx.arc(bx, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(bx, 0, r * 0.45, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Double sink basin + faucet
      ctx.strokeStyle = 'rgba(56,189,248,0.85)';
      ctx.strokeRect(w * 0.06, -d * 0.36, w * 0.18, d * 0.72);
      ctx.strokeRect(w * 0.26, -d * 0.36, w * 0.18, d * 0.72);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(w * 0.25, -d * 0.3, 3.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'table': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d, 6);
      ctx.fill();
      ctx.stroke();
      // Glass inner rim & tea tray
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.strokeRect(-hw + 8, -hd + 8, w - 16, d - 16);
      ctx.fillStyle = 'rgba(251,191,36,0.25)';
      ctx.beginPath();
      ctx.roundRect(-16, -10, 32, 20, 4);
      ctx.fill();
      break;
    }

    case 'tv': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d, 3);
      ctx.fill();
      ctx.stroke();
      // Flatscreen TV bar
      ctx.fillStyle = '#020617';
      ctx.strokeStyle = '#38bdf8';
      ctx.fillRect(-w * 0.42, -5, w * 0.84, 10);
      ctx.strokeRect(-w * 0.42, -5, w * 0.84, 10);
      break;
    }

    case 'sink': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d, 5);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(0, 2, w * 0.36, d * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, -hd + 8, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'toilet': {
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = strokeColor;
      // Cistern tank
      ctx.beginPath();
      ctx.roundRect(-hw + 2, -hd, w - 4, d * 0.3, 4);
      ctx.fill();
      ctx.stroke();
      // Flush button
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(0, -hd + d * 0.15, 3, 0, Math.PI * 2);
      ctx.fill();
      // Bowl
      ctx.fillStyle = 'rgba(226,232,240,0.22)';
      ctx.beginPath();
      ctx.ellipse(0, d * 0.14, w * 0.4, d * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, d * 0.14, w * 0.25, d * 0.21, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'shower': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.fillRect(-hw, -hd, w, d);
      ctx.strokeRect(-hw, -hd, w, d);
      ctx.beginPath();
      ctx.moveTo(-hw, -hd);
      ctx.lineTo(hw, hd);
      ctx.moveTo(hw, -hd);
      ctx.lineTo(-hw, hd);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'stairs': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.fillRect(-hw, -hd, w, d);
      ctx.strokeRect(-hw, -hd, w, d);
      const steps = Math.max(5, Math.floor(d / 24));
      const stepH = d / steps;
      ctx.beginPath();
      for (let i = 1; i < steps; i++) {
        ctx.moveTo(-hw, -hd + i * stepH);
        ctx.lineTo(hw, -hd + i * stepH);
      }
      ctx.stroke();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2 / zoom;
      ctx.beginPath();
      ctx.moveTo(0, hd - 16);
      ctx.lineTo(0, -hd + 16);
      ctx.lineTo(-10, -hd + 30);
      ctx.moveTo(0, -hd + 16);
      ctx.lineTo(10, -hd + 30);
      ctx.stroke();
      break;
    }

    case 'altar': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = '#fbbf24';
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d, 3);
      ctx.fill();
      ctx.stroke();
      // Inner carved brass frame
      ctx.lineWidth = 1.2 / zoom;
      ctx.strokeRect(-hw + 5, -hd + 5, w - 10, d - 10);
      // Central bát hương (incense bowl)
      const br = Math.min(10, w * 0.11, d * 0.18);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, hd * 0.1, br, 0, Math.PI * 2);
      ctx.fill();
      // Two candlesticks / oil lamps
      ctx.fillStyle = '#f87171';
      ctx.beginPath();
      ctx.arc(-w * 0.28, -hd * 0.08, br * 0.55, 0, Math.PI * 2);
      ctx.arc(w * 0.28, -hd * 0.08, br * 0.55, 0, Math.PI * 2);
      ctx.fill();
      // Front trim
      ctx.fillStyle = 'rgba(251,191,36,0.55)';
      ctx.fillRect(-hw + 8, hd - 5, w - 16, 4);
      break;
    }

    case 'plant': {
      // Ceramic pot
      ctx.fillStyle = '#7c2d12';
      ctx.strokeStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(w, d) * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Layered radiating tropical leaves
      const r = Math.min(w, d) * 0.42;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = i % 2 === 0 ? '#16a34a' : '#22c55e';
        ctx.beginPath();
        ctx.ellipse(r * 0.45, 0, r * 0.5, r * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'wardrobe': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.fillRect(-hw, -hd, w, d);
      ctx.strokeRect(-hw, -hd, w, d);
      // Hanger rail
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.moveTo(-hw + 8, 0);
      ctx.lineTo(hw - 8, 0);
      ctx.stroke();
      // Sliding door line
      ctx.beginPath();
      ctx.moveTo(0, -hd);
      ctx.lineTo(0, hd);
      ctx.stroke();
      break;
    }

    case 'fridge': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d, 5);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, hd - 10);
      ctx.lineTo(0, hd);
      ctx.moveTo(-hw, hd - 10);
      ctx.lineTo(hw, hd - 10);
      ctx.stroke();
      break;
    }

    case 'column': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.fillRect(-hw, -hd, w, d);
      ctx.strokeRect(-hw, -hd, w, d);
      ctx.beginPath();
      ctx.moveTo(-hw, -hd);
      ctx.lineTo(hw, hd);
      ctx.moveTo(hw, -hd);
      ctx.lineTo(-hw, hd);
      ctx.stroke();
      break;
    }

    default:
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.fillRect(-hw, -hd, w, d);
      ctx.strokeRect(-hw, -hd, w, d);
      break;
  }

  // Group indicator dot
  if (item.groupId) {
    ctx.fillStyle = '#818cf8';
    ctx.beginPath();
    ctx.arc(hw - 6, -hd + 6, 3.5 / zoom, 0, Math.PI * 2);
    ctx.fill();
  }

  // Selection box + 4 corner scale handles + top rotation knob
  if (selected) {
    drawSelectionBoxWithHandles(ctx, w, d, zoom, showHandles, '#38bdf8');
  }

  ctx.restore();
}

function drawWallDimension(ctx: CanvasRenderingContext2D, wall: Wall, unit: Unit, zoom: number) {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const len = Math.hypot(dx, dy);
  if (len < 30 || len * zoom < 34) return;

  const angle = Math.atan2(dy, dx);
  const nx = -dy / len;
  const ny = dx / len;
  const offset = wall.thickness / 2 + 24 / zoom;
  const mx = (wall.x1 + wall.x2) / 2 + nx * offset;
  const my = (wall.y1 + wall.y2) / 2 + ny * offset;

  ctx.save();
  ctx.translate(mx, my);
  let textAngle = angle;
  if (textAngle > Math.PI / 2 || textAngle < -Math.PI / 2) textAngle += Math.PI;
  ctx.rotate(textAngle);

  const label = formatLength(len, unit);
  const fontSize = 11 / zoom;
  ctx.font = `600 ${fontSize}px Inter, sans-serif`;
  const tw = ctx.measureText(label).width;
  const padX = 5 / zoom;
  const padY = 2.5 / zoom;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
  ctx.lineWidth = 1 / zoom;
  ctx.beginPath();
  ctx.roundRect(-tw / 2 - padX, -fontSize / 2 - padY, tw + padX * 2, fontSize + padY * 2, 4 / zoom);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#e2e8f0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 0.5 / zoom);
  ctx.restore();
}

function drawMeasureLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  unit: Unit,
  zoom: number,
  highlight: boolean
) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1) return;
  ctx.save();
  ctx.strokeStyle = highlight ? '#38bdf8' : '#fbbf24';
  ctx.lineWidth = 1.6 / zoom;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  const r = 4 / zoom;
  for (const [px, py] of [
    [x1, y1],
    [x2, y2],
  ]) {
    ctx.fillStyle = highlight ? '#38bdf8' : '#fbbf24';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  drawPillText(ctx, (x1 + x2) / 2, (y1 + y2) / 2, formatLength(len, unit), highlight ? '#0369a1' : '#78350f', '#fefce8', zoom);
  ctx.restore();
}

function drawPillText(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, bg: string, fg: string, zoom: number) {
  ctx.save();
  const fontSize = 12 / zoom;
  ctx.font = `600 ${fontSize}px Inter, sans-serif`;
  const tw = ctx.measureText(text).width;
  const px = 7 / zoom;
  const py = 4 / zoom;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x - tw / 2 - px, y - fontSize / 2 - py, tw + px * 2, fontSize + py * 2, 5 / zoom);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5 / zoom);
  ctx.restore();
}

function drawLabel(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, fontSize: number, color: string, selected: boolean, zoom: number) {
  ctx.save();
  ctx.font = `700 ${fontSize}px Inter, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = ctx.measureText(text).width;
  if (selected) {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5 / zoom;
    ctx.setLineDash([4 / zoom, 3 / zoom]);
    ctx.strokeRect(x - tw / 2 - 8, y - fontSize * 0.75, tw + 16, fontSize * 1.5);
    ctx.setLineDash([]);
  }
  ctx.fillStyle = 'rgba(11, 17, 32, 0.65)';
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = selected ? '#7dd3fc' : color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/**
 * Cửu Cung Phi Tinh (Huyền Không Phi Tinh 3×3 Grid) scaled to fit ANY house footprint!
 */
function drawFlyingStarGrid(
  ctx: CanvasRenderingContext2D,
  fs: FlyingStarGrid,
  selected: boolean,
  zoom: number,
  showHandles: boolean
) {
  const { x, y, width, height, rotation, opacity, period, facingDegree } = fs;
  const hw = width / 2;
  const hd = height / 2;
  const cellW = width / 3;
  const cellH = height / 3;

  const data = calculateFlyingStars(period, facingDegree);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.globalAlpha = opacity;

  // Translucent backdrop
  ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
  ctx.fillRect(-hw, -hd, width, height);

  // Outer border & 3x3 internal grid lines
  ctx.strokeStyle = selected ? '#38bdf8' : 'rgba(167, 139, 250, 0.85)';
  ctx.lineWidth = (selected ? 2.4 : 1.8) / zoom;
  ctx.strokeRect(-hw, -hd, width, height);

  ctx.lineWidth = 1.2 / zoom;
  ctx.beginPath();
  for (let i = 1; i <= 2; i++) {
    ctx.moveTo(-hw + cellW * i, -hd);
    ctx.lineTo(-hw + cellW * i, hd);
    ctx.moveTo(-hw, -hd + cellH * i);
    ctx.lineTo(hw, -hd + cellH * i);
  }
  ctx.stroke();

  // Draw stars in each of the 9 palaces
  const baseFont = Math.max(10, Math.min(cellW, cellH) * 0.24);
  for (const p of data.palaces) {
    const cx = -hw + p.col * cellW + cellW / 2;
    const cy = -hd + p.row * cellH + cellH / 2;

    // Highlight palace subtly if it contains Current Period star
    if (p.facing === period || p.mountain === period) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.08)';
      ctx.fillRect(-hw + p.col * cellW + 1, -hd + p.row * cellH + 1, cellW - 2, cellH - 2);
    }

    // Palace name & direction at bottom
    ctx.font = `600 ${Math.max(8, baseFont * 0.45)}px Inter, sans-serif`;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${p.dirLabel} · ${p.name}`, cx, cy + cellH * 0.44);

    // Vận Tinh (Period Star) — center
    ctx.font = `700 ${baseFont * 1.15}px Inter, sans-serif`;
    ctx.fillStyle = getStarColor(p.period, period);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.period), cx, cy + cellH * 0.05);

    // Sơn Tinh (Mountain Star) — top-left
    ctx.font = `700 ${baseFont * 0.85}px Inter, sans-serif`;
    ctx.fillStyle = getStarColor(p.mountain, period);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`S${p.mountain}`, -hw + p.col * cellW + cellW * 0.09, -hd + p.row * cellH + cellH * 0.08);

    // Hướng Tinh (Facing/Water Star) — top-right
    ctx.fillStyle = getStarColor(p.facing, period);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(`H${p.facing}`, -hw + (p.col + 1) * cellW - cellW * 0.09, -hd + p.row * cellH + cellH * 0.08);
  }

  // Title banner at top edge
  const title = `Vận ${data.period} · Tọa ${data.sitting.name} – Hướng ${data.facing.name} (${Math.round(facingDegree)}°)`;
  ctx.globalAlpha = 0.95;
  drawPillText(ctx, 0, -hd - 18 / zoom, title, 'rgba(88, 28, 135, 0.92)', '#f5f3ff', zoom);

  // Center drag point
  ctx.fillStyle = '#c084fc';
  ctx.beginPath();
  ctx.arc(0, 0, 5 / zoom, 0, Math.PI * 2);
  ctx.fill();

  if (selected) {
    drawSelectionBoxWithHandles(ctx, width, height, zoom, showHandles && !fs.locked, '#c084fc');
  }

  ctx.restore();
}

function drawCompass(
  ctx: CanvasRenderingContext2D,
  compass: CompassItem,
  selected: boolean,
  zoom: number,
  showHandles: boolean
) {
  const { x, y, radius, rotation, opacity, show24Mountains, showBagua, showDegrees, showRays } = compass;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.globalAlpha = opacity;

  const rOuter = radius;
  const r24 = radius * 0.86;
  const rBagua = radius * 0.68;
  const rInner = radius * 0.48;

  if (showRays) {
    ctx.save();
    for (let i = 0; i < 8; i++) {
      const angle = ((i * 45 - 90 - 22.5) * Math.PI) / 180;
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
      ctx.lineWidth = 1.2 / zoom;
      ctx.setLineDash([6 / zoom, 6 / zoom]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(angle) * rOuter * 1.45, Math.sin(angle) * rOuter * 1.45);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
  ctx.beginPath();
  ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
  ctx.fill();

  const ringStyle = selected ? '#38bdf8' : 'rgba(251, 191, 36, 0.85)';
  ctx.strokeStyle = ringStyle;
  ctx.lineWidth = (selected ? 2.5 : 1.8) / zoom;
  ctx.beginPath();
  ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
  ctx.stroke();

  if (show24Mountains) {
    ctx.lineWidth = 1.2 / zoom;
    ctx.beginPath();
    ctx.arc(0, 0, r24, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (showBagua) {
    ctx.lineWidth = 1.2 / zoom;
    ctx.beginPath();
    ctx.arc(0, 0, rBagua, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
  ctx.beginPath();
  ctx.arc(0, 0, rInner, 0, Math.PI * 2);
  ctx.stroke();

  if (showDegrees) {
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = ((deg - 90) * Math.PI) / 180;
      const isMajor = deg % 45 === 0;
      const isMid = deg % 15 === 0;
      const tickLen = isMajor ? 14 : isMid ? 9 : 5;
      ctx.strokeStyle = deg === 0 ? '#ef4444' : isMajor ? '#fbbf24' : 'rgba(226,232,240,0.45)';
      ctx.lineWidth = (isMajor ? 1.8 : 1) / zoom;
      ctx.beginPath();
      ctx.moveTo(Math.cos(rad) * rOuter, Math.sin(rad) * rOuter);
      ctx.lineTo(Math.cos(rad) * (rOuter - tickLen), Math.sin(rad) * (rOuter - tickLen));
      ctx.stroke();

      if (deg % 45 === 0) {
        const tx = Math.cos(rad) * (rOuter + 18 / zoom);
        const ty = Math.sin(rad) * (rOuter + 18 / zoom);
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(rad + Math.PI / 2);
        ctx.font = `700 ${11 / zoom}px Inter, sans-serif`;
        ctx.fillStyle = deg === 0 ? '#f87171' : '#fde68a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${deg}°`, 0, 0);
        ctx.restore();
      }
    }
  }

  if (show24Mountains) {
    for (const m of MOUNTAINS_24) {
      const radCenter = ((m.degree - 90) * Math.PI) / 180;
      const radLine = ((m.degree - 7.5 - 90) * Math.PI) / 180;
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.32)';
      ctx.lineWidth = 1 / zoom;
      ctx.beginPath();
      ctx.moveTo(Math.cos(radLine) * rBagua, Math.sin(radLine) * rBagua);
      ctx.lineTo(Math.cos(radLine) * r24, Math.sin(radLine) * r24);
      ctx.stroke();

      const rMid = (rBagua + r24) / 2;
      ctx.save();
      ctx.translate(Math.cos(radCenter) * rMid, Math.sin(radCenter) * rMid);
      ctx.rotate(radCenter + Math.PI / 2);
      ctx.font = `700 ${Math.max(11, Math.min(18, radius * 0.055))}px Inter, sans-serif`;
      ctx.fillStyle = ELEMENT_COLORS[m.element];
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m.name, 0, 0);
      ctx.restore();
    }
  }

  if (showBagua) {
    for (const d of DIRECTIONS_8) {
      const radCenter = ((d.degree - 90) * Math.PI) / 180;
      const radLine = ((d.degree - 22.5 - 90) * Math.PI) / 180;
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = 1.2 / zoom;
      ctx.beginPath();
      ctx.moveTo(Math.cos(radLine) * rInner, Math.sin(radLine) * rInner);
      ctx.lineTo(Math.cos(radLine) * rBagua, Math.sin(radLine) * rBagua);
      ctx.stroke();

      const rMid = (rInner + rBagua) / 2;
      ctx.save();
      ctx.translate(Math.cos(radCenter) * rMid, Math.sin(radCenter) * rMid);
      ctx.rotate(radCenter + Math.PI / 2);
      ctx.fillStyle = d.code === 'B' ? '#38bdf8' : d.code === 'N' ? '#f87171' : '#fef08a';
      ctx.font = `700 ${Math.max(12, Math.min(20, radius * 0.06))}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${d.symbol} ${d.trigram}`, 0, -radius * 0.03);
      ctx.font = `600 ${Math.max(9, Math.min(13, radius * 0.038))}px Inter, sans-serif`;
      ctx.fillStyle = 'rgba(241,245,249,0.9)';
      ctx.fillText(d.name, 0, radius * 0.035);
      ctx.restore();
    }
  }

  // North arrow
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.moveTo(0, -rInner * 0.9);
  ctx.lineTo(-9 / zoom, -rInner * 0.55);
  ctx.lineTo(9 / zoom, -rInner * 0.55);
  ctx.closePath();
  ctx.fill();

  // Center crosshair
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(0, 0, 5 / zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1.5 / zoom;
  ctx.beginPath();
  ctx.moveTo(-16 / zoom, 0);
  ctx.lineTo(16 / zoom, 0);
  ctx.moveTo(0, -16 / zoom);
  ctx.lineTo(0, 16 / zoom);
  ctx.stroke();

  if (selected && showHandles && !compass.locked) {
    // Rotate knob at top
    ctx.fillStyle = '#0ea5e9';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2 / zoom;
    ctx.beginPath();
    ctx.arc(0, -rOuter, 7 / zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Scale radius knob at right
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(rOuter, 0, 6.5 / zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export function hitTestRotatedRect(pt: Point, cx: number, cy: number, width: number, height: number, rotationDeg: number): boolean {
  const dx = pt.x - cx;
  const dy = pt.y - cy;
  const rad = (-rotationDeg * Math.PI) / 180;
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
  return Math.abs(lx) <= width / 2 + 4 && Math.abs(ly) <= height / 2 + 4;
}

export function hitTestFurniture(pt: Point, item: FurnitureItem): boolean {
  return hitTestRotatedRect(pt, item.x, item.y, item.width, item.depth, item.rotation);
}

export function hitTestWall(pt: Point, wall: Wall, toleranceCm: number): { hit: boolean; t: number; distance: number } {
  const res = pointToSegment(pt.x, pt.y, wall.x1, wall.y1, wall.x2, wall.y2);
  const hit = res.distance <= Math.max(wall.thickness / 2 + 4, toleranceCm);
  return { hit, t: res.t, distance: res.distance };
}

export function hitTestOpening(pt: Point, wall: Wall, op: Opening, toleranceCm: number): boolean {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const cx = wall.x1 + dx * op.t;
  const cy = wall.y1 + dy * op.t;
  return Math.hypot(pt.x - cx, pt.y - cy) <= Math.max(op.width / 2, toleranceCm + 10);
}
