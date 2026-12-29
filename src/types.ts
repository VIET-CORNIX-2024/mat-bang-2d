export type Unit = 'mm' | 'cm' | 'm';

export type Tool =
  | 'select'
  | 'wall'
  | 'room'
  | 'section'
  | 'area'
  | 'door'
  | 'window'
  | 'measure'
  | 'label'
  | 'pan';

export type MeasureMode = 'linear' | 'angle';
export type AreaShapeType = 'rect' | 'ellipse';

export type OsnapMode =
  | 'endpoint'
  | 'midpoint'
  | 'center'
  | 'quadrant'
  | 'intersection'
  | 'perpendicular'
  | 'nearest';

export type OsnapConfig = Record<OsnapMode, boolean>;

export interface SnapResult {
  x: number;
  y: number;
  mode: OsnapMode;
}

export interface SmartGuide {
  axis: 'x' | 'y';
  pos: number;
  from: number;
  to: number;
  label?: string;
}

export interface Point {
  x: number; // Always stored internally in cm
  y: number; // Always stored internally in cm
}

export type WallFillStyle = 'solid' | 'hatch' | 'cross' | 'none';

export type AlignMode = 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom';

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface Wall {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number; // cm (e.g. 5 for 0.05m default, 20 for exterior, 10 for interior)
  color?: string;
  fillStyle?: WallFillStyle;
  opacity?: number;
  hidden?: boolean;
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
  opacity?: number;
  hidden?: boolean;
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
    | 'sofa-1'
    | 'sofa-l'
    | 'sofa-u'
    | 'table'
    | 'table-round'
    | 'dining-4'
    | 'dining-6'
    | 'dining-8'
    | 'dining-round'
    | 'chair'
    | 'bed'
    | 'bed-single'
    | 'bed-round'
    | 'bunk-bed'
    | 'crib'
    | 'wardrobe'
    | 'bookshelf'
    | 'piano'
    | 'rug'
    | 'desk'
    | 'vanity'
    | 'kitchen'
    | 'kitchen-l'
    | 'stove'
    | 'sink'
    | 'toilet'
    | 'urinal'
    | 'shower'
    | 'bathtub'
    | 'bathtub-corner'
    | 'washer'
    | 'fridge'
    | 'stairs'
    | 'stairs-u'
    | 'stairs-spiral'
    | 'elevator'
    | 'column'
    | 'column-round'
    | 'partition'
    | 'car'
    | 'motorbike'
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
  opacity?: number;
  hidden?: boolean;
  groupId?: string;
}

export interface TextLabel {
  id: string;
  x: number;
  y: number;
  text: string;
  fontSize: number; // cm equivalent visual scale (e.g. 22)
  color?: string;
  /** Optional bounding box width (cm). When set, rendered as multi-line wrapped Body Text (top-left anchored at x,y). */
  boxWidth?: number;
  /** Optional bounding box height (cm) for visual selection box. */
  boxHeight?: number;
  opacity?: number;
  hidden?: boolean;
  groupId?: string;
}

export interface MeasureLine {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Perpendicular offset distance in cm (positive or negative to flip side / pull far/close) */
  offset?: number;
  color?: string;
  opacity?: number;
  hidden?: boolean;
  groupId?: string;
}

export interface AngleMeasure {
  id: string;
  vx: number; // Vertex x
  vy: number; // Vertex y
  x1: number; // Ray 1 point x
  y1: number; // Ray 1 point y
  x2: number; // Ray 2 point x
  y2: number; // Ray 2 point y
  radius: number; // Arc radius in cm
  color?: string;
  opacity?: number;
  hidden?: boolean;
  groupId?: string;
}

export interface AreaZone {
  id: string;
  name: string;
  shape: AreaShapeType;
  color: string; // Hex color (rendered translucent)
  opacity: number; // 0.08..0.8
  /** Vertices for rect / custom editable polygon */
  points: Point[];
  /** Center & radii for ellipse */
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  hidden?: boolean;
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
  /** Compass preset / school ('24-son' default) */
  preset?:
    | '24-son'
    | 'dai-quai'
    | 'tam-hop'
    | 'luc-phap'
    | 'truong-sinh-hoa'
    | 'truong-sinh-thuy'
    | 'truong-sinh-kim'
    | 'truong-sinh-moc';
  show24Mountains: boolean;
  showBagua: boolean;
  showDegrees: boolean;
  showRays: boolean;
  /** Ray length multiplier relative to compass radius (default 1.42) */
  rayLengthScale?: number;
  /** Toggle annual affliction wedges (Sát của năm) */
  showAnnualSha?: boolean;
  /** Solar year (cut off at Lập Xuân 04/02) used for Sát của năm */
  solarYear?: number;
  locked: boolean;
  hidden?: boolean;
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
  /** Grid display mode: 9-palace grid, 8 Bagua sectors, or 8 sectors + 24 mountains */
  displayMode?: 'grid-9' | 'sector-8' | 'sector-24';
  /** Which side of the floor plan faces the front/street */
  frontSide?: 'bottom' | 'top' | 'left' | 'right';
  /** Show Xuan Kong stars (Sơn/Hướng/Vận tinh) */
  showStars?: boolean;
  /** Show annual flying star overlay (Lưu niên phi tinh) */
  showAnnualStars?: boolean;
  /** Highlight annual afflictions (Sát của năm) */
  showAnnualSha?: boolean;
  /** Solar year (cut off at Lập Xuân 04/02) */
  solarYear?: number;
  locked: boolean;
  hidden?: boolean;
  groupId?: string;
}

export interface SectionItem {
  id: string;
  name: string;
  x: number; // top-left x in cm
  y: number; // top-left y in cm
  width: number; // cm
  height: number; // cm
  color: string; // Hex fill/border color
  opacity: number; // 0..1 background tint opacity
  hidden?: boolean;
  groupId?: string;
}

export interface ImageItem {
  id: string;
  name: string;
  dataUrl: string;
  x: number; // top-left x in cm
  y: number; // top-left y in cm
  width: number; // cm
  height: number; // cm
  opacity: number; // 0.05..1
  locked?: boolean;
  hidden?: boolean;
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
  angleMeasures?: AngleMeasure[];
  areas?: AreaZone[];
  sections?: SectionItem[];
  images?: ImageItem[];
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
  | { kind: 'angleMeasure'; id: string }
  | { kind: 'area'; id: string }
  | { kind: 'section'; id: string }
  | { kind: 'image'; id: string }
  | { kind: 'compass'; id: string }
  | { kind: 'flyingStar'; id: string };

export type Selection = SelectionItem[];

export function sameSelectionItem(a: SelectionItem, b: SelectionItem): boolean {
  return a.kind === b.kind && a.id === b.id;
}

export function isSelected(selection: Selection, kind: SelectionItem['kind'], id: string): boolean {
  return selection.some((s) => s.kind === kind && s.id === id);
}
