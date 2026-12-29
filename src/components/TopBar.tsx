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
  const smartGuides = usePlanStore((s) => s.smartGuides);
  const orthoMode = usePlanStore((s) => s.orthoMode);
  const showDimensions = usePlanStore((s) => s.showDimensions);
  const showUnderlay = usePlanStore((s) => s.showUnderlay);

  const setUnit = usePlanStore((s) => s.setUnit);
  const setProjectName = usePlanStore((s) => s.setProjectName);
  const undo = usePlanStore((s) => s.undo);
  const redo = usePlanStore((s) => s.redo);
  const setCamera = usePlanStore((s) => s.setCamera);
  const toggleSmartGuides = usePlanStore((s) => s.toggleSmartGuides);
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
    <header className="relative flex items-center justify-between gap-2 h-11 px-2 lg:px-2.5 bg-[#38414e] border-b border-[#1b2026] shadow-[inset_0_-1px_0_#4e5868] shrink-0 pt-safe z-30">
      {/* Left: Brand & Project name */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center justify-center w-7 h-7 rounded-[2px] bg-[#c0392b] border border-[#e05b4d] text-white font-bold text-[11px] tracking-tight shrink-0">
          2D
        </div>
        <input
          type="text"
          value={project.name}
          onChange={(e) => setProjectName(e.target.value)}
          className="bg-transparent hover:bg-[#2f3640] focus:bg-[#222831] border border-transparent focus:border-[#5fa8ff] rounded-[2px] px-1.5 py-0.5 text-xs font-semibold text-[#f0f2f5] outline-none w-28 sm:w-44 lg:w-48 truncate"
          title="Tên bản vẽ"
        />
      </div>

      {/* Center: Quick controls */}
      <div className="flex items-center gap-1.5">
        {/* Undo / Redo (always visible) */}
        <div className="flex items-center bg-[#2b313b] border border-[#4e5868] rounded-[2px]">
          <button
            onClick={undo}
            disabled={pastCount === 0}
            className="p-1.5 text-[#dce1e8] hover:bg-[#495567] disabled:opacity-30"
            title="Hoàn tác (Ctrl+Z)"
          >
            <Undo2 size={14} />
          </button>
          <div className="w-px h-4 bg-[#4e5868]" />
          <button
            onClick={redo}
            disabled={futureCount === 0}
            className="p-1.5 text-[#dce1e8] hover:bg-[#495567] disabled:opacity-30"
            title="Làm lại (Ctrl+Y)"
          >
            <Redo2 size={14} />
          </button>
        </div>

        {/* Unit switcher (always visible) */}
        <div className="flex items-center bg-[#2b313b] border border-[#4e5868] rounded-[2px]" title="Đơn vị đo">
          {units.map((u) => (
            <button
              key={u}
              onClick={() => setUnit(u)}
              className={`px-2 py-1 text-[11px] font-semibold transition border-r last:border-r-0 border-[#3d4654] ${
                project.unit === u
                  ? 'bg-[#3d7bbf] text-white'
                  : 'text-[#b0b7c3] hover:text-white hover:bg-[#495567]'
              }`}
            >
              {u}
            </button>
          ))}
        </div>

        {/* Desktop-only expanded toggles */}
        <div className="hidden lg:flex items-center gap-1">
          <button
            onClick={toggleSmartGuides}
            className={`flex items-center gap-1 px-2 py-1 rounded-[2px] text-[11px] font-medium border transition ${
              smartGuides
                ? 'bg-[#3d7bbf]/45 border-[#5fa8ff] text-white'
                : 'bg-[#2f3640] border-[#4e5868] text-[#cfd4dc] hover:bg-[#495567]'
            }`}
            title="Smart Guides — bắt cạnh & tâm tự động"
          >
            <Magnet size={13} />
            <span className="hidden xl:inline">Smart</span>
          </button>

          <button
            onClick={toggleOrthoMode}
            className={`flex items-center gap-1 px-2 py-1 rounded-[2px] text-[11px] font-medium border transition ${
              orthoMode
                ? 'bg-[#3d7bbf]/45 border-[#5fa8ff] text-white'
                : 'bg-[#2f3640] border-[#4e5868] text-[#cfd4dc] hover:bg-[#495567]'
            }`}
            title="Khóa góc vuông 90° (Ortho)"
          >
            <Grid3X3 size={13} />
            <span className="hidden xl:inline">Ortho</span>
          </button>

          <button
            onClick={toggleDimensions}
            className={`flex items-center gap-1 px-2 py-1 rounded-[2px] text-[11px] font-medium border transition ${
              showDimensions
                ? 'bg-[#3d7bbf]/45 border-[#5fa8ff] text-white'
                : 'bg-[#2f3640] border-[#4e5868] text-[#cfd4dc] hover:bg-[#495567]'
            }`}
            title="Hiện kích thước tường tự động"
          >
            <Ruler size={13} />
            <span className="hidden xl:inline">Kích thước</span>
          </button>

          <button
            onClick={toggleUnderlay}
            className={`flex items-center gap-1 px-2 py-1 rounded-[2px] text-[11px] font-medium border transition ${
              showUnderlay
                ? 'bg-[#4f5d95]/55 border-[#8a9be0] text-white'
                : 'bg-[#2f3640] border-[#4e5868] text-[#cfd4dc] hover:bg-[#495567]'
            }`}
            title="Hiện mờ tầng dưới để gióng cột/cầu thang"
          >
            <Layers size={13} />
            <span className="hidden xl:inline">Tầng dưới</span>
          </button>

          <div className="w-px h-5 bg-[#555f6e] mx-0.5" />

          <button
            onClick={addCompass}
            className="flex items-center gap-1 px-2 py-1 rounded-[2px] text-[11px] font-semibold border border-[#c79a2e] bg-[#4a3e1f] hover:bg-[#5e4f28] text-[#fde08d] transition"
            title="Thêm La Kinh Phong Thủy 24 Sơn Hướng"
          >
            <Compass size={13} />
            <span>+ La Kinh</span>
          </button>

          <button
            onClick={() => addFlyingStar(true)}
            className="flex items-center gap-1 px-2 py-1 rounded-[2px] text-[11px] font-semibold border border-[#8e63b8] bg-[#3f2c52] hover:bg-[#4f3866] text-[#e0c7ff] transition"
            title="Thêm lưới Cửu Cung Phi Tinh khớp theo nhà"
          >
            <Grid2X2 size={13} />
            <span>+ Cửu Cung</span>
          </button>

          <div className="hidden xl:flex items-center bg-[#2b313b] border border-[#4e5868] rounded-[2px]">
            <button onClick={() => setCamera({ zoom: Math.max(0.12, camera.zoom / 1.2) })} className="p-1.5 text-[#dce1e8] hover:bg-[#495567]" title="Thu nhỏ">
              <ZoomOut size={13} />
            </button>
            <div className="w-px h-4 bg-[#4e5868]" />
            <button onClick={() => setCamera({ zoom: Math.min(4, camera.zoom * 1.2) })} className="p-1.5 text-[#dce1e8] hover:bg-[#495567]" title="Phóng to">
              <ZoomIn size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Right: Desktop actions / Mobile Menu */}
      <div className="flex items-center gap-1 shrink-0">
        <div className="hidden lg:flex items-center gap-1">
          <button onClick={() => bgInputRef.current?.click()} className="p-1.5 rounded-[2px] bg-[#2f3640] border border-[#4e5868] text-[#dce1e8] hover:bg-[#495567]" title="Chèn ảnh mặt bằng làm nền">
            <ImagePlus size={14} />
          </button>
          <button onClick={() => { if (window.confirm('Tạo bản vẽ trống mới?')) resetBlank(); }} className="p-1.5 rounded-[2px] bg-[#2f3640] border border-[#4e5868] text-[#dce1e8] hover:bg-[#495567]" title="Bản vẽ trống mới">
            <FilePlus2 size={14} />
          </button>
          <button onClick={() => { if (window.confirm('Khôi phục nhà mẫu 5m × 12m?')) resetSample(); }} className="p-1.5 rounded-[2px] bg-[#2f3640] border border-[#4e5868] text-[#dce1e8] hover:bg-[#495567]" title="Mở nhà mẫu 5m × 12m">
            <RotateCcw size={14} />
          </button>
          <button onClick={() => fileInputRef.current?.click()} className="p-1.5 rounded-[2px] bg-[#2f3640] border border-[#4e5868] text-[#dce1e8] hover:bg-[#495567]" title="Mở file JSON">
            <FolderOpen size={14} />
          </button>
          <button onClick={handleSaveJson} className="flex items-center gap-1 px-2 py-1 rounded-[2px] bg-[#2f3640] border border-[#4e5868] hover:bg-[#495567] text-[#e8eaed] text-[11px] font-medium" title="Lưu file JSON">
            <Save size={13} />
            <span className="hidden xl:inline">Lưu JSON</span>
          </button>
          <button onClick={handleExportPng} className="flex items-center gap-1 px-2.5 py-1 rounded-[2px] bg-[#3d7bbf] border border-[#6ca8eb] hover:bg-[#4b8bd1] text-white text-[11px] font-semibold" title="Xuất ảnh PNG">
            <Download size={13} />
            <span>PNG</span>
          </button>
        </div>

        {/* Mobile menu button */}
        <button
          onClick={() => setMenuOpen((v) => !v)}
          className="lg:hidden p-1.5 rounded-[2px] bg-[#2f3640] border border-[#4e5868] text-[#e8eaed]"
          title="Tùy chọn khác"
        >
          {menuOpen ? <X size={16} /> : <MoreHorizontal size={16} />}
        </button>
      </div>

      {/* Mobile Dropdown Menu */}
      {menuOpen && (
        <>
          <div className="lg:hidden fixed inset-0 z-40 bg-black/45" onClick={() => setMenuOpen(false)} />
          <div className="lg:hidden absolute right-2 top-12 z-50 w-64 rounded-[2px] bg-[#2f3640] border border-[#555f6e] shadow-2xl p-2 space-y-1.5">
            <div className="grid grid-cols-2 gap-1 pb-2 border-b border-[#4e5868]">
              <button
                onClick={toggleSmartGuides}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-[2px] text-xs font-medium border ${
                  smartGuides ? 'bg-[#3d7bbf]/45 border-[#5fa8ff] text-white' : 'bg-[#252b34] border-[#4e5868] text-[#cfd4dc]'
                }`}
              >
                <Magnet size={13} /> Smart Guides
              </button>
              <button
                onClick={toggleOrthoMode}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-[2px] text-xs font-medium border ${
                  orthoMode ? 'bg-[#3d7bbf]/45 border-[#5fa8ff] text-white' : 'bg-[#252b34] border-[#4e5868] text-[#cfd4dc]'
                }`}
              >
                <Grid3X3 size={13} /> Ortho 90°
              </button>
              <button
                onClick={toggleDimensions}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-[2px] text-xs font-medium border ${
                  showDimensions ? 'bg-[#3d7bbf]/45 border-[#5fa8ff] text-white' : 'bg-[#252b34] border-[#4e5868] text-[#cfd4dc]'
                }`}
              >
                <Ruler size={13} /> Kích thước
              </button>
              <button
                onClick={toggleUnderlay}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-[2px] text-xs font-medium border ${
                  showUnderlay ? 'bg-[#4f5d95]/55 border-[#8a9be0] text-white' : 'bg-[#252b34] border-[#4e5868] text-[#cfd4dc]'
                }`}
              >
                <Layers size={13} /> Tầng dưới
              </button>
            </div>

            <button onClick={handleExportPng} className="w-full flex items-center gap-2 px-3 py-2 rounded-[2px] bg-[#3d7bbf] border border-[#6ca8eb] text-white text-xs font-semibold">
              <Download size={14} /> Xuất ảnh PNG
            </button>
            <button onClick={handleSaveJson} className="w-full flex items-center gap-2 px-3 py-2 rounded-[2px] hover:bg-[#495567] text-[#e8eaed] text-xs font-medium">
              <Save size={14} /> Lưu file JSON dự án
            </button>
            <button onClick={() => fileInputRef.current?.click()} className="w-full flex items-center gap-2 px-3 py-2 rounded-[2px] hover:bg-[#495567] text-[#e8eaed] text-xs font-medium">
              <FolderOpen size={14} /> Mở file JSON
            </button>
            <button onClick={() => bgInputRef.current?.click()} className="w-full flex items-center gap-2 px-3 py-2 rounded-[2px] hover:bg-[#495567] text-[#e8eaed] text-xs font-medium">
              <ImagePlus size={14} /> Chèn ảnh nền đồ nét
            </button>
            <div className="pt-1 border-t border-[#4e5868] flex gap-1.5">
              <button
                onClick={() => {
                  setMenuOpen(false);
                  if (window.confirm('Tạo bản vẽ trống mới?')) resetBlank();
                }}
                className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-[2px] bg-[#38414e] border border-[#4e5868] text-[#e8eaed] text-xs"
              >
                <FilePlus2 size={13} /> Mới
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  if (window.confirm('Khôi phục nhà mẫu 5m × 12m?')) resetSample();
                }}
                className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-[2px] bg-[#38414e] border border-[#4e5868] text-[#e8eaed] text-xs"
              >
                <RotateCcw size={13} /> Mẫu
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
