/** 24 Sơn Hướng (24 Mountains) ordered clockwise starting from North (0° = Tý) */
export interface Mountain24 {
  name: string;
  degree: number; // center angle in degrees (0 = North, 90 = East, 180 = South, 270 = West)
  element: 'Thủy' | 'Thổ' | 'Mộc' | 'Hỏa' | 'Kim';
  polarity: '+' | '-';
  trigram: string;
}

export const MOUNTAINS_24: Mountain24[] = [
  { name: 'Tý', degree: 0, element: 'Thủy', polarity: '+', trigram: 'Khảm' },
  { name: 'Quý', degree: 15, element: 'Thủy', polarity: '-', trigram: 'Khảm' },
  { name: 'Sửu', degree: 30, element: 'Thổ', polarity: '-', trigram: 'Cấn' },
  { name: 'Cấn', degree: 45, element: 'Thổ', polarity: '+', trigram: 'Cấn' },
  { name: 'Dần', degree: 60, element: 'Mộc', polarity: '+', trigram: 'Cấn' },
  { name: 'Giáp', degree: 75, element: 'Mộc', polarity: '+', trigram: 'Chấn' },
  { name: 'Mão', degree: 90, element: 'Mộc', polarity: '-', trigram: 'Chấn' },
  { name: 'Ất', degree: 105, element: 'Mộc', polarity: '-', trigram: 'Chấn' },
  { name: 'Thìn', degree: 120, element: 'Thổ', polarity: '+', trigram: 'Tốn' },
  { name: 'Tốn', degree: 135, element: 'Mộc', polarity: '-', trigram: 'Tốn' },
  { name: 'Tỵ', degree: 150, element: 'Hỏa', polarity: '-', trigram: 'Tốn' },
  { name: 'Bính', degree: 165, element: 'Hỏa', polarity: '+', trigram: 'Ly' },
  { name: 'Ngọ', degree: 180, element: 'Hỏa', polarity: '+', trigram: 'Ly' },
  { name: 'Đinh', degree: 195, element: 'Hỏa', polarity: '-', trigram: 'Ly' },
  { name: 'Mùi', degree: 210, element: 'Thổ', polarity: '-', trigram: 'Khôn' },
  { name: 'Khôn', degree: 225, element: 'Thổ', polarity: '-', trigram: 'Khôn' },
  { name: 'Thân', degree: 240, element: 'Kim', polarity: '+', trigram: 'Khôn' },
  { name: 'Canh', degree: 255, element: 'Kim', polarity: '+', trigram: 'Đoài' },
  { name: 'Dậu', degree: 270, element: 'Kim', polarity: '-', trigram: 'Đoài' },
  { name: 'Tân', degree: 285, element: 'Kim', polarity: '-', trigram: 'Đoài' },
  { name: 'Tuất', degree: 300, element: 'Thổ', polarity: '+', trigram: 'Càn' },
  { name: 'Càn', degree: 315, element: 'Kim', polarity: '+', trigram: 'Càn' },
  { name: 'Hợi', degree: 330, element: 'Thủy', polarity: '-', trigram: 'Càn' },
  { name: 'Nhâm', degree: 345, element: 'Thủy', polarity: '+', trigram: 'Khảm' },
];

export interface Direction8 {
  code: string;
  name: string;
  trigram: string;
  symbol: string;
  degree: number;
  element: string;
  color: string;
}

export const DIRECTIONS_8: Direction8[] = [
  { code: 'B', name: 'Bắc', trigram: 'Khảm', symbol: '☵', degree: 0, element: 'Thủy', color: '#38bdf8' },
  { code: 'ĐB', name: 'Đông Bắc', trigram: 'Cấn', symbol: '☶', degree: 45, element: 'Thổ', color: '#facc15' },
  { code: 'Đ', name: 'Đông', trigram: 'Chấn', symbol: '☳', degree: 90, element: 'Mộc', color: '#4ade80' },
  { code: 'ĐN', name: 'Đông Nam', trigram: 'Tốn', symbol: '☴', degree: 135, element: 'Mộc', color: '#34d399' },
  { code: 'N', name: 'Nam', trigram: 'Ly', symbol: '☲', degree: 180, element: 'Hỏa', color: '#f87171' },
  { code: 'TN', name: 'Tây Nam', trigram: 'Khôn', symbol: '☷', degree: 225, element: 'Thổ', color: '#fbbf24' },
  { code: 'T', name: 'Tây', trigram: 'Đoài', symbol: '☱', degree: 270, element: 'Kim', color: '#e2e8f0' },
  { code: 'TB', name: 'Tây Bắc', trigram: 'Càn', symbol: '☰', degree: 315, element: 'Kim', color: '#cbd5e1' },
];

export const ELEMENT_COLORS: Record<Mountain24['element'], string> = {
  Thủy: '#38bdf8',
  Mộc: '#4ade80',
  Hỏa: '#f87171',
  Thổ: '#fbbf24',
  Kim: '#e2e8f0',
};

export function normalizeAngle(deg: number): number {
  let a = deg % 360;
  if (a < 0) a += 360;
  return a;
}

/** Given a compass facing angle (0..360), return the matching 24-mountain and 8-direction info */
export function getBearingInfo(deg: number): { mountain: Mountain24; direction: Direction8; degree: number } {
  const normalized = normalizeAngle(deg);
  const mIndex = Math.floor(((normalized + 7.5) % 360) / 15);
  const dIndex = Math.floor(((normalized + 22.5) % 360) / 45);
  return {
    mountain: MOUNTAINS_24[mIndex],
    direction: DIRECTIONS_8[dIndex],
    degree: Math.round(normalized * 10) / 10,
  };
}
