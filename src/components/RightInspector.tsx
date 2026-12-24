import React from 'react';
import {
  Compass,
  Copy,
  FlipHorizontal,
  FlipVertical,
  Grid2X2,
  Group,
  Lock,
  Maximize2,
  RotateCw,
  Trash2,
  Ungroup,
  Unlock,
} from 'lucide-react';
import { usePlanStore } from '../store/usePlanStore';
import { dist, formatLength, fromCm, toCm } from '../utils/units';
import { getBearingInfo, normalizeAngle } from '../data/fengshui';
import { calculateFlyingStars } from '../data/flyingStars';
import { OpeningType } from '../types';
import { SmartNumberInput } from './SmartNumberInput';

interface RightInspectorProps {
  drawer?: boolean;
}

export const RightInspector: React.FC<RightInspectorProps> = ({ drawer = false }) => {
  const project = usePlanStore((s) => s.project);
  const selection = usePlanStore((s) => s.selection);
  const gridSize = usePlanStore((s) => s.gridSize);

  const setGridSize = usePlanStore((s) => s.setGridSize);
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
  const addCompass = usePlanStore((s) => s.addCompass);
  const updateCompass = usePlanStore((s) => s.updateCompass);
  const deleteCompass = usePlanStore((s) => s.deleteCompass);
  const addFlyingStar = usePlanStore((s) => s.addFlyingStar);
  const updateFlyingStar = usePlanStore((s) => s.updateFlyingStar);
  const fitFlyingStarToHouse = usePlanStore((s) => s.fitFlyingStarToHouse);
  const deleteFlyingStar = usePlanStore((s) => s.deleteFlyingStar);
  const groupSelected = usePlanStore((s) => s.groupSelected);
  const ungroupSelected = usePlanStore((s) => s.ungroupSelected);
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
  const selectedCompass = single?.kind === 'compass' ? floor.compasses.find((c) => c.id === single.id) : null;
  const selectedFS = single?.kind === 'flyingStar' ? floor.flyingStars.find((fs) => fs.id === single.id) : null;

  const hasGroupInSelection = selection.some((sel) => {
    if (sel.kind === 'wall') return Boolean(floor.walls.find((x) => x.id === sel.id)?.groupId);
    if (sel.kind === 'furniture') return Boolean(floor.furniture.find((x) => x.id === sel.id)?.groupId);
    if (sel.kind === 'label') return Boolean(floor.labels.find((x) => x.id === sel.id)?.groupId);
    if (sel.kind === 'measure') return Boolean(floor.measures.find((x) => x.id === sel.id)?.groupId);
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

  return (
    <aside className={`${drawer ? 'w-full' : 'w-72 border-l border-slate-800'} shrink-0 bg-slate-900 flex flex-col h-full overflow-y-auto p-3 space-y-4`}>
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
          Thuộc tính
        </div>

        {/* Multi-selection panel with Group / Ungroup */}
        {selection.length > 1 && (
          <div className="space-y-2.5 bg-sky-950/30 border border-sky-500/40 rounded-lg p-2.5">
            <div className="text-xs font-semibold text-sky-300">
              Đang chọn {selection.length} đối tượng
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={groupSelected}
                className="flex items-center justify-center gap-1 py-1.5 rounded bg-indigo-500/25 hover:bg-indigo-500/35 border border-indigo-400/40 text-xs font-medium text-indigo-200"
                title="Nhóm các đối tượng đã chọn (Ctrl+G)"
              >
                <Group size={13} /> Nhóm (G)
              </button>
              <button
                onClick={ungroupSelected}
                disabled={!hasGroupInSelection}
                className="flex items-center justify-center gap-1 py-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-xs font-medium text-slate-200"
                title="Bỏ nhóm (Ctrl+Shift+G)"
              >
                <Ungroup size={13} /> Bỏ nhóm
              </button>
              <button
                onClick={duplicateSelected}
                className="flex items-center justify-center gap-1 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100"
                title="Nhân đôi nhóm (Ctrl+D)"
              >
                <Copy size={13} /> Nhân đôi
              </button>
              <button
                onClick={deleteSelected}
                className="flex items-center justify-center gap-1 py-1.5 rounded bg-rose-500/20 hover:bg-rose-500/30 text-xs font-medium text-rose-300"
                title="Xóa nhóm (Del)"
              >
                <Trash2 size={13} /> Xóa
              </button>
            </div>
          </div>
        )}

        {/* Single Wall */}
        {selectedWall && (
          <div className="space-y-2.5 bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-sky-300">Tường</span>
              <div className="flex items-center gap-1">
                <button onClick={duplicateSelected} className="p-1 rounded text-slate-300 hover:bg-slate-800" title="Nhân đôi (Ctrl+D)">
                  <Copy size={13} />
                </button>
                <button onClick={() => deleteWall(selectedWall.id)} className="p-1 rounded text-rose-400 hover:bg-rose-500/15" title="Xóa tường">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Chiều dài ({unit})</label>
              <SmartNumberInput
                value={fromCm(dist(selectedWall.x1, selectedWall.y1, selectedWall.x2, selectedWall.y2), unit)}
                min={fromCm(1, unit)}
                precision={precision}
                onCommit={(v) => setWallLength(toCm(v, unit))}
                className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-100 outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Độ dày ({unit})</label>
              <SmartNumberInput
                value={fromCm(selectedWall.thickness, unit)}
                min={fromCm(1, unit)}
                precision={precision}
                onCommit={(v) => updateWall(selectedWall.id, { thickness: Math.max(1, toCm(v, unit)) }, true)}
                className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-100 outline-none focus:border-sky-500"
              />
            </div>
          </div>
        )}

        {/* Single Opening */}
        {selectedOpening && (
          <div className="space-y-2.5 bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-sky-300">Cửa</span>
              <button onClick={() => deleteOpening(selectedOpening.id)} className="p-1 rounded text-rose-400 hover:bg-rose-500/15" title="Xóa cửa">
                <Trash2 size={14} />
              </button>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Loại cửa</label>
              <select
                value={selectedOpening.type}
                onChange={(e) => updateOpening(selectedOpening.id, { type: e.target.value as OpeningType }, true)}
                className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 outline-none"
              >
                <option value="door">Cửa đi 1 cánh</option>
                <option value="double-door">Cửa đi 2 cánh</option>
                <option value="sliding-door">Cửa lùa</option>
                <option value="window">Cửa sổ</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Chiều rộng ({unit})</label>
              <SmartNumberInput
                value={fromCm(selectedOpening.width, unit)}
                min={fromCm(5, unit)}
                precision={precision}
                onCommit={(v) => updateOpening(selectedOpening.id, { width: Math.max(5, toCm(v, unit)) }, true)}
                className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-100 outline-none focus:border-sky-500"
              />
            </div>
            {selectedOpening.type !== 'window' && selectedOpening.type !== 'sliding-door' && (
              <div className="flex gap-1.5">
                {selectedOpening.type === 'door' && (
                  <button
                    onClick={() => updateOpening(selectedOpening.id, { flipH: !selectedOpening.flipH }, true)}
                    className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200"
                  >
                    <FlipHorizontal size={13} /> Đổi bản lề
                  </button>
                )}
                <button
                  onClick={() => updateOpening(selectedOpening.id, { flipV: !selectedOpening.flipV }, true)}
                  className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200"
                >
                  <FlipVertical size={13} /> Mở ngược
                </button>
              </div>
            )}
          </div>
        )}

        {/* Single Furniture */}
        {selectedFurniture && (
          <div className="space-y-2.5 bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-sky-300 truncate">{selectedFurniture.name}</span>
              <div className="flex items-center gap-1">
                <button onClick={duplicateSelected} className="p-1 rounded text-slate-300 hover:bg-slate-800" title="Nhân đôi (Ctrl+D)">
                  <Copy size={13} />
                </button>
                <button onClick={() => deleteFurniture(selectedFurniture.id)} className="p-1 rounded text-rose-400 hover:bg-rose-500/15" title="Xóa">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Tên hiển thị</label>
              <input
                type="text"
                value={selectedFurniture.name}
                onChange={(e) => updateFurniture(selectedFurniture.id, { name: e.target.value })}
                className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Rộng ({unit})</label>
                <SmartNumberInput
                  value={fromCm(selectedFurniture.width, unit)}
                  min={fromCm(1, unit)}
                  precision={precision}
                  onCommit={(v) => updateFurniture(selectedFurniture.id, { width: Math.max(1, toCm(v, unit)) }, true)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-100 outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Sâu ({unit})</label>
                <SmartNumberInput
                  value={fromCm(selectedFurniture.depth, unit)}
                  min={fromCm(1, unit)}
                  precision={precision}
                  onCommit={(v) => updateFurniture(selectedFurniture.id, { depth: Math.max(1, toCm(v, unit)) }, true)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-100 outline-none focus:border-sky-500"
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                <span>Góc xoay</span>
                <span className="font-mono text-sky-300">{selectedFurniture.rotation}°</span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="range"
                  min={0}
                  max={359}
                  value={selectedFurniture.rotation}
                  onChange={(e) => updateFurniture(selectedFurniture.id, { rotation: Number(e.target.value) })}
                  className="flex-1 accent-sky-500"
                />
                <button onClick={() => rotateFurniture(selectedFurniture.id, 90)} className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200" title="Xoay 90° (R)">
                  <RotateCw size={13} />
                </button>
              </div>
            </div>
            <div className="text-[10px] text-slate-500">
              Mẹo: kéo 4 ô vuông ở góc để phóng to/thu nhỏ tự do (giữ Shift để giữ tỷ lệ).
            </div>
          </div>
        )}

        {/* Single Label */}
        {selectedLabel && (
          <div className="space-y-2.5 bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-sky-300">Ghi chú</span>
              <div className="flex items-center gap-1">
                <button onClick={duplicateSelected} className="p-1 rounded text-slate-300 hover:bg-slate-800" title="Nhân đôi (Ctrl+D)">
                  <Copy size={13} />
                </button>
                <button onClick={() => deleteLabel(selectedLabel.id)} className="p-1 rounded text-rose-400 hover:bg-rose-500/15">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <input
              type="text"
              value={selectedLabel.text}
              onChange={(e) => updateLabel(selectedLabel.id, { text: e.target.value })}
              className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
            />
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Cỡ chữ</label>
              <input
                type="range"
                min={10}
                max={48}
                value={selectedLabel.fontSize}
                onChange={(e) => updateLabel(selectedLabel.id, { fontSize: Number(e.target.value) })}
                className="w-full accent-sky-500"
              />
            </div>
          </div>
        )}

        {/* Single Measure */}
        {selectedMeasure && (
          <div className="space-y-2 bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-300">Đường đo</span>
              <div className="flex items-center gap-1">
                <button onClick={duplicateSelected} className="p-1 rounded text-slate-300 hover:bg-slate-800" title="Nhân đôi (Ctrl+D)">
                  <Copy size={13} />
                </button>
                <button onClick={() => deleteMeasure(selectedMeasure.id)} className="p-1 rounded text-rose-400 hover:bg-rose-500/15">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <div className="text-sm font-mono font-bold text-amber-200">
              {formatLength(dist(selectedMeasure.x1, selectedMeasure.y1, selectedMeasure.x2, selectedMeasure.y2), unit)}
            </div>
          </div>
        )}

        {/* Single La Kinh Compass */}
        {selectedCompass && (() => {
          const bearing = getBearingInfo(normalizeAngle(-selectedCompass.rotation));
          return (
            <div className="space-y-2.5 bg-amber-950/25 border border-amber-500/40 rounded-lg p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-amber-300 flex items-center gap-1">
                  <Compass size={13} /> {selectedCompass.name}
                </span>
                <div className="flex items-center gap-1">
                  <button onClick={duplicateSelected} className="p-1 rounded text-slate-200 hover:bg-slate-800" title="Nhân đôi La Kinh (Ctrl+D)">
                    <Copy size={13} />
                  </button>
                  <button onClick={() => deleteCompass(selectedCompass.id)} className="p-1 rounded text-rose-400 hover:bg-rose-500/15" title="Xóa La Kinh">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              <div className="rounded-md bg-slate-950/80 border border-amber-500/25 p-2 text-center">
                <div className="text-[10px] text-slate-400">Hướng phía trên bản vẽ</div>
                <div className="text-sm font-bold text-amber-300 mt-0.5">
                  {bearing.degree}° — {bearing.direction.name} ({bearing.direction.trigram})
                </div>
                <div className="text-[11px] text-slate-300">
                  Sơn <strong className="text-amber-200">{bearing.mountain.name}</strong> • Hành {bearing.mountain.element}
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                  <span>Góc xoay</span>
                  <span className="font-mono text-amber-300">{selectedCompass.rotation}°</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="range"
                    min={0}
                    max={359}
                    step={0.5}
                    value={selectedCompass.rotation}
                    onChange={(e) => updateCompass(selectedCompass.id, { rotation: Number(e.target.value) })}
                    className="flex-1 accent-amber-500"
                  />
                  <SmartNumberInput
                    value={selectedCompass.rotation}
                    precision={1}
                    onCommit={(v) => updateCompass(selectedCompass.id, { rotation: normalizeAngle(v) }, true)}
                    className="w-14 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] font-mono text-amber-200 outline-none"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                  <span>Bán kính</span>
                  <span className="font-mono text-slate-400">{formatLength(selectedCompass.radius, unit)}</span>
                </div>
                <input
                  type="range"
                  min={80}
                  max={1000}
                  step={10}
                  value={selectedCompass.radius}
                  onChange={(e) => updateCompass(selectedCompass.id, { radius: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                  <span>Độ mờ</span>
                  <span className="font-mono text-slate-400">{Math.round(selectedCompass.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={1}
                  step={0.05}
                  value={selectedCompass.opacity}
                  onChange={(e) => updateCompass(selectedCompass.id, { opacity: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-300">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={selectedCompass.show24Mountains} onChange={(e) => updateCompass(selectedCompass.id, { show24Mountains: e.target.checked })} className="accent-amber-500" />
                  24 Sơn hướng
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={selectedCompass.showBagua} onChange={(e) => updateCompass(selectedCompass.id, { showBagua: e.target.checked })} className="accent-amber-500" />
                  8 Bát quái
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={selectedCompass.showDegrees} onChange={(e) => updateCompass(selectedCompass.id, { showDegrees: e.target.checked })} className="accent-amber-500" />
                  Vạch độ số
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={selectedCompass.showRays} onChange={(e) => updateCompass(selectedCompass.id, { showRays: e.target.checked })} className="accent-amber-500" />
                  Tia phân cung
                </label>
              </div>
              <button
                onClick={() => updateCompass(selectedCompass.id, { locked: !selectedCompass.locked })}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-slate-200"
              >
                {selectedCompass.locked ? <Lock size={13} className="text-amber-400" /> : <Unlock size={13} />}
                {selectedCompass.locked ? 'Đang khóa La Kinh' : 'Khóa vị trí La Kinh'}
              </button>
            </div>
          );
        })()}

        {/* Single Cửu Cung Phi Tinh */}
        {selectedFS && (() => {
          const chart = calculateFlyingStars(selectedFS.period, selectedFS.facingDegree);
          return (
            <div className="space-y-2.5 bg-purple-950/25 border border-purple-500/40 rounded-lg p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-purple-300 flex items-center gap-1">
                  <Grid2X2 size={13} /> {selectedFS.name}
                </span>
                <div className="flex items-center gap-1">
                  <button onClick={duplicateSelected} className="p-1 rounded text-slate-200 hover:bg-slate-800" title="Nhân đôi (Ctrl+D)">
                    <Copy size={13} />
                  </button>
                  <button onClick={() => deleteFlyingStar(selectedFS.id)} className="p-1 rounded text-rose-400 hover:bg-rose-500/15" title="Xóa">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              <div className="rounded-md bg-slate-950/80 border border-purple-500/30 p-2 text-center">
                <div className="text-xs font-bold text-purple-200">
                  Vận {chart.period} · Tọa {chart.sitting.name} – Hướng {chart.facing.name}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  S = Sơn Tinh • Giữa = Vận Tinh • H = Hướng Tinh
                </div>
              </div>

              <button
                onClick={() => fitFlyingStarToHouse(selectedFS.id)}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded bg-purple-600/30 hover:bg-purple-600/45 border border-purple-400/40 text-[11px] font-semibold text-purple-100"
                title="Tự căn kích thước Cửu Cung khớp đúng toàn bộ khung tường nhà"
              >
                <Maximize2 size={13} /> Khớp khung nhà đang vẽ
              </button>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Vận (1–9)</label>
                  <select
                    value={selectedFS.period}
                    onChange={(e) => updateFlyingStar(selectedFS.id, { period: Number(e.target.value) }, true)}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 outline-none"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((p) => (
                      <option key={p} value={p}>
                        Vận {p} {p === 9 ? '(Hiện tại)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Hướng độ (°)</label>
                  <SmartNumberInput
                    value={selectedFS.facingDegree}
                    precision={1}
                    onCommit={(v) => updateFlyingStar(selectedFS.id, { facingDegree: normalizeAngle(v) }, true)}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-purple-200 outline-none focus:border-purple-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Rộng ({unit})</label>
                  <SmartNumberInput
                    value={fromCm(selectedFS.width, unit)}
                    min={fromCm(50, unit)}
                    precision={precision}
                    onCommit={(v) => updateFlyingStar(selectedFS.id, { width: Math.max(50, toCm(v, unit)) }, true)}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-100 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Dài ({unit})</label>
                  <SmartNumberInput
                    value={fromCm(selectedFS.height, unit)}
                    min={fromCm(50, unit)}
                    precision={precision}
                    onCommit={(v) => updateFlyingStar(selectedFS.id, { height: Math.max(50, toCm(v, unit)) }, true)}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-100 outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                  <span>Độ mờ</span>
                  <span className="font-mono text-slate-400">{Math.round(selectedFS.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={1}
                  step={0.05}
                  value={selectedFS.opacity}
                  onChange={(e) => updateFlyingStar(selectedFS.id, { opacity: Number(e.target.value) })}
                  className="w-full accent-purple-500"
                />
              </div>

              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] pt-1 border-t border-purple-500/20">
                <span className="text-amber-300">● Vượng khí</span>
                <span className="text-emerald-400">● Sinh khí</span>
                <span className="text-rose-400">● Ngũ hoàng (5)</span>
                <span className="text-orange-400">● Nhị hắc (2)</span>
              </div>

              <button
                onClick={() => updateFlyingStar(selectedFS.id, { locked: !selectedFS.locked })}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-slate-200"
              >
                {selectedFS.locked ? <Lock size={13} className="text-purple-400" /> : <Unlock size={13} />}
                {selectedFS.locked ? 'Đang khóa Cửu Cung' : 'Khóa vị trí Cửu Cung'}
              </button>
            </div>
          );
        })()}

        {selection.length === 0 && (
          <div className="bg-slate-950/40 border border-slate-800/80 rounded-lg p-2.5 text-[11px] text-slate-400 leading-relaxed space-y-1">
            <p>• Kéo chuột trên nền trống để <strong className="text-slate-200">quét chọn nhiều đối tượng</strong>.</p>
            <p>• Nhấn <strong className="text-slate-200">Ctrl+G</strong> để nhóm lại, <strong className="text-slate-200">Ctrl+D</strong> để nhân đôi.</p>
            <p>• Chọn đối tượng để kéo <strong className="text-slate-200">4 góc (Scale)</strong> và <strong className="text-slate-200">chấm tròn trên đỉnh (Xoay)</strong>.</p>
          </div>
        )}
      </div>

      {/* Snap grid setting */}
      <div className="pt-3 border-t border-slate-800">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
          Lưới bắt điểm (Snap)
        </div>
        <div className="flex gap-1">
          {[5, 10, 20, 50].map((g) => (
            <button
              key={g}
              onClick={() => setGridSize(g)}
              className={`flex-1 py-1 rounded text-[11px] font-medium border ${
                gridSize === g
                  ? 'bg-sky-500 text-slate-950 border-sky-400'
                  : 'bg-slate-950/50 text-slate-300 border-slate-700 hover:bg-slate-800'
              }`}
            >
              {formatLength(g, unit)}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Feng Shui layer list */}
      <div className="pt-3 border-t border-slate-800 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
            Phong thủy ({floor.compasses.length + floor.flyingStars.length})
          </span>
          <div className="flex gap-1">
            <button onClick={addCompass} className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] hover:bg-amber-500/30">
              + La Kinh
            </button>
            <button onClick={() => addFlyingStar(true)} className="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 text-[10px] hover:bg-purple-500/30">
              + Cửu Cung
            </button>
          </div>
        </div>

        <div className="space-y-1">
          {floor.compasses.map((c) => (
            <button
              key={c.id}
              onClick={() => usePlanStore.getState().selectSingle({ kind: 'compass', id: c.id }, false)}
              className={`w-full flex items-center justify-between px-2 py-1.5 rounded text-xs border text-left ${
                selectedCompass?.id === c.id
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                  : 'bg-slate-950/50 border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-1.5 truncate">
                <Compass size={12} className="text-amber-400 shrink-0" />
                {c.name}
              </span>
              <span className="text-[10px] font-mono text-slate-400">{c.rotation}°</span>
            </button>
          ))}

          {floor.flyingStars.map((fs) => (
            <button
              key={fs.id}
              onClick={() => usePlanStore.getState().selectSingle({ kind: 'flyingStar', id: fs.id }, false)}
              className={`w-full flex items-center justify-between px-2 py-1.5 rounded text-xs border text-left ${
                selectedFS?.id === fs.id
                  ? 'bg-purple-500/20 border-purple-400/50 text-purple-200'
                  : 'bg-slate-950/50 border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-1.5 truncate">
                <Grid2X2 size={12} className="text-purple-400 shrink-0" />
                {fs.name}
              </span>
              <span className="text-[10px] font-mono text-slate-400">V{fs.period}·{Math.round(fs.facingDegree)}°</span>
            </button>
          ))}
        </div>
      </div>

      {/* Background trace image panel */}
      {project.background && (
        <div className="pt-3 border-t border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Ảnh nền đồ nét
            </span>
            <button onClick={() => setBackground(null)} className="text-[11px] text-rose-400 hover:underline">
              Xóa
            </button>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">
              Độ mờ ({Math.round(project.background.opacity * 100)}%)
            </label>
            <input
              type="range"
              min={0.05}
              max={0.9}
              step={0.05}
              value={project.background.opacity}
              onChange={(e) => setBackground({ ...project.background!, opacity: Number(e.target.value) })}
              className="w-full accent-sky-500"
            />
          </div>
        </div>
      )}
    </aside>
  );
};
