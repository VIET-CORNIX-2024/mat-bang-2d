import { create } from 'zustand';
import {
  BackgroundImage,
  CompassItem,
  FloorPlanLayer,
  FlyingStarGrid,
  FurnitureCatalogItem,
  FurnitureItem,
  MeasureLine,
  Opening,
  OpeningType,
  ProjectData,
  Selection,
  SelectionItem,
  TextLabel,
  Tool,
  Unit,
  Wall,
  sameSelectionItem,
} from '../types';
import { createBlankProject, createSampleProject } from '../data/sampleProject';
import { uid } from '../utils/units';

const STORAGE_KEY = 'floorplan_editor_v1_project';
const MAX_HISTORY = 50;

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
    unit: raw.unit === 'mm' || raw.unit === 'm' ? raw.unit : 'cm',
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
  return createSampleProject();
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

function getGroupIdForItem(floor: FloorPlanLayer, item: SelectionItem): string | undefined {
  if (item.kind === 'wall') return floor.walls.find((x) => x.id === item.id)?.groupId;
  if (item.kind === 'furniture') return floor.furniture.find((x) => x.id === item.id)?.groupId;
  if (item.kind === 'label') return floor.labels.find((x) => x.id === item.id)?.groupId;
  if (item.kind === 'measure') return floor.measures.find((x) => x.id === item.id)?.groupId;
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
  for (const c of floor.compasses) if (c.groupId === groupId) items.push({ kind: 'compass', id: c.id });
  for (const fs of floor.flyingStars) if (fs.groupId === groupId) items.push({ kind: 'flyingStar', id: fs.id });
  return items;
}

function getSelectionSnapshot(floor: FloorPlanLayer, selection: Selection): ClipboardData {
  const wallIds = new Set(selection.filter((s) => s.kind === 'wall').map((s) => s.id));
  const furnitureIds = new Set(selection.filter((s) => s.kind === 'furniture').map((s) => s.id));
  const labelIds = new Set(selection.filter((s) => s.kind === 'label').map((s) => s.id));
  const measureIds = new Set(selection.filter((s) => s.kind === 'measure').map((s) => s.id));
  const compassIds = new Set(selection.filter((s) => s.kind === 'compass').map((s) => s.id));
  const fsIds = new Set(selection.filter((s) => s.kind === 'flyingStar').map((s) => s.id));

  return {
    walls: floor.walls.filter((w) => wallIds.has(w.id)),
    openings: floor.openings.filter((o) => wallIds.has(o.wallId)),
    furniture: floor.furniture.filter((f) => furnitureIds.has(f.id)),
    labels: floor.labels.filter((l) => labelIds.has(l.id)),
    measures: floor.measures.filter((m) => measureIds.has(m.id)),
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
  camera: Camera;
  gridSize: number;
  snapToGrid: boolean;
  snapToPoints: boolean;
  orthoMode: boolean;
  showDimensions: boolean;
  showUnderlay: boolean;
  defaultWallThickness: number;
  defaultOpeningType: OpeningType;

  setTool: (tool: Tool) => void;
  setSelection: (sel: Selection) => void;
  selectSingle: (item: SelectionItem | null, expandGroup?: boolean) => void;
  toggleSelection: (item: SelectionItem) => void;
  selectAll: () => void;
  setCamera: (cam: Partial<Camera>) => void;
  setGridSize: (size: number) => void;
  toggleSnapToGrid: () => void;
  toggleSnapToPoints: () => void;
  toggleOrthoMode: () => void;
  toggleDimensions: () => void;
  toggleUnderlay: () => void;
  setDefaultWallThickness: (t: number) => void;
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

  // Multiple La Kinh Compasses
  addCompass: () => CompassItem;
  updateCompass: (id: string, patch: Partial<CompassItem>, recordHistory?: boolean) => void;
  deleteCompass: (id: string) => void;

  // Multiple Cửu Cung Phi Tinh (Flying Stars)
  addFlyingStar: (fitToHouse?: boolean) => FlyingStarGrid;
  updateFlyingStar: (id: string, patch: Partial<FlyingStarGrid>, recordHistory?: boolean) => void;
  fitFlyingStarToHouse: (id: string) => void;
  deleteFlyingStar: (id: string) => void;

  // Grouping & Multi-selection actions
  groupSelected: () => void;
  ungroupSelected: () => void;
  moveSelected: (dx: number, dy: number, recordHistory?: boolean) => void;
  copySelected: () => void;
  pasteClipboard: () => void;
  duplicateSelected: () => void;
  deleteSelected: () => void;

  setBackground: (bg: BackgroundImage | null) => void;
}

export const usePlanStore = create<PlanState>((set, get) => ({
  project: loadInitialProject(),
  past: [],
  future: [],
  clipboard: null,

  tool: 'select',
  selection: [],
  camera: { x: 250, y: 600, zoom: 0.62 },
  gridSize: 10,
  snapToGrid: true,
  snapToPoints: true,
  orthoMode: true,
  showDimensions: true,
  showUnderlay: true,
  defaultWallThickness: 10,
  defaultOpeningType: 'door',

  setTool: (tool) => set({ tool }),
  setSelection: (selection) => set({ selection }),

  selectSingle: (item, expandGroup = true) =>
    set((s) => {
      if (!item) return { selection: [] };
      if (!expandGroup) return { selection: [item] };
      const floor = s.project.floors.find((f) => f.id === s.project.activeFloorId);
      if (!floor) return { selection: [item] };
      const gid = getGroupIdForItem(floor, item);
      if (gid) return { selection: getItemsInGroup(floor, gid) };
      return { selection: [item] };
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
        ...floor.compasses.map((c) => ({ kind: 'compass' as const, id: c.id })),
        ...floor.flyingStars.map((fs) => ({ kind: 'flyingStar' as const, id: fs.id })),
      ];
      return { selection: items };
    }),

  setCamera: (cam) => set((s) => ({ camera: { ...s.camera, ...cam } })),
  setGridSize: (gridSize) => set({ gridSize }),
  toggleSnapToGrid: () => set((s) => ({ snapToGrid: !s.snapToGrid })),
  toggleSnapToPoints: () => set((s) => ({ snapToPoints: !s.snapToPoints })),
  toggleOrthoMode: () => set((s) => ({ orthoMode: !s.orthoMode })),
  toggleDimensions: () => set((s) => ({ showDimensions: !s.showDimensions })),
  toggleUnderlay: () => set((s) => ({ showUnderlay: !s.showUnderlay })),
  setDefaultWallThickness: (defaultWallThickness) => set({ defaultWallThickness }),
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
    const wall: Wall = { ...wallData, id: uid('w') };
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
      const newWalls: Wall[] = [
        { id: uid('w'), x1: minX, y1: minY, x2: maxX, y2: minY, thickness },
        { id: uid('w'), x1: maxX, y1: minY, x2: maxX, y2: maxY, thickness },
        { id: uid('w'), x1: maxX, y1: maxY, x2: minX, y2: maxY, thickness },
        { id: uid('w'), x1: minX, y1: maxY, x2: minX, y2: minY, thickness },
      ];
      const project = updateActiveFloor(s.project, (f) => ({ ...f, walls: [...f.walls, ...newWalls] }));
      saveToStorage(project);
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project],
        future: [],
        project,
        selection: newWalls.map((w) => ({ kind: 'wall' as const, id: w.id })),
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

  // Multiple La Kinh Compasses
  addCompass: () => {
    const { camera, project } = get();
    const floor = project.floors.find((f) => f.id === project.activeFloorId);
    const count = (floor?.compasses.length || 0) + 1;
    const item: CompassItem = {
      id: uid('c'),
      name: count === 1 ? 'La Kinh chính' : `La Kinh ${count}`,
      x: Math.round(camera.x),
      y: Math.round(camera.y),
      radius: 300,
      rotation: 0,
      opacity: 0.72,
      show24Mountains: true,
      showBagua: true,
      showDegrees: true,
      showRays: true,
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
  addFlyingStar: (fitToHouse = true) => {
    const { camera, project } = get();
    const floor = project.floors.find((f) => f.id === project.activeFloorId);
    const bounds = floor && fitToHouse ? computeHouseBounds(floor) : null;
    const count = (floor?.flyingStars.length || 0) + 1;
    const item: FlyingStarGrid = {
      id: uid('fs'),
      name: count === 1 ? 'Cửu Cung Phi Tinh' : `Cửu Cung ${count}`,
      x: bounds ? Math.round(bounds.x) : Math.round(camera.x),
      y: bounds ? Math.round(bounds.y) : Math.round(camera.y),
      width: bounds ? Math.round(bounds.width) : 500,
      height: bounds ? Math.round(bounds.height) : 900,
      rotation: 0,
      opacity: 0.85,
      period: 9, // Vận 9 (2024-2043)
      facingDegree: 180, // Hướng Nam mặc định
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
      if (!floor) return s;
      const bounds = computeHouseBounds(floor);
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
      const compassIds = new Set(groupable.filter((x) => x.kind === 'compass').map((x) => x.id));
      const fsIds = new Set(groupable.filter((x) => x.kind === 'flyingStar').map((x) => x.id));

      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        walls: fl.walls.map((w) => (wallIds.has(w.id) ? { ...w, groupId: gid } : w)),
        furniture: fl.furniture.map((f) => (furnitureIds.has(f.id) ? { ...f, groupId: gid } : f)),
        labels: fl.labels.map((l) => (labelIds.has(l.id) ? { ...l, groupId: gid } : l)),
        measures: fl.measures.map((m) => (measureIds.has(m.id) ? { ...m, groupId: gid } : m)),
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
      const compassIds = new Set(s.selection.filter((x) => x.kind === 'compass').map((x) => x.id));
      const fsIds = new Set(s.selection.filter((x) => x.kind === 'flyingStar').map((x) => x.id));

      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        walls: fl.walls.map((w) => (wallIds.has(w.id) ? { ...w, groupId: undefined } : w)),
        furniture: fl.furniture.map((f) => (furnitureIds.has(f.id) ? { ...f, groupId: undefined } : f)),
        labels: fl.labels.map((l) => (labelIds.has(l.id) ? { ...l, groupId: undefined } : l)),
        measures: fl.measures.map((m) => (measureIds.has(m.id) ? { ...m, groupId: undefined } : m)),
        compasses: fl.compasses.map((c) => (compassIds.has(c.id) ? { ...c, groupId: undefined } : c)),
        flyingStars: fl.flyingStars.map((fs) => (fsIds.has(fs.id) ? { ...fs, groupId: undefined } : fs)),
      }));
      saveToStorage(project);
      return { past: [...s.past.slice(-(MAX_HISTORY - 1)), s.project], future: [], project };
    }),

  moveSelected: (dx, dy, recordHistory = false) => {
    if (dx === 0 && dy === 0) return;
    set((s) => {
      const wallIds = new Set(s.selection.filter((x) => x.kind === 'wall').map((x) => x.id));
      const furnitureIds = new Set(s.selection.filter((x) => x.kind === 'furniture').map((x) => x.id));
      const labelIds = new Set(s.selection.filter((x) => x.kind === 'label').map((x) => x.id));
      const measureIds = new Set(s.selection.filter((x) => x.kind === 'measure').map((x) => x.id));
      const compassIds = new Set(s.selection.filter((x) => x.kind === 'compass').map((x) => x.id));
      const fsIds = new Set(s.selection.filter((x) => x.kind === 'flyingStar').map((x) => x.id));

      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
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
        compasses: clipboard.compasses.map((c) => ({ ...c, x: c.x + 30, y: c.y + 30 })),
        flyingStars: clipboard.flyingStars.map((fs) => ({ ...fs, x: fs.x + 30, y: fs.y + 30 })),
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

  deleteSelected: () => {
    const { selection } = get();
    if (selection.length === 0) return;
    set((s) => {
      const wallIds = new Set(s.selection.filter((x) => x.kind === 'wall').map((x) => x.id));
      const openingIds = new Set(s.selection.filter((x) => x.kind === 'opening').map((x) => x.id));
      const furnitureIds = new Set(s.selection.filter((x) => x.kind === 'furniture').map((x) => x.id));
      const labelIds = new Set(s.selection.filter((x) => x.kind === 'label').map((x) => x.id));
      const measureIds = new Set(s.selection.filter((x) => x.kind === 'measure').map((x) => x.id));
      const compassIds = new Set(s.selection.filter((x) => x.kind === 'compass').map((x) => x.id));
      const fsIds = new Set(s.selection.filter((x) => x.kind === 'flyingStar').map((x) => x.id));

      const project = updateActiveFloor(s.project, (fl) => ({
        ...fl,
        walls: fl.walls.filter((w) => !wallIds.has(w.id)),
        openings: fl.openings.filter((o) => !openingIds.has(o.id) && !wallIds.has(o.wallId)),
        furniture: fl.furniture.filter((f) => !furnitureIds.has(f.id)),
        labels: fl.labels.filter((l) => !labelIds.has(l.id)),
        measures: fl.measures.filter((m) => !measureIds.has(m.id)),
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
