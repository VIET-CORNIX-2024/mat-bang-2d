import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  Grid3X3,
  ImagePlus,
  Layers,
  Magnet,
  MoreHorizontal,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  Undo2,
  AppWindow,
  BoxSelect,
  Circle,
  Compass,
  DoorOpen,
  Hand,
  MousePointer2,
  PenLine,
  Ruler,
  Shapes,
  Square,
  Type,
} from 'lucide-react';
import { usePlanStore } from '../store/usePlanStore';
import { CATEGORY_LABELS, FURNITURE_CATALOG } from '../data/catalog';
import {
  FurnitureCategory,
  FurnitureCatalogItem,
  OsnapMode,
  ProjectData,
  Tool,
  Unit,
  WallFillStyle,
} from '../types';
import { formatLength } from '../utils/units';
import { LayersPanel } from './LayersPanel';

const OSNAP_ITEMS: { mode: OsnapMode; symbol: string; label: string }[] = [
  { mode: 'endpoint', symbol: '□', label: 'Endpoint' },
  { mode: 'midpoint', symbol: '△', label: 'Midpoint' },
  { mode: 'center', symbol: '○', label: 'Center' },
  { mode: 'quadrant', symbol: '◇', label: 'Quadrant' },
  { mode: 'intersection', symbol: '×', label: 'Intersection' },
  { mode: 'perpendicular', symbol: '∟', label: 'Perpendicular' },
  { mode: 'nearest', symbol: '⋈', label: 'Nearest' },
];

interface LeftSidebarProps {
  canvasRef?: React.RefObject<HTMLCanvasElement | null>;
  mode?: 'sidebar' | 'tools-only' | 'catalog-only';
  onActionDone?: () => void;
}

const MOBILE_TOOLS: { id: Tool; label: string; icon: React.ReactNode }[] = [
  { id: 'select', label: 'Chọn / Kéo', icon: <MousePointer2 size={15} /> },
  { id: 'room', label: 'Vẽ phòng', icon: <Square size={15} /> },
  { id: 'wall', label: 'Vẽ tường', icon: <PenLine size={15} /> },
  { id: 'section', label: 'Vùng chọn', icon: <BoxSelect size={15} /> },
  { id: 'area', label: 'Diện tích', icon: <Shapes size={15} /> },
  { id: 'door', label: 'Cửa đi', icon: <DoorOpen size={15} /> },
  { id: 'window', label: 'Cửa sổ', icon: <AppWindow size={15} /> },
  { id: 'measure', label: 'Đo', icon: <Ruler size={15} /> },
  { id: 'label', label: 'Ghi chú', icon: <Type size={15} /> },
  { id: 'pan', label: 'Kéo vùng', icon: <Hand size={15} /> },
];

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  canvasRef,
  mode = 'sidebar',
  onActionDone,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [editingFloorId, setEditingFloorId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [activeCat, setActiveCat] = useState<FurnitureCategory | 'all'>('all');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const adjustRef = useRef<HTMLDivElement>(null);

  const project = usePlanStore((s) => s.project);
  const pastCount = usePlanStore((s) => s.past.length);
  const futureCount = usePlanStore((s) => s.future.length);
  const tool = usePlanStore((s) => s.tool);
  const camera = usePlanStore((s) => s.camera);
  const gridSize = usePlanStore((s) => s.gridSize);
  const osnapModes = usePlanStore((s) => s.osnapModes);
  const snapToGrid = usePlanStore((s) => s.snapToGrid);
  const snapToPoints = usePlanStore((s) => s.snapToPoints);
  const orthoMode = usePlanStore((s) => s.orthoMode);
  const showDimensions = usePlanStore((s) => s.showDimensions);
  const showUnderlay = usePlanStore((s) => s.showUnderlay);
  const defaultWallThickness = usePlanStore((s) => s.defaultWallThickness);
  const defaultWallFillStyle = usePlanStore((s) => s.defaultWallFillStyle);
  const defaultWallColor = usePlanStore((s) => s.defaultWallColor);
  const selection = usePlanStore((s) => s.selection);

  const setProjectName = usePlanStore((s) => s.setProjectName);
  const setUnit = usePlanStore((s) => s.setUnit);
  const undo = usePlanStore((s) => s.undo);
  const redo = usePlanStore((s) => s.redo);
  const setTool = usePlanStore((s) => s.setTool);
  const setAreaShape = usePlanStore((s) => s.setAreaShape);
  const setActiveFloor = usePlanStore((s) => s.setActiveFloor);
  const addFloor = usePlanStore((s) => s.addFloor);
  const duplicateFloor = usePlanStore((s) => s.duplicateFloor);
  const renameFloor = usePlanStore((s) => s.renameFloor);
  const deleteFloor = usePlanStore((s) => s.deleteFloor);
  const setDefaultWallThickness = usePlanStore((s) => s.setDefaultWallThickness);
  const setDefaultWallFillStyle = usePlanStore((s) => s.setDefaultWallFillStyle);
  const setDefaultWallColor = usePlanStore((s) => s.setDefaultWallColor);
  const updateSelectedWallsStyle = usePlanStore((s) => s.updateSelectedWallsStyle);
  const toggleSnapToGrid = usePlanStore((s) => s.toggleSnapToGrid);
  const toggleSnapToPoints = usePlanStore((s) => s.toggleSnapToPoints);
  const toggleOsnapMode = usePlanStore((s) => s.toggleOsnapMode);
  const setGridSize = usePlanStore((s) => s.setGridSize);
  const toggleOrthoMode = usePlanStore((s) => s.toggleOrthoMode);
  const toggleDimensions = usePlanStore((s) => s.toggleDimensions);
  const toggleUnderlay = usePlanStore((s) => s.toggleUnderlay);
  const setBackground = usePlanStore((s) => s.setBackground);
  const loadProject = usePlanStore((s) => s.loadProject);
  const resetSample = usePlanStore((s) => s.resetSample);
  const resetBlank = usePlanStore((s) => s.resetBlank);
  const addFurnitureFromCatalog = usePlanStore((s) => s.addFurnitureFromCatalog);

  const unit = project.unit;
  const activeFloor =
    project.floors.find((f) => f.id === project.activeFloorId) || project.floors[0];

  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (adjustRef.current && !adjustRef.current.contains(e.target as Node)) {
        setAdjustOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, []);

  const handleSaveJson = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/[^a-zA-Z0-9À-ỹ_-]+/g, '_') || 'mat-bang'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMenuOpen(false);
  };

  const handleLoadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as ProjectData;
        if (parsed && Array.isArray(parsed.floors) && parsed.floors.length > 0) {
          loadProject(parsed);
        } else {
          alert('File JSON không đúng định dạng bản vẽ.');
        }
      } catch {
        alert('Không thể đọc file JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
    setMenuOpen(false);
  };

  const handleLoadBgImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const aspect = img.height / img.width;
        const widthCm = 1000;
        setBackground({
          dataUrl,
          x: -250,
          y: 0,
          width: widthCm,
          height: Math.round(widthCm * aspect),
          opacity: 0.35,
          visible: true,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
    setMenuOpen(false);
  };

  const handleExportPng = () => {
    const canvas = canvasRef?.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/[^a-zA-Z0-9À-ỹ_-]+/g, '_') || 'mat-bang'}.png`;
    a.click();
    setMenuOpen(false);
  };

  const commitFloorRename = () => {
    if (editingFloorId && editingName.trim()) {
      renameFloor(editingFloorId, editingName.trim());
    }
    setEditingFloorId(null);
  };

  // Mobile drawer modes
  if (mode === 'tools-only') {
    return (
      <div className="p-3 space-y-3 bg-[#2c2c2c]">
        <div className="grid grid-cols-3 gap-1.5">
          {MOBILE_TOOLS.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setTool(t.id);
                onActionDone?.();
              }}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl border text-[15px] font-medium transition ${
                tool === t.id
                  ? 'bg-[#e8e8e8] text-[#181818] border-[#e8e8e8]'
                  : 'bg-[#363636] text-[#e0e0e0] border-[#454545]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
        {tool === 'area' && (
          <div className="flex gap-1.5 pt-2 border-t border-[#3f3f3f]">
            <button
              onClick={() => setAreaShape('rect')}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#383838] text-[#f0f0f0] text-xs"
            >
              <Square size={16} /> Chữ nhật
            </button>
            <button
              onClick={() => setAreaShape('ellipse')}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#383838] text-[#f0f0f0] text-xs"
            >
              <Circle size={16} /> Elip
            </button>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'catalog-only') {
    const filtered =
      activeCat === 'all'
        ? FURNITURE_CATALOG
        : FURNITURE_CATALOG.filter((item) => item.category === activeCat);
    return (
      <div className="p-3 space-y-2.5 bg-[#2c2c2c]">
        <div className="flex flex-wrap gap-1">
          <button
            onClick={() => setActiveCat('all')}
            className={`px-2 py-1 rounded-md text-[15px] font-medium ${
              activeCat === 'all' ? 'bg-[#e8e8e8] text-[#181818]' : 'bg-[#383838] text-[#c4c4c4]'
            }`}
          >
            Tất cả
          </button>
          {(Object.keys(CATEGORY_LABELS) as FurnitureCategory[]).map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCat(cat)}
              className={`px-2 py-1 rounded-md text-[15px] font-medium ${
                activeCat === cat ? 'bg-[#e8e8e8] text-[#181818]' : 'bg-[#383838] text-[#c4c4c4]'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {filtered.map((item: FurnitureCatalogItem) => (
            <button
              key={item.type}
              onClick={() => {
                addFurnitureFromCatalog(item, Math.round(camera.x), Math.round(camera.y));
                setTool('select');
                onActionDone?.();
              }}
              className="flex flex-col items-start p-2.5 rounded-xl bg-[#343434] border border-[#444] text-left"
            >
              <span className="text-xs font-medium text-[#f0f0f0]">{item.name}</span>
              <span className="text-[13.5px] font-mono text-[#999] mt-0.5">
                {formatLength(item.width, unit)} × {formatLength(item.depth, unit)}
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <aside className="w-full shrink-0 bg-[#2c2c2c] border-r border-[#3f3f3f] flex flex-col h-full overflow-hidden">
      {/* Hidden file inputs */}
      <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleLoadJson} />
      <input ref={bgInputRef} type="file" accept="image/*" className="hidden" onChange={handleLoadBgImage} />

      {/* Top: File Name (Figma style) + overflow menu */}
      <div className="px-3 pt-3 pb-2.5 border-b border-[#3f3f3f] space-y-2.5">
        <div className="flex items-center gap-2 relative" ref={menuRef}>
          <div className="w-6 h-6 rounded-lg bg-[#e8e8e8] text-[#181818] flex items-center justify-center shrink-0">
            <Compass size={17} strokeWidth={2.2} />
          </div>
          <input
            type="text"
            value={project.name}
            onChange={(e) => setProjectName(e.target.value)}
            className="flex-1 min-w-0 bg-transparent hover:bg-[#383838] focus:bg-[#383838] rounded-md px-1.5 py-1 text-[15px] font-semibold text-[#f5f5f5] outline-none truncate transition"
            title="Đổi tên bản vẽ"
          />
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="p-1 rounded-md text-[#a8a8a8] hover:text-white hover:bg-[#383838] transition shrink-0"
            title="Tùy chọn file"
          >
            <MoreHorizontal size={16} />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-8 z-50 w-52 rounded-xl bg-[#242424] border border-[#444444] p-1.5 shadow-2xl space-y-0.5 text-[13.5px]">
              <button onClick={handleSaveJson} className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[#e5e5e5] hover:bg-[#383838]">
                <Save size={17} /> Lưu file (.json)
              </button>
              <button onClick={() => fileInputRef.current?.click()} className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[#e5e5e5] hover:bg-[#383838]">
                <FolderOpen size={17} /> Mở file (.json)
              </button>
              <button onClick={handleExportPng} className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[#e5e5e5] hover:bg-[#383838]">
                <Download size={17} /> Xuất ảnh PNG
              </button>
              <button onClick={() => bgInputRef.current?.click()} className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[#e5e5e5] hover:bg-[#383838]">
                <ImagePlus size={17} /> Chèn ảnh nền đồ nét
              </button>
              <div className="my-1 border-t border-[#3a3a3a]" />
              <button
                onClick={() => {
                  undo();
                  setMenuOpen(false);
                }}
                disabled={pastCount === 0}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[#e5e5e5] hover:bg-[#383838] disabled:opacity-35"
              >
                <Undo2 size={16} /> Hoàn tác (Ctrl+Z)
              </button>
              <button
                onClick={() => {
                  redo();
                  setMenuOpen(false);
                }}
                disabled={futureCount === 0}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[#e5e5e5] hover:bg-[#383838] disabled:opacity-35"
              >
                <Redo2 size={16} /> Làm lại (Ctrl+Y)
              </button>
              <div className="my-1 border-t border-[#3a3a3a]" />
              <label className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[#e5e5e5] hover:bg-[#383838] cursor-pointer">
                <span>Hiện kích thước</span>
                <input type="checkbox" checked={showDimensions} onChange={toggleDimensions} className="accent-[#e8e8e8]" />
              </label>
              <label className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[#e5e5e5] hover:bg-[#383838] cursor-pointer">
                <span>Hiện bóng tầng dưới</span>
                <input type="checkbox" checked={showUnderlay} onChange={toggleUnderlay} className="accent-[#e8e8e8]" />
              </label>
              <label className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[#e5e5e5] hover:bg-[#383838] cursor-pointer">
                <span>Khóa góc 90° (Ortho)</span>
                <input type="checkbox" checked={orthoMode} onChange={toggleOrthoMode} className="accent-[#e8e8e8]" />
              </label>
              <label className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[#e5e5e5] hover:bg-[#383838] cursor-pointer">
                <span>Bắt điểm lưới</span>
                <input type="checkbox" checked={snapToGrid} onChange={toggleSnapToGrid} className="accent-[#e8e8e8]" />
              </label>
              <div className="my-1 border-t border-[#3a3a3a]" />
              <button
                onClick={() => {
                  resetSample();
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[#e5e5e5] hover:bg-[#383838]"
              >
                <RotateCcw size={17} /> Nạp bản mẫu
              </button>
              <button
                onClick={() => {
                  if (confirm('Tạo bản vẽ trắng mới?')) resetBlank();
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[#e5e5e5] hover:bg-[#383838]"
              >
                <FilePlus2 size={17} /> Tạo bản trắng
              </button>
            </div>
          )}
        </div>

        {/* Điều chỉnh (dropdown) + Unit pill */}
        <div className="flex items-center justify-between gap-2">
          <div className="relative" ref={adjustRef}>
            <button
              onClick={() => setAdjustOpen((o) => !o)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition ${
                adjustOpen
                  ? 'bg-[#e8e8e8] text-[#181818]'
                  : 'bg-[#383838] hover:bg-[#444444] text-[#f0f0f0]'
              }`}
              title="Kích thước, Bóng tầng, Lưới Snap & OSNAP"
            >
              <SlidersHorizontal size={14} />
              <span>Điều chỉnh</span>
              <ChevronDown size={13} />
            </button>

            {adjustOpen && (
              <div className="fixed sm:absolute left-0 top-10 z-50 w-[290px] rounded-xl bg-[#242424] border border-[#444444] p-3 shadow-2xl space-y-3">
                {/* 5 View & Snap toggles */}
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8e8e8e] mb-1.5">
                    Hiển thị &amp; Ràng buộc
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {[
                      { active: showDimensions, onClick: toggleDimensions, icon: <Ruler size={14} />, label: 'KT', title: 'Ẩn/hiện kích thước' },
                      { active: showUnderlay, onClick: toggleUnderlay, icon: <Layers size={14} />, label: 'Tầng', title: 'Hiện bóng tầng dưới (Tầng 2+)' },
                      { active: snapToGrid, onClick: toggleSnapToGrid, icon: <Grid3X3 size={14} />, label: 'Lưới', title: 'Bắt điểm theo ô lưới' },
                      { active: snapToPoints, onClick: toggleSnapToPoints, icon: <Magnet size={14} />, label: 'Điểm', title: 'Bắt điểm đối tượng (OSNAP)' },
                      { active: orthoMode, onClick: toggleOrthoMode, icon: <Square size={14} />, label: '90°', title: 'Khóa góc vuông khi vẽ tường' },
                    ].map((btn) => (
                      <button
                        key={btn.label}
                        onClick={btn.onClick}
                        title={btn.title}
                        className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[10.5px] font-medium transition ${
                          btn.active
                            ? 'bg-[#e8e8e8] text-[#181818]'
                            : 'bg-[#363636] text-[#9e9e9e] hover:bg-[#444] hover:text-white'
                        }`}
                      >
                        {btn.icon}
                        <span>{btn.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Grid Snap step */}
                <div className="pt-2.5 border-t border-[#3a3a3a]">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8e8e8e] mb-1.5">
                    Bước lưới Snap
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {[5, 10, 20, 50].map((g) => (
                      <button
                        key={g}
                        onClick={() => setGridSize(g)}
                        className={`py-1.5 rounded-md text-[11.5px] font-mono transition ${
                          gridSize === g
                            ? 'bg-[#e8e8e8] text-[#181818] font-semibold'
                            : 'bg-[#363636] text-[#c4c4c4] hover:bg-[#444]'
                        }`}
                      >
                        {formatLength(g, unit)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* OSNAP modes */}
                <div className="pt-2.5 border-t border-[#3a3a3a]">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8e8e8e] mb-1.5">
                    Bắt điểm đối tượng (OSNAP)
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {OSNAP_ITEMS.map((item) => (
                      <label
                        key={item.mode}
                        className="flex items-center gap-1.5 px-2 py-1.5 rounded-md bg-[#2e2e2e] hover:bg-[#383838] cursor-pointer text-[11.5px] text-[#e0e0e0] select-none"
                      >
                        <input
                          type="checkbox"
                          checked={osnapModes[item.mode]}
                          onChange={() => toggleOsnapMode(item.mode)}
                          className="accent-[#e8e8e8] w-3.5 h-3.5 shrink-0"
                        />
                        <span className="font-mono text-[#a8a8a8] text-[12px] w-3 text-center leading-none">
                          {item.symbol}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center bg-[#383838] rounded-md p-0.5">
            {(['mm', 'cm', 'm'] as Unit[]).map((u) => (
              <button
                key={u}
                onClick={() => setUnit(u)}
                className={`px-2 py-0.5 rounded-[5px] text-[13.5px] font-medium font-mono transition ${
                  unit === u
                    ? 'bg-[#e8e8e8] text-[#181818]'
                    : 'text-[#a8a8a8] hover:text-white'
                }`}
              >
                {u}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Top: Tầng (Pages) — Figma order, right under header & above Layers */}
      <div className="shrink-0 border-b border-[#3f3f3f] px-2 py-2.5 space-y-1">
        <div className="flex items-center justify-between px-2 mb-0.5">
          <span className="text-[13px] font-semibold text-[#f0f0f0]">Tầng</span>
          <div className="flex items-center gap-0.5">
            <button
              onClick={duplicateFloor}
              className="p-1 rounded-md text-[#8e8e8e] hover:text-[#f0f0f0] hover:bg-[#383838] transition"
              title="Nhân bản tầng đang chọn"
            >
              <Copy size={13} />
            </button>
            <button
              onClick={addFloor}
              className="p-1 rounded-md text-[#8e8e8e] hover:text-[#f0f0f0] hover:bg-[#383838] transition"
              title="Thêm tầng mới"
            >
              <Plus size={14} />
            </button>
          </div>
        </div>

        <div className="max-h-36 overflow-y-auto space-y-0.5">
          {project.floors.map((fl) => {
            const isActive = fl.id === project.activeFloorId;
            const isEditing = editingFloorId === fl.id;
            return (
              <div
                key={fl.id}
                onClick={() => setActiveFloor(fl.id)}
                onDoubleClick={() => {
                  setEditingFloorId(fl.id);
                  setEditingName(fl.name);
                }}
                className={`group flex items-center justify-between h-8 px-2.5 rounded-md cursor-pointer text-[13px] transition ${
                  isActive
                    ? 'bg-[#3c3c3c] text-white font-medium'
                    : 'text-[#bdbdbd] hover:bg-[#343434] hover:text-[#f0f0f0]'
                }`}
              >
                {isEditing ? (
                  <input
                    autoFocus
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    onBlur={commitFloorRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitFloorRename();
                      if (e.key === 'Escape') setEditingFloorId(null);
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="flex-1 min-w-0 bg-[#242424] border border-[#555555] rounded px-1.5 py-0.5 text-[13px] text-white outline-none"
                  />
                ) : (
                  <span className="truncate flex-1">{fl.name}</span>
                )}

                {!isEditing && project.floors.length > 1 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteFloor(fl.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-[#8a8a8a] hover:text-[#f87171] transition"
                    title="Xóa tầng"
                  >
                    <Trash2 size={12.5} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Main expanding Figma-style Layers panel right below Tầng */}
      <LayersPanel canvasRef={canvasRef} />

      {/* Quick wall defaults when drawing wall/room */}
      {(tool === 'wall' || tool === 'room') && (
        <div className="shrink-0 border-t border-[#3f3f3f] px-3 py-2.5 space-y-2">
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

      {/* Compact single-line summary at very bottom */}
      <div className="shrink-0 flex items-center justify-between px-3 py-1.5 border-t border-[#3f3f3f] text-[10.5px] font-mono text-[#8e8e8e]">
        <span title="Tường">T:{activeFloor.walls.length}</span>
        <span title="Vùng diện tích">DT:{(activeFloor.areas || []).length}</span>
        <span title="Nội thất">NT:{activeFloor.furniture.length}</span>
        <span title="La Kinh / Cửu Cung">
          LK:{activeFloor.compasses.length}/{activeFloor.flyingStars.length}
        </span>
      </div>
    </aside>
  );
};
