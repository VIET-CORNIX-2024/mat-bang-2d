import React, { useEffect, useRef, useState } from 'react';
import { usePlanStore } from '../store/usePlanStore';
import {
  getMeasureOffsetHandle,
  hitTestAngleMeasure,
  hitTestAreaZone,
  hitTestFurniture,
  hitTestOpening,
  hitTestRotatedRect,
  hitTestSection,
  hitTestWall,
  renderScene,
  screenToWorld,
  worldToScreen,
} from '../canvas/renderScene';
import { BBox, FurnitureCatalogItem, Point, Selection, SelectionItem, SmartGuide, SnapResult, Wall, isSelected } from '../types';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, Group, RotateCw, SlidersHorizontal, Trash2, Ungroup, X } from 'lucide-react';
import { formatLength, fromCm, pointToSegment, toCm } from '../utils/units';
import { findBestSnap, findMoveSmartGuides, findPointSmartGuides } from '../utils/snap';
import { getItemBBox, getSelectionBBox } from '../utils/pathfinder';
import { getAreaZoneBBox, getEllipseAnchors, scalePointsToBBox } from '../utils/geometry';

interface CanvasViewProps {
  canvasRefExternal: React.RefObject<HTMLCanvasElement | null>;
  onOpenInspector?: () => void;
}

type DragMode =
  | { type: 'none' }
  | { type: 'pan'; startX: number; startY: number; camX: number; camY: number }
  | { type: 'marquee'; start: Point; current: Point; additive: boolean; pointsModeAreaId?: string }
  | { type: 'wall-draw'; start: Point; current: Point; movedEnough: boolean }
  | { type: 'room-draw'; start: Point; current: Point; movedEnough: boolean }
  | { type: 'section-draw'; start: Point; current: Point; movedEnough: boolean }
  | { type: 'move-section'; id: string; lastWorld: Point; historySaved: boolean }
  | {
      type: 'resize-section';
      id: string;
      handle: 'nw' | 'ne' | 'se' | 'sw' | 'n' | 'e' | 's' | 'w';
      startRect: { x: number; y: number; width: number; height: number };
      historySaved: boolean;
    }
  | {
      type: 'resize-image';
      id: string;
      handle: 'nw' | 'ne' | 'se' | 'sw' | 'n' | 'e' | 's' | 'w';
      startRect: { x: number; y: number; width: number; height: number };
      historySaved: boolean;
    }
  | { type: 'area-draw'; shape: 'rect' | 'ellipse'; start: Point; current: Point; movedEnough: boolean }
  | { type: 'text-draw'; start: Point; current: Point }
  | { type: 'measure-draw'; step: 1 | 2; start: Point; end: Point; current: Point; offset: number; movedEnough: boolean }
  | { type: 'angle-draw'; step: 1 | 2; vertex: Point; ray1: Point; current: Point }
  | {
      type: 'move-area-vertices';
      id: string;
      indices: number[];
      anchorIndex: number;
      startPts: Point[];
      startBox: BBox;
      lastPt: Point;
      historySaved: boolean;
    }
  | {
      type: 'resize-area-bbox';
      id: string;
      handle: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
      origBox: BBox;
      origPoints: Point[];
      shape: 'rect' | 'ellipse';
      historySaved: boolean;
    }
  | {
      type: 'resize-areas-group';
      handle: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
      origGroupBox: BBox;
      items: {
        id: string;
        shape: 'rect' | 'ellipse';
        origBox: BBox;
        origPoints: Point[];
        origCx: number;
        origCy: number;
        origRx: number;
        origRy: number;
      }[];
      walls: {
        id: string;
        x1: number;
        y1: number;
        x2: number;
        y2: number;
      }[];
      historySaved: boolean;
    }
  | { type: 'move-measure-offset'; id: string; historySaved: boolean }
  | { type: 'move-group'; startWorld: Point; lastWorld: Point; historySaved: boolean; altCopy?: boolean }
  | { type: 'rotate-furniture'; id: string; cx: number; cy: number; historySaved: boolean }
  | {
      type: 'resize-rect';
      kind: 'furniture' | 'flyingStar';
      id: string;
      origCx: number;
      origCy: number;
      origW: number;
      origH: number;
      rotation: number;
      origRatio: number;
      handle: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
      historySaved: boolean;
    }
  | { type: 'move-wall-end'; id: string; end: '1' | '2'; historySaved: boolean }
  | { type: 'move-opening'; id: string; wallId: string; historySaved: boolean }
  | { type: 'rotate-compass'; id: string; cx: number; cy: number; historySaved: boolean }
  | { type: 'scale-compass'; id: string; cx: number; cy: number; historySaved: boolean }
  | { type: 'rotate-flyingStar'; id: string; cx: number; cy: number; historySaved: boolean };

function rectIntersectsSegment(
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): boolean {
  if (x1 >= minX && x1 <= maxX && y1 >= minY && y1 <= maxY) return true;
  if (x2 >= minX && x2 <= maxX && y2 >= minY && y2 <= maxY) return true;
  if (Math.max(x1, x2) < minX || Math.min(x1, x2) > maxX) return false;
  if (Math.max(y1, y2) < minY || Math.min(y1, y2) > maxY) return false;
  for (let i = 1; i <= 6; i++) {
    const t = i / 7;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    if (px >= minX && px <= maxX && py >= minY && py <= maxY) return true;
  }
  return false;
}

function getCornerHandleWorld(cx: number, cy: number, w: number, h: number, rotDeg: number, pad: number): Point[] {
  const rad = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = w / 2 + pad;
  const hh = h / 2 + pad;
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([lx, ly]) => ({ x: cx + lx * cos - ly * sin, y: cy + lx * sin + ly * cos }));
}

export const CanvasView: React.FC<CanvasViewProps> = ({ canvasRefExternal, onOpenInspector }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const bgImageRef = useRef<{ url: string; img: HTMLImageElement } | null>(null);
  const dragRef = useRef<DragMode>({ type: 'none' });
  const activeTouchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; midX: number; midY: number; camX: number; camY: number; zoom: number } | null>(null);
  const spaceDownRef = useRef(false);
  const altDownRef = useRef(false);
  const keyClickCandidateRef = useRef<{ item: SelectionItem; x: number; y: number } | null>(null);
  const lenInputRef = useRef<HTMLInputElement>(null);
  const wInputRef = useRef<HTMLInputElement>(null);

  const [cursorWorld, setCursorWorld] = useState<Point>({ x: 0, y: 0 });
  const [snapPoint, setSnapPoint] = useState<SnapResult | null>(null);
  const [smartGuideLines, setSmartGuideLines] = useState<SmartGuide[]>([]);
  const [altMeasure, setAltMeasure] = useState<{ source: BBox; target: BBox } | null>(null);
  const [hoveredWallId, setHoveredWallId] = useState<string | null>(null);
  const [hoverOpening, setHoverOpening] = useState<{
    wall: Wall;
    t: number;
    width: number;
    type: 'door' | 'double-door' | 'sliding-door' | 'window';
  } | null>(null);
  const [previewTick, setPreviewTick] = useState(0);
  const [size, setSize] = useState({ width: 800, height: 600 });

  // CAD / Illustrator-style inline text editor overlay (Title Text on click, Body Text on drag box)
  const [inlineText, setInlineText] = useState<{
    id?: string;
    x: number;
    y: number;
    boxWidth?: number;
    boxHeight?: number;
    value: string;
    fontSize: number;
  } | null>(null);
  const inlineTextRef = useRef<HTMLTextAreaElement>(null);

  // Tap-to-open popup modal state for Wall / Room / Area / Measure (works identically on desktop & mobile)
  const [drawModal, setDrawModal] = useState<
    | { kind: 'wall' | 'measure'; start: Point }
    | { kind: 'room'; start: Point }
    | { kind: 'area'; shape: 'rect' | 'ellipse'; start: Point }
    | null
  >(null);
  const [modalLen, setModalLen] = useState('300');
  const [modalAngle, setModalAngle] = useState('0');
  const [modalW, setModalW] = useState('400');
  const [modalH, setModalH] = useState('500');
  const [modalThick, setModalThick] = useState('');

  const project = usePlanStore((s) => s.project);
  const tool = usePlanStore((s) => s.tool);
  const selection = usePlanStore((s) => s.selection);
  const keyObject = usePlanStore((s) => s.keyObject);
  const camera = usePlanStore((s) => s.camera);
  const smartGuides = usePlanStore((s) => s.smartGuides);
  const snapToPoints = usePlanStore((s) => s.snapToPoints);
  const osnapModes = usePlanStore((s) => s.osnapModes);
  const orthoMode = usePlanStore((s) => s.orthoMode);
  const showDimensions = usePlanStore((s) => s.showDimensions);
  const furnitureStyle = usePlanStore((s) => s.furnitureStyle);
  const renderStyle = usePlanStore((s) => s.renderStyle);
  const showUnderlay = usePlanStore((s) => s.showUnderlay);
  const defaultWallThickness = usePlanStore((s) => s.defaultWallThickness);
  const themeMode = usePlanStore((s) => s.themeMode);
  const defaultOpeningType = usePlanStore((s) => s.defaultOpeningType);
  const measureMode = usePlanStore((s) => s.measureMode);
  const areaShape = usePlanStore((s) => s.areaShape);
  const areaEditMode = usePlanStore((s) => s.areaEditMode);
  const selectedAreaVertices = usePlanStore((s) => s.selectedAreaVertices);

  const setCamera = usePlanStore((s) => s.setCamera);
  const setSelection = usePlanStore((s) => s.setSelection);
  const setKeyObject = usePlanStore((s) => s.setKeyObject);
  const selectSingle = usePlanStore((s) => s.selectSingle);
  const toggleSelection = usePlanStore((s) => s.toggleSelection);
  const setTool = usePlanStore((s) => s.setTool);
  const setFengShuiPanelOpen = usePlanStore((s) => s.setFengShuiPanelOpen);
  const setAreaEditMode = usePlanStore((s) => s.setAreaEditMode);
  const setSelectedAreaVertices = usePlanStore((s) => s.setSelectedAreaVertices);
  const toggleAreaVertex = usePlanStore((s) => s.toggleAreaVertex);
  const pushHistory = usePlanStore((s) => s.pushHistory);
  const addWall = usePlanStore((s) => s.addWall);
  const addRoomWalls = usePlanStore((s) => s.addRoomWalls);
  const addOpening = usePlanStore((s) => s.addOpening);
  const addMeasure = usePlanStore((s) => s.addMeasure);
  const updateMeasure = usePlanStore((s) => s.updateMeasure);
  const addAngleMeasure = usePlanStore((s) => s.addAngleMeasure);
  const addAreaZone = usePlanStore((s) => s.addAreaZone);
  const updateAreaZone = usePlanStore((s) => s.updateAreaZone);
  const addSection = usePlanStore((s) => s.addSection);
  const updateSection = usePlanStore((s) => s.updateSection);
  const moveSectionWithContents = usePlanStore((s) => s.moveSectionWithContents);
  const addImage = usePlanStore((s) => s.addImage);
  const updateImage = usePlanStore((s) => s.updateImage);
  const addAreaVertex = usePlanStore((s) => s.addAreaVertex);
  const removeAreaVertex = usePlanStore((s) => s.removeAreaVertex);
  const removeSelectedAreaVertices = usePlanStore((s) => s.removeSelectedAreaVertices);
  const addLabel = usePlanStore((s) => s.addLabel);
  const updateLabel = usePlanStore((s) => s.updateLabel);
  const addFurnitureFromCatalog = usePlanStore((s) => s.addFurnitureFromCatalog);
  const updateWall = usePlanStore((s) => s.updateWall);
  const updateOpening = usePlanStore((s) => s.updateOpening);
  const updateFurniture = usePlanStore((s) => s.updateFurniture);
  const moveSelected = usePlanStore((s) => s.moveSelected);
  const updateCompass = usePlanStore((s) => s.updateCompass);
  const updateFlyingStar = usePlanStore((s) => s.updateFlyingStar);
  const rotateFurniture = usePlanStore((s) => s.rotateFurniture);
  const duplicateSelected = usePlanStore((s) => s.duplicateSelected);
  const duplicateSelectedInPlace = usePlanStore((s) => s.duplicateSelectedInPlace);
  const deleteSelected = usePlanStore((s) => s.deleteSelected);
  const groupSelected = usePlanStore((s) => s.groupSelected);
  const ungroupSelected = usePlanStore((s) => s.ungroupSelected);

  const activeFloorIndex = project.floors.findIndex((f) => f.id === project.activeFloorId);
  const activeFloor = project.floors[activeFloorIndex] || project.floors[0];
  const underlayFloor =
    showUnderlay && activeFloorIndex > 0 ? project.floors[activeFloorIndex - 1] : null;

  const cancelActiveDraw = () => {
    dragRef.current = { type: 'none' };
    setDrawModal(null);
    setSmartGuideLines([]);
    setPreviewTick((t) => t + 1);
  };

  const openDrawModal = (
    kind: 'wall' | 'room' | 'measure' | 'area',
    start: Point,
    current?: Point,
    shape: 'rect' | 'ellipse' = areaShape
  ) => {
    const unit = project.unit;
    const fmt = (cm: number) => String(Number(fromCm(cm, unit).toFixed(unit === 'm' ? 2 : 1)));
    setModalThick(fmt(defaultWallThickness));
    if (kind === 'room' || kind === 'area') {
      const rw = current ? Math.abs(current.x - start.x) : 400;
      const rh = current ? Math.abs(current.y - start.y) : 500;
      setModalW(fmt(rw >= 10 ? rw : 400));
      setModalH(fmt(rh >= 10 ? rh : 500));
    } else {
      const len = current ? Math.hypot(current.x - start.x, current.y - start.y) : 300;
      const ang = current
        ? Math.round((((Math.atan2(current.y - start.y, current.x - start.x) * 180) / Math.PI) + 360) % 360)
        : 0;
      setModalLen(fmt(len >= 5 ? len : 300));
      setModalAngle(String(ang));
    }
    if (kind === 'area') setDrawModal({ kind: 'area', shape, start });
    else setDrawModal({ kind, start });
    setTimeout(() => {
      if (kind === 'room' || kind === 'area') {
        wInputRef.current?.focus();
        wInputRef.current?.select();
      } else {
        lenInputRef.current?.focus();
        lenInputRef.current?.select();
      }
    }, 30);
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setSize({
          width: Math.max(100, entry.contentRect.width),
          height: Math.max(100, entry.contentRect.height),
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const bg = project.background;
    if (!bg) {
      bgImageRef.current = null;
      return;
    }
    if (bgImageRef.current?.url === bg.dataUrl) return;
    const img = new Image();
    img.src = bg.dataUrl;
    img.onload = () => setPreviewTick((t) => t + 1);
    bgImageRef.current = { url: bg.dataUrl, img };
  }, [project.background]);

  useEffect(() => {
    if (
      dragRef.current.type === 'wall-draw' ||
      dragRef.current.type === 'room-draw' ||
      dragRef.current.type === 'section-draw' ||
      dragRef.current.type === 'area-draw' ||
      dragRef.current.type === 'measure-draw' ||
      dragRef.current.type === 'angle-draw'
    ) {
      cancelActiveDraw();
    }
  }, [tool, measureMode, areaShape]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput =
        target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';

      if (e.key === 'Escape') {
        if (dragRef.current.type !== 'none') {
          cancelActiveDraw();
          return;
        }
        if (isInput) return;
        setSelection([]);
        setTool('select');
        return;
      }

      if (isInput) return;

      // Figma-style layer reorder shortcuts: Ctrl+] / Ctrl+[ / Ctrl+Shift+] / Ctrl+Shift+[
      if (e.ctrlKey || e.metaKey) {
        const isBracketRight = e.code === 'BracketRight' || e.key === ']' || e.key === '}';
        const isBracketLeft = e.code === 'BracketLeft' || e.key === '[' || e.key === '{';
        if (isBracketRight || isBracketLeft) {
          const st = usePlanStore.getState();
          if (st.selection.length > 0) {
            e.preventDefault();
            const dir = isBracketRight
              ? e.shiftKey
                ? 'top'
                : 'up'
              : e.shiftKey
                ? 'bottom'
                : 'down';
            for (const sel of st.selection) {
              st.reorderLayer(sel.kind, sel.id, dir);
            }
          }
          return;
        }
      }

      // Press Enter while drawing wall, room or area to open exact numeric input popup
      if (e.key === 'Enter') {
        const curDrag = dragRef.current;
        if (curDrag.type === 'wall-draw') {
          e.preventDefault();
          const { start, current } = curDrag;
          dragRef.current = { type: 'none' };
          setPreviewTick((t) => t + 1);
          openDrawModal('wall', start, current);
          return;
        }
        if (curDrag.type === 'room-draw') {
          e.preventDefault();
          const { start, current } = curDrag;
          dragRef.current = { type: 'none' };
          setPreviewTick((t) => t + 1);
          openDrawModal('room', start, current);
          return;
        }
        if (curDrag.type === 'area-draw') {
          e.preventDefault();
          const { start, current, shape } = curDrag;
          dragRef.current = { type: 'none' };
          setPreviewTick((t) => t + 1);
          openDrawModal('area', start, current, shape);
          return;
        }
        if (tool === 'wall' || tool === 'room' || tool === 'area') {
          e.preventDefault();
          openDrawModal(tool, cursorWorld, undefined, areaShape);
          return;
        }
      }

      if (e.code === 'Space') {
        spaceDownRef.current = true;
        return;
      }
      if (e.key === 'Alt') {
        e.preventDefault();
        altDownRef.current = true;
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase();
        if (k === 'z') {
          e.preventDefault();
          if (e.shiftKey) usePlanStore.getState().redo();
          else usePlanStore.getState().undo();
          return;
        }
        if (k === 'y') {
          e.preventDefault();
          usePlanStore.getState().redo();
          return;
        }
        if (k === 'a') {
          e.preventDefault();
          usePlanStore.getState().selectAll();
          return;
        }
        if (k === 'c') {
          e.preventDefault();
          usePlanStore.getState().copySelected();
          return;
        }
        if (k === 'v') {
          e.preventDefault();
          usePlanStore.getState().pasteClipboard();
          return;
        }
        if (k === 'd') {
          e.preventDefault();
          usePlanStore.getState().duplicateSelected();
          return;
        }
        if (k === 'g') {
          e.preventDefault();
          if (e.shiftKey) usePlanStore.getState().ungroupSelected();
          else usePlanStore.getState().groupSelected();
          return;
        }
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        const st = usePlanStore.getState();
        if (
          st.selection.length === 1 &&
          st.selection[0].kind === 'area' &&
          st.areaEditMode === 'points' &&
          st.selectedAreaVertices.length > 0
        ) {
          st.removeSelectedAreaVertices(st.selection[0].id);
          return;
        }
        st.deleteSelected();
        return;
      }
      if (e.key.toLowerCase() === 'v') {
        setTool('select');
        usePlanStore.getState().setAreaEditMode('scale');
        return;
      }
      if (e.key.toLowerCase() === 'a') {
        setTool('select');
        usePlanStore.getState().setAreaEditMode('points');
        return;
      }
      if (e.key.toLowerCase() === 'l') {
        setTool('wall');
        return;
      }
      if (e.key.toLowerCase() === 'f') {
        setTool('room');
        return;
      }
      if (e.key.toLowerCase() === 's') {
        setTool('section');
        return;
      }
      if (e.key.toLowerCase() === 'r') {
        usePlanStore.getState().setAreaShape('rect');
        setTool('area');
        return;
      }
      if (e.key.toLowerCase() === 'o') {
        usePlanStore.getState().setAreaShape('ellipse');
        setTool('area');
        return;
      }
      if (e.key.toLowerCase() === 't') {
        setTool('label');
        return;
      }
      if (e.key.toLowerCase() === 'd') setTool('door');
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceDownRef.current = false;
      if (e.key === 'Alt') {
        altDownRef.current = false;
        setAltMeasure(null);
      }
    };
    const onBlur = () => {
      spaceDownRef.current = false;
      altDownRef.current = false;
      setAltMeasure(null);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [setSelection, setTool, tool, cursorWorld, defaultWallThickness, project.unit]);

  const computeSnappedPoint = (
    raw: Point,
    anchor?: Point | null,
    allowOrtho = false,
    excludeSelection?: Selection
  ): { pt: Point; snapped: SnapResult | null } => {
    let x = raw.x;
    let y = raw.y;
    let snapped: SnapResult | null = null;
    let guides: SmartGuide[] = [];

    if (snapToPoints) {
      const tol = 16 / camera.zoom;
      snapped = findBestSnap(raw, activeFloor, osnapModes, tol, anchor);
      if (snapped) {
        x = snapped.x;
        y = snapped.y;
      }
    }

    if (!snapped && smartGuides) {
      const guideTol = 10 / camera.zoom;
      const sg = findPointSmartGuides(raw, activeFloor, guideTol, excludeSelection);
      x = sg.x;
      y = sg.y;
      guides = sg.guides;
    }

    if (allowOrtho && anchor && !snapped) {
      const dx = Math.abs(x - anchor.x);
      const dy = Math.abs(y - anchor.y);
      if (dx > dy) y = anchor.y;
      else x = anchor.x;
    }

    if (guides.length > 0 || smartGuideLines.length > 0) {
      setSmartGuideLines(guides);
    }

    return { pt: { x, y }, snapped };
  };

  const submitDrawModal = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!drawModal) return;
    const unit = project.unit;
    if (drawModal.kind === 'room' || drawModal.kind === 'area') {
      const wVal = Number(modalW.replace(',', '.').trim());
      const hVal = Number(modalH.replace(',', '.').trim());
      const tVal = Number(modalThick.replace(',', '.').trim());
      if (!Number.isFinite(wVal) || wVal <= 0 || !Number.isFinite(hVal) || hVal <= 0) return;
      const wCm = toCm(wVal, unit);
      const hCm = toCm(hVal, unit);
      if (drawModal.kind === 'area') {
        const minX = drawModal.start.x;
        const minY = drawModal.start.y;
        const maxX = Math.round((minX + wCm) * 10) / 10;
        const maxY = Math.round((minY + hCm) * 10) / 10;
        const count = (activeFloor.areas?.length || 0) + 1;
        const palette = ['#60a5fa', '#f59e0b', '#34d399', '#a78bfa', '#f87171', '#22d3ee'];
        const color = palette[(count - 1) % palette.length];
        addAreaZone({
          name: `Phòng ${count}`,
          shape: drawModal.shape,
          color,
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
        });
        setDrawModal(null);
        setTool('select');
        return;
      }
      const thickCm = Number.isFinite(tVal) && tVal > 0 ? toCm(tVal, unit) : defaultWallThickness;
      addRoomWalls(
        drawModal.start.x,
        drawModal.start.y,
        Math.round((drawModal.start.x + wCm) * 10) / 10,
        Math.round((drawModal.start.y + hCm) * 10) / 10,
        thickCm
      );
      setDrawModal(null);
      setTool('select');
      return;
    }

    const lenVal = Number(modalLen.replace(',', '.').trim());
    const angleVal = Number(modalAngle.replace(',', '.').trim());
    const tVal = Number(modalThick.replace(',', '.').trim());
    if (!Number.isFinite(lenVal) || lenVal <= 0) return;
    const lenCm = toCm(lenVal, unit);
    const rad = ((Number.isFinite(angleVal) ? angleVal : 0) * Math.PI) / 180;
    const endX = Math.round((drawModal.start.x + Math.cos(rad) * lenCm) * 10) / 10;
    const endY = Math.round((drawModal.start.y + Math.sin(rad) * lenCm) * 10) / 10;
    if (drawModal.kind === 'wall') {
      const thickCm = Number.isFinite(tVal) && tVal > 0 ? toCm(tVal, unit) : defaultWallThickness;
      addWall({ x1: drawModal.start.x, y1: drawModal.start.y, x2: endX, y2: endY, thickness: thickCm });
      setDrawModal(null);
      // Continue chaining the next wall from the end point!
      dragRef.current = {
        type: 'wall-draw',
        start: { x: endX, y: endY },
        current: { x: endX, y: endY },
        movedEnough: false,
      };
      setPreviewTick((t) => t + 1);
      return;
    } else {
      addMeasure({ x1: drawModal.start.x, y1: drawModal.start.y, x2: endX, y2: endY });
    }
    setDrawModal(null);
    setTool('select');
  };

  useEffect(() => {
    const canvas = canvasRefExternal.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);
    canvas.style.width = `${size.width}px`;
    canvas.style.height = `${size.height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drag = dragRef.current;
    renderScene(ctx, {
      width: size.width,
      height: size.height,
      dpr,
      camera,
      unit: project.unit,
      floor: activeFloor,
      underlayFloor,
      background:
        project.background && bgImageRef.current
          ? {
              img: bgImageRef.current.img,
              x: project.background.x,
              y: project.background.y,
              width: project.background.width,
              height: project.background.height,
              opacity: project.background.opacity,
              visible: project.background.visible,
            }
          : null,
      selection,
      showDimensions,
      furnitureStyle,
      renderStyle,
      previewWall:
        drag.type === 'wall-draw'
          ? { x1: drag.start.x, y1: drag.start.y, x2: drag.current.x, y2: drag.current.y, thickness: defaultWallThickness }
          : null,
      previewRoom:
        drag.type === 'room-draw'
          ? { x1: drag.start.x, y1: drag.start.y, x2: drag.current.x, y2: drag.current.y }
          : null,
      previewSection:
        drag.type === 'section-draw'
          ? { x1: drag.start.x, y1: drag.start.y, x2: drag.current.x, y2: drag.current.y }
          : null,
      previewArea:
        drag.type === 'area-draw'
          ? { shape: drag.shape, x1: drag.start.x, y1: drag.start.y, x2: drag.current.x, y2: drag.current.y }
          : null,
      previewTextBox:
        drag.type === 'text-draw'
          ? { x1: drag.start.x, y1: drag.start.y, x2: drag.current.x, y2: drag.current.y }
          : null,
      previewMeasure:
        drag.type === 'measure-draw'
          ? drag.step === 1
            ? { x1: drag.start.x, y1: drag.start.y, x2: drag.current.x, y2: drag.current.y, offset: 0 }
            : { x1: drag.start.x, y1: drag.start.y, x2: drag.end.x, y2: drag.end.y, offset: drag.offset }
          : null,
      previewAngle:
        drag.type === 'angle-draw'
          ? drag.step === 1
            ? { vx: drag.vertex.x, vy: drag.vertex.y, x1: drag.current.x, y1: drag.current.y }
            : { vx: drag.vertex.x, vy: drag.vertex.y, x1: drag.ray1.x, y1: drag.ray1.y, x2: drag.current.x, y2: drag.current.y }
          : null,
      marqueeRect:
        drag.type === 'marquee'
          ? { x1: drag.start.x, y1: drag.start.y, x2: drag.current.x, y2: drag.current.y }
          : null,
      hoverOpening,
      snapPoint,
      smartGuides: smartGuideLines,
      hoveredWallId,
      altMeasure,
      keyObject,
      areaEditMode,
      selectedAreaVertices,
    });
  }, [
    size,
    camera,
    project,
    activeFloor,
    underlayFloor,
    selection,
    keyObject,
    areaEditMode,
    selectedAreaVertices,
    showDimensions,
    furnitureStyle,
    renderStyle,
    smartGuides,
    defaultWallThickness,
    themeMode,
    hoverOpening,
    snapPoint,
    smartGuideLines,
    hoveredWallId,
    altMeasure,
    previewTick,
    canvasRefExternal,
  ]);

  const getPointerWorld = (e: React.PointerEvent | React.DragEvent | React.WheelEvent): Point => {
    const rect = canvasRefExternal.current!.getBoundingClientRect();
    return screenToWorld(e.clientX - rect.left, e.clientY - rect.top, camera, size.width, size.height);
  };

  const findNearestWall = (pt: Point, tolCm: number): { wall: Wall; t: number } | null => {
    let best: { wall: Wall; t: number; d: number } | null = null;
    for (const w of activeFloor.walls) {
      const res = hitTestWall(pt, w, tolCm);
      if (res.hit && (!best || res.distance < best.d)) best = { wall: w, t: res.t, d: res.distance };
    }
    return best ? { wall: best.wall, t: best.t } : null;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // Track multi-touch pointers for pinch-to-zoom & 2-finger pan
    if (e.pointerType === 'touch') {
      activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouchesRef.current.size === 2) {
        const pts = Array.from(activeTouchesRef.current.values());
        const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        pinchRef.current = {
          dist: Math.max(10, d),
          midX: (pts[0].x + pts[1].x) / 2,
          midY: (pts[0].y + pts[1].y) / 2,
          camX: camera.x,
          camY: camera.y,
          zoom: camera.zoom,
        };
        dragRef.current = { type: 'none' };
        return;
      }
    }

    const raw = getPointerWorld(e);
    const isTouch = e.pointerType === 'touch';

    if (e.button === 1 || spaceDownRef.current || tool === 'pan') {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { type: 'pan', startX: e.clientX, startY: e.clientY, camX: camera.x, camY: camera.y };
      return;
    }

    if (e.button !== 0) return;

    const currentDrag = dragRef.current;
    if (currentDrag.type === 'wall-draw') {
      if (Math.hypot(currentDrag.current.x - currentDrag.start.x, currentDrag.current.y - currentDrag.start.y) >= 5) {
        addWall({ x1: currentDrag.start.x, y1: currentDrag.start.y, x2: currentDrag.current.x, y2: currentDrag.current.y, thickness: defaultWallThickness });
        // Polyline chaining: immediately continue next wall from the previous endpoint!
        dragRef.current = {
          type: 'wall-draw',
          start: { x: currentDrag.current.x, y: currentDrag.current.y },
          current: { x: currentDrag.current.x, y: currentDrag.current.y },
          movedEnough: false,
        };
        setPreviewTick((t) => t + 1);
        return;
      }
      cancelActiveDraw();
      return;
    }
    if (currentDrag.type === 'room-draw') {
      addRoomWalls(currentDrag.start.x, currentDrag.start.y, currentDrag.current.x, currentDrag.current.y, defaultWallThickness);
      cancelActiveDraw();
      return;
    }
    if (currentDrag.type === 'measure-draw') {
      if (currentDrag.step === 1) {
        if (Math.hypot(currentDrag.current.x - currentDrag.start.x, currentDrag.current.y - currentDrag.start.y) >= 5) {
          // Move to step 2: let user freely pull the dimension line perpendicular to either side!
          dragRef.current = {
            type: 'measure-draw',
            step: 2,
            start: currentDrag.start,
            end: currentDrag.current,
            current: currentDrag.current,
            offset: -24 / camera.zoom,
            movedEnough: true,
          };
          setPreviewTick((t) => t + 1);
          return;
        }
        cancelActiveDraw();
        return;
      } else {
        // Step 2 click: finalize dimension line at user's chosen offset!
        addMeasure({
          x1: currentDrag.start.x,
          y1: currentDrag.start.y,
          x2: currentDrag.end.x,
          y2: currentDrag.end.y,
          offset: currentDrag.offset,
        });
        cancelActiveDraw();
        return;
      }
    }

    if (currentDrag.type === 'area-draw') {
      const minX = Math.min(currentDrag.start.x, currentDrag.current.x);
      const maxX = Math.max(currentDrag.start.x, currentDrag.current.x);
      const minY = Math.min(currentDrag.start.y, currentDrag.current.y);
      const maxY = Math.max(currentDrag.start.y, currentDrag.current.y);
      if (maxX - minX >= 10 && maxY - minY >= 10) {
        const count = (activeFloor.areas?.length || 0) + 1;
        const palette = ['#60a5fa', '#f59e0b', '#34d399', '#a78bfa', '#f87171', '#22d3ee'];
        const color = palette[(count - 1) % palette.length];
        addAreaZone({
          name: `Phòng ${count}`,
          shape: currentDrag.shape,
          color,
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
        });
      }
      cancelActiveDraw();
      return;
    }
    if (currentDrag.type === 'angle-draw') {
      const { pt } = computeSnappedPoint(raw);
      if (currentDrag.step === 1) {
        if (Math.hypot(pt.x - currentDrag.vertex.x, pt.y - currentDrag.vertex.y) >= 10) {
          dragRef.current = { type: 'angle-draw', step: 2, vertex: currentDrag.vertex, ray1: pt, current: pt };
          setPreviewTick((t) => t + 1);
        }
        return;
      } else {
        const r1 = Math.hypot(currentDrag.ray1.x - currentDrag.vertex.x, currentDrag.ray1.y - currentDrag.vertex.y);
        const r2 = Math.hypot(pt.x - currentDrag.vertex.x, pt.y - currentDrag.vertex.y);
        if (r1 >= 10 && r2 >= 10) {
          const rad = Math.max(30, Math.min(180, Math.min(r1, r2) * 0.55));
          addAngleMeasure({
            vx: currentDrag.vertex.x,
            vy: currentDrag.vertex.y,
            x1: currentDrag.ray1.x,
            y1: currentDrag.ray1.y,
            x2: pt.x,
            y2: pt.y,
            radius: Math.round(rad),
          });
        }
        cancelActiveDraw();
        return;
      }
    }

    if (tool === 'wall') {
      const { pt } = computeSnappedPoint(raw);
      dragRef.current = { type: 'wall-draw', start: pt, current: pt, movedEnough: false };
      setPreviewTick((t) => t + 1);
      return;
    }
    if (tool === 'room') {
      const { pt } = computeSnappedPoint(raw);
      dragRef.current = { type: 'room-draw', start: pt, current: pt, movedEnough: false };
      setPreviewTick((t) => t + 1);
      return;
    }
    if (tool === 'section') {
      const { pt } = computeSnappedPoint(raw);
      dragRef.current = { type: 'section-draw', start: pt, current: pt, movedEnough: false };
      setPreviewTick((t) => t + 1);
      return;
    }
    if (tool === 'area') {
      const { pt } = computeSnappedPoint(raw);
      dragRef.current = { type: 'area-draw', shape: areaShape, start: pt, current: pt, movedEnough: false };
      setPreviewTick((t) => t + 1);
      return;
    }
    if (tool === 'measure') {
      const { pt } = computeSnappedPoint(raw);
      if (measureMode === 'angle') {
        dragRef.current = { type: 'angle-draw', step: 1, vertex: pt, ray1: pt, current: pt };
      } else {
        dragRef.current = { type: 'measure-draw', step: 1, start: pt, end: pt, current: pt, offset: 0, movedEnough: false };
      }
      setPreviewTick((t) => t + 1);
      return;
    }
    if (tool === 'door' || tool === 'window') {
      const hit = findNearestWall(raw, 28 / camera.zoom);
      if (hit) {
        const type = tool === 'window' ? 'window' : defaultOpeningType;
        addOpening({
          wallId: hit.wall.id,
          type,
          t: Math.max(0.08, Math.min(0.92, hit.t)),
          width: type === 'double-door' ? 150 : type === 'window' ? 120 : 85,
          flipH: false,
          flipV: false,
        });
      }
      return;
    }
    if (tool === 'label') {
      const { pt } = computeSnappedPoint(raw);
      dragRef.current = { type: 'text-draw', start: pt, current: pt };
      e.currentTarget.setPointerCapture(e.pointerId);
      setPreviewTick((t) => t + 1);
      return;
    }

    // SELECT tool hit testing
    e.currentTarget.setPointerCapture(e.pointerId);
    const tol = (isTouch ? 24 : 14) / camera.zoom;
    const handleTol = (isTouch ? 28 : 16) / camera.zoom;
    const isShift = e.shiftKey;

    const handleItemClick = (item: SelectionItem, canGroupMove: boolean) => {
      if (isShift) {
        toggleSelection(item);
        return;
      }
      const alreadySelected = isSelected(selection, item.kind, item.id);
      if (alreadySelected && selection.length >= 2) {
        // Remember candidate: if user releases without dragging, toggle it as Key Object (exact Illustrator UX!)
        keyClickCandidateRef.current = { item, x: e.clientX, y: e.clientY };
      } else {
        keyClickCandidateRef.current = null;
      }
      if (!alreadySelected) {
        selectSingle(item, true);
      }
      if (canGroupMove) {
        dragRef.current = {
          type: 'move-group',
          startWorld: { x: raw.x, y: raw.y },
          lastWorld: { x: raw.x, y: raw.y },
          historySaved: false,
          altCopy: e.altKey || altDownRef.current,
        };
      }
    };

    // 0. Single-selected Section corner + edge resize handles (free 8-direction scaling!)
    if (selection.length === 1 && selection[0].kind === 'section') {
      const sec = (activeFloor.sections || []).find((x) => x.id === selection[0].id);
      if (sec) {
        const handles: { x: number; y: number; handle: 'nw' | 'ne' | 'se' | 'sw' | 'n' | 'e' | 's' | 'w' }[] = [
          { x: sec.x, y: sec.y, handle: 'nw' },
          { x: sec.x + sec.width, y: sec.y, handle: 'ne' },
          { x: sec.x + sec.width, y: sec.y + sec.height, handle: 'se' },
          { x: sec.x, y: sec.y + sec.height, handle: 'sw' },
          { x: sec.x + sec.width / 2, y: sec.y, handle: 'n' },
          { x: sec.x + sec.width, y: sec.y + sec.height / 2, handle: 'e' },
          { x: sec.x + sec.width / 2, y: sec.y + sec.height, handle: 's' },
          { x: sec.x, y: sec.y + sec.height / 2, handle: 'w' },
        ];
        for (const h of handles) {
          if (Math.hypot(raw.x - h.x, raw.y - h.y) <= handleTol + 4 / camera.zoom) {
            dragRef.current = {
              type: 'resize-section',
              id: sec.id,
              handle: h.handle,
              startRect: { x: sec.x, y: sec.y, width: sec.width, height: sec.height },
              historySaved: false,
            };
            return;
          }
        }
      }
    }

    // 0b. Single-selected Image corner + edge resize handles
    if (selection.length === 1 && selection[0].kind === 'image') {
      const im = (activeFloor.images || []).find((x) => x.id === selection[0].id);
      if (im && !im.locked) {
        const handles: { x: number; y: number; handle: 'nw' | 'ne' | 'se' | 'sw' | 'n' | 'e' | 's' | 'w' }[] = [
          { x: im.x, y: im.y, handle: 'nw' },
          { x: im.x + im.width, y: im.y, handle: 'ne' },
          { x: im.x + im.width, y: im.y + im.height, handle: 'se' },
          { x: im.x, y: im.y + im.height, handle: 'sw' },
          { x: im.x + im.width / 2, y: im.y, handle: 'n' },
          { x: im.x + im.width, y: im.y + im.height / 2, handle: 'e' },
          { x: im.x + im.width / 2, y: im.y + im.height, handle: 's' },
          { x: im.x, y: im.y + im.height / 2, handle: 'w' },
        ];
        for (const h of handles) {
          if (Math.hypot(raw.x - h.x, raw.y - h.y) <= handleTol + 4 / camera.zoom) {
            dragRef.current = {
              type: 'resize-image',
              id: im.id,
              handle: h.handle,
              startRect: { x: im.x, y: im.y, width: im.width, height: im.height },
              historySaved: false,
            };
            return;
          }
        }
      }
    }

    // 1. Single-selected Compass handles (rotate + scale radius)
    if (selection.length === 1 && selection[0].kind === 'compass') {
      const c = activeFloor.compasses.find((x) => x.id === selection[0].id);
      if (c && !c.locked) {
        const radRot = ((c.rotation - 90) * Math.PI) / 180;
        const rotKnob = { x: c.x + Math.cos(radRot) * c.radius, y: c.y + Math.sin(radRot) * c.radius };
        if (Math.hypot(raw.x - rotKnob.x, raw.y - rotKnob.y) <= handleTol + 2 / camera.zoom) {
          dragRef.current = { type: 'rotate-compass', id: c.id, cx: c.x, cy: c.y, historySaved: false };
          return;
        }
        const radScale = (c.rotation * Math.PI) / 180;
        const scaleKnob = { x: c.x + Math.cos(radScale) * c.radius, y: c.y + Math.sin(radScale) * c.radius };
        if (Math.hypot(raw.x - scaleKnob.x, raw.y - scaleKnob.y) <= handleTol + 2 / camera.zoom) {
          dragRef.current = { type: 'scale-compass', id: c.id, cx: c.x, cy: c.y, historySaved: false };
          return;
        }
      }
    }

    // 2. Single-selected Furniture or FlyingStar handles (rotate + 4 corner scale)
    if (selection.length === 1 && (selection[0].kind === 'furniture' || selection[0].kind === 'flyingStar')) {
      const kind = selection[0].kind;
      const selId = selection[0].id;
      const obj =
        kind === 'furniture'
          ? activeFloor.furniture.find((item) => item.id === selId)
          : activeFloor.flyingStars.find((item) => item.id === selId);

      if (obj) {
        const isLocked = kind === 'flyingStar' && 'locked' in obj && obj.locked;
        const w = obj.width;
        const h = kind === 'furniture' ? (obj as any).depth : (obj as any).height;

        if (!isLocked) {
          // Top rotation knob
          const rad = ((obj.rotation - 90) * Math.PI) / 180;
          const distKnob = h / 2 + 24 / camera.zoom;
          const kx = obj.x + Math.cos(rad) * distKnob;
          const ky = obj.y + Math.sin(rad) * distKnob;
          if (Math.hypot(raw.x - kx, raw.y - ky) <= handleTol) {
            dragRef.current =
              kind === 'furniture'
                ? { type: 'rotate-furniture', id: obj.id, cx: obj.x, cy: obj.y, historySaved: false }
                : { type: 'rotate-flyingStar', id: obj.id, cx: obj.x, cy: obj.y, historySaved: false };
            return;
          }

          // 4 corner + 4 edge midpoint scale handles (anchor opposite corner/edge)
          const corners = getCornerHandleWorld(obj.x, obj.y, w, h, obj.rotation, 4 / camera.zoom);
          const cornerNames: ('nw' | 'ne' | 'se' | 'sw')[] = ['nw', 'ne', 'se', 'sw'];
          for (let ci = 0; ci < corners.length; ci++) {
            const cp = corners[ci];
            if (Math.hypot(raw.x - cp.x, raw.y - cp.y) <= handleTol) {
              dragRef.current = {
                type: 'resize-rect',
                kind,
                id: obj.id,
                origCx: obj.x,
                origCy: obj.y,
                origW: w,
                origH: h,
                rotation: obj.rotation,
                origRatio: w / Math.max(1, h),
                handle: cornerNames[ci],
                historySaved: false,
              };
              return;
            }
          }
          const radE = (obj.rotation * Math.PI) / 180;
          const cosE = Math.cos(radE);
          const sinE = Math.sin(radE);
          const padE = 4 / camera.zoom;
          const hwE = w / 2 + padE;
          const hhE = h / 2 + padE;
          const edgeHandles: { x: number; y: number; handle: 'n' | 'e' | 's' | 'w' }[] = [
            { x: obj.x + sinE * hhE, y: obj.y - cosE * hhE, handle: 'n' },
            { x: obj.x + cosE * hwE, y: obj.y + sinE * hwE, handle: 'e' },
            { x: obj.x - sinE * hhE, y: obj.y + cosE * hhE, handle: 's' },
            { x: obj.x - cosE * hwE, y: obj.y - sinE * hwE, handle: 'w' },
          ];
          for (const eh of edgeHandles) {
            if (Math.hypot(raw.x - eh.x, raw.y - eh.y) <= handleTol) {
              dragRef.current = {
                type: 'resize-rect',
                kind,
                id: obj.id,
                origCx: obj.x,
                origCy: obj.y,
                origW: w,
                origH: h,
                rotation: obj.rotation,
                origRatio: w / Math.max(1, h),
                handle: eh.handle,
                historySaved: false,
              };
              return;
            }
          }
        }
      }
    }

    // 3. Single-selected wall endpoint handles
    if (selection.length === 1 && selection[0].kind === 'wall') {
      const selId = selection[0].id;
      const w = activeFloor.walls.find((x) => x.id === selId);
      if (w) {
        if (Math.hypot(raw.x - w.x1, raw.y - w.y1) <= 16 / camera.zoom) {
          dragRef.current = { type: 'move-wall-end', id: w.id, end: '1', historySaved: false };
          return;
        }
        if (Math.hypot(raw.x - w.x2, raw.y - w.y2) <= 16 / camera.zoom) {
          dragRef.current = { type: 'move-wall-end', id: w.id, end: '2', historySaved: false };
          return;
        }
      }
    }

    // 3b. Multi-select group transform box (for 2+ areas, walls, or rooms!)
    const canGroupTransform =
      selection.length >= 2 && selection.every((s) => s.kind === 'area' || s.kind === 'wall');
    if (canGroupTransform) {
      let gMinX = Infinity;
      let gMinY = Infinity;
      let gMaxX = -Infinity;
      let gMaxY = -Infinity;
      const groupItems: {
        id: string;
        shape: 'rect' | 'ellipse';
        origBox: BBox;
        origPoints: Point[];
        origCx: number;
        origCy: number;
        origRx: number;
        origRy: number;
      }[] = [];
      const groupWalls: { id: string; x1: number; y1: number; x2: number; y2: number }[] = [];
      for (const sel of selection) {
        if (sel.kind === 'area') {
          const z = (activeFloor.areas || []).find((a) => a.id === sel.id);
          if (!z) continue;
          const b = getAreaZoneBBox(z);
          gMinX = Math.min(gMinX, b.minX);
          gMinY = Math.min(gMinY, b.minY);
          gMaxX = Math.max(gMaxX, b.maxX);
          gMaxY = Math.max(gMaxY, b.maxY);
          groupItems.push({
            id: z.id,
            shape: z.shape,
            origBox: b,
            origPoints: z.points.map((p) => ({ ...p })),
            origCx: z.cx,
            origCy: z.cy,
            origRx: z.rx,
            origRy: z.ry,
          });
        } else if (sel.kind === 'wall') {
          const w = activeFloor.walls.find((x) => x.id === sel.id);
          if (!w) continue;
          gMinX = Math.min(gMinX, w.x1, w.x2);
          gMinY = Math.min(gMinY, w.y1, w.y2);
          gMaxX = Math.max(gMaxX, w.x1, w.x2);
          gMaxY = Math.max(gMaxY, w.y1, w.y2);
          groupWalls.push({ id: w.id, x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 });
        }
      }
      if (groupItems.length + groupWalls.length >= 2 && Number.isFinite(gMinX)) {
        const midX = (gMinX + gMaxX) / 2;
        const midY = (gMinY + gMaxY) / 2;
        const grpHandles: { handle: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'; x: number; y: number }[] = [
          { handle: 'nw', x: gMinX, y: gMinY },
          { handle: 'n', x: midX, y: gMinY },
          { handle: 'ne', x: gMaxX, y: gMinY },
          { handle: 'e', x: gMaxX, y: midY },
          { handle: 'se', x: gMaxX, y: gMaxY },
          { handle: 's', x: midX, y: gMaxY },
          { handle: 'sw', x: gMinX, y: gMaxY },
          { handle: 'w', x: gMinX, y: midY },
        ];
        for (const h of grpHandles) {
          if (Math.hypot(raw.x - h.x, raw.y - h.y) <= handleTol) {
            dragRef.current = {
              type: 'resize-areas-group',
              handle: h.handle,
              origGroupBox: { minX: gMinX, minY: gMinY, maxX: gMaxX, maxY: gMaxY },
              items: groupItems,
              walls: groupWalls,
              historySaved: false,
            };
            return;
          }
        }
      }
    }

    if (selection.length === 1 && selection[0].kind === 'area') {
      const zone = (activeFloor.areas || []).find((a) => a.id === selection[0].id);
      if (zone) {
        if (areaEditMode === 'scale') {
          const b = getAreaZoneBBox(zone);
          const midX = (b.minX + b.maxX) / 2;
          const midY = (b.minY + b.maxY) / 2;
          const bboxHandles: { handle: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'; x: number; y: number }[] = [
            { handle: 'nw', x: b.minX, y: b.minY },
            { handle: 'n', x: midX, y: b.minY },
            { handle: 'ne', x: b.maxX, y: b.minY },
            { handle: 'e', x: b.maxX, y: midY },
            { handle: 'se', x: b.maxX, y: b.maxY },
            { handle: 's', x: midX, y: b.maxY },
            { handle: 'sw', x: b.minX, y: b.maxY },
            { handle: 'w', x: b.minX, y: midY },
          ];
          for (const h of bboxHandles) {
            if (Math.hypot(raw.x - h.x, raw.y - h.y) <= handleTol) {
              dragRef.current = {
                type: 'resize-area-bbox',
                id: zone.id,
                handle: h.handle,
                origBox: b,
                origPoints: zone.points.map((p) => ({ ...p })),
                shape: zone.shape,
                historySaved: false,
              };
              return;
            }
          }
        } else {
          // Direct Point Edit Mode
          const pts = zone.shape === 'ellipse' ? getEllipseAnchors(zone) : zone.points;

          // Vertex hit test (click to select, Shift+Click to multi-select, drag to move all selected vertices together)
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            if (Math.hypot(raw.x - p.x, raw.y - p.y) <= handleTol) {
              if (isShift) {
                toggleAreaVertex(i);
                return;
              }
              const activeIndices = selectedAreaVertices.includes(i) ? selectedAreaVertices : [i];
              if (!selectedAreaVertices.includes(i)) setSelectedAreaVertices([i]);
              dragRef.current = {
                type: 'move-area-vertices',
                id: zone.id,
                indices: activeIndices,
                anchorIndex: i,
                startPts: pts.map((pt) => ({ ...pt })),
                startBox: getAreaZoneBBox(zone),
                lastPt: { x: p.x, y: p.y },
                historySaved: false,
              };
              return;
            }
          }

          // Edge midpoint dots (click to insert a new vertex & immediately drag it; converts ellipse to polygon!)
          if (zone.shape === 'ellipse') {
            for (let i = 0; i < 4; i++) {
              const ang = (i * Math.PI) / 2 - Math.PI / 4;
              const mx = zone.cx + Math.cos(ang) * zone.rx;
              const my = zone.cy + Math.sin(ang) * zone.ry;
              if (Math.hypot(raw.x - mx, raw.y - my) <= handleTol * 0.9) {
                // Convert ellipse to 12-point polygon and insert point at the corresponding quadrant edge
                const afterIdx = i * 3 + 1;
                addAreaVertex(zone.id, afterIdx, { x: mx, y: my });
                const updatedZone = (usePlanStore.getState().project.floors.find((f) => f.id === activeFloor.id)?.areas || []).find((a) => a.id === zone.id);
                if (updatedZone) {
                  dragRef.current = {
                    type: 'move-area-vertices',
                    id: zone.id,
                    indices: [afterIdx + 1],
                    anchorIndex: afterIdx + 1,
                    startPts: updatedZone.points.map((pt) => ({ ...pt })),
                    startBox: getAreaZoneBBox(updatedZone),
                    lastPt: { x: mx, y: my },
                    historySaved: true,
                  };
                }
                return;
              }
            }
          } else {
            for (let i = 0; i < zone.points.length; i++) {
              const a = zone.points[i];
              const b = zone.points[(i + 1) % zone.points.length];
              const mx = (a.x + b.x) / 2;
              const my = (a.y + b.y) / 2;
              if (Math.hypot(raw.x - mx, raw.y - my) <= handleTol * 0.85) {
                addAreaVertex(zone.id, i, { x: mx, y: my });
                const nextPts = [...zone.points];
                nextPts.splice(i + 1, 0, { x: mx, y: my });
                dragRef.current = {
                  type: 'move-area-vertices',
                  id: zone.id,
                  indices: [i + 1],
                  anchorIndex: i + 1,
                  startPts: nextPts.map((pt) => ({ ...pt })),
                  startBox: getAreaZoneBBox(zone),
                  lastPt: { x: mx, y: my },
                  historySaved: true,
                };
                return;
              }
            }
          }
        }
      }
    }

    // 3c. Single-selected MeasureLine offset grip (drag perpendicularly to flip side / pull far or close)
    if (selection.length === 1 && selection[0].kind === 'measure') {
      const m = activeFloor.measures.find((x) => x.id === selection[0].id);
      if (m) {
        const gh = getMeasureOffsetHandle(m, camera.zoom);
        if (Math.hypot(raw.x - gh.x, raw.y - gh.y) <= handleTol) {
          dragRef.current = { type: 'move-measure-offset', id: m.id, historySaved: false };
          return;
        }
      }
    }

    // 4. La Kinh compass centers (still selectable when locked so user can reopen popup & unlock)
    for (let i = activeFloor.compasses.length - 1; i >= 0; i--) {
      const c = activeFloor.compasses[i];
      if (Math.hypot(raw.x - c.x, raw.y - c.y) <= 24 / camera.zoom) {
        handleItemClick({ kind: 'compass', id: c.id }, !c.locked);
        return;
      }
    }

    // 5. Flying Stars center drag (still selectable when locked)
    for (let i = activeFloor.flyingStars.length - 1; i >= 0; i--) {
      const fs = activeFloor.flyingStars[i];
      if (Math.hypot(raw.x - fs.x, raw.y - fs.y) <= 24 / camera.zoom) {
        handleItemClick({ kind: 'flyingStar', id: fs.id }, !fs.locked);
        return;
      }
    }

    // 6. Text labels (supports both Point/Title Text and Area/Body Text)
    for (let i = activeFloor.labels.length - 1; i >= 0; i--) {
      const l = activeFloor.labels[i];
      if (l.boxWidth && l.boxWidth > 10) {
        const h = Math.max(l.boxHeight || 0, l.fontSize * 1.6);
        if (raw.x >= l.x - 8 && raw.x <= l.x + l.boxWidth + 8 && raw.y >= l.y - 8 && raw.y <= l.y + h + 8) {
          handleItemClick({ kind: 'label', id: l.id }, true);
          return;
        }
      } else if (Math.abs(raw.x - l.x) < 70 && Math.abs(raw.y - l.y) < 22) {
        handleItemClick({ kind: 'label', id: l.id }, true);
        return;
      }
    }

    // 7. Openings
    for (let i = activeFloor.openings.length - 1; i >= 0; i--) {
      const o = activeFloor.openings[i];
      const w = activeFloor.walls.find((x) => x.id === o.wallId);
      if (w && hitTestOpening(raw, w, o, tol)) {
        if (isShift) toggleSelection({ kind: 'opening', id: o.id });
        else {
          selectSingle({ kind: 'opening', id: o.id }, false);
          dragRef.current = { type: 'move-opening', id: o.id, wallId: w.id, historySaved: false };
        }
        return;
      }
    }

    // 8. Furniture
    for (let i = activeFloor.furniture.length - 1; i >= 0; i--) {
      const f = activeFloor.furniture[i];
      if (hitTestFurniture(raw, f)) {
        handleItemClick({ kind: 'furniture', id: f.id }, true);
        return;
      }
    }

    // 9. Walls
    const wallHit = findNearestWall(raw, tol);
    if (wallHit) {
      handleItemClick({ kind: 'wall', id: wallHit.wall.id }, true);
      return;
    }

    // 10. Measures (linear & angular) — hit-test both baseline AND offset dimension line so selecting/deleting always works!
    for (let i = activeFloor.measures.length - 1; i >= 0; i--) {
      const m = activeFloor.measures[i];
      const baseHit = pointToSegment(raw.x, raw.y, m.x1, m.y1, m.x2, m.y2).distance <= tol;
      let offsetHit = false;
      const dx = m.x2 - m.x1;
      const dy = m.y2 - m.y1;
      const len = Math.hypot(dx, dy);
      if (len >= 1) {
        const nx = -dy / len;
        const ny = dx / len;
        const effOffset = m.offset ?? -24 / camera.zoom;
        const ox1 = m.x1 + nx * effOffset;
        const oy1 = m.y1 + ny * effOffset;
        const ox2 = m.x2 + nx * effOffset;
        const oy2 = m.y2 + ny * effOffset;
        offsetHit =
          pointToSegment(raw.x, raw.y, ox1, oy1, ox2, oy2).distance <= tol + 8 / camera.zoom ||
          pointToSegment(raw.x, raw.y, m.x1, m.y1, ox1, oy1).distance <= tol ||
          pointToSegment(raw.x, raw.y, m.x2, m.y2, ox2, oy2).distance <= tol;
      }
      if (baseHit || offsetHit) {
        handleItemClick({ kind: 'measure', id: m.id }, true);
        return;
      }
    }

    for (let i = (activeFloor.angleMeasures || []).length - 1; i >= 0; i--) {
      const am = activeFloor.angleMeasures![i];
      if (hitTestAngleMeasure(raw, am, tol)) {
        handleItemClick({ kind: 'angleMeasure', id: am.id }, true);
        return;
      }
    }

    // 10b. Area zones (checked after walls/furniture/labels so foreground items stay easy to click)
    for (let i = (activeFloor.areas || []).length - 1; i >= 0; i--) {
      const z = activeFloor.areas![i];
      if (hitTestAreaZone(raw, z)) {
        handleItemClick({ kind: 'area', id: z.id }, true);
        return;
      }
    }

    // 10c. Sections (title tab or border edges)
    const hitSec = hitTestSection(activeFloor, raw.x, raw.y, camera.zoom);
    if (hitSec) {
      if (isShift) {
        toggleSelection({ kind: 'section', id: hitSec.id });
      } else {
        selectSingle({ kind: 'section', id: hitSec.id });
      }
      dragRef.current = {
        type: 'move-section',
        id: hitSec.id,
        lastWorld: raw,
        historySaved: false,
      };
      return;
    }

    // 11. Clicking inside a FlyingStar border (still selectable when locked)
    for (let i = activeFloor.flyingStars.length - 1; i >= 0; i--) {
      const fs = activeFloor.flyingStars[i];
      if (hitTestRotatedRect(raw, fs.x, fs.y, fs.width, fs.height, fs.rotation)) {
        handleItemClick({ kind: 'flyingStar', id: fs.id }, !fs.locked);
        return;
      }
    }

    // 12. Interactive Images (lowest hit priority so walls/rooms/furniture on top remain easy to select)
    for (let i = (activeFloor.images || []).length - 1; i >= 0; i--) {
      const im = activeFloor.images![i];
      if (raw.x >= im.x && raw.x <= im.x + im.width && raw.y >= im.y && raw.y <= im.y + im.height) {
        handleItemClick({ kind: 'image', id: im.id }, !im.locked);
        return;
      }
    }

    // Empty canvas -> Marquee Box Selection (or multi-point marquee when AreaZone is in 'points' mode!)
    if (selection.length === 1 && selection[0].kind === 'area' && areaEditMode === 'points') {
      dragRef.current = {
        type: 'marquee',
        start: raw,
        current: raw,
        additive: isShift,
        pointsModeAreaId: selection[0].id,
      };
    } else {
      dragRef.current = { type: 'marquee', start: raw, current: raw, additive: isShift };
    }
    setPreviewTick((t) => t + 1);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch' && activeTouchesRef.current.has(e.pointerId)) {
      activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouchesRef.current.size === 2 && pinchRef.current) {
        const pts = Array.from(activeTouchesRef.current.values());
        const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        const p = pinchRef.current;
        const newZoom = Math.max(0.12, Math.min(4, p.zoom * (d / p.dist)));
        const dx = (midX - p.midX) / newZoom;
        const dy = (midY - p.midY) / newZoom;
        setCamera({ zoom: newZoom, x: p.camX - dx, y: p.camY - dy });
        return;
      }
    }

    const raw = getPointerWorld(e);
    const drag = dragRef.current;

    if (drag.type === 'pan') {
      setCamera({ x: drag.camX - (e.clientX - drag.startX) / camera.zoom, y: drag.camY - (e.clientY - drag.startY) / camera.zoom });
      return;
    }
    if (drag.type === 'marquee') {
      drag.current = raw;
      setPreviewTick((t) => t + 1);
      return;
    }
    if (drag.type === 'wall-draw') {
      // Allow free diagonal walls by default; only apply ortho when toggled ON or Shift held
      const { pt, snapped } = computeSnappedPoint(raw, drag.start, orthoMode || e.shiftKey);
      drag.current = pt;
      if (Math.hypot(pt.x - drag.start.x, pt.y - drag.start.y) >= 15) drag.movedEnough = true;
      setSnapPoint(snapped);
      setCursorWorld(pt);
      setPreviewTick((t) => t + 1);
      return;
    }
    if (drag.type === 'measure-draw') {
      if (drag.step === 1) {
        // Free diagonal measuring — NEVER lock to 90° ortho!
        const { pt, snapped } = computeSnappedPoint(raw, drag.start, false);
        drag.current = pt;
        if (Math.hypot(pt.x - drag.start.x, pt.y - drag.start.y) >= 15) drag.movedEnough = true;
        setSnapPoint(snapped);
        setCursorWorld(pt);
        setPreviewTick((t) => t + 1);
      } else {
        // Step 2: compute live perpendicular offset from measured line to cursor
        const dx = drag.end.x - drag.start.x;
        const dy = drag.end.y - drag.start.y;
        const len = Math.max(1e-4, Math.hypot(dx, dy));
        const nx = -dy / len;
        const ny = dx / len;
        const mx = (drag.start.x + drag.end.x) / 2;
        const my = (drag.start.y + drag.end.y) / 2;
        drag.offset = (raw.x - mx) * nx + (raw.y - my) * ny;
        setSnapPoint(null);
        setCursorWorld(raw);
        setPreviewTick((t) => t + 1);
      }
      return;
    }
    if (drag.type === 'move-measure-offset') {
      const m = activeFloor.measures.find((x) => x.id === drag.id);
      if (m) {
        if (!drag.historySaved) {
          pushHistory();
          drag.historySaved = true;
        }
        const dx = m.x2 - m.x1;
        const dy = m.y2 - m.y1;
        const len = Math.max(1e-4, Math.hypot(dx, dy));
        const nx = -dy / len;
        const ny = dx / len;
        const mx = (m.x1 + m.x2) / 2;
        const my = (m.y1 + m.y2) / 2;
        const nextOffset = (raw.x - mx) * nx + (raw.y - my) * ny;
        updateMeasure(m.id, { offset: nextOffset }, false);
      }
      return;
    }
    if (drag.type === 'move-section') {
      if (!drag.historySaved) {
        pushHistory();
        drag.historySaved = true;
      }
      const dx = raw.x - drag.lastWorld.x;
      const dy = raw.y - drag.lastWorld.y;
      if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) {
        moveSectionWithContents(drag.id, dx, dy, false);
        drag.lastWorld = raw;
      }
      return;
    }
    if (drag.type === 'resize-section') {
      if (!drag.historySaved) {
        pushHistory();
        drag.historySaved = true;
      }
      const { pt } = computeSnappedPoint(raw);
      const { x, y, width, height } = drag.startRect;
      const minSize = 40;
      let left = x;
      let top = y;
      let right = x + width;
      let bottom = y + height;
      if (drag.handle.includes('w')) left = Math.min(pt.x, right - minSize);
      if (drag.handle.includes('e')) right = Math.max(pt.x, left + minSize);
      if (drag.handle.includes('n')) top = Math.min(pt.y, bottom - minSize);
      if (drag.handle.includes('s')) bottom = Math.max(pt.y, top + minSize);
      updateSection(drag.id, { x: left, y: top, width: right - left, height: bottom - top }, false);
      return;
    }
    if (drag.type === 'room-draw' || drag.type === 'section-draw' || drag.type === 'area-draw') {
      let { pt, snapped } = computeSnappedPoint(raw);
      // Hold Shift while drawing AreaZone to constrain to perfect Square (rect) or Circle (ellipse)!
      if (drag.type === 'area-draw' && e.shiftKey) {
        const dx = pt.x - drag.start.x;
        const dy = pt.y - drag.start.y;
        const side = Math.max(Math.abs(dx), Math.abs(dy));
        pt = {
          x: drag.start.x + (dx >= 0 ? side : -side),
          y: drag.start.y + (dy >= 0 ? side : -side),
        };
        snapped = null;
      }
      drag.current = pt;
      if (Math.hypot(pt.x - drag.start.x, pt.y - drag.start.y) >= 15) drag.movedEnough = true;
      setSnapPoint(snapped);
      setCursorWorld(pt);
      setPreviewTick((t) => t + 1);
      return;
    }
    if (drag.type === 'angle-draw') {
      const { pt, snapped } = computeSnappedPoint(raw);
      drag.current = pt;
      setSnapPoint(snapped);
      setCursorWorld(pt);
      setPreviewTick((t) => t + 1);
      return;
    }
    if (drag.type === 'move-area-vertices') {
      if (!drag.historySaved) {
        pushHistory();
        drag.historySaved = true;
      }
      const { pt, snapped } = computeSnappedPoint(raw);
      setSnapPoint(snapped);
      const anchorStart = drag.startPts[drag.anchorIndex] || drag.lastPt;
      const dx = pt.x - anchorStart.x;
      const dy = pt.y - anchorStart.y;
      const zone = (activeFloor.areas || []).find((a) => a.id === drag.id);
      if (zone) {
        if (zone.shape === 'ellipse') {
          // Moving selected cardinal anchor(s) updates ellipse bounds cleanly
          const b = { ...drag.startBox };
          const set = new Set(drag.indices);
          if (set.has(0)) b.minY = Math.min(b.maxY - 20, drag.startBox.minY + dy);
          if (set.has(1)) b.maxX = Math.max(b.minX + 20, drag.startBox.maxX + dx);
          if (set.has(2)) b.maxY = Math.max(b.minY + 20, drag.startBox.maxY + dy);
          if (set.has(3)) b.minX = Math.min(b.maxX - 20, drag.startBox.minX + dx);
          updateAreaZone(
            zone.id,
            { cx: (b.minX + b.maxX) / 2, cy: (b.minY + b.maxY) / 2, rx: (b.maxX - b.minX) / 2, ry: (b.maxY - b.minY) / 2 },
            false
          );
        } else {
          const selectedSet = new Set(drag.indices);
          const nextPts = drag.startPts.map((p, idx) =>
            selectedSet.has(idx) ? { x: p.x + dx, y: p.y + dy } : p
          );
          updateAreaZone(zone.id, { points: nextPts }, false);
        }
      }
      setCursorWorld(pt);
      return;
    }
    if (drag.type === 'resize-area-bbox') {
      if (!drag.historySaved) {
        pushHistory();
        drag.historySaved = true;
      }
      const { pt, snapped } = computeSnappedPoint(raw);
      setSnapPoint(snapped);
      const ob = drag.origBox;
      const origW = Math.max(10, ob.maxX - ob.minX);
      const origH = Math.max(10, ob.maxY - ob.minY);
      const cx0 = (ob.minX + ob.maxX) / 2;
      const cy0 = (ob.minY + ob.maxY) / 2;
      const h = drag.handle;
      let minX = ob.minX;
      let maxX = ob.maxX;
      let minY = ob.minY;
      let maxY = ob.maxY;

      if (e.altKey) {
        // Scale symmetrically from center
        if (h.includes('e') || h.includes('w')) {
          const halfW = Math.max(10, Math.abs(pt.x - cx0));
          minX = cx0 - halfW;
          maxX = cx0 + halfW;
        }
        if (h.includes('n') || h.includes('s')) {
          const halfH = Math.max(10, Math.abs(pt.y - cy0));
          minY = cy0 - halfH;
          maxY = cy0 + halfH;
        }
        if (e.shiftKey && (h === 'nw' || h === 'ne' || h === 'se' || h === 'sw')) {
          const scale = Math.max((maxX - minX) / origW, (maxY - minY) / origH);
          minX = cx0 - (origW * scale) / 2;
          maxX = cx0 + (origW * scale) / 2;
          minY = cy0 - (origH * scale) / 2;
          maxY = cy0 + (origH * scale) / 2;
        }
      } else {
        // Anchor opposite edge/corner (classic Illustrator UX)
        if (h.includes('w')) minX = Math.min(ob.maxX - 15, pt.x);
        if (h.includes('e')) maxX = Math.max(ob.minX + 15, pt.x);
        if (h.includes('n')) minY = Math.min(ob.maxY - 15, pt.y);
        if (h.includes('s')) maxY = Math.max(ob.minY + 15, pt.y);

        if (e.shiftKey && (h === 'nw' || h === 'ne' || h === 'se' || h === 'sw')) {
          const ratio = origW / origH;
          const nw = maxX - minX;
          const nh = maxY - minY;
          if (nw / nh > ratio) {
            const targetH = nw / ratio;
            if (h.includes('n')) minY = ob.maxY - targetH;
            else maxY = ob.minY + targetH;
          } else {
            const targetW = nh * ratio;
            if (h.includes('w')) minX = ob.maxX - targetW;
            else maxX = ob.minX + targetW;
          }
        }
      }

      const newBox: BBox = { minX, minY, maxX, maxY };
      if (drag.shape === 'ellipse') {
        updateAreaZone(
          drag.id,
          {
            cx: (minX + maxX) / 2,
            cy: (minY + maxY) / 2,
            rx: Math.max(7.5, (maxX - minX) / 2),
            ry: Math.max(7.5, (maxY - minY) / 2),
          },
          false
        );
      } else {
        updateAreaZone(drag.id, { points: scalePointsToBBox(drag.origPoints, ob, newBox) }, false);
      }
      setCursorWorld(pt);
      return;
    }
    if (drag.type === 'resize-areas-group') {
      if (!drag.historySaved) {
        pushHistory();
        drag.historySaved = true;
      }
      const { pt } = computeSnappedPoint(raw, null, false, selection);
      const ob = drag.origGroupBox;
      const origW = Math.max(10, ob.maxX - ob.minX);
      const origH = Math.max(10, ob.maxY - ob.minY);
      const ratio = origW / origH;
      const h = drag.handle;
      const isCorner = h.length === 2;
      const minSize = 20;

      let minX = ob.minX;
      let maxX = ob.maxX;
      let minY = ob.minY;
      let maxY = ob.maxY;

      if (e.altKey) {
        const cx = (ob.minX + ob.maxX) / 2;
        const cy = (ob.minY + ob.maxY) / 2;
        let halfW = origW / 2;
        let halfH = origH / 2;
        if (h.includes('e') || h.includes('w')) halfW = Math.max(minSize / 2, Math.abs(pt.x - cx));
        if (h.includes('n') || h.includes('s')) halfH = Math.max(minSize / 2, Math.abs(pt.y - cy));
        if (e.shiftKey && isCorner) {
          if (halfW / halfH > ratio) halfH = halfW / ratio;
          else halfW = halfH * ratio;
        }
        minX = cx - halfW;
        maxX = cx + halfW;
        minY = cy - halfH;
        maxY = cy + halfH;
      } else {
        if (h.includes('w')) minX = Math.min(ob.maxX - minSize, pt.x);
        if (h.includes('e')) maxX = Math.max(ob.minX + minSize, pt.x);
        if (h.includes('n')) minY = Math.min(ob.maxY - minSize, pt.y);
        if (h.includes('s')) maxY = Math.max(ob.minY + minSize, pt.y);
        if (e.shiftKey && isCorner) {
          const nw = maxX - minX;
          const nh = maxY - minY;
          if (nw / nh > ratio) {
            const targetH = nw / ratio;
            if (h.includes('n')) minY = ob.maxY - targetH;
            else maxY = ob.minY + targetH;
          } else {
            const targetW = nh * ratio;
            if (h.includes('w')) minX = ob.maxX - targetW;
            else maxX = ob.minX + targetW;
          }
        }
      }

      const sx = (maxX - minX) / origW;
      const sy = (maxY - minY) / origH;
      for (const item of drag.items) {
        if (item.shape === 'ellipse') {
          updateAreaZone(
            item.id,
            {
              cx: minX + (item.origCx - ob.minX) * sx,
              cy: minY + (item.origCy - ob.minY) * sy,
              rx: Math.max(7.5, item.origRx * sx),
              ry: Math.max(7.5, item.origRy * sy),
            },
            false
          );
        } else {
          updateAreaZone(
            item.id,
            {
              points: item.origPoints.map((p) => ({
                x: minX + (p.x - ob.minX) * sx,
                y: minY + (p.y - ob.minY) * sy,
              })),
            },
            false
          );
        }
      }
      for (const w of drag.walls) {
        updateWall(
          w.id,
          {
            x1: minX + (w.x1 - ob.minX) * sx,
            y1: minY + (w.y1 - ob.minY) * sy,
            x2: minX + (w.x2 - ob.minX) * sx,
            y2: minY + (w.y2 - ob.minY) * sy,
          },
          false
        );
      }
      setCursorWorld(pt);
      return;
    }
    if (drag.type === 'resize-image') {
      if (!drag.historySaved) {
        pushHistory();
        drag.historySaved = true;
      }
      const { x, y, width, height } = drag.startRect;
      const right = x + width;
      const bottom = y + height;
      const ratio = width / Math.max(1, height);
      const minSz = 20;
      let nx = x;
      let ny = y;
      let nr = right;
      let nb = bottom;
      const h = drag.handle;
      const isCorner = h.length === 2;

      if (e.altKey) {
        const cx = x + width / 2;
        const cy = y + height / 2;
        let hw = width / 2;
        let hh = height / 2;
        if (h.includes('w') || h.includes('e')) hw = Math.max(minSz / 2, Math.abs(raw.x - cx));
        if (h.includes('n') || h.includes('s')) hh = Math.max(minSz / 2, Math.abs(raw.y - cy));
        if (e.shiftKey && isCorner) {
          if (hw / hh > ratio) hh = hw / ratio;
          else hw = hh * ratio;
        }
        nx = cx - hw;
        nr = cx + hw;
        ny = cy - hh;
        nb = cy + hh;
      } else {
        if (h.includes('w')) nx = Math.min(right - minSz, raw.x);
        if (h.includes('e')) nr = Math.max(x + minSz, raw.x);
        if (h.includes('n')) ny = Math.min(bottom - minSz, raw.y);
        if (h.includes('s')) nb = Math.max(y + minSz, raw.y);
        if (e.shiftKey && isCorner) {
          const nw = nr - nx;
          const nh = nb - ny;
          if (nw / nh > ratio) {
            const targetH = nw / ratio;
            if (h.includes('n')) ny = bottom - targetH;
            else nb = y + targetH;
          } else {
            const targetW = nh * ratio;
            if (h.includes('w')) nx = right - targetW;
            else nr = x + targetW;
          }
        }
      }
      updateImage(drag.id, { x: nx, y: ny, width: nr - nx, height: nb - ny }, false);
      setCursorWorld(raw);
      return;
    }
    if (drag.type === 'text-draw') {
      drag.current = raw;
      setCursorWorld(raw);
      setPreviewTick((t) => t + 1);
      return;
    }
    if (drag.type === 'move-group') {
      let targetX = raw.x;
      let targetY = raw.y;

      // Shift locks movement strictly horizontal or vertical (especially helpful with Alt+Drag copy!)
      if (e.shiftKey) {
        const totalDx = Math.abs(raw.x - drag.startWorld.x);
        const totalDy = Math.abs(raw.y - drag.startWorld.y);
        if (totalDx >= totalDy) targetY = drag.startWorld.y;
        else targetX = drag.startWorld.x;
      }

      let dx = targetX - drag.lastWorld.x;
      let dy = targetY - drag.lastWorld.y;

      if (dx !== 0 || dy !== 0) {
        if (drag.altCopy) {
          // Alt + Drag copy: duplicate selected object(s) in-place, leaving original behind!
          duplicateSelectedInPlace();
          drag.altCopy = false;
          drag.historySaved = true;
          setAltMeasure(null);
        } else if (!drag.historySaved) {
          pushHistory();
          drag.historySaved = true;
        }

        // Illustrator-style Smart Guides snapping on move (screen-space tolerance works at any zoom!)
        if (smartGuides) {
          const curBox = getSelectionBBox(activeFloor, selection);
          if (curBox) {
            const nextBox: BBox = {
              minX: curBox.minX + dx,
              maxX: curBox.maxX + dx,
              minY: curBox.minY + dy,
              maxY: curBox.maxY + dy,
            };
            const sg = findMoveSmartGuides(nextBox, activeFloor, 8 / camera.zoom, selection);
            if (!e.shiftKey || Math.abs(targetX - drag.startWorld.x) >= Math.abs(targetY - drag.startWorld.y)) {
              dx += sg.dx;
              targetX += sg.dx;
            }
            if (!e.shiftKey || Math.abs(targetY - drag.startWorld.y) > Math.abs(targetX - drag.startWorld.x)) {
              dy += sg.dy;
              targetY += sg.dy;
            }
            setSmartGuideLines(sg.guides);
          } else if (smartGuideLines.length > 0) {
            setSmartGuideLines([]);
          }
        } else if (smartGuideLines.length > 0) {
          setSmartGuideLines([]);
        }

        if (dx !== 0 || dy !== 0) {
          moveSelected(dx, dy, false);
          drag.lastWorld = { x: targetX, y: targetY };
        }
      }
      setCursorWorld({ x: targetX, y: targetY });
      return;
    }
    if (drag.type === 'resize-rect') {
      if (!drag.historySaved) {
        pushHistory();
        drag.historySaved = true;
      }
      const minSize = 20;
      const dx = raw.x - drag.origCx;
      const dy = raw.y - drag.origCy;
      const rad = (-drag.rotation * Math.PI) / 180;
      const cosInv = Math.cos(rad);
      const sinInv = Math.sin(rad);
      // Pointer in object's initial local rotated coordinate frame
      const px = dx * cosInv - dy * sinInv;
      const py = dx * sinInv + dy * cosInv;

      const hw = drag.origW / 2;
      const hh = drag.origH / 2;
      const h = drag.handle;
      const fromCenter = e.altKey;

      let minX = -hw;
      let maxX = hw;
      let minY = -hh;
      let maxY = hh;

      if (fromCenter) {
        if (h.includes('e') || h.includes('w')) {
          const halfW = Math.max(minSize / 2, Math.abs(px));
          minX = -halfW;
          maxX = halfW;
        }
        if (h.includes('n') || h.includes('s')) {
          const halfH = Math.max(minSize / 2, Math.abs(py));
          minY = -halfH;
          maxY = halfH;
        }
      } else {
        if (h.includes('e')) {
          maxX = Math.max(minX + minSize, px);
        } else if (h.includes('w')) {
          minX = Math.min(maxX - minSize, px);
        }
        if (h.includes('s')) {
          maxY = Math.max(minY + minSize, py);
        } else if (h.includes('n')) {
          minY = Math.min(maxY - minSize, py);
        }
      }

      const isCorner = (h.includes('e') || h.includes('w')) && (h.includes('n') || h.includes('s'));
      if (e.shiftKey && isCorner) {
        const curW = maxX - minX;
        const targetH = Math.max(minSize, curW / drag.origRatio);
        if (fromCenter) {
          minY = -targetH / 2;
          maxY = targetH / 2;
        } else if (h.includes('s')) {
          maxY = minY + targetH;
        } else {
          minY = maxY - targetH;
        }
      }

      const newW = Math.max(minSize, Math.round(maxX - minX));
      const newH = Math.max(minSize, Math.round(maxY - minY));
      const shiftX = (minX + maxX) / 2;
      const shiftY = (minY + maxY) / 2;
      const radFwd = (drag.rotation * Math.PI) / 180;
      const cosFwd = Math.cos(radFwd);
      const sinFwd = Math.sin(radFwd);
      const newCx = drag.origCx + shiftX * cosFwd - shiftY * sinFwd;
      const newCy = drag.origCy + shiftX * sinFwd + shiftY * cosFwd;

      if (drag.kind === 'furniture') {
        updateFurniture(drag.id, { x: newCx, y: newCy, width: newW, depth: newH }, false);
      } else {
        updateFlyingStar(drag.id, { x: newCx, y: newCy, width: newW, height: newH }, false);
      }
      return;
    }
    if (drag.type === 'rotate-furniture') {
      if (!drag.historySaved) {
        pushHistory();
        drag.historySaved = true;
      }
      let angle = (Math.atan2(raw.y - drag.cy, raw.x - drag.cx) * 180) / Math.PI + 90;
      angle = e.shiftKey ? Math.round(angle / 15) * 15 : Math.round(angle);
      updateFurniture(drag.id, { rotation: (angle + 360) % 360 }, false);
      return;
    }
    if (drag.type === 'rotate-flyingStar') {
      if (!drag.historySaved) {
        pushHistory();
        drag.historySaved = true;
      }
      let angle = (Math.atan2(raw.y - drag.cy, raw.x - drag.cx) * 180) / Math.PI + 90;
      angle = e.shiftKey ? Math.round(angle / 15) * 15 : Math.round(angle);
      updateFlyingStar(drag.id, { rotation: (angle + 360) % 360 }, false);
      return;
    }
    if (drag.type === 'move-wall-end') {
      if (!drag.historySaved) {
        pushHistory();
        drag.historySaved = true;
      }
      const { pt, snapped } = computeSnappedPoint(raw);
      setSnapPoint(snapped);
      if (drag.end === '1') updateWall(drag.id, { x1: pt.x, y1: pt.y }, false);
      else updateWall(drag.id, { x2: pt.x, y2: pt.y }, false);
      setCursorWorld(pt);
      return;
    }
    if (drag.type === 'move-opening') {
      const w = activeFloor.walls.find((x) => x.id === drag.wallId);
      if (w) {
        if (!drag.historySaved) {
          pushHistory();
          drag.historySaved = true;
        }
        const res = pointToSegment(raw.x, raw.y, w.x1, w.y1, w.x2, w.y2);
        updateOpening(drag.id, { t: Math.max(0.06, Math.min(0.94, res.t)) }, false);
      }
      return;
    }
    if (drag.type === 'rotate-compass') {
      if (!drag.historySaved) {
        pushHistory();
        drag.historySaved = true;
      }
      let angle = (Math.atan2(raw.y - drag.cy, raw.x - drag.cx) * 180) / Math.PI + 90;
      angle = e.shiftKey ? Math.round(angle / 15) * 15 : Math.round(angle * 2) / 2;
      updateCompass(drag.id, { rotation: (angle + 360) % 360 }, false);
      return;
    }
    if (drag.type === 'scale-compass') {
      if (!drag.historySaved) {
        pushHistory();
        drag.historySaved = true;
      }
      const r = Math.max(80, Math.min(1200, Math.round(Math.hypot(raw.x - drag.cx, raw.y - drag.cy))));
      updateCompass(drag.id, { radius: r }, false);
      return;
    }

    setCursorWorld(raw);

    // Figma-style Alt-hover distance measurement between selected object A and hovered target B
    if ((e.altKey || altDownRef.current) && selection.length > 0 && drag.type === 'none') {
      const sourceBox = getSelectionBBox(activeFloor, selection);
      const tolHover = 16 / camera.zoom;
      let targetItem: SelectionItem | null = null;
      for (let i = activeFloor.furniture.length - 1; i >= 0 && !targetItem; i--) {
        const f = activeFloor.furniture[i];
        if (!isSelected(selection, 'furniture', f.id) && hitTestFurniture(raw, f)) {
          targetItem = { kind: 'furniture', id: f.id };
        }
      }
      if (!targetItem) {
        for (let i = activeFloor.openings.length - 1; i >= 0 && !targetItem; i--) {
          const o = activeFloor.openings[i];
          const w = activeFloor.walls.find((x) => x.id === o.wallId);
          if (w && !isSelected(selection, 'opening', o.id) && hitTestOpening(raw, w, o, tolHover)) {
            targetItem = { kind: 'opening', id: o.id };
          }
        }
      }
      if (!targetItem) {
        for (let i = activeFloor.walls.length - 1; i >= 0 && !targetItem; i--) {
          const w = activeFloor.walls[i];
          if (!isSelected(selection, 'wall', w.id) && hitTestWall(raw, w, tolHover).hit) {
            targetItem = { kind: 'wall', id: w.id };
          }
        }
      }
      if (!targetItem) {
        for (let i = (activeFloor.areas || []).length - 1; i >= 0 && !targetItem; i--) {
          const z = activeFloor.areas![i];
          if (!isSelected(selection, 'area', z.id) && hitTestAreaZone(raw, z)) {
            targetItem = { kind: 'area', id: z.id };
          }
        }
      }
      if (!targetItem) {
        for (let i = activeFloor.labels.length - 1; i >= 0 && !targetItem; i--) {
          const l = activeFloor.labels[i];
          if (!isSelected(selection, 'label', l.id) && Math.abs(raw.x - l.x) < 70 && Math.abs(raw.y - l.y) < 22) {
            targetItem = { kind: 'label', id: l.id };
          }
        }
      }
      const targetBox = targetItem ? getItemBBox(activeFloor, targetItem) : null;
      if (sourceBox && targetBox) {
        setAltMeasure({ source: sourceBox, target: targetBox });
      } else {
        setAltMeasure(null);
      }
    } else if (altMeasure) {
      setAltMeasure(null);
    }

    if (tool === 'door' || tool === 'window') {
      const hit = findNearestWall(raw, 28 / camera.zoom);
      if (hit) {
        const type = tool === 'window' ? 'window' : defaultOpeningType;
        setHoverOpening({ wall: hit.wall, t: Math.max(0.08, Math.min(0.92, hit.t)), width: type === 'double-door' ? 150 : type === 'window' ? 120 : 85, type });
        setHoveredWallId(hit.wall.id);
      } else {
        setHoverOpening(null);
        setHoveredWallId(null);
      }
      setSnapPoint(null);
    } else {
      setHoverOpening(null);
      if (tool === 'wall' || tool === 'room' || tool === 'section' || tool === 'area' || tool === 'measure') {
        const { snapped } = computeSnappedPoint(raw);
        setSnapPoint(snapped);
        setHoveredWallId(null);
      } else {
        setSnapPoint(null);
        const hit = findNearestWall(raw, 14 / camera.zoom);
        setHoveredWallId(hit?.wall.id || null);
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') {
      activeTouchesRef.current.delete(e.pointerId);
      if (activeTouchesRef.current.size < 2) {
        pinchRef.current = null;
      }
    }

    const drag = dragRef.current;

    // Exact Illustrator Key Object click: if user clicked (without dragging) an already-selected object
    if (keyClickCandidateRef.current) {
      const cand = keyClickCandidateRef.current;
      keyClickCandidateRef.current = null;
      if (Math.hypot(e.clientX - cand.x, e.clientY - cand.y) <= 5) {
        const isSameKey = keyObject && keyObject.kind === cand.item.kind && keyObject.id === cand.item.id;
        setKeyObject(isSameKey ? null : cand.item);
        dragRef.current = { type: 'none' };
        setPreviewTick((t) => t + 1);
        return;
      }
    }

    if (drag.type === 'text-draw') {
      const minX = Math.min(drag.start.x, drag.current.x);
      const minY = Math.min(drag.start.y, drag.current.y);
      const rw = Math.abs(drag.current.x - drag.start.x);
      const rh = Math.abs(drag.current.y - drag.start.y);
      dragRef.current = { type: 'none' };
      setPreviewTick((t) => t + 1);
      if (rw >= 30) {
        // Area / Body Text frame (word-wrapped inside boxWidth!)
        setInlineText({
          x: minX,
          y: minY,
          boxWidth: rw,
          boxHeight: Math.max(40, rh),
          value: '',
          fontSize: 18,
        });
      } else {
        // Point / Title Text directly at click point!
        setInlineText({
          x: drag.start.x,
          y: drag.start.y,
          value: '',
          fontSize: 22,
        });
      }
      setTimeout(() => {
        inlineTextRef.current?.focus();
      }, 20);
      return;
    }

    if (drag.type === 'marquee') {
      const minX = Math.min(drag.start.x, drag.current.x);
      const maxX = Math.max(drag.start.x, drag.current.x);
      const minY = Math.min(drag.start.y, drag.current.y);
      const maxY = Math.max(drag.start.y, drag.current.y);

      // Multi-point marquee selection when editing an AreaZone in 'points' mode
      if (drag.pointsModeAreaId) {
        const zone = (activeFloor.areas || []).find((a) => a.id === drag.pointsModeAreaId);
        if (zone && (maxX - minX >= 4 || maxY - minY >= 4)) {
          const pts = zone.shape === 'ellipse' ? getEllipseAnchors(zone) : zone.points;
          const insideIndices: number[] = [];
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            if (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY) insideIndices.push(i);
          }
          if (drag.additive) {
            const merged = new Set([...selectedAreaVertices, ...insideIndices]);
            setSelectedAreaVertices(Array.from(merged));
          } else {
            setSelectedAreaVertices(insideIndices);
          }
        } else if (!drag.additive) {
          setSelectedAreaVertices([]);
        }
        dragRef.current = { type: 'none' };
        setPreviewTick((t) => t + 1);
        return;
      }

      if (maxX - minX < 5 && maxY - minY < 5) {
        if (!drag.additive) setSelection([]);
      } else {
        const hits: Selection = [];
        for (const w of activeFloor.walls) {
          if (rectIntersectsSegment(minX, minY, maxX, maxY, w.x1, w.y1, w.x2, w.y2)) hits.push({ kind: 'wall', id: w.id });
        }
        for (const f of activeFloor.furniture) {
          if (f.x + f.width / 2 >= minX && f.x - f.width / 2 <= maxX && f.y + f.depth / 2 >= minY && f.y - f.depth / 2 <= maxY) {
            hits.push({ kind: 'furniture', id: f.id });
          }
        }
        for (const l of activeFloor.labels) {
          if (l.x >= minX && l.x <= maxX && l.y >= minY && l.y <= maxY) hits.push({ kind: 'label', id: l.id });
        }
        for (const m of activeFloor.measures) {
          if (rectIntersectsSegment(minX, minY, maxX, maxY, m.x1, m.y1, m.x2, m.y2)) hits.push({ kind: 'measure', id: m.id });
        }
        for (const a of activeFloor.angleMeasures || []) {
          if (a.vx >= minX && a.vx <= maxX && a.vy >= minY && a.vy <= maxY) hits.push({ kind: 'angleMeasure', id: a.id });
        }
        for (const z of activeFloor.areas || []) {
          if (z.shape === 'ellipse') {
            if (z.cx + z.rx >= minX && z.cx - z.rx <= maxX && z.cy + z.ry >= minY && z.cy - z.ry <= maxY) {
              hits.push({ kind: 'area', id: z.id });
            }
          } else if (z.points.some((p) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY)) {
            hits.push({ kind: 'area', id: z.id });
          }
        }
        for (const c of activeFloor.compasses) {
          if (c.x >= minX && c.x <= maxX && c.y >= minY && c.y <= maxY) hits.push({ kind: 'compass', id: c.id });
        }
        for (const fs of activeFloor.flyingStars) {
          if (fs.x >= minX && fs.x <= maxX && fs.y >= minY && fs.y <= maxY) hits.push({ kind: 'flyingStar', id: fs.id });
        }
        if (drag.additive) {
          const merged = [...selection];
          for (const h of hits) if (!isSelected(merged, h.kind, h.id)) merged.push(h);
          setSelection(merged);
        } else {
          setSelection(hits);
        }
      }
      dragRef.current = { type: 'none' };
      setPreviewTick((t) => t + 1);
      return;
    }

    if (drag.type === 'wall-draw' && drag.movedEnough) {
      addWall({ x1: drag.start.x, y1: drag.start.y, x2: drag.current.x, y2: drag.current.y, thickness: defaultWallThickness });
      // Chain next wall seamlessly from previous endpoint! (Esc or right-click to stop)
      dragRef.current = {
        type: 'wall-draw',
        start: { x: drag.current.x, y: drag.current.y },
        current: { x: drag.current.x, y: drag.current.y },
        movedEnough: false,
      };
      setPreviewTick((t) => t + 1);
      return;
    }
    if (drag.type === 'section-draw') {
      const rw = Math.abs(drag.current.x - drag.start.x);
      const rh = Math.abs(drag.current.y - drag.start.y);
      if (drag.movedEnough && rw >= 20 && rh >= 20) {
        addSection({
          x: Math.min(drag.start.x, drag.current.x),
          y: Math.min(drag.start.y, drag.current.y),
          width: rw,
          height: rh,
        });
      }
      cancelActiveDraw();
      return;
    }
    if (drag.type === 'move-section' || drag.type === 'resize-section') {
      dragRef.current = { type: 'none' };
      return;
    }
    if (drag.type === 'room-draw' && drag.movedEnough) {
      addRoomWalls(drag.start.x, drag.start.y, drag.current.x, drag.current.y, defaultWallThickness);
      cancelActiveDraw();
      return;
    }
    if (drag.type === 'measure-draw' && drag.step === 1 && drag.movedEnough) {
      // Release after dragging end point -> advance smoothly to step 2 (pull offset out!)
      dragRef.current = {
        type: 'measure-draw',
        step: 2,
        start: drag.start,
        end: drag.current,
        current: drag.current,
        offset: -24 / camera.zoom,
        movedEnough: true,
      };
      setPreviewTick((t) => t + 1);
      return;
    }
    if (drag.type === 'area-draw' && drag.movedEnough) {
      const minX = Math.min(drag.start.x, drag.current.x);
      const maxX = Math.max(drag.start.x, drag.current.x);
      const minY = Math.min(drag.start.y, drag.current.y);
      const maxY = Math.max(drag.start.y, drag.current.y);
      if (maxX - minX >= 10 && maxY - minY >= 10) {
        const count = (activeFloor.areas?.length || 0) + 1;
        const palette = ['#60a5fa', '#f59e0b', '#34d399', '#a78bfa', '#f87171', '#22d3ee'];
        const color = palette[(count - 1) % palette.length];
        addAreaZone({
          name: `Phòng ${count}`,
          shape: drag.shape,
          color,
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
        });
      }
      cancelActiveDraw();
      return;
    }
    if (drag.type === 'wall-draw' || drag.type === 'room-draw' || drag.type === 'area-draw' || drag.type === 'measure-draw' || drag.type === 'angle-draw') return;

    dragRef.current = { type: 'none' };
    setSmartGuideLines([]);
    setPreviewTick((t) => t + 1);
  };

  const onWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const newZoom = Math.max(0.12, Math.min(4, camera.zoom * factor));
    const rect = canvasRefExternal.current!.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const wx = (sx - size.width / 2) / camera.zoom + camera.x;
    const wy = (sy - size.height / 2) / camera.zoom + camera.y;
    setCamera({ zoom: newZoom, x: wx - (sx - size.width / 2) / newZoom, y: wy - (sy - size.height / 2) / newZoom });
  };

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const dropWorld = getPointerWorld(e);

    // 1. OS drag-and-drop image files (single or multiple!) straight from Explorer / Finder
    const files = Array.from(e.dataTransfer.files || []).filter((f) => f.type.startsWith('image/'));
    if (files.length > 0) {
      files.forEach((file, idx) => {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result);
          const img = new Image();
          img.onload = () => {
            const aspect = img.height / Math.max(1, img.width);
            const widthCm = 800;
            const heightCm = Math.round(widthCm * aspect);
            const offset = idx * 45;
            addImage({
              name: file.name.replace(/\.[^.]+$/, '') || `Ảnh ${idx + 1}`,
              dataUrl,
              x: Math.round(dropWorld.x - widthCm / 2 + offset),
              y: Math.round(dropWorld.y - heightCm / 2 + offset),
              width: widthCm,
              height: heightCm,
              opacity: 0.85,
              locked: false,
            });
          };
          img.src = dataUrl;
        };
        reader.readAsDataURL(file);
      });
      return;
    }

    // 2. Furniture catalog item drag & drop
    const rawJson = e.dataTransfer.getData('application/floorplan-item');
    if (!rawJson) return;
    try {
      const item = JSON.parse(rawJson) as FurnitureCatalogItem;
      const { pt } = computeSnappedPoint(dropWorld);
      addFurnitureFromCatalog(item, pt.x, pt.y);
      setTool('select');
    } catch {
      // ignore invalid payload
    }
  };

  const commitInlineText = () => {
    if (!inlineText) return;
    const trimmed = inlineText.value.replace(/\s+$/, '');
    if (inlineText.id) {
      if (trimmed) {
        updateLabel(
          inlineText.id,
          { text: trimmed, boxWidth: inlineText.boxWidth, boxHeight: inlineText.boxHeight },
          true
        );
      }
    } else if (trimmed) {
      addLabel({
        x: inlineText.x,
        y: inlineText.y,
        text: trimmed,
        fontSize: inlineText.fontSize,
        boxWidth: inlineText.boxWidth,
        boxHeight: inlineText.boxHeight,
      });
      setTool('select');
    }
    setInlineText(null);
  };

  const onDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRefExternal.current!.getBoundingClientRect();
    const raw = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, camera, size.width, size.height);

    // Double-click La Kinh compass to open its floating Properties popup
    for (let i = activeFloor.compasses.length - 1; i >= 0; i--) {
      const c = activeFloor.compasses[i];
      if (!c.hidden && Math.hypot(raw.x - c.x, raw.y - c.y) <= Math.max(c.radius, 28 / camera.zoom)) {
        selectSingle({ kind: 'compass', id: c.id }, false);
        setFengShuiPanelOpen(true);
        return;
      }
    }

    // Double-click Cửu Cung grid to open its floating Properties popup
    for (let i = activeFloor.flyingStars.length - 1; i >= 0; i--) {
      const fs = activeFloor.flyingStars[i];
      if (!fs.hidden && hitTestRotatedRect(raw, fs.x, fs.y, fs.width, fs.height, fs.rotation)) {
        selectSingle({ kind: 'flyingStar', id: fs.id }, false);
        setFengShuiPanelOpen(true);
        return;
      }
    }

    // Double-click existing TextLabel to edit directly inline on canvas!
    for (let i = activeFloor.labels.length - 1; i >= 0; i--) {
      const l = activeFloor.labels[i];
      const hit =
        l.boxWidth && l.boxWidth > 10
          ? raw.x >= l.x - 8 &&
            raw.x <= l.x + l.boxWidth + 8 &&
            raw.y >= l.y - 8 &&
            raw.y <= l.y + Math.max(l.boxHeight || 0, l.fontSize * 1.6) + 8
          : Math.abs(raw.x - l.x) < 70 && Math.abs(raw.y - l.y) < 22;
      if (hit) {
        setInlineText({
          id: l.id,
          x: l.x,
          y: l.y,
          boxWidth: l.boxWidth,
          boxHeight: l.boxHeight,
          value: l.text,
          fontSize: l.fontSize,
        });
        setTimeout(() => {
          inlineTextRef.current?.focus();
          inlineTextRef.current?.select();
        }, 20);
        return;
      }
    }

    if (selection.length === 1 && selection[0].kind === 'area' && areaEditMode === 'points') {
      const zone = (activeFloor.areas || []).find((a) => a.id === selection[0].id);
      if (zone && zone.shape === 'rect' && zone.points.length > 3) {
        const tol = 14 / camera.zoom;
        for (let i = 0; i < zone.points.length; i++) {
          if (Math.hypot(raw.x - zone.points[i].x, raw.y - zone.points[i].y) <= tol) {
            removeAreaVertex(zone.id, i);
            return;
          }
        }
      }
    }
  };

  const cursorClass =
    tool === 'pan'
      ? 'cursor-grab active:cursor-grabbing'
      : tool === 'wall' || tool === 'room' || tool === 'section' || tool === 'area' || tool === 'measure' || tool === 'door' || tool === 'window'
        ? 'cursor-crosshair'
        : tool === 'label'
          ? 'cursor-text'
          : 'cursor-default';

  return (
    <div ref={containerRef} onDragOver={(e) => e.preventDefault()} onDrop={onDrop} className={`relative flex-1 h-full overflow-hidden bg-[#1e1e1e] ${cursorClass}`}>
      <canvas
        ref={canvasRefExternal}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
        onWheel={onWheel}
        onContextMenu={(e) => {
          e.preventDefault();
          if (dragRef.current.type !== 'none') cancelActiveDraw();
        }}
        className="block w-full h-full touch-none"
      />

      {/* Quick Illustrator-style Mode Bar when a single AreaZone is selected */}
      {selection.length === 1 && selection[0].kind === 'area' && (() => {
        const z = (activeFloor.areas || []).find((a) => a.id === selection[0].id);
        if (!z) return null;
        return (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 rounded-xl bg-[#2c2c2c]/95 backdrop-blur-md border border-[#444444] p-1.5 shadow-xl text-[13px]">
            <button
              onClick={() => setAreaEditMode('scale')}
              className={`px-2.5 py-1 rounded-lg font-medium transition ${
                areaEditMode === 'scale'
                  ? 'bg-[#e8e8e8] text-[#181818]'
                  : 'text-[#c4c4c4] hover:bg-[#3c3c3c] hover:text-white'
              }`}
              title="Co giãn khung 8 điểm (kéo cạnh/góc; Shift giữ tỷ lệ; Alt co giãn từ tâm)"
            >
              Co giãn khung
            </button>
            <button
              onClick={() => setAreaEditMode('points')}
              className={`px-2.5 py-1 rounded-lg font-medium transition ${
                areaEditMode === 'points'
                  ? 'bg-[#e8e8e8] text-[#181818]'
                  : 'text-[#c4c4c4] hover:bg-[#3c3c3c] hover:text-white'
              }`}
              title="Quét chuột chọn nhiều điểm, Shift+Click chọn thêm điểm, kéo chấm giữa cạnh để thêm điểm, Del/Double-click để xóa điểm"
            >
              Chọn điểm ({z.shape === 'ellipse' ? 4 : z.points.length})
            </button>
            {areaEditMode === 'points' && selectedAreaVertices.length > 0 && z.shape === 'rect' && z.points.length > 3 && (
              <button
                onClick={() => removeSelectedAreaVertices(z.id)}
                className="px-2.5 py-1 rounded-lg bg-[#4a2626] hover:bg-[#5e2f2f] border border-[#7c3c3c] text-[#fca5a5] font-medium transition"
                title="Xóa các điểm đang chọn (Del)"
              >
                − Xóa ({selectedAreaVertices.length})
              </button>
            )}
          </div>
        );
      })()}

      {/* Inline CAD / Illustrator Text Editor Overlay (Title Text on click, Body Text on drag frame) */}
      {inlineText && (() => {
        const sc = worldToScreen(inlineText.x, inlineText.y, camera, size.width, size.height);
        const isArea = Boolean(inlineText.boxWidth && inlineText.boxWidth > 10);
        const pxW = isArea ? Math.max(120, inlineText.boxWidth! * camera.zoom) : undefined;
        const pxH = isArea ? Math.max(48, (inlineText.boxHeight || 48) * camera.zoom) : undefined;
        const pxFont = Math.max(12, Math.min(48, inlineText.fontSize * camera.zoom));
        return (
          <textarea
            ref={inlineTextRef}
            value={inlineText.value}
            onChange={(e) => setInlineText({ ...inlineText, value: e.target.value })}
            onBlur={commitInlineText}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') {
                setInlineText(null);
                return;
              }
              if (e.key === 'Enter' && (!isArea ? !e.shiftKey : e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                commitInlineText();
              }
            }}
            placeholder={isArea ? 'Nhập văn bản (tự xuống dòng)...' : 'Nhập tiêu đề (Enter xong)...'}
            style={{
              left: isArea ? sc.x : sc.x - 100,
              top: isArea ? sc.y : sc.y - pxFont * 0.75,
              width: isArea ? pxW : 200,
              minHeight: isArea ? pxH : pxFont * 1.6,
              fontSize: pxFont,
              lineHeight: 1.32,
              textAlign: isArea ? 'left' : 'center',
            }}
            className="absolute z-40 resize rounded-[2px] border border-[#e8e8e8] bg-[#242424]/95 rounded-md px-1.5 py-0.5 text-[#f1f5f9] outline-none shadow-lg"
          />
        );
      })()}

      {/* Tap-to-draw Popup Modal (works identically on Desktop & Mobile) */}
      {drawModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={cancelActiveDraw}
        >
          <form
            onSubmit={submitDrawModal}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#2c2c2c] border border-[#444444] shadow-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[#3f3f3f]">
              <h3 className="text-[13px] font-semibold text-[#f0f0f0]">
                {drawModal.kind === 'room'
                  ? 'Tạo phòng 4 cạnh'
                  : drawModal.kind === 'area'
                    ? drawModal.shape === 'ellipse'
                      ? 'Vẽ diện tích (Elip / Tròn)'
                      : 'Vẽ diện tích (Chữ nhật / Vuông)'
                    : drawModal.kind === 'wall'
                      ? 'Vẽ tường mới'
                      : 'Thêm đường đo'}
              </h3>
              <button
                type="button"
                onClick={cancelActiveDraw}
                className="p-1 rounded-md text-[#a8a8a8] hover:bg-[#383838] hover:text-white transition"
                title="Đóng"
              >
                <X size={15} />
              </button>
            </div>

            {drawModal.kind === 'room' || drawModal.kind === 'area' ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#b8b8b8] mb-1">
                      Rộng ({project.unit})
                    </label>
                    <input
                      ref={wInputRef}
                      type="text"
                      inputMode="decimal"
                      value={modalW}
                      onChange={(e) => setModalW(e.target.value)}
                      className="w-full bg-[#383838] border border-[#444444] focus:border-[#0d99ff] rounded-lg px-2.5 py-1.5 text-sm font-mono text-[#f0f0f0] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#b8b8b8] mb-1">
                      Dài ({project.unit})
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={modalH}
                      onChange={(e) => setModalH(e.target.value)}
                      className="w-full bg-[#383838] border border-[#444444] focus:border-[#0d99ff] rounded-lg px-2.5 py-1.5 text-sm font-mono text-[#f0f0f0] outline-none"
                    />
                  </div>
                </div>
                {drawModal.kind === 'room' && (
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#b8b8b8] mb-1">
                      Độ dày tường ({project.unit})
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={modalThick}
                      onChange={(e) => setModalThick(e.target.value)}
                      className="w-full bg-[#383838] border border-[#444444] focus:border-[#0d99ff] rounded-lg px-2.5 py-1.5 text-sm font-mono text-[#f0f0f0] outline-none"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11.5px] font-medium text-[#b8b8b8] mb-1">
                    Chiều dài ({project.unit})
                  </label>
                  <input
                    ref={lenInputRef}
                    type="text"
                    inputMode="decimal"
                    value={modalLen}
                    onChange={(e) => setModalLen(e.target.value)}
                    className="w-full bg-[#383838] border border-[#444444] focus:border-[#0d99ff] rounded-lg px-2.5 py-1.5 text-sm font-mono text-[#f0f0f0] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] font-medium text-[#b8b8b8] mb-1.5">
                    Hướng vẽ
                  </label>
                  <div className="grid grid-cols-4 gap-1">
                    {[
                      { deg: '0', label: 'Phải', icon: <ArrowRight size={14} /> },
                      { deg: '90', label: 'Dưới', icon: <ArrowDown size={14} /> },
                      { deg: '180', label: 'Trái', icon: <ArrowLeft size={14} /> },
                      { deg: '270', label: 'Trên', icon: <ArrowUp size={14} /> },
                    ].map((dir) => (
                      <button
                        key={dir.deg}
                        type="button"
                        onClick={() => setModalAngle(dir.deg)}
                        className={`flex flex-col items-center justify-center py-1.5 rounded-lg border text-[10.5px] font-medium transition ${
                          modalAngle === dir.deg
                            ? 'bg-[#e8e8e8] border-[#e8e8e8] text-[#181818]'
                            : 'bg-[#383838] border-[#444444] text-[#d4d4d4] hover:bg-[#464646]'
                        }`}
                      >
                        {dir.icon}
                        <span className="mt-0.5">{dir.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className={`grid ${drawModal.kind === 'wall' ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#b8b8b8] mb-1">
                      Góc (°)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={modalAngle}
                      onChange={(e) => setModalAngle(e.target.value)}
                      className="w-full bg-[#383838] border border-[#444444] focus:border-[#0d99ff] rounded-lg px-2.5 py-1.5 text-sm font-mono text-[#f0f0f0] outline-none"
                    />
                  </div>
                  {drawModal.kind === 'wall' && (
                    <div>
                      <label className="block text-[11.5px] font-medium text-[#b8b8b8] mb-1">
                        Độ dày ({project.unit})
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={modalThick}
                        onChange={(e) => setModalThick(e.target.value)}
                        className="w-full bg-[#383838] border border-[#444444] focus:border-[#0d99ff] rounded-lg px-2.5 py-1.5 text-sm font-mono text-[#f0f0f0] outline-none"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={cancelActiveDraw}
                className="flex-1 py-2 rounded-lg bg-[#383838] hover:bg-[#464646] border border-[#444444] text-[12.5px] font-medium text-[#f0f0f0] transition"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="flex-1 py-2 rounded-lg bg-[#e8e8e8] hover:bg-white border border-[#e8e8e8] text-[12.5px] font-semibold text-[#181818] transition"
              >
                {drawModal.kind === 'room'
                  ? 'Tạo phòng'
                  : drawModal.kind === 'area'
                    ? 'Tạo vùng diện tích'
                    : drawModal.kind === 'wall'
                      ? 'Vẽ tường'
                      : 'Tạo đường đo'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile / Tablet floating quick action bar when objects are selected */}
      {selection.length > 0 && (
        <div className="lg:hidden absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-[2px] bg-[#2f3640]/95 border border-[#5fa8ff] px-2 py-1 shadow-xl z-20">
          {selection.length === 1 && selection[0].kind === 'furniture' && (
            <button
              onClick={() => rotateFurniture(selection[0].id, 90)}
              className="p-2 rounded-[2px] text-[#e8eaed] hover:bg-[#495567]"
              title="Xoay 90°"
            >
              <RotateCw size={16} />
            </button>
          )}
          {selection.length > 1 && (
            <>
              <button
                onClick={groupSelected}
                className="p-2 rounded-[2px] text-[#b8c6ff] hover:bg-[#3f4d78]"
                title="Nhóm"
              >
                <Group size={16} />
              </button>
              <button
                onClick={ungroupSelected}
                className="p-2 rounded-[2px] text-[#e8eaed] hover:bg-[#495567]"
                title="Bỏ nhóm"
              >
                <Ungroup size={16} />
              </button>
            </>
          )}
          <button
            onClick={duplicateSelected}
            className="p-2 rounded-[2px] text-[#e8eaed] hover:bg-[#495567]"
            title="Nhân đôi"
          >
            <Copy size={16} />
          </button>
          {onOpenInspector && (
            <button
              onClick={onOpenInspector}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-[2px] bg-[#3d7bbf] border border-[#6ca8eb] text-white text-xs font-semibold"
              title="Chỉnh thông số"
            >
              <SlidersHorizontal size={14} />
              <span>Sửa</span>
            </button>
          )}
          <button
            onClick={deleteSelected}
            className="p-2 rounded-[2px] text-[#f08080] hover:bg-[#5c2626]"
            title="Xóa"
          >
            <Trash2 size={16} />
          </button>
        </div>
      )}

      {/* Desktop compact coordinates HUD (top-left pill so it never overlaps the floating bottom toolbar) */}
      <div className="hidden lg:flex pointer-events-none absolute top-3 left-3 items-center gap-2.5 rounded-lg bg-[#2c2c2c]/85 backdrop-blur-md border border-[#3f3f3f] px-3 py-1.5 text-[12px] text-[#c4c4c4] shadow-md">
        <span className="font-mono">
          X <strong className="text-[#f0f0f0]">{formatLength(cursorWorld.x, project.unit)}</strong>
        </span>
        <span className="font-mono">
          Y <strong className="text-[#f0f0f0]">{formatLength(cursorWorld.y, project.unit)}</strong>
        </span>
        {selection.length > 0 && (
          <>
            <span className="text-[#525252]">•</span>
            <span className="text-[#f0f0f0] font-medium">{selection.length} đang chọn</span>
          </>
        )}
      </div>
    </div>
  );
};
