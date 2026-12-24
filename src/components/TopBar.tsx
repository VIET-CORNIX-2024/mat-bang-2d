import React, { useRef, useState } from 'react';
import {
  Compass,
  Download,
  FilePlus2,
  FolderOpen,
  Grid2X2,
  Grid3X3,
  ImagePlus,
  Layers,
  Magnet,
  MoreHorizontal,
  Redo2,
  RotateCcw,
  Ruler,
  Save,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { usePlanStore } from '../store/usePlanStore';
import { ProjectData, Unit } from '../types';

interface TopBarProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
}

export const TopBar: React.FC<TopBarProps> = ({ canvasRef }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const project = usePlanStore((s) => s.project);
  const pastCount = usePlanStore((s) => s.past.length);
  const futureCount = usePlanStore((s) => s.future.length);
  const camera = usePlanStore((s) => s.camera);
  const snapToGrid = usePlanStore((s) => s.snapToGrid);
  const orthoMode = usePlanStore((s) => s.orthoMode);
  const showDimensions = usePlanStore((s) => s.showDimensions);
  const showUnderlay = usePlanStore((s) => s.showUnderlay);

  const setUnit = usePlanStore((s) => s.setUnit);
  const setProjectName = usePlanStore((s) => s.setProjectName);
  const undo = usePlanStore((s) => s.undo);
  const redo = usePlanStore((s) => s.redo);
  const setCamera = usePlanStore((s) => s.setCamera);
  const toggleSnapToGrid = usePlanStore((s) => s.toggleSnapToGrid);
  const toggleOrthoMode = usePlanStore((s) => s.toggleOrthoMode);
  const toggleDimensions = usePlanStore((s) => s.toggleDimensions);
  const toggleUnderlay = usePlanStore((s) => s.toggleUnderlay);
  const addCompass = usePlanStore((s) => s.addCompass);
  const addFlyingStar = usePlanStore((s) => s.addFlyingStar);
  const setBackground = usePlanStore((s) => s.setBackground);
  const loadProject = usePlanStore((s) => s.loadProject);
  const resetSample = usePlanStore((s) => s.resetSample);
  const resetBlank = usePlanStore((s) => s.resetBlank);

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
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/[^a-zA-Z0-9À-ỹ_-]+/g, '_') || 'mat-bang'}.png`;
    a.click();
    setMenuOpen(false);
  };

  const units: Unit[] = ['mm', 'cm', 'm'];

  return (
    <header className="relative flex items-center justify-between gap-2 h-12 px-2.5 lg:px-3 bg-slate-900 border-b border-slate-800 shrink-0 pt-safe z-30">
      {/* Left: Brand & Project name */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center justify-center w-7 h-7 rounded-md bg-sky-500/20 border border-sky-400/40 text-sky-400 font-bold text-xs shrink-0">
          2D
        </div>
        <input
          type="text"
          value={project.name}
          onChange={(e) => setProjectName(e.target.value)}
          className="bg-transparent hover:bg-slate-800/70 focus:bg-slate-800 border border-transparent focus:border-slate-600 rounded px-1.5 py-1 text-sm font-medium text-slate-100 outline-none w-28 sm:w-44 lg:w-48 truncate"
          title="Tên bản vẽ"
        />
      </div>

      {/* Center: Quick controls */}
      <div className="flex items-center gap-1.5">
        {/* Undo / Redo (always visible) */}
        <div className="flex items-center bg-slate-950/60 border border-slate-800 rounded-md p-0.5">
          <button
            onClick={undo}
            disabled={pastCount === 0}
            className="p-1.5 rounded text-slate-300 hover:bg-slate-800 disabled:opacity-30"
            title="Hoàn tác (Ctrl+Z)"
          >
            <Undo2 size={15} />
          </button>
          <button
            onClick={redo}
            disabled={futureCount === 0}
            className="p-1.5 rounded text-slate-300 hover:bg-slate-800 disabled:opacity-30"
            title="Làm lại (Ctrl+Y)"
          >
            <Redo2 size={15} />
          </button>
        </div>

        {/* Unit switcher (always visible) */}
        <div className="flex items-center bg-slate-950/60 border border-slate-800 rounded-md p-0.5" title="Đơn vị đo">
          {units.map((u) => (
            <button
              key={u}
              onClick={() => setUnit(u)}
              className={`px-1.5 lg:px-2 py-1 rounded text-[11px] lg:text-xs font-semibold transition ${
                project.unit === u
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
              }`}
            >
              {u}
            </button>
          ))}
        </div>

        {/* Desktop-only expanded toggles */}
        <div className="hidden lg:flex items-center gap-1.5">
          <button
            onClick={toggleSnapToGrid}
            className={`flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium border transition ${
              snapToGrid
                ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                : 'border-slate-800 text-slate-400 hover:bg-slate-800'
            }`}
            title="Bắt điểm theo lưới (Snap)"
          >
            <Magnet size={14} />
            <span className="hidden xl:inline">Snap</span>
          </button>

          <button
            onClick={toggleOrthoMode}
            className={`flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium border transition ${
              orthoMode
                ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                : 'border-slate-800 text-slate-400 hover:bg-slate-800'
            }`}
            title="Khóa góc vuông 90° (Ortho)"
          >
            <Grid3X3 size={14} />
            <span className="hidden xl:inline">Ortho</span>
          </button>

          <button
            onClick={toggleDimensions}
            className={`flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium border transition ${
              showDimensions
                ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                : 'border-slate-800 text-slate-400 hover:bg-slate-800'
            }`}
            title="Hiện kích thước tường tự động"
          >
            <Ruler size={14} />
            <span className="hidden xl:inline">Kích thước</span>
          </button>

          <button
            onClick={toggleUnderlay}
            className={`flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium border transition ${
              showUnderlay
                ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-300'
                : 'border-slate-800 text-slate-400 hover:bg-slate-800'
            }`}
            title="Hiện mờ tầng dưới để gióng cột/cầu thang"
          >
            <Layers size={14} />
            <span className="hidden xl:inline">Tầng dưới</span>
          </button>

          <button
            onClick={addCompass}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 transition"
            title="Thêm La Kinh Phong Thủy 24 Sơn Hướng"
          >
            <Compass size={14} />
            <span>+ La Kinh</span>
          </button>

          <button
            onClick={() => addFlyingStar(true)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold border border-purple-500/40 bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 transition"
            title="Thêm lưới Cửu Cung Phi Tinh khớp theo nhà"
          >
            <Grid2X2 size={14} />
            <span>+ Cửu Cung</span>
          </button>

          <div className="hidden xl:flex items-center bg-slate-950/60 border border-slate-800 rounded-md p-0.5">
            <button onClick={() => setCamera({ zoom: Math.max(0.12, camera.zoom / 1.2) })} className="p-1.5 rounded text-slate-300 hover:bg-slate-800" title="Thu nhỏ">
              <ZoomOut size={14} />
            </button>
            <button onClick={() => setCamera({ zoom: Math.min(4, camera.zoom * 1.2) })} className="p-1.5 rounded text-slate-300 hover:bg-slate-800" title="Phóng to">
              <ZoomIn size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Right: Desktop actions / Mobile Menu */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="hidden lg:flex items-center gap-1.5">
          <button onClick={() => bgInputRef.current?.click()} className="p-1.5 rounded-md border border-slate-800 text-slate-300 hover:bg-slate-800" title="Chèn ảnh mặt bằng làm nền">
            <ImagePlus size={15} />
          </button>
          <button onClick={() => { if (window.confirm('Tạo bản vẽ trống mới?')) resetBlank(); }} className="p-1.5 rounded-md border border-slate-800 text-slate-300 hover:bg-slate-800" title="Bản vẽ trống mới">
            <FilePlus2 size={15} />
          </button>
          <button onClick={() => { if (window.confirm('Khôi phục nhà mẫu 5m × 12m?')) resetSample(); }} className="p-1.5 rounded-md border border-slate-800 text-slate-300 hover:bg-slate-800" title="Mở nhà mẫu 5m × 12m">
            <RotateCcw size={15} />
          </button>
          <button onClick={() => fileInputRef.current?.click()} className="p-1.5 rounded-md border border-slate-800 text-slate-300 hover:bg-slate-800" title="Mở file JSON">
            <FolderOpen size={15} />
          </button>
          <button onClick={handleSaveJson} className="flex items-center gap-1 px-2 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium" title="Lưu file JSON">
            <Save size={14} />
            <span className="hidden xl:inline">Lưu JSON</span>
          </button>
          <button onClick={handleExportPng} className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold" title="Xuất ảnh PNG">
            <Download size={14} />
            <span>PNG</span>
          </button>
        </div>

        {/* Mobile menu button */}
        <button
          onClick={() => setMenuOpen((v) => !v)}
          className="lg:hidden p-1.5 rounded-md bg-slate-800 border border-slate-700 text-slate-200"
          title="Tùy chọn khác"
        >
          {menuOpen ? <X size={18} /> : <MoreHorizontal size={18} />}
        </button>
      </div>

      {/* Mobile Dropdown Menu */}
      {menuOpen && (
        <>
          <div className="lg:hidden fixed inset-0 z-40 bg-black/40" onClick={() => setMenuOpen(false)} />
          <div className="lg:hidden absolute right-2 top-13 z-50 w-64 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl p-2 space-y-1.5">
            <div className="grid grid-cols-2 gap-1.5 pb-2 border-b border-slate-800">
              <button
                onClick={toggleSnapToGrid}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium border ${
                  snapToGrid ? 'bg-sky-500/20 border-sky-500/50 text-sky-300' : 'border-slate-700 text-slate-300'
                }`}
              >
                <Magnet size={14} /> Snap
              </button>
              <button
                onClick={toggleOrthoMode}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium border ${
                  orthoMode ? 'bg-sky-500/20 border-sky-500/50 text-sky-300' : 'border-slate-700 text-slate-300'
                }`}
              >
                <Grid3X3 size={14} /> Ortho 90°
              </button>
              <button
                onClick={toggleDimensions}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium border ${
                  showDimensions ? 'bg-sky-500/20 border-sky-500/50 text-sky-300' : 'border-slate-700 text-slate-300'
                }`}
              >
                <Ruler size={14} /> Kích thước
              </button>
              <button
                onClick={toggleUnderlay}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium border ${
                  showUnderlay ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300' : 'border-slate-700 text-slate-300'
                }`}
              >
                <Layers size={14} /> Tầng dưới
              </button>
            </div>

            <button onClick={handleExportPng} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold">
              <Download size={15} /> Xuất ảnh PNG
            </button>
            <button onClick={handleSaveJson} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-800 text-slate-200 text-xs font-medium">
              <Save size={15} /> Lưu file JSON dự án
            </button>
            <button onClick={() => fileInputRef.current?.click()} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-800 text-slate-200 text-xs font-medium">
              <FolderOpen size={15} /> Mở file JSON
            </button>
            <button onClick={() => bgInputRef.current?.click()} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-800 text-slate-200 text-xs font-medium">
              <ImagePlus size={15} /> Chèn ảnh nền đồ nét
            </button>
            <div className="pt-1 border-t border-slate-800 flex gap-1.5">
              <button
                onClick={() => {
                  setMenuOpen(false);
                  if (window.confirm('Tạo bản vẽ trống mới?')) resetBlank();
                }}
                className="flex-1 flex items-center justify-center gap-1 py-2 rounded-lg bg-slate-800 text-slate-200 text-xs"
              >
                <FilePlus2 size={14} /> Mới
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  if (window.confirm('Khôi phục nhà mẫu 5m × 12m?')) resetSample();
                }}
                className="flex-1 flex items-center justify-center gap-1 py-2 rounded-lg bg-slate-800 text-slate-200 text-xs"
              >
                <RotateCcw size={14} /> Mẫu
              </button>
            </div>
          </div>
        </>
      )}

      <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleLoadJson} />
      <input ref={bgInputRef} type="file" accept="image/*" className="hidden" onChange={handleLoadBgImage} />
    </header>
  );
};
