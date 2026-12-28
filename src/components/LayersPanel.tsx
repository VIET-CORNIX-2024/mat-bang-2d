import React, { useMemo, useState } from 'react';
import {
  AppWindow,
  Armchair,
  ArrowDown,
  ArrowUp,
  BoxSelect,
  ChevronDown,
  ChevronRight,
  Circle,
  Compass,
  DoorOpen,
  Grid2X2,
  ListFilter,
  PenLine,
  Ruler,
  Search,
  Square,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { usePlanStore } from '../store/usePlanStore';
import { FloorPlanLayer, SectionItem, SelectionItem, isSelected } from '../types';
import { dist, formatLength } from '../utils/units';
import { getItemBBox } from '../utils/pathfinder';

interface LayerNode {
  kind: SelectionItem['kind'];
  id: string;
  label: string;
  meta?: string;
  icon: React.ReactNode;
  indexInArray: number;
  arrayLength: number;
}

interface LayerGroup {
  key: string;
  label: string;
  icon: React.ReactNode;
  items: LayerNode[];
}

function isInsideSection(
  sec: SectionItem,
  itemKind: SelectionItem['kind'],
  floor: FloorPlanLayer,
  id: string
): boolean {
  const b = getItemBBox(floor, { kind: itemKind, id });
  if (!b) return false;
  const tol = 2;
  return (
    b.minX >= sec.x - tol &&
    b.maxX <= sec.x + sec.width + tol &&
    b.minY >= sec.y - tol &&
    b.maxY <= sec.y + sec.height + tol
  );
}

interface LayersPanelProps {
  canvasRef?: React.RefObject<HTMLCanvasElement | null>;
}

export const LayersPanel: React.FC<LayersPanelProps> = ({ canvasRef }) => {
  const project = usePlanStore((s) => s.project);
  const selection = usePlanStore((s) => s.selection);
  const setCamera = usePlanStore((s) => s.setCamera);
  const selectSingle = usePlanStore((s) => s.selectSingle);
  const reorderLayer = usePlanStore((s) => s.reorderLayer);
  const moveLayerToTarget = usePlanStore((s) => s.moveLayerToTarget);
  const deleteWall = usePlanStore((s) => s.deleteWall);
  const deleteOpening = usePlanStore((s) => s.deleteOpening);
  const deleteFurniture = usePlanStore((s) => s.deleteFurniture);
  const deleteLabel = usePlanStore((s) => s.deleteLabel);
  const deleteMeasure = usePlanStore((s) => s.deleteMeasure);
  const deleteAngleMeasure = usePlanStore((s) => s.deleteAngleMeasure);
  const deleteAreaZone = usePlanStore((s) => s.deleteAreaZone);
  const deleteSection = usePlanStore((s) => s.deleteSection);
  const deleteCompass = usePlanStore((s) => s.deleteCompass);
  const deleteFlyingStar = usePlanStore((s) => s.deleteFlyingStar);

  // Clean Figma-like hierarchy: sections start expanded, dense groups start collapsed
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [dragState, setDragState] = useState<{ kind: SelectionItem['kind']; id: string } | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  const unit = project.unit;
  const floor =
    project.floors.find((f) => f.id === project.activeFloorId) || project.floors[0];

  const { sectionGroups, categoryGroups, totalCount } = useMemo(() => {
    const buildList = <T extends { id: string }>(
      arr: T[] | undefined,
      kind: SelectionItem['kind'],
      make: (item: T, idx: number) => Omit<LayerNode, 'kind' | 'id' | 'indexInArray' | 'arrayLength'>
    ): LayerNode[] => {
      const list = arr || [];
      const out: LayerNode[] = [];
      for (let i = list.length - 1; i >= 0; i--) {
        const item = list[i];
        out.push({
          kind,
          id: item.id,
          indexInArray: i,
          arrayLength: list.length,
          ...make(item, i),
        });
      }
      return out;
    };

    const allNodes: LayerNode[] = [
      ...buildList(floor.flyingStars, 'flyingStar', (fs) => ({
        label: fs.name,
        meta: `V${fs.period}`,
        icon: <Grid2X2 size={14} className="text-[#a855f7] shrink-0" />,
      })),
      ...buildList(floor.compasses, 'compass', (c) => ({
        label: c.name,
        meta: `${Math.round(c.rotation)}°`,
        icon: <Compass size={14} className="text-[#d97706] shrink-0" />,
      })),
      ...buildList(floor.labels, 'label', (l) => ({
        label: l.text.split('\n')[0] || 'Ghi chú',
        icon: <Type size={14} className="text-[#8e8e8e] shrink-0" />,
      })),
      ...buildList(floor.measures, 'measure', (m) => ({
        label: `Đo ${formatLength(dist(m.x1, m.y1, m.x2, m.y2), unit)}`,
        icon: <Ruler size={14} className="text-[#8e8e8e] shrink-0" />,
      })),
      ...buildList(floor.angleMeasures, 'angleMeasure', (_a, idx) => ({
        label: `Đo góc ${idx + 1}`,
        icon: <Ruler size={14} className="text-[#8e8e8e] shrink-0" />,
      })),
      ...buildList(floor.openings, 'opening', (o) => ({
        label:
          o.type === 'window'
            ? 'Cửa sổ'
            : o.type === 'double-door'
              ? 'Cửa 2 cánh'
              : o.type === 'sliding-door'
                ? 'Cửa lùa'
                : 'Cửa đi',
        meta: formatLength(o.width, unit),
        icon:
          o.type === 'window' ? (
            <AppWindow size={14} className="text-[#0284c7] shrink-0" />
          ) : (
            <DoorOpen size={14} className="text-[#0284c7] shrink-0" />
          ),
      })),
      ...buildList(floor.walls, 'wall', (w, idx) => ({
        label: `Tường ${idx + 1}`,
        meta: formatLength(dist(w.x1, w.y1, w.x2, w.y2), unit),
        icon: <PenLine size={14} className="text-[#8e8e8e] shrink-0" />,
      })),
      ...buildList(floor.furniture, 'furniture', (f) => ({
        label: f.name,
        icon: <Armchair size={14} className="text-[#8e8e8e] shrink-0" />,
      })),
      ...buildList(floor.areas, 'area', (a) => ({
        label: a.name,
        icon:
          a.shape === 'ellipse' ? (
            <Circle size={14} className="text-[#8e8e8e] shrink-0" />
          ) : (
            <Square size={14} className="text-[#8e8e8e] shrink-0" />
          ),
      })),
    ];

    const q = query.trim().toLowerCase();
    const matches = (n: LayerNode) => !q || n.label.toLowerCase().includes(q);

    // 1. Nested Section groups (just like Figma Section 1)
    const sections = [...(floor.sections || [])].reverse();
    const assigned = new Set<string>();
    const sGroups = sections
      .map((sec, sIdx) => {
        const children = allNodes.filter((n) => {
          const key = `${n.kind}:${n.id}`;
          if (assigned.has(key)) return false;
          if (isInsideSection(sec, n.kind, floor, n.id)) {
            assigned.add(key);
            return true;
          }
          return false;
        });
        return {
          node: {
            kind: 'section' as const,
            id: sec.id,
            label: sec.name,
            indexInArray: sections.length - 1 - sIdx,
            arrayLength: sections.length,
            icon: <BoxSelect size={14} className="text-[#8e8e8e] shrink-0" />,
          },
          children: q ? children.filter(matches) : children,
          visible: !q || sec.name.toLowerCase().includes(q) || children.some(matches),
        };
      })
      .filter((g) => g.visible);

    // 2. Remaining items neatly grouped by layer category for breathing room & hierarchy
    const free = allNodes.filter((n) => !assigned.has(`${n.kind}:${n.id}`) && matches(n));

    const groupDefs: { key: string; label: string; icon: React.ReactNode; kinds: SelectionItem['kind'][] }[] = [
      { key: 'fengshui', label: 'La Kinh & Cửu Cung', icon: <Compass size={14} className="text-[#a855f7] shrink-0" />, kinds: ['flyingStar', 'compass'] },
      { key: 'annotations', label: 'Ghi chú & Đo đạc', icon: <Ruler size={14} className="text-[#8e8e8e] shrink-0" />, kinds: ['label', 'measure', 'angleMeasure'] },
      { key: 'openings', label: 'Cửa đi & Cửa sổ', icon: <DoorOpen size={14} className="text-[#0284c7] shrink-0" />, kinds: ['opening'] },
      { key: 'walls', label: 'Tường', icon: <PenLine size={14} className="text-[#8e8e8e] shrink-0" />, kinds: ['wall'] },
      { key: 'furniture', label: 'Nội thất', icon: <Armchair size={14} className="text-[#8e8e8e] shrink-0" />, kinds: ['furniture'] },
      { key: 'areas', label: 'Diện tích', icon: <Square size={14} className="text-[#8e8e8e] shrink-0" />, kinds: ['area'] },
    ];

    const cGroups: LayerGroup[] = groupDefs
      .map((def) => ({
        key: def.key,
        label: def.label,
        icon: def.icon,
        items: free.filter((n) => def.kinds.includes(n.kind)),
      }))
      .filter((g) => g.items.length > 0);

    return {
      sectionGroups: sGroups,
      categoryGroups: cGroups,
      totalCount: allNodes.length + sections.length,
    };
  }, [floor, unit, query]);

  const handleDelete = (kind: SelectionItem['kind'], id: string) => {
    switch (kind) {
      case 'wall': deleteWall(id); break;
      case 'opening': deleteOpening(id); break;
      case 'furniture': deleteFurniture(id); break;
      case 'label': deleteLabel(id); break;
      case 'measure': deleteMeasure(id); break;
      case 'angleMeasure': deleteAngleMeasure(id); break;
      case 'area': deleteAreaZone(id); break;
      case 'section': deleteSection(id); break;
      case 'compass': deleteCompass(id); break;
      case 'flyingStar': deleteFlyingStar(id); break;
    }
  };

  const focusObject = (kind: SelectionItem['kind'], id: string) => {
    selectSingle({ kind, id }, false);
    const bbox = getItemBBox(floor, { kind, id });
    if (!bbox) return;
    const cx = (bbox.minX + bbox.maxX) / 2;
    const cy = (bbox.minY + bbox.maxY) / 2;
    const bw = Math.max(40, bbox.maxX - bbox.minX);
    const bh = Math.max(40, bbox.maxY - bbox.minY);
    const el = canvasRef?.current;
    const viewW = el ? el.clientWidth : 900;
    const viewH = el ? el.clientHeight : 600;
    const pad = 1.65;
    const zoom = Math.max(0.25, Math.min(2.2, Math.min(viewW / (bw * pad), viewH / (bh * pad))));
    setCamera({ x: cx, y: cy, zoom });
  };

  const toggleGroup = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderRow = (node: LayerNode, indentLevel: 0 | 1 | 2 = 1) => {
    const selected = isSelected(selection, node.kind, node.id);
    const isDropOver =
      dropTargetId === `${node.kind}:${node.id}` &&
      dragState?.kind === node.kind &&
      dragState?.id !== node.id;

    const padClass = indentLevel === 2 ? 'pl-11' : indentLevel === 1 ? 'pl-7' : 'pl-2.5';

    return (
      <div
        key={`${node.kind}:${node.id}`}
        draggable
        onDragStart={(e) => {
          setDragState({ kind: node.kind, id: node.id });
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragOver={(e) => {
          if (dragState && dragState.kind === node.kind && dragState.id !== node.id) {
            e.preventDefault();
            setDropTargetId(`${node.kind}:${node.id}`);
          }
        }}
        onDragLeave={() => {
          if (dropTargetId === `${node.kind}:${node.id}`) setDropTargetId(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (dragState && dragState.kind === node.kind && dragState.id !== node.id) {
            moveLayerToTarget(node.kind, dragState.id, node.id);
          }
          setDragState(null);
          setDropTargetId(null);
        }}
        onDragEnd={() => {
          setDragState(null);
          setDropTargetId(null);
        }}
        onClick={(e) =>
          selectSingle({ kind: node.kind, id: node.id }, e.shiftKey || e.ctrlKey || e.metaKey)
        }
        onDoubleClick={(e) => {
          e.stopPropagation();
          focusObject(node.kind, node.id);
        }}
        title="Double-click để nhảy tới đối tượng trên bản vẽ"
        className={`group flex items-center gap-2.5 h-8 pr-2.5 rounded-md cursor-pointer text-[13px] transition ${padClass} ${
          selected
            ? 'bg-[#384457] text-white font-medium'
            : 'text-[#d4d4d4] hover:bg-[#343434] hover:text-[#f0f0f0]'
        } ${isDropOver ? 'ring-1 ring-[#0d99ff]' : ''}`}
      >
        {node.icon}
        <span className="truncate flex-1">{node.label}</span>
        {node.meta && (
          <span className="text-[11px] font-mono text-[#8e8e8e] shrink-0 group-hover:hidden">
            {node.meta}
          </span>
        )}
        <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
          {node.arrayLength > 1 && (
            <>
              <button
                type="button"
                disabled={node.indexInArray >= node.arrayLength - 1}
                onClick={(e) => {
                  e.stopPropagation();
                  reorderLayer(node.kind, node.id, 'up');
                }}
                className="p-0.5 rounded text-[#8e8e8e] hover:text-[#f0f0f0] hover:bg-[#464646] disabled:opacity-25"
                title="Đưa lên trên"
              >
                <ArrowUp size={12} />
              </button>
              <button
                type="button"
                disabled={node.indexInArray <= 0}
                onClick={(e) => {
                  e.stopPropagation();
                  reorderLayer(node.kind, node.id, 'down');
                }}
                className="p-0.5 rounded text-[#8e8e8e] hover:text-[#f0f0f0] hover:bg-[#464646] disabled:opacity-25"
                title="Đưa xuống dưới"
              >
                <ArrowDown size={12} />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(node.kind, node.id);
            }}
            className="p-0.5 rounded text-[#8e8e8e] hover:text-[#f87171] hover:bg-[#3e2929]"
            title="Xóa"
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>
    );
  };

  const toggleAllGroups = () => {
    const anyExpanded = categoryGroups.some((g) => expandedKeys[g.key]);
    const next: Record<string, boolean> = {};
    if (!anyExpanded) {
      for (const g of categoryGroups) next[g.key] = true;
    }
    setExpandedKeys(next);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Clean Figma Layers header */}
      <div className="flex items-center justify-between px-3 pt-3 pb-2 shrink-0">
        <span className="text-[13px] font-semibold text-[#f0f0f0]">Layers</span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => {
              setSearchOpen((v) => !v);
              if (searchOpen) setQuery('');
            }}
            className={`p-1 rounded-md transition ${
              searchOpen
                ? 'bg-[#e8e8e8] text-[#181818]'
                : 'text-[#8e8e8e] hover:text-[#f0f0f0] hover:bg-[#383838]'
            }`}
            title="Tìm nhanh layer"
          >
            {searchOpen ? <X size={13.5} /> : <Search size={13.5} />}
          </button>
          <button
            type="button"
            onClick={toggleAllGroups}
            className="p-1 rounded-md text-[#8e8e8e] hover:text-[#f0f0f0] hover:bg-[#383838] transition"
            title="Mở rộng / Thu gọn tất cả nhóm"
          >
            <ListFilter size={13.5} />
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="px-3 pb-2 shrink-0">
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm layer..."
            className="w-full h-7 bg-[#383838] rounded-md px-2.5 text-[12px] text-[#f0f0f0] outline-none ring-1 ring-transparent focus:ring-[#0d99ff] placeholder:text-[#8a8a8a]"
          />
        </div>
      )}

      {/* Clean spacious Figma-style tree */}
      <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-0.5 min-h-0">
        {totalCount === 0 && (
          <div className="px-2 py-8 text-center text-[12px] text-[#8a8a8a]">
            Chưa có đối tượng nào trên tầng này.
          </div>
        )}

        {/* Section groups with indented children (matching Figma's Section 1) */}
        {sectionGroups.map(({ node, children }) => {
          const isCollapsed = Boolean(collapsedSections[node.id]);
          const selected = isSelected(selection, 'section', node.id);
          return (
            <div key={`sec-${node.id}`} className="space-y-0.5 py-0.5">
              <div
                onClick={(e) =>
                  selectSingle(
                    { kind: 'section', id: node.id },
                    e.shiftKey || e.ctrlKey || e.metaKey
                  )
                }
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  focusObject('section', node.id);
                }}
                title="Double-click để nhảy tới vùng chọn này"
                className={`group flex items-center gap-2 h-8 px-1.5 rounded-md cursor-pointer text-[13px] transition ${
                  selected
                    ? 'bg-[#384457] text-white font-medium'
                    : 'text-[#f0f0f0] hover:bg-[#343434]'
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCollapsedSections((prev) => ({ ...prev, [node.id]: !prev[node.id] }));
                  }}
                  className="p-0.5 rounded text-[#8e8e8e] hover:text-[#f0f0f0] shrink-0"
                >
                  {children.length > 0 ? (
                    isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />
                  ) : (
                    <span className="w-3 inline-block" />
                  )}
                </button>
                {node.icon}
                <span className="truncate flex-1 font-medium">{node.label}</span>
                <span className="text-[11px] font-mono text-[#8e8e8e] shrink-0 group-hover:hidden">
                  {children.length}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteSection(node.id);
                  }}
                  className="hidden group-hover:block p-0.5 rounded text-[#8e8e8e] hover:text-[#f87171] hover:bg-[#3e2929]"
                  title="Xóa vùng chọn"
                >
                  <Trash2 size={12} />
                </button>
              </div>
              {!isCollapsed && children.map((child) => renderRow(child, 2))}
            </div>
          );
        })}

        {/* Category folders with clean Figma spacing & hierarchy */}
        {categoryGroups.map((group) => {
          const isSingle = group.items.length === 1;
          const isExpanded = Boolean(expandedKeys[group.key]) || Boolean(query.trim());

          // Single item renders directly without redundant wrapper folder
          if (isSingle) {
            return renderRow(group.items[0], 0);
          }

          return (
            <div key={group.key} className="space-y-0.5 py-0.5">
              <div
                onClick={() => toggleGroup(group.key)}
                className="flex items-center gap-2 h-8 px-1.5 rounded-md cursor-pointer text-[13px] text-[#e0e0e0] hover:bg-[#343434] transition"
              >
                <span className="text-[#8e8e8e] shrink-0 flex items-center justify-center w-4">
                  {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </span>
                {group.icon}
                <span className="truncate flex-1 font-medium">{group.label}</span>
                <span className="text-[11px] font-mono text-[#8e8e8e] pr-1 shrink-0">
                  {group.items.length}
                </span>
              </div>
              {isExpanded && (
                <div className="space-y-0.5">
                  {group.items.map((item) => renderRow(item, 1))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
