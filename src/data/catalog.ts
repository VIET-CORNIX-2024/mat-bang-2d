import { FurnitureCategory, FurnitureCatalogItem } from '../types';

export const CATEGORY_LABELS: Record<FurnitureCategory, string> = {
  living: 'Phòng khách',
  bedroom: 'Phòng ngủ',
  kitchen: 'Bếp & Ăn',
  bath: 'WC / Tắm',
  altar: 'Đồ thờ',
  structure: 'Kết cấu',
};

export const FURNITURE_CATALOG: FurnitureCatalogItem[] = [
  // Phòng khách (AutoCAD Residential Living Blocks)
  { type: 'sofa-1', name: 'Ghế đơn / Armchair', category: 'living', width: 85, depth: 80, color: '#334155', stroke: '#94a3b8', icon: 'sofa-1' },
  { type: 'sofa-2', name: 'Sofa 2 chỗ', category: 'living', width: 160, depth: 85, color: '#334155', stroke: '#94a3b8', icon: 'sofa' },
  { type: 'sofa-3', name: 'Sofa 3 chỗ', category: 'living', width: 220, depth: 85, color: '#334155', stroke: '#94a3b8', icon: 'sofa' },
  { type: 'sofa-l', name: 'Sofa chữ L', category: 'living', width: 280, depth: 170, color: '#334155', stroke: '#94a3b8', icon: 'sofa-l' },
  { type: 'sofa-u', name: 'Sofa chữ U', category: 'living', width: 320, depth: 200, color: '#334155', stroke: '#94a3b8', icon: 'sofa-u' },
  { type: 'coffee-table', name: 'Bàn trà chữ nhật', category: 'living', width: 120, depth: 60, color: '#78350f', stroke: '#d97706', icon: 'table' },
  { type: 'coffee-round', name: 'Bàn trà tròn', category: 'living', width: 90, depth: 90, color: '#78350f', stroke: '#d97706', icon: 'table-round' },
  { type: 'side-table', name: 'Bàn góc / Tab', category: 'living', width: 50, depth: 50, color: '#78350f', stroke: '#d97706', icon: 'table' },
  { type: 'tv-stand', name: 'Kệ TV', category: 'living', width: 200, depth: 40, color: '#3f3f46', stroke: '#a1a1aa', icon: 'tv' },
  { type: 'bookshelf', name: 'Kệ sách', category: 'living', width: 120, depth: 35, color: '#451a03', stroke: '#b45309', icon: 'bookshelf' },
  { type: 'piano', name: 'Đàn Piano', category: 'living', width: 150, depth: 65, color: '#18181b', stroke: '#a1a1aa', icon: 'piano' },
  { type: 'rug', name: 'Thảm trải sàn', category: 'living', width: 240, depth: 170, color: 'rgba(148,163,184,0.16)', stroke: '#94a3b8', icon: 'rug' },
  { type: 'plant', name: 'Chậu cây', category: 'living', width: 50, depth: 50, color: '#14532d', stroke: '#4ade80', icon: 'plant' },

  // Phòng ngủ (AutoCAD Bedroom Blocks)
  { type: 'bed-single', name: 'Giường đơn', category: 'bedroom', width: 120, depth: 200, color: '#1e3a5f', stroke: '#60a5fa', icon: 'bed-single' },
  { type: 'bed-queen', name: 'Giường 1m6×2m', category: 'bedroom', width: 160, depth: 200, color: '#1e3a5f', stroke: '#60a5fa', icon: 'bed' },
  { type: 'bed-king', name: 'Giường 1m8×2m', category: 'bedroom', width: 180, depth: 200, color: '#1e3a5f', stroke: '#60a5fa', icon: 'bed' },
  { type: 'bed-round', name: 'Giường tròn', category: 'bedroom', width: 220, depth: 220, color: '#1e3a5f', stroke: '#60a5fa', icon: 'bed-round' },
  { type: 'bunk-bed', name: 'Giường tầng', category: 'bedroom', width: 100, depth: 200, color: '#1e3a5f', stroke: '#60a5fa', icon: 'bunk-bed' },
  { type: 'crib', name: 'Cũi em bé', category: 'bedroom', width: 70, depth: 130, color: '#334155', stroke: '#93c5fd', icon: 'crib' },
  { type: 'nightstand', name: 'Tab đầu giường', category: 'bedroom', width: 50, depth: 45, color: '#451a03', stroke: '#b45309', icon: 'table' },
  { type: 'wardrobe', name: 'Tủ quần áo', category: 'bedroom', width: 180, depth: 60, color: '#451a03', stroke: '#b45309', icon: 'wardrobe' },
  { type: 'vanity', name: 'Bàn trang điểm', category: 'bedroom', width: 100, depth: 45, color: '#3b2f2f', stroke: '#d6d3d1', icon: 'vanity' },
  { type: 'desk', name: 'Bàn làm việc', category: 'bedroom', width: 120, depth: 60, color: '#3b2f2f', stroke: '#a8a29e', icon: 'desk' },
  { type: 'chair', name: 'Ghế đơn', category: 'bedroom', width: 50, depth: 50, color: '#334155', stroke: '#94a3b8', icon: 'chair' },

  // Bếp & Ăn (AutoCAD Kitchen & Dining Blocks)
  { type: 'kitchen-counter', name: 'Bếp nấu chữ I', category: 'kitchen', width: 240, depth: 60, color: '#374151', stroke: '#9ca3af', icon: 'kitchen' },
  { type: 'kitchen-l', name: 'Tủ bếp chữ L', category: 'kitchen', width: 260, depth: 180, color: '#374151', stroke: '#9ca3af', icon: 'kitchen-l' },
  { type: 'kitchen-island', name: 'Đảo bếp', category: 'kitchen', width: 180, depth: 90, color: '#374151', stroke: '#cbd5e1', icon: 'table' },
  { type: 'stove-2', name: 'Bếp từ / gas đôi', category: 'kitchen', width: 75, depth: 45, color: '#111827', stroke: '#f87171', icon: 'stove' },
  { type: 'sink-kitchen', name: 'Bồn rửa bếp', category: 'kitchen', width: 85, depth: 50, color: '#1e293b', stroke: '#38bdf8', icon: 'sink' },
  { type: 'fridge', name: 'Tủ lạnh', category: 'kitchen', width: 80, depth: 75, color: '#1f2937', stroke: '#60a5fa', icon: 'fridge' },
  { type: 'dishwasher', name: 'Máy rửa chén', category: 'kitchen', width: 60, depth: 60, color: '#1f2937', stroke: '#94a3b8', icon: 'washer' },
  { type: 'dining-4', name: 'Bàn ăn 4 ghế', category: 'kitchen', width: 130, depth: 120, color: '#713f12', stroke: '#eab308', icon: 'dining-4' },
  { type: 'dining-6', name: 'Bàn ăn 6 ghế', category: 'kitchen', width: 180, depth: 130, color: '#713f12', stroke: '#eab308', icon: 'dining-6' },
  { type: 'dining-8', name: 'Bàn ăn 8 ghế', category: 'kitchen', width: 220, depth: 140, color: '#713f12', stroke: '#eab308', icon: 'dining-8' },
  { type: 'dining-round', name: 'Bàn ăn tròn 6 ghế', category: 'kitchen', width: 140, depth: 140, color: '#713f12', stroke: '#eab308', icon: 'dining-round' },

  // WC / Tắm (AutoCAD Plumbing & Bath Blocks)
  { type: 'toilet', name: 'Bồn cầu', category: 'bath', width: 45, depth: 70, color: '#1e293b', stroke: '#cbd5e1', icon: 'toilet' },
  { type: 'bidet', name: 'Chậu Bidet', category: 'bath', width: 40, depth: 60, color: '#1e293b', stroke: '#cbd5e1', icon: 'toilet' },
  { type: 'urinal', name: 'Bồn tiểu nam', category: 'bath', width: 40, depth: 40, color: '#1e293b', stroke: '#cbd5e1', icon: 'urinal' },
  { type: 'lavabo', name: 'Lavabo', category: 'bath', width: 60, depth: 45, color: '#1e293b', stroke: '#38bdf8', icon: 'sink' },
  { type: 'shower', name: 'Buồng tắm kính', category: 'bath', width: 100, depth: 100, color: '#0f2942', stroke: '#38bdf8', icon: 'shower' },
  { type: 'bathtub', name: 'Bồn tắm nằm', category: 'bath', width: 170, depth: 80, color: '#0f2942', stroke: '#38bdf8', icon: 'bathtub' },
  { type: 'bathtub-corner', name: 'Bồn tắm góc', category: 'bath', width: 130, depth: 130, color: '#0f2942', stroke: '#38bdf8', icon: 'bathtub-corner' },
  { type: 'washing-machine', name: 'Máy giặt', category: 'bath', width: 60, depth: 60, color: '#1e293b', stroke: '#94a3b8', icon: 'washer' },

  // Đồ thờ (Phong thủy)
  { type: 'altar-ancestor', name: 'Bàn thờ gia tiên', category: 'altar', width: 153, depth: 69, color: '#4c1d1d', stroke: '#f59e0b', icon: 'altar' },
  { type: 'altar-buddha', name: 'Bàn thờ Phật', category: 'altar', width: 107, depth: 61, color: '#5b2121', stroke: '#fbbf24', icon: 'altar' },
  { type: 'altar-god', name: 'Thần Tài - Thổ Địa', category: 'altar', width: 60, depth: 50, color: '#6b1c1c', stroke: '#f59e0b', icon: 'altar' },
  { type: 'altar-kitchen', name: 'Bàn thờ ông Táo', category: 'altar', width: 48, depth: 40, color: '#5c1919', stroke: '#fbbf24', icon: 'altar' },
  { type: 'altar-cabinet', name: 'Tủ thờ chạm', category: 'altar', width: 175, depth: 81, color: '#451a1a', stroke: '#fbbf24', icon: 'altar' },
  { type: 'incense-table', name: 'Bàn cúng / Sập thờ', category: 'altar', width: 197, depth: 107, color: '#4c1d1d', stroke: '#f59e0b', icon: 'altar' },

  // Kết cấu & Giao thông (AutoCAD Structure & Vehicles)
  { type: 'stairs', name: 'Cầu thang thẳng', category: 'structure', width: 110, depth: 280, color: '#1e293b', stroke: '#94a3b8', icon: 'stairs' },
  { type: 'stairs-u', name: 'Cầu thang chữ U', category: 'structure', width: 220, depth: 280, color: '#1e293b', stroke: '#94a3b8', icon: 'stairs-u' },
  { type: 'stairs-spiral', name: 'Cầu thang xoắn', category: 'structure', width: 160, depth: 160, color: '#1e293b', stroke: '#94a3b8', icon: 'stairs-spiral' },
  { type: 'elevator', name: 'Thang máy', category: 'structure', width: 150, depth: 150, color: '#1e293b', stroke: '#94a3b8', icon: 'elevator' },
  { type: 'column', name: 'Cột vuông', category: 'structure', width: 25, depth: 25, color: '#475569', stroke: '#e2e8f0', icon: 'column' },
  { type: 'column-round', name: 'Cột tròn', category: 'structure', width: 35, depth: 35, color: '#475569', stroke: '#e2e8f0', icon: 'column-round' },
  { type: 'partition', name: 'Vách ngăn / Bình phong', category: 'structure', width: 160, depth: 15, color: '#451a03', stroke: '#d97706', icon: 'partition' },
  { type: 'car', name: 'Ô tô', category: 'structure', width: 185, depth: 450, color: '#1e293b', stroke: '#94a3b8', icon: 'car' },
  { type: 'motorbike', name: 'Xe máy', category: 'structure', width: 70, depth: 190, color: '#1e293b', stroke: '#94a3b8', icon: 'motorbike' },
];
