import { create } from 'zustand';
import {
  AlignMode,
  AngleMeasure,
  AreaShapeType,
  AreaZone,
  BackgroundImage,
  CompassItem,
  FloorPlanLayer,
  FlyingStarGrid,
  FurnitureCatalogItem,
  FurnitureItem,
  ImageItem,
  MeasureLine,
  MeasureMode,
  Opening,
  OpeningType,
  OsnapConfig,
  OsnapMode,
  Point,
  ProjectData,
  SectionItem,
  Selection,
  SelectionItem,
  TextLabel,
  Tool,
  Unit,
  Wall,
  WallFillStyle,
  sameSelectionItem,
} from '../types';
import { createBlankProject, createSampleProject } from '../data/sampleProject';
import { getSolarYear, normalizeAngle } from '../data/fengshui';
import { uid } from '../utils/units';
import {
  ellipseToPolygon,
  getAreaZoneAreaCm2,
  getAreaZoneBBox,
  scalePointsToBBox,
  scalePolygonToArea,
  setPolygonEdgeLength,
} from '../utils/geometry';
import {
  getItemBBox,
  getSelectionBBox,
  intersectAreaZones,
  minusFrontAreaZones,
  splitWallAtMidpoint,
  splitWallsAtIntersections,
  uniteAreaZones,
  uniteSelectedWalls,
} from '../utils/pathfinder';

const STORAGE_KEY = 'floorplan_editor_v1_project';
const THEME_STORAGE_KEY = 'floorplan_editor_theme';
const MAX_HISTORY = 50;

export type ThemeMode = 'light' | 'dark' | 'system';
export type FurnitureRenderStyle = 'colored' | 'stroke';
export type PlanRenderStyle = 'autocad' | 'realistic';

function loadInitialRenderStyle(): PlanRenderStyle {
  try {
    const saved = localStorage.getItem('floorplan_render_style');
    if (saved === 'autocad' || saved === 'realistic') return saved;
  } catch {
    // ignore
  }
  return 'autocad';
}

function loadInitialFurnitureStyle(): FurnitureRenderStyle {
  try {
    const saved = localStorage.getItem('floorplan_furniture_style');
    if (saved === 'colored' || saved === 'stroke') return saved;
  } catch {
    // ignore
  }
  return 'colored';
}

function loadInitialTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  } catch {
    // ignore
  }
  return 'dark';
}

export function applyThemeToDom(mode: ThemeMode) {
  if (typeof document === 'undefined') return;
  const prefersLight =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: light)').matches;
  const isLight = mode === 'light' || (mode === 'system' && prefersLight);
  document.documentElement.classList.toggle('light-theme', isLight);
}

/** Ensure older saved projects migrate cleanly to compasses[] & flyingStars[] */
function normalizeProject(raw: any): ProjectData {
  const legacyCompass = raw?.compass;
  const floors: FloorPlanLayer[] = (raw.floors || []).map((f: any, idx: number) => ({
    id: f.id || uid('floor'),
    name: f.name || `Tầng ${idx + 1}`,
    walls: Array.isArray(f.walls) ? f.walls : [],
    openings: Array.isArray(f.openings) ? f.openings : [],
    furniture: Array.isArray(f.furniture) ? f.furniture : [],
    labels: Array.isArray(f.labels) ? f.labels : [],
    measures: Array.isArray(f.measures) ? f.measures : [],
    angleMeasures: Array.isArray(f.angleMeasures) ? f.angleMeasures : [],
    areas: Array.isArray(f.areas) ? f.areas : [],
    sections: Array.isArray(f.sections) ? f.sections : [],
    images: Array.isArray(f.images) ? f.images : [],
    compasses: Array.isArray(f.compasses)
      ? f.compasses
      : idx === 0 && legacyCompass && legacyCompass.visible
        ? [
            {
              id: uid('c'),
              name: 'La Kinh chính',
              x: legacyCompass.x ?? 250,
              y: legacyCompass.y ?? 600,
              radius: legacyCompass.radius ?? 340,
              rotation: legacyCompass.rotation ?? 0,
              opacity: legacyCompass.opacity ?? 0.72,
              show24Mountains: legacyCompass.show24Mountains ?? true,
              showBagua: legacyCompass.showBagua ?? true,
              showDegrees: legacyCompass.showDegrees ?? true,
              showRays: legacyCompass.showRays ?? true,
              locked: legacyCompass.locked ?? false,
            },
          ]
        : [],
    flyingStars: Array.isArray(f.flyingStars) ? f.flyingStars : [],
  }));
  return {
    name: raw.name || 'Mặt bằng',
    unit: raw.unit === 'mm' || raw.unit === 'cm' ? raw.unit : 'm',
    activeFloorId: raw.activeFloorId || floors[0]?.id || 'floor_1',
    background: raw.background ?? null,
    floors,
  };
}

function loadInitialProject(): ProjectData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.floors) && parsed.floors.length > 0) {
        return normalizeProject(parsed);
      }
    }
  } catch {
    // ignore storage errors
  }
  return createBlankProject();
}

function saveToStorage(project: ProjectData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
  } catch {
    // ignore quota errors
  }
}

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

interface ClipboardData {
  walls: Wall[];
  openings: Opening[];
  furniture: FurnitureItem[];
  labels: TextLabel[];
  measures: MeasureLine[];
  angleMeasures: AngleMeasure[];
  areas: AreaZone[];
  compasses: CompassItem[];
  flyingStars: FlyingStarGrid[];
}

function computeHouseBounds(floor: FloorPlanLayer): { x: number; y: number; width: number; height: number } | null {
  if (floor.walls.length === 0) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const w of floor.walls) {
    minX = Math.min(minX, w.x1, w.x2);
    maxX = Math.max(maxX, w.x1, w.x2);
    minY = Math.min(minY, w.y1, w.y2);
    maxY = Math.max(maxY, w.y1, w.y2);
  }
  const width = Math.max(120, maxX - minX);
  const height = Math.max(120, maxY - minY);
  return { x: minX + width / 2, y: minY + height / 2, width, height };
}

/** Cluster separate floor plans (walls within gapCm of each other belong to the same house cluster). */
function computeWallClusterBounds(
  walls: Wall[],
  gapCm = 120
): { x: number; y: number; width: number; height: number; minX: number; minY: number; maxX: number; maxY: number }[] {
  if (walls.length === 0) return [];
  const boxes = walls.map((w) => ({
    minX: Math.min(w.x1, w.x2) - gapCm,
    minY: Math.min(w.y1, w.y2) - gapCm,
    maxX: Math.max(w.x1, w.x2) + gapCm,
    maxY: Math.max(w.y1, w.y2) + gapCm,
    rawMinX: Math.min(w.x1, w.x2),
    rawMinY: Math.min(w.y1, w.y2),
    rawMaxX: Math.max(w.x1, w.x2),
    rawMaxY: Math.max(w.y1, w.y2),
  }));
  const visited = new Array(walls.length).fill(false);
  const clusters: { x: number; y: number; width: number; height: number; minX: number; minY: number; maxX: number; maxY: number }[] = [];

  for (let i = 0; i < walls.length; i++) {
    if (visited[i]) continue;
    const queue = [i];
    visited[i] = true;
    let minX = boxes[i].rawMinX;
    let minY = boxes[i].rawMinY;
    let maxX = boxes[i].rawMaxX;
    let maxY = boxes[i].rawMaxY;
    while (queue.length > 0) {
      const idx = queue.pop()!;
      const b = boxes[idx];
      minX = Math.min(minX, b.rawMinX);
      minY = Math.min(minY, b.rawMinY);
      maxX = Math.max(maxX, b.rawMaxX);
      maxY = Math.max(maxY, b.rawMaxY);
      for (let j = 0; j < walls.length; j++) {
        if (visited[j]) continue;
        const o = boxes[j];
        if (b.minX <= o.maxX && b.maxX >= o.minX && b.minY <= o.maxY && b.maxY >= o.minY) {
          visited[j] = true;
          queue.push(j);
        }
      }
    }
    const width = Math.max(120, maxX - minX);
    const height = Math.max(120, maxY - minY);
    clusters.push({ x: minX + width / 2, y: minY + height / 2, width, height, minX, minY, maxX, maxY });
  }
  return clusters;
}

/** Smart bounds at (refX, refY): checks containing Section → containing AreaZone → closest house wall cluster. */
function computeSmartBoundsAt(
  floor: FloorPlanLayer,
  refX: number,
  refY: number
): { x: number; y: number; width: number; height: number } | null {
  // 1. Inside a Section?
  const sections = floor.sections || [];
  for (let i = sections.length - 1; i >= 0; i--) {
    const s = sections[i];
    if (refX >= s.x && refX <= s.x + s.width && refY >= s.y && refY <= s.y + s.height) {
      return { x: s.x + s.width / 2, y: s.y + s.height / 2, width: s.width, height: s.height };
    }
  }
  // 2. Inside a Room / AreaZone?
  const areas = floor.areas || [];
  for (let i = areas.length - 1; i >= 0; i--) {
    const bb = getAreaZoneBBox(areas[i]);
    if (bb && refX >= bb.minX && refX <= bb.maxX && refY >= bb.minY && refY <= bb.maxY) {
      const w = Math.max(60, bb.maxX - bb.minX);
      const h = Math.max(60, bb.maxY - bb.minY);
      return { x: (bb.minX + bb.maxX) / 2, y: (bb.minY + bb.maxY) / 2, width: w, height: h };
    }
  }
  // 3. Closest house wall cluster
  const clusters = computeWallClusterBounds(floor.walls);
  if (clusters.length > 0) {
    let best = clusters[0];
    let bestDist = Infinity;
    for (const c of clusters) {
      const dx = Math.max(c.minX - refX, 0, refX - c.maxX);
      const dy = Math.max(c.minY - refY, 0, refY - c.maxY);
      const d = Math.hypot(dx, dy);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return { x: best.x, y: best.y, width: best.width, height: best.height };
  }
  return computeHouseBounds(floor);
}

function resolveBoundsForTarget(
  floor: FloorPlanLayer,
  target: string,
  refX: number,
  refY: number
): { x: number; y: number; width: number; height: number } | null {
  if (target === 'auto') return computeSmartBoundsAt(floor, refX, refY);
  if (target === 'house') {
    const clusters = computeWallClusterBounds(floor.walls);
    if (clusters.length === 1) return clusters[0];
    return computeSmartBoundsAt(floor, refX, refY) || computeHouseBounds(floor);
  }
  if (target.startsWith('section:')) {
    const sid = target.slice(8);
    const sec = (floor.sections || []).find((s) => s.id === sid);
    if (sec) return { x: sec.x + sec.width / 2, y: sec.y + sec.height / 2, width: sec.width, height: sec.height };
  }
  if (target.startsWith('area:')) {
    const aid = target.slice(5);
    const ar = (floor.areas || []).find((a) => a.id === aid);
    if (ar) {
      const bb = getAreaZoneBBox(ar);
      if (bb) {
        const w = Math.max(60, bb.maxX - bb.minX);
        const h = Math.max(60, bb.maxY - bb.minY);
        return { x: (bb.minX + bb.maxX) / 2, y: (bb.minY + bb.maxY) / 2, width: w, height: h };
      }
    }
  }
  return null;
}

function getGroupIdForItem(floor: FloorPlanLayer, item: SelectionItem): string | undefined {
  if (item.kind === 'wall') return floor.walls.find((x) => x.id === item.id)?.groupId;
  if (item.kind === 'furniture') return floor.furniture.find((x) => x.id === item.id)?.groupId;
  if (item.kind === 'label') return floor.labels.find((x) => x.id === item.id)?.groupId;
  if (item.kind === 'measure') return floor.measures.find((x) => x.id === item.id)?.groupId;
  if (item.kind === 'angleMeasure') return (floor.angleMeasures || []).find((x) => x.id === item.id)?.groupId;
  if (item.kind === 'area') return (floor.areas || []).find((x) => x.id === item.id)?.groupId;
  if (item.kind === 'compass') return floor.compasses.find((x) => x.id === item.id)?.groupId;
  if (item.kind === 'flyingStar') return floor.flyingStars.find((x) => x.id === item.id)?.groupId;
  return undefined;
}

export function getItemsInGroup(floor: FloorPlanLayer, groupId: string): Selection {
  const items: Selection = [];
  for (const w of floor.walls) if (w.groupId === groupId) items.push({ kind: 'wall', id: w.id });
  for (const f of floor.furniture) if (f.groupId === groupId) items.push({ kind: 'furniture', id: f.id });
  for (const l of floor.labels) if (l.groupId === groupId) items.push({ kind: 'label', id: l.id });
  for (const m of floor.measures) if (m.groupId === groupId) items.push({ kind: 'measure', id: m.id });
  for (const a of floor.angleMeasures || []) if (a.groupId === groupId) items.push({ kind: 'angleMeasure', id: a.id });
  for (const ar of floor.areas || []) if (ar.groupId === groupId) items.push({ kind: 'area', id: ar.id });
  for (const c of floor.compasses) if (c.groupId === groupId) items.push({ kind: 'compass', id: c.id });
  for (const fs of floor.flyingStars) if (fs.groupId === groupId) items.push({ kind: 'flyingStar', id: fs.id });
  return items;
}

function getSelectionSnapshot(floor: FloorPlanLayer, selection: Selection): ClipboardData {
  const wallIds = new Set(selection.filter((s) => s.kind === 'wall').map((s) => s.id));
  const furnitureIds = new Set(selection.filter((s) => s.kind === 'furniture').map((s) => s.id));
  const labelIds = new Set(selection.filter((s) => s.kind === 'label').map((s) => s.id));
  const measureIds = new Set(selection.filter((s) => s.kind === 'measure').map((s) => s.id));
  const angleIds = new Set(selection.filter((s) => s.kind === 'angleMeasure').map((s) => s.id));
  const areaIds = new Set(selection.filter((s) => s.kind === 'area').map((s) => s.id));
  const compassIds = new Set(selection.filter((s) => s.kind === 'compass').map((s) => s.id));
  const fsIds = new Set(selection.filter((s) => s.kind === 'flyingStar').map((s) => s.id));

  return {
    walls: floor.walls.filter((w) => wallIds.has(w.id)),
    openings: floor.openings.filter((o) => wallIds.has(o.wallId)),
    furniture: floor.furniture.filter((f) => furnitureIds.has(f.id)),
    labels: floor.labels.filter((l) => labelIds.has(l.id)),
    measures: floor.measures.filter((m) => measureIds.has(m.id)),
    angleMeasures: (floor.angleMeasures || []).filter((a) => angleIds.has(a.id)),
    areas: (floor.areas || []).filter((ar) => areaIds.has(ar.id)),
    compasses: floor.compasses.filter((c) => compassIds.has(c.id)),
    flyingStars: floor.flyingStars.filter((fs) => fsIds.has(fs.id)),
  };
}

function insertClipboardIntoFloor(
  floor: FloorPlanLayer,
  clip: ClipboardData,
  offsetX: number,
  offsetY: number
): { floor: FloorPlanLayer; newSelection: Selection } {
  const wallIdMap = new Map<string, string>();
  const groupIdMap = new Map<string, string>();
  const mapGroup = (gid?: string) => {
    if (!gid) return undefined;
    if (!groupIdMap.has(gid)) groupIdMap.set(gid, uid('grp'));
    return groupIdMap.get(gid);
  };
  const newSelection: Selection = [];

  const newWalls = clip.walls.map((w) => {
    const id = uid('w');
    wallIdMap.set(w.id, id);
    newSelection.push({ kind: 'wall', id });
    return {
      ...w,
      id,
      groupId: mapGroup(w.groupId),
      x1: w.x1 + offsetX,
      y1: w.y1 + offsetY,
      x2: w.x2 + offsetX,
      y2: w.y2 + offsetY,
    };
  });

  const newOpenings = clip.openings
    .filter((o) => wallIdMap.has(o.wallId))
    .map((o) => ({ ...o, id: uid('o'), wallId: wallIdMap.get(o.wallId)! }));

  const newFurniture = clip.furniture.map((f) => {
    const id = uid('f');
    newSelection.push({ kind: 'furniture', id });
    return { ...f, id, groupId: mapGroup(f.groupId), x: f.x + offsetX, y: f.y + offsetY };
  });

  const newLabels = clip.labels.map((l) => {
    const id = uid('l');
    newSelection.push({ kind: 'label', id });
    return { ...l, id, groupId: mapGroup(l.groupId), x: l.x + offsetX, y: l.y + offsetY };
  });

  const newMeasures = clip.measures.map((m) => {
    const id = uid('m');
    newSelection.push({ kind: 'measure', id });
    return {
      ...m,
      id,
      groupId: mapGroup(m.groupId),
      x1: m.x1 + offsetX,
      y1: m.y1 + offsetY,
      x2: m.x2 + offsetX,
      y2: m.y2 + offsetY,
    };
  });

  const newAngles = (clip.angleMeasures || []).map((a) => {
    const id = uid('ang');
    newSelection.push({ kind: 'angleMeasure', id });
    return {
      ...a,
      id,
      groupId: mapGroup(a.groupId),
      vx: a.vx + offsetX,
      vy: a.vy + offsetY,
      x1: a.x1 + offsetX,
      y1: a.y1 + offsetY,
      x2: a.x2 + offsetX,
      y2: a.y2 + offsetY,
    };
  });

  const newAreas = (clip.areas || []).map((ar) => {
    const id = uid('area');
    newSelection.push({ kind: 'area', id });
    return {
      ...ar,
      id,
      groupId: mapGroup(ar.groupId),
      points: ar.points.map((p) => ({ x: p.x + offsetX, y: p.y + offsetY })),
      cx: ar.cx + offsetX,
      cy: ar.cy + offsetY,
    };
  });

  const newCompasses = clip.compasses.map((c) => {
    const id = uid('c');
    newSelection.push({ kind: 'compass', id });
    return {
      ...c,
      id,
      name: `${c.name} (Copy)`,
      groupId: mapGroup(c.groupId),
      locked: false,
      x: c.x + offsetX,
      y: c.y + offsetY,
    };
  });

  const newFlyingStars = clip.flyingStars.map((fs) => {
    const id = uid('fs');
    newSelection.push({ kind: 'flyingStar', id });
    return {
      ...fs,
      id,
      name: `${fs.name} (Copy)`,
      groupId: mapGroup(fs.groupId),
      locked: false,
      x: fs.x + offsetX,
      y: fs.y + offsetY,
    };
  });

  return {
    floor: {
      ...floor,
      walls: [...floor.walls, ...newWalls],
      openings: [...floor.openings, ...newOpenings],
      furniture: [...floor.furniture, ...newFurniture],
      labels: [...floor.labels, ...newLabels],
      measures: [...floor.measures, ...newMeasures],
      angleMeasures: [...(floor.angleMeasures || []), ...newAngles],
      areas: [...(floor.areas || []), ...newAreas],
      compasses: [...floor.compasses, ...newCompasses],
      flyingStars: [...floor.flyingStars, ...newFlyingStars],
    },
    newSelection,
  };
}

function updateActiveFloor(
  project: ProjectData,
  updater: (floor: FloorPlanLayer) => FloorPlanLayer
): ProjectData {
  return {
    ...project,
    floors: project.floors.map((f) => (f.id === project.activeFloorId ? updater(f) : f)),
  };
}

interface PlanState {
  project: ProjectData;
  past: ProjectData[];
  future: ProjectData[];
  clipboard: ClipboardData | null;

  tool: Tool;
  selection: Selection;
  keyObject: SelectionItem | null;
  camera: Camera;
  smartGuides: boolean;
  snapToPoints: boolean;
  osnapModes: OsnapConfig;
  orthoMode: boolean;
  showDimensions: boolean;
  showUnderlay: boolean;
  defaultWallThickness: number;
  defaultWallFillStyle: WallFillStyle;
  defaultWallColor: string;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  furnitureStyle: FurnitureRenderStyle;
  setFurnitureStyle: (style: FurnitureRenderStyle) => void;
  fengShuiPanelOpen: boolean;
  setFengShuiPanelOpen: (open: boolean) => void;
  renderStyle: PlanRenderStyle;
  setRenderStyle: (style: PlanRenderStyle) => void;
  defaultOpeningType: OpeningType;
  measureMode: MeasureMode;
  areaShape: AreaShapeType;
  areaEditMode: 'scale' | 'points';
  selectedAreaVertices: number[];

  setTool: (tool: Tool) => void;
  setMeasureMode: (mode: MeasureMode) => void;
  setAreaShape: (shape: AreaShapeType) => void;
  setAreaEditMode: (mode: 'scale' | 'points') => void;
  setSelectedAreaVertices: (indices: number[]) => void;
  toggleAreaVertex: (index: number) => void;
  setSelection: (sel: Selection) => void;
  setKeyObject: (item: SelectionItem | null) => void;
  selectSingle: (item: SelectionItem | null, expandGroup?: boolean) => void;
  toggleSelection: (item: SelectionItem) => void;
  selectAll: () => void;
  setCamera: (cam: Partial<Camera>) => void;
  toggleSmartGuides: () => void;
  toggleSnapToPoints: () => void;
  toggleOsnapMode: (mode: OsnapMode) => void;
  toggleOrthoMode: () => void;
  toggleDimensions: () => void;
  toggleUnderlay: () => void;
  setDefaultWallThickness: (t: number) => void;
  setDefaultWallFillStyle: (style: WallFillStyle) => void;
  setDefaultWallColor: (color: string) => void;
  setDefaultOpeningType: (type: OpeningType) => void;

  setProjectName: (name: string) => void;
  setUnit: (unit: Unit) => void;
  loadProject: (data: ProjectData) => void;
  resetSample: () => void;
  resetBlank: () => void;

  pushHistory: () => void;
  undo: () => void;
  redo: () => void;

  setActiveFloor: (id: string) => void;
  addFloor: () => void;
  duplicateFloor: () => void;
  renameFloor: (id: string, name: string) => void;
  deleteFloor: (id: string) => void;

  addWall: (wall: Omit<Wall, 'id'>) => Wall;
  addRoomWalls: (x1: number, y1: number, x2: number, y2: number, thickness: number) => void;
  updateWall: (id: string, patch: Partial<Wall>, recordHistory?: boolean) => void;
  deleteWall: (id: string) => void;

  addOpening: (opening: Omit<Opening, 'id'>) => Opening;
  updateOpening: (id: string, patch: Partial<Opening>, recordHistory?: boolean) => void;
  deleteOpening: (id: string) => void;

  addFurnitureFromCatalog: (item: FurnitureCatalogItem, x: number, y: number) => FurnitureItem;
  updateFurniture: (id: string, patch: Partial<FurnitureItem>, recordHistory?: boolean) => void;
  rotateFurniture: (id: string, deltaDeg: number) => void;
  deleteFurniture: (id: string) => void;

  addLabel: (label: Omit<TextLabel, 'id'>) => TextLabel;
  updateLabel: (id: string, patch: Partial<TextLabel>, recordHistory?: boolean) => void;
  deleteLabel: (id: string) => void;

  addMeasure: (m: Omit<MeasureLine, 'id'>) => MeasureLine;
  updateMeasure: (id: string, patch: Partial<MeasureLine>, recordHistory?: boolean) => void;
  deleteMeasure: (id: string) => void;

  addAngleMeasure: (m: Omit<AngleMeasure, 'id'>) => AngleMeasure;
  updateAngleMeasure: (id: string, patch: Partial<AngleMeasure>, recordHistory?: boolean) => void;
  deleteAngleMeasure: (id: string) => void;

  addAreaZone: (zone: Omit<AreaZone, 'id'>) => AreaZone;
  updateAreaZone: (id: string, patch: Partial<AreaZone>, recordHistory?: boolean) => void;
  scaleAreaZoneToM2: (id: string, targetM2: number) => void;
  setAreaZoneDimensions: (id: string, widthCm?: number, heightCm?: number) => void;
  setAreaEdgeLength: (id: string, edgeIndex: number, targetLenCm: number) => void;
  convertEllipseToPolygon: (id: string, segments?: number) => void;
  addAreaVertex: (id: string, afterIndex: number, pt: Point) => void;
  removeAreaVertex: (id: string, index: number) => void;
  removeSelectedAreaVertices: (id: string) => void;
  deleteAreaZone: (id: string) => void;

  // Sections (Figma-like grouping/export frames)
  addSection: (bounds: { x: number; y: number; width: number; height: number }, name?: string) => string;
  updateSection: (id: string, patch: Partial<SectionItem>, recordHistory?: boolean) => void;
  deleteSection: (id: string) => void;
  moveSectionWithContents: (id: string, dx: number, dy: number, recordHistory?: boolean) => void;
  resizeSectionToFit: (id: string, marginCm?: number) => void;
  addImage: (img: Omit<ImageItem, 'id'>) => string;
  updateImage: (id: string, patch: Partial<ImageItem>, recordHistory?: boolean) => void;
  deleteImage: (id: string) => void;

  // Multiple La Kinh Compasses
  addCompass: () => CompassItem;
  updateCompass: (id: string, patch: Partial<CompassItem>, recordHistory?: boolean) => void;
  deleteCompass: (id: string) => void;

  // Multiple Cửu Cung Phi Tinh (Flying Stars)
  addFlyingStar: (fitToHouse?: boolean) => FlyingStarGrid;
  updateFlyingStar: (id: string, patch: Partial<FlyingStarGrid>, recordHistory?: boolean) => void;
  fitFlyingStarToHouse: (id: string) => void;
  fitFlyingStarToTarget: (id: string, target: string) => void;
  anchorCompassToTarget: (id: string, target: string) => void;
  deleteFlyingStar: (id: string) => void;
  syncCompassToFlyingStars: (compassId: string) => void;
  syncFlyingStarToCompasses: (fsId: string) => void;

  // Grouping, Align, Pathfinder & Multi-selection actions
  groupSelected: () => void;
  ungroupSelected: () => void;
  alignSelected: (mode: AlignMode, alignTo?: 'selection' | 'house' | 'key') => void;
  distributeSelected: (axis: 'x' | 'y') => void;
  distributeSpacing: (axis: 'x' | 'y', gapCm: number) => void;
  updateSelectedWallsStyle: (patch: Partial<Pick<Wall, 'fillStyle' | 'color' | 'thickness'>>) => void;
  updateSelectedAreasStyle: (patch: Partial<Pick<AreaZone, 'color' | 'opacity'>>, recordHistory?: boolean) => void;
  applyFillToSelected: (patch: { color?: string; opacity?: number }, recordHistory?: boolean) => void;
  applyAppearanceToSelected: (patch: { opacity?: number; hidden?: boolean }, recordHistory?: boolean) => void;
  updateAllWallsStyle: (patch: Partial<Pick<Wall, 'fillStyle' | 'color' | 'thickness'>>) => void;
  uniteSelectedWallsAction: () => void;
  uniteAllCollinearWalls: () => void;
  splitSelectedWallsAtIntersections: () => void;
  splitSelectedWallMidpoint: () => void;
  uniteSelectedAreas: () => void;
  intersectSelectedAreas: () => void;
  minusFrontSelectedAreas: () => void;
  moveSelected: (dx: number, dy: number, recordHistory?: boolean) => void;
  copySelected: () => void;
  pasteClipboard: () => void;
  duplicateSelected: () => void;
  duplicateSelectedInPlace: () => void;
  deleteSelected: () => void;
  reorderLayer: (kind: SelectionItem['kind'], id: string, direction: 'up' | 'down' | 'top' | 'bottom') => void;
  moveLayerToTarget: (kind: SelectionItem['kind'], fromId: string, targetId: string) => void;

  setBackground: (bg: BackgroundImage | null) => void;
}

export const usePlanStore = create<PlanState>((set, get) => ({
  project: loadInitialProject(),
  past: [],
  future: [],
  clipboard: null,

  tool: 'select',
  selection: [],
  keyObject: null,
  camera: { x: 250, y: 600, zoom: 0.62 },
  smartGuides: true,
  snapToPoints: true,
  osnapModes: {
    endpoint: true,
    midpoint: true,
    center: true,
    quadrant: true,
    intersection: true,
    perpendicular: true,
    nearest: true,
  },
  orthoMode: false,
  showDimensions: true,
  showUnderlay: true,
  defaultWallThickness: 10, // 0.1m default
  defaultWallFillStyle: 'hatch',
  defaultWallColor: '#2c3540',
  themeMode: loadInitialTheme(),
  setThemeMode: (mode) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
    applyThemeToDom(mode);
    set({ themeMode: mode });
  },
  furnitureStyle: loadInitialFurnitureStyle(),
  fengShuiPanelOpen: false,
  setFengShuiPanelOpen: (open) => set({ fengShuiPanelOpen: open }),
  setFurnitureStyle: (style) => {
    try {
      localStorage.setItem('floorplan_furniture_style', style);
    } catch {
      // ignore
    }
    set({ furnitureStyle: style });
  },
  renderStyle: loadInitialRenderStyle(),
  setRenderStyle: (style) => {
    try {
      localStorage.setItem('floorplan_render_style', style);
    } catch {
      // ignore
    }
    set({ renderStyle: style });
  },
  defaultOpeningType: 'door',
  measureMode: 'linear',
  areaShape: 'rect',
  areaEditMode: 'scale',
  selectedAreaVertices: [],

  setTool: (tool) => set({ tool }),
  setMeasureMode: (measureMode) => set({ measureMode }),
  setAreaShape: (areaShape) => set({ areaShape }),
  setAreaEditMode: (areaEditMode) => set({ areaEditMode, selectedAreaVertices: [] }),
  setSelectedAreaVertices: (selectedAreaVertices) => set({ selectedAreaVertices }),
  toggleAreaVertex: (index) =>
    set((s) => ({
      selectedAreaVertices: s.selectedAreaVertices.includes(index)
        ? s.selectedAreaVertices.filter((i) => i !== index)
        : [...s.selectedAreaVertices, index],
    })),
  setSelection: (selection) =>
    set((s) => {
      const keepVerts =
        selection.length === 1 &&
        s.selection.length === 1 &&
        selection[0].kind === 'area' &&
        s.selection[0].kind === 'area' &&
        selection[0].id === s.selection[0].id;
      return {
        selection,
        selectedAreaVertices: keepVerts ? s.selectedAreaVertices : [],
        keyObject:
          s.keyObject && selection.length >= 2 && selection.some((x) => sameSelectionItem(x, s.keyObject!))
            ? s.keyObject
            : null,
      };
    }),
  setKeyObject: (keyObject) => set({ keyObject }),

  selectSingle: (item, expandGroup = true) =>
    set((s) => {
      if (!item) return { selection: [], selectedAreaVertices: [] };
      const nextSel = (() => {
        if (!expandGroup) return [item];
        const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
        if (!floor) return [item];
        const gid = getGroupIdForItem(floor, item);
        if (gid) return getItemsInGroup(floor, gid);
        return [item];
      })();
      const keepVerts =
        nextSel.length === 1 &&
        s.selection.length === 1 &&
        nextSel[0].kind === 'area' &&
        s.selection[0].kind === 'area' &&
        nextSel[0].id === s.selection[0].id;
      return { selection: nextSel, selectedAreaVertices: keepVerts ? s.selectedAreaVertices : [] };
    }),

  toggleSelection: (item) =>
    set((s) => {
      const exists = s.selection.some((x) => sameSelectionItem(x, item));
      if (exists) return { selection: s.selection.filter((x) => !sameSelectionItem(x, item)) };
      return { selection: [...s.selection, item] };
    }),

  selectAll: () =>
    set((s) => {
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      if (!floor) return s;
      const items: Selection = [
        ...floor.walls.map((w) => ({ kind: 'wall' as const, id: w.id })),
        ...floor.furniture.map((f) => ({ kind: 'furniture' as const, id: f.id })),
        ...floor.labels.map((l) => ({ kind: 'label' as const, id: l.id })),
        ...floor.measures.map((m) => ({ kind: 'measure' as const, id: m.id })),
        ...(floor.angleMeasures || []).map((a) => ({ kind: 'angleMeasure' as const, id: a.id })),
        ...(floor.areas || []).map((ar) => ({ kind: 'area' as const, id: ar.id })),
        ...floor.compasses.map((c) => ({ kind: 'compass' as const, id: c.id })),
        ...floor.flyingStars.map((fs) => ({ kind: 'flyingStar' as const, id: fs.id })),
      ];
      return { selection: items };
    }),

  setCamera: (cam) => set((s) => ({ camera: { ...s.camera, ...cam } })),
  toggleSmartGuides: () => set((s) => ({ smartGuides: !s.smartGuides })),
  toggleSnapToPoints: () => set((s) => ({ snapToPoints: !s.snapToPoints })),
  toggleOsnapMode: (mode) =>
    set((s) => ({ osnapModes: { ...s.osnapModes, [mode]: !s.osnapModes[mode] } })),
  toggleOrthoMode: () => set((s) => ({ orthoMode: !s.orthoMode })),
  toggleDimensions: () => set((s) => ({ showDimensions: !s.showDimensions })),
  toggleUnderlay: () => set((s) => ({ showUnderlay: !s.showUnderlay })),
  setDefaultWallThickness: (defaultWallThickness) => set({ defaultWallThickness }),
  setDefaultWallFillStyle: (defaultWallFillStyle) => set({ defaultWallFillStyle }),
  setDefaultWallColor: (defaultWallColor) => set({ defaultWallColor }),
  setDefaultOpeningType: (defaultOpeningType) => set({ defaultOpeningType }),

  pushHistory: () =>
    set((s) => ({
      past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
      future: [],
    })),

  undo: () =>
    set((s) => {
      if (s.past.length === 0) return s;
      const previous = s.past[s.past.length - 1];
      saveToStorage(previous);
      return {
        project: previous,
        past: s.past.slice(0, -1),
        future: [s.project, ...s.future].slice(0, MAX_HISTORY),
        selection: [],
      };
    }),

  redo: () =>
    set((s) => {
      if (s.future.length === 0) return s;
      const next = s.future[0];
      saveToStorage(next);
      return {
        project: next,
        past: [...s.past, s.project].slice(-MAX_HISTORY),
        future: s.future.slice(1),
        selection: [],
      };
    }),

  setProjectName: (name) =>
    set((s) => {
      const project = { ...s.project, name };
      saveToStorage(project);
      return { project };
    }),

  setUnit: (unit) =>
    set((s) => {
      const project = { ...s.project, unit };
      saveToStorage(project);
      return { project };
    }),

  loadProject: (data) =>
    set((s) => {
      const normalized = normalizeProject(data);
      saveToStorage(normalized);
      return {
        project: normalized,
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        selection: [],
      };
    }),

  resetSample: () => {
    const sample = createSampleProject();
    saveToStorage(sample);
    set({
      project: sample,
      past: [],
      future: [],
      selection: [],
      camera: { x: 250, y: 600, zoom: 0.62 },
    });
  },

  resetBlank: () => {
    const blank = createBlankProject();
    saveToStorage(blank);
    set({
      project: blank,
      past: [],
      future: [],
      selection: [],
      camera: { x: 250, y: 350, zoom: 0.7 },
    });
  },

  // Floors
  setActiveFloor: (id) =>
    set((s) => {
      const project = { ...s.project, activeFloorId: id };
      saveToStorage(project);
      return { project, selection: [] };
    }),

  addFloor: () =>
    set((s) => {
      const newFloor: FloorPlanLayer = {
        id: uid('floor'),
        name: `Tầng ${s.project.floors.length + 1}`,
        walls: [],
        openings: [],
        furniture: [],
        labels: [],
        measures: [],
        angleMeasures: [],
        areas: [],
        compasses: [],
        flyingStars: [],
      };
      const project: ProjectData = {
        ...s.project,
        floors: [...s.project.floors, newFloor],
        activeFloorId: newFloor.id,
      };
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project, selection: [] };
    }),

  duplicateFloor: () =>
    set((s) => {
      const current = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      if (!current) return s;
      const wallIdMap = new Map<string, string>();
      const walls = current.walls.map((w) => {
        const nid = uid('w');
        wallIdMap.set(w.id, nid);
        return { ...w, id: nid };
      });
      const openings = current.openings
        .filter((o) => wallIdMap.has(o.wallId))
        .map((o) => ({ ...o, id: uid('o'), wallId: wallIdMap.get(o.wallId)! }));
      const newFloor: FloorPlanLayer = {
        id: uid('floor'),
        name: `${current.name} (Copy)`,
        walls,
        openings,
        furniture: current.furniture.map((f) => ({ ...f, id: uid('f') })),
        labels: current.labels.map((l) => ({ ...l, id: uid('l') })),
        measures: current.measures.map((m) => ({ ...m, id: uid('m') })),
        angleMeasures: (current.angleMeasures || []).map((a) => ({ ...a, id: uid('ang') })),
        areas: (current.areas || []).map((ar) => ({ ...ar, id: uid('area'), points: ar.points.map((p) => ({ ...p })) })),
        compasses: current.compasses.map((c) => ({ ...c, id: uid('c') })),
        flyingStars: current.flyingStars.map((fs) => ({ ...fs, id: uid('fs') })),
      };
      const project: ProjectData = {
        ...s.project,
        floors: [...s.project.floors, newFloor],
        activeFloorId: newFloor.id,
      };
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project, selection: [] };
    }),

  renameFloor: (id, name) =>
    set((s) => {
      const project = {
        ...s.project,
        floors: s.project.floors.map((f) => (f.id === id ? { ...f, name } : f)),
      };
      saveToStorage(project);
      return { project };
    }),

  deleteFloor: (id) =>
    set((s) => {
      if (s.project.floors.length <= 1) return s;
      const floors = s.project.floors.filter((f) => f.id !== id);
      const activeFloorId = s.project.activeFloorId === id ? floors[0].id : s.project.activeFloorId;
      const project = { ...s.project, floors, activeFloorId };
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project, selection: [] };
    }),

  // Walls
  addWall: (wallData) => {
    const fillStyle = wallData.fillStyle ?? get().defaultWallFillStyle;
    const color = wallData.color ?? get().defaultWallColor;
    const wall: Wall = { ...wallData, fillStyle, color, id: uid('w') };
    set((s) => {
      const project = updateActiveFloor(s.project, (f) => ({ ...f, walls: [...f.walls, wall] }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    });
    return wall;
  },

  addRoomWalls: (x1, y1, x2, y2, thickness) =>
    set((s) => {
      const minX = Math.min(x1, x2);
      const maxX = Math.max(x1, x2);
      const minY = Math.min(y1, y2);
      const maxY = Math.max(y1, y2);
      if (maxX - minX < 5 || maxY - minY < 5) return s;
      const fillStyle = s.defaultWallFillStyle;
      const color = s.defaultWallColor;
      const newWalls: Wall[] = [
        { id: uid('w'), x1: minX, y1: minY, x2: maxX, y2: minY, thickness, fillStyle, color },
        { id: uid('w'), x1: maxX, y1: minY, x2: maxX, y2: maxY, thickness, fillStyle, color },
        { id: uid('w'), x1: maxX, y1: maxY, x2: minX, y2: maxY, thickness, fillStyle, color },
        { id: uid('w'), x1: minX, y1: maxY, x2: minX, y2: minY, thickness, fillStyle, color },
      ];
      const palette = ['#60a5fa', '#f59e0b', '#34d399', '#a78bfa', '#f87171', '#22d3ee'];
      const project = updateActiveFloor(s.project, (f) => {
        const existingAreas = f.areas || [];
        const count = existingAreas.length + 1;
        const area: AreaZone = {
          id: uid('area'),
          name: `Phòng ${count}`,
          shape: 'rect',
          color: palette[(count - 1) % palette.length],
          opacity: 0.24,
          points: [
            { x: minX, y: minY },
            { x: maxX, y: minY },
            { x: maxX, y: maxY },
            { x: minX, y: maxY },
          ],
          cx: (minX + maxX) / 2,
          cy: (minY + maxY) / 2,
          rx: (maxX - minX) / 2,
          ry: (maxY - minY) / 2,
        };
        return {
          ...f,
          walls: [...f.walls, ...newWalls],
          areas: [...existingAreas, area],
        };
      });
      const activeFloor = project.floors.find((fl) => fl.id === project.activeFloorId);
      const addedArea = activeFloor?.areas?.[activeFloor.areas.length - 1];
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: [
          ...(addedArea ? [{ kind: 'area' as const, id: addedArea.id }] : []),
          ...newWalls.map((w) => ({ kind: 'wall' as const, id: w.id })),
        ],
      };
    }),

  updateWall: (id, patch, recordHistory = false) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (f) => ({
        ...f,
        walls: f.walls.map((w) => (w.id === id ? { ...w, ...patch } : w)),
      }));
      saveToStorage(project);
      return {
        project,
        past: recordHistory ? [...s.past.slice(-(MAX_HISTORY - 1)), s.project] : s.past,
        future: recordHistory ? [] : s.future,
      };
    }),

  deleteWall: (id) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (f) => ({
        ...f,
        walls: f.walls.filter((w) => w.id !== id),
        openings: f.openings.filter((o) => o.wallId !== id),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: s.selection.filter((x) => !(x.kind === 'wall' && x.id === id)),
      };
    }),

  // Openings
  addOpening: (data) => {
    const opening: Opening = { ...data, id: uid('o') };
    set((s) => {
      const project = updateActiveFloor(s.project, (f) => ({ ...f, openings: [...f.openings, opening] }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: [{ kind: 'opening', id: opening.id }],
      };
    });
    return opening;
  },

  updateOpening: (id, patch, recordHistory = false) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (f) => ({
        ...f,
        openings: f.openings.map((o) => (o.id === id ? { ...o, ...patch } : o)),
      }));
      saveToStorage(project);
      return {
        project,
        past: recordHistory ? [...s.past.slice(-(MAX_HISTORY - 1)), s.project] : s.past,
        future: recordHistory ? [] : s.future,
      };
    }),

  deleteOpening: (id) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (f) => ({
        ...f,
        openings: f.openings.filter((o) => o.id !== id),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: s.selection.filter((x) => !(x.kind === 'opening' && x.id === id)),
      };
    }),

  // Furniture
  addFurnitureFromCatalog: (item, x, y) => {
    const f: FurnitureItem = {
      id: uid('f'),
      type: item.type,
      name: item.name,
      category: item.category,
      x,
      y,
      width: item.width,
      depth: item.depth,
      rotation: 0,
      color: item.color,
      stroke: item.stroke,
      icon: item.icon,
    };
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({ ...fl, furniture: [...fl.furniture, f] }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: [{ kind: 'furniture', id: f.id }],
      };
    });
    return f;
  },

  updateFurniture: (id, patch, recordHistory = false) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        furniture: fl.furniture.map((f) => (f.id === id ? { ...f, ...patch } : f)),
      }));
      saveToStorage(project);
      return {
        project,
        past: recordHistory ? [...s.past.slice(-(MAX_HISTORY - 1)), s.project] : s.past,
        future: recordHistory ? [] : s.future,
      };
    }),

  rotateFurniture: (id, deltaDeg) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        furniture: fl.furniture.map((f) =>
          f.id === id ? { ...f, rotation: (f.rotation + deltaDeg + 360) % 360 } : f
        ),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    }),

  deleteFurniture: (id) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        furniture: fl.furniture.filter((f) => f.id !== id),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: s.selection.filter((x) => !(x.kind === 'furniture' && x.id === id)),
      };
    }),

  // Labels & Measures
  addLabel: (labelData) => {
    const label: TextLabel = { ...labelData, id: uid('l') };
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({ ...fl, labels: [...fl.labels, label] }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: [{ kind: 'label', id: label.id }],
      };
    });
    return label;
  },

  updateLabel: (id, patch, recordHistory = false) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        labels: fl.labels.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      }));
      saveToStorage(project);
      return {
        project,
        past: recordHistory ? [...s.past.slice(-(MAX_HISTORY - 1)), s.project] : s.past,
        future: recordHistory ? [] : s.future,
      };
    }),

  deleteLabel: (id) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        labels: fl.labels.filter((l) => l.id !== id),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: s.selection.filter((x) => !(x.kind === 'label' && x.id === id)),
      };
    }),

  addMeasure: (data) => {
    const m: MeasureLine = { ...data, id: uid('m') };
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({ ...fl, measures: [...fl.measures, m] }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    });
    return m;
  },

  updateMeasure: (id, patch, recordHistory = false) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        measures: fl.measures.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      }));
      saveToStorage(project);
      return {
        project,
        past: recordHistory ? [...s.past.slice(-(MAX_HISTORY - 1)), s.project] : s.past,
        future: recordHistory ? [] : s.future,
      };
    }),

  deleteMeasure: (id) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        measures: fl.measures.filter((m) => m.id !== id),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: s.selection.filter((x) => !(x.kind === 'measure' && x.id === id)),
      };
    }),

  addAngleMeasure: (data) => {
    const a: AngleMeasure = { ...data, id: uid('ang') };
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        angleMeasures: [...(fl.angleMeasures || []), a],
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    });
    return a;
  },

  updateAngleMeasure: (id, patch, recordHistory = false) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        angleMeasures: (fl.angleMeasures || []).map((a) => (a.id === id ? { ...a, ...patch } : a)),
      }));
      saveToStorage(project);
      return {
        project,
        past: recordHistory ? [...s.past.slice(-(MAX_HISTORY - 1)), s.project] : s.past,
        future: recordHistory ? [] : s.future,
      };
    }),

  deleteAngleMeasure: (id) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        angleMeasures: (fl.angleMeasures || []).filter((a) => a.id !== id),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: s.selection.filter((x) => !(x.kind === 'angleMeasure' && x.id === id)),
      };
    }),

  addAreaZone: (data) => {
    const zone: AreaZone = { ...data, id: uid('area') };
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        areas: [...(fl.areas || []), zone],
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: [{ kind: 'area', id: zone.id }],
      };
    });
    return zone;
  },

  updateAreaZone: (id, patch, recordHistory = false) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        areas: (fl.areas || []).map((ar) => (ar.id === id ? { ...ar, ...patch } : ar)),
      }));
      saveToStorage(project);
      return {
        project,
        past: recordHistory ? [...s.past.slice(-(MAX_HISTORY - 1)), s.project] : s.past,
        future: recordHistory ? [] : s.future,
      };
    }),

  scaleAreaZoneToM2: (id, targetM2) =>
    set((s) => {
      if (targetM2 <= 0) return s;
      const targetCm2 = targetM2 * 10000;
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        areas: (fl.areas || []).map((ar) => {
          if (ar.id !== id) return ar;
          const curCm2 = getAreaZoneAreaCm2(ar);
          if (curCm2 < 1e-3) return ar;
          const scale = Math.sqrt(targetCm2 / curCm2);
          if (ar.shape === 'ellipse') {
            return { ...ar, rx: Math.max(10, ar.rx * scale), ry: Math.max(10, ar.ry * scale) };
          }
          return { ...ar, points: scalePolygonToArea(ar.points, targetCm2) };
        }),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    }),

  setAreaZoneDimensions: (id, widthCm, heightCm) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        areas: (fl.areas || []).map((ar) => {
          if (ar.id !== id) return ar;
          if (ar.shape === 'ellipse') {
            const nextRx = widthCm !== undefined && widthCm >= 10 ? widthCm / 2 : ar.rx;
            const nextRy = heightCm !== undefined && heightCm >= 10 ? heightCm / 2 : ar.ry;
            return { ...ar, rx: nextRx, ry: nextRy };
          }
          const oldBox = getAreaZoneBBox(ar);
          const curW = Math.max(1, oldBox.maxX - oldBox.minX);
          const curH = Math.max(1, oldBox.maxY - oldBox.minY);
          const nextW = widthCm !== undefined && widthCm >= 10 ? widthCm : curW;
          const nextH = heightCm !== undefined && heightCm >= 10 ? heightCm : curH;
          const newBox = {
            minX: oldBox.minX,
            minY: oldBox.minY,
            maxX: oldBox.minX + nextW,
            maxY: oldBox.minY + nextH,
          };
          return { ...ar, points: scalePointsToBBox(ar.points, oldBox, newBox) };
        }),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    }),

  setAreaEdgeLength: (id, edgeIndex, targetLenCm) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        areas: (fl.areas || []).map((ar) => {
          if (ar.id !== id || ar.shape !== 'rect') return ar;
          return { ...ar, points: setPolygonEdgeLength(ar.points, edgeIndex, targetLenCm) };
        }),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    }),

  convertEllipseToPolygon: (id, segments = 12) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        areas: (fl.areas || []).map((ar) => {
          if (ar.id !== id || ar.shape !== 'ellipse') return ar;
          return { ...ar, shape: 'rect', points: ellipseToPolygon(ar.cx, ar.cy, ar.rx, ar.ry, segments) };
        }),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selectedAreaVertices: [],
      };
    }),

  addAreaVertex: (id, afterIndex, pt) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        areas: (fl.areas || []).map((ar) => {
          if (ar.id !== id) return ar;
          if (ar.shape === 'ellipse') {
            const poly = ellipseToPolygon(ar.cx, ar.cy, ar.rx, ar.ry, 12);
            const idx = Math.max(0, Math.min(poly.length - 1, afterIndex));
            poly.splice(idx + 1, 0, pt);
            return { ...ar, shape: 'rect', points: poly };
          }
          const next = [...ar.points];
          next.splice(afterIndex + 1, 0, pt);
          return { ...ar, points: next };
        }),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selectedAreaVertices: [afterIndex + 1],
      };
    }),

  removeAreaVertex: (id, index) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        areas: (fl.areas || []).map((ar) => {
          if (ar.id !== id || ar.shape !== 'rect' || ar.points.length <= 3) return ar;
          const next = ar.points.filter((_, i) => i !== index);
          return { ...ar, points: next };
        }),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selectedAreaVertices: s.selectedAreaVertices
          .filter((i) => i !== index)
          .map((i) => (i > index ? i - 1 : i)),
      };
    }),

  removeSelectedAreaVertices: (id) =>
    set((s) => {
      if (s.selectedAreaVertices.length === 0) return s;
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        areas: (fl.areas || []).map((ar) => {
          if (ar.id !== id || ar.shape !== 'rect' || ar.points.length <= 3) return ar;
          const toRemove = new Set(s.selectedAreaVertices);
          let remaining = ar.points.length;
          const next = ar.points.filter((_, i) => {
            if (toRemove.has(i) && remaining > 3) {
              remaining--;
              return false;
            }
            return true;
          });
          return { ...ar, points: next };
        }),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selectedAreaVertices: [],
      };
    }),

  deleteAreaZone: (id) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        areas: (fl.areas || []).filter((ar) => ar.id !== id),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: s.selection.filter((x) => !(x.kind === 'area' && x.id === id)),
      };
    }),

  // Sections (Figma-like grouping/export frames)
  addSection: (bounds, name) => {
    const id = uid('sec');
    set((s) => {
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId) || s.project.floors[0];
      const count = (floor.sections || []).length + 1;
      const x = Math.min(bounds.x, bounds.x + bounds.width);
      const y = Math.min(bounds.y, bounds.y + bounds.height);
      const width = Math.max(40, Math.abs(bounds.width));
      const height = Math.max(40, Math.abs(bounds.height));
      const sec: SectionItem = {
        id,
        name: name || `Vùng chọn ${count}`,
        x,
        y,
        width,
        height,
        color: '#3b82f6',
        opacity: 0.08,
      };
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        sections: [...(fl.sections || []), sec],
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: [{ kind: 'section', id }],
        tool: 'select',
      };
    });
    return id;
  },

  updateSection: (id, patch, recordHistory = false) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        sections: (fl.sections || []).map((sec) => (sec.id === id ? { ...sec, ...patch } : sec)),
      }));
      saveToStorage(project);
      return {
        past: recordHistory ? [...s.past.slice(-(MAX_HISTORY - 1)), s.project] : s.past,
        future: recordHistory ? [] : s.future,
        project,
      };
    }),

  deleteSection: (id) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        sections: (fl.sections || []).filter((sec) => sec.id !== id),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: s.selection.filter((x) => !(x.kind === 'section' && x.id === id)),
      };
    }),

  addImage: (img) => {
    const id = uid('img');
    set((s) => {
      const item: ImageItem = { ...img, id };
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        images: [...(fl.images || []), item],
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: [{ kind: 'image', id }],
        tool: 'select',
      };
    });
    return id;
  },

  updateImage: (id, patch, recordHistory = false) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        images: (fl.images || []).map((im) => (im.id === id ? { ...im, ...patch } : im)),
      }));
      saveToStorage(project);
      return {
        past: recordHistory ? [...s.past.slice(-(MAX_HISTORY - 1)), s.project] : s.past,
        future: recordHistory ? [] : s.future,
        project,
      };
    }),

  deleteImage: (id) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        images: (fl.images || []).filter((im) => im.id !== id),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: s.selection.filter((x) => !(x.kind === 'image' && x.id === id)),
      };
    }),

  moveSectionWithContents: (id, dx, dy, recordHistory = false) =>
    set((s) => {
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      const sec = (floor?.sections || []).find((x) => x.id === id);
      if (!sec) return s;
      const minX = sec.x;
      const maxX = sec.x + sec.width;
      const minY = sec.y;
      const maxY = sec.y + sec.height;
      const insidePt = (x: number, y: number) => x >= minX && x <= maxX && y >= minY && y <= maxY;

      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        sections: (fl.sections || []).map((x) => (x.id === id ? { ...x, x: x.x + dx, y: x.y + dy } : x)),
        walls: fl.walls.map((w) =>
          insidePt(w.x1, w.y1) && insidePt(w.x2, w.y2)
            ? { ...w, x1: w.x1 + dx, y1: w.y1 + dy, x2: w.x2 + dx, y2: w.y2 + dy }
            : w
        ),
        furniture: fl.furniture.map((f) =>
          insidePt(f.x, f.y) ? { ...f, x: f.x + dx, y: f.y + dy } : f
        ),
        labels: fl.labels.map((l) =>
          insidePt(l.x, l.y) ? { ...l, x: l.x + dx, y: l.y + dy } : l
        ),
        measures: fl.measures.map((m) =>
          insidePt(m.x1, m.y1) && insidePt(m.x2, m.y2)
            ? { ...m, x1: m.x1 + dx, y1: m.y1 + dy, x2: m.x2 + dx, y2: m.y2 + dy }
            : m
        ),
        angleMeasures: (fl.angleMeasures || []).map((a) =>
          insidePt(a.vx, a.vy) && insidePt(a.x1, a.y1) && insidePt(a.x2, a.y2)
            ? { ...a, vx: a.vx + dx, vy: a.vy + dy, x1: a.x1 + dx, y1: a.y1 + dy, x2: a.x2 + dx, y2: a.y2 + dy }
            : a
        ),
        areas: (fl.areas || []).map((ar) => {
          const isInside =
            ar.shape === 'ellipse'
              ? insidePt(ar.cx, ar.cy)
              : ar.points.length > 0 && ar.points.every((p) => insidePt(p.x, p.y));
          return isInside
            ? {
                ...ar,
                cx: ar.cx + dx,
                cy: ar.cy + dy,
                points: ar.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
              }
            : ar;
        }),
      }));
      saveToStorage(project);
      return {
        past: recordHistory ? [...s.past.slice(-(MAX_HISTORY - 1)), s.project] : s.past,
        future: recordHistory ? [] : s.future,
        project,
      };
    }),

  resizeSectionToFit: (id, marginCm = 100) =>
    set((s) => {
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      const sec = (floor?.sections || []).find((x) => x.id === id);
      if (!floor || !sec) return s;

      const minX = sec.x;
      const maxX = sec.x + sec.width;
      const minY = sec.y;
      const maxY = sec.y + sec.height;
      const intersects = (b: { minX: number; minY: number; maxX: number; maxY: number }) =>
        !(b.maxX < minX || b.minX > maxX || b.maxY < minY || b.minY > maxY);

      let fitMinX = Infinity;
      let fitMinY = Infinity;
      let fitMaxX = -Infinity;
      let fitMaxY = -Infinity;
      const include = (b: { minX: number; minY: number; maxX: number; maxY: number }) => {
        if (!intersects(b)) return;
        fitMinX = Math.min(fitMinX, b.minX);
        fitMinY = Math.min(fitMinY, b.minY);
        fitMaxX = Math.max(fitMaxX, b.maxX);
        fitMaxY = Math.max(fitMaxY, b.maxY);
      };

      for (const w of floor.walls) {
        const pad = w.thickness / 2;
        include({
          minX: Math.min(w.x1, w.x2) - pad,
          maxX: Math.max(w.x1, w.x2) + pad,
          minY: Math.min(w.y1, w.y2) - pad,
          maxY: Math.max(w.y1, w.y2) + pad,
        });
      }
      for (const f of floor.furniture) {
        const b = getItemBBox(floor, { kind: 'furniture', id: f.id });
        if (b) include(b);
      }
      for (const l of floor.labels) {
        const b = getItemBBox(floor, { kind: 'label', id: l.id });
        if (b) include(b);
      }
      for (const m of floor.measures) {
        const b = getItemBBox(floor, { kind: 'measure', id: m.id });
        if (b) include(b);
      }
      for (const a of floor.angleMeasures || []) {
        const b = getItemBBox(floor, { kind: 'angleMeasure', id: a.id });
        if (b) include(b);
      }
      for (const ar of floor.areas || []) {
        const b = getItemBBox(floor, { kind: 'area', id: ar.id });
        if (b) include(b);
      }

      if (!Number.isFinite(fitMinX)) return s;

      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        sections: (fl.sections || []).map((x) =>
          x.id === id
            ? {
                ...x,
                x: Math.round((fitMinX - marginCm) * 10) / 10,
                y: Math.round((fitMinY - marginCm) * 10) / 10,
                width: Math.max(40, Math.round((fitMaxX - fitMinX + marginCm * 2) * 10) / 10),
                height: Math.max(40, Math.round((fitMaxY - fitMinY + marginCm * 2) * 10) / 10),
              }
            : x
        ),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
      };
    }),

  // Multiple La Kinh Compasses
  addCompass: () => {
    const { camera, project } = get();
    const floor = project.floors.find((f) => f.id === project.activeFloorId);
    const count = (floor?.compasses.length || 0) + 1;
    const item: CompassItem = {
      id: uid('c'),
      name: count === 1 ? 'La Kinh' : `La Kinh ${count}`,
      x: Math.round(camera.x),
      y: Math.round(camera.y),
      radius: 300,
      rotation: 0,
      opacity: 0.78,
      preset: '24-son',
      show24Mountains: true,
      showBagua: true,
      showDegrees: true,
      showRays: true,
      showAnnualSha: false,
      solarYear: getSolarYear(),
      locked: false,
    };
    set((s) => {
      const nextProject = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        compasses: [...fl.compasses, item],
      }));
      saveToStorage(nextProject);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project: nextProject,
        selection: [{ kind: 'compass', id: item.id }],
      };
    });
    return item;
  },

  updateCompass: (id, patch, recordHistory = false) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        compasses: fl.compasses.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      }));
      saveToStorage(project);
      return {
        project,
        past: recordHistory ? [...s.past.slice(-(MAX_HISTORY - 1)), s.project] : s.past,
        future: recordHistory ? [] : s.future,
      };
    }),

  deleteCompass: (id) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        compasses: fl.compasses.filter((c) => c.id !== id),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: s.selection.filter((x) => !(x.kind === 'compass' && x.id === id)),
      };
    }),

  // Multiple Cửu Cung Phi Tinh Grids
  addFlyingStar: (fitToHouse = false) => {
    const { camera, project } = get();
    const floor = project.floors.find((f) => f.id === project.activeFloorId);
    const bounds = floor && fitToHouse ? computeSmartBoundsAt(floor, camera.x, camera.y) : null;
    const count = (floor?.flyingStars.length || 0) + 1;
    const item: FlyingStarGrid = {
      id: uid('fs'),
      name: count === 1 ? 'Cửu Cung' : `Cửu Cung ${count}`,
      x: bounds ? Math.round(bounds.x) : Math.round(camera.x),
      y: bounds ? Math.round(bounds.y) : Math.round(camera.y),
      width: bounds ? Math.round(bounds.width) : 600,
      height: bounds ? Math.round(bounds.height) : 600,
      rotation: 0,
      opacity: 0.9,
      period: 9, // Vận 9 (2024-2043)
      facingDegree: 180, // Hướng Nam mặc định
      displayMode: 'grid-9',
      frontSide: 'bottom',
      showStars: true,
      showAnnualStars: false,
      showAnnualSha: false,
      solarYear: getSolarYear(),
      locked: false,
    };
    set((s) => {
      const nextProject = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        flyingStars: [...fl.flyingStars, item],
      }));
      saveToStorage(nextProject);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project: nextProject,
        selection: [{ kind: 'flyingStar', id: item.id }],
      };
    });
    return item;
  },

  updateFlyingStar: (id, patch, recordHistory = false) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        flyingStars: fl.flyingStars.map((fs) => (fs.id === id ? { ...fs, ...patch } : fs)),
      }));
      saveToStorage(project);
      return {
        project,
        past: recordHistory ? [...s.past.slice(-(MAX_HISTORY - 1)), s.project] : s.past,
        future: recordHistory ? [] : s.future,
      };
    }),

  fitFlyingStarToHouse: (id) =>
    set((s) => {
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      const curFs = floor?.flyingStars.find((x) => x.id === id);
      if (!floor || !curFs) return s;
      const bounds = computeSmartBoundsAt(floor, curFs.x, curFs.y);
      if (!bounds) return s;
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        flyingStars: fl.flyingStars.map((fs) =>
          fs.id === id
            ? {
                ...fs,
                x: Math.round(bounds.x),
                y: Math.round(bounds.y),
                width: Math.round(bounds.width),
                height: Math.round(bounds.height),
                rotation: 0,
              }
            : fs
        ),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    }),

  fitFlyingStarToTarget: (id, target) =>
    set((s) => {
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      const curFs = floor?.flyingStars.find((x) => x.id === id);
      if (!floor || !curFs) return s;
      const bounds = resolveBoundsForTarget(floor, target, curFs.x, curFs.y);
      if (!bounds) return s;
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        flyingStars: fl.flyingStars.map((fs) =>
          fs.id === id
            ? {
                ...fs,
                x: Math.round(bounds.x),
                y: Math.round(bounds.y),
                width: Math.round(bounds.width),
                height: Math.round(bounds.height),
                rotation: 0,
              }
            : fs
        ),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    }),

  anchorCompassToTarget: (id, target) =>
    set((s) => {
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      const curC = floor?.compasses.find((x) => x.id === id);
      if (!floor || !curC) return s;
      const bounds = resolveBoundsForTarget(floor, target, curC.x, curC.y);
      if (!bounds) return s;
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        compasses: fl.compasses.map((c) =>
          c.id === id ? { ...c, x: Math.round(bounds.x), y: Math.round(bounds.y) } : c
        ),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    }),

  deleteFlyingStar: (id) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        flyingStars: fl.flyingStars.filter((fs) => fs.id !== id),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: s.selection.filter((x) => !(x.kind === 'flyingStar' && x.id === id)),
      };
    }),

  syncCompassToFlyingStars: (compassId) =>
    set((s) => {
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      const compass = floor?.compasses.find((c) => c.id === compassId);
      if (!compass || !floor) return s;
      const heading = normalizeAngle(-compass.rotation);
      const rotation = normalizeAngle(-heading);
      const year = compass.solarYear ?? getSolarYear();
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        compasses: fl.compasses.map((c) => ({
          ...c,
          rotation,
          solarYear: year,
        })),
        flyingStars: fl.flyingStars.map((fs) => ({
          ...fs,
          facingDegree: heading,
          solarYear: year,
        })),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    }),

  syncFlyingStarToCompasses: (fsId) =>
    set((s) => {
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      const fs = floor?.flyingStars.find((x) => x.id === fsId);
      if (!fs || !floor) return s;
      const heading = normalizeAngle(fs.facingDegree);
      const rotation = normalizeAngle(-heading);
      const year = fs.solarYear ?? getSolarYear();
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        compasses: fl.compasses.map((c) => ({
          ...c,
          rotation,
          solarYear: year,
        })),
        flyingStars: fl.flyingStars.map((x) => ({
          ...x,
          facingDegree: heading,
          period: fs.period,
          solarYear: year,
          displayMode: fs.displayMode ?? 'grid-9',
          showStars: fs.showStars !== false,
          showAnnualStars: Boolean(fs.showAnnualStars),
          showAnnualSha: Boolean(fs.showAnnualSha),
          opacity: fs.opacity,
        })),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    }),

  // Grouping
  groupSelected: () =>
    set((s) => {
      const groupable = s.selection.filter((x) => x.kind !== 'opening');
      if (groupable.length < 2) return s;
      const gid = uid('grp');
      const wallIds = new Set(groupable.filter((x) => x.kind === 'wall').map((x) => x.id));
      const furnitureIds = new Set(groupable.filter((x) => x.kind === 'furniture').map((x) => x.id));
      const labelIds = new Set(groupable.filter((x) => x.kind === 'label').map((x) => x.id));
      const measureIds = new Set(groupable.filter((x) => x.kind === 'measure').map((x) => x.id));
      const angleIds = new Set(groupable.filter((x) => x.kind === 'angleMeasure').map((x) => x.id));
      const areaIds = new Set(groupable.filter((x) => x.kind === 'area').map((x) => x.id));
      const compassIds = new Set(groupable.filter((x) => x.kind === 'compass').map((x) => x.id));
      const fsIds = new Set(groupable.filter((x) => x.kind === 'flyingStar').map((x) => x.id));

      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        walls: fl.walls.map((w) => (wallIds.has(w.id) ? { ...w, groupId: gid } : w)),
        furniture: fl.furniture.map((f) => (furnitureIds.has(f.id) ? { ...f, groupId: gid } : f)),
        labels: fl.labels.map((l) => (labelIds.has(l.id) ? { ...l, groupId: gid } : l)),
        measures: fl.measures.map((m) => (measureIds.has(m.id) ? { ...m, groupId: gid } : m)),
        angleMeasures: (fl.angleMeasures || []).map((a) => (angleIds.has(a.id) ? { ...a, groupId: gid } : a)),
        areas: (fl.areas || []).map((ar) => (areaIds.has(ar.id) ? { ...ar, groupId: gid } : ar)),
        compasses: fl.compasses.map((c) => (compassIds.has(c.id) ? { ...c, groupId: gid } : c)),
        flyingStars: fl.flyingStars.map((fs) => (fsIds.has(fs.id) ? { ...fs, groupId: gid } : fs)),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    }),

  ungroupSelected: () =>
    set((s) => {
      if (s.selection.length === 0) return s;
      const wallIds = new Set(s.selection.filter((x) => x.kind === 'wall').map((x) => x.id));
      const furnitureIds = new Set(s.selection.filter((x) => x.kind === 'furniture').map((x) => x.id));
      const labelIds = new Set(s.selection.filter((x) => x.kind === 'label').map((x) => x.id));
      const measureIds = new Set(s.selection.filter((x) => x.kind === 'measure').map((x) => x.id));
      const angleIds = new Set(s.selection.filter((x) => x.kind === 'angleMeasure').map((x) => x.id));
      const areaIds = new Set(s.selection.filter((x) => x.kind === 'area').map((x) => x.id));
      const sectionIds = new Set(s.selection.filter((x) => x.kind === 'section').map((x) => x.id));
      const compassIds = new Set(s.selection.filter((x) => x.kind === 'compass').map((x) => x.id));
      const fsIds = new Set(s.selection.filter((x) => x.kind === 'flyingStar').map((x) => x.id));

      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        sections: (fl.sections || []).map((sec) => (sectionIds.has(sec.id) ? { ...sec, groupId: undefined } : sec)),
        walls: fl.walls.map((w) => (wallIds.has(w.id) ? { ...w, groupId: undefined } : w)),
        furniture: fl.furniture.map((f) => (furnitureIds.has(f.id) ? { ...f, groupId: undefined } : f)),
        labels: fl.labels.map((l) => (labelIds.has(l.id) ? { ...l, groupId: undefined } : l)),
        measures: fl.measures.map((m) => (measureIds.has(m.id) ? { ...m, groupId: undefined } : m)),
        angleMeasures: (fl.angleMeasures || []).map((a) => (angleIds.has(a.id) ? { ...a, groupId: undefined } : a)),
        areas: (fl.areas || []).map((ar) => (areaIds.has(ar.id) ? { ...ar, groupId: undefined } : ar)),
        compasses: fl.compasses.map((c) => (compassIds.has(c.id) ? { ...c, groupId: undefined } : c)),
        flyingStars: fl.flyingStars.map((fs) => (fsIds.has(fs.id) ? { ...fs, groupId: undefined } : fs)),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    }),

  alignSelected: (mode, alignTo = 'selection') =>
    set((s) => {
      if (s.selection.length === 0) return s;
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      if (!floor) return s;

      // Special case: single selected Opening (Door / Window) aligns on its host wall!
      if (s.selection.length === 1 && s.selection[0].kind === 'opening') {
        const op = floor.openings.find((o) => o.id === s.selection[0].id);
        const w = op ? floor.walls.find((x) => x.id === op.wallId) : null;
        if (!op || !w) return s;
        const wallLen = Math.max(1, Math.hypot(w.x2 - w.x1, w.y2 - w.y1));
        const halfW = op.width / 2;
        let nextT = op.t;
        if (mode === 'left' || mode === 'top') nextT = Math.min(0.49, halfW / wallLen);
        else if (mode === 'right' || mode === 'bottom') nextT = Math.max(0.51, 1 - halfW / wallLen);
        else nextT = 0.5;
        const project = updateActiveFloor(s.project, (fl) => ({
          ...fl,
          openings: fl.openings.map((o) => (o.id === op.id ? { ...o, t: nextT } : o)),
        }));
        saveToStorage(project);
        return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
      }

      if (alignTo === 'selection' && s.selection.length < 2) return s;
      const hb = alignTo === 'house' ? computeHouseBounds(floor) : null;
      const keyItem =
        (alignTo === 'key' || (alignTo === 'selection' && s.keyObject)) &&
        s.keyObject &&
        s.selection.some((x) => sameSelectionItem(x, s.keyObject!))
          ? s.keyObject
          : null;
      const keyBox = keyItem ? getItemBBox(floor, keyItem) : null;
      const overall = keyBox
        ? keyBox
        : alignTo === 'house' && hb
          ? { minX: hb.x - hb.width / 2, maxX: hb.x + hb.width / 2, minY: hb.y - hb.height / 2, maxY: hb.y + hb.height / 2 }
          : getSelectionBBox(floor, s.selection);
      if (!overall) return s;
      const targetCX = (overall.minX + overall.maxX) / 2;
      const targetCY = (overall.minY + overall.maxY) / 2;

      const deltas = new Map<string, { dx: number; dy: number }>();
      for (const it of s.selection) {
        if (keyItem && sameSelectionItem(it, keyItem)) continue; // keep Key Object fixed!
        const b = getItemBBox(floor, it);
        if (!b) continue;
        let dx = 0;
        let dy = 0;
        if (mode === 'left') dx = overall.minX - b.minX;
        else if (mode === 'right') dx = overall.maxX - b.maxX;
        else if (mode === 'center-x') dx = targetCX - (b.minX + b.maxX) / 2;
        else if (mode === 'top') dy = overall.minY - b.minY;
        else if (mode === 'bottom') dy = overall.maxY - b.maxY;
        else if (mode === 'center-y') dy = targetCY - (b.minY + b.maxY) / 2;
        deltas.set(`${it.kind}:${it.id}`, { dx, dy });
      }

      const dOf = (kind: SelectionItem['kind'], id: string) => deltas.get(`${kind}:${id}`);
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        walls: fl.walls.map((w) => {
          const d = dOf('wall', w.id);
          return d ? { ...w, x1: w.x1 + d.dx, y1: w.y1 + d.dy, x2: w.x2 + d.dx, y2: w.y2 + d.dy } : w;
        }),
        furniture: fl.furniture.map((f) => {
          const d = dOf('furniture', f.id);
          return d ? { ...f, x: f.x + d.dx, y: f.y + d.dy } : f;
        }),
        labels: fl.labels.map((l) => {
          const d = dOf('label', l.id);
          return d ? { ...l, x: l.x + d.dx, y: l.y + d.dy } : l;
        }),
        areas: (fl.areas || []).map((ar) => {
          const d = dOf('area', ar.id);
          return d
            ? { ...ar, points: ar.points.map((p) => ({ x: p.x + d.dx, y: p.y + d.dy })), cx: ar.cx + d.dx, cy: ar.cy + d.dy }
            : ar;
        }),
        compasses: fl.compasses.map((c) => {
          const d = dOf('compass', c.id);
          return d && !c.locked ? { ...c, x: c.x + d.dx, y: c.y + d.dy } : c;
        }),
        flyingStars: fl.flyingStars.map((fs) => {
          const d = dOf('flyingStar', fs.id);
          return d && !fs.locked ? { ...fs, x: fs.x + d.dx, y: fs.y + d.dy } : fs;
        }),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    }),

  distributeSelected: (axis) =>
    set((s) => {
      if (s.selection.length < 3) return s;
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      if (!floor) return s;
      const entries = s.selection
        .map((it) => {
          const b = getItemBBox(floor, it);
          if (!b) return null;
          return { it, b, center: axis === 'x' ? (b.minX + b.maxX) / 2 : (b.minY + b.maxY) / 2 };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => a.center - b.center);
      if (entries.length < 3) return s;

      const first = entries[0].center;
      const last = entries[entries.length - 1].center;
      const step = (last - first) / (entries.length - 1);
      const deltas = new Map<string, { dx: number; dy: number }>();
      entries.forEach((entry, idx) => {
        const target = first + step * idx;
        const delta = target - entry.center;
        deltas.set(`${entry.it.kind}:${entry.it.id}`, axis === 'x' ? { dx: delta, dy: 0 } : { dx: 0, dy: delta });
      });

      const dOf = (kind: SelectionItem['kind'], id: string) => deltas.get(`${kind}:${id}`);
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        walls: fl.walls.map((w) => {
          const d = dOf('wall', w.id);
          return d ? { ...w, x1: w.x1 + d.dx, y1: w.y1 + d.dy, x2: w.x2 + d.dx, y2: w.y2 + d.dy } : w;
        }),
        furniture: fl.furniture.map((f) => {
          const d = dOf('furniture', f.id);
          return d ? { ...f, x: f.x + d.dx, y: f.y + d.dy } : f;
        }),
        labels: fl.labels.map((l) => {
          const d = dOf('label', l.id);
          return d ? { ...l, x: l.x + d.dx, y: l.y + d.dy } : l;
        }),
        areas: (fl.areas || []).map((ar) => {
          const d = dOf('area', ar.id);
          return d
            ? { ...ar, points: ar.points.map((p) => ({ x: p.x + d.dx, y: p.y + d.dy })), cx: ar.cx + d.dx, cy: ar.cy + d.dy }
            : ar;
        }),
        compasses: fl.compasses.map((c) => {
          const d = dOf('compass', c.id);
          return d && !c.locked ? { ...c, x: c.x + d.dx, y: c.y + d.dy } : c;
        }),
        flyingStars: fl.flyingStars.map((fs) => {
          const d = dOf('flyingStar', fs.id);
          return d && !fs.locked ? { ...fs, x: fs.x + d.dx, y: fs.y + d.dy } : fs;
        }),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    }),

  distributeSpacing: (axis, gapCm) =>
    set((s) => {
      if (s.selection.length < 2) return s;
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      if (!floor) return s;

      const entries = s.selection
        .map((it) => {
          const b = getItemBBox(floor, it);
          if (!b) return null;
          return {
            it,
            b,
            start: axis === 'x' ? b.minX : b.minY,
            size: axis === 'x' ? b.maxX - b.minX : b.maxY - b.minY,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => a.start - b.start);
      if (entries.length < 2) return s;

      const keyIdx = s.keyObject
        ? entries.findIndex((e) => sameSelectionItem(e.it, s.keyObject!))
        : 0;
      const anchorIdx = keyIdx >= 0 ? keyIdx : 0;

      const deltas = new Map<string, { dx: number; dy: number }>();
      let cursor = entries[anchorIdx].start + entries[anchorIdx].size + gapCm;
      for (let i = anchorIdx + 1; i < entries.length; i++) {
        const delta = cursor - entries[i].start;
        deltas.set(`${entries[i].it.kind}:${entries[i].it.id}`, axis === 'x' ? { dx: delta, dy: 0 } : { dx: 0, dy: delta });
        cursor += entries[i].size + gapCm;
      }
      cursor = entries[anchorIdx].start - gapCm;
      for (let i = anchorIdx - 1; i >= 0; i--) {
        const targetStart = cursor - entries[i].size;
        const delta = targetStart - entries[i].start;
        deltas.set(`${entries[i].it.kind}:${entries[i].it.id}`, axis === 'x' ? { dx: delta, dy: 0 } : { dx: 0, dy: delta });
        cursor = targetStart - gapCm;
      }

      const dOf = (kind: SelectionItem['kind'], id: string) => deltas.get(`${kind}:${id}`);
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        walls: fl.walls.map((w) => {
          const d = dOf('wall', w.id);
          return d ? { ...w, x1: w.x1 + d.dx, y1: w.y1 + d.dy, x2: w.x2 + d.dx, y2: w.y2 + d.dy } : w;
        }),
        furniture: fl.furniture.map((f) => {
          const d = dOf('furniture', f.id);
          return d ? { ...f, x: f.x + d.dx, y: f.y + d.dy } : f;
        }),
        labels: fl.labels.map((l) => {
          const d = dOf('label', l.id);
          return d ? { ...l, x: l.x + d.dx, y: l.y + d.dy } : l;
        }),
        areas: (fl.areas || []).map((ar) => {
          const d = dOf('area', ar.id);
          return d
            ? { ...ar, points: ar.points.map((p) => ({ x: p.x + d.dx, y: p.y + d.dy })), cx: ar.cx + d.dx, cy: ar.cy + d.dy }
            : ar;
        }),
        compasses: fl.compasses.map((c) => {
          const d = dOf('compass', c.id);
          return d && !c.locked ? { ...c, x: c.x + d.dx, y: c.y + d.dy } : c;
        }),
        flyingStars: fl.flyingStars.map((fs) => {
          const d = dOf('flyingStar', fs.id);
          return d && !fs.locked ? { ...fs, x: fs.x + d.dx, y: fs.y + d.dy } : fs;
        }),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    }),

  updateAllWallsStyle: (patch) =>
    set((s) => {
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        walls: fl.walls.map((w) => ({ ...w, ...patch })),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    }),

  uniteAllCollinearWalls: () =>
    set((s) => {
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      if (!floor || floor.walls.length < 2) return s;
      const merged = uniteSelectedWalls(floor.walls);
      const mergedIds = new Set(merged.map((w) => w.id));
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        walls: merged,
        openings: fl.openings.filter((o) => mergedIds.has(o.wallId)),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project, selection: [] };
    }),

  intersectSelectedAreas: () =>
    set((s) => {
      const areaIds = new Set(s.selection.filter((x) => x.kind === 'area').map((x) => x.id));
      if (areaIds.size < 2) return s;
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      if (!floor) return s;
      const selected = (floor.areas || []).filter((a) => areaIds.has(a.id));
      const inter = intersectAreaZones(selected);
      if (!inter) return s;
      const remaining = (floor.areas || []).filter((a) => !areaIds.has(a.id));
      const project = updateActiveFloor(s.project, (fl) => ({ ...fl, areas: [...remaining, inter] }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: [{ kind: 'area', id: inter.id }],
      };
    }),

  minusFrontSelectedAreas: () =>
    set((s) => {
      const areaIds = new Set(s.selection.filter((x) => x.kind === 'area').map((x) => x.id));
      if (areaIds.size < 2) return s;
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      if (!floor) return s;
      const selected = (floor.areas || []).filter((a) => areaIds.has(a.id));
      const pieces = minusFrontAreaZones(selected[0], selected[1]);
      const remaining = (floor.areas || []).filter((a) => !areaIds.has(a.id));
      const project = updateActiveFloor(s.project, (fl) => ({ ...fl, areas: [...remaining, ...pieces] }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: pieces.map((p) => ({ kind: 'area' as const, id: p.id })),
      };
    }),

  updateSelectedWallsStyle: (patch) =>
    set((s) => {
      const wallIds = new Set(s.selection.filter((x) => x.kind === 'wall').map((x) => x.id));
      if (wallIds.size === 0) return s;
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        walls: fl.walls.map((w) => (wallIds.has(w.id) ? { ...w, ...patch } : w)),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    }),

  updateSelectedAreasStyle: (patch, recordHistory = true) =>
    set((s) => {
      const areaIds = new Set(s.selection.filter((x) => x.kind === 'area').map((x) => x.id));
      if (areaIds.size === 0) return s;
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        areas: (fl.areas || []).map((ar) => (areaIds.has(ar.id) ? { ...ar, ...patch } : ar)),
      }));
      saveToStorage(project);
      return {
        past: recordHistory ? [...s.past.slice(-(MAX_HISTORY - 1)), s.project] : s.past,
        future: recordHistory ? [] : s.future,
        project,
      };
    }),

  applyAppearanceToSelected: (patch, recordHistory = true) =>
    set((s) => {
      if (s.selection.length === 0) return s;
      const idsByKind = (k: SelectionItem['kind']) =>
        new Set(s.selection.filter((x) => x.kind === k).map((x) => x.id));
      const wallIds = idsByKind('wall');
      const openingIds = idsByKind('opening');
      const furnIds = idsByKind('furniture');
      const labelIds = idsByKind('label');
      const measIds = idsByKind('measure');
      const angIds = idsByKind('angleMeasure');
      const areaIds = idsByKind('area');
      const secIds = idsByKind('section');
      const imgIds = idsByKind('image');
      const compIds = idsByKind('compass');
      const fsIds = idsByKind('flyingStar');

      const applyPatch = <T extends { opacity?: number; hidden?: boolean }>(item: T): T => ({
        ...item,
        ...(patch.opacity !== undefined ? { opacity: patch.opacity } : {}),
        ...(patch.hidden !== undefined ? { hidden: patch.hidden } : {}),
      });

      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        walls: wallIds.size ? fl.walls.map((w) => (wallIds.has(w.id) ? applyPatch(w) : w)) : fl.walls,
        openings: openingIds.size
          ? fl.openings.map((o) => (openingIds.has(o.id) ? applyPatch(o) : o))
          : fl.openings,
        furniture: furnIds.size
          ? fl.furniture.map((f) => (furnIds.has(f.id) ? applyPatch(f) : f))
          : fl.furniture,
        labels: labelIds.size ? fl.labels.map((l) => (labelIds.has(l.id) ? applyPatch(l) : l)) : fl.labels,
        measures: measIds.size
          ? fl.measures.map((m) => (measIds.has(m.id) ? applyPatch(m) : m))
          : fl.measures,
        angleMeasures: angIds.size
          ? (fl.angleMeasures || []).map((a) => (angIds.has(a.id) ? applyPatch(a) : a))
          : fl.angleMeasures,
        areas: areaIds.size
          ? (fl.areas || []).map((ar) => (areaIds.has(ar.id) ? applyPatch(ar) : ar))
          : fl.areas,
        sections: secIds.size
          ? (fl.sections || []).map((sec) => (secIds.has(sec.id) ? applyPatch(sec) : sec))
          : fl.sections,
        images: imgIds.size
          ? (fl.images || []).map((im) => (imgIds.has(im.id) ? applyPatch(im) : im))
          : fl.images,
        compasses: compIds.size
          ? fl.compasses.map((c) => (compIds.has(c.id) ? applyPatch(c) : c))
          : fl.compasses,
        flyingStars: fsIds.size
          ? fl.flyingStars.map((fs) => (fsIds.has(fs.id) ? applyPatch(fs) : fs))
          : fl.flyingStars,
      }));
      saveToStorage(project);
      return {
        project,
        past: recordHistory ? [...s.past.slice(-(MAX_HISTORY - 1)), s.project] : s.past,
        future: recordHistory ? [] : s.future,
      };
    }),

  applyFillToSelected: (patch, recordHistory = true) =>
    set((s) => {
      if (s.selection.length === 0) return s;
      const wallIds = new Set(s.selection.filter((x) => x.kind === 'wall').map((x) => x.id));
      const areaIds = new Set(s.selection.filter((x) => x.kind === 'area').map((x) => x.id));
      const sectionIds = new Set(s.selection.filter((x) => x.kind === 'section').map((x) => x.id));
      const measureIds = new Set(s.selection.filter((x) => x.kind === 'measure').map((x) => x.id));
      const angleIds = new Set(s.selection.filter((x) => x.kind === 'angleMeasure').map((x) => x.id));
      const labelIds = new Set(s.selection.filter((x) => x.kind === 'label').map((x) => x.id));
      const furnIds = new Set(s.selection.filter((x) => x.kind === 'furniture').map((x) => x.id));

      const hasTarget =
        wallIds.size > 0 ||
        areaIds.size > 0 ||
        sectionIds.size > 0 ||
        measureIds.size > 0 ||
        angleIds.size > 0 ||
        labelIds.size > 0 ||
        furnIds.size > 0;
      if (!hasTarget) return s;

      const nextColor = patch.color;
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        walls:
          nextColor !== undefined && wallIds.size > 0
            ? fl.walls.map((w) => (wallIds.has(w.id) ? { ...w, color: nextColor } : w))
            : fl.walls,
        areas:
          areaIds.size > 0
            ? (fl.areas || []).map((ar) => {
                if (!areaIds.has(ar.id)) return ar;
                return {
                  ...ar,
                  ...(nextColor !== undefined ? { color: nextColor } : {}),
                  ...(patch.opacity !== undefined ? { opacity: Math.max(0, Math.min(1, patch.opacity)) } : {}),
                };
              })
            : fl.areas,
        sections:
          sectionIds.size > 0
            ? (fl.sections || []).map((sec) => {
                if (!sectionIds.has(sec.id)) return sec;
                return {
                  ...sec,
                  ...(nextColor !== undefined ? { color: nextColor } : {}),
                  ...(patch.opacity !== undefined ? { opacity: Math.max(0, Math.min(1, patch.opacity)) } : {}),
                };
              })
            : fl.sections,
        measures:
          nextColor !== undefined && measureIds.size > 0
            ? fl.measures.map((m) => (measureIds.has(m.id) ? { ...m, color: nextColor } : m))
            : fl.measures,
        angleMeasures:
          nextColor !== undefined && angleIds.size > 0
            ? (fl.angleMeasures || []).map((a) => (angleIds.has(a.id) ? { ...a, color: nextColor } : a))
            : fl.angleMeasures,
        labels:
          nextColor !== undefined && labelIds.size > 0
            ? fl.labels.map((l) => (labelIds.has(l.id) ? { ...l, color: nextColor } : l))
            : fl.labels,
        furniture:
          nextColor !== undefined && furnIds.size > 0
            ? fl.furniture.map((f) => (furnIds.has(f.id) ? { ...f, color: nextColor } : f))
            : fl.furniture,
      }));
      saveToStorage(project);
      return {
        past: recordHistory ? [...s.past.slice(-(MAX_HISTORY - 1)), s.project] : s.past,
        future: recordHistory ? [] : s.future,
        project,
      };
    }),

  uniteSelectedWallsAction: () =>
    set((s) => {
      const wallIds = new Set(s.selection.filter((x) => x.kind === 'wall').map((x) => x.id));
      if (wallIds.size < 2) return s;
      // Non-destructive temporary unite: bind selected walls with a shared groupId so
      // renderScene draws them seamlessly without inner corner seams, while Ungroup
      // cleanly separates them back into individual walls!
      const gid = uid('grp');
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        walls: fl.walls.map((w) => (wallIds.has(w.id) ? { ...w, groupId: gid } : w)),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
      };
    }),

  splitSelectedWallsAtIntersections: () =>
    set((s) => {
      const wallIds = new Set(s.selection.filter((x) => x.kind === 'wall').map((x) => x.id));
      if (wallIds.size < 2) return s;
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      if (!floor) return s;
      const selectedWalls = floor.walls.filter((w) => wallIds.has(w.id));
      const split = splitWallsAtIntersections(selectedWalls);
      const remaining = floor.walls.filter((w) => !wallIds.has(w.id));
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        walls: [...remaining, ...split],
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: split.map((w) => ({ kind: 'wall' as const, id: w.id })),
      };
    }),

  splitSelectedWallMidpoint: () =>
    set((s) => {
      const wallIds = new Set(s.selection.filter((x) => x.kind === 'wall').map((x) => x.id));
      if (wallIds.size === 0) return s;
      const nextWalls: Wall[] = [];
      const nextSelection: Selection = [];
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      if (!floor) return s;
      for (const w of floor.walls) {
        if (wallIds.has(w.id)) {
          const [a, b] = splitWallAtMidpoint(w);
          nextWalls.push(a, b);
          nextSelection.push({ kind: 'wall', id: a.id }, { kind: 'wall', id: b.id });
        } else {
          nextWalls.push(w);
        }
      }
      const project = updateActiveFloor(s.project, (fl) => ({ ...fl, walls: nextWalls }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: nextSelection,
      };
    }),

  uniteSelectedAreas: () =>
    set((s) => {
      const areaIds = new Set(s.selection.filter((x) => x.kind === 'area').map((x) => x.id));
      if (areaIds.size < 2) return s;
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      if (!floor) return s;
      const selected = (floor.areas || []).filter((a) => areaIds.has(a.id));
      if (selected.length < 2) return s;
      const unified = uniteAreaZones(selected);
      const remaining = (floor.areas || []).filter((a) => !areaIds.has(a.id));
      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        areas: [...remaining, unified],
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: [{ kind: 'area', id: unified.id }],
      };
    }),

  moveSelected: (dx, dy, recordHistory = false) => {
    if (dx === 0 && dy === 0) return;
    set((s) => {
      const wallIds = new Set(s.selection.filter((x) => x.kind === 'wall').map((x) => x.id));
      const furnitureIds = new Set(s.selection.filter((x) => x.kind === 'furniture').map((x) => x.id));
      const labelIds = new Set(s.selection.filter((x) => x.kind === 'label').map((x) => x.id));
      const measureIds = new Set(s.selection.filter((x) => x.kind === 'measure').map((x) => x.id));
      const angleIds = new Set(s.selection.filter((x) => x.kind === 'angleMeasure').map((x) => x.id));
      const areaIds = new Set(s.selection.filter((x) => x.kind === 'area').map((x) => x.id));
      const sectionIds = new Set(s.selection.filter((x) => x.kind === 'section').map((x) => x.id));
      const imageIds = new Set(s.selection.filter((x) => x.kind === 'image').map((x) => x.id));
      const compassIds = new Set(s.selection.filter((x) => x.kind === 'compass').map((x) => x.id));
      const fsIds = new Set(s.selection.filter((x) => x.kind === 'flyingStar').map((x) => x.id));

      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        sections: (fl.sections || []).map((sec) =>
          sectionIds.has(sec.id) ? { ...sec, x: sec.x + dx, y: sec.y + dy } : sec
        ),
        images: (fl.images || []).map((im) =>
          imageIds.has(im.id) && !im.locked ? { ...im, x: im.x + dx, y: im.y + dy } : im
        ),
        walls: fl.walls.map((w) =>
          wallIds.has(w.id)
            ? { ...w, x1: w.x1 + dx, y1: w.y1 + dy, x2: w.x2 + dx, y2: w.y2 + dy }
            : w
        ),
        furniture: fl.furniture.map((f) =>
          furnitureIds.has(f.id) ? { ...f, x: f.x + dx, y: f.y + dy } : f
        ),
        labels: fl.labels.map((l) =>
          labelIds.has(l.id) ? { ...l, x: l.x + dx, y: l.y + dy } : l
        ),
        measures: fl.measures.map((m) =>
          measureIds.has(m.id)
            ? { ...m, x1: m.x1 + dx, y1: m.y1 + dy, x2: m.x2 + dx, y2: m.y2 + dy }
            : m
        ),
        angleMeasures: (fl.angleMeasures || []).map((a) =>
          angleIds.has(a.id)
            ? { ...a, vx: a.vx + dx, vy: a.vy + dy, x1: a.x1 + dx, y1: a.y1 + dy, x2: a.x2 + dx, y2: a.y2 + dy }
            : a
        ),
        areas: (fl.areas || []).map((ar) =>
          areaIds.has(ar.id)
            ? { ...ar, points: ar.points.map((p) => ({ x: p.x + dx, y: p.y + dy })), cx: ar.cx + dx, cy: ar.cy + dy }
            : ar
        ),
        compasses: fl.compasses.map((c) =>
          compassIds.has(c.id) && !c.locked ? { ...c, x: c.x + dx, y: c.y + dy } : c
        ),
        flyingStars: fl.flyingStars.map((fs) =>
          fsIds.has(fs.id) && !fs.locked ? { ...fs, x: fs.x + dx, y: fs.y + dy } : fs
        ),
      }));
      saveToStorage(project);
      return {
        project,
        past: recordHistory ? [...s.past.slice(-(MAX_HISTORY - 1)), s.project] : s.past,
        future: recordHistory ? [] : s.future,
      };
    });
  },

  copySelected: () => {
    const { project, selection } = get();
    const floor = project.floors.find((f) => f.id === project.activeFloorId);
    if (!floor || selection.length === 0) return;
    const snap = getSelectionSnapshot(floor, selection);
    const total =
      snap.walls.length +
      snap.furniture.length +
      snap.labels.length +
      snap.measures.length +
      snap.angleMeasures.length +
      snap.areas.length +
      snap.compasses.length +
      snap.flyingStars.length;
    if (total === 0) return;
    set({ clipboard: snap });
  },

  pasteClipboard: () => {
    const { clipboard, project } = get();
    if (!clipboard) return;
    const floor = project.floors.find((f) => f.id === project.activeFloorId);
    if (!floor) return;
    const { floor: updated, newSelection } = insertClipboardIntoFloor(floor, clipboard, 30, 30);
    const nextProject: ProjectData = {
      ...project,
      floors: project.floors.map((f) => (f.id === floor.id ? updated : f)),
    };
    saveToStorage(nextProject);
    set((s) => ({
      past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
      future: [],
      project: nextProject,
      selection: newSelection,
      clipboard: {
        ...clipboard,
        walls: clipboard.walls.map((w) => ({ ...w, x1: w.x1 + 30, y1: w.y1 + 30, x2: w.x2 + 30, y2: w.y2 + 30 })),
        furniture: clipboard.furniture.map((f) => ({ ...f, x: f.x + 30, y: f.y + 30 })),
        labels: clipboard.labels.map((l) => ({ ...l, x: l.x + 30, y: l.y + 30 })),
        measures: clipboard.measures.map((m) => ({ ...m, x1: m.x1 + 30, y1: m.y1 + 30, x2: m.x2 + 30, y2: m.y2 + 30 })),
        angleMeasures: clipboard.angleMeasures.map((a) => ({ ...a, vx: a.vx + 30, vy: a.vy + 30, x1: a.x1 + 30, y1: a.y1 + 30, x2: a.x2 + 30, y2: a.y2 + 30 })),
        areas: clipboard.areas.map((ar) => ({ ...ar, points: ar.points.map((p) => ({ x: p.x + 30, y: p.y + 30 })), cx: ar.cx + 30, cy: ar.cy + 30 })),
        compasses: clipboard.compasses.map((c) => ({ ...c, x: c.x + 30, y: c.y + 30 })),
        flyingStars: clipboard.flyingStars.map((fs) => ({ ...fs, x: fs.x + 30, y: fs.y + 30 })),
      },
    }));
  },

  reorderLayer: (kind, id, direction) => {
    const { project } = get();
    const keyMap: Record<SelectionItem['kind'], keyof FloorPlanLayer> = {
      wall: 'walls',
      opening: 'openings',
      furniture: 'furniture',
      label: 'labels',
      measure: 'measures',
      angleMeasure: 'angleMeasures',
      area: 'areas',
      section: 'sections',
      image: 'images',
      compass: 'compasses',
      flyingStar: 'flyingStars',
    };
    const key = keyMap[kind];
    const floor = project.floors.find((f) => f.id === project.activeFloorId);
    if (!floor) return;
    const arr = [...(((floor[key] as unknown) as { id: string }[]) || [])];
    const idx = arr.findIndex((item) => item.id === id);
    if (idx === -1) return;
    // Note: array end = front/top on canvas, array start = back/bottom on canvas
    let nextIdx = idx;
    if (direction === 'up') nextIdx = Math.min(arr.length - 1, idx + 1);
    else if (direction === 'down') nextIdx = Math.max(0, idx - 1);
    else if (direction === 'top') nextIdx = arr.length - 1;
    else if (direction === 'bottom') nextIdx = 0;
    if (nextIdx === idx) return;
    const [moved] = arr.splice(idx, 1);
    arr.splice(nextIdx, 0, moved);
    set((s) => ({
      past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
      future: [],
      project: {
        ...s.project,
        floors: s.project.floors.map((f) =>
          f.id === s.project.activeFloorId ? { ...f, [key]: arr } : f
        ),
      },
    }));
  },

  moveLayerToTarget: (kind, fromId, targetId) => {
    if (fromId === targetId) return;
    const { project } = get();
    const keyMap: Record<SelectionItem['kind'], keyof FloorPlanLayer> = {
      wall: 'walls',
      opening: 'openings',
      furniture: 'furniture',
      label: 'labels',
      measure: 'measures',
      angleMeasure: 'angleMeasures',
      area: 'areas',
      section: 'sections',
      image: 'images',
      compass: 'compasses',
      flyingStar: 'flyingStars',
    };
    const key = keyMap[kind];
    const floor = project.floors.find((f) => f.id === project.activeFloorId);
    if (!floor) return;
    const arr = [...(((floor[key] as unknown) as { id: string }[]) || [])];
    const fromIdx = arr.findIndex((item) => item.id === fromId);
    const toIdx = arr.findIndex((item) => item.id === targetId);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;
    const [moved] = arr.splice(fromIdx, 1);
    arr.splice(toIdx, 0, moved);
    set((s) => ({
      past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
      future: [],
      project: {
        ...s.project,
        floors: s.project.floors.map((f) =>
          f.id === s.project.activeFloorId ? { ...f, [key]: arr } : f
        ),
      },
    }));
  },

  duplicateSelected: () => {
    const { project, selection } = get();
    const floor = project.floors.find((f) => f.id === project.activeFloorId);
    if (!floor || selection.length === 0) return;
    const snap = getSelectionSnapshot(floor, selection);
    const total =
      snap.walls.length +
      snap.furniture.length +
      snap.labels.length +
      snap.measures.length +
      snap.angleMeasures.length +
      snap.areas.length +
      snap.compasses.length +
      snap.flyingStars.length;
    if (total === 0) return;
    const { floor: updated, newSelection } = insertClipboardIntoFloor(floor, snap, 30, 30);
    const nextProject: ProjectData = {
      ...project,
      floors: project.floors.map((f) => (f.id === floor.id ? updated : f)),
    };
    saveToStorage(nextProject);
    set((s) => ({
      past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
      future: [],
      project: nextProject,
      selection: newSelection,
    }));
  },

  duplicateSelectedInPlace: () => {
    const { project, selection } = get();
    const floor = project.floors.find((f) => f.id === project.activeFloorId);
    if (!floor || selection.length === 0) return;
    const snap = getSelectionSnapshot(floor, selection);
    const total =
      snap.walls.length +
      snap.furniture.length +
      snap.labels.length +
      snap.measures.length +
      snap.angleMeasures.length +
      snap.areas.length +
      snap.compasses.length +
      snap.flyingStars.length;
    if (total === 0) return;
    const { floor: updated, newSelection } = insertClipboardIntoFloor(floor, snap, 0, 0);
    const nextProject: ProjectData = {
      ...project,
      floors: project.floors.map((f) => (f.id === floor.id ? updated : f)),
    };
    saveToStorage(nextProject);
    set((s) => ({
      past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
      future: [],
      project: nextProject,
      selection: newSelection,
    }));
  },

  deleteSelected: () => {
    const { selection } = get();
    if (selection.length === 0) return;
    set((s) => {
      const wallIds = new Set(s.selection.filter((x) => x.kind === 'wall').map((x) => x.id));
      const openingIds = new Set(s.selection.filter((x) => x.kind === 'opening').map((x) => x.id));
      const furnitureIds = new Set(s.selection.filter((x) => x.kind === 'furniture').map((x) => x.id));
      const labelIds = new Set(s.selection.filter((x) => x.kind === 'label').map((x) => x.id));
      const measureIds = new Set(s.selection.filter((x) => x.kind === 'measure').map((x) => x.id));
      const angleIds = new Set(s.selection.filter((x) => x.kind === 'angleMeasure').map((x) => x.id));
      const areaIds = new Set(s.selection.filter((x) => x.kind === 'area').map((x) => x.id));
      const sectionIds = new Set(s.selection.filter((x) => x.kind === 'section').map((x) => x.id));
      const imageIds = new Set(s.selection.filter((x) => x.kind === 'image').map((x) => x.id));
      const compassIds = new Set(s.selection.filter((x) => x.kind === 'compass').map((x) => x.id));
      const fsIds = new Set(s.selection.filter((x) => x.kind === 'flyingStar').map((x) => x.id));

      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        sections: (fl.sections || []).filter((sec) => !sectionIds.has(sec.id)),
        images: (fl.images || []).filter((im) => !imageIds.has(im.id)),
        walls: fl.walls.filter((w) => !wallIds.has(w.id)),
        openings: fl.openings.filter((o) => !openingIds.has(o.id) && !wallIds.has(o.wallId)),
        furniture: fl.furniture.filter((f) => !furnitureIds.has(f.id)),
        labels: fl.labels.filter((l) => !labelIds.has(l.id)),
        measures: fl.measures.filter((m) => !measureIds.has(m.id)),
        angleMeasures: (fl.angleMeasures || []).filter((a) => !angleIds.has(a.id)),
        areas: (fl.areas || []).filter((ar) => !areaIds.has(ar.id)),
        compasses: fl.compasses.filter((c) => !compassIds.has(c.id)),
        flyingStars: fl.flyingStars.filter((fs) => !fsIds.has(fs.id)),
      }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: [],
      };
    });
  },

  setBackground: (background) =>
    set((s) => {
      const project: ProjectData = { ...s.project, background };
      saveToStorage(project);
      return { project };
    }),
}));
