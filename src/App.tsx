import React, { useEffect, useRef, useState } from 'react';
import { Compass, Grid2X2, PenLine, SlidersHorizontal, Sofa, X } from 'lucide-react';
import { LeftSidebar } from './components/LeftSidebar';
import { CanvasView } from './components/CanvasView';
import { RightInspector } from './components/RightInspector';
import { FloatingToolbar } from './components/FloatingToolbar';
import { FengShuiPropsPopup } from './components/FengShuiPropsPopup';
import { usePlanStore } from './store/usePlanStore';

type MobileSheet = 'none' | 'tools' | 'catalog' | 'inspector';

const LEFT_W_KEY = 'floorplan_left_sidebar_w';
const RIGHT_W_KEY = 'floorplan_right_sidebar_w';

function readStoredWidth(key: string, fallback: number, min: number, max: number): number {
  try {
    const v = Number(localStorage.getItem(key));
    if (Number.isFinite(v) && v >= min && v <= max) return v;
  } catch {
    // ignore
  }
  return fallback;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sheet, setSheet] = useState<MobileSheet>('none');
  const [leftWidth, setLeftWidth] = useState(() => readStoredWidth(LEFT_W_KEY, 276, 220, 480));
  const [rightWidth, setRightWidth] = useState(() => readStoredWidth(RIGHT_W_KEY, 320, 260, 560));
  const [draggingSide, setDraggingSide] = useState<'left' | 'right' | null>(null);

  const selectionCount = usePlanStore((s) => s.selection.length);
  const addCompass = usePlanStore((s) => s.addCompass);
  const addFlyingStar = usePlanStore((s) => s.addFlyingStar);

  const toggleSheet = (target: Exclude<MobileSheet, 'none'>) => {
    setSheet((cur) => (cur === target ? 'none' : target));
  };

  useEffect(() => {
    if (!draggingSide) return;
    const onMove = (e: PointerEvent) => {
      if (draggingSide === 'left') {
        const next = Math.max(220, Math.min(480, e.clientX));
        setLeftWidth(next);
        try {
          localStorage.setItem(LEFT_W_KEY, String(Math.round(next)));
        } catch {
          // ignore
        }
      } else {
        const next = Math.max(260, Math.min(560, window.innerWidth - e.clientX));
        setRightWidth(next);
        try {
          localStorage.setItem(RIGHT_W_KEY, String(Math.round(next)));
        } catch {
          // ignore
        }
      }
    };
    const onUp = () => setDraggingSide(null);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingSide]);

  return (
    <div className="flex flex-col h-[100dvh] w-screen bg-[#1e1e1e] text-[#f0f0f0] overflow-hidden overscroll-none">
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Desktop Resizable Left Sidebar */}
        <div
          className="hidden lg:flex h-full shrink-0 relative"
          style={{ width: leftWidth }}
        >
          <LeftSidebar canvasRef={canvasRef} />
          <div
            onPointerDown={() => setDraggingSide('left')}
            title="Kéo để thay đổi độ rộng thanh bên trái"
            className={`absolute top-0 right-0 h-full w-1.5 -mr-0.5 cursor-col-resize z-30 transition-colors ${
              draggingSide === 'left' ? 'bg-[#a0a0a0]' : 'hover:bg-[#6e6e6e]/70'
            }`}
          />
        </div>

        {/* Main 2D Canvas + Centered Floating Bottom Toolbar Dock */}
        <div className="relative flex-1 min-w-0 h-full overflow-hidden">
          <CanvasView
            canvasRefExternal={canvasRef}
            onOpenInspector={() => setSheet('inspector')}
          />
          <FloatingToolbar />
          <FengShuiPropsPopup />
        </div>

        {/* Desktop Resizable Right Inspector */}
        <div
          className="hidden lg:flex h-full shrink-0 relative"
          style={{ width: rightWidth }}
        >
          <div
            onPointerDown={() => setDraggingSide('right')}
            title="Kéo để thay đổi độ rộng thanh thuộc tính bên phải"
            className={`absolute top-0 left-0 h-full w-1.5 -ml-0.5 cursor-col-resize z-30 transition-colors ${
              draggingSide === 'right' ? 'bg-[#a0a0a0]' : 'hover:bg-[#6e6e6e]/70'
            }`}
          />
          <RightInspector canvasRef={canvasRef} />
        </div>

        {/* Mobile / Tablet Slide-up Bottom Sheet Drawer */}
        {sheet !== 'none' && (
          <>
            <div
              className="lg:hidden absolute inset-0 bg-black/45 z-30"
              onClick={() => setSheet('none')}
            />
            <div className="lg:hidden absolute left-0 right-0 bottom-0 z-40 max-h-[68dvh] flex flex-col rounded-t-2xl bg-[#2c2c2c] border-t border-[#444444] shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-[#3f3f3f] shrink-0">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-1 rounded-full bg-[#555555]" />
                  <span className="text-sm font-semibold text-[#f0f0f0]">
                    {sheet === 'tools'
                      ? 'Công cụ vẽ'
                      : sheet === 'catalog'
                        ? 'Nội thất & Đồ thờ'
                        : 'Thuộc tính & Phong thủy'}
                  </span>
                </div>
                <button
                  onClick={() => setSheet('none')}
                  className="p-1.5 rounded-lg text-[#a0a0a0] hover:bg-[#3c3c3c] hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto">
                {sheet === 'tools' && (
                  <LeftSidebar mode="tools-only" onActionDone={() => setSheet('none')} />
                )}
                {sheet === 'catalog' && (
                  <LeftSidebar mode="catalog-only" onActionDone={() => setSheet('none')} />
                )}
                {sheet === 'inspector' && <RightInspector drawer />}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Mobile / Tablet Bottom Navigation Bar */}
      <nav className="lg:hidden flex items-center justify-around bg-[#2c2c2c] border-t border-[#3f3f3f] px-1 pt-1.5 pb-safe shrink-0 z-30">
        <button
          onClick={() => toggleSheet('tools')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition ${
            sheet === 'tools' ? 'text-[#181818] bg-[#e8e8e8]' : 'text-[#a8a8a8]'
          }`}
        >
          <PenLine size={20} />
          <span>Vẽ</span>
        </button>

        <button
          onClick={() => toggleSheet('catalog')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition ${
            sheet === 'catalog' ? 'text-[#181818] bg-[#e8e8e8]' : 'text-[#a8a8a8]'
          }`}
        >
          <Sofa size={20} />
          <span>Nội thất</span>
        </button>

        <button
          onClick={() => toggleSheet('inspector')}
          className={`relative flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition ${
            sheet === 'inspector' ? 'text-[#181818] bg-[#e8e8e8]' : 'text-[#a8a8a8]'
          }`}
        >
          <SlidersHorizontal size={20} />
          <span>Thuộc tính</span>
          {selectionCount > 0 && (
            <span className="absolute -top-0.5 right-1 min-w-4 h-4 px-1 rounded-full bg-[#e8e8e8] text-[#181818] text-[10px] font-bold flex items-center justify-center">
              {selectionCount}
            </span>
          )}
        </button>

        <button
          onClick={() => {
            addCompass();
            setSheet('none');
          }}
          className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-lg text-[11px] font-medium text-[#d4d4d4] active:bg-[#3c3c3c]"
        >
          <Compass size={20} />
          <span>La Kinh</span>
        </button>

        <button
          onClick={() => {
            addFlyingStar(true);
            setSheet('none');
          }}
          className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-lg text-[11px] font-medium text-[#d4d4d4] active:bg-[#3c3c3c]"
        >
          <Grid2X2 size={20} />
          <span>Cửu Cung</span>
        </button>
      </nav>
    </div>
  );
}
