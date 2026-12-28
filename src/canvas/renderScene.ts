import {
  AngleMeasure,
  AreaZone,
  BBox,
  CompassItem,
  FloorPlanLayer,
  FlyingStarGrid,
  FurnitureItem,
  MeasureLine,
  Opening,
  Point,
  SectionItem,
  Selection,
  SelectionItem,
  SnapResult,
  Unit,
  Wall,
  isSelected,
} from '../types';
import { Camera } from '../store/usePlanStore';
import { formatLength, pointToSegment } from '../utils/units';
import { OSNAP_LABELS } from '../utils/snap';
import { getItemBBox } from '../utils/pathfinder';
import {
  getAreaZoneAreaM2,
  getAreaZoneBBox,
  getAreaZoneCentroid,
  getEllipseAnchors,
  getSweepAngles,
  pointInEllipse,
  pointInPolygon,
} from '../utils/geometry';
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
  furnitureStyle?: 'colored' | 'stroke';
  renderStyle?: 'autocad' | 'realistic';
  hideSections?: boolean;
  previewWall?: { x1: number; y1: number; x2: number; y2: number; thickness: number } | null;
  previewRoom?: { x1: number; y1: number; x2: number; y2: number } | null;
  previewSection?: { x1: number; y1: number; x2: number; y2: number } | null;
  previewArea?: { shape: 'rect' | 'ellipse'; x1: number; y1: number; x2: number; y2: number } | null;
  previewTextBox?: { x1: number; y1: number; x2: number; y2: number } | null;
  previewMeasure?: { x1: number; y1: number; x2: number; y2: number; offset?: number } | null;
  previewAngle?: { vx: number; vy: number; x1: number; y1: number; x2?: number; y2?: number } | null;
  hoverOpening?: { wall: Wall; t: number; width: number; type: Opening['type'] } | null;
  snapPoint?: SnapResult | null;
  hoveredWallId?: string | null;
  marqueeRect?: { x1: number; y1: number; x2: number; y2: number } | null;
  altMeasure?: { source: BBox; target: BBox } | null;
  keyObject?: SelectionItem | null;
  areaEditMode?: 'scale' | 'points';
  selectedAreaVertices?: number[];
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

function isLightCanvas(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('light-theme');
}

export function renderScene(ctx: CanvasRenderingContext2D, opts: RenderOptions) {
  const { width, height, dpr, camera, unit, floor, underlayFloor, selection, showDimensions } = opts;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const isLight =
    typeof document !== 'undefined' && document.documentElement.classList.contains('light-theme');

  // Neutral Figma dark / light canvas background
  ctx.fillStyle = isLight ? '#e5e5e5' : '#1e1e1e';
  ctx.fillRect(0, 0, width, height);

  drawGrid(ctx, width, height, camera, isLight);

  // World coordinate space (1 unit = 1 cm)
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  // Origin UCS icon (classic AutoCAD X/Y axes)
  const axisLen = 48;
  ctx.lineWidth = 1.4 / camera.zoom;
  ctx.strokeStyle = 'rgba(220, 76, 76, 0.75)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(axisLen, 0);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(76, 196, 108, 0.75)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, axisLen);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(235, 240, 245, 0.65)';
  ctx.strokeRect(-4 / camera.zoom, -4 / camera.zoom, 8 / camera.zoom, 8 / camera.zoom);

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

  // Sections (Figma-like export/grouping frames drawn behind everything else)
  if (!opts.hideSections) {
    for (const sec of floor.sections || []) {
      const selected = isSelected(selection, 'section', sec.id);
      drawSection(ctx, sec, selected, camera.zoom, selection.length === 1);
    }
  }

  const isRealistic = opts.renderStyle === 'realistic';

  // Area zones (drawn behind furniture & walls so floorplan stays crisp)
  for (const zone of floor.areas || []) {
    const selected = isSelected(selection, 'area', zone.id);
    drawAreaZone(
      ctx,
      zone,
      selected,
      camera.zoom,
      selection.length === 1,
      opts.areaEditMode || 'scale',
      selected && selection.length === 1 ? opts.selectedAreaVertices || [] : [],
      isRealistic
    );
  }

  // Furniture
  const furnStyle = opts.furnitureStyle || 'colored';
  for (const item of floor.furniture) {
    const selected = isSelected(selection, 'furniture', item.id);
    drawFurniture(
      ctx,
      item,
      selected,
      camera.zoom,
      selection.length === 1,
      false,
      furnStyle,
      isRealistic
    );
  }

  // Walls (render grouped/united walls in 2 passes so corners join seamlessly without internal seams!)
  const ungroupedWalls: Wall[] = [];
  const wallGroups = new Map<string, Wall[]>();
  for (const wall of floor.walls) {
    if (wall.groupId) {
      if (!wallGroups.has(wall.groupId)) wallGroups.set(wall.groupId, []);
      wallGroups.get(wall.groupId)!.push(wall);
    } else {
      ungroupedWalls.push(wall);
    }
  }

  for (const wall of ungroupedWalls) {
    const selected = isSelected(selection, 'wall', wall.id);
    const hovered = opts.hoveredWallId === wall.id;
    const isKey =
      selection.length >= 2 &&
      opts.keyObject?.kind === 'wall' &&
      opts.keyObject.id === wall.id;
    drawWall(ctx, wall, selected, hovered, camera.zoom, selection.length === 1, isKey, isRealistic);
  }

  for (const [, gWalls] of wallGroups) {
    const anySelected = gWalls.some((w) => isSelected(selection, 'wall', w.id));
    const anyHovered = gWalls.some((w) => opts.hoveredWallId === w.id);
    const keyWall =
      selection.length >= 2 && opts.keyObject?.kind === 'wall'
        ? gWalls.find((w) => w.id === opts.keyObject!.id) || null
        : null;
    drawSeamlessWallGroup(ctx, gWalls, anySelected, anyHovered, camera.zoom, Boolean(keyWall));
    if (keyWall) {
      // Draw brighter/thicker highlight specifically on the Key Object wall
      drawWallKeyHighlight(ctx, keyWall, camera.zoom);
    }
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

  // Auto wall dimensions (compact, dashed, pushed strictly OUTSIDE building footprint)
  if (showDimensions) {
    const wallsBounds = computeWallsBounds(floor.walls);
    for (const wall of floor.walls) {
      drawWallDimension(ctx, wall, unit, camera.zoom, wallsBounds);
    }
  }

  // Manual measure lines (AutoCAD linear dimension style — SOLID line with draggable offset)
  for (const m of floor.measures) {
    const selected = isSelected(selection, 'measure', m.id);
    drawMeasureLine(ctx, m.x1, m.y1, m.x2, m.y2, unit, camera.zoom, selected, m.offset, selected && selection.length === 1, m.color);
  }

  // Angular measure dimensions (AutoCAD DIMANGULAR style)
  for (const am of floor.angleMeasures || []) {
    const selected = isSelected(selection, 'angleMeasure', am.id);
    drawAngleMeasure(ctx, am, camera.zoom, selected, false);
  }

  // Text labels
  for (const label of floor.labels) {
    const selected = isSelected(selection, 'label', label.id);
    drawLabel(
      ctx,
      label.x,
      label.y,
      label.text,
      label.fontSize,
      label.color || (isLight ? '#1e1e1e' : '#cbd5e1'),
      selected,
      camera.zoom,
      label.boxWidth,
      label.boxHeight
    );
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

  if (opts.previewSection) {
    const { x1, y1, x2, y2 } = opts.previewSection;
    const minX = Math.min(x1, x2);
    const minY = Math.min(y1, y2);
    const rw = Math.abs(x2 - x1);
    const rh = Math.abs(y2 - y1);
    ctx.save();
    ctx.fillStyle = 'rgba(59, 130, 246, 0.08)';
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 1.6 / camera.zoom;
    ctx.setLineDash([6 / camera.zoom, 4 / camera.zoom]);
    ctx.fillRect(minX, minY, rw, rh);
    ctx.strokeRect(minX, minY, rw, rh);
    ctx.setLineDash([]);
    ctx.restore();
  }

  if (opts.previewRoom) {
    const { x1, y1, x2, y2 } = opts.previewRoom;
    const minX = Math.min(x1, x2);
    const minY = Math.min(y1, y2);
    const maxX = Math.max(x1, x2);
    const maxY = Math.max(y1, y2);
    const rw = maxX - minX;
    const rh = maxY - minY;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 212, 255, 0.08)';
    ctx.strokeStyle = '#00d4ff';
    ctx.lineWidth = 1.6 / camera.zoom;
    ctx.setLineDash([7 / camera.zoom, 5 / camera.zoom]);
    ctx.fillRect(minX, minY, rw, rh);
    ctx.strokeRect(minX, minY, rw, rh);
    ctx.setLineDash([]);
    ctx.restore();

    // Show width & height OUTSIDE the room (compact dashed AutoCAD dim style)
    if (rw > 15) {
      drawLinearDim(ctx, minX, minY, maxX, minY, -16 / camera.zoom, formatLength(rw, unit), camera.zoom, true, true, true, false);
    }
    if (rh > 15) {
      drawLinearDim(ctx, minX, minY, minX, maxY, 16 / camera.zoom, formatLength(rh, unit), camera.zoom, true, true, true, false);
    }
    if (rw > 40 && rh > 40) {
      const areaM2 = (rw * rh) / 10000;
      ctx.save();
      ctx.font = `600 ${12 / camera.zoom}px Consolas, "Segoe UI", sans-serif`;
      ctx.fillStyle = 'rgba(235, 240, 245, 0.85)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${areaM2.toFixed(2)} m²`, minX + rw / 2, minY + rh / 2);
      ctx.restore();
    }
  }

  if (opts.previewArea) {
    const { shape, x1, y1, x2, y2 } = opts.previewArea;
    const minX = Math.min(x1, x2);
    const minY = Math.min(y1, y2);
    const maxX = Math.max(x1, x2);
    const maxY = Math.max(y1, y2);
    const rw = maxX - minX;
    const rh = maxY - minY;
    ctx.save();
    ctx.fillStyle = 'rgba(96, 165, 250, 0.22)';
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 1.6 / camera.zoom;
    ctx.setLineDash([6 / camera.zoom, 4 / camera.zoom]);
    if (shape === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(minX + rw / 2, minY + rh / 2, rw / 2, rh / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillRect(minX, minY, rw, rh);
      ctx.strokeRect(minX, minY, rw, rh);
    }
    ctx.setLineDash([]);
    ctx.restore();

    // Show width & height OUTSIDE the preview shape (same compact AutoCAD dim style as Room tool)
    if (rw > 15) {
      drawLinearDim(ctx, minX, minY, maxX, minY, -16 / camera.zoom, formatLength(rw, unit), camera.zoom, true, true, true, false);
    }
    if (rh > 15) {
      drawLinearDim(ctx, minX, minY, minX, maxY, 16 / camera.zoom, formatLength(rh, unit), camera.zoom, true, true, true, false);
    }
    if (rw > 30 && rh > 30) {
      const areaCm2 = shape === 'ellipse' ? Math.PI * (rw / 2) * (rh / 2) : rw * rh;
      ctx.save();
      ctx.font = `600 ${12 / camera.zoom}px Consolas, "Segoe UI", sans-serif`;
      ctx.fillStyle = '#e8eaed';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${(areaCm2 / 10000).toFixed(2)} m²`, minX + rw / 2, minY + rh / 2);
      ctx.restore();
    }
  }

  if (opts.previewMeasure) {
    const pm = opts.previewMeasure;
    drawMeasureLine(ctx, pm.x1, pm.y1, pm.x2, pm.y2, unit, camera.zoom, true, pm.offset, false);
  }

  if (opts.previewAngle) {
    const pa = opts.previewAngle;
    if (pa.x2 !== undefined && pa.y2 !== undefined) {
      const r1 = Math.hypot(pa.x1 - pa.vx, pa.y1 - pa.vy);
      const r2 = Math.hypot(pa.x2 - pa.vx, pa.y2 - pa.vy);
      const rad = Math.max(30, Math.min(180, Math.min(r1, r2) * 0.55));
      drawAngleMeasure(
        ctx,
        { id: 'preview', vx: pa.vx, vy: pa.vy, x1: pa.x1, y1: pa.y1, x2: pa.x2, y2: pa.y2, radius: rad },
        camera.zoom,
        true,
        true
      );
    } else {
      // Only vertex & ray 1 placed so far
      ctx.save();
      ctx.strokeStyle = '#00d4ff';
      ctx.lineWidth = 1.4 / camera.zoom;
      ctx.setLineDash([5 / camera.zoom, 4 / camera.zoom]);
      ctx.beginPath();
      ctx.moveTo(pa.vx, pa.vy);
      ctx.lineTo(pa.x1, pa.y1);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#00e676';
      const s = 4 / camera.zoom;
      ctx.fillRect(pa.vx - s, pa.vy - s, s * 2, s * 2);
      ctx.restore();
    }
  }

  if (opts.previewTextBox) {
    const { x1, y1, x2, y2 } = opts.previewTextBox;
    const rx = Math.min(x1, x2);
    const ry = Math.min(y1, y2);
    const rw = Math.abs(x2 - x1);
    const rh = Math.abs(y2 - y1);
    ctx.save();
    ctx.fillStyle = 'rgba(0, 212, 255, 0.08)';
    ctx.strokeStyle = '#00d4ff';
    ctx.lineWidth = 1.4 / camera.zoom;
    ctx.setLineDash([5 / camera.zoom, 4 / camera.zoom]);
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.setLineDash([]);
    ctx.restore();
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

  // AutoCAD OSNAP markers with distinct geometric symbol + tooltip label
  if (opts.snapPoint) {
    drawOsnapMarker(ctx, opts.snapPoint, camera.zoom);
  }

  // Figma-style Alt-hover distance measurement guides
  if (opts.altMeasure) {
    drawFigmaDistanceGuides(ctx, opts.altMeasure.source, opts.altMeasure.target, unit, camera.zoom);
  }

  // Illustrator-style Key Object anchor highlight: thicker brighter selection stroke directly on the object (no orange box/label)
  if (opts.keyObject && selection.length >= 2 && opts.keyObject.kind !== 'wall') {
    const kb = getItemBBox(floor, opts.keyObject);
    if (kb) {
      const pad = 2 / camera.zoom;
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3.6 / camera.zoom;
      ctx.strokeRect(kb.minX - pad, kb.minY - pad, kb.maxX - kb.minX + pad * 2, kb.maxY - kb.minY + pad * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1.2 / camera.zoom;
      ctx.strokeRect(kb.minX - pad, kb.minY - pad, kb.maxX - kb.minX + pad * 2, kb.maxY - kb.minY + pad * 2);
      ctx.restore();
    }
  }

  ctx.restore();
  ctx.restore();
}

function drawGrid(ctx: CanvasRenderingContext2D, width: number, height: number, cam: Camera, isLight = false) {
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

  ctx.strokeStyle = isLight ? 'rgba(0, 0, 0, 0.06)' : 'rgba(255, 255, 255, 0.045)';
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
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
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

function drawWallKeyHighlight(ctx: CanvasRenderingContext2D, wall: Wall, zoom: number) {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return;
  const angle = Math.atan2(dy, dx);
  const t = wall.thickness;
  ctx.save();
  ctx.translate(wall.x1, wall.y1);
  ctx.rotate(angle);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3.6 / zoom;
  ctx.strokeRect(-t / 2, -t / 2, len + t, t);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.2 / zoom;
  ctx.strokeRect(-t / 2, -t / 2, len + t, t);
  ctx.restore();
}

/**
 * Draw a group of united walls in 2 passes so corners/joints are 100% seamless
 * (Pass 1: outer border silhouette; Pass 2: inner fills & hatch covering all internal seams).
 */
function drawSeamlessWallGroup(
  ctx: CanvasRenderingContext2D,
  walls: Wall[],
  selected: boolean,
  hovered: boolean,
  zoom: number,
  hasKey: boolean
) {
  const light = isLightCanvas();
  const borderColor = selected ? '#00d4ff' : hovered ? '#0d99ff' : light ? '#1e293b' : '#f0f2f5';
  const borderW = (selected ? (hasKey ? 2.2 : 1.8) : 1.15) / zoom;

  // Pass 1: outer border rectangle for every wall in the group
  for (const wall of walls) {
    const dx = wall.x2 - wall.x1;
    const dy = wall.y2 - wall.y1;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) continue;
    const angle = Math.atan2(dy, dx);
    const t = wall.thickness;
    ctx.save();
    ctx.translate(wall.x1, wall.y1);
    ctx.rotate(angle);
    ctx.fillStyle = borderColor;
    ctx.fillRect(-t / 2 - borderW, -t / 2 - borderW, len + t + borderW * 2, t + borderW * 2);
    ctx.restore();
  }

  // Pass 2: interior fill + diagonal hatch (paints seamlessly over every internal corner seam!)
  for (const wall of walls) {
    const dx = wall.x2 - wall.x1;
    const dy = wall.y2 - wall.y1;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) continue;
    const angle = Math.atan2(dy, dx);
    const t = wall.thickness;
    const style = wall.fillStyle || 'hatch';
    const fillColor = selected ? '#1d4d73' : wall.color || (style === 'solid' ? '#3a4452' : '#2c3540');

    ctx.save();
    ctx.translate(wall.x1, wall.y1);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.rect(-t / 2, -t / 2, len + t, t);
    ctx.clip();

    ctx.fillStyle = style === 'none' ? (light ? '#f8fafc' : '#212830') : fillColor;
    ctx.fillRect(-t / 2, -t / 2, len + t, t);

    if (style === 'hatch' || style === 'cross') {
      const step = Math.max(3, Math.min(8, t * 0.42 + 1.5));
      ctx.strokeStyle = selected
        ? 'rgba(0, 212, 255, 0.72)'
        : light
          ? 'rgba(255, 255, 255, 0.55)'
          : 'rgba(240, 242, 245, 0.62)';
      ctx.lineWidth = Math.max(0.9 / zoom, 0.75);
      ctx.beginPath();
      for (let x = -t * 2; x <= len + t * 2; x += step) {
        ctx.moveTo(x - t, t);
        ctx.lineTo(x + t, -t);
      }
      if (style === 'cross') {
        for (let x = -t * 2; x <= len + t * 2; x += step) {
          ctx.moveTo(x - t, -t);
          ctx.lineTo(x + t, t);
        }
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawWall(
  ctx: CanvasRenderingContext2D,
  wall: Wall,
  selected: boolean,
  hovered: boolean,
  zoom: number,
  showHandles = true,
  isKey = false,
  isRealistic = false
) {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return;

  const angle = Math.atan2(dy, dx);
  const t = wall.thickness;
  const style = wall.fillStyle || 'hatch';
  const fillColor = selected
    ? '#1d4d73'
    : isRealistic
      ? '#596068'
      : wall.color || (style === 'solid' ? '#3a4452' : '#2c3540');
  const light = isLightCanvas();
  const borderColor = selected
    ? '#00d4ff'
    : hovered
      ? '#0d99ff'
      : isRealistic
        ? '#2b3036'
        : wall.groupId
          ? '#6366f1'
          : light
            ? '#1e293b'
            : '#f0f2f5';

  ctx.save();
  ctx.translate(wall.x1, wall.y1);
  ctx.rotate(angle);

  // Realistic 2D architectural drop shadow
  if (isRealistic && !selected) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.24)';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetX = 2.5;
    ctx.shadowOffsetY = 3.5;
    ctx.fillStyle = fillColor;
    ctx.fillRect(-t / 2, -t / 2, len + t, t);
    ctx.restore();
  }

  // Wall fill (clipped cleanly to wall rectangle)
  ctx.save();
  ctx.beginPath();
  ctx.rect(-t / 2, -t / 2, len + t, t);
  ctx.clip();

  if (isRealistic) {
    ctx.fillStyle = fillColor;
    ctx.fillRect(-t / 2, -t / 2, len + t, t);
  } else if (style !== 'none') {
    ctx.fillStyle = fillColor;
    ctx.fillRect(-t / 2, -t / 2, len + t, t);
  } else {
    ctx.fillStyle = light ? '#f8fafc' : '#212830';
    ctx.fillRect(-t / 2, -t / 2, len + t, t);
  }

  // Diagonal 45° hatch / cross-hatch inside wall (AutoCAD architectural style only)
  if (!isRealistic && (style === 'hatch' || style === 'cross')) {
    const step = Math.max(3, Math.min(8, t * 0.42 + 1.5));
    ctx.strokeStyle = selected
      ? 'rgba(0, 212, 255, 0.72)'
      : light
        ? 'rgba(255, 255, 255, 0.55)'
        : 'rgba(240, 242, 245, 0.62)';
    ctx.lineWidth = Math.max(0.9 / zoom, 0.75);
    ctx.beginPath();
    for (let x = -t * 2; x <= len + t * 2; x += step) {
      ctx.moveTo(x - t, t);
      ctx.lineTo(x + t, -t);
    }
    if (style === 'cross') {
      for (let x = -t * 2; x <= len + t * 2; x += step) {
        ctx.moveTo(x - t, -t);
        ctx.lineTo(x + t, t);
      }
    }
    ctx.stroke();
  }
  ctx.restore();

  // Crisp outer wall border (thicker & brighter when object is Key Object)
  ctx.strokeStyle = isKey ? '#38bdf8' : borderColor;
  ctx.lineWidth = (isKey ? 3.6 : selected ? 1.8 : 1.15) / zoom;
  ctx.strokeRect(-t / 2, -t / 2, len + t, t);
  if (isKey) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2 / zoom;
    ctx.strokeRect(-t / 2, -t / 2, len + t, t);
  }

  ctx.restore();

  // AutoCAD blue square grips when selected
  if (selected && showHandles) {
    ctx.save();
    const s = 5 / zoom;
    for (const pt of [
      { x: wall.x1, y: wall.y1 },
      { x: wall.x2, y: wall.y2 },
    ]) {
      ctx.fillStyle = '#0078d7';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5 / zoom;
      ctx.fillRect(pt.x - s, pt.y - s, s * 2, s * 2);
      ctx.strokeRect(pt.x - s, pt.y - s, s * 2, s * 2);
    }
    ctx.restore();
  }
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

  const light = isLightCanvas();
  ctx.fillStyle = light ? '#e5e5e5' : '#212830';
  ctx.fillRect(-halfW, -thick / 2 - 2 / zoom, halfW * 2, thick + 4 / zoom);

  if (selected) {
    ctx.strokeStyle = '#00d4ff';
    ctx.lineWidth = 1.6 / zoom;
    ctx.strokeRect(-halfW - 2 / zoom, -thick / 2 - 4 / zoom, halfW * 2 + 4 / zoom, thick + 8 / zoom);
  }

  const lineColor = selected ? '#00d4ff' : isPreview ? '#4dd0e1' : light ? '#1e293b' : '#f0f2f5';
  const arcColor = selected
    ? 'rgba(0,212,255,0.85)'
    : light
      ? 'rgba(30,41,59,0.52)'
      : 'rgba(220,226,235,0.6)';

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

  // 4 corner + 4 edge midpoint resize handles (AutoCAD square blue grips)
  const hs = 8 / zoom;
  ctx.fillStyle = '#0078d7';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4 / zoom;
  for (const [cx, cy] of [
    [-hw - pad, -hd - pad],
    [hw + pad, -hd - pad],
    [hw + pad, hd + pad],
    [-hw - pad, hd + pad],
    [0, -hd - pad],
    [hw + pad, 0],
    [0, hd + pad],
    [-hw - pad, 0],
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

function getRealisticFurniturePalette(item: FurnitureItem): { fill: string; stroke: string } {
  switch (item.category) {
    case 'living':
      if (item.icon === 'plant') return { fill: '#b3c694', stroke: '#55693c' };
      if (item.icon === 'rug') return { fill: 'rgba(186,169,149,0.42)', stroke: '#9b8b76' };
      if (item.icon === 'table' || item.icon === 'table-round' || item.icon === 'bookshelf')
        return { fill: '#d6c5ad', stroke: '#786752' };
      return { fill: '#f7f5f1', stroke: '#6d747c' };
    case 'bedroom':
      if (item.icon === 'wardrobe' || item.icon === 'desk' || item.icon === 'vanity')
        return { fill: '#d6c5ad', stroke: '#786752' };
      return { fill: '#f8f7f4', stroke: '#6d747c' };
    case 'kitchen':
      if (item.icon.startsWith('dining')) return { fill: '#f3eee7', stroke: '#786d5f' };
      if (item.icon === 'stove') return { fill: '#3f444a', stroke: '#23272c' };
      return { fill: '#f2f0ec', stroke: '#6d747c' };
    case 'bath':
      return { fill: '#f6f8f9', stroke: '#6d7b85' };
    case 'altar':
      return { fill: '#8c5a44', stroke: '#4d2f22' };
    case 'structure':
      if (item.icon === 'car' || item.icon === 'motorbike') return { fill: '#f8f9fa', stroke: '#646b73' };
      if (item.icon === 'column' || item.icon === 'column-round') return { fill: '#4f555c', stroke: '#2b3036' };
      return { fill: '#ece9e2', stroke: '#6d747c' };
    default:
      return { fill: '#f7f5f1', stroke: '#6d747c' };
  }
}

function drawFurniture(
  ctx: CanvasRenderingContext2D,
  item: FurnitureItem,
  selected: boolean,
  zoom: number,
  showHandles = true,
  isGhost = false,
  furnitureStyle: 'colored' | 'stroke' = 'colored',
  isRealistic = false
) {
  const strokeOnly = furnitureStyle === 'stroke' && !isGhost;
  const isLight = isLightCanvas();
  const realPal = isRealistic ? getRealisticFurniturePalette(item) : null;
  const renderItem = realPal && !strokeOnly ? { ...item, color: realPal.fill, stroke: realPal.stroke } : item;
  const cadStroke = selected ? '#0d99ff' : isLight ? '#1e293b' : '#d4d4d4';
  const origFill = ctx.fill;
  const origFillRect = ctx.fillRect;
  const origStrokeDesc = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'strokeStyle');

  ctx.save();
  ctx.translate(renderItem.x, renderItem.y);
  ctx.rotate((renderItem.rotation * Math.PI) / 180);

  if (isRealistic && !strokeOnly && !isGhost && renderItem.icon !== 'rug') {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.14)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetX = 1.5;
    ctx.shadowOffsetY = 2;
  }

  const w = renderItem.width;
  const d = renderItem.depth;
  const hw = w / 2;
  const hd = d / 2;
  const strokeColor = selected
    ? '#38bdf8'
    : isGhost
      ? '#64748b'
      : strokeOnly
        ? cadStroke
        : renderItem.stroke;
  item = renderItem;

  if (strokeOnly) {
    ctx.strokeStyle = cadStroke;
    ctx.fill = () => {};
    ctx.fillRect = () => {};
    Object.defineProperty(ctx, 'strokeStyle', {
      configurable: true,
      get: () => cadStroke,
      set: () => {},
    });
  }

  ctx.lineWidth = (selected ? 2.2 : strokeOnly ? 1.3 : 1.4) / zoom;

  try {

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

    case 'column-round': {
      const r = Math.min(hw, hd);
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, -r * 0.7);
      ctx.lineTo(r * 0.7, r * 0.7);
      ctx.moveTo(r * 0.7, -r * 0.7);
      ctx.lineTo(-r * 0.7, r * 0.7);
      ctx.stroke();
      break;
    }

    case 'sofa-1': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d, 8);
      ctx.fill();
      ctx.stroke();
      const arm = Math.min(16, w * 0.18);
      const back = Math.min(18, d * 0.24);
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(-hw + 2, -hd + 2, w - 4, back);
      ctx.fillRect(-hw + 2, -hd + 2, arm, d - 4);
      ctx.fillRect(hw - arm - 2, -hd + 2, arm, d - 4);
      ctx.strokeStyle = strokeColor;
      ctx.strokeRect(-hw + arm, -hd + back, w - arm * 2, d - back - 2);
      break;
    }

    case 'sofa-u': {
      const arm = Math.min(18, w * 0.07);
      const back = Math.min(20, d * 0.12);
      const mainD = Math.min(82, d * 0.42);
      const sideW = Math.min(82, w * 0.27);
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.moveTo(-hw, -hd);
      ctx.lineTo(hw, -hd);
      ctx.lineTo(hw, hd);
      ctx.lineTo(hw - sideW, hd);
      ctx.lineTo(hw - sideW, -hd + mainD);
      ctx.lineTo(-hw + sideW, -hd + mainD);
      ctx.lineTo(-hw + sideW, hd);
      ctx.lineTo(-hw, hd);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(-hw, -hd, w, back);
      ctx.fillRect(-hw, -hd, arm, d);
      ctx.fillRect(hw - arm, -hd, arm, d);
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.moveTo(-hw + sideW, -hd + back);
      ctx.lineTo(-hw + sideW, -hd + mainD);
      ctx.moveTo(hw - sideW, -hd + back);
      ctx.lineTo(hw - sideW, -hd + mainD);
      ctx.moveTo(0, -hd + back);
      ctx.lineTo(0, -hd + mainD);
      ctx.stroke();
      break;
    }

    case 'table-round': {
      const r = Math.min(hw, hd);
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'dining-4': {
      const tw = w * 0.62;
      const th = d * 0.6;
      const cw = Math.min(34, w * 0.24);
      const ch = Math.min(26, d * 0.2);
      drawChair(ctx, -tw * 0.26, -th / 2 - ch * 0.42, cw, ch, 'down', strokeColor);
      drawChair(ctx, tw * 0.26, -th / 2 - ch * 0.42, cw, ch, 'down', strokeColor);
      drawChair(ctx, -tw * 0.26, th / 2 + ch * 0.42, cw, ch, 'up', strokeColor);
      drawChair(ctx, tw * 0.26, th / 2 + ch * 0.42, cw, ch, 'up', strokeColor);
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-tw / 2, -th / 2, tw, th, 6);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'dining-8': {
      const th = d * 0.56;
      const cw = Math.min(34, w * 0.16);
      const ch = Math.min(26, d * 0.2);
      for (const ox of [-w * 0.34, -w * 0.11, w * 0.11, w * 0.34]) {
        drawChair(ctx, ox, -th / 2 - ch * 0.42, cw, ch, 'down', strokeColor);
        drawChair(ctx, ox, th / 2 + ch * 0.42, cw, ch, 'up', strokeColor);
      }
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw + 2, -th / 2, w - 4, th, 6);
      ctx.fill();
      ctx.stroke();
      ctx.strokeRect(-hw + 10, -th / 2 + 8, w - 20, th - 16);
      break;
    }

    case 'dining-round': {
      const tr = Math.min(hw, hd) * 0.68;
      const cr = Math.min(14, Math.min(hw, hd) * 0.18);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.strokeStyle = strokeColor;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * (tr + cr * 0.85), Math.sin(a) * (tr + cr * 0.85), cr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.arc(0, 0, tr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, tr * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'chair': {
      drawChair(ctx, 0, 0, w * 0.85, d * 0.85, 'down', strokeColor);
      break;
    }

    case 'bed-round': {
      const r = Math.min(hw, hd);
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, r * 0.12, r * 0.72, Math.PI * 0.1, Math.PI * 0.9);
      ctx.stroke();
      ctx.fillStyle = 'rgba(241,245,249,0.9)';
      ctx.beginPath();
      ctx.roundRect(-r * 0.42, -r * 0.58, r * 0.36, r * 0.24, 5);
      ctx.roundRect(r * 0.06, -r * 0.58, r * 0.36, r * 0.24, 5);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'bunk-bed': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d, 5);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(-w * 0.34, -hd + 10, w * 0.68, d * 0.16, 4);
      ctx.stroke();
      // Ladder on right edge
      ctx.strokeRect(hw - 12, -d * 0.25, 10, d * 0.5);
      for (let i = 1; i <= 3; i++) {
        const ly = -d * 0.25 + (d * 0.5 * i) / 4;
        ctx.beginPath();
        ctx.moveTo(hw - 12, ly);
        ctx.lineTo(hw - 2, ly);
        ctx.stroke();
      }
      break;
    }

    case 'crib': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d, 4);
      ctx.fill();
      ctx.stroke();
      ctx.strokeRect(-hw + 5, -hd + 5, w - 10, d - 10);
      ctx.beginPath();
      ctx.roundRect(-w * 0.3, -hd + 10, w * 0.6, d * 0.18, 4);
      ctx.stroke();
      break;
    }

    case 'bookshelf': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.fillRect(-hw, -hd, w, d);
      ctx.strokeRect(-hw, -hd, w, d);
      ctx.beginPath();
      const cols = Math.max(3, Math.floor(w / 32));
      for (let i = 1; i < cols; i++) {
        const x = -hw + (w * i) / cols;
        ctx.moveTo(x, -hd);
        ctx.lineTo(x, hd);
      }
      ctx.stroke();
      break;
    }

    case 'piano': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d, 3);
      ctx.fill();
      ctx.stroke();
      // Keyboard strip
      const ky = hd - d * 0.34;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-hw + 6, ky, w - 12, d * 0.28);
      ctx.strokeRect(-hw + 6, ky, w - 12, d * 0.28);
      const keys = Math.max(10, Math.floor(w / 10));
      ctx.beginPath();
      for (let i = 1; i < keys; i++) {
        const x = -hw + 6 + ((w - 12) * i) / keys;
        ctx.moveTo(x, ky);
        ctx.lineTo(x, ky + d * 0.28);
      }
      ctx.stroke();
      break;
    }

    case 'rug': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.setLineDash([6 / zoom, 4 / zoom]);
      ctx.strokeRect(-hw, -hd, w, d);
      ctx.setLineDash([]);
      ctx.fillRect(-hw, -hd, w, d);
      ctx.strokeRect(-hw + 10, -hd + 10, w - 20, d - 20);
      break;
    }

    case 'vanity': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d * 0.72, 3);
      ctx.fill();
      ctx.stroke();
      ctx.strokeRect(-w * 0.34, -hd + 4, w * 0.68, 5);
      // Round stool
      ctx.beginPath();
      ctx.arc(0, hd - 10, Math.min(13, d * 0.25), 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'kitchen-l': {
      const arm = Math.min(60, Math.min(w, d) * 0.34);
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.moveTo(-hw, -hd);
      ctx.lineTo(hw, -hd);
      ctx.lineTo(hw, -hd + arm);
      ctx.lineTo(-hw + arm, -hd + arm);
      ctx.lineTo(-hw + arm, hd);
      ctx.lineTo(-hw, hd);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Burners on top wing
      const r = Math.min(10, arm * 0.17);
      ctx.beginPath();
      ctx.arc(hw * 0.3, -hd + arm * 0.35, r, 0, Math.PI * 2);
      ctx.arc(hw * 0.56, -hd + arm * 0.65, r, 0, Math.PI * 2);
      ctx.stroke();
      // Sink on left wing
      ctx.strokeRect(-hw + 10, hd * 0.15, arm - 20, Math.min(48, d * 0.26));
      break;
    }

    case 'stove': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d, 4);
      ctx.fill();
      ctx.stroke();
      const r = Math.min(12, d * 0.28);
      for (const bx of [-w * 0.24, w * 0.24]) {
        ctx.beginPath();
        ctx.arc(bx, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(bx, 0, r * 0.45, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }

    case 'urinal': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw + 2, -hd, w - 4, d * 0.85, 8);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 2, w * 0.28, d * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'bathtub': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d, 10);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(-hw + 8, -hd + 8, w - 16, d - 16, 18);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-hw + 24, 0, 4, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'bathtub-corner': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.moveTo(-hw, -hd);
      ctx.lineTo(hw, -hd);
      ctx.arc(-hw, -hd, Math.min(w, d), 0, Math.PI / 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-hw + 12, -hd + 12, Math.min(w, d) * 0.72, 0.15, Math.PI / 2 - 0.15);
      ctx.stroke();
      break;
    }

    case 'washer': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 3, Math.min(w, d) * 0.32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-hw + 4, -hd + 10);
      ctx.lineTo(hw - 4, -hd + 10);
      ctx.stroke();
      break;
    }

    case 'stairs-u': {
      const flightW = w * 0.46;
      const landingH = d * 0.3;
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.strokeRect(-hw, -hd, w, d);
      ctx.fillRect(-hw, -hd, w, d);
      // Landing line
      ctx.beginPath();
      ctx.moveTo(-hw, -hd + landingH);
      ctx.lineTo(hw, -hd + landingH);
      // Center divider
      ctx.moveTo(0, -hd + landingH);
      ctx.lineTo(0, hd);
      const steps = 6;
      for (let i = 1; i < steps; i++) {
        const y = -hd + landingH + ((d - landingH) * i) / steps;
        ctx.moveTo(-hw, y);
        ctx.lineTo(-hw + flightW, y);
        ctx.moveTo(hw - flightW, y);
        ctx.lineTo(hw, y);
      }
      ctx.stroke();
      // Up arrow
      ctx.beginPath();
      ctx.moveTo(-hw + flightW / 2, hd - 10);
      ctx.lineTo(-hw + flightW / 2, -hd + landingH / 2);
      ctx.lineTo(hw - flightW / 2, -hd + landingH / 2);
      ctx.lineTo(hw - flightW / 2, hd - 14);
      ctx.stroke();
      break;
    }

    case 'stairs-spiral': {
      const r = Math.min(hw, hd);
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI * 2) / 12;
        ctx.moveTo(Math.cos(a) * r * 0.16, Math.sin(a) * r * 0.16);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.stroke();
      break;
    }

    case 'elevator': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.fillRect(-hw, -hd, w, d);
      ctx.strokeRect(-hw, -hd, w, d);
      ctx.strokeRect(-hw + 8, -hd + 8, w - 16, d - 16);
      ctx.beginPath();
      ctx.moveTo(-hw + 8, -hd + 8);
      ctx.lineTo(hw - 8, hd - 8);
      ctx.moveTo(hw - 8, -hd + 8);
      ctx.lineTo(-hw + 8, hd - 8);
      ctx.stroke();
      break;
    }

    case 'partition': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.fillRect(-hw, -hd, w, d);
      ctx.strokeRect(-hw, -hd, w, d);
      ctx.beginPath();
      const segs = Math.max(4, Math.floor(w / 24));
      for (let i = 1; i < segs; i++) {
        const x = -hw + (w * i) / segs;
        ctx.moveTo(x, -hd);
        ctx.lineTo(x, hd);
      }
      ctx.stroke();
      break;
    }

    case 'car': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();
      ctx.roundRect(-hw, -hd, w, d, 26);
      ctx.fill();
      ctx.stroke();
      // Windshield & rear window
      ctx.strokeRect(-hw + 14, -hd + d * 0.24, w - 28, d * 0.14);
      ctx.strokeRect(-hw + 18, -hd + d * 0.68, w - 36, d * 0.12);
      // Roof
      ctx.beginPath();
      ctx.roundRect(-hw + 16, -hd + d * 0.36, w - 32, d * 0.32, 10);
      ctx.stroke();
      // Side mirrors
      ctx.strokeRect(-hw - 6, -hd + d * 0.27, 6, 16);
      ctx.strokeRect(hw, -hd + d * 0.27, 6, 16);
      break;
    }

    case 'motorbike': {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = strokeColor;
      // Wheels
      ctx.beginPath();
      ctx.roundRect(-8, -hd, 16, d * 0.26, 6);
      ctx.roundRect(-9, hd - d * 0.26, 18, d * 0.26, 6);
      ctx.fill();
      ctx.stroke();
      // Body & seat
      ctx.beginPath();
      ctx.roundRect(-hw * 0.55, -hd * 0.52, w * 0.55, d * 0.6, 12);
      ctx.fill();
      ctx.stroke();
      // Handlebar
      ctx.beginPath();
      ctx.moveTo(-hw + 4, -hd * 0.55);
      ctx.lineTo(hw - 4, -hd * 0.55);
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

  } finally {
    if (strokeOnly) {
      ctx.fill = origFill;
      ctx.fillRect = origFillRect;
      if (origStrokeDesc) {
        delete (ctx as unknown as Record<string, unknown>).strokeStyle;
      }
    }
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
    drawSelectionBoxWithHandles(ctx, w, d, zoom, showHandles, '#00d4ff');
  }

  ctx.restore();
}

function drawArrowhead(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, size: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size, -size * 0.28);
  ctx.lineTo(-size, size * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

interface WallsBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  cx: number;
  cy: number;
}

function computeWallsBounds(walls: Wall[]): WallsBounds | null {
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
  return { minX, maxX, minY, maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

/**
 * Classic AutoCAD linear dimension:
 * - Two thin perpendicular extension lines
 * - One thin dimension line offset outward with closed solid arrowheads at both ends
 * - Crisp centered numeric text in a clean gap (#212830 knockout)
 * - Supports `dashed` & `compact` for auto wall dims, and `showOffsetGrip` for dragging manual measure offset
 */
function drawLinearDim(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  offset: number,
  label: string,
  zoom: number,
  highlight: boolean,
  dashed = false,
  compact = false,
  showOffsetGrip = false,
  customColor?: string
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;

  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const sign = offset >= 0 ? 1 : -1;

  const d1x = x1 + nx * offset;
  const d1y = y1 + ny * offset;
  const d2x = x2 + nx * offset;
  const d2y = y2 + ny * offset;

  const extGap = (compact ? 2 : 3) / zoom;
  const extOver = (compact ? 4 : 6) / zoom;
  const light = isLightCanvas();
  const baseColor = customColor || (light ? '#334155' : '#f0f2f5');
  const color = highlight
    ? '#00a8e8'
    : compact
      ? light
        ? '#334155'
        : 'rgba(226, 232, 240, 0.72)'
      : baseColor;
  const extColor = highlight
    ? 'rgba(0, 168, 232, 0.75)'
    : compact
      ? light
        ? 'rgba(51, 65, 85, 0.45)'
        : 'rgba(203, 213, 225, 0.45)'
      : baseColor;
  const arrowSize = Math.min(len * 0.3, (compact ? 6 : 9) / zoom);

  ctx.save();
  // Extension lines
  ctx.strokeStyle = extColor;
  ctx.lineWidth = (compact ? 0.85 : 1) / zoom;
  if (dashed) ctx.setLineDash([3 / zoom, 2.5 / zoom]);
  ctx.beginPath();
  ctx.moveTo(x1 + nx * sign * extGap, y1 + ny * sign * extGap);
  ctx.lineTo(d1x + nx * sign * extOver, d1y + ny * sign * extOver);
  ctx.moveTo(x2 + nx * sign * extGap, y2 + ny * sign * extGap);
  ctx.lineTo(d2x + nx * sign * extOver, d2y + ny * sign * extOver);
  ctx.stroke();

  // Main dimension line
  ctx.strokeStyle = color;
  ctx.lineWidth = (compact ? 0.9 : 1.1) / zoom;
  if (dashed) ctx.setLineDash([4 / zoom, 3 / zoom]);
  ctx.beginPath();
  ctx.moveTo(d1x, d1y);
  ctx.lineTo(d2x, d2y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Solid closed arrowheads pointing outward
  const lineAngle = Math.atan2(dy, dx);
  drawArrowhead(ctx, d1x, d1y, lineAngle + Math.PI, arrowSize, color);
  drawArrowhead(ctx, d2x, d2y, lineAngle, arrowSize, color);

  // Text centered in a clean knockout gap
  const mx = (d1x + d2x) / 2;
  const my = (d1y + d2y) / 2;
  ctx.save();
  ctx.translate(mx, my);
  let textAngle = lineAngle;
  if (textAngle > Math.PI / 2 || textAngle < -Math.PI / 2) textAngle += Math.PI;
  ctx.rotate(textAngle);

  const fontSize = (compact ? 9 : 11) / zoom;
  ctx.font = `600 ${fontSize}px "Segoe UI", Consolas, Arial, sans-serif`;
  const tw = ctx.measureText(label).width;
  const padX = (compact ? 2.5 : 4) / zoom;
  const padY = (compact ? 1 : 2) / zoom;
  ctx.fillStyle = light ? '#ffffff' : '#212830';
  ctx.fillRect(-tw / 2 - padX, -fontSize / 2 - padY, tw + padX * 2, fontSize + padY * 2);

  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 0.5 / zoom);
  ctx.restore();

  // Optional draggable offset handle (AutoCAD square blue grip)
  if (showOffsetGrip) {
    const hs = 4.5 / zoom;
    const gx = mx + nx * sign * (compact ? 10 : 14) / zoom;
    const gy = my + ny * sign * (compact ? 10 : 14) / zoom;
    ctx.fillStyle = '#0078d7';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2 / zoom;
    ctx.fillRect(gx - hs, gy - hs, hs * 2, hs * 2);
    ctx.strokeRect(gx - hs, gy - hs, hs * 2, hs * 2);
  }

  ctx.restore();
}

export function getMeasureOffsetHandle(m: MeasureLine, zoom: number): Point {
  const dx = m.x2 - m.x1;
  const dy = m.y2 - m.y1;
  const len = Math.max(1e-4, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const offset = m.offset ?? -24 / zoom;
  const sign = offset >= 0 ? 1 : -1;
  const mx = (m.x1 + m.x2) / 2 + nx * offset;
  const my = (m.y1 + m.y2) / 2 + ny * offset;
  return {
    x: mx + nx * sign * (14 / zoom),
    y: my + ny * sign * (14 / zoom),
  };
}

function drawOsnapMarker(ctx: CanvasRenderingContext2D, sp: SnapResult, zoom: number) {
  const s = 6 / zoom;
  ctx.save();
  ctx.translate(sp.x, sp.y);
  ctx.strokeStyle = '#00e676';
  ctx.lineWidth = 1.8 / zoom;

  switch (sp.mode) {
    case 'endpoint':
      ctx.strokeRect(-s, -s, s * 2, s * 2);
      break;
    case 'midpoint':
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.15);
      ctx.lineTo(s * 1.1, s * 0.9);
      ctx.lineTo(-s * 1.1, s * 0.9);
      ctx.closePath();
      ctx.stroke();
      break;
    case 'center':
      ctx.beginPath();
      ctx.arc(0, 0, s, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'quadrant':
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.15);
      ctx.lineTo(s * 1.15, 0);
      ctx.lineTo(0, s * 1.15);
      ctx.lineTo(-s * 1.15, 0);
      ctx.closePath();
      ctx.stroke();
      break;
    case 'intersection':
      ctx.beginPath();
      ctx.moveTo(-s, -s);
      ctx.lineTo(s, s);
      ctx.moveTo(s, -s);
      ctx.lineTo(-s, s);
      ctx.stroke();
      break;
    case 'perpendicular':
      ctx.beginPath();
      ctx.moveTo(-s, -s);
      ctx.lineTo(-s, s);
      ctx.lineTo(s, s);
      ctx.moveTo(-s, 0);
      ctx.lineTo(0, 0);
      ctx.lineTo(0, s);
      ctx.stroke();
      break;
    case 'nearest':
      ctx.beginPath();
      ctx.moveTo(-s, -s);
      ctx.lineTo(s, -s);
      ctx.lineTo(-s, s);
      ctx.lineTo(s, s);
      ctx.closePath();
      ctx.stroke();
      break;
  }

  // Tiny tooltip label next to marker (like AutoCAD)
  const label = OSNAP_LABELS[sp.mode];
  const fontSize = 10 / zoom;
  ctx.font = `600 ${fontSize}px "Segoe UI", sans-serif`;
  const tw = ctx.measureText(label).width;
  const tx = s + 6 / zoom;
  const ty = -s - 10 / zoom;
  ctx.fillStyle = 'rgba(33, 40, 48, 0.92)';
  ctx.strokeStyle = 'rgba(0, 230, 118, 0.65)';
  ctx.lineWidth = 0.8 / zoom;
  ctx.fillRect(tx - 3 / zoom, ty - 2 / zoom, tw + 6 / zoom, fontSize + 4 / zoom);
  ctx.strokeRect(tx - 3 / zoom, ty - 2 / zoom, tw + 6 / zoom, fontSize + 4 / zoom);
  ctx.fillStyle = '#00e676';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(label, tx, ty);
  ctx.restore();
}

/**
 * Figma-style Alt-hover distance guides between selected object A and hovered target B
 */
function drawFigmaDistanceGuides(
  ctx: CanvasRenderingContext2D,
  a: BBox,
  b: BBox,
  unit: Unit,
  zoom: number
) {
  const color = '#ff4d6d';
  const lineW = 1.2 / zoom;
  const drawBadge = (x: number, y: number, text: string) => {
    const fontSize = 10 / zoom;
    ctx.font = `700 ${fontSize}px Consolas, "Segoe UI", sans-serif`;
    const tw = ctx.measureText(text).width;
    const px = 4 / zoom;
    const py = 2 / zoom;
    ctx.fillStyle = color;
    ctx.fillRect(x - tw / 2 - px, y - fontSize / 2 - py, tw + px * 2, fontSize + py * 2);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5 / zoom);
  };

  ctx.save();
  // Highlight source & target bounding boxes
  ctx.strokeStyle = color;
  ctx.lineWidth = lineW;
  ctx.setLineDash([4 / zoom, 3 / zoom]);
  ctx.strokeRect(a.minX, a.minY, a.maxX - a.minX, a.maxY - a.minY);
  ctx.strokeRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
  ctx.setLineDash([]);

  const aCX = (a.minX + a.maxX) / 2;
  const aCY = (a.minY + a.maxY) / 2;
  const bCX = (b.minX + b.maxX) / 2;
  const bCY = (b.minY + b.maxY) / 2;

  const drawGuide = (x1: number, y1: number, x2: number, y2: number, distCm: number) => {
    if (distCm < 0.5) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineW;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    // Small end ticks
    const tick = 4 / zoom;
    if (Math.abs(y1 - y2) < 0.5) {
      ctx.beginPath();
      ctx.moveTo(x1, y1 - tick); ctx.lineTo(x1, y1 + tick);
      ctx.moveTo(x2, y2 - tick); ctx.lineTo(x2, y2 + tick);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(x1 - tick, y1); ctx.lineTo(x1 + tick, y1);
      ctx.moveTo(x2 - tick, y2); ctx.lineTo(x2 + tick, y2);
      ctx.stroke();
    }
    drawBadge((x1 + x2) / 2, (y1 + y2) / 2, formatLength(distCm, unit));
  };

  // Horizontal distance (gap or overlap offsets)
  if (a.maxX < b.minX) {
    drawGuide(a.maxX, aCY, b.minX, aCY, b.minX - a.maxX);
  } else if (b.maxX < a.minX) {
    drawGuide(b.maxX, aCY, a.minX, aCY, a.minX - b.maxX);
  } else {
    drawGuide(a.minX, aCY, b.minX, aCY, Math.abs(a.minX - b.minX));
    drawGuide(a.maxX, aCY, b.maxX, aCY, Math.abs(a.maxX - b.maxX));
  }

  // Vertical distance (gap or overlap offsets)
  if (a.maxY < b.minY) {
    drawGuide(aCX, a.maxY, aCX, b.minY, b.minY - a.maxY);
  } else if (b.maxY < a.minY) {
    drawGuide(aCX, b.maxY, aCX, a.minY, a.minY - b.maxY);
  } else {
    drawGuide(aCX, a.minY, aCX, b.minY, Math.abs(a.minY - b.minY));
    drawGuide(aCX, a.maxY, aCX, b.maxY, Math.abs(a.maxY - b.maxY));
  }

  ctx.restore();
}

function drawWallDimension(
  ctx: CanvasRenderingContext2D,
  wall: Wall,
  unit: Unit,
  zoom: number,
  bounds: WallsBounds | null
) {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const len = Math.hypot(dx, dy);
  if (len < 30 || len * zoom < 34) return;

  const nx = -dy / len;
  const ny = dx / len;
  let ox = nx;
  let oy = ny;

  if (bounds) {
    const mx = (wall.x1 + wall.x2) / 2;
    const my = (wall.y1 + wall.y2) / 2;
    const eps = 12;
    const isVert = Math.abs(wall.x1 - wall.x2) <= eps;
    const isHoriz = Math.abs(wall.y1 - wall.y2) <= eps;

    if (isVert && Math.abs(mx - bounds.maxX) <= eps) {
      ox = 1; oy = 0; // Right outer wall -> strictly RIGHT (+X)
    } else if (isVert && Math.abs(mx - bounds.minX) <= eps) {
      ox = -1; oy = 0; // Left outer wall -> strictly LEFT (-X)
    } else if (isHoriz && Math.abs(my - bounds.minY) <= eps) {
      ox = 0; oy = -1; // Top outer wall -> strictly UP (-Y)
    } else if (isHoriz && Math.abs(my - bounds.maxY) <= eps) {
      ox = 0; oy = 1; // Bottom outer wall -> strictly DOWN (+Y)
    } else {
      // Interior or slanted wall: push away from building center
      const dot = (mx - bounds.cx) * nx + (my - bounds.cy) * ny;
      if (dot < 0) {
        ox = -nx;
        oy = -ny;
      }
    }
  }

  // Project chosen outward unit vector onto (nx, ny) to get the exact sign for drawLinearDim
  const sign = ox * nx + oy * ny >= 0 ? 1 : -1;
  const offset = sign * (wall.thickness / 2 + 13 / zoom);
  drawLinearDim(ctx, wall.x1, wall.y1, wall.x2, wall.y2, offset, formatLength(len, unit), zoom, false, true, true, false);
}

function drawMeasureLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  unit: Unit,
  zoom: number,
  highlight: boolean,
  offset?: number,
  showOffsetGrip = false,
  customColor?: string
) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1) return;
  const effOffset = offset ?? -24 / zoom;
  drawLinearDim(ctx, x1, y1, x2, y2, effOffset, formatLength(len, unit), zoom, highlight, false, false, showOffsetGrip, customColor);
}

/**
 * Classic AutoCAD DIMANGULAR style: thin arc, two arrowheads tangent at ends, centered degree text
 */
function drawAngleMeasure(
  ctx: CanvasRenderingContext2D,
  am: AngleMeasure,
  zoom: number,
  highlight: boolean,
  isPreview: boolean
) {
  const { vx, vy, x1, y1, x2, y2, radius } = am;
  const sweep = getSweepAngles(vx, vy, x1, y1, x2, y2);
  if (sweep.deg < 0.2) return;

  const color = highlight ? '#00a8e8' : am.color || (isLightCanvas() ? '#334155' : '#f0f2f5');
  const arrowSize = Math.min(radius * 0.45, 9 / zoom);

  ctx.save();
  // Guide rays (subtle dashed when preview or selected)
  if (isPreview || highlight) {
    ctx.strokeStyle = 'rgba(0, 212, 255, 0.5)';
    ctx.lineWidth = 1 / zoom;
    ctx.setLineDash([4 / zoom, 3 / zoom]);
    ctx.beginPath();
    ctx.moveTo(vx, vy);
    ctx.lineTo(x1, y1);
    ctx.moveTo(vx, vy);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Arc line
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.15 / zoom;
  ctx.beginPath();
  ctx.arc(vx, vy, radius, sweep.start, sweep.end, sweep.anticlockwise);
  ctx.stroke();

  // Arrowheads tangent to the arc endpoints
  const p1x = vx + Math.cos(sweep.start) * radius;
  const p1y = vy + Math.sin(sweep.start) * radius;
  const p2x = vx + Math.cos(sweep.end) * radius;
  const p2y = vy + Math.sin(sweep.end) * radius;
  const dir = sweep.anticlockwise ? -1 : 1;
  drawArrowhead(ctx, p1x, p1y, sweep.start - dir * (Math.PI / 2), arrowSize, color);
  drawArrowhead(ctx, p2x, p2y, sweep.end + dir * (Math.PI / 2), arrowSize, color);

  // Degree text in clean gap at midpoint of the arc
  const midAngle = (sweep.start + sweep.end) / 2;
  const tx = vx + Math.cos(midAngle) * radius;
  const ty = vy + Math.sin(midAngle) * radius;
  const degRounded = Number.isInteger(Math.round(sweep.deg * 10) / 10)
    ? `${Math.round(sweep.deg)}°`
    : `${sweep.deg.toFixed(1)}°`;

  const fontSize = 11.5 / zoom;
  ctx.font = `600 ${fontSize}px "Segoe UI", Consolas, Arial, sans-serif`;
  const tw = ctx.measureText(degRounded).width;
  const padX = 4 / zoom;
  const padY = 2 / zoom;
  ctx.fillStyle = '#212830';
  ctx.fillRect(tx - tw / 2 - padX, ty - fontSize / 2 - padY, tw + padX * 2, fontSize + padY * 2);

  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(degRounded, tx, ty + 0.5 / zoom);
  ctx.restore();
}

/**
 * Room Area Zone (Rectangle / Editable Polygon OR Ellipse)
 * Shows translucent tint, room name, auto-calculated area (m²), and vertex/edge grips when selected.
 */
function drawAreaZone(
  ctx: CanvasRenderingContext2D,
  zone: AreaZone,
  selected: boolean,
  zoom: number,
  showHandles: boolean,
  areaEditMode: 'scale' | 'points' = 'scale',
  selectedVertices: number[] = [],
  isRealistic = false
) {
  const areaM2 = getAreaZoneAreaM2(zone);
  const center = getAreaZoneCentroid(zone);

  const buildPath = () => {
    if (zone.shape === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(zone.cx, zone.cy, zone.rx, zone.ry, 0, 0, Math.PI * 2);
    } else if (zone.points.length >= 3) {
      ctx.beginPath();
      ctx.moveTo(zone.points[0].x, zone.points[0].y);
      for (let i = 1; i < zone.points.length; i++) ctx.lineTo(zone.points[i].x, zone.points[i].y);
      ctx.closePath();
    }
  };

  ctx.save();
  if (isRealistic) {
    const nm = zone.name.toLowerCase();
    const isWood = /ngủ|gỗ|deck|hiên|ban công|thay đồ|bed|wood|terrace/.test(nm);
    const isGrass = /sân|vườn|cỏ|cây|garden|yard|tiểu cảnh/.test(nm);
    const isWater = /hồ|bể|nước|bơi|pool|wc|tắm|vệ sinh|bath/.test(nm);
    const baseFill = isWood ? '#b99d7a' : isGrass ? '#cfd8be' : isWater ? '#7da3b0' : '#e8e5df';
    const box = getAreaZoneBBox(zone);

    ctx.save();
    buildPath();
    ctx.clip();
    ctx.fillStyle = baseFill;
    ctx.fillRect(box.minX, box.minY, box.maxX - box.minX, box.maxY - box.minY);

    if (isWood) {
      // Subtle warm wood planks
      ctx.strokeStyle = 'rgba(92, 68, 42, 0.22)';
      ctx.lineWidth = Math.max(0.8 / zoom, 0.7);
      ctx.beginPath();
      for (let y = box.minY; y <= box.maxY; y += 18) {
        ctx.moveTo(box.minX, y);
        ctx.lineTo(box.maxX, y);
      }
      ctx.stroke();
    } else if (isWater) {
      // Soft pool / mosaic tile ripples
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = Math.max(0.8 / zoom, 0.65);
      ctx.beginPath();
      for (let x = box.minX; x <= box.maxX; x += 26) {
        ctx.moveTo(x, box.minY);
        ctx.lineTo(x, box.maxY);
      }
      for (let y = box.minY; y <= box.maxY; y += 26) {
        ctx.moveTo(box.minX, y);
        ctx.lineTo(box.maxX, y);
      }
      ctx.stroke();
    } else if (isGrass) {
      // Soft botanical dot grain
      ctx.fillStyle = 'rgba(94, 118, 69, 0.16)';
      for (let x = box.minX + 12; x < box.maxX; x += 28) {
        for (let y = box.minY + 12; y < box.maxY; y += 28) {
          ctx.beginPath();
          ctx.arc(x, y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      // Soft architectural marble / stone tile grid
      ctx.strokeStyle = 'rgba(110, 108, 102, 0.16)';
      ctx.lineWidth = Math.max(0.8 / zoom, 0.6);
      ctx.beginPath();
      for (let x = box.minX; x <= box.maxX; x += 60) {
        ctx.moveTo(x, box.minY);
        ctx.lineTo(x, box.maxY);
      }
      for (let y = box.minY; y <= box.maxY; y += 60) {
        ctx.moveTo(box.minX, y);
        ctx.lineTo(box.maxX, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  } else {
    // Classic translucent CAD area fill
    ctx.globalAlpha = zone.opacity;
    ctx.fillStyle = zone.color;
    buildPath();
    ctx.fill();
  }

  // Border
  ctx.globalAlpha = 1;
  ctx.strokeStyle = selected ? '#00d4ff' : isRealistic ? 'rgba(90, 92, 95, 0.45)' : zone.color;
  ctx.lineWidth = (selected ? 2 : 1.15) / zoom;
  if (selected && areaEditMode === 'points') ctx.setLineDash([6 / zoom, 4 / zoom]);
  buildPath();
  ctx.stroke();
  ctx.setLineDash([]);

  // Room Name + Area (m²) centered
  const nameSize = 14 / zoom;
  const areaSize = 12 / zoom;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lightZone = isLightCanvas() || isRealistic;
  ctx.font = `700 ${nameSize}px "Segoe UI", Tahoma, sans-serif`;
  ctx.fillStyle = lightZone ? 'rgba(255,255,255,0.85)' : '#0f1419';
  ctx.fillText(zone.name, center.x + 0.8 / zoom, center.y - areaSize * 0.65 + 0.8 / zoom);
  ctx.fillStyle = lightZone ? '#1e1e1e' : '#f8fafc';
  ctx.fillText(zone.name, center.x, center.y - areaSize * 0.65);

  ctx.font = `600 ${areaSize}px Consolas, "Segoe UI", sans-serif`;
  const areaText = `${areaM2.toFixed(2)} m²`;
  ctx.fillStyle = lightZone ? 'rgba(255,255,255,0.85)' : '#0f1419';
  ctx.fillText(areaText, center.x + 0.8 / zoom, center.y + nameSize * 0.55 + 0.8 / zoom);
  ctx.fillStyle = lightZone ? '#334155' : '#e2e8f0';
  ctx.fillText(areaText, center.x, center.y + nameSize * 0.55);

  // Editable handles when single-selected
  if (selected && showHandles) {
    const hs = 5 / zoom;
    if (areaEditMode === 'scale') {
      // Illustrator-style 8-handle Bounding Box (works identically for rect/polygon & ellipse!)
      const b = getAreaZoneBBox(zone);
      const midX = (b.minX + b.maxX) / 2;
      const midY = (b.minY + b.maxY) / 2;

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.2 / zoom;
      ctx.strokeRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);

      const handles: Point[] = [
        { x: b.minX, y: b.minY },
        { x: midX, y: b.minY },
        { x: b.maxX, y: b.minY },
        { x: b.maxX, y: midY },
        { x: b.maxX, y: b.maxY },
        { x: midX, y: b.maxY },
        { x: b.minX, y: b.maxY },
        { x: b.minX, y: midY },
      ];
      for (const h of handles) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0078d7';
        ctx.lineWidth = 1.6 / zoom;
        ctx.fillRect(h.x - hs, h.y - hs, hs * 2, hs * 2);
        ctx.strokeRect(h.x - hs, h.y - hs, hs * 2, hs * 2);
      }
    } else {
      // Direct Point Edit Mode (multi-select, drag together, add/remove points!)
      if (zone.shape === 'ellipse') {
        const anchors = getEllipseAnchors(zone);
        // Subtle midpoint dots to hint user can click to convert to polygon & insert vertex
        for (let i = 0; i < 4; i++) {
          const ang = (i * Math.PI) / 2 - Math.PI / 4;
          const mx = zone.cx + Math.cos(ang) * zone.rx;
          const my = zone.cy + Math.sin(ang) * zone.ry;
          ctx.fillStyle = '#212830';
          ctx.strokeStyle = '#00d4ff';
          ctx.lineWidth = 1.1 / zoom;
          ctx.beginPath();
          ctx.arc(mx, my, 3.6 / zoom, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        for (let i = 0; i < anchors.length; i++) {
          const p = anchors[i];
          const isVertSel = selectedVertices.includes(i);
          ctx.fillStyle = isVertSel ? '#ff9800' : '#0078d7';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = (isVertSel ? 2 : 1.4) / zoom;
          const sz = isVertSel ? hs * 1.2 : hs;
          ctx.fillRect(p.x - sz, p.y - sz, sz * 2, sz * 2);
          ctx.strokeRect(p.x - sz, p.y - sz, sz * 2, sz * 2);
        }
      } else {
        // Midpoint dots (click to insert a new vertex for custom non-square rooms)
        for (let i = 0; i < zone.points.length; i++) {
          const a = zone.points[i];
          const b = zone.points[(i + 1) % zone.points.length];
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          ctx.fillStyle = '#212830';
          ctx.strokeStyle = '#00d4ff';
          ctx.lineWidth = 1.2 / zoom;
          ctx.beginPath();
          ctx.arc(mx, my, 4 / zoom, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        // Corner vertex grips (multi-select & drag freely!)
        for (let i = 0; i < zone.points.length; i++) {
          const p = zone.points[i];
          const isVertSel = selectedVertices.includes(i);
          ctx.fillStyle = isVertSel ? '#ff9800' : '#0078d7';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = (isVertSel ? 2 : 1.4) / zoom;
          const sz = isVertSel ? hs * 1.2 : hs;
          ctx.fillRect(p.x - sz, p.y - sz, sz * 2, sz * 2);
          ctx.strokeRect(p.x - sz, p.y - sz, sz * 2, sz * 2);
        }
      }
    }
  }

  ctx.restore();
}

function drawPillText(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, bg: string, fg: string, zoom: number) {
  ctx.save();
  const fontSize = 11.5 / zoom;
  ctx.font = `600 ${fontSize}px Consolas, "Segoe UI", sans-serif`;
  const tw = ctx.measureText(text).width;
  const px = 6 / zoom;
  const py = 3 / zoom;
  ctx.fillStyle = bg;
  ctx.fillRect(x - tw / 2 - px, y - fontSize / 2 - py, tw + px * 2, fontSize + py * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1 / zoom;
  ctx.strokeRect(x - tw / 2 - px, y - fontSize / 2 - py, tw + px * 2, fontSize + py * 2);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5 / zoom);
  ctx.restore();
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const result: string[] = [];
  const paragraphs = text.split('\n');
  for (const para of paragraphs) {
    if (!para) {
      result.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        result.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    if (line) result.push(line);
  }
  return result.length > 0 ? result : [''];
}

function drawLabel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  fontSize: number,
  color: string,
  selected: boolean,
  zoom: number,
  boxWidth?: number,
  boxHeight?: number
) {
  ctx.save();
  const lineHeight = fontSize * 1.32;

  if (boxWidth && boxWidth > 10) {
    // Area / Body Text (top-left anchored at x, y, word-wrapped inside boxWidth)
    ctx.font = `400 ${fontSize}px "Segoe UI", Tahoma, Arial, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const lines = wrapTextLines(ctx, text, boxWidth);
    const drawnH = Math.max(boxHeight || 0, lines.length * lineHeight);
    if (selected) {
      ctx.strokeStyle = '#00d4ff';
      ctx.lineWidth = 1.4 / zoom;
      ctx.setLineDash([4 / zoom, 3 / zoom]);
      ctx.strokeRect(x - 4, y - 4, boxWidth + 8, drawnH + 8);
      ctx.setLineDash([]);
    }
    lines.forEach((ln, idx) => {
      const ly = y + idx * lineHeight;
      ctx.fillStyle = 'rgba(20, 26, 33, 0.8)';
      ctx.fillText(ln, x + 0.8, ly + 0.8);
      ctx.fillStyle = selected ? '#7dd3fc' : color;
      ctx.fillText(ln, x, ly);
    });
    ctx.restore();
    return;
  }

  // Point / Title Text (centered at x, y, supports manual line breaks)
  ctx.font = `600 ${fontSize}px "Segoe UI", Tahoma, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = text.split('\n');
  const maxW = Math.max(40, ...lines.map((ln) => ctx.measureText(ln).width));
  const totalH = lines.length * lineHeight;
  if (selected) {
    ctx.strokeStyle = '#00d4ff';
    ctx.lineWidth = 1.4 / zoom;
    ctx.setLineDash([4 / zoom, 3 / zoom]);
    ctx.strokeRect(x - maxW / 2 - 8, y - totalH / 2 - 4, maxW + 16, totalH + 8);
    ctx.setLineDash([]);
  }
  const startY = y - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((ln, idx) => {
    const ly = startY + idx * lineHeight;
    ctx.fillStyle = 'rgba(20, 26, 33, 0.8)';
    ctx.fillText(ln, x + 1, ly + 1);
    ctx.fillStyle = selected ? '#00d4ff' : color;
    ctx.fillText(ln, x, ly);
  });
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
    ctx.font = `600 ${Math.max(8, baseFont * 0.45)}px "Segoe UI", Tahoma, sans-serif`;
    ctx.fillStyle = 'rgba(232, 234, 237, 0.85)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${p.dirLabel} · ${p.name}`, cx, cy + cellH * 0.44);

    // Vận Tinh (Period Star) — center
    ctx.font = `700 ${baseFont * 1.15}px Consolas, "Segoe UI", sans-serif`;
    ctx.fillStyle = getStarColor(p.period, period);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.period), cx, cy + cellH * 0.05);

    // Sơn Tinh (Mountain Star) — top-left
    ctx.font = `700 ${baseFont * 0.85}px Consolas, "Segoe UI", sans-serif`;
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
        ctx.font = `700 ${11 / zoom}px Consolas, "Segoe UI", sans-serif`;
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
      ctx.font = `700 ${Math.max(11, Math.min(18, radius * 0.055))}px "Segoe UI", Tahoma, sans-serif`;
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
      ctx.font = `700 ${Math.max(12, Math.min(20, radius * 0.06))}px "Segoe UI", Tahoma, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${d.symbol} ${d.trigram}`, 0, -radius * 0.03);
      ctx.font = `600 ${Math.max(9, Math.min(13, radius * 0.038))}px "Segoe UI", Tahoma, sans-serif`;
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

export function hitTestAreaZone(pt: Point, zone: AreaZone): boolean {
  if (zone.shape === 'ellipse') {
    return pointInEllipse(pt, zone.cx, zone.cy, zone.rx, zone.ry);
  }
  return pointInPolygon(pt, zone.points);
}

export function hitTestAngleMeasure(pt: Point, am: AngleMeasure, toleranceCm: number): boolean {
  const d = Math.hypot(pt.x - am.vx, pt.y - am.vy);
  if (Math.abs(d - am.radius) <= toleranceCm + 8) return true;
  if (d <= toleranceCm + 6) return true;
  return false;
}

export function getSectionTabRect(
  sec: SectionItem,
  zoom: number
): { x: number; y: number; w: number; h: number } {
  const h = 22 / zoom;
  const estW = Math.max(76 / zoom, (sec.name.length * 7.2 + 20) / zoom);
  return { x: sec.x, y: sec.y - h - 4 / zoom, w: estW, h };
}

export function drawSection(
  ctx: CanvasRenderingContext2D,
  sec: SectionItem,
  selected: boolean,
  zoom: number,
  showHandles: boolean
) {
  ctx.save();

  // Tinted container background
  ctx.save();
  ctx.globalAlpha = sec.opacity;
  ctx.fillStyle = sec.color;
  ctx.fillRect(sec.x, sec.y, sec.width, sec.height);
  ctx.restore();

  // Outer border
  ctx.strokeStyle = selected ? '#00d4ff' : sec.color;
  ctx.lineWidth = (selected ? 2 : 1.25) / zoom;
  ctx.strokeRect(sec.x, sec.y, sec.width, sec.height);

  // Figma-style top-left label pill tab
  const fontSize = Math.max(10, 12) / zoom;
  ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
  const textW = ctx.measureText(sec.name).width;
  const padX = 8 / zoom;
  const tabH = 22 / zoom;
  const tabW = Math.max(textW + padX * 2, 54 / zoom);
  const tabX = sec.x;
  const tabY = sec.y - tabH - 4 / zoom;
  const r = 5 / zoom;

  ctx.fillStyle = selected ? '#00a8e8' : sec.color;
  ctx.beginPath();
  ctx.roundRect(tabX, tabY, tabW, tabH, r);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(sec.name, tabX + padX, tabY + tabH / 2 + 0.5 / zoom);

  // 4 corner + 4 edge midpoint resize handles when single-selected
  if (selected && showHandles) {
    const hs = 8 / zoom;
    const handles = [
      { x: sec.x, y: sec.y },
      { x: sec.x + sec.width, y: sec.y },
      { x: sec.x + sec.width, y: sec.y + sec.height },
      { x: sec.x, y: sec.y + sec.height },
      { x: sec.x + sec.width / 2, y: sec.y },
      { x: sec.x + sec.width, y: sec.y + sec.height / 2 },
      { x: sec.x + sec.width / 2, y: sec.y + sec.height },
      { x: sec.x, y: sec.y + sec.height / 2 },
    ];
    for (const c of handles) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#00a8e8';
      ctx.lineWidth = 1.5 / zoom;
      ctx.fillRect(c.x - hs / 2, c.y - hs / 2, hs, hs);
      ctx.strokeRect(c.x - hs / 2, c.y - hs / 2, hs, hs);
    }
  }

  ctx.restore();
}

export function hitTestSection(
  floor: FloorPlanLayer,
  wx: number,
  wy: number,
  zoom: number
): SectionItem | null {
  const secs = floor.sections || [];
  const edgeTol = 8 / zoom;
  for (let i = secs.length - 1; i >= 0; i--) {
    const sec = secs[i];
    const tab = getSectionTabRect(sec, zoom);
    if (wx >= tab.x && wx <= tab.x + tab.w && wy >= tab.y && wy <= tab.y + tab.h) {
      return sec;
    }
    const inOuterX = wx >= sec.x - edgeTol && wx <= sec.x + sec.width + edgeTol;
    const inOuterY = wy >= sec.y - edgeTol && wy <= sec.y + sec.height + edgeTol;
    const inInnerX = wx > sec.x + edgeTol && wx < sec.x + sec.width - edgeTol;
    const inInnerY = wy > sec.y + edgeTol && wy < sec.y + sec.height - edgeTol;
    if (inOuterX && inOuterY && !(inInnerX && inInnerY)) {
      return sec;
    }
  }
  return null;
}
