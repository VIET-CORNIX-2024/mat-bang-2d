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
    <div className="flex items-center justify-between h-8 px-2 bg-[#232931] border-t border-[#4e5868] shrink-0">
      <div className="flex items-end gap-0 h-full overflow-x-auto pt-1">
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
              className={`h-full px-3 text-[11px] font-medium border border-b-0 transition shrink-0 flex items-center ${
                active
                  ? 'bg-[#38414e] border-[#5b6678] border-t-[#5fa8ff] border-t-2 text-white'
                  : 'bg-[#2a313b] border-[#3d4654] text-[#b0b7c3] hover:bg-[#323a46] hover:text-[#e8eaed]'
              }`}
              title="Nhấn đúp để đổi tên tầng"
            >
              {floor.name}
            </button>
          );
        })}

        <button
          onClick={addFloor}
          className="h-full flex items-center gap-1 px-2 text-[11px] text-[#cfd4dc] hover:bg-[#38414e] border-t border-r border-transparent hover:border-[#4e5868]"
          title="Thêm tầng mới"
        >
          <Plus size={13} />
          <span>Thêm tầng</span>
        </button>

        <button
          onClick={duplicateFloor}
          className="h-full px-2 flex items-center text-[#b0b7c3] hover:bg-[#38414e] hover:text-white"
          title="Nhân đôi tầng hiện tại"
        >
          <Copy size={12} />
        </button>

        {project.floors.length > 1 && (
          <button
            onClick={() => {
              if (window.confirm('Xóa tầng đang chọn?')) deleteFloor(project.activeFloorId);
            }}
            className="h-full px-2 flex items-center text-[#b0b7c3] hover:bg-[#6b2a2a] hover:text-[#ffb4b4]"
            title="Xóa tầng hiện tại"
          >
            <Trash2 size={12} />
          </button>
        )}
      </div>

      <div className="text-[11px] text-[#8d96a5] hidden sm:block pr-1">
        Nhấn đúp tên tầng để đổi tên | Tự động lưu trình duyệt
      </div>
    </div>
  );
};
