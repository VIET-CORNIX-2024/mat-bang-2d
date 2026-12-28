import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AppWindow,
  Armchair,
  BoxSelect,
  Check,
  ChevronDown,
  Circle,
  Compass,
  DoorOpen,
  Frame,
  Grid2X2,
  GripVertical,
  Hand,
  LayoutGrid,
  List,
  MousePointer2,
  MousePointerClick,
  Palette,
  PenLine,
  Plus,
  Ruler,
  Search,
  Square,
  Type,
  X,
} from 'lucide-react';
import { usePlanStore } from '../store/usePlanStore';
import { CATEGORY_LABELS, FURNITURE_CATALOG } from '../data/catalog';
import { FurnitureCategory, FurnitureCatalogItem, OpeningType } from '../types';
import { FurnitureIcon } from './FurnitureIcon';

type OpenMenu = 'none' | 'select' | 'room' | 'area' | 'door' | 'measure' | 'compass';

export const FloatingToolbar: React.FC = () => {
  const [openMenu, setOpenMenu] = useState<OpenMenu>('none');
  const [furnitureOpen, setFurnitureOpen] = useState(false);
  const [furnViewMode, setFurnViewMode] = useState<'grid' | 'list'>('grid');
  const [activeCat, setActiveCat] = useState<FurnitureCategory | 'all'>('all');
  const [furnSearch, setFurnSearch] = useState('');
  const [panelPos, setPanelPos] = useState<{ x: number; y: number }>(() => {
    try {
      const saved = localStorage.getItem('floorplan_furn_panel_pos');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') return parsed;
      }
    } catch {
      // ignore
    }
    return { x: 300, y: 80 };
  });
  const panelDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const tool = usePlanStore((s) => s.tool);
  const areaShape = usePlanStore((s) => s.areaShape);
  const areaEditMode = usePlanStore((s) => s.areaEditMode);
  const measureMode = usePlanStore((s) => s.measureMode);
  const defaultOpeningType = usePlanStore((s) => s.defaultOpeningType);
  const furnitureStyle = usePlanStore((s) => s.furnitureStyle);
  const setFurnitureStyle = usePlanStore((s) => s.setFurnitureStyle);
  const camera = usePlanStore((s) => s.camera);
  const floor = usePlanStore(
    (s) => s.project.floors.find((f) => f.id === s.project.activeFloorId) || s.project.floors[0]
  );

  const setTool = usePlanStore((s) => s.setTool);
  const setAreaShape = usePlanStore((s) => s.setAreaShape);
  const setAreaEditMode = usePlanStore((s) => s.setAreaEditMode);
  const setMeasureMode = usePlanStore((s) => s.setMeasureMode);
  const setDefaultOpeningType = usePlanStore((s) => s.setDefaultOpeningType);
  const addFurnitureFromCatalog = usePlanStore((s) => s.addFurnitureFromCatalog);
  const addCompass = usePlanStore((s) => s.addCompass);
  const addFlyingStar = usePlanStore((s) => s.addFlyingStar);
  const selectSingle = usePlanStore((s) => s.selectSingle);

  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenMenu('none');
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu('none');
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const drag = panelDragRef.current;
      if (!drag) return;
      const el = panelRef.current;
      const maxX = window.innerWidth - (el ? Math.min(el.offsetWidth, 160) : 160);
      const maxY = window.innerHeight - 60;
      const nextX = Math.max(8, Math.min(maxX, drag.origX + (e.clientX - drag.startX)));
      const nextY = Math.max(8, Math.min(maxY, drag.origY + (e.clientY - drag.startY)));
      setPanelPos({ x: nextX, y: nextY });
    };
    const onUp = () => {
      if (panelDragRef.current) {
        panelDragRef.current = null;
        try {
          setPanelPos((cur) => {
            localStorage.setItem('floorplan_furn_panel_pos', JSON.stringify(cur));
            return cur;
          });
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const handlePanelHeaderDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    panelDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: panelPos.x,
      origY: panelPos.y,
    };
  };

  const toggleMenu = (m: OpenMenu) => setOpenMenu((cur) => (cur === m ? 'none' : m));

  const filteredCatalog = FURNITURE_CATALOG.filter((item) => {
    const matchCat = activeCat === 'all' || item.category === activeCat;
    const q = furnSearch.trim().toLowerCase();
    const matchQuery = !q || item.name.toLowerCase().includes(q) || item.type.toLowerCase().includes(q);
    return matchCat && matchQuery;
  });

  const handleQuickAddFurniture = (item: FurnitureCatalogItem) => {
    addFurnitureFromCatalog(item, Math.round(camera.x), Math.round(camera.y));
    setTool('select');
  };

  const handleDragStart = (e: React.DragEvent<HTMLButtonElement>, item: FurnitureCatalogItem) => {
    e.dataTransfer.setData('application/floorplan-item', JSON.stringify(item));
    e.dataTransfer.effectAllowed = 'copy';
  };

  const selectGroupActive = tool === 'select';
  const roomGroupActive = tool === 'room' || tool === 'wall' || tool === 'section';
  const areaGroupActive = tool === 'area';
  const doorGroupActive = tool === 'door' || tool === 'window';
  const measureGroupActive = tool === 'measure';
  const textGroupActive = tool === 'label';
  const panActive = tool === 'pan';

  const activeOpeningLabel: Record<OpeningType, string> = {
    door: 'Cửa đi 1 cánh',
    'double-door': 'Cửa đi 2 cánh',
    'sliding-door': 'Cửa lùa',
    window: 'Cửa sổ',
  };

  const btnBase =
    'flex items-center justify-center h-11 rounded-xl transition cursor-pointer select-none';
  const btnIdle = 'text-[#d4d4d4] hover:bg-[#3a3a3a] hover:text-white';
  const btnActive = 'bg-[#e8e8e8] text-[#181818] hover:bg-white';

  const chevronBtn = (active: boolean) =>
    `flex items-center justify-center w-5 h-11 rounded-r-xl transition ${
      active
        ? 'text-[#333] hover:bg-black/10'
        : 'text-[#8c8c8c] hover:text-white hover:bg-[#3a3a3a]'
    }`;

  const renderMenuRow = (
    active: boolean,
    icon: React.ReactNode,
    label: string,
    shortcut: string,
    onClick: () => void
  ) => (
    <button
      key={label}
      onClick={() => {
        onClick();
        setOpenMenu('none');
      }}
      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13.5px] transition text-left ${
        active
          ? 'bg-[#e8e8e8] text-[#181818] font-medium'
          : 'text-[#e5e5e5] hover:bg-[#383838]'
      }`}
    >
      <span className="w-3.5 shrink-0 flex items-center justify-center">
        {active ? <Check size={13} strokeWidth={2.5} /> : null}
      </span>
      <span className="shrink-0 flex items-center justify-center">{icon}</span>
      <span className="flex-1 whitespace-nowrap">{label}</span>
      {shortcut && (
        <span
          className={`text-[12.5px] font-mono ml-3 ${
            active ? 'text-[#555555]' : 'text-[#8a8a8a]'
          }`}
        >
          {shortcut}
        </span>
      )}
    </button>
  );

  return (
    <div
      ref={rootRef}
      className="hidden lg:flex flex-col items-center pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-30"
    >
      {/* Floating upward popovers */}
      {openMenu === 'select' && (
        <div className="pointer-events-auto mb-2 min-w-[200px] rounded-xl bg-[#242424] border border-[#444444] p-1.5 shadow-2xl space-y-0.5 self-start">
          {renderMenuRow(
            tool === 'select' && areaEditMode === 'scale',
            <MousePointer2 size={17} />,
            'Chọn / Kéo',
            'V',
            () => {
              setTool('select');
              setAreaEditMode('scale');
            }
          )}
          {renderMenuRow(
            tool === 'select' && areaEditMode === 'points',
            <MousePointerClick size={17} />,
            'Chỉnh điểm',
            'A',
            () => {
              setTool('select');
              setAreaEditMode('points');
            }
          )}
        </div>
      )}

      {openMenu === 'room' && (
        <div className="pointer-events-auto mb-2 min-w-[190px] rounded-xl bg-[#242424] border border-[#444444] p-1.5 shadow-2xl space-y-0.5">
          {renderMenuRow(tool === 'room', <Frame size={17} />, 'Vẽ phòng', 'F', () => setTool('room'))}
          {renderMenuRow(tool === 'wall', <PenLine size={17} />, 'Vẽ tường', 'L', () => setTool('wall'))}
          {renderMenuRow(tool === 'section', <BoxSelect size={17} />, 'Vùng chọn', 'S', () => setTool('section'))}
        </div>
      )}

      {openMenu === 'area' && (
        <div className="pointer-events-auto mb-2 min-w-[210px] rounded-xl bg-[#242424] border border-[#444444] p-1.5 shadow-2xl space-y-0.5">
          {renderMenuRow(
            tool === 'area' && areaShape === 'rect',
            <Square size={17} />,
            'Diện tích chữ nhật',
            'R',
            () => {
              setAreaShape('rect');
              setTool('area');
            }
          )}
          {renderMenuRow(
            tool === 'area' && areaShape === 'ellipse',
            <Circle size={17} />,
            'Diện tích Elip',
            'O',
            () => {
              setAreaShape('ellipse');
              setTool('area');
            }
          )}
        </div>
      )}

      {openMenu === 'door' && (
        <div className="pointer-events-auto mb-2 min-w-[210px] rounded-xl bg-[#242424] border border-[#444444] p-1.5 shadow-2xl space-y-0.5">
          {renderMenuRow(
            tool === 'door' && defaultOpeningType === 'door',
            <DoorOpen size={17} />,
            'Cửa đi 1 cánh',
            'D',
            () => {
              setDefaultOpeningType('door');
              setTool('door');
            }
          )}
          {renderMenuRow(
            tool === 'door' && defaultOpeningType === 'double-door',
            <DoorOpen size={17} />,
            'Cửa đi 2 cánh',
            '',
            () => {
              setDefaultOpeningType('double-door');
              setTool('door');
            }
          )}
          {renderMenuRow(
            tool === 'door' && defaultOpeningType === 'sliding-door',
            <DoorOpen size={17} />,
            'Cửa lùa',
            '',
            () => {
              setDefaultOpeningType('sliding-door');
              setTool('door');
            }
          )}
          {renderMenuRow(
            tool === 'window',
            <AppWindow size={17} />,
            'Cửa sổ',
            '',
            () => {
              setDefaultOpeningType('window');
              setTool('window');
            }
          )}
        </div>
      )}

      {openMenu === 'measure' && (
        <div className="pointer-events-auto mb-2 min-w-[190px] rounded-xl bg-[#242424] border border-[#444444] p-1.5 shadow-2xl space-y-0.5">
          {renderMenuRow(
            tool === 'measure' && measureMode === 'linear',
            <Ruler size={17} />,
            'Đo thẳng',
            '',
            () => {
              setMeasureMode('linear');
              setTool('measure');
            }
          )}
          {renderMenuRow(
            tool === 'measure' && measureMode === 'angle',
            <Compass size={17} />,
            'Đo góc',
            '',
            () => {
              setMeasureMode('angle');
              setTool('measure');
            }
          )}
        </div>
      )}

      {furnitureOpen &&
        createPortal(
          <div
            ref={panelRef}
            style={{ left: panelPos.x, top: panelPos.y }}
            className={`fixed z-40 flex flex-col rounded-xl bg-[#2c2c2c] border border-[#444444] shadow-[0_12px_40px_rgba(0,0,0,0.5)] overflow-hidden select-none ${
              furnViewMode === 'list' ? 'w-[280px] max-h-[72vh]' : 'w-[500px] max-h-[68vh]'
            }`}
          >
            {/* Illustrator-style draggable header bar */}
            <div
              onMouseDown={handlePanelHeaderDown}
              className="flex items-center justify-between px-2.5 py-2 border-b border-[#3f3f3f] bg-[#242424] cursor-grab active:cursor-grabbing shrink-0"
              title="Kéo thanh này để di chuyển bảng tự do"
            >
              <span className="text-[12.5px] font-semibold text-[#f0f0f0] flex items-center gap-1.5 min-w-0">
                <GripVertical size={14} className="text-[#8a8a8a] shrink-0" />
                <Armchair size={14} className="shrink-0" />
                <span className="truncate">Nội thất</span>
              </span>
              <div className="flex items-center gap-1 shrink-0">
                {/* Colored vs Stroke-only CAD layout toggle */}
                <button
                  type="button"
                  onClick={() =>
                    setFurnitureStyle(furnitureStyle === 'colored' ? 'stroke' : 'colored')
                  }
                  className={`flex items-center justify-center w-6 h-6 rounded-md border transition ${
                    furnitureStyle === 'stroke'
                      ? 'bg-[#e8e8e8] border-[#e8e8e8] text-[#181818]'
                      : 'bg-[#383838] border-[#444444] text-[#d4d4d4] hover:text-white hover:bg-[#464646]'
                  }`}
                  title={
                    furnitureStyle === 'colored'
                      ? 'Đang bật: Có màu sắc — Bấm để chuyển sang chỉ nét vẽ (CAD stroke)'
                      : 'Đang bật: Chỉ nét vẽ (CAD stroke) — Bấm để chuyển sang có màu sắc'
                  }
                >
                  {furnitureStyle === 'stroke' ? <Square size={12.5} /> : <Palette size={13} />}
                </button>

                {/* View mode toggle: Grid vs Vertical List */}
                <div className="flex items-center bg-[#383838] border border-[#444444] rounded-md p-0.5">
                  <button
                    type="button"
                    onClick={() => setFurnViewMode('grid')}
                    className={`p-1 rounded-[4px] transition ${
                      furnViewMode === 'grid'
                        ? 'bg-[#e8e8e8] text-[#181818]'
                        : 'text-[#a8a8a8] hover:text-white hover:bg-[#464646]'
                    }`}
                    title="Chế độ lưới"
                  >
                    <LayoutGrid size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFurnViewMode('list')}
                    className={`p-1 rounded-[4px] transition ${
                      furnViewMode === 'list'
                        ? 'bg-[#e8e8e8] text-[#181818]'
                        : 'text-[#a8a8a8] hover:text-white hover:bg-[#464646]'
                    }`}
                    title="Chế độ danh sách dọc"
                  >
                    <List size={12} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setFurnitureOpen(false)}
                  className="p-1 rounded-md text-[#a8a8a8] hover:text-white hover:bg-[#383838] transition"
                  title="Đóng bảng Nội thất"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            <div className="px-2.5 pt-2 shrink-0">
              <div className="flex items-center gap-1.5 h-8 bg-[#383838] rounded-lg px-2.5 focus-within:ring-1 focus-within:ring-[#0d99ff]">
                <Search size={13} className="text-[#9a9a9a] shrink-0" />
                <input
                  type="text"
                  value={furnSearch}
                  onChange={(e) => setFurnSearch(e.target.value)}
                  placeholder="Tìm đồ nội thất..."
                  className="w-full min-w-0 bg-transparent text-[12.5px] text-[#f0f0f0] outline-none placeholder:text-[#8a8a8a]"
                />
                {furnSearch && (
                  <button
                    type="button"
                    onClick={() => setFurnSearch('')}
                    className="text-[#9a9a9a] hover:text-white shrink-0"
                    title="Xóa tìm kiếm"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-1 px-2.5 py-2 border-b border-[#3f3f3f] shrink-0">
              <button
                type="button"
                onClick={() => setActiveCat('all')}
                className={`px-2 py-1 rounded-md text-[11.5px] font-medium transition ${
                  activeCat === 'all'
                    ? 'bg-[#e8e8e8] text-[#181818]'
                    : 'bg-[#383838] text-[#d4d4d4] hover:bg-[#464646]'
                }`}
              >
                Tất cả ({FURNITURE_CATALOG.length})
              </button>
              {(Object.keys(CATEGORY_LABELS) as FurnitureCategory[]).map((cat) => (
                <button
                  type="button"
                  key={cat}
                  onClick={() => setActiveCat(cat)}
                  className={`px-2 py-1 rounded-md text-[11.5px] font-medium transition ${
                    activeCat === cat
                      ? 'bg-[#e8e8e8] text-[#181818]'
                      : 'bg-[#383838] text-[#d4d4d4] hover:bg-[#464646]'
                  }`}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>

            {furnViewMode === 'grid' ? (
              <div className="flex-1 overflow-y-auto p-2 grid grid-cols-3 gap-1.5 min-h-0">
                {filteredCatalog.map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    draggable
                    onDragStart={(e) => handleDragStart(e, item)}
                    onClick={() => handleQuickAddFurniture(item)}
                    className="flex items-center gap-2 px-2 py-2 rounded-lg bg-[#383838] hover:bg-[#464646] border border-[#444444] transition text-left"
                    title={`Kéo vào bản vẽ hoặc click để thêm ${item.name}`}
                  >
                    <FurnitureIcon icon={item.icon} size={18} className="text-[#d4d4d4]" />
                    <span className="text-[12px] font-medium text-[#f0f0f0] leading-tight line-clamp-2">
                      {item.name}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-1.5 flex flex-col gap-1 min-h-0">
                {filteredCatalog.map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    draggable
                    onDragStart={(e) => handleDragStart(e, item)}
                    onClick={() => handleQuickAddFurniture(item)}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-[#383838] hover:bg-[#464646] border border-[#444444] transition text-left"
                    title={`Kéo vào bản vẽ hoặc click để thêm ${item.name}`}
                  >
                    <FurnitureIcon icon={item.icon} size={18} className="text-[#d4d4d4]" />
                    <span className="text-[12.5px] font-medium text-[#f0f0f0] truncate">
                      {item.name}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="px-3 py-1.5 border-t border-[#3f3f3f] text-[11px] text-[#9a9a9a] shrink-0">
              Kéo thanh tiêu đề để di chuyển • Bấm × để đóng.
            </div>
          </div>,
          document.body
        )}

      {openMenu === 'compass' && (
        <div className="pointer-events-auto mb-2.5 w-[320px] rounded-2xl bg-[#242424] border border-[#444444] shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2 border-b border-[#3a3a3a]">
            <span className="text-[13.5px] font-semibold text-[#f0f0f0] flex items-center gap-1.5">
              <Compass size={14} /> La Kinh &amp; Cửu Cung
            </span>
            <button
              onClick={() => setOpenMenu('none')}
              className="p-1 rounded-md text-[#999] hover:text-white hover:bg-[#383838]"
            >
              <X size={14} />
            </button>
          </div>
          <div className="p-2 space-y-1.5">
            <button
              onClick={() => {
                addCompass();
                setOpenMenu('none');
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg bg-[#333333] hover:bg-[#404040] border border-[#444444] text-[13.5px] text-[#f0f0f0] font-medium transition"
            >
              <Compass size={17} className="text-[#d4d4d4]" />
              <span className="flex-1 text-left">Thêm La Kinh 24 sơn hướng</span>
              <Plus size={14} className="text-[#999]" />
            </button>
            <button
              onClick={() => {
                addFlyingStar(true);
                setOpenMenu('none');
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg bg-[#333333] hover:bg-[#404040] border border-[#444444] text-[13.5px] text-[#f0f0f0] font-medium transition"
            >
              <Grid2X2 size={17} className="text-[#d4d4d4]" />
              <span className="flex-1 text-left">Thêm Cửu Cung Phi Tinh</span>
              <Plus size={14} className="text-[#999]" />
            </button>

            {(floor.compasses.length > 0 || floor.flyingStars.length > 0) && (
              <div className="pt-2 mt-1 border-t border-[#3a3a3a] space-y-1 max-h-40 overflow-y-auto">
                <div className="px-1 text-[11.5px] font-medium uppercase tracking-wider text-[#8a8a8a]">
                  Trên tầng hiện tại
                </div>
                {floor.compasses.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => {
                      selectSingle({ kind: 'compass', id: c.id }, false);
                      setOpenMenu('none');
                    }}
                    className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg bg-[#2c2c2c] hover:bg-[#383838] text-[12.5px] text-[#e0e0e0]"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Compass size={12} className="text-[#a8a8a8]" /> {c.name}
                    </span>
                    <span className="font-mono text-[11.5px] text-[#888]">{c.rotation}°</span>
                  </button>
                ))}
                {floor.flyingStars.map((fs) => (
                  <button
                    key={fs.id}
                    onClick={() => {
                      selectSingle({ kind: 'flyingStar', id: fs.id }, false);
                      setOpenMenu('none');
                    }}
                    className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg bg-[#2c2c2c] hover:bg-[#383838] text-[12.5px] text-[#e0e0e0]"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Grid2X2 size={12} className="text-[#a8a8a8]" /> {fs.name}
                    </span>
                    <span className="font-mono text-[11.5px] text-[#888]">
                      V{fs.period}·{Math.round(fs.facingDegree)}°
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Floating Dock (Figma UI3 style) */}
      <div className="pointer-events-auto flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#2c2c2c]/95 backdrop-blur-md border border-[#454545] shadow-[0_8px_32px_rgba(0,0,0,0.45)]">
        {/* 1. Select / Move (V) + Direct Select (A) */}
        <div className="flex items-center">
          <button
            onClick={() => {
              setTool('select');
              setAreaEditMode('scale');
              setOpenMenu('none');
            }}
            className={`${btnBase} w-11 rounded-r-none ${selectGroupActive ? btnActive : btnIdle}`}
            title="Chọn / Kéo (V)"
          >
            {areaEditMode === 'points' && selectGroupActive ? (
              <MousePointerClick size={21} />
            ) : (
              <MousePointer2 size={21} />
            )}
          </button>
          <button
            onClick={() => toggleMenu('select')}
            className={`${chevronBtn(selectGroupActive)} ${
              selectGroupActive ? 'bg-[#e8e8e8]' : ''
            }`}
            title="Mở rộng Chọn / Chỉnh điểm"
          >
            <ChevronDown size={13} />
          </button>
        </div>

        {/* 2. Room (M default) & Wall (L) */}
        <div className="flex items-center">
          <button
            onClick={() => {
              if (!roomGroupActive) setTool('room');
              setOpenMenu('none');
            }}
            className={`${btnBase} w-11 rounded-r-none ${roomGroupActive ? btnActive : btnIdle}`}
            title={tool === 'wall' ? 'Vẽ tường (L)' : 'Vẽ phòng (M)'}
          >
            {tool === 'wall' ? <PenLine size={21} /> : <Frame size={21} />}
          </button>
          <button
            onClick={() => toggleMenu('room')}
            className={`${chevronBtn(roomGroupActive)} ${
              roomGroupActive ? 'bg-[#e8e8e8]' : ''
            }`}
            title="Mở rộng Vẽ phòng / Tường"
          >
            <ChevronDown size={13} />
          </button>
        </div>

        {/* 3. Area Rect (R default) & Ellipse (O) */}
        <div className="flex items-center">
          <button
            onClick={() => {
              setAreaShape('rect');
              setTool('area');
              setOpenMenu('none');
            }}
            className={`${btnBase} w-11 rounded-r-none ${areaGroupActive ? btnActive : btnIdle}`}
            title={areaShape === 'ellipse' ? 'Diện tích Elip (O)' : 'Diện tích chữ nhật (R)'}
          >
            {areaShape === 'ellipse' ? <Circle size={21} /> : <Square size={21} strokeDasharray="3 2" />}
          </button>
          <button
            onClick={() => toggleMenu('area')}
            className={`${chevronBtn(areaGroupActive)} ${
              areaGroupActive ? 'bg-[#e8e8e8]' : ''
            }`}
            title="Mở rộng Vẽ diện tích"
          >
            <ChevronDown size={13} />
          </button>
        </div>

        {/* 4. Door (default) & Window */}
        <div className="flex items-center">
          <button
            onClick={() => {
              if (!doorGroupActive) {
                setDefaultOpeningType('door');
                setTool('door');
              }
              setOpenMenu('none');
            }}
            className={`${btnBase} w-11 rounded-r-none ${doorGroupActive ? btnActive : btnIdle}`}
            title={tool === 'window' ? 'Cửa sổ' : activeOpeningLabel[defaultOpeningType]}
          >
            {tool === 'window' ? <AppWindow size={21} /> : <DoorOpen size={21} />}
          </button>
          <button
            onClick={() => toggleMenu('door')}
            className={`${chevronBtn(doorGroupActive)} ${
              doorGroupActive ? 'bg-[#e8e8e8]' : ''
            }`}
            title="Mở rộng Đặt cửa"
          >
            <ChevronDown size={13} />
          </button>
        </div>

        {/* 5. Measure */}
        <div className="flex items-center">
          <button
            onClick={() => {
              setTool('measure');
              setOpenMenu('none');
            }}
            className={`${btnBase} w-11 rounded-r-none ${measureGroupActive ? btnActive : btnIdle}`}
            title="Đo khoảng cách"
          >
            <Ruler size={21} />
          </button>
          <button
            onClick={() => toggleMenu('measure')}
            className={`${chevronBtn(measureGroupActive)} ${
              measureGroupActive ? 'bg-[#e8e8e8]' : ''
            }`}
            title="Mở rộng Đo thẳng / Đo góc"
          >
            <ChevronDown size={13} />
          </button>
        </div>

        {/* 6. Text (T) */}
        <button
          onClick={() => {
            setTool('label');
            setOpenMenu('none');
          }}
          className={`${btnBase} w-11 ${textGroupActive ? btnActive : btnIdle}`}
          title="Ghi chú (T)"
        >
          <Type size={21} />
        </button>

        <div className="w-px h-6 bg-[#444444] mx-0.5" />

        {/* 7. Furniture & Altar Catalog (persistent popup) */}
        <button
          onClick={() => {
            setFurnitureOpen((prev) => !prev);
            setOpenMenu('none');
          }}
          className={`${btnBase} w-11 ${furnitureOpen ? btnActive : btnIdle}`}
          title="Nội thất"
        >
          <Armchair size={21} />
        </button>

        {/* 8. Compass & Flying Stars (no shortcut) */}
        <button
          onClick={() => toggleMenu('compass')}
          className={`${btnBase} w-11 ${openMenu === 'compass' ? btnActive : btnIdle}`}
          title="La Kinh & Cửu Cung Phi Tinh"
        >
          <Compass size={21} />
        </button>

        <div className="w-px h-6 bg-[#444444] mx-0.5" />

        {/* 9. Hand / Pan */}
        <button
          onClick={() => {
            setTool('pan');
            setOpenMenu('none');
          }}
          className={`${btnBase} w-11 ${panActive ? btnActive : btnIdle}`}
          title="Kéo vùng nhìn (Space)"
        >
          <Hand size={21} />
        </button>
      </div>
    </div>
  );
};
