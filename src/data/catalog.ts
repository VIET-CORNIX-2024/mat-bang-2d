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
  // Phòng khách
  { type: 'sofa-3', name: 'Sofa 3 chỗ', category: 'living', width: 220, depth: 85, color: '#334155', stroke: '#94a3b8', icon: 'sofa' },
  { type: 'sofa-l', name: 'Sofa chữ L', category: 'living', width: 280, depth: 170, color: '#334155', stroke: '#94a3b8', icon: 'sofa-l' },
  { type: 'coffee-table', name: 'Bàn trà', category: 'living', width: 120, depth: 60, color: '#78350f', stroke: '#d97706', icon: 'table' },
  { type: 'tv-stand', name: 'Kệ TV', category: 'living', width: 200, depth: 40, color: '#3f3f46', stroke: '#a1a1aa', icon: 'tv' },
  { type: 'plant', name: 'Chậu cây', category: 'living', width: 50, depth: 50, color: '#14532d', stroke: '#4ade80', icon: 'plant' },

  // Phòng ngủ
  { type: 'bed-queen', name: 'Giường 1m6×2m', category: 'bedroom', width: 160, depth: 200, color: '#1e3a5f', stroke: '#60a5fa', icon: 'bed' },
  { type: 'bed-king', name: 'Giường 1m8×2m', category: 'bedroom', width: 180, depth: 200, color: '#1e3a5f', stroke: '#60a5fa', icon: 'bed' },
  { type: 'bed-single', name: 'Giường đơn', category: 'bedroom', width: 120, depth: 200, color: '#1e3a5f', stroke: '#60a5fa', icon: 'bed-single' },
  { type: 'wardrobe', name: 'Tủ quần áo', category: 'bedroom', width: 180, depth: 60, color: '#451a03', stroke: '#b45309', icon: 'wardrobe' },
  { type: 'desk', name: 'Bàn làm việc', category: 'bedroom', width: 120, depth: 60, color: '#3b2f2f', stroke: '#a8a29e', icon: 'desk' },

  // Bếp & Ăn
  { type: 'kitchen-counter', name: 'Bếp nấu', category: 'kitchen', width: 240, depth: 60, color: '#374151', stroke: '#9ca3af', icon: 'kitchen' },
  { type: 'dining-6', name: 'Bàn ăn 6 ghế', category: 'kitchen', width: 180, depth: 130, color: '#713f12', stroke: '#eab308', icon: 'dining-6' },
  { type: 'fridge', name: 'Tủ lạnh', category: 'kitchen', width: 80, depth: 75, color: '#1f2937', stroke: '#60a5fa', icon: 'fridge' },
  { type: 'sink-kitchen', name: 'Bồn rửa bếp', category: 'kitchen', width: 85, depth: 50, color: '#1e293b', stroke: '#38bdf8', icon: 'sink' },

  // WC / Tắm
  { type: 'toilet', name: 'Bồn cầu', category: 'bath', width: 45, depth: 70, color: '#1e293b', stroke: '#cbd5e1', icon: 'toilet' },
  { type: 'lavabo', name: 'Lavabo', category: 'bath', width: 60, depth: 45, color: '#1e293b', stroke: '#38bdf8', icon: 'sink' },
  { type: 'shower', name: 'Buồng tắm kính', category: 'bath', width: 100, depth: 100, color: '#0f2942', stroke: '#38bdf8', icon: 'shower' },

  // Đồ thờ (Phong thủy)
  { type: 'altar-ancestor', name: 'Bàn thờ gia tiên', category: 'altar', width: 153, depth: 69, color: '#4c1d1d', stroke: '#f59e0b', icon: 'altar' },
  { type: 'altar-buddha', name: 'Bàn thờ Phật', category: 'altar', width: 107, depth: 61, color: '#5b2121', stroke: '#fbbf24', icon: 'altar' },
  { type: 'altar-god', name: 'Thần Tài - Thổ Địa', category: 'altar', width: 60, depth: 50, color: '#6b1c1c', stroke: '#f59e0b', icon: 'altar' },
  { type: 'altar-kitchen', name: 'Bàn thờ ông Táo', category: 'altar', width: 48, depth: 40, color: '#5c1919', stroke: '#fbbf24', icon: 'altar' },

  // Kết cấu
  { type: 'stairs', name: 'Cầu thang', category: 'structure', width: 110, depth: 280, color: '#1e293b', stroke: '#94a3b8', icon: 'stairs' },
  { type: 'column', name: 'Cột chịu lực', category: 'structure', width: 25, depth: 25, color: '#475569', stroke: '#e2e8f0', icon: 'column' },
];
