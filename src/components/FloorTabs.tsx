import React from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { usePlanStore } from '../store/usePlanStore';

export const FloorTabs: React.FC = () => {
  const project = usePlanStore((s) => s.project);
  const setActiveFloor = usePlanStore((s) => s.setActiveFloor);
  const addFloor = usePlanStore((s) => s.addFloor);
  const duplicateFloor = usePlanStore((s) => s.duplicateFloor);
  const renameFloor = usePlanStore((s) => s.renameFloor);
  const deleteFloor = usePlanStore((s) => s.deleteFloor);

  return (
    <div className="flex items-center justify-between h-9 px-3 bg-slate-900 border-t border-slate-800 shrink-0">
      <div className="flex items-center gap-1 overflow-x-auto">
        {project.floors.map((floor) => {
          const active = floor.id === project.activeFloorId;
          return (
            <button
              key={floor.id}
              onClick={() => setActiveFloor(floor.id)}
              onDoubleClick={() => {
                const name = window.prompt('Đổi tên tầng:', floor.name);
                if (name && name.trim()) renameFloor(floor.id, name.trim());
              }}
              className={`px-3 py-1 rounded text-xs font-medium border transition shrink-0 ${
                active
                  ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                  : 'border-transparent text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
              title="Nhấn đúp để đổi tên tầng"
            >
              {floor.name}
            </button>
          );
        })}

        <button
          onClick={addFloor}
          className="flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-300 hover:bg-slate-800"
          title="Thêm tầng mới"
        >
          <Plus size={13} />
          <span>Thêm tầng</span>
        </button>

        <button
          onClick={duplicateFloor}
          className="p-1 rounded text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          title="Nhân đôi tầng hiện tại"
        >
          <Copy size={13} />
        </button>

        {project.floors.length > 1 && (
          <button
            onClick={() => {
              if (window.confirm('Xóa tầng đang chọn?')) deleteFloor(project.activeFloorId);
            }}
            className="p-1 rounded text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
            title="Xóa tầng hiện tại"
          >
            <Trash2 size={13} />
          </button>
        )}
      </div>

      <div className="text-[11px] text-slate-500 hidden sm:block">
        Nhấn đúp tên tầng để đổi tên • Tự động lưu trình duyệt
      </div>
    </div>
  );
};
