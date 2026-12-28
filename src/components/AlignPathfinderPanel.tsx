import React, { useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  Combine,
  Merge,
  Scissors,
  SquareDashedBottom,
  SquareSplitHorizontal,
} from 'lucide-react';
import { usePlanStore } from '../store/usePlanStore';
import { AlignMode } from '../types';
import { fromCm, toCm } from '../utils/units';
import { SmartNumberInput } from './SmartNumberInput';

/**
 * Separate always-visible Align & Pathfinder sections (Figma right-sidebar style,
 * stacked vertically with crisp hairline dividers — no tab switching needed).
 */
export const AlignPathfinderPanel: React.FC = () => {
  const [alignTo, setAlignTo] = useState<'selection' | 'house' | 'key'>('selection');
  const [spacingCm, setSpacingCm] = useState<number>(20);

  const selection = usePlanStore((s) => s.selection);
  const keyObject = usePlanStore((s) => s.keyObject);
  const setKeyObject = usePlanStore((s) => s.setKeyObject);
  const unit = usePlanStore((s) => s.project.unit);
  const floor = usePlanStore(
    (s) => s.project.floors.find((f) => f.id === s.project.activeFloorId) || s.project.floors[0]
  );

  const alignSelected = usePlanStore((s) => s.alignSelected);
  const distributeSelected = usePlanStore((s) => s.distributeSelected);
  const distributeSpacing = usePlanStore((s) => s.distributeSpacing);
  const uniteSelectedWallsAction = usePlanStore((s) => s.uniteSelectedWallsAction);
  const uniteAllCollinearWalls = usePlanStore((s) => s.uniteAllCollinearWalls);
  const splitSelectedWallsAtIntersections = usePlanStore((s) => s.splitSelectedWallsAtIntersections);
  const splitSelectedWallMidpoint = usePlanStore((s) => s.splitSelectedWallMidpoint);
  const uniteSelectedAreas = usePlanStore((s) => s.uniteSelectedAreas);
  const intersectSelectedAreas = usePlanStore((s) => s.intersectSelectedAreas);
  const minusFrontSelectedAreas = usePlanStore((s) => s.minusFrontSelectedAreas);

  const selCount = selection.length;
  const isSingleOpening = selCount === 1 && selection[0].kind === 'opening';
  const wallSelCount = selection.filter((s) => s.kind === 'wall').length;
  const areaSelCount = selection.filter((s) => s.kind === 'area').length;

  const effectiveAlignTo = keyObject ? 'key' : alignTo;
  const canAlign = isSingleOpening || (effectiveAlignTo === 'house' ? selCount >= 1 : selCount >= 2);
  const canDistribute = selCount >= 3;
  const canSpacing = selCount >= 2;
  const precision = unit === 'm' ? 2 : 1;
  const canUnite = wallSelCount >= 2 || areaSelCount >= 2;
  const canAreaBool = areaSelCount >= 2;
  const canSplitIntersect = wallSelCount >= 2;
  const canSplitMid = wallSelCount >= 1;
  const canUniteAllWalls = floor.walls.length >= 2;

  const alignButtons: { mode: AlignMode; label: string; icon: React.ReactNode }[] = [
    { mode: 'left', label: 'Căn trái', icon: <AlignStartVertical size={16} /> },
    { mode: 'center-x', label: 'Giữa ngang', icon: <AlignCenterVertical size={16} /> },
    { mode: 'right', label: 'Căn phải', icon: <AlignEndVertical size={16} /> },
    { mode: 'top', label: 'Căn trên', icon: <AlignStartHorizontal size={16} /> },
    { mode: 'center-y', label: 'Giữa dọc', icon: <AlignCenterHorizontal size={16} /> },
    { mode: 'bottom', label: 'Căn dưới', icon: <AlignEndHorizontal size={16} /> },
  ];

  return (
    <>
      {/* 1. Align Section (always visible on top) */}
      <div className="py-3 border-b border-[#3f3f3f] space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-semibold text-[#f0f0f0]">Align</span>
          <div className="flex bg-[#242424] rounded-md p-0.5 border border-[#3a3a3a]">
            <button
              onClick={() => {
                setKeyObject(null);
                setAlignTo('selection');
              }}
              className={`px-2 py-0.5 rounded-[5px] text-[11px] transition ${
                effectiveAlignTo === 'selection'
                  ? 'bg-[#e8e8e8] text-[#181818] font-medium'
                  : 'text-[#9a9a9a] hover:text-white'
              }`}
              title="Căn theo các đối tượng đang chọn"
            >
              Chọn
            </button>
            <button
              onClick={() => {
                setKeyObject(null);
                setAlignTo('house');
              }}
              className={`px-2 py-0.5 rounded-[5px] text-[11px] transition ${
                effectiveAlignTo === 'house'
                  ? 'bg-[#e8e8e8] text-[#181818] font-medium'
                  : 'text-[#9a9a9a] hover:text-white'
              }`}
              title="Căn theo khung nhà"
            >
              Nhà
            </button>
            <button
              onClick={() => {
                if (selCount >= 2 && !keyObject) setKeyObject(selection[0]);
                setAlignTo('key');
              }}
              className={`px-2 py-0.5 rounded-[5px] text-[11px] transition ${
                effectiveAlignTo === 'key'
                  ? 'bg-[#e8e8e8] text-[#181818] font-medium'
                  : 'text-[#9a9a9a] hover:text-white'
              }`}
              title="Căn theo đối tượng chuẩn"
            >
              Chuẩn
            </button>
          </div>
        </div>

        <div className="grid grid-cols-6 gap-1">
          {alignButtons.map((ab) => (
            <button
              key={ab.mode}
              disabled={!canAlign}
              onClick={() => alignSelected(ab.mode, effectiveAlignTo)}
              className="flex items-center justify-center py-2 rounded-md bg-[#383838] hover:bg-[#e8e8e8] hover:text-[#181818] disabled:opacity-30 disabled:hover:bg-[#383838] disabled:hover:text-[#e0e0e0] text-[#e0e0e0] transition"
              title={ab.label}
            >
              {ab.icon}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex gap-1 shrink-0">
            <button
              disabled={!canDistribute}
              onClick={() => distributeSelected('x')}
              className="px-2 py-1.5 rounded-md bg-[#383838] hover:bg-[#4a4a4a] disabled:opacity-30 text-[#e0e0e0] transition"
              title="Phân đều ngang (≥3 đối tượng)"
            >
              <AlignHorizontalDistributeCenter size={15} />
            </button>
            <button
              disabled={!canDistribute}
              onClick={() => distributeSelected('y')}
              className="px-2 py-1.5 rounded-md bg-[#383838] hover:bg-[#4a4a4a] disabled:opacity-30 text-[#e0e0e0] transition"
              title="Phân đều dọc (≥3 đối tượng)"
            >
              <AlignVerticalDistributeCenter size={15} />
            </button>
          </div>

          <div className="flex items-center gap-1 flex-1 min-w-0">
            <button
              disabled={!canSpacing}
              onClick={() => distributeSpacing('x', spacingCm)}
              className="px-1.5 py-1.5 rounded-md bg-[#383838] hover:bg-[#4a4a4a] disabled:opacity-30 text-[11px] text-[#d4d4d4] shrink-0"
              title="Khoảng cách ngang đều"
            >
              X
            </button>
            <button
              disabled={!canSpacing}
              onClick={() => distributeSpacing('y', spacingCm)}
              className="px-1.5 py-1.5 rounded-md bg-[#383838] hover:bg-[#4a4a4a] disabled:opacity-30 text-[11px] text-[#d4d4d4] shrink-0"
              title="Khoảng cách dọc đều"
            >
              Y
            </button>
            <SmartNumberInput
              value={fromCm(spacingCm, unit)}
              min={0}
              precision={precision}
              onCommit={(v) => setSpacingCm(Math.max(0, toCm(v, unit)))}
              className="flex-1 min-w-0 bg-[#383838] border border-[#444444] rounded-md px-2 py-1 text-[12px] font-mono text-[#f0f0f0] outline-none focus:border-[#707070]"
            />
          </div>
        </div>
      </div>

      {/* 2. Pathfinder Section (6 icons: 3 top, 3 bottom) */}
      <div className="py-3 border-b border-[#3f3f3f] space-y-2">
        <div className="text-[13px] font-semibold text-[#f0f0f0]">Pathfinder</div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            disabled={!canUnite}
            onClick={() => {
              if (wallSelCount >= 2) uniteSelectedWallsAction();
              else if (areaSelCount >= 2) uniteSelectedAreas();
            }}
            className="flex flex-col items-center justify-center gap-1 py-2 rounded-md bg-[#383838] hover:bg-[#464646] disabled:opacity-30 text-[#e5e5e5] transition"
            title="Hợp nhất — Gộp nhiều tường hoặc vùng diện tích đang chọn thành một"
          >
            <Combine size={15} />
            <span className="text-[11px] leading-none">Hợp nhất</span>
          </button>
          <button
            disabled={!canAreaBool}
            onClick={minusFrontSelectedAreas}
            className="flex flex-col items-center justify-center gap-1 py-2 rounded-md bg-[#383838] hover:bg-[#464646] disabled:opacity-30 text-[#e5e5e5] transition"
            title="Trừ vùng — Trừ vùng diện tích thứ 2 khỏi vùng thứ 1"
          >
            <SquareDashedBottom size={15} />
            <span className="text-[11px] leading-none">Trừ vùng</span>
          </button>
          <button
            disabled={!canAreaBool}
            onClick={intersectSelectedAreas}
            className="flex flex-col items-center justify-center gap-1 py-2 rounded-md bg-[#383838] hover:bg-[#464646] disabled:opacity-30 text-[#e5e5e5] transition"
            title="Giao nhau — Chỉ giữ lại phần giao nhau của các vùng diện tích đang chọn"
          >
            <Combine size={15} className="rotate-45" />
            <span className="text-[11px] leading-none">Giao nhau</span>
          </button>
          <button
            disabled={!canSplitIntersect}
            onClick={splitSelectedWallsAtIntersections}
            className="flex flex-col items-center justify-center gap-1 py-2 rounded-md bg-[#383838] hover:bg-[#464646] disabled:opacity-30 text-[#e5e5e5] transition"
            title="Cắt giao — Tách các đoạn tường bắt chéo nhau (chữ X / dấu +) tại điểm giao"
          >
            <Scissors size={15} />
            <span className="text-[11px] leading-none">Cắt giao</span>
          </button>
          <button
            disabled={!canSplitMid}
            onClick={splitSelectedWallMidpoint}
            className="flex flex-col items-center justify-center gap-1 py-2 rounded-md bg-[#383838] hover:bg-[#464646] disabled:opacity-30 text-[#e5e5e5] transition"
            title="Chia đôi — Cắt mỗi tường đang chọn thành 2 đoạn bằng nhau tại trung điểm"
          >
            <SquareSplitHorizontal size={15} />
            <span className="text-[11px] leading-none">Chia đôi</span>
          </button>
          <button
            disabled={!canUniteAllWalls}
            onClick={uniteAllCollinearWalls}
            className="flex flex-col items-center justify-center gap-1 py-2 rounded-md bg-[#383838] hover:bg-[#464646] disabled:opacity-30 text-[#e5e5e5] transition"
            title="Hợp nối tiếp — Gộp tất cả các đoạn tường thẳng hàng nối tiếp trên tầng thành một đoạn"
          >
            <Merge size={15} />
            <span className="text-[11px] leading-none">Hợp nối</span>
          </button>
        </div>
      </div>
    </>
  );
};
