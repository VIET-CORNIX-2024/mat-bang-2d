import React, { useRef, useState } from 'react';
import { Compass, Grid2X2, PenLine, SlidersHorizontal, Sofa, X } from 'lucide-react';
import { TopBar } from './components/TopBar';
import { LeftSidebar } from './components/LeftSidebar';
import { CanvasView } from './components/CanvasView';
import { RightInspector } from './components/RightInspector';
import { FloorTabs } from './components/FloorTabs';
import { usePlanStore } from './store/usePlanStore';

type MobileSheet = 'none' | 'tools' | 'catalog' | 'inspector';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sheet, setSheet] = useState<MobileSheet>('none');

  const selectionCount = usePlanStore((s) => s.selection.length);
  const addCompass = usePlanStore((s) => s.addCompass);
  const addFlyingStar = usePlanStore((s) => s.addFlyingStar);

  const toggleSheet = (target: Exclude<MobileSheet, 'none'>) => {
    setSheet((cur) => (cur === target ? 'none' : target));
  };

  return (
    <div className="flex flex-col h-[100dvh] w-screen bg-slate-950 text-slate-100 overflow-hidden overscroll-none">
      <TopBar canvasRef={canvasRef} />

      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Desktop Left Sidebar */}
        <div className="hidden lg:flex h-full shrink-0">
          <LeftSidebar />
        </div>

        {/* Main 2D Canvas (always full width on mobile/tablet) */}
        <CanvasView
          canvasRefExternal={canvasRef}
          onOpenInspector={() => setSheet('inspector')}
        />

        {/* Desktop Right Inspector */}
        <div className="hidden lg:flex h-full shrink-0">
          <RightInspector />
        </div>

        {/* Mobile / Tablet Slide-up Bottom Sheet Drawer */}
        {sheet !== 'none' && (
          <>
            <div
              className="lg:hidden absolute inset-0 bg-black/35 z-30"
              onClick={() => setSheet('none')}
            />
            <div className="lg:hidden absolute left-0 right-0 bottom-0 z-40 max-h-[62dvh] flex flex-col rounded-t-2xl bg-slate-900 border-t border-slate-700 shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-1 rounded-full bg-slate-600" />
                  <span className="text-xs font-semibold text-slate-200">
                    {sheet === 'tools'
                      ? 'Công cụ vẽ'
                      : sheet === 'catalog'
                        ? 'Nội thất & Đồ thờ'
                        : 'Thuộc tính & Phong thủy'}
                  </span>
                </div>
                <button
                  onClick={() => setSheet('none')}
                  className="p-1 rounded-md text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                >
                  <X size={16} />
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

      {/* Floor tabs */}
      <FloorTabs />

      {/* Mobile / Tablet Bottom Navigation Bar */}
      <nav className="lg:hidden flex items-center justify-around bg-slate-900 border-t border-slate-800 px-1 pt-1.5 pb-safe shrink-0 z-30">
        <button
          onClick={() => toggleSheet('tools')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-medium transition ${
            sheet === 'tools' ? 'text-sky-400 bg-sky-500/15' : 'text-slate-400'
          }`}
        >
          <PenLine size={18} />
          <span>Vẽ</span>
        </button>

        <button
          onClick={() => toggleSheet('catalog')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-medium transition ${
            sheet === 'catalog' ? 'text-sky-400 bg-sky-500/15' : 'text-slate-400'
          }`}
        >
          <Sofa size={18} />
          <span>Nội thất</span>
        </button>

        <button
          onClick={() => toggleSheet('inspector')}
          className={`relative flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-medium transition ${
            sheet === 'inspector' ? 'text-sky-400 bg-sky-500/15' : 'text-slate-400'
          }`}
        >
          <SlidersHorizontal size={18} />
          <span>Thuộc tính</span>
          {selectionCount > 0 && (
            <span className="absolute -top-0.5 right-1 min-w-4 h-4 px-1 rounded-full bg-sky-500 text-slate-950 text-[9px] font-bold flex items-center justify-center">
              {selectionCount}
            </span>
          )}
        </button>

        <button
          onClick={() => {
            addCompass();
            setSheet('none');
          }}
          className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-medium text-amber-300 active:bg-amber-500/15"
        >
          <Compass size={18} />
          <span>La Kinh</span>
        </button>

        <button
          onClick={() => {
            addFlyingStar(true);
            setSheet('none');
          }}
          className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-medium text-purple-300 active:bg-purple-500/15"
        >
          <Grid2X2 size={18} />
          <span>Cửu Cung</span>
        </button>
      </nav>
    </div>
  );
}
