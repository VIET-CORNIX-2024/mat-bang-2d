import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, EyeOff, Pipette, X } from 'lucide-react';
import { usePlanStore } from '../store/usePlanStore';

type ColorMode = 'HSB' | 'RGB' | 'HEX';

const CHECKER_BG: React.CSSProperties = {
  backgroundImage:
    'linear-gradient(45deg, #555 25%, transparent 25%), linear-gradient(-45deg, #555 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #555 75%), linear-gradient(-45deg, transparent 75%, #555 75%)',
  backgroundSize: '8px 8px',
  backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0',
  backgroundColor: '#333',
};

const PRESET_SWATCHES = [
  '#2c3540', '#181c22', '#525b66', '#8b95a1', '#d9dde2', '#ffffff', '#7c2d12', '#1e3a5f',
  '#60a5fa', '#3b82f6', '#22d3ee', '#34d399', '#22c55e', '#f59e0b', '#fb923c', '#f87171',
  '#ef4444', '#a78bfa', '#8b5cf6', '#ec4899', '#94a3b8', '#f0f2f5', '#eab308', '#14b8a6',
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeHex(input: string): string | null {
  const clean = input.trim().replace(/^#/, '').toUpperCase();
  if (/^[0-9A-F]{3}$/.test(clean)) {
    return `#${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`;
  }
  if (/^[0-9A-F]{6}$/.test(clean)) {
    return `#${clean}`;
  }
  return null;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHex(hex) || '#2C3540';
  const n = parseInt(norm.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toH = (c: number) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`.toUpperCase();
}

function rgbToHsb(r: number, g: number, b: number): { h: number; s: number; b: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : (d / max) * 100;
  return { h: Math.round(h), s: Math.round(s), b: Math.round(max * 100) };
}

function hsbToRgb(h: number, s: number, b: number): { r: number; g: number; b: number } {
  const sn = clamp(s, 0, 100) / 100;
  const bn = clamp(b, 0, 100) / 100;
  const c = bn * sn;
  const hh = ((h % 360) + 360) % 360 / 60;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  const m = bn - c;
  let r1 = 0, g1 = 0, b1 = 0;
  if (hh < 1) { r1 = c; g1 = x; }
  else if (hh < 2) { r1 = x; g1 = c; }
  else if (hh < 3) { g1 = c; b1 = x; }
  else if (hh < 4) { g1 = x; b1 = c; }
  else if (hh < 5) { r1 = x; b1 = c; }
  else { r1 = c; b1 = x; }
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1)})`;
}

/**
 * Fixed Figma-style Fill section (always visible right below Pathfinder).
 * Supports single and multi-selection across walls, areas, measures,
 * angleMeasures, labels, and furniture.
 */
export const FillPanel: React.FC = () => {
  const selection = usePlanStore((s) => s.selection);
  const floor = usePlanStore(
    (s) => s.project.floors.find((f) => f.id === s.project.activeFloorId) || s.project.floors[0]
  );
  const applyFillToSelected = usePlanStore((s) => s.applyFillToSelected);

  const [open, setOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number }>({ top: 180, left: 800 });
  const [colorMode, setColorMode] = useState<ColorMode>('HSB');
  const [hexDraft, setHexDraft] = useState('');
  const [opacityDraft, setOpacityDraft] = useState('100');
  const [hsv, setHsv] = useState<{ h: number; s: number; b: number }>({ h: 210, s: 30, b: 25 });
  const [lastVisibleOpacity, setLastVisibleOpacity] = useState(0.25);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const svBoxRef = useRef<HTMLDivElement | null>(null);
  const hueRef = useRef<HTMLDivElement | null>(null);
  const alphaRef = useRef<HTMLDivElement | null>(null);

  // Gather colorable selected items
  const fillInfo = useMemo(() => {
    const colors: string[] = [];
    const opacities: number[] = [];
    let count = 0;
    let hasOpacityTarget = false;

    for (const sel of selection) {
      if (sel.kind === 'wall') {
        const w = floor.walls.find((x) => x.id === sel.id);
        if (w) {
          colors.push((w.color || '#2c3540').toUpperCase());
          count++;
        }
      } else if (sel.kind === 'area') {
        const ar = (floor.areas || []).find((x) => x.id === sel.id);
        if (ar) {
          colors.push((ar.color || '#60a5fa').toUpperCase());
          opacities.push(ar.opacity);
          hasOpacityTarget = true;
          count++;
        }
      } else if (sel.kind === 'section') {
        const sec = (floor.sections || []).find((x) => x.id === sel.id);
        if (sec) {
          colors.push((sec.color || '#3b82f6').toUpperCase());
          opacities.push(sec.opacity);
          hasOpacityTarget = true;
          count++;
        }
      } else if (sel.kind === 'measure') {
        const m = floor.measures.find((x) => x.id === sel.id);
        if (m) {
          colors.push((m.color || '#f0f2f5').toUpperCase());
          count++;
        }
      } else if (sel.kind === 'angleMeasure') {
        const a = (floor.angleMeasures || []).find((x) => x.id === sel.id);
        if (a) {
          colors.push((a.color || '#f0f2f5').toUpperCase());
          count++;
        }
      } else if (sel.kind === 'label') {
        const l = floor.labels.find((x) => x.id === sel.id);
        if (l) {
          colors.push((l.color || '#cbd5e1').toUpperCase());
          count++;
        }
      } else if (sel.kind === 'furniture') {
        const f = floor.furniture.find((x) => x.id === sel.id);
        if (f) {
          colors.push((f.color || '#94a3b8').toUpperCase());
          count++;
        }
      }
    }

    const uniqueColors = Array.from(new Set(colors));
    const isMixedColor = uniqueColors.length > 1;
    const primaryColor = uniqueColors[0] || '#2C3540';

    const uniqueOpacities = Array.from(new Set(opacities.map((o) => Math.round(o * 100))));
    const isMixedOpacity = uniqueOpacities.length > 1;
    const primaryOpacity = opacities.length > 0 ? opacities[0] : 1;

    return {
      count,
      hasTarget: count > 0,
      hasOpacityTarget,
      primaryColor,
      isMixedColor,
      primaryOpacity,
      isMixedOpacity,
    };
  }, [selection, floor]);

  // Unique colors currently used on the active floor ("On this page")
  const pageSwatches = useMemo(() => {
    const set = new Set<string>();
    const add = (hex?: string) => {
      const n = hex ? normalizeHex(hex) : null;
      if (n) set.add(n);
    };
    floor.walls.forEach((w) => add(w.color || '#2c3540'));
    (floor.areas || []).forEach((a) => add(a.color));
    (floor.sections || []).forEach((sec) => add(sec.color));
    floor.measures.forEach((m) => add(m.color || '#f0f2f5'));
    (floor.angleMeasures || []).forEach((a) => add(a.color || '#f0f2f5'));
    floor.labels.forEach((l) => add(l.color || '#cbd5e1'));
    floor.furniture.forEach((f) => add(f.color));
    PRESET_SWATCHES.forEach((s) => set.add(s.toUpperCase()));
    return Array.from(set).slice(0, 27);
  }, [floor]);

  // Sync drafts & HSB when selection changes externally
  useEffect(() => {
    setHexDraft(fillInfo.primaryColor.replace(/^#/, ''));
    setOpacityDraft(String(Math.round(fillInfo.primaryOpacity * 100)));
    const rgb = hexToRgb(fillInfo.primaryColor);
    const nextHsb = rgbToHsb(rgb.r, rgb.g, rgb.b);
    setHsv(nextHsb);
    if (fillInfo.hasOpacityTarget && fillInfo.primaryOpacity > 0.02) {
      setLastVisibleOpacity(fillInfo.primaryOpacity);
    }
  }, [fillInfo.primaryColor, fillInfo.primaryOpacity, fillInfo.hasOpacityTarget, selection]);

  // Close popover when clicking outside or losing target
  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (popoverRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!fillInfo.hasTarget && open) setOpen(false);
  }, [fillInfo.hasTarget, open]);

  const togglePopover = () => {
    if (!fillInfo.hasTarget) return;
    if (open) {
      setOpen(false);
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const popW = 248;
      const popH = 420;
      const left = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left - popW - 18));
      const top = Math.max(12, Math.min(window.innerHeight - popH - 12, rect.top - 120));
      setPopoverPos({ top, left });
    }
    setOpen(true);
  };

  const commitColor = (hex: string, recordHistory = true) => {
    const norm = normalizeHex(hex);
    if (!norm) return;
    applyFillToSelected({ color: norm }, recordHistory);
  };

  const commitOpacity = (pct: number, recordHistory = true) => {
    if (!fillInfo.hasOpacityTarget) return;
    const op = clamp(pct, 0, 100) / 100;
    if (op > 0.02) setLastVisibleOpacity(op);
    applyFillToSelected({ opacity: op }, recordHistory);
  };

  const updateFromHsv = (next: { h: number; s: number; b: number }, recordHistory: boolean) => {
    setHsv(next);
    const { r, g, b } = hsbToRgb(next.h, next.s, next.b);
    const hex = rgbToHex(r, g, b);
    setHexDraft(hex.replace(/^#/, ''));
    commitColor(hex, recordHistory);
  };

  const startDrag = (
    e: React.PointerEvent,
    el: HTMLDivElement | null,
    onMove: (nx: number, ny: number, isEnd: boolean) => void
  ) => {
    if (!el || !fillInfo.hasTarget) return;
    e.preventDefault();
    const calc = (clientX: number, clientY: number) => {
      const rect = el.getBoundingClientRect();
      return {
        nx: clamp((clientX - rect.left) / rect.width, 0, 1),
        ny: clamp((clientY - rect.top) / rect.height, 0, 1),
      };
    };
    const first = calc(e.clientX, e.clientY);
    onMove(first.nx, first.ny, false);

    const handleMove = (ev: PointerEvent) => {
      const p = calc(ev.clientX, ev.clientY);
      onMove(p.nx, p.ny, false);
    };
    const handleUp = (ev: PointerEvent) => {
      const p = calc(ev.clientX, ev.clientY);
      onMove(p.nx, p.ny, true);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleEyeDropper = async () => {
    const EyeDropperCtor = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
    if (!EyeDropperCtor) return;
    try {
      const res = await new EyeDropperCtor().open();
      if (res?.sRGBHex) commitColor(res.sRGBHex, true);
    } catch {
      // user canceled
    }
  };

  const toggleEye = () => {
    if (!fillInfo.hasOpacityTarget) return;
    if (fillInfo.primaryOpacity > 0.01) {
      setLastVisibleOpacity(fillInfo.primaryOpacity);
      applyFillToSelected({ opacity: 0 }, true);
    } else {
      applyFillToSelected({ opacity: lastVisibleOpacity || 0.25 }, true);
    }
  };

  const currentRgb = hexToRgb(fillInfo.primaryColor);
  const canEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window;
  const opacityPct = Math.round(fillInfo.primaryOpacity * 100);

  return (
    <div className="py-3 border-b border-[#3f3f3f] space-y-2">
      {/* Header matching Align & Pathfinder */}
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-semibold text-[#f0f0f0]">Fill</span>
        {fillInfo.count > 1 && (
          <span className="text-[11px] text-[#9a9a9a] font-mono">
            {fillInfo.count} đối tượng
          </span>
        )}
      </div>

      {/* Main Figma Fill Row */}
      <div className={`flex items-center gap-1.5 ${!fillInfo.hasTarget ? 'opacity-40 pointer-events-none' : ''}`}>
        <div className="flex-1 flex items-center bg-[#383838] border border-[#444444] rounded-md h-8 px-1.5 gap-1.5 focus-within:border-[#707070]">
          {/* Swatch button */}
          <button
            ref={triggerRef}
            onClick={togglePopover}
            disabled={!fillInfo.hasTarget}
            className="w-4.5 h-4.5 rounded-[3px] border border-[#5a5a5a] shrink-0 overflow-hidden relative cursor-pointer"
            style={CHECKER_BG}
            title="Mở bảng chọn màu"
          >
            <span
              className="absolute inset-0"
              style={{
                backgroundColor: fillInfo.hasTarget
                  ? hexToRgba(fillInfo.primaryColor, fillInfo.hasOpacityTarget ? fillInfo.primaryOpacity : 1)
                  : '#555',
              }}
            />
          </button>

          {/* Hex input */}
          <input
            type="text"
            value={fillInfo.hasTarget ? hexDraft : '—'}
            placeholder={fillInfo.isMixedColor ? 'Mixed' : 'HEX'}
            onChange={(e) => setHexDraft(e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6).toUpperCase())}
            onBlur={() => {
              const norm = normalizeHex(hexDraft);
              if (norm) commitColor(norm, true);
              else setHexDraft(fillInfo.primaryColor.replace(/^#/, ''));
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                (e.target as HTMLInputElement).blur();
              }
            }}
            className="w-full min-w-0 bg-transparent text-[12px] font-mono text-[#f0f0f0] outline-none uppercase"
          />

          {/* Opacity divider + input */}
          <div className="h-4 w-px bg-[#4a4a4a] shrink-0" />
          <div className={`flex items-center shrink-0 w-12 justify-end ${!fillInfo.hasOpacityTarget ? 'opacity-45' : ''}`}>
            <input
              type="text"
              value={fillInfo.hasOpacityTarget ? opacityDraft : '100'}
              disabled={!fillInfo.hasOpacityTarget}
              onChange={(e) => setOpacityDraft(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
              onBlur={() => {
                if (!fillInfo.hasOpacityTarget) return;
                const num = Number(opacityDraft);
                if (!Number.isNaN(num)) commitOpacity(num, true);
                else setOpacityDraft(String(opacityPct));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  (e.target as HTMLInputElement).blur();
                }
              }}
              className="w-7 bg-transparent text-right text-[12px] font-mono text-[#f0f0f0] outline-none"
              title={fillInfo.hasOpacityTarget ? 'Độ mờ nền (%)' : 'Không áp dụng cho loại đối tượng này'}
            />
            <span className="text-[11px] text-[#9a9a9a] ml-0.5">%</span>
          </div>
        </div>

        {/* Eye visibility toggle (works for Area zones) */}
        <button
          onClick={toggleEye}
          disabled={!fillInfo.hasOpacityTarget}
          className="w-7 h-7 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-white hover:bg-[#383838] disabled:opacity-30 shrink-0"
          title={fillInfo.hasOpacityTarget ? 'Ẩn/hiện nền vùng diện tích' : 'Ẩn/hiện chỉ áp dụng cho vùng diện tích'}
        >
          {fillInfo.hasOpacityTarget && fillInfo.primaryOpacity <= 0.01 ? <EyeOff size={14} /> : <Eye size={14} />}
        </button>
      </div>

      {/* Figma-style Color Picker Popover (Portal to avoid scroll clipping) */}
      {open &&
        fillInfo.hasTarget &&
        createPortal(
          <div
            ref={popoverRef}
            style={{ top: popoverPos.top, left: popoverPos.left }}
            className="fixed z-50 w-[248px] bg-[#2c2c2c] border border-[#4a4a4a] rounded-xl shadow-2xl shadow-black/60 text-[#e8eaed] select-none overflow-hidden"
          >
            {/* Popover header */}
            <div className="flex items-center justify-between px-2.5 py-2 border-b border-[#3f3f3f]">
              <span className="px-2 py-0.5 rounded-md bg-[#3c3c3c] text-[12px] font-medium text-white">
                Custom
              </span>
              <button
                onClick={() => setOpen(false)}
                className="p-1 rounded-md text-[#a8a8a8] hover:text-white hover:bg-[#3c3c3c]"
                title="Đóng"
              >
                <X size={14} />
              </button>
            </div>

            <div className="p-2.5 space-y-2.5">
              {/* 2D Saturation / Brightness Square */}
              <div
                ref={svBoxRef}
                onPointerDown={(e) =>
                  startDrag(e, svBoxRef.current, (nx, ny, isEnd) => {
                    updateFromHsv(
                      { h: hsv.h, s: Math.round(nx * 100), b: Math.round((1 - ny) * 100) },
                      isEnd
                    );
                  })
                }
                className="relative w-full h-[168px] rounded-md overflow-hidden cursor-crosshair border border-[#3f3f3f]"
                style={{ backgroundColor: `hsl(${hsv.h}, 100%, 50%)` }}
              >
                <div className="absolute inset-0 bg-gradient-to-r from-white to-transparent" />
                <div className="absolute inset-0 bg-gradient-to-t from-black to-transparent" />
                <div
                  className="absolute w-3.5 h-3.5 rounded-full border-2 border-white shadow-[0_0_2px_rgba(0,0,0,0.9)] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  style={{
                    left: `${hsv.s}%`,
                    top: `${100 - hsv.b}%`,
                    backgroundColor: fillInfo.primaryColor,
                  }}
                />
              </div>

              {/* Eyedropper + Hue & Alpha sliders */}
              <div className="flex items-center gap-2">
                {canEyeDropper && (
                  <button
                    onClick={handleEyeDropper}
                    className="w-7 h-7 flex items-center justify-center rounded-md text-[#c8c8c8] hover:text-white hover:bg-[#3c3c3c] shrink-0"
                    title="Lấy màu từ màn hình"
                  >
                    <Pipette size={14} />
                  </button>
                )}
                <div className="flex-1 space-y-2">
                  {/* Hue rainbow slider */}
                  <div
                    ref={hueRef}
                    onPointerDown={(e) =>
                      startDrag(e, hueRef.current, (nx, _ny, isEnd) => {
                        updateFromHsv({ h: Math.round(nx * 359), s: hsv.s, b: hsv.b }, isEnd);
                      })
                    }
                    className="relative h-3 rounded-full cursor-pointer"
                    style={{
                      background:
                        'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
                    }}
                  >
                    <div
                      className="absolute top-1/2 w-3.5 h-3.5 rounded-full border-2 border-white shadow -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                      style={{
                        left: `${(hsv.h / 359) * 100}%`,
                        backgroundColor: `hsl(${hsv.h}, 100%, 50%)`,
                      }}
                    />
                  </div>

                  {/* Opacity slider */}
                  <div
                    ref={alphaRef}
                    onPointerDown={(e) => {
                      if (!fillInfo.hasOpacityTarget) return;
                      startDrag(e, alphaRef.current, (nx, _ny, isEnd) => {
                        const pct = Math.round(nx * 100);
                        setOpacityDraft(String(pct));
                        commitOpacity(pct, isEnd);
                      });
                    }}
                    className={`relative h-3 rounded-full overflow-hidden border border-[#444] ${
                      fillInfo.hasOpacityTarget ? 'cursor-pointer' : 'opacity-40 cursor-not-allowed'
                    }`}
                    style={CHECKER_BG}
                  >
                    <div
                      className="absolute inset-0"
                      style={{
                        background: `linear-gradient(to right, transparent 0%, ${fillInfo.primaryColor} 100%)`,
                      }}
                    />
                    <div
                      className="absolute top-1/2 w-3.5 h-3.5 rounded-full border-2 border-white shadow -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                      style={{
                        left: `${fillInfo.hasOpacityTarget ? opacityPct : 100}%`,
                        backgroundColor: hexToRgba(
                          fillInfo.primaryColor,
                          fillInfo.hasOpacityTarget ? fillInfo.primaryOpacity : 1
                        ),
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Format selector + inputs */}
              <div className="flex items-center gap-1.5">
                <select
                  value={colorMode}
                  onChange={(e) => setColorMode(e.target.value as ColorMode)}
                  className="bg-[#383838] border border-[#444] rounded-md px-1.5 py-1 text-[11.5px] text-[#e8eaed] outline-none shrink-0"
                >
                  <option value="HSB">HSB</option>
                  <option value="RGB">RGB</option>
                  <option value="HEX">HEX</option>
                </select>

                {colorMode === 'HSB' && (
                  <div className="flex flex-1 min-w-0 bg-[#383838] border border-[#444] rounded-md overflow-hidden">
                    <input
                      type="number"
                      min={0}
                      max={359}
                      value={hsv.h}
                      onChange={(e) => updateFromHsv({ ...hsv, h: clamp(Number(e.target.value) || 0, 0, 359) }, true)}
                      className="w-1/3 bg-transparent text-center text-[11px] font-mono py-1 outline-none border-r border-[#444]"
                      title="Hue (0-359)"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={hsv.s}
                      onChange={(e) => updateFromHsv({ ...hsv, s: clamp(Number(e.target.value) || 0, 0, 100) }, true)}
                      className="w-1/3 bg-transparent text-center text-[11px] font-mono py-1 outline-none border-r border-[#444]"
                      title="Saturation (0-100)"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={hsv.b}
                      onChange={(e) => updateFromHsv({ ...hsv, b: clamp(Number(e.target.value) || 0, 0, 100) }, true)}
                      className="w-1/3 bg-transparent text-center text-[11px] font-mono py-1 outline-none"
                      title="Brightness (0-100)"
                    />
                  </div>
                )}

                {colorMode === 'RGB' && (
                  <div className="flex flex-1 min-w-0 bg-[#383838] border border-[#444] rounded-md overflow-hidden">
                    {(['r', 'g', 'b'] as const).map((ch, idx) => (
                      <input
                        key={ch}
                        type="number"
                        min={0}
                        max={255}
                        value={currentRgb[ch]}
                        onChange={(e) => {
                          const next = { ...currentRgb, [ch]: clamp(Number(e.target.value) || 0, 0, 255) };
                          commitColor(rgbToHex(next.r, next.g, next.b), true);
                        }}
                        className={`w-1/3 bg-transparent text-center text-[11px] font-mono py-1 outline-none ${
                          idx < 2 ? 'border-r border-[#444]' : ''
                        }`}
                        title={ch.toUpperCase()}
                      />
                    ))}
                  </div>
                )}

                {colorMode === 'HEX' && (
                  <input
                    type="text"
                    value={hexDraft}
                    onChange={(e) => setHexDraft(e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6).toUpperCase())}
                    onBlur={() => {
                      const norm = normalizeHex(hexDraft);
                      if (norm) commitColor(norm, true);
                      else setHexDraft(fillInfo.primaryColor.replace(/^#/, ''));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    }}
                    className="flex-1 min-w-0 bg-[#383838] border border-[#444] rounded-md px-2 py-1 text-[11px] font-mono uppercase outline-none"
                  />
                )}
              </div>

              {/* On this page swatches */}
              <div className="pt-2 border-t border-[#3f3f3f] space-y-1.5">
                <div className="text-[11px] font-medium text-[#b8b8b8]">On this page</div>
                <div className="grid grid-cols-9 gap-1.5">
                  {pageSwatches.map((hex) => (
                    <button
                      key={hex}
                      onClick={() => commitColor(hex, true)}
                      className={`w-5 h-5 rounded-[3px] border transition ${
                        !fillInfo.isMixedColor && fillInfo.primaryColor.toUpperCase() === hex.toUpperCase()
                          ? 'border-white scale-110'
                          : 'border-[#4a4a4a] hover:border-[#a8a8a8]'
                      }`}
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
