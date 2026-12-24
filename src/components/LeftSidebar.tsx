import React, { useState } from 'react';
import {
  DoorOpen,
  Hand,
  MousePointer2,
  PenLine,
  Ruler,
  Square,
  Type,
  AppWindow,
} from 'lucide-react';
import { usePlanStore } from '../store/usePlanStore';
import { CATEGORY_LABELS, FURNITURE_CATALOG } from '../data/catalog';
import { FurnitureCategory, FurnitureCatalogItem, OpeningType, Tool } from '../types';
import { formatLength } from '../utils/units';

const TOOLS: { id: Tool; label: string; shortcut: string; icon: React.ReactNode }[] = [
  { id: 'select', label: 'Chọn / Kéo', shortcut: 'V', icon: <MousePointer2 size={16} /> },
  { id: 'wall', label: 'Vẽ tường', shortcut: 'W', icon: <PenLine size={16} /> },
  { id: 'room', label: 'Vẽ phòng', shortcut: '', icon: <Square size={16} /> },
  { id: 'door', label: 'Đặt cửa đi', shortcut: 'D', icon: <DoorOpen size={16} /> },
  { id: 'window', label: 'Cửa sổ', shortcut: '', icon: <AppWindow size={16} /> },
  { id: 'measure', label: 'Đo khoảng cách', shortcut: 'M', icon: <Ruler size={16} /> },
  { id: 'label', label: 'Ghi chú', shortcut: '', icon: <Type size={16} /> },
  { id: 'pan', label: 'Kéo vùng nhìn', shortcut: 'Space', icon: <Hand size={16} /> },
];

interface LeftSidebarProps {
  mode?: 'sidebar' | 'tools-only' | 'catalog-only';
  onActionDone?: () => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({ mode = 'sidebar', onActionDone }) => {
  const [activeCat, setActiveCat] = useState<FurnitureCategory | 'all'>('all');

  const tool = usePlanStore((s) => s.tool);
  const unit = usePlanStore((s) => s.project.unit);
  const camera = usePlanStore((s) => s.camera);
  const defaultWallThickness = usePlanStore((s) => s.defaultWallThickness);
  const defaultOpeningType = usePlanStore((s) => s.defaultOpeningType);

  const setTool = usePlanStore((s) => s.setTool);
  const setDefaultWallThickness = usePlanStore((s) => s.setDefaultWallThickness);
  const setDefaultOpeningType = usePlanStore((s) => s.setDefaultOpeningType);
  const addFurnitureFromCatalog = usePlanStore((s) => s.addFurnitureFromCatalog);

  const filtered =
    activeCat === 'all' ? FURNITURE_CATALOG : FURNITURE_CATALOG.filter((item) => item.category === activeCat);

  const handleDragStart = (e: React.DragEvent<HTMLButtonElement>, item: FurnitureCatalogItem) => {
    e.dataTransfer.setData('application/floorplan-item', JSON.stringify(item));
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleQuickAdd = (item: FurnitureCatalogItem) => {
    addFurnitureFromCatalog(item, Math.round(camera.x), Math.round(camera.y));
    setTool('select');
    onActionDone?.();
  };

  const showTools = mode === 'sidebar' || mode === 'tools-only';
  const showCatalog = mode === 'sidebar' || mode === 'catalog-only';

  return (
    <aside className={`${mode === 'sidebar' ? 'w-60 border-r border-slate-800' : 'w-full'} shrink-0 bg-slate-900 flex flex-col h-full overflow-hidden`}>
      {/* Drawing tools */}
      {showTools && <div className="p-2.5 border-b border-slate-800">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2 px-1">
          Công cụ vẽ
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setTool(t.id);
                onActionDone?.();
              }}
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-medium border transition text-left ${
                tool === t.id
                  ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                  : 'bg-slate-950/50 border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
              title={t.shortcut ? `${t.label} (${t.shortcut})` : t.label}
            >
              {t.icon}
              <span className="truncate">{t.label}</span>
            </button>
          ))}
        </div>

        {/* Context options for wall / door */}
        {(tool === 'wall' || tool === 'room') && (
          <div className="mt-2.5 pt-2 border-t border-slate-800/80">
            <div className="text-[11px] text-slate-400 mb-1">Độ dày tường</div>
            <div className="flex gap-1">
              {[10, 15, 20].map((t) => (
                <button
                  key={t}
                  onClick={() => setDefaultWallThickness(t)}
                  className={`flex-1 py-1 rounded text-[11px] font-semibold border ${
                    defaultWallThickness === t
                      ? 'bg-sky-500 text-slate-950 border-sky-400'
                      : 'bg-slate-950/50 text-slate-300 border-slate-700 hover:bg-slate-800'
                  }`}
                >
                  {formatLength(t, unit)}
                </button>
              ))}
            </div>
          </div>
        )}

        {tool === 'door' && (
          <div className="mt-2.5 pt-2 border-t border-slate-800/80">
            <div className="text-[11px] text-slate-400 mb-1">Loại cửa</div>
            <div className="flex gap-1">
              {(
                [
                  { id: 'door', label: '1 cánh' },
                  { id: 'double-door', label: '2 cánh' },
                  { id: 'sliding-door', label: 'Cửa lùa' },
                ] as { id: OpeningType; label: string }[]
              ).map((o) => (
                <button
                  key={o.id}
                  onClick={() => setDefaultOpeningType(o.id)}
                  className={`flex-1 py-1 rounded text-[11px] font-medium border ${
                    defaultOpeningType === o.id
                      ? 'bg-sky-500 text-slate-950 border-sky-400'
                      : 'bg-slate-950/50 text-slate-300 border-slate-700 hover:bg-slate-800'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>}

      {/* Furniture & Altar Library */}
      {showCatalog && <div className="flex flex-col flex-1 min-h-0">
        <div className="px-3 pt-2.5 pb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Nội thất & Đồ thờ
          </span>
          <span className="text-[10px] text-slate-500">Kéo thả / Nhấn</span>
        </div>

        {/* Category pills */}
        <div className="px-2.5 pb-2 flex flex-wrap gap-1">
          <button
            onClick={() => setActiveCat('all')}
            className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
              activeCat === 'all'
                ? 'bg-sky-500 text-slate-950 border-sky-400'
                : 'border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            Tất cả
          </button>
          {(Object.keys(CATEGORY_LABELS) as FurnitureCategory[]).map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCat(cat)}
              className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                activeCat === cat
                  ? cat === 'altar'
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-sky-500 text-slate-950 border-sky-400'
                  : cat === 'altar'
                    ? 'border-amber-500/40 text-amber-300 hover:bg-amber-500/10'
                    : 'border-slate-700 text-slate-400 hover:text-slate-200'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        {/* Items list */}
        <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-1.5">
          {filtered.map((item) => (
            <button
              key={item.type}
              draggable
              onDragStart={(e) => handleDragStart(e, item)}
              onClick={() => handleQuickAdd(item)}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-600 transition text-left cursor-grab active:cursor-grabbing"
              title="Kéo thả vào mặt bằng hoặc nhấn để thêm ở giữa màn hình"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-3.5 h-3.5 rounded-sm border shrink-0"
                  style={{ backgroundColor: item.color, borderColor: item.stroke }}
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-200 truncate">{item.name}</div>
                  <div className="text-[10px] text-slate-500">
                    {formatLength(item.width, unit, false)} × {formatLength(item.depth, unit)}
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>}
    </aside>
  );
};
