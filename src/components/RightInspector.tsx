import React, { useEffect, useRef, useState } from 'react';
import {
  BoxSelect,
  Check,
  ChevronDown,
  Copy,
  Download,
  Focus,
  FlipHorizontal,
  FlipVertical,
  Group,
  Image as ImageIcon,
  LayoutTemplate,
  Lock,
  Minus,
  Monitor,
  Moon,
  Plus,
  RotateCw,
  Save,
  Scan,
  Shapes,
  Shrink,
  Sun,
  Trash2,
  Ungroup,
  Unlock,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { PlanRenderStyle, ThemeMode, usePlanStore } from '../store/usePlanStore';
import { dist, formatLength, fromCm, toCm } from '../utils/units';
import { normalizeAngle } from '../data/fengshui';
import { computeAngleDeg, getAreaZoneBBox } from '../utils/geometry';
import { OpeningType, SectionItem, WallFillStyle } from '../types';
import { renderScene } from '../canvas/renderScene';
import { SmartNumberInput } from './SmartNumberInput';
import { AlignPathfinderPanel } from './AlignPathfinderPanel';
import { FillPanel } from './FillPanel';
import { AppearancePanel } from './AppearancePanel';

const WallStyleIcon: React.FC<{ styleId: WallFillStyle }> = ({ styleId }) => {
  if (styleId === 'solid') {
  return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <rect x="2" y="2" width="12" height="12" rx="2" fill="currentColor" stroke="currentColor" strokeWidth="1.2" />
      </svg>
    );
  }
  if (styleId === 'none') {
  return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <rect x="2" y="2" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.3" />
      </svg>
    );
  }
  if (styleId === 'cross') {
  return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <defs>
          <clipPath id="wc-cross">
            <rect x="2" y="2" width="12" height="12" rx="2" />
          </clipPath>
        </defs>
        <g clipPath="url(#wc-cross)" stroke="currentColor" strokeWidth="1.1">
          <path d="M0 6L6 0M0 11L11 0M0 16L16 0M5 16L16 5M10 16L16 10" />
          <path d="M10 0L16 6M5 0L16 11M0 0L16 16M0 5L11 16M0 10L6 16" />
        </g>
        <rect x="2" y="2" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.3" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <defs>
        <clipPath id="wc-hatch">
          <rect x="2" y="2" width="12" height="12" rx="2" />
        </clipPath>
      </defs>
      <g clipPath="url(#wc-hatch)" stroke="currentColor" strokeWidth="1.2">
        <path d="M0 6L6 0M0 11L11 0M0 16L16 0M5 16L16 5M10 16L16 10" />
      </g>
      <rect x="2" y="2" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
};

const WALL_STYLE_OPTIONS: { id: WallFillStyle; label: string }[] = [
  { id: 'hatch', label: 'Sọc chéo' },
  { id: 'solid', label: 'Tô đặc' },
  { id: 'cross', label: 'Đan chéo' },
  { id: 'none', label: 'Rỗng' },
];

interface RightInspectorProps {
  drawer?: boolean;
  canvasRef?: React.RefObject<HTMLCanvasElement | null>;
}

export const RightInspector: React.FC<RightInspectorProps> = ({ drawer = false, canvasRef }) => {
  const project = usePlanStore((s) => s.project);
  const selection = usePlanStore((s) => s.selection);
  const camera = usePlanStore((s) => s.camera);
  const setCamera = usePlanStore((s) => s.setCamera);
  const updateWall = usePlanStore((s) => s.updateWall);
  const deleteWall = usePlanStore((s) => s.deleteWall);
  const updateOpening = usePlanStore((s) => s.updateOpening);
  const deleteOpening = usePlanStore((s) => s.deleteOpening);
  const updateFurniture = usePlanStore((s) => s.updateFurniture);
  const rotateFurniture = usePlanStore((s) => s.rotateFurniture);
  const deleteFurniture = usePlanStore((s) => s.deleteFurniture);
  const updateLabel = usePlanStore((s) => s.updateLabel);
  const deleteLabel = usePlanStore((s) => s.deleteLabel);
  const deleteMeasure = usePlanStore((s) => s.deleteMeasure);
  const updateAngleMeasure = usePlanStore((s) => s.updateAngleMeasure);
  const deleteAngleMeasure = usePlanStore((s) => s.deleteAngleMeasure);
  const updateAreaZone = usePlanStore((s) => s.updateAreaZone);
  const setAreaZoneDimensions = usePlanStore((s) => s.setAreaZoneDimensions);
  const setAreaEdgeLength = usePlanStore((s) => s.setAreaEdgeLength);
  const convertEllipseToPolygon = usePlanStore((s) => s.convertEllipseToPolygon);
  const addAreaVertex = usePlanStore((s) => s.addAreaVertex);
  const removeSelectedAreaVertices = usePlanStore((s) => s.removeSelectedAreaVertices);
  const deleteAreaZone = usePlanStore((s) => s.deleteAreaZone);
  const updateSection = usePlanStore((s) => s.updateSection);
  const deleteSection = usePlanStore((s) => s.deleteSection);
  const resizeSectionToFit = usePlanStore((s) => s.resizeSectionToFit);
  const updateImage = usePlanStore((s) => s.updateImage);
  const deleteImage = usePlanStore((s) => s.deleteImage);
  const themeMode = usePlanStore((s) => s.themeMode);
  const setThemeMode = usePlanStore((s) => s.setThemeMode);
  const renderStyle = usePlanStore((s) => s.renderStyle);
  const setRenderStyle = usePlanStore((s) => s.setRenderStyle);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [styleMenuOpen, setStyleMenuOpen] = useState(false);
  const [openingTypeMenuOpen, setOpeningTypeMenuOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const tool = usePlanStore((s) => s.tool);
  const defaultWallThickness = usePlanStore((s) => s.defaultWallThickness);
  const defaultWallFillStyle = usePlanStore((s) => s.defaultWallFillStyle);
  const defaultWallColor = usePlanStore((s) => s.defaultWallColor);
  const setDefaultWallThickness = usePlanStore((s) => s.setDefaultWallThickness);
  const setDefaultWallFillStyle = usePlanStore((s) => s.setDefaultWallFillStyle);
  const setDefaultWallColor = usePlanStore((s) => s.setDefaultWallColor);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);
  const styleMenuRef = useRef<HTMLDivElement | null>(null);
  const openingTypeMenuRef = useRef<HTMLDivElement | null>(null);
  const showDimensions = usePlanStore((s) => s.showDimensions);
  const setAreaEditMode = usePlanStore((s) => s.setAreaEditMode);
  const selectedAreaVertices = usePlanStore((s) => s.selectedAreaVertices);
  const [showAreaEdges, setShowAreaEdges] = useState(false);
  const groupSelected = usePlanStore((s) => s.groupSelected);
  const ungroupSelected = usePlanStore((s) => s.ungroupSelected);
  const updateSelectedWallsStyle = usePlanStore((s) => s.updateSelectedWallsStyle);
  const updateAllWallsStyle = usePlanStore((s) => s.updateAllWallsStyle);
  const duplicateSelected = usePlanStore((s) => s.duplicateSelected);
  const deleteSelected = usePlanStore((s) => s.deleteSelected);
  const setBackground = usePlanStore((s) => s.setBackground);

  const unit = project.unit;
  const floor = project.floors.find((f) => f.id === project.activeFloorId) || project.floors[0];
  const precision = unit === 'm' ? 2 : 1;

  const single = selection.length === 1 ? selection[0] : null;
  const selectedWall = single?.kind === 'wall' ? floor.walls.find((w) => w.id === single.id) : null;
  const selectedOpening = single?.kind === 'opening' ? floor.openings.find((o) => o.id === single.id) : null;
  const selectedFurniture = single?.kind === 'furniture' ? floor.furniture.find((f) => f.id === single.id) : null;
  const selectedLabel = single?.kind === 'label' ? floor.labels.find((l) => l.id === single.id) : null;
  const selectedMeasure = single?.kind === 'measure' ? floor.measures.find((m) => m.id === single.id) : null;
  const selectedAngle = single?.kind === 'angleMeasure' ? (floor.angleMeasures || []).find((a) => a.id === single.id) : null;
  const selectedArea = single?.kind === 'area' ? (floor.areas || []).find((ar) => ar.id === single.id) : null;
  const selectedSection = single?.kind === 'section' ? (floor.sections || []).find((sec) => sec.id === single.id) : null;
  const selectedImage = single?.kind === 'image' ? (floor.images || []).find((im) => im.id === single.id) : null;

  const hasGroupInSelection = selection.some((sel) => {
    if (sel.kind === 'wall') return Boolean(floor.walls.find((x) => x.id === sel.id)?.groupId);
    if (sel.kind === 'furniture') return Boolean(floor.furniture.find((x) => x.id === sel.id)?.groupId);
    if (sel.kind === 'label') return Boolean(floor.labels.find((x) => x.id === sel.id)?.groupId);
    if (sel.kind === 'measure') return Boolean(floor.measures.find((x) => x.id === sel.id)?.groupId);
    if (sel.kind === 'angleMeasure') return Boolean((floor.angleMeasures || []).find((x) => x.id === sel.id)?.groupId);
    if (sel.kind === 'area') return Boolean((floor.areas || []).find((x) => x.id === sel.id)?.groupId);
    if (sel.kind === 'compass') return Boolean(floor.compasses.find((x) => x.id === sel.id)?.groupId);
    if (sel.kind === 'flyingStar') return Boolean(floor.flyingStars.find((x) => x.id === sel.id)?.groupId);
    return false;
  });

  const setWallLength = (newLenCm: number) => {
    if (!selectedWall || newLenCm < 1) return;
    const dx = selectedWall.x2 - selectedWall.x1;
    const dy = selectedWall.y2 - selectedWall.y1;
    const cur = Math.hypot(dx, dy);
    if (cur < 1e-4) return;
    const scale = newLenCm / cur;
    updateWall(
      selectedWall.id,
      {
        x2: Math.round((selectedWall.x1 + dx * scale) * 10) / 10,
        y2: Math.round((selectedWall.y1 + dy * scale) * 10) / 10,
      },
      true
    );
  };

  useEffect(() => {
    if (!themeMenuOpen && !styleMenuOpen && !openingTypeMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
      }
      if (styleMenuRef.current && !styleMenuRef.current.contains(e.target as Node)) {
        setStyleMenuOpen(false);
      }
      if (openingTypeMenuRef.current && !openingTypeMenuRef.current.contains(e.target as Node)) {
        setOpeningTypeMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [themeMenuOpen, styleMenuOpen, openingTypeMenuOpen]);

  const handleExportSectionPng = (sec: SectionItem) => {
    const maxDim = 2800;
    const baseScale = 3;
    const scale = Math.min(baseScale, maxDim / Math.max(sec.width, sec.height, 1));
    const outW = Math.max(100, Math.round(sec.width * scale));
    const outH = Math.max(100, Math.round(sec.height * scale));
    const off = document.createElement('canvas');
    off.width = outW;
    off.height = outH;
    const ctx = off.getContext('2d');
    if (!ctx) return;
    renderScene(ctx, {
      width: outW,
      height: outH,
      dpr: 1,
      camera: { x: sec.x + sec.width / 2, y: sec.y + sec.height / 2, zoom: scale },
      unit,
      floor,
      selection: [],
      showDimensions,
      hideSections: true,
    });
    const url = off.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sec.name.replace(/[^a-zA-Z0-9À-ỹ_-]+/g, '_') || 'vung-chon'}.png`;
    a.click();
  };

  const handleZoomToSection = (sec: SectionItem) => {
    const canvas = canvasRef?.current;
    const viewW = canvas ? canvas.clientWidth : 900;
    const viewH = canvas ? canvas.clientHeight : 600;
    const pad = 1.18;
    const zoom = Math.max(0.15, Math.min(4, Math.min(viewW / (sec.width * pad), viewH / (sec.height * pad))));
    setCamera({ x: sec.x + sec.width / 2, y: sec.y + sec.height / 2, zoom });
  };

  return (
    <aside className={`${drawer ? 'w-full' : 'w-full border-l border-[#3f3f3f]'} shrink-0 bg-[#2c2c2c] flex flex-col h-full overflow-y-auto`}>
      {!drawer && (
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-[#3f3f3f] shrink-0">
          <div className="flex items-center gap-0.5 bg-[#242424] rounded-lg p-0.5 border border-[#3a3a3a]">
            <button
              onClick={() => setCamera({ zoom: Math.max(0.12, camera.zoom / 1.2) })}
              className="p-1 rounded-md text-[#a8a8a8] hover:text-white hover:bg-[#383838]"
              title="Thu nhỏ"
            >
              <ZoomOut size={13} />
            </button>
            <button
              onClick={() => setCamera({ zoom: 0.62, x: 250, y: 600 })}
              className="px-1.5 py-0.5 text-[11.5px] font-mono text-[#d4d4d4] hover:text-white"
              title="Về trung tâm"
            >
              {Math.round(camera.zoom * 100)}%
            </button>
            <button
              onClick={() => setCamera({ zoom: Math.min(4, camera.zoom * 1.2) })}
              className="p-1 rounded-md text-[#a8a8a8] hover:text-white hover:bg-[#383838]"
              title="Phóng to"
            >
              <ZoomIn size={13} />
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            {/* Drawing Render Style Dropdown (AutoCAD vs Realistic 2D) */}
            <div ref={styleMenuRef} className="relative">
              <button
                onClick={() => {
                  setStyleMenuOpen((v) => !v);
                  setThemeMenuOpen(false);
                }}
                className={`flex items-center justify-center w-8 h-7 rounded-lg border transition ${
                  renderStyle === 'realistic'
                    ? 'bg-[#e8e8e8] border-[#e8e8e8] text-[#181818]'
                    : 'bg-[#383838] hover:bg-[#464646] border-[#4a4a4a] text-[#e8eaed]'
                }`}
                title="Phong cách hiển thị bản vẽ (AutoCAD / Thực tế 2D)"
              >
                <LayoutTemplate size={14} />
              </button>

              {styleMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-48 rounded-xl bg-[#242424] border border-[#444444] p-1 shadow-2xl z-50">
                  {(
                    [
                      { id: 'autocad', label: 'AutoCAD 2D', desc: 'Kỹ thuật, nét mảnh' },
                      { id: 'realistic', label: 'Thực tế 2D', desc: 'Màu gỗ, đá, bóng đổ' },
                    ] as { id: PlanRenderStyle; label: string; desc: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => {
                        setRenderStyle(opt.id);
                        setStyleMenuOpen(false);
                      }}
                      className="w-full flex items-start gap-2 px-2 py-1.5 rounded-lg text-left hover:bg-[#383838] transition"
                    >
                      <span className="w-3.5 h-4 flex items-center justify-center shrink-0 mt-0.5 text-[#e8eaed]">
                        {renderStyle === opt.id ? <Check size={13} strokeWidth={2.5} /> : null}
                      </span>
                      <span className="flex flex-col min-w-0">
                        <span className="text-[12.5px] font-medium text-[#e8eaed] leading-tight">
                          {opt.label}
                        </span>
                        <span className="text-[10.5px] text-[#9a9a9a] leading-tight mt-0.5">
                          {opt.desc}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div ref={themeMenuRef} className="relative">
              <button
                onClick={() => {
                  setThemeMenuOpen((v) => !v);
                  setStyleMenuOpen(false);
                }}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#383838] hover:bg-[#464646] border border-[#4a4a4a] text-[#e8eaed] text-[12px] font-medium transition"
                title="Đổi giao diện (Light / Dark / System)"
              >
                {themeMode === 'light' ? (
                  <Sun size={13} />
                ) : themeMode === 'dark' ? (
                  <Moon size={13} />
                ) : (
                  <Monitor size={13} />
                )}
                <span>{themeMode === 'light' ? 'Light' : themeMode === 'dark' ? 'Dark' : 'System'}</span>
              </button>

              {themeMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-40 rounded-xl bg-[#242424] border border-[#444444] p-1 shadow-2xl z-50">
                  {(
                    [
                      { id: 'light', label: 'Light' },
                      { id: 'dark', label: 'Dark' },
                      { id: 'system', label: 'System theme' },
                    ] as { id: ThemeMode; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => {
                        setThemeMode(opt.id);
                        setThemeMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[12.5px] text-[#e8eaed] hover:bg-[#383838] transition text-left"
                    >
                      <span className="w-3.5 flex items-center justify-center shrink-0">
                        {themeMode === opt.id ? <Check size={13} strokeWidth={2.5} /> : null}
                      </span>
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="px-3 pb-3">
      {/* Separate always-visible Align, Pathfinder & Fill sections fixed on top */}
      <AlignPathfinderPanel />
      <AppearancePanel />
      <FillPanel />

      {/* Wall Settings — shown right under Fill ONLY while actively picking wall/room tool before anything is selected */}
      {(tool === 'wall' || tool === 'room') && selection.length === 0 && (
        <div className="py-3 border-b border-[#3f3f3f] space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9a9a9a]">
            Thiết lập tường
          </div>
          <div>
            <div className="text-[11px] text-[#8a8a8a] mb-1">Độ dày ({unit})</div>
            <div className="grid grid-cols-4 gap-1">
              {[5, 10, 15, 20].map((t) => (
                <button
                  key={t}
                  onClick={() => setDefaultWallThickness(t)}
                  className={`py-1 rounded-md text-[11.5px] font-mono transition ${
                    defaultWallThickness === t
                      ? 'bg-[#e8e8e8] text-[#181818] font-semibold'
                      : 'bg-[#383838] text-[#c4c4c4] hover:bg-[#444]'
                  }`}
                >
                  {formatLength(t, unit).replace(` ${unit}`, '')}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {(
              [
                { id: 'hatch', label: 'Sọc chéo' },
                { id: 'solid', label: 'Tô đặc' },
                { id: 'cross', label: 'Đan chéo' },
                { id: 'none', label: 'Rỗng' },
              ] as { id: WallFillStyle; label: string }[]
            ).map((st) => (
              <button
                key={st.id}
                onClick={() => {
                  setDefaultWallFillStyle(st.id);
                  if (selection.some((s) => s.kind === 'wall')) {
                    updateSelectedWallsStyle({ fillStyle: st.id });
                  }
                }}
                className={`py-1 rounded-md text-[11.5px] transition ${
                  defaultWallFillStyle === st.id
                    ? 'bg-[#e8e8e8] text-[#181818] font-semibold'
                    : 'bg-[#383838] text-[#c4c4c4] hover:bg-[#444]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-[#8a8a8a]">Màu tô</span>
            <input
              type="color"
              value={defaultWallColor}
              onChange={(e) => {
                setDefaultWallColor(e.target.value);
                if (selection.some((s) => s.kind === 'wall')) {
                  updateSelectedWallsStyle({ color: e.target.value });
                }
              }}
              className="w-6 h-5 rounded border border-[#4a4a4a] bg-transparent cursor-pointer"
            />
          </div>
        </div>
      )}

      <div className="pt-3">
        {selection.length > 0 && (
          <div className="text-[13px] font-semibold text-[#f0f0f0] mb-2">
            Thuộc tính
          </div>
        )}

        {/* Multi-selection panel with bulk wall thickness, style & Group */}
        {selection.length > 1 && (() => {
          const selectedWalls = floor.walls.filter((w) => selection.some((s) => s.kind === 'wall' && s.id === w.id));
          const activeBulkStyle = selectedWalls[0]?.fillStyle || 'hatch';
          const activeBulkThickness = selectedWalls[0]?.thickness ?? 10;
          const hasMixedThickness = selectedWalls.some((w) => Math.abs(w.thickness - activeBulkThickness) > 0.01);
  return (
            <div className="space-y-3 py-1">
              {/* Header row matching Single Wall & Area Zone */}
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#f0f0f0]">
                  Đang chọn {selection.length} đối tượng
                </span>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    onClick={duplicateSelected}
                    className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-white hover:bg-[#383838] transition"
                    title="Nhân đôi (Ctrl+D)"
                  >
                    <Copy size={13} />
                  </button>
                  <button
                    onClick={deleteSelected}
                    className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-[#f08080] hover:bg-[#3e2929] transition"
                    title="Xóa (Del)"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              {/* Bulk wall thickness & style when multiple walls selected */}
              {selectedWalls.length >= 2 && (
                <>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[#b8b8b8]">Độ dày ({unit})</span>
                      {hasMixedThickness && (
                        <span className="text-[10.5px] text-[#8a8a8a]">nhiều giá trị</span>
                      )}
                    </div>
                    <div className="flex items-center h-7 bg-[#383838] rounded-md px-2 gap-1.5 focus-within:ring-1 focus-within:ring-[#5a8dee]">
                      <span className="text-[11px] font-medium text-[#8e8e8e] select-none shrink-0">T</span>
                      <SmartNumberInput
                        value={fromCm(activeBulkThickness, unit)}
                        min={fromCm(1, unit)}
                        precision={precision}
                        onCommit={(v) => updateSelectedWallsStyle({ thickness: Math.max(1, toCm(v, unit)) })}
                        className="w-full min-w-0 bg-transparent text-[12px] font-mono text-[#f0f0f0] outline-none"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-[#b8b8b8]">Kiểu thể hiện ({selectedWalls.length})</span>
                    <div className="grid grid-cols-4 gap-1 bg-[#242424] rounded-md p-0.5">
                      {WALL_STYLE_OPTIONS.map((st) => (
                        <button
                          key={st.id}
                          onClick={() => updateSelectedWallsStyle({ fillStyle: st.id })}
                          className={`h-7 flex items-center justify-center rounded-[5px] transition ${
                            activeBulkStyle === st.id
                              ? 'bg-[#4a4a4a] text-white'
                              : 'text-[#a8a8a8] hover:text-white hover:bg-[#323232]'
                          }`}
                          title={st.label}
                        >
                          <WallStyleIcon styleId={st.id} />
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                <button
                  onClick={groupSelected}
                  className="h-7 flex items-center justify-center gap-1.5 rounded-md bg-[#383838] hover:bg-[#444444] text-[12px] text-[#e0e0e0] transition"
                  title="Nhóm các đối tượng đã chọn (Ctrl+G)"
                >
                  <Group size={12} /> Nhóm
                </button>
                <button
                  onClick={ungroupSelected}
                  disabled={!hasGroupInSelection}
                  className="h-7 flex items-center justify-center gap-1.5 rounded-md bg-[#383838] hover:bg-[#444444] disabled:opacity-35 text-[12px] text-[#e0e0e0] transition"
                  title="Bỏ nhóm (Ctrl+Shift+G)"
                >
                  <Ungroup size={12} /> Bỏ nhóm
                </button>
              </div>
            </div>
          );
        })()}

        {/* Single Wall */}
        {selectedWall && (
          <div className="space-y-3 py-1">
            {/* Header row matching Area & Figma style */}
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[#f0f0f0]">Tường</span>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  onClick={duplicateSelected}
                  className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-white hover:bg-[#383838] transition"
                  title="Nhân đôi (Ctrl+D)"
                >
                  <Copy size={13} />
                </button>
                <button
                  onClick={() => deleteWall(selectedWall.id)}
                  className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-[#f08080] hover:bg-[#3e2929] transition"
                  title="Xóa tường"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>

            {/* Length & Thickness on the same row (Figma pill inputs) */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-[#b8b8b8]">Kích thước ({unit})</span>
              <div className="flex items-center gap-1.5">
                <div
                  className="flex-1 min-w-0 flex items-center h-7 bg-[#383838] rounded-md px-2 gap-1.5 focus-within:ring-1 focus-within:ring-[#5a8dee]"
                  title="Chiều dài"
                >
                  <span className="text-[11px] font-medium text-[#8e8e8e] select-none shrink-0">L</span>
                  <SmartNumberInput
                    value={fromCm(dist(selectedWall.x1, selectedWall.y1, selectedWall.x2, selectedWall.y2), unit)}
                    min={fromCm(1, unit)}
                    precision={precision}
                    onCommit={(v) => setWallLength(toCm(v, unit))}
                    className="w-full min-w-0 bg-transparent text-[12px] font-mono text-[#f0f0f0] outline-none"
                  />
                </div>
                <div
                  className="flex-1 min-w-0 flex items-center h-7 bg-[#383838] rounded-md px-2 gap-1.5 focus-within:ring-1 focus-within:ring-[#5a8dee]"
                  title="Độ dày"
                >
                  <span className="text-[11px] font-medium text-[#8e8e8e] select-none shrink-0">T</span>
                  <SmartNumberInput
                    value={fromCm(selectedWall.thickness, unit)}
                    min={fromCm(1, unit)}
                    precision={precision}
                    onCommit={(v) => updateWall(selectedWall.id, { thickness: Math.max(1, toCm(v, unit)) }, true)}
                    className="w-full min-w-0 bg-transparent text-[12px] font-mono text-[#f0f0f0] outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Wall fill style icons on a single row */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-[#b8b8b8]">Kiểu thể hiện</span>
              <div className="grid grid-cols-4 gap-1 bg-[#242424] rounded-md p-0.5">
                {WALL_STYLE_OPTIONS.map((st) => (
                  <button
                    key={st.id}
                    onClick={() => updateWall(selectedWall.id, { fillStyle: st.id }, true)}
                    className={`h-7 flex items-center justify-center rounded-[5px] transition ${
                      (selectedWall.fillStyle || 'hatch') === st.id
                        ? 'bg-[#4a4a4a] text-white'
                        : 'text-[#a8a8a8] hover:text-white hover:bg-[#323232]'
                    }`}
                    title={st.label}
                  >
                    <WallStyleIcon styleId={st.id} />
                  </button>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="pt-0.5">
              <button
                onClick={() =>
                  updateAllWallsStyle({
                    fillStyle: selectedWall.fillStyle || 'hatch',
                    color: selectedWall.color || '#2c3540',
                  })
                }
                className="w-full h-7 rounded-md bg-[#383838] hover:bg-[#444444] text-[12px] text-[#e0e0e0] transition"
                title="Áp dụng kiểu & màu này cho tất cả tường trên tầng hiện tại"
              >
                Áp dụng cho tất cả tường
              </button>
            </div>
          </div>
        )}

        {/* Single Opening */}
        {selectedOpening && (
          <div className="space-y-3 py-1">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[#f0f0f0]">Cửa</span>
              <button
                onClick={() => deleteOpening(selectedOpening.id)}
                className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-[#f08080] hover:bg-[#3e2929] transition"
                title="Xóa cửa"
              >
                <Trash2 size={13} />
              </button>
            </div>

            {/* Loại cửa + Đổi bản lề / Mở ngược inline */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-[#b8b8b8]">Loại cửa</span>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0" ref={openingTypeMenuRef}>
                  <button
                    type="button"
                    onClick={() => setOpeningTypeMenuOpen((o) => !o)}
                    className="w-full h-7 bg-[#383838] hover:bg-[#444444] rounded-md px-2 text-[12px] text-[#f0f0f0] flex items-center justify-between gap-1 outline-none ring-1 ring-transparent focus:ring-[#5a8dee] transition"
                  >
                    <span className="truncate">
                      {selectedOpening.type === 'door'
                        ? 'Cửa đi 1 cánh'
                        : selectedOpening.type === 'double-door'
                          ? 'Cửa đi 2 cánh'
                          : selectedOpening.type === 'sliding-door'
                            ? 'Cửa lùa'
                            : 'Cửa sổ'}
                    </span>
                    <ChevronDown size={13} className="text-[#9e9e9e] shrink-0" />
                  </button>
                  {openingTypeMenuOpen && (
                    <div className="absolute left-0 right-0 mt-1 rounded-xl bg-[#242424] border border-[#444444] p-1 shadow-2xl z-50 space-y-0.5">
                      {(
                        [
                          { id: 'door', label: 'Cửa đi 1 cánh' },
                          { id: 'double-door', label: 'Cửa đi 2 cánh' },
                          { id: 'sliding-door', label: 'Cửa lùa' },
                          { id: 'window', label: 'Cửa sổ' },
                        ] as { id: OpeningType; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            updateOpening(selectedOpening.id, { type: opt.id }, true);
                            setOpeningTypeMenuOpen(false);
                          }}
                          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[12px] text-[#e8eaed] hover:bg-[#383838] transition text-left"
                        >
                          <span className="w-3.5 flex items-center justify-center shrink-0">
                            {selectedOpening.type === opt.id ? <Check size={12} strokeWidth={2.5} /> : null}
                          </span>
                          <span className="truncate">{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {selectedOpening.type === 'door' && (
                  <button
                    onClick={() => updateOpening(selectedOpening.id, { flipH: !selectedOpening.flipH }, true)}
                    className="w-7 h-7 flex items-center justify-center rounded-md bg-[#383838] hover:bg-[#444444] text-[#d4d4d4] hover:text-white shrink-0 transition"
                    title="Đổi bản lề"
                  >
                    <FlipHorizontal size={13} />
                  </button>
                )}
                {selectedOpening.type !== 'window' && selectedOpening.type !== 'sliding-door' && (
                  <button
                    onClick={() => updateOpening(selectedOpening.id, { flipV: !selectedOpening.flipV }, true)}
                    className="w-7 h-7 flex items-center justify-center rounded-md bg-[#383838] hover:bg-[#444444] text-[#d4d4d4] hover:text-white shrink-0 transition"
                    title="Mở ngược"
                  >
                    <FlipVertical size={13} />
                  </button>
                )}
              </div>
            </div>

            {(() => {
              const hostWall = floor.walls.find((w) => w.id === selectedOpening.wallId);
              const wallLen = hostWall ? Math.max(1, dist(hostWall.x1, hostWall.y1, hostWall.x2, hostWall.y2)) : 0;
              const halfW = selectedOpening.width / 2;
              const distStart = hostWall ? Math.max(0, selectedOpening.t * wallLen - halfW) : 0;
              const distEnd = hostWall ? Math.max(0, (1 - selectedOpening.t) * wallLen - halfW) : 0;
              const minT = hostWall ? Math.min(0.49, halfW / wallLen) : 0.02;
              const maxT = hostWall ? Math.max(0.51, 1 - halfW / wallLen) : 0.98;
              return (
                <>
                  {/* Chiều rộng + Cách đầu + Cách đuôi cùng 1 hàng */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-[#b8b8b8]">Kích thước &amp; vị trí ({unit})</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      <div
                        className="min-w-0 flex items-center h-7 bg-[#383838] rounded-md px-1.5 gap-1 focus-within:ring-1 focus-within:ring-[#5a8dee]"
                        title="Chiều rộng cửa"
                      >
                        <span className="text-[10.5px] font-medium text-[#8e8e8e] select-none shrink-0">R</span>
                        <SmartNumberInput
                          value={fromCm(selectedOpening.width, unit)}
                          min={fromCm(5, unit)}
                          precision={precision}
                          onCommit={(v) => updateOpening(selectedOpening.id, { width: Math.max(5, toCm(v, unit)) }, true)}
                          className="w-full min-w-0 bg-transparent text-[11.5px] font-mono text-[#f0f0f0] outline-none"
                        />
                      </div>
                      <div
                        className="min-w-0 flex items-center h-7 bg-[#383838] rounded-md px-1.5 gap-1 focus-within:ring-1 focus-within:ring-[#5a8dee]"
                        title="Cách đầu tường"
                      >
                        <span className="text-[10.5px] font-medium text-[#8e8e8e] select-none shrink-0">Đ</span>
                        <SmartNumberInput
                          value={fromCm(distStart, unit)}
                          min={0}
                          precision={precision}
                          onCommit={(v) => {
                            if (!hostWall) return;
                            const targetT = (toCm(v, unit) + halfW) / wallLen;
                            updateOpening(selectedOpening.id, { t: Math.max(0.02, Math.min(0.98, targetT)) }, true);
                          }}
                          className="w-full min-w-0 bg-transparent text-[11.5px] font-mono text-[#f0f0f0] outline-none"
                        />
                      </div>
                      <div
                        className="min-w-0 flex items-center h-7 bg-[#383838] rounded-md px-1.5 gap-1 focus-within:ring-1 focus-within:ring-[#5a8dee]"
                        title="Cách cuối (đuôi) tường"
                      >
                        <span className="text-[10.5px] font-medium text-[#8e8e8e] select-none shrink-0">C</span>
                        <SmartNumberInput
                          value={fromCm(distEnd, unit)}
                          min={0}
                          precision={precision}
                          onCommit={(v) => {
                            if (!hostWall) return;
                            const targetT = 1 - (toCm(v, unit) + halfW) / wallLen;
                            updateOpening(selectedOpening.id, { t: Math.max(0.02, Math.min(0.98, targetT)) }, true);
                          }}
                          className="w-full min-w-0 bg-transparent text-[11.5px] font-mono text-[#f0f0f0] outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {hostWall && (
                    <div className="grid grid-cols-3 gap-1">
                      <button
                        onClick={() => updateOpening(selectedOpening.id, { t: minT }, true)}
                        className="h-7 rounded-md bg-[#383838] hover:bg-[#444444] text-[11.5px] text-[#e0e0e0] transition"
                      >
                        Sát trái
                      </button>
                      <button
                        onClick={() => updateOpening(selectedOpening.id, { t: 0.5 }, true)}
                        className="h-7 rounded-md bg-[#e8e8e8] text-[#181818] hover:bg-white text-[11.5px] font-semibold transition"
                      >
                        Giữa tường
                      </button>
                      <button
                        onClick={() => updateOpening(selectedOpening.id, { t: maxT }, true)}
                        className="h-7 rounded-md bg-[#383838] hover:bg-[#444444] text-[11.5px] text-[#e0e0e0] transition"
                      >
                        Sát phải
                      </button>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )}

        {/* Single Furniture */}
        {selectedFurniture && (
          <div className="space-y-3 py-1">
            {/* Header row matching Wall / Area / Section style */}
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[#f0f0f0] truncate">
                {selectedFurniture.name}
              </span>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  onClick={duplicateSelected}
                  className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-white hover:bg-[#383838] transition"
                  title="Nhân đôi (Ctrl+D)"
                >
                  <Copy size={13} />
                </button>
                <button
                  onClick={() => deleteFurniture(selectedFurniture.id)}
                  className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-[#f08080] hover:bg-[#3e2929] transition"
                  title="Xóa"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>

            {/* Name input */}
            <input
              type="text"
              value={selectedFurniture.name}
              onChange={(e) => updateFurniture(selectedFurniture.id, { name: e.target.value })}
              placeholder="Tên đồ nội thất"
              className="w-full h-7 bg-[#383838] rounded-md px-2.5 text-[12px] text-[#f0f0f0] outline-none ring-1 ring-transparent focus:ring-[#5a8dee]"
            />

            {/* Dimensions row (W / D pills) */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-[#b8b8b8]">Kích thước ({unit})</span>
              <div className="flex items-center gap-1.5">
                <div
                  className="flex-1 min-w-0 flex items-center h-7 bg-[#383838] rounded-md px-2 gap-1.5 focus-within:ring-1 focus-within:ring-[#5a8dee]"
                  title="Chiều rộng"
                >
                  <span className="text-[11px] font-medium text-[#8e8e8e] select-none shrink-0">W</span>
                  <SmartNumberInput
                    value={fromCm(selectedFurniture.width, unit)}
                    min={fromCm(1, unit)}
                    precision={precision}
                    onCommit={(v) => updateFurniture(selectedFurniture.id, { width: Math.max(1, toCm(v, unit)) }, true)}
                    className="w-full min-w-0 bg-transparent text-[12px] font-mono text-[#f0f0f0] outline-none"
                  />
                </div>
                <div
                  className="flex-1 min-w-0 flex items-center h-7 bg-[#383838] rounded-md px-2 gap-1.5 focus-within:ring-1 focus-within:ring-[#5a8dee]"
                  title="Chiều sâu"
                >
                  <span className="text-[11px] font-medium text-[#8e8e8e] select-none shrink-0">D</span>
                  <SmartNumberInput
                    value={fromCm(selectedFurniture.depth, unit)}
                    min={fromCm(1, unit)}
                    precision={precision}
                    onCommit={(v) => updateFurniture(selectedFurniture.id, { depth: Math.max(1, toCm(v, unit)) }, true)}
                    className="w-full min-w-0 bg-transparent text-[12px] font-mono text-[#f0f0f0] outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Rotation numeric input + quick rotate 90° button */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-[#b8b8b8]">Góc xoay (°)</span>
              <div className="flex items-center gap-1.5">
                <div
                  className="flex-1 min-w-0 flex items-center h-7 bg-[#383838] rounded-md px-2 gap-1.5 focus-within:ring-1 focus-within:ring-[#5a8dee]"
                  title="Nhập góc xoay (0–359°)"
                >
                  <span className="text-[11px] font-medium text-[#8e8e8e] select-none shrink-0">∠</span>
                  <SmartNumberInput
                    value={selectedFurniture.rotation}
                    precision={0}
                    onCommit={(v) =>
                      updateFurniture(
                        selectedFurniture.id,
                        { rotation: ((Math.round(v) % 360) + 360) % 360 },
                        true
                      )
                    }
                    className="w-full min-w-0 bg-transparent text-[12px] font-mono text-[#f0f0f0] outline-none"
                  />
                  <span className="text-[11px] text-[#8e8e8e] select-none shrink-0">°</span>
                </div>
                <button
                  onClick={() => rotateFurniture(selectedFurniture.id, 90)}
                  className="w-7 h-7 flex items-center justify-center rounded-md bg-[#383838] hover:bg-[#444444] text-[#d4d4d4] hover:text-white shrink-0 transition"
                  title="Xoay 90°"
                >
                  <RotateCw size={13} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Single Label */}
        {selectedLabel && (
          <div className="space-y-2 bg-[#262626] border border-[#3f3f3f] rounded-md p-2">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[#f0f0f0]">Ghi chú</span>
              <div className="flex items-center gap-1">
                <button onClick={duplicateSelected} className="p-1 rounded-md text-[#d4d4d4] hover:bg-[#464646]" title="Nhân đôi (Ctrl+D)">
                  <Copy size={13} />
                </button>
                <button onClick={() => deleteLabel(selectedLabel.id)} className="p-1 rounded-md text-[#f08080] hover:bg-[#5c2626]">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <input
              type="text"
              value={selectedLabel.text}
              onChange={(e) => updateLabel(selectedLabel.id, { text: e.target.value })}
              className="w-full bg-[#383838] border border-[#3f3f3f] rounded-md px-2.5 py-1.5 text-[13px] text-[#e8eaed] outline-none focus:border-[#666666]"
            />
            <div>
              <label className="block text-[12.5px] text-[#9a9a9a] mb-1">Cỡ chữ</label>
              <input
                type="range"
                min={10}
                max={48}
                value={selectedLabel.fontSize}
                onChange={(e) => updateLabel(selectedLabel.id, { fontSize: Number(e.target.value) })}
                className="w-full accent-[#e8e8e8]"
              />
            </div>
          </div>
        )}

        {/* Single Measure */}
        {selectedMeasure && (() => {
          const measureColor = selectedMeasure.color || '#f0f2f5';
  return (
            <div className="space-y-2.5 bg-[#262626] border border-[#3f3f3f] rounded-md p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#f0f0f0]">Đường đo</span>
                <div className="flex items-center gap-1">
                  <button onClick={duplicateSelected} className="p-1 rounded-md text-[#d4d4d4] hover:bg-[#464646]" title="Nhân đôi (Ctrl+D)">
                    <Copy size={14} />
                  </button>
                  <button onClick={() => deleteMeasure(selectedMeasure.id)} className="p-1 rounded-md text-[#f08080] hover:bg-[#5c2626]" title="Xóa đường đo (Del)">
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
              <div className="text-sm font-mono font-bold" style={{ color: measureColor }}>
                {formatLength(dist(selectedMeasure.x1, selectedMeasure.y1, selectedMeasure.x2, selectedMeasure.y2), unit)}
              </div>
            </div>
          );
        })()}

        {/* Single Angle Measure */}
        {selectedAngle && (() => {
          const deg = computeAngleDeg(
            selectedAngle.vx,
            selectedAngle.vy,
            selectedAngle.x1,
            selectedAngle.y1,
            selectedAngle.x2,
            selectedAngle.y2
          );
          const angleColor = selectedAngle.color || '#f0f2f5';
  return (
            <div className="space-y-2.5 bg-[#262626] border border-[#3f3f3f] rounded-md p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#f0f2f5]">Đo góc</span>
                <div className="flex items-center gap-1">
                  <button onClick={duplicateSelected} className="p-1 rounded-md text-[#d4d4d4] hover:bg-[#464646]" title="Nhân đôi">
                    <Copy size={14} />
                  </button>
                  <button onClick={() => deleteAngleMeasure(selectedAngle.id)} className="p-1 rounded-md text-[#f08080] hover:bg-[#5c2626]" title="Xóa đo góc (Del)">
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
              <div className="text-sm font-mono font-bold" style={{ color: angleColor }}>{deg.toFixed(1)}°</div>
              <div>
                <div className="flex items-center justify-between text-[12.5px] text-[#9a9a9a] mb-1">
                  <span>Bán kính cung</span>
                  <span className="font-mono">{formatLength(selectedAngle.radius, unit)}</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={300}
                  step={5}
                  value={selectedAngle.radius}
                  onChange={(e) => updateAngleMeasure(selectedAngle.id, { radius: Number(e.target.value) })}
                  className="w-full accent-[#e8e8e8]"
                />
              </div>
            </div>
          );
        })()}

        {/* Single Section (Figma Section frame) */}
        {selectedSection && (
          <div className="space-y-3 py-1">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[#f0f0f0] flex items-center gap-1.5 truncate">
                <BoxSelect size={13} className="text-[#7cc4ff] shrink-0" />
                <span className="truncate">{selectedSection.name}</span>
              </span>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  onClick={() => handleZoomToSection(selectedSection)}
                  className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-white hover:bg-[#383838] transition"
                  title="Xem vùng — Phóng to vừa khít vùng chọn này"
                >
                  <Focus size={13} />
                </button>
                <button
                  onClick={() => resizeSectionToFit(selectedSection.id, 100)}
                  className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-white hover:bg-[#383838] transition"
                  title="Resize to Fit — Tự ôm vừa nội dung bên trong (giữ lề 1m)"
                >
                  <Shrink size={13} />
                </button>
                <button
                  onClick={duplicateSelected}
                  className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-white hover:bg-[#383838] transition"
                  title="Nhân đôi (Ctrl+D)"
                >
                  <Copy size={13} />
                </button>
                <button
                  onClick={() => deleteSection(selectedSection.id)}
                  className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-[#f08080] hover:bg-[#3e2929] transition"
                  title="Xóa vùng chọn"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>

            <input
              type="text"
              value={selectedSection.name}
              onChange={(e) => updateSection(selectedSection.id, { name: e.target.value })}
              placeholder="Tên vùng chọn"
              className="w-full h-7 bg-[#383838] rounded-md px-2.5 text-[12px] text-[#f0f0f0] outline-none ring-1 ring-transparent focus:ring-[#5a8dee]"
            />

            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-[#b8b8b8]">Kích thước ({unit})</span>
              <div className="flex items-center gap-1.5">
                <div className="flex-1 min-w-0 flex items-center h-7 bg-[#383838] rounded-md px-2 gap-1.5 focus-within:ring-1 focus-within:ring-[#5a8dee]">
                  <span className="text-[11px] font-medium text-[#8e8e8e] select-none shrink-0">W</span>
                  <SmartNumberInput
                    value={fromCm(selectedSection.width, unit)}
                    min={fromCm(40, unit)}
                    precision={precision}
                    onCommit={(v) => updateSection(selectedSection.id, { width: Math.max(40, toCm(v, unit)) }, true)}
                    className="w-full min-w-0 bg-transparent text-[12px] font-mono text-[#f0f0f0] outline-none"
                  />
                </div>
                <div className="flex-1 min-w-0 flex items-center h-7 bg-[#383838] rounded-md px-2 gap-1.5 focus-within:ring-1 focus-within:ring-[#5a8dee]">
                  <span className="text-[11px] font-medium text-[#8e8e8e] select-none shrink-0">H</span>
                  <SmartNumberInput
                    value={fromCm(selectedSection.height, unit)}
                    min={fromCm(40, unit)}
                    precision={precision}
                    onCommit={(v) => updateSection(selectedSection.id, { height: Math.max(40, toCm(v, unit)) }, true)}
                    className="w-full min-w-0 bg-transparent text-[12px] font-mono text-[#f0f0f0] outline-none"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Single Image */}
        {selectedImage && (
          <div className="space-y-3 py-1">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[#f0f0f0] flex items-center gap-1.5 truncate">
                <ImageIcon size={13} className="text-[#7cc4ff] shrink-0" />
                <span className="truncate">{selectedImage.name}</span>
              </span>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  onClick={() => updateImage(selectedImage.id, { locked: !selectedImage.locked }, true)}
                  className={`w-6 h-6 flex items-center justify-center rounded-md transition ${
                    selectedImage.locked
                      ? 'bg-[#e8e8e8] text-[#181818]'
                      : 'text-[#b8b8b8] hover:text-white hover:bg-[#383838]'
                  }`}
                  title={selectedImage.locked ? 'Mở khóa ảnh' : 'Khóa vị trí ảnh'}
                >
                  {selectedImage.locked ? <Lock size={12.5} /> : <Unlock size={12.5} />}
                </button>
                <button
                  onClick={() => deleteImage(selectedImage.id)}
                  className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-[#f08080] hover:bg-[#3e2929] transition"
                  title="Xóa ảnh"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>

            <input
              type="text"
              value={selectedImage.name}
              onChange={(e) => updateImage(selectedImage.id, { name: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              placeholder="Tên ảnh"
              className="w-full h-7 bg-[#383838] rounded-md px-2.5 text-[12px] text-[#f0f0f0] outline-none ring-1 ring-transparent focus:ring-[#5a8dee]"
            />

            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-[#b8b8b8]">Kích thước ({unit})</span>
              <div className="flex items-center gap-1.5">
                <div
                  className="flex-1 min-w-0 flex items-center h-7 bg-[#383838] rounded-md px-2 gap-1.5 focus-within:ring-1 focus-within:ring-[#5a8dee]"
                  title="Chiều rộng ảnh"
                >
                  <span className="text-[11px] font-medium text-[#8e8e8e] select-none shrink-0">W</span>
                  <SmartNumberInput
                    value={fromCm(selectedImage.width, unit)}
                    min={fromCm(20, unit)}
                    precision={precision}
                    onCommit={(v) => updateImage(selectedImage.id, { width: Math.max(20, toCm(v, unit)) }, true)}
                    className="w-full min-w-0 bg-transparent text-[12px] font-mono text-[#f0f0f0] outline-none"
                  />
                </div>
                <div
                  className="flex-1 min-w-0 flex items-center h-7 bg-[#383838] rounded-md px-2 gap-1.5 focus-within:ring-1 focus-within:ring-[#5a8dee]"
                  title="Chiều cao ảnh"
                >
                  <span className="text-[11px] font-medium text-[#8e8e8e] select-none shrink-0">H</span>
                  <SmartNumberInput
                    value={fromCm(selectedImage.height, unit)}
                    min={fromCm(20, unit)}
                    precision={precision}
                    onCommit={(v) => updateImage(selectedImage.id, { height: Math.max(20, toCm(v, unit)) }, true)}
                    className="w-full min-w-0 bg-transparent text-[12px] font-mono text-[#f0f0f0] outline-none"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#b8b8b8] mb-1">
                Độ mờ ({Math.round(selectedImage.opacity * 100)}%)
              </label>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={selectedImage.opacity}
                onChange={(e) => updateImage(selectedImage.id, { opacity: Number(e.target.value) })}
                className="w-full accent-[#e8e8e8]"
              />
            </div>
          </div>
        )}

        {/* Single Area Zone */}
        {selectedArea && (() => {
          const bbox = getAreaZoneBBox(selectedArea);
          const bboxW = Math.max(0, bbox.maxX - bbox.minX);
          const bboxH = Math.max(0, bbox.maxY - bbox.minY);
          const canEditEdges = selectedArea.shape !== 'ellipse' && selectedArea.points.length <= 12;
  return (
            <div className="space-y-3 py-1">
              {/* Header row matching Figma section title */}
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#f0f0f0] flex items-center gap-1.5 truncate">
                  <Shapes size={13} className="text-[#b8b8b8] shrink-0" />
                  <span className="truncate">{selectedArea.name}</span>
                </span>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    onClick={duplicateSelected}
                    className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-white hover:bg-[#383838] transition"
                    title="Nhân đôi (Ctrl+D)"
                  >
                    <Copy size={13} />
                  </button>
                  <button
                    onClick={() => deleteAreaZone(selectedArea.id)}
                    className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-[#f08080] hover:bg-[#3e2929] transition"
                    title="Xóa vùng"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              {/* Name input */}
              <input
                type="text"
                value={selectedArea.name}
                onChange={(e) => updateAreaZone(selectedArea.id, { name: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
                placeholder="Tên vùng diện tích"
                className="w-full h-7 bg-[#383838] rounded-md px-2.5 text-[12px] text-[#f0f0f0] outline-none ring-1 ring-transparent focus:ring-[#5a8dee]"
              />

              {/* Dimensions row (Figma W / H + independent edges toggle icon) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#b8b8b8]">Kích thước ({unit})</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {/* Width pill */}
                  <div className="flex-1 min-w-0 flex items-center h-7 bg-[#383838] rounded-md px-2 gap-1.5 focus-within:ring-1 focus-within:ring-[#5a8dee]">
                    <span className="text-[11px] font-medium text-[#8e8e8e] select-none shrink-0">W</span>
                    <SmartNumberInput
                      value={fromCm(bboxW, unit)}
                      min={fromCm(10, unit)}
                      precision={precision}
                      onCommit={(v) => setAreaZoneDimensions(selectedArea.id, toCm(v, unit), undefined)}
                      className="w-full min-w-0 bg-transparent text-[12px] font-mono text-[#f0f0f0] outline-none"
                    />
                  </div>
                  {/* Height pill */}
                  <div className="flex-1 min-w-0 flex items-center h-7 bg-[#383838] rounded-md px-2 gap-1.5 focus-within:ring-1 focus-within:ring-[#5a8dee]">
                    <span className="text-[11px] font-medium text-[#8e8e8e] select-none shrink-0">H</span>
                    <SmartNumberInput
                      value={fromCm(bboxH, unit)}
                      min={fromCm(10, unit)}
                      precision={precision}
                      onCommit={(v) => setAreaZoneDimensions(selectedArea.id, undefined, toCm(v, unit))}
                      className="w-full min-w-0 bg-transparent text-[12px] font-mono text-[#f0f0f0] outline-none"
                    />
                  </div>
                  {/* Individual edges toggle icon (Figma independent corner radius style) */}
                  <button
                    disabled={!canEditEdges}
                    onClick={() => setShowAreaEdges((prev) => !prev)}
                    className={`w-7 h-7 flex items-center justify-center rounded-md shrink-0 transition disabled:opacity-30 ${
                      showAreaEdges && canEditEdges
                        ? 'bg-[#384457] text-[#7cc4ff]'
                        : 'text-[#b8b8b8] hover:text-white hover:bg-[#383838]'
                    }`}
                    title={
                      canEditEdges
                        ? 'Chỉnh độ dài từng cạnh'
                        : selectedArea.shape === 'ellipse'
                          ? 'Chuyển thành đa giác để chỉnh từng cạnh'
                          : 'Hỗ trợ tối đa 12 cạnh'
                    }
                  >
                    <Scan size={14} />
                  </button>
                </div>

                {/* Expanded individual edge lengths (2-column Figma grid) */}
                {showAreaEdges && canEditEdges && (
                  <div className="grid grid-cols-2 gap-1.5 pt-1 pr-8">
                    {selectedArea.points.map((p, i) => {
                      const next = selectedArea.points[(i + 1) % selectedArea.points.length];
                      const lenCm = dist(p.x, p.y, next.x, next.y);
  return (
                        <div
                          key={i}
                          className="flex items-center h-7 bg-[#383838] rounded-md px-2 gap-1.5 focus-within:ring-1 focus-within:ring-[#5a8dee]"
                        >
                          <span className="text-[11px] font-medium text-[#8e8e8e] select-none shrink-0">
                            C{i + 1}
                          </span>
                          <SmartNumberInput
                            value={fromCm(lenCm, unit)}
                            min={fromCm(1, unit)}
                            precision={precision}
                            onCommit={(v) => setAreaEdgeLength(selectedArea.id, i, toCm(v, unit))}
                            className="w-full min-w-0 bg-transparent text-[12px] font-mono text-[#f0f0f0] outline-none"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Compact Vertex Actions */}
              {selectedArea.shape === 'ellipse' ? (
                <button
                  onClick={() => {
                    convertEllipseToPolygon(selectedArea.id, 12);
                    setAreaEditMode('points');
                  }}
                  className="w-full h-7 flex items-center justify-center gap-1.5 rounded-md bg-[#383838] hover:bg-[#444444] text-[12px] text-[#e0e0e0] transition"
                  title="Chuyển Elip thành đa giác 12 điểm để thêm/bớt/uốn điểm tự do"
                >
                  <Plus size={12} /> Chuyển thành đa giác
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => {
                      const p0 = selectedArea.points[0];
                      const p1 = selectedArea.points[1];
                      addAreaVertex(selectedArea.id, 0, { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 });
                      setAreaEditMode('points');
                    }}
                    className="h-7 flex items-center justify-center gap-1 rounded-md bg-[#383838] hover:bg-[#444444] text-[12px] text-[#e0e0e0] transition"
                    title="Thêm điểm mới trên cạnh 1"
                  >
                    <Plus size={12} /> Thêm điểm
                  </button>
                  <button
                    disabled={selectedAreaVertices.length === 0 || selectedArea.points.length <= 3}
                    onClick={() => removeSelectedAreaVertices(selectedArea.id)}
                    className="h-7 flex items-center justify-center gap-1 rounded-md bg-[#383838] hover:bg-[#5c2626] disabled:opacity-35 text-[12px] text-[#e0e0e0] hover:text-[#ffb4b4] transition"
                    title="Xóa các điểm đang chọn (giữ tối thiểu 3 điểm)"
                  >
                    − Xóa điểm
                  </button>
                </div>
              )}
            </div>
          );
        })()}

      </div>

      {/* Background trace image panel */}
      {project.background && (
        <div className="pt-2.5 border-t border-[#3f3f3f] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-[#d4d4d4]">
              Ảnh nền đồ nét
            </span>
            <button onClick={() => setBackground(null)} className="text-[12.5px] text-[#f08080] hover:underline">
              Xóa
            </button>
          </div>
          <div>
            <label className="block text-[12.5px] text-[#9a9a9a] mb-1">
              Độ mờ ({Math.round(project.background.opacity * 100)}%)
            </label>
            <input
              type="range"
              min={0.05}
              max={0.9}
              step={0.05}
              value={project.background.opacity}
              onChange={(e) => setBackground({ ...project.background!, opacity: Number(e.target.value) })}
              className="w-full accent-[#e8e8e8]"
            />
          </div>
        </div>
      )}
      {/* Always-visible Figma-style Export section pinned at the very bottom */}
      <div className="mt-2 pt-2.5 border-t border-[#3f3f3f]">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-semibold text-[#f0f0f0]">Export</span>
          <button
            type="button"
            onClick={() => setExportOpen((o) => !o)}
            className="w-6 h-6 rounded-md flex items-center justify-center text-[#9a9a9a] hover:text-[#f0f0f0] hover:bg-[#383838] transition"
            title={exportOpen ? 'Thu gọn Export' : 'Mở tùy chọn Export'}
          >
            {exportOpen ? <Minus size={14} /> : <Plus size={14} />}
          </button>
        </div>

        {exportOpen && (
          <div className="mt-2 space-y-1.5">
            <button
              type="button"
              onClick={() => {
                const canvas = canvasRef?.current;
                if (!canvas) return;
                const url = canvas.toDataURL('image/png');
                const a = document.createElement('a');
                a.href = url;
                a.download = `${project.name.replace(/[^a-zA-Z0-9À-ỹ_-]+/g, '_') || 'mat-bang'}.png`;
                a.click();
              }}
              className="w-full h-8 px-2.5 rounded-md bg-[#383838] hover:bg-[#444444] text-[#f0f0f0] text-[12.5px] font-medium flex items-center justify-between transition"
            >
              <span className="flex items-center gap-2">
                <Download size={14} />
                Xuất ảnh mặt bằng
              </span>
              <span className="text-[11px] font-mono text-[#a8a8a8]">PNG</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${project.name.replace(/[^a-zA-Z0-9À-ỹ_-]+/g, '_') || 'mat-bang'}.json`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="w-full h-8 px-2.5 rounded-md bg-[#383838] hover:bg-[#444444] text-[#f0f0f0] text-[12.5px] font-medium flex items-center justify-between transition"
            >
              <span className="flex items-center gap-2">
                <Save size={14} />
                Lưu file dự án
              </span>
              <span className="text-[11px] font-mono text-[#a8a8a8]">JSON</span>
            </button>

            {selectedSection && (
              <button
                type="button"
                onClick={() => handleExportSectionPng(selectedSection)}
                className="w-full h-8 px-2.5 rounded-md bg-[#383838] hover:bg-[#444444] text-[#f0f0f0] text-[12.5px] font-medium flex items-center justify-between transition"
              >
                <span className="flex items-center gap-2 truncate">
                  <BoxSelect size={14} className="shrink-0" />
                  <span className="truncate">Vùng: {selectedSection.name}</span>
                </span>
                <span className="text-[11px] font-mono text-[#a8a8a8] shrink-0">PNG</span>
              </button>
            )}
          </div>
        )}
      </div>
      </div>
    </aside>
  );
};
