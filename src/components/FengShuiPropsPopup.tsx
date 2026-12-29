import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Crosshair,
  Grid2X2,
  GripVertical,
  Lock,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { usePlanStore } from '../store/usePlanStore';
import { formatLength } from '../utils/units';
import {
  AFFLICTION_COLORS,
  COMPASS_PRESETS,
  CompassPresetId,
  QUICK_DIRECTIONS_8,
  getAnnualAfflictions,
  getBearingInfo,
  getCanChiYear,
  getSolarYear,
  normalizeAngle,
} from '../data/fengshui';
import {
  FlyingStarDisplayMode,
  calculateFlyingStars,
  getAnnualStarCenter,
} from '../data/flyingStars';
import { SmartNumberInput } from './SmartNumberInput';

const POS_KEY = 'floorplan_fengshui_panel_pos';

function readStoredPos(): { x: number; y: number } {
  try {
    const saved = localStorage.getItem(POS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        return {
          x: Math.max(8, Math.min(window.innerWidth - 160, parsed.x)),
          y: Math.max(8, Math.min(window.innerHeight - 60, parsed.y)),
        };
      }
    }
  } catch {
    // ignore
  }
  return { x: Math.max(292, window.innerWidth - 650), y: 72 };
}

interface RoundedOption<T extends string | number> {
  value: T;
  label: string;
}

/** Borderless flat Figma UI3 dropdown (matches RightInspector controls) */
function RoundedSelect<T extends string | number>({
  value,
  options,
  onChange,
  placeholder = '— Chọn —',
  className = '',
}: {
  value: T | '';
  options: RoundedOption<T>[];
  onChange: (val: T) => void;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const current = options.find((o) => o.value === value);

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full h-7 flex items-center justify-between gap-1.5 px-2.5 rounded-md bg-[#383838] hover:bg-[#444444] text-[12px] text-[#e0e0e0] transition outline-none ${
          open ? 'ring-1 ring-[#5a8dee]' : ''
        }`}
      >
        <span className="truncate">{current ? current.label : placeholder}</span>
        <ChevronDown
          size={13}
          className={`shrink-0 text-[#8e8e8e] transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-1 z-50 rounded-lg bg-[#242424] border border-[#3f3f3f] p-1 shadow-[0_10px_28px_rgba(0,0,0,0.55)] max-h-56 overflow-y-auto space-y-0.5">
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-[12px] text-left transition ${
                  active
                    ? 'bg-[#e8e8e8] text-[#181818] font-medium'
                    : 'text-[#e5e5e5] hover:bg-[#383838]'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {active && <Check size={12.5} className="shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Borderless flat Year Stepper with ‹ and › buttons */
const YearStepper: React.FC<{
  year: number;
  onChange: (nextYear: number) => void;
}> = ({ year, onChange }) => (
  <div
    className="inline-flex items-center h-7 rounded-md bg-[#2c2c2c] overflow-hidden shrink-0"
    title="Năm tiết khí (cắt mốc Lập Xuân 04/02)"
  >
    <button
      type="button"
      onClick={() => onChange(Math.max(1900, year - 1))}
      className="h-full px-1.5 text-[#a8a8a8] hover:text-white hover:bg-[#444444] transition"
      title="Giảm 1 năm"
    >
      <ChevronLeft size={13} />
    </button>
    <span className="px-1.5 text-[12px] font-mono font-semibold text-[#e8eaed] min-w-[42px] text-center">
      {year}
    </span>
    <button
      type="button"
      onClick={() => onChange(Math.min(2150, year + 1))}
      className="h-full px-1.5 text-[#a8a8a8] hover:text-white hover:bg-[#444444] transition"
      title="Tăng 1 năm"
    >
      <ChevronRight size={13} />
    </button>
  </div>
);

/**
 * Draggable floating Properties popup for La Kinh & Cửu Cung,
 * using flat borderless Figma UI3 styling identical to RightInspector & Nội thất popup.
 */
export const FengShuiPropsPopup: React.FC = () => {
  const [pos, setPos] = useState<{ x: number; y: number }>(readStoredPos);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const selection = usePlanStore((s) => s.selection);
  const fengShuiPanelOpen = usePlanStore((s) => s.fengShuiPanelOpen);
  const setFengShuiPanelOpen = usePlanStore((s) => s.setFengShuiPanelOpen);
  const unit = usePlanStore((s) => s.project.unit);
  const floor = usePlanStore(
    (s) => s.project.floors.find((f) => f.id === s.project.activeFloorId) || s.project.floors[0]
  );

  const updateCompass = usePlanStore((s) => s.updateCompass);
  const deleteCompass = usePlanStore((s) => s.deleteCompass);
  const updateFlyingStar = usePlanStore((s) => s.updateFlyingStar);
  const fitFlyingStarToTarget = usePlanStore((s) => s.fitFlyingStarToTarget);
  const anchorCompassToTarget = usePlanStore((s) => s.anchorCompassToTarget);
  const deleteFlyingStar = usePlanStore((s) => s.deleteFlyingStar);
  const syncCompassToFlyingStars = usePlanStore((s) => s.syncCompassToFlyingStars);
  const syncFlyingStarToCompasses = usePlanStore((s) => s.syncFlyingStarToCompasses);
  const duplicateSelected = usePlanStore((s) => s.duplicateSelected);

  const single = selection.length === 1 ? selection[0] : null;
  const selectedCompass =
    single?.kind === 'compass' ? floor.compasses.find((c) => c.id === single.id) || null : null;
  const selectedFS =
    single?.kind === 'flyingStar' ? floor.flyingStars.find((fs) => fs.id === single.id) || null : null;
  const activeKey = selectedCompass ? `c:${selectedCompass.id}` : selectedFS ? `fs:${selectedFS.id}` : null;

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const el = panelRef.current;
      const maxX = window.innerWidth - (el ? Math.min(el.offsetWidth, 160) : 160);
      const maxY = window.innerHeight - 60;
      const nextX = Math.max(8, Math.min(maxX, drag.origX + (e.clientX - drag.startX)));
      const nextY = Math.max(8, Math.min(maxY, drag.origY + (e.clientY - drag.startY)));
      setPos({ x: nextX, y: nextY });
    };
    const onUp = () => {
      if (dragRef.current) {
        dragRef.current = null;
        try {
          setPos((cur) => {
            localStorage.setItem(POS_KEY, JSON.stringify(cur));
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

  if (!activeKey || !fengShuiPanelOpen) return null;

  const handleHeaderDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const titleText = selectedCompass ? 'La Kinh' : 'Cửu Cung';
  const titleIcon = selectedCompass ? (
    <Compass size={14} className="shrink-0" />
  ) : (
    <Grid2X2 size={14} className="shrink-0" />
  );

  // Flat borderless Figma UI3 utility classes (synced with RightInspector)
  const numInputCls =
    'w-full h-7 bg-[#383838] rounded-md px-2 text-[12px] font-mono text-[#e8eaed] outline-none focus:ring-1 focus:ring-[#5a8dee]';
  const btnSecondaryCls =
    'w-full h-7 flex items-center justify-center gap-1.5 rounded-md bg-[#383838] hover:bg-[#444444] text-[12px] font-medium text-[#e0e0e0] transition';
  const sectionLabelCls = 'text-[11px] font-semibold uppercase tracking-wider text-[#9a9a9a]';

  const presetOptions: RoundedOption<CompassPresetId>[] = COMPASS_PRESETS.map((p) => ({
    value: p.id,
    label: p.name,
  }));

  const dirOptions: RoundedOption<number>[] = QUICK_DIRECTIONS_8.map((d) => ({
    value: d.degree,
    label: d.label,
  }));

  const periodOptions: RoundedOption<number>[] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((p) => ({
    value: p,
    label: `Vận ${p}${p === 9 ? ' (Hiện tại)' : ''}`,
  }));

  const displayModeOptions: RoundedOption<FlyingStarDisplayMode>[] = [
    { value: 'grid-9', label: 'Lưới 9 cung (3×3)' },
    { value: 'sector-8', label: '8 cung (Bát quái)' },
    { value: 'sector-24', label: '8 cung + 24 sơn' },
  ];

  // Build dynamic anchor targets (nearest house cluster, Sections, Rooms/AreaZones)
  const anchorOptions: RoundedOption<string>[] = [
    { value: 'auto', label: 'Tâm nhà gần nhất' },
    ...(floor.sections || []).map((s) => ({
      value: `section:${s.id}`,
      label: `Vùng: ${s.name}`,
    })),
    ...(floor.areas || []).map((a) => ({
      value: `area:${a.id}`,
      label: `Phòng: ${a.name || 'Không tên'}`,
    })),
  ];

  return createPortal(
    <div
      ref={panelRef}
      style={{ left: pos.x, top: pos.y }}
      className="fixed z-40 w-[312px] max-h-[82vh] flex flex-col rounded-xl bg-[#2c2c2c] border border-[#3f3f3f] shadow-[0_12px_40px_rgba(0,0,0,0.5)] overflow-hidden select-none"
    >
      {/* Draggable header matching Nội thất popup */}
      <div
        onMouseDown={handleHeaderDown}
        className="flex items-center justify-between px-2.5 py-2 border-b border-[#3f3f3f] bg-[#242424] cursor-grab active:cursor-grabbing shrink-0"
        title="Kéo thanh này để di chuyển bảng tự do"
      >
        <span className="text-[12.5px] font-semibold text-[#f0f0f0] flex items-center gap-1.5 min-w-0">
          <GripVertical size={14} className="text-[#8a8a8a] shrink-0" />
          {titleIcon}
          <span className="truncate">{titleText}</span>
        </span>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={duplicateSelected}
            className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-white hover:bg-[#383838] transition"
            title="Nhân đôi (Ctrl+D)"
          >
            <Copy size={13} />
          </button>
          <button
            type="button"
            onClick={() => {
              if (selectedCompass) deleteCompass(selectedCompass.id);
              else if (selectedFS) deleteFlyingStar(selectedFS.id);
            }}
            className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-[#f08080] hover:bg-[#4a2b2b] transition"
            title="Xóa"
          >
            <Trash2 size={13.5} />
          </button>
          <button
            type="button"
            onClick={() => setFengShuiPanelOpen(false)}
            className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-white hover:bg-[#383838] transition"
            title="Đóng bảng"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Scrollable body — borderless flat wells */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
        {selectedCompass && (() => {
          const heading = normalizeAngle(-selectedCompass.rotation);
          const bearing = getBearingInfo(heading);
          const sitting = getBearingInfo(normalizeAngle(heading + 180));
          const preset = (selectedCompass.preset ?? '24-son') as CompassPresetId;
          const presetMeta = COMPASS_PRESETS.find((p) => p.id === preset) || COMPASS_PRESETS[0];
          const solarYear = selectedCompass.solarYear ?? getSolarYear();
          const showAnnualSha = Boolean(selectedCompass.showAnnualSha);
          const afflictions = showAnnualSha ? getAnnualAfflictions(solarYear) : null;
          const rayScale = selectedCompass.rayLengthScale ?? 1.42;
          const matchedDir = QUICK_DIRECTIONS_8.find((d) => Math.abs(d.degree - Math.round(heading)) < 0.6);

          return (
            <>
              {/* 1. Phái La Kinh */}
              <div className="space-y-1.5">
                <div className={sectionLabelCls}>Phái La Kinh</div>
                <RoundedSelect
                  value={preset}
                  options={presetOptions}
                  onChange={(val) => updateCompass(selectedCompass.id, { preset: val }, true)}
                />
                <div className="text-[11px] text-[#9a9a9a] leading-snug">{presetMeta.description}</div>
              </div>

              {/* 2. Tọa – Hướng */}
              <div className="pt-2.5 border-t border-[#3f3f3f] space-y-2">
                <div className={sectionLabelCls}>Tọa – Hướng</div>
                <div className="rounded-md bg-[#383838] p-2 text-center">
                  <div className="text-[12.5px] font-semibold text-[#e8eaed]">
                    Hướng {bearing.mountain.name} {bearing.degree.toFixed(1)}° ({bearing.direction.name})
                  </div>
                  <div className="text-[11px] text-[#9a9a9a] mt-0.5">
                    Tọa {sitting.mountain.name} {sitting.degree.toFixed(1)}° ({sitting.direction.name}) · {bearing.mountain.element}
                  </div>
                </div>

                {/* Single row: Hướng + dropdown + slider + degree input */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[11.5px] text-[#9a9a9a] shrink-0">Hướng</span>
                  <RoundedSelect
                    value={matchedDir ? matchedDir.degree : ''}
                    options={dirOptions}
                    placeholder="Tùy chỉnh"
                    onChange={(deg) =>
                      updateCompass(selectedCompass.id, { rotation: normalizeAngle(-deg) }, true)
                    }
                    className="w-[114px] shrink-0"
                  />
                  <input
                    type="range"
                    min={0}
                    max={359.5}
                    step={0.5}
                    value={heading}
                    onChange={(e) =>
                      updateCompass(selectedCompass.id, { rotation: normalizeAngle(-Number(e.target.value)) })
                    }
                    className="flex-1 min-w-[44px] accent-[#0d99ff]"
                    title="Kéo xoay góc hướng"
                  />
                  <SmartNumberInput
                    value={heading}
                    precision={1}
                    onCommit={(v) => updateCompass(selectedCompass.id, { rotation: normalizeAngle(-v) }, true)}
                    className="w-12 h-7 bg-[#383838] rounded-md px-1.5 text-[11.5px] font-mono text-[#e8eaed] text-right outline-none focus:ring-1 focus:ring-[#5a8dee] shrink-0"
                  />
                </div>
              </div>

              {/* 3. Định tâm */}
              <div className="pt-2.5 border-t border-[#3f3f3f] space-y-1.5">
                <div className={sectionLabelCls}>Định tâm</div>
                <div className="flex items-center gap-1.5">
                  <RoundedSelect
                    value=""
                    placeholder="Neo vào tâm nhà / phòng..."
                    options={anchorOptions}
                    onChange={(target) => anchorCompassToTarget(selectedCompass.id, target)}
                    className="flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => anchorCompassToTarget(selectedCompass.id, 'auto')}
                    className="w-7 h-7 flex items-center justify-center rounded-md bg-[#383838] hover:bg-[#444444] text-[#e0e0e0] transition shrink-0"
                    title="Đặt nhanh vào tâm nhà / phòng gần nhất"
                  >
                    <Crosshair size={13.5} />
                  </button>
                </div>
              </div>

              {/* 4. Lớp phủ & Hiển thị */}
              <div className="pt-2.5 border-t border-[#3f3f3f] space-y-2.5">
                <div className={sectionLabelCls}>Lớp phủ &amp; Hiển thị</div>

                <div className="rounded-md bg-[#383838] p-2 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-[12px] text-[#e8eaed] cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        checked={showAnnualSha}
                        onChange={(e) =>
                          updateCompass(selectedCompass.id, { showAnnualSha: e.target.checked }, true)
                        }
                        className="accent-[#0d99ff]"
                      />
                      Sát của năm
                    </label>
                    <YearStepper
                      year={solarYear}
                      onChange={(y) => updateCompass(selectedCompass.id, { solarYear: y }, true)}
                    />
                  </div>
                  {afflictions && (
                    <div className="space-y-1 pt-1.5 border-t border-[#4a4a4a]">
                      <div className="text-[11px] text-[#b8b8b8]">
                        {afflictions.canChi} · Trung cung: <strong className="text-[#e8eaed]">{afflictions.annualCenterStar}</strong>
                      </div>
                      <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px]">
                        {Object.entries(AFFLICTION_COLORS).map(([k, v]) => (
                          <span key={k} className="inline-flex items-center gap-1 text-[#d4d4d4]">
                            <span className="w-2 h-2 rounded-full inline-block" style={{ background: v.stroke }} />
                            {v.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Only Tia phân cung + length slider */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-1.5 text-[12px] text-[#e0e0e0] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedCompass.showRays}
                        onChange={(e) =>
                          updateCompass(selectedCompass.id, { showRays: e.target.checked })
                        }
                        className="accent-[#0d99ff]"
                      />
                      Tia phân cung
                    </label>
                    {selectedCompass.showRays && (
                      <span className="font-mono text-[11px] text-[#9a9a9a]">{rayScale.toFixed(1)}×</span>
                    )}
                  </div>
                  {selectedCompass.showRays && (
                    <input
                      type="range"
                      min={1.0}
                      max={3.5}
                      step={0.1}
                      value={rayScale}
                      onChange={(e) =>
                        updateCompass(selectedCompass.id, { rayLengthScale: Number(e.target.value) })
                      }
                      className="w-full accent-[#0d99ff]"
                      title="Độ dài tia phân cung"
                    />
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex items-center justify-between text-[11.5px] text-[#9a9a9a] mb-0.5">
                      <span>Bán kính</span>
                      <span className="font-mono text-[#d4d4d4]">{formatLength(selectedCompass.radius, unit)}</span>
                    </div>
                    <input
                      type="range"
                      min={80}
                      max={1000}
                      step={10}
                      value={selectedCompass.radius}
                      onChange={(e) =>
                        updateCompass(selectedCompass.id, { radius: Number(e.target.value) })
                      }
                      className="w-full accent-[#0d99ff]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[11.5px] text-[#9a9a9a] mb-0.5">
                      <span>Độ mờ</span>
                      <span className="font-mono text-[#d4d4d4]">{Math.round(selectedCompass.opacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.15}
                      max={1}
                      step={0.05}
                      value={selectedCompass.opacity}
                      onChange={(e) =>
                        updateCompass(selectedCompass.id, { opacity: Number(e.target.value) })
                      }
                      className="w-full accent-[#0d99ff]"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-[#3f3f3f] space-y-1.5">
                {(floor.flyingStars.length > 0 || floor.compasses.length > 1) && (
                  <button
                    type="button"
                    onClick={() => syncCompassToFlyingStars(selectedCompass.id)}
                    className={btnSecondaryCls}
                    title="Đồng bộ hướng độ và năm tiết khí sang tất cả La Kinh & Cửu Cung trên tầng"
                  >
                    Đồng bộ hướng &amp; năm → tất cả
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    updateCompass(selectedCompass.id, { locked: !selectedCompass.locked })
                  }
                  className={btnSecondaryCls}
                >
                  {selectedCompass.locked ? <Lock size={13} /> : <Unlock size={13} />}
                  {selectedCompass.locked ? 'Mở khóa La Kinh' : 'Khóa vị trí La Kinh'}
                </button>
              </div>
            </>
          );
        })()}

        {selectedFS && (() => {
          const chart = calculateFlyingStars(selectedFS.period, selectedFS.facingDegree);
          const displayMode = (selectedFS.displayMode ?? 'grid-9') as FlyingStarDisplayMode;
          const showStars = selectedFS.showStars !== false;
          const showAnnualStars = Boolean(selectedFS.showAnnualStars);
          const showAnnualSha = Boolean(selectedFS.showAnnualSha);
          const solarYear = selectedFS.solarYear ?? getSolarYear();
          const ccLabel = getCanChiYear(solarYear).label;

          return (
            <>
              {/* Summary banner */}
              <div className="rounded-md bg-[#383838] p-2 text-center">
                <div className="text-[12.5px] font-semibold text-[#e8eaed]">
                  Vận {chart.period} · Tọa {chart.sitting.name} – Hướng {chart.facing.name}
                </div>
                <div className="text-[11px] text-[#9a9a9a] mt-0.5">
                  S = Sơn tinh (trái) · Giữa = Vận tinh · H = Hướng tinh (phải)
                </div>
              </div>

              {/* 1. Kiểu chia cung */}
              <div className="space-y-2">
                <div className={sectionLabelCls}>Kiểu chia cung</div>
                <RoundedSelect
                  value={displayMode}
                  options={displayModeOptions}
                  onChange={(val) =>
                    updateFlyingStar(selectedFS.id, { displayMode: val }, true)
                  }
                />

                {/* Định tâm / Khớp theo phòng hoặc vùng cụ thể */}
                <div className="flex items-center gap-1.5">
                  <RoundedSelect
                    value=""
                    placeholder="Neo & khớp theo phòng / vùng..."
                    options={anchorOptions}
                    onChange={(target) => fitFlyingStarToTarget(selectedFS.id, target)}
                    className="flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => fitFlyingStarToTarget(selectedFS.id, 'auto')}
                    className="w-7 h-7 flex items-center justify-center rounded-md bg-[#383838] hover:bg-[#444444] text-[#e0e0e0] transition shrink-0"
                    title="Định tâm nhanh vào nhà / phòng gần nhất"
                  >
                    <Crosshair size={13.5} />
                  </button>
                </div>
              </div>

              {/* 2. Năm & Lớp sao (tách thành nhóm riêng phía dưới) */}
              <div className="pt-2.5 border-t border-[#3f3f3f] space-y-2">
                <div className={sectionLabelCls}>Lớp sao &amp; Lưu niên</div>

                <div className="flex items-center justify-between rounded-md bg-[#383838] px-2.5 py-1">
                  <span className="text-[12px] text-[#d4d4d4]">Năm ({ccLabel})</span>
                  <YearStepper
                    year={solarYear}
                    onChange={(y) => updateFlyingStar(selectedFS.id, { solarYear: y }, true)}
                  />
                </div>

                <div className="space-y-1.5 text-[12px] text-[#d4d4d4]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showStars}
                      onChange={(e) =>
                        updateFlyingStar(selectedFS.id, { showStars: e.target.checked }, true)
                      }
                      className="accent-[#0d99ff]"
                    />
                    Tinh bàn Huyền Không (S / H / V)
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showAnnualStars}
                      onChange={(e) =>
                        updateFlyingStar(selectedFS.id, { showAnnualStars: e.target.checked }, true)
                      }
                      className="accent-[#0d99ff]"
                    />
                    Lưu niên (N)
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showAnnualSha}
                      onChange={(e) =>
                        updateFlyingStar(selectedFS.id, { showAnnualSha: e.target.checked }, true)
                      }
                      className="accent-[#0d99ff]"
                    />
                    Đánh dấu Sát năm {solarYear} ({ccLabel})
                  </label>
                </div>

                {(showAnnualStars || showAnnualSha) && (
                  <div className="text-[11px] text-[#9a9a9a]">
                    Sao lưu niên nhập trung:{' '}
                    <strong className="text-[#e8eaed]">{getAnnualStarCenter(solarYear)}</strong>
                  </div>
                )}
              </div>

              {/* 2. Hướng nhà & Vận */}
              <div className="pt-2.5 border-t border-[#3f3f3f] space-y-1.5">
                <div className={sectionLabelCls}>Hướng nhà &amp; Vận</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[11.5px] text-[#9a9a9a] mb-0.5">Vận (1–9)</label>
                    <RoundedSelect
                      value={selectedFS.period}
                      options={periodOptions}
                      onChange={(p) => updateFlyingStar(selectedFS.id, { period: p }, true)}
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] text-[#9a9a9a] mb-0.5">Hướng độ (°)</label>
                    <SmartNumberInput
                      value={selectedFS.facingDegree}
                      precision={1}
                      onCommit={(v) =>
                        updateFlyingStar(selectedFS.id, { facingDegree: normalizeAngle(v) }, true)
                      }
                      className={numInputCls}
                    />
                  </div>
                </div>
              </div>

              {/* Opacity & Legend */}
              <div className="pt-2.5 border-t border-[#3f3f3f] space-y-2">
                <div>
                  <div className="flex items-center justify-between text-[11.5px] text-[#9a9a9a] mb-0.5">
                    <span>Độ mờ</span>
                    <span className="font-mono text-[#d4d4d4]">
                      {Math.round(selectedFS.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.15}
                    max={1}
                    step={0.05}
                    value={selectedFS.opacity}
                    onChange={(e) =>
                      updateFlyingStar(selectedFS.id, { opacity: Number(e.target.value) })
                    }
                    className="w-full accent-[#0d99ff]"
                  />
                </div>

                <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] pt-1 border-t border-[#3f3f3f]">
                  <span className="text-amber-300">● Vượng khí</span>
                  <span className="text-emerald-400">● Sinh khí</span>
                  <span className="text-rose-400">● Ngũ hoàng (5)</span>
                  <span className="text-orange-400">● Nhị hắc (2)</span>
                  {showAnnualStars && <span className="text-sky-400">● N = Lưu niên</span>}
                </div>
              </div>

              <div className="pt-2 border-t border-[#3f3f3f] space-y-1.5">
                {(floor.compasses.length > 0 || floor.flyingStars.length > 1) && (
                  <button
                    type="button"
                    onClick={() => syncFlyingStarToCompasses(selectedFS.id)}
                    className={btnSecondaryCls}
                    title="Đồng bộ vận, hướng độ, năm, kiểu lưới và lớp sao sang tất cả La Kinh & Cửu Cung trên tầng"
                  >
                    Đồng bộ tất cả (vận, hướng, năm…)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    updateFlyingStar(selectedFS.id, { locked: !selectedFS.locked })
                  }
                  className={btnSecondaryCls}
                >
                  {selectedFS.locked ? <Lock size={13} /> : <Unlock size={13} />}
                  {selectedFS.locked ? 'Mở khóa Cửu Cung' : 'Khóa vị trí Cửu Cung'}
                </button>
              </div>
            </>
          );
        })()}
      </div>

      <div className="px-3 py-1.5 border-t border-[#3f3f3f] text-[11px] text-[#9a9a9a] shrink-0">
        Kéo thanh tiêu đề để di chuyển • Bấm × để đóng.
      </div>
    </div>,
    document.body
  );
};
