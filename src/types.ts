export type Unit = 'mm' | 'cm' | 'm';

export type Tool =
  | 'select'
  | 'wall'
  | 'room'
  | 'door'
  | 'window'
  | 'measure'
  | 'label'
  | 'pan';

export interface Point {
  x: number; // Always stored internally in cm
  y: number; // Always stored internally in cm
}

export interface Wall {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number; // cm (e.g. 20 for exterior, 10 for interior)
  color?: string;
  groupId?: string;
}

export type OpeningType = 'door' | 'double-door' | 'sliding-door' | 'window';

export interface Opening {
  id: string;
  wallId: string;
  type: OpeningType;
  /** Normalized position along the wall (0..1) */
  t: number;
  width: number; // cm
  /** Flip hinge side along wall */
  flipH: boolean;
  /** Flip swing side across wall */
  flipV: boolean;
}

export type FurnitureCategory = 'living' | 'bedroom' | 'kitchen' | 'bath' | 'altar' | 'structure';

export interface FurnitureCatalogItem {
  type: string;
  name: string;
  category: FurnitureCategory;
  width: number; // cm
  depth: number; // cm
  color: string;
  stroke: string;
  icon:
    | 'sofa'
    | 'sofa-l'
    | 'table'
    | 'dining-6'
    | 'bed'
    | 'bed-single'
    | 'wardrobe'
    | 'desk'
    | 'kitchen'
    | 'sink'
    | 'toilet'
    | 'shower'
    | 'fridge'
    | 'stairs'
    | 'column'
    | 'altar'
    | 'tv'
    | 'plant';
}

export interface FurnitureItem {
  id: string;
  type: string;
  name: string;
  category: FurnitureCategory;
  x: number; // center x in cm
  y: number; // center y in cm
  width: number; // cm
  depth: number; // cm
  rotation: number; // degrees
  color: string;
  stroke: string;
  icon: FurnitureCatalogItem['icon'];
  flipped?: boolean;
  groupId?: string;
}

export interface TextLabel {
  id: string;
  x: number;
  y: number;
  text: string;
  fontSize: number; // cm equivalent visual scale (e.g. 22)
  color?: string;
  groupId?: string;
}

export interface MeasureLine {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  groupId?: string;
}

export interface CompassItem {
  id: string;
  name: string;
  x: number; // center x in cm
  y: number; // center y in cm
  radius: number; // cm
  rotation: number; // degrees (0 = North is UP)
  opacity: number; // 0.1..1
  show24Mountains: boolean;
  showBagua: boolean;
  showDegrees: boolean;
  showRays: boolean;
  locked: boolean;
  groupId?: string;
}

export interface FlyingStarGrid {
  id: string;
  name: string;
  x: number; // center x in cm
  y: number; // center y in cm
  width: number; // cm
  height: number; // cm
  rotation: number; // degrees
  opacity: number; // 0.15..1
  period: number; // Vận 1..9 (default 9: 2024-2043)
  facingDegree: number; // 0..360 (Hướng nhà)
  locked: boolean;
  groupId?: string;
}

export interface FloorPlanLayer {
  id: string;
  name: string;
  walls: Wall[];
  openings: Opening[];
  furniture: FurnitureItem[];
  labels: TextLabel[];
  measures: MeasureLine[];
  compasses: CompassItem[];
  flyingStars: FlyingStarGrid[];
}

export interface BackgroundImage {
  dataUrl: string;
  x: number;
  y: number;
  width: number; // cm
  height: number; // cm
  opacity: number;
  visible: boolean;
}

export interface ProjectData {
  name: string;
  unit: Unit;
  floors: FloorPlanLayer[];
  activeFloorId: string;
  background?: BackgroundImage | null;
}

export type SelectionItem =
  | { kind: 'wall'; id: string }
  | { kind: 'opening'; id: string }
  | { kind: 'furniture'; id: string }
  | { kind: 'label'; id: string }
  | { kind: 'measure'; id: string }
  | { kind: 'compass'; id: string }
  | { kind: 'flyingStar'; id: string };

export type Selection = SelectionItem[];

export function sameSelectionItem(a: SelectionItem, b: SelectionItem): boolean {
  return a.kind === b.kind && a.id === b.id;
}

export function isSelected(selection: Selection, kind: SelectionItem['kind'], id: string): boolean {
  return selection.some((s) => s.kind === kind && s.id === id);
}
