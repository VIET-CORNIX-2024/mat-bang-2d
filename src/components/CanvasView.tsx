import React, { useEffect, useRef, useState } from 'react';
import { usePlanStore } from '../store/usePlanStore';
import {
  hitTestFurniture,
  hitTestOpening,
  hitTestRotatedRect,
  hitTestWall,
  renderScene,
  screenToWorld,
} from '../canvas/renderScene';
import { FurnitureCatalogItem, Point, Selection, SelectionItem, Wall, isSelected } from '../types';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, Group, RotateCw, SlidersHorizontal, Trash2, Ungroup, X } from 'lucide-react';
import { formatLength, fromCm, pointToSegment, roundToGrid, toCm } from '../utils/units';

interface CanvasViewProps {
  canvasRefExternal: React.RefObject<HTMLCanvasElement | null>;
  onOpenInspector?: () => void;
}

type DragMode =
  | { type: 'none' }
  | { type: 'pan'; startX: number; startY: number; camX: number; camY: number }
  | { type: 'marquee'; start: Point; current: Point; additive: boolean }
  | { type: 'wall-draw'; start: Point; current: Point; movedEnough: boolean }
  | { type: 'room-draw'; start: Point; current: Point; movedEnough: boolean }
  | { type: 'measure-draw'; start: Point; current: Point; movedEnough: boolean }
  | { type: 'move-group'; lastWorld: Point; historySaved: boolean }
  | { type: 'rotate-furniture'; id: string; cx: number; cy: number; historySaved: boolean }
  | {
      type: 'resize-rect';
      kind: 'furniture' | 'flyingStar';
      id: string;
      cx: number;
      cy: number;
      rotation: number;
      origRatio: number;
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
  const lenInputRef = useRef<HTMLInputElement>(null);
  const wInputRef = useRef<HTMLInputElement>(null);

  const [cursorWorld, setCursorWorld] = useState<Point>({ x: 0, y: 0 });
  const [snapPoint, setSnapPoint] = useState<Point | null>(null);
  const [hoveredWallId, setHoveredWallId] = useState<string | null>(null);
  const [hoverOpening, setHoverOpening] = useState<{
    wall: Wall;
    t: number;
    width: number;
    type: 'door' | 'double-door' | 'sliding-door' | 'window';
  } | null>(null);
  const [previewTick, setPreviewTick] = useState(0);
  const [size, setSize] = useState({ width: 800, height: 600 });

  // Tap-to-open popup modal state for Wall / Room / Measure (works identically on desktop & mobile)
  const [drawModal, setDrawModal] = useState<
    | { kind: 'wall' | 'measure'; start: Point }
    | { kind: 'room'; start: Point }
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
  const camera = usePlanStore((s) => s.camera);
  const gridSize = usePlanStore((s) => s.gridSize);
  const snapToGrid = usePlanStore((s) => s.snapToGrid);
  const snapToPoints = usePlanStore((s) => s.snapToPoints);
  const orthoMode = usePlanStore((s) => s.orthoMode);
  const showDimensions = usePlanStore((s) => s.showDimensions);
  const showUnderlay = usePlanStore((s) => s.showUnderlay);
  const defaultWallThickness = usePlanStore((s) => s.defaultWallThickness);
  const defaultOpeningType = usePlanStore((s) => s.defaultOpeningType);

  const setCamera = usePlanStore((s) => s.setCamera);
  const setSelection = usePlanStore((s) => s.setSelection);
  const selectSingle = usePlanStore((s) => s.selectSingle);
  const toggleSelection = usePlanStore((s) => s.toggleSelection);
  const setTool = usePlanStore((s) => s.setTool);
  const pushHistory = usePlanStore((s) => s.pushHistory);
  const addWall = usePlanStore((s) => s.addWall);
  const addRoomWalls = usePlanStore((s) => s.addRoomWalls);
  const addOpening = usePlanStore((s) => s.addOpening);
  const addMeasure = usePlanStore((s) => s.addMeasure);
  const addLabel = usePlanStore((s) => s.addLabel);
  const addFurnitureFromCatalog = usePlanStore((s) => s.addFurnitureFromCatalog);
  const updateWall = usePlanStore((s) => s.updateWall);
  const updateOpening = usePlanStore((s) => s.updateOpening);
  const updateFurniture = usePlanStore((s) => s.updateFurniture);
  const moveSelected = usePlanStore((s) => s.moveSelected);
  const updateCompass = usePlanStore((s) => s.updateCompass);
  const updateFlyingStar = usePlanStore((s) => s.updateFlyingStar);
  const rotateFurniture = usePlanStore((s) => s.rotateFurniture);
  const duplicateSelected = usePlanStore((s) => s.duplicateSelected);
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
    setPreviewTick((t) => t + 1);
  };

  const openDrawModal = (kind: 'wall' | 'room' | 'measure', start: Point) => {
    const unit = project.unit;
    const fmt = (cm: number) => String(Number(fromCm(cm, unit).toFixed(unit === 'm' ? 2 : 1)));
    setModalThick(fmt(defaultWallThickness));
    if (kind === 'room') {
      setModalW(fmt(400));
      setModalH(fmt(500));
    } else {
      setModalLen(fmt(300));
      setModalAngle('0');
    }
    setDrawModal({ kind, start });
    setTimeout(() => {
      if (kind === 'room') {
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
      dragRef.current.type === 'measure-draw'
    ) {
      cancelActiveDraw();
    }
  }, [tool]);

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

      if (e.code === 'Space') {
        spaceDownRef.current = true;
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
        usePlanStore.getState().deleteSelected();
        return;
      }
      if (e.key.toLowerCase() === 'r') {
        const sel = usePlanStore.getState().selection;
        if (sel.length === 1 && sel[0].kind === 'furniture') {
          usePlanStore.getState().rotateFurniture(sel[0].id, e.shiftKey ? -45 : 90);
        }
        return;
      }
      if (e.key.toLowerCase() === 'v') setTool('select');
      if (e.key.toLowerCase() === 'w') setTool('wall');
      if (e.key.toLowerCase() === 'd') setTool('door');
      if (e.key.toLowerCase() === 'm') setTool('measure');
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceDownRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [setSelection, setTool]);

  const computeSnappedPoint = (raw: Point, anchor?: Point | null): { pt: Point; snapped: Point | null } => {
    let x = raw.x;
    let y = raw.y;
    let snapped: Point | null = null;

    if (snapToPoints) {
      const tol = 18 / camera.zoom;
      let bestDist = tol;
      for (const w of activeFloor.walls) {
        for (const ep of [
          { x: w.x1, y: w.y1 },
          { x: w.x2, y: w.y2 },
        ]) {
          const d = Math.hypot(ep.x - x, ep.y - y);
          if (d < bestDist) {
            bestDist = d;
            x = ep.x;
            y = ep.y;
            snapped = { x, y };
          }
        }
      }
    }

    if (!snapped && snapToGrid) {
      x = roundToGrid(x, gridSize);
      y = roundToGrid(y, gridSize);
    }

    if (anchor && orthoMode && !snapped) {
      const dx = Math.abs(x - anchor.x);
      const dy = Math.abs(y - anchor.y);
      if (dx > dy) y = anchor.y;
      else x = anchor.x;
    }

    return { pt: { x, y }, snapped };
  };

  const submitDrawModal = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!drawModal) return;
    const unit = project.unit;
    if (drawModal.kind === 'room') {
      const wVal = Number(modalW.replace(',', '.').trim());
      const hVal = Number(modalH.replace(',', '.').trim());
      const tVal = Number(modalThick.replace(',', '.').trim());
      if (!Number.isFinite(wVal) || wVal <= 0 || !Number.isFinite(hVal) || hVal <= 0) return;
      const wCm = toCm(wVal, unit);
      const hCm = toCm(hVal, unit);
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
      gridSize,
      previewWall:
        drag.type === 'wall-draw'
          ? { x1: drag.start.x, y1: drag.start.y, x2: drag.current.x, y2: drag.current.y, thickness: defaultWallThickness }
          : null,
      previewRoom:
        drag.type === 'room-draw'
          ? { x1: drag.start.x, y1: drag.start.y, x2: drag.current.x, y2: drag.current.y }
          : null,
      previewMeasure:
        drag.type === 'measure-draw'
          ? { x1: drag.start.x, y1: drag.start.y, x2: drag.current.x, y2: drag.current.y }
          : null,
      marqueeRect:
        drag.type === 'marquee'
          ? { x1: drag.start.x, y1: drag.start.y, x2: drag.current.x, y2: drag.current.y }
          : null,
      hoverOpening,
      snapPoint,
      hoveredWallId,
    });
  }, [
    size,
    camera,
    project,
    activeFloor,
    underlayFloor,
    selection,
    showDimensions,
    gridSize,
    defaultWallThickness,
    hoverOpening,
    snapPoint,
    hoveredWallId,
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
      if (Math.hypot(currentDrag.current.x - currentDrag.start.x, currentDrag.current.y - currentDrag.start.y) >= 5) {
        addMeasure({ x1: currentDrag.start.x, y1: currentDrag.start.y, x2: currentDrag.current.x, y2: currentDrag.current.y });
      }
      cancelActiveDraw();
      return;
    }

    if (tool === 'wall') {
      const { pt } = computeSnappedPoint(raw);
      openDrawModal('wall', pt);
      return;
    }
    if (tool === 'room') {
      const { pt } = computeSnappedPoint(raw);
      openDrawModal('room', pt);
      return;
    }
    if (tool === 'measure') {
      const { pt } = computeSnappedPoint(raw);
      openDrawModal('measure', pt);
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
      const txt = window.prompt('Nhập tên phòng / ghi chú:', 'PHÒNG MỚI');
      if (txt && txt.trim()) {
        const { pt } = computeSnappedPoint(raw);
        addLabel({ x: pt.x, y: pt.y, text: txt.trim(), fontSize: 22 });
        setTool('select');
      }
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
      if (!isSelected(selection, item.kind, item.id)) {
        selectSingle(item, true);
      }
      if (canGroupMove) {
        const snappedRaw = snapToGrid ? { x: roundToGrid(raw.x, gridSize), y: roundToGrid(raw.y, gridSize) } : raw;
        dragRef.current = { type: 'move-group', lastWorld: snappedRaw, historySaved: false };
      }
    };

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

          // 4 corner scale handles
          const corners = getCornerHandleWorld(obj.x, obj.y, w, h, obj.rotation, 4 / camera.zoom);
          for (const cp of corners) {
            if (Math.hypot(raw.x - cp.x, raw.y - cp.y) <= handleTol) {
              dragRef.current = {
                type: 'resize-rect',
                kind,
                id: obj.id,
                cx: obj.x,
                cy: obj.y,
                rotation: obj.rotation,
                origRatio: w / Math.max(1, h),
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

    // 4. La Kinh compass centers
    for (let i = activeFloor.compasses.length - 1; i >= 0; i--) {
      const c = activeFloor.compasses[i];
      if (!c.locked && Math.hypot(raw.x - c.x, raw.y - c.y) <= 24 / camera.zoom) {
        handleItemClick({ kind: 'compass', id: c.id }, true);
        return;
      }
    }

    // 5. Flying Stars center drag
    for (let i = activeFloor.flyingStars.length - 1; i >= 0; i--) {
      const fs = activeFloor.flyingStars[i];
      if (!fs.locked && Math.hypot(raw.x - fs.x, raw.y - fs.y) <= 24 / camera.zoom) {
        handleItemClick({ kind: 'flyingStar', id: fs.id }, true);
        return;
      }
    }

    // 6. Text labels
    for (let i = activeFloor.labels.length - 1; i >= 0; i--) {
      const l = activeFloor.labels[i];
      if (Math.abs(raw.x - l.x) < 70 && Math.abs(raw.y - l.y) < 22) {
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

    // 10. Measures
    for (let i = activeFloor.measures.length - 1; i >= 0; i--) {
      const m = activeFloor.measures[i];
      const res = pointToSegment(raw.x, raw.y, m.x1, m.y1, m.x2, m.y2);
      if (res.distance <= tol) {
        handleItemClick({ kind: 'measure', id: m.id }, true);
        return;
      }
    }

    // 11. Clicking inside a FlyingStar border
    for (let i = activeFloor.flyingStars.length - 1; i >= 0; i--) {
      const fs = activeFloor.flyingStars[i];
      if (!fs.locked && hitTestRotatedRect(raw, fs.x, fs.y, fs.width, fs.height, fs.rotation)) {
        handleItemClick({ kind: 'flyingStar', id: fs.id }, true);
        return;
      }
    }

    // Empty canvas -> Marquee Box Selection!
    dragRef.current = { type: 'marquee', start: raw, current: raw, additive: isShift };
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
    if (drag.type === 'wall-draw' || drag.type === 'measure-draw') {
      const { pt, snapped } = computeSnappedPoint(raw, drag.start);
      drag.current = pt;
      if (Math.hypot(pt.x - drag.start.x, pt.y - drag.start.y) >= 15) drag.movedEnough = true;
      setSnapPoint(snapped);
      setCursorWorld(pt);
      setPreviewTick((t) => t + 1);
      return;
    }
    if (drag.type === 'room-draw') {
      const { pt, snapped } = computeSnappedPoint(raw);
      drag.current = pt;
      if (Math.hypot(pt.x - drag.start.x, pt.y - drag.start.y) >= 15) drag.movedEnough = true;
      setSnapPoint(snapped);
      setCursorWorld(pt);
      setPreviewTick((t) => t + 1);
      return;
    }
    if (drag.type === 'move-group') {
      const snappedRaw = snapToGrid ? { x: roundToGrid(raw.x, gridSize), y: roundToGrid(raw.y, gridSize) } : raw;
      const dx = snappedRaw.x - drag.lastWorld.x;
      const dy = snappedRaw.y - drag.lastWorld.y;
      if (dx !== 0 || dy !== 0) {
        if (!drag.historySaved) {
          pushHistory();
          drag.historySaved = true;
        }
        moveSelected(dx, dy, false);
        drag.lastWorld = snappedRaw;
      }
      setCursorWorld(snappedRaw);
      return;
    }
    if (drag.type === 'resize-rect') {
      if (!drag.historySaved) {
        pushHistory();
        drag.historySaved = true;
      }
      // Convert pointer into object's local rotated coordinates
      const dx = raw.x - drag.cx;
      const dy = raw.y - drag.cy;
      const rad = (-drag.rotation * Math.PI) / 180;
      const lx = Math.abs(dx * Math.cos(rad) - dy * Math.sin(rad));
      const ly = Math.abs(dx * Math.sin(rad) + dy * Math.cos(rad));
      let newW = Math.max(20, Math.round(lx * 2));
      let newH = Math.max(20, Math.round(ly * 2));
      if (e.shiftKey) {
        newH = Math.max(20, Math.round(newW / drag.origRatio));
      }
      if (drag.kind === 'furniture') updateFurniture(drag.id, { width: newW, depth: newH }, false);
      else updateFlyingStar(drag.id, { width: newW, height: newH }, false);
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
      if (tool === 'wall' || tool === 'room' || tool === 'measure') {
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

    if (drag.type === 'marquee') {
      const minX = Math.min(drag.start.x, drag.current.x);
      const maxX = Math.max(drag.start.x, drag.current.x);
      const minY = Math.min(drag.start.y, drag.current.y);
      const maxY = Math.max(drag.start.y, drag.current.y);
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
      cancelActiveDraw();
      return;
    }
    if (drag.type === 'room-draw' && drag.movedEnough) {
      addRoomWalls(drag.start.x, drag.start.y, drag.current.x, drag.current.y, defaultWallThickness);
      cancelActiveDraw();
      return;
    }
    if (drag.type === 'measure-draw' && drag.movedEnough) {
      addMeasure({ x1: drag.start.x, y1: drag.start.y, x2: drag.current.x, y2: drag.current.y });
      cancelActiveDraw();
      return;
    }
    if (drag.type === 'wall-draw' || drag.type === 'room-draw' || drag.type === 'measure-draw') return;

    dragRef.current = { type: 'none' };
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
    const rawJson = e.dataTransfer.getData('application/floorplan-item');
    if (!rawJson) return;
    try {
      const item = JSON.parse(rawJson) as FurnitureCatalogItem;
      const { pt } = computeSnappedPoint(getPointerWorld(e));
      addFurnitureFromCatalog(item, pt.x, pt.y);
      setTool('select');
    } catch {
      // ignore invalid payload
    }
  };

  const cursorClass =
    tool === 'pan'
      ? 'cursor-grab active:cursor-grabbing'
      : tool === 'wall' || tool === 'room' || tool === 'measure' || tool === 'door' || tool === 'window'
        ? 'cursor-crosshair'
        : tool === 'label'
          ? 'cursor-text'
          : 'cursor-default';

  return (
    <div ref={containerRef} onDragOver={(e) => e.preventDefault()} onDrop={onDrop} className={`relative flex-1 h-full overflow-hidden bg-slate-950 ${cursorClass}`}>
      <canvas
        ref={canvasRefExternal}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        onContextMenu={(e) => e.preventDefault()}
        className="block w-full h-full touch-none"
      />

      {/* Tap-to-draw Popup Modal (works identically on Desktop & Mobile) */}
      {drawModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          onClick={cancelActiveDraw}
        >
          <form
            onSubmit={submitDrawModal}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-slate-900 border border-sky-400/50 shadow-2xl p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-sky-300">
                {drawModal.kind === 'room'
                  ? 'Tạo phòng 4 cạnh'
                  : drawModal.kind === 'wall'
                    ? 'Vẽ tường mới'
                    : 'Thêm đường đo'}
              </h3>
              <button
                type="button"
                onClick={cancelActiveDraw}
                className="p-1 rounded-md text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X size={16} />
              </button>
            </div>

            {drawModal.kind === 'room' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Rộng ({project.unit})
                    </label>
                    <input
                      ref={wInputRef}
                      type="text"
                      inputMode="decimal"
                      value={modalW}
                      onChange={(e) => setModalW(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 focus:border-sky-400 rounded-lg px-3 py-2 text-sm font-mono text-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Dài ({project.unit})
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={modalH}
                      onChange={(e) => setModalH(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 focus:border-sky-400 rounded-lg px-3 py-2 text-sm font-mono text-white outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Độ dày tường ({project.unit})
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={modalThick}
                    onChange={(e) => setModalThick(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 focus:border-sky-400 rounded-lg px-3 py-2 text-sm font-mono text-white outline-none"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Chiều dài ({project.unit})
                  </label>
                  <input
                    ref={lenInputRef}
                    type="text"
                    inputMode="decimal"
                    value={modalLen}
                    onChange={(e) => setModalLen(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 focus:border-sky-400 rounded-lg px-3 py-2 text-sm font-mono text-white outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1.5">
                    Hướng vẽ
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { deg: '0', label: 'Phải', icon: <ArrowRight size={15} /> },
                      { deg: '90', label: 'Dưới', icon: <ArrowDown size={15} /> },
                      { deg: '180', label: 'Trái', icon: <ArrowLeft size={15} /> },
                      { deg: '270', label: 'Trên', icon: <ArrowUp size={15} /> },
                    ].map((dir) => (
                      <button
                        key={dir.deg}
                        type="button"
                        onClick={() => setModalAngle(dir.deg)}
                        className={`flex flex-col items-center justify-center py-2 rounded-lg border text-[10px] font-medium transition ${
                          modalAngle === dir.deg
                            ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                            : 'bg-slate-950 border-slate-700 text-slate-400 hover:bg-slate-800'
                        }`}
                      >
                        {dir.icon}
                        <span className="mt-0.5">{dir.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className={`grid ${drawModal.kind === 'wall' ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5`}>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Góc (°)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={modalAngle}
                      onChange={(e) => setModalAngle(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 focus:border-sky-400 rounded-lg px-3 py-2 text-sm font-mono text-white outline-none"
                    />
                  </div>
                  {drawModal.kind === 'wall' && (
                    <div>
                      <label className="block text-[11px] font-medium text-slate-400 mb-1">
                        Độ dày ({project.unit})
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={modalThick}
                        onChange={(e) => setModalThick(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 focus:border-sky-400 rounded-lg px-3 py-2 text-sm font-mono text-white outline-none"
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
                className="flex-1 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-xs font-bold text-slate-950"
              >
                {drawModal.kind === 'room' ? 'Tạo phòng' : drawModal.kind === 'wall' ? 'Vẽ tường' : 'Tạo đường đo'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile / Tablet floating quick action bar when objects are selected */}
      {selection.length > 0 && (
        <div className="lg:hidden absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-full bg-slate-900/95 border border-sky-400/50 px-2 py-1.5 shadow-xl backdrop-blur z-20">
          {selection.length === 1 && selection[0].kind === 'furniture' && (
            <button
              onClick={() => rotateFurniture(selection[0].id, 90)}
              className="p-2 rounded-full text-slate-200 hover:bg-slate-800 active:bg-slate-700"
              title="Xoay 90°"
            >
              <RotateCw size={16} />
            </button>
          )}
          {selection.length > 1 && (
            <>
              <button
                onClick={groupSelected}
                className="p-2 rounded-full text-indigo-300 hover:bg-indigo-500/20"
                title="Nhóm"
              >
                <Group size={16} />
              </button>
              <button
                onClick={ungroupSelected}
                className="p-2 rounded-full text-slate-300 hover:bg-slate-800"
                title="Bỏ nhóm"
              >
                <Ungroup size={16} />
              </button>
            </>
          )}
          <button
            onClick={duplicateSelected}
            className="p-2 rounded-full text-slate-200 hover:bg-slate-800 active:bg-slate-700"
            title="Nhân đôi"
          >
            <Copy size={16} />
          </button>
          {onOpenInspector && (
            <button
              onClick={onOpenInspector}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-sky-500/20 text-sky-300 text-xs font-semibold"
              title="Chỉnh thông số"
            >
              <SlidersHorizontal size={14} />
              <span>Sửa</span>
            </button>
          )}
          <button
            onClick={deleteSelected}
            className="p-2 rounded-full text-rose-400 hover:bg-rose-500/20"
            title="Xóa"
          >
            <Trash2 size={16} />
          </button>
        </div>
      )}

      {/* Desktop status HUD */}
      <div className="hidden lg:flex pointer-events-none absolute bottom-3 left-3 items-center gap-3 rounded-lg bg-slate-900/90 border border-slate-700/70 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur">
        <span className="font-mono">
          X: <strong className="text-sky-400">{formatLength(cursorWorld.x, project.unit)}</strong>
        </span>
        <span className="font-mono">
          Y: <strong className="text-sky-400">{formatLength(cursorWorld.y, project.unit)}</strong>
        </span>
        <span className="text-slate-600">|</span>
        <span>Zoom: {Math.round(camera.zoom * 100)}%</span>
        {selection.length > 0 && (
          <>
            <span className="text-slate-600">|</span>
            <span className="text-sky-300 font-semibold">Đã chọn: {selection.length}</span>
          </>
        )}
        <span className="text-slate-600">|</span>
        <span className="text-slate-400">
          Ctrl+G Nhóm • Ctrl+Shift+G Bỏ nhóm • Kéo góc để Scale • Kéo chấm tròn để Xoay
        </span>
      </div>
    </div>
  );
};
