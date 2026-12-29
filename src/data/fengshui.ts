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

export type CompassPresetId =
  | '24-son'
  | 'dai-quai'
  | 'tam-hop'
  | 'luc-phap'
  | 'truong-sinh-hoa'
  | 'truong-sinh-thuy'
  | 'truong-sinh-kim'
  | 'truong-sinh-moc';

export interface CompassPresetMeta {
  id: CompassPresetId;
  name: string;
  shortName: string;
  description: string;
}

export const COMPASS_PRESETS: CompassPresetMeta[] = [
  {
    id: '24-son',
    name: 'La Bàn 24 Sơn Hướng',
    shortName: '24 Sơn Hướng',
    description: 'Vòng độ 0–359°, 24 Sơn Chính Châm và Hậu Thiên Bát Quái.',
  },
  {
    id: 'dai-quai',
    name: 'La Kinh Huyền Không Đại Quái',
    shortName: 'Huyền Không Đại Quái',
    description: '64 Quẻ (tên + hào 6 vạch), Thiên/Nhân/Địa/Mẫu/Phụ, Quái số & 60 Hoa Giáp.',
  },
  {
    id: 'tam-hop',
    name: 'La Kinh Tam Hợp',
    shortName: 'Tam Hợp',
    description: 'Địa Bàn Chính Châm, Nhân Bàn (-7.5°), Thiên Bàn (+7.5°), 64 Quẻ & Kiếp Sát.',
  },
  {
    id: 'luc-phap',
    name: 'La Kinh Lục Pháp',
    shortName: 'Lục Pháp',
    description: '24 Sơn trong/ngoài, cặp số 1–9, hào 3 vạch và Thiên/Nhân/Địa.',
  },
  {
    id: 'truong-sinh-hoa',
    name: 'Thủy Pháp Trường Sinh – Hỏa cục',
    shortName: 'Trường Sinh – Hỏa cục',
    description: '12 vòng Trường Sinh khởi tại Dần (60°), theo chiều thuận.',
  },
  {
    id: 'truong-sinh-thuy',
    name: 'Thủy Pháp Trường Sinh – Thủy cục',
    shortName: 'Trường Sinh – Thủy cục',
    description: '12 vòng Trường Sinh khởi tại Thân (240°), theo chiều thuận.',
  },
  {
    id: 'truong-sinh-kim',
    name: 'Thủy Pháp Trường Sinh – Kim cục',
    shortName: 'Trường Sinh – Kim cục',
    description: '12 vòng Trường Sinh khởi tại Tỵ (150°), theo chiều thuận.',
  },
  {
    id: 'truong-sinh-moc',
    name: 'Thủy Pháp Trường Sinh – Mộc cục',
    shortName: 'Trường Sinh – Mộc cục',
    description: '12 vòng Trường Sinh khởi tại Hợi (330°), theo chiều thuận.',
  },
];

export const QUICK_DIRECTIONS_8 = [
  { label: 'Bắc (0°)', degree: 0 },
  { label: 'Đông Bắc (45°)', degree: 45 },
  { label: 'Đông (90°)', degree: 90 },
  { label: 'Đông Nam (135°)', degree: 135 },
  { label: 'Nam (180°)', degree: 180 },
  { label: 'Tây Nam (225°)', degree: 225 },
  { label: 'Tây (270°)', degree: 270 },
  { label: 'Tây Bắc (315°)', degree: 315 },
];

export interface Direction8 {
  code: string;
  name: string;
  trigram: string;
  symbol: string;
  degree: number;
  element: string;
  color: string;
  loShu: number;
  /** 3 trigram lines from bottom to top: true = Yang (solid), false = Yin (broken) */
  lines: [boolean, boolean, boolean];
  kiepSat: string;
}

export const DIRECTIONS_8: Direction8[] = [
  { code: 'B', name: 'Bắc', trigram: 'Khảm', symbol: '☵', degree: 0, element: 'Thủy', color: '#38bdf8', loShu: 1, lines: [false, true, false], kiepSat: 'SÁT TỴ' },
  { code: 'ĐB', name: 'Đông Bắc', trigram: 'Cấn', symbol: '☶', degree: 45, element: 'Thổ', color: '#facc15', loShu: 8, lines: [false, false, true], kiepSat: 'SÁT DẦN' },
  { code: 'Đ', name: 'Đông', trigram: 'Chấn', symbol: '☳', degree: 90, element: 'Mộc', color: '#4ade80', loShu: 3, lines: [true, false, false], kiepSat: 'SÁT THÂN' },
  { code: 'ĐN', name: 'Đông Nam', trigram: 'Tốn', symbol: '☴', degree: 135, element: 'Mộc', color: '#34d399', loShu: 4, lines: [false, true, true], kiepSat: 'SÁT DẬU' },
  { code: 'N', name: 'Nam', trigram: 'Ly', symbol: '☲', degree: 180, element: 'Hỏa', color: '#f87171', loShu: 9, lines: [true, false, true], kiepSat: 'SÁT HỢI' },
  { code: 'TN', name: 'Tây Nam', trigram: 'Khôn', symbol: '☷', degree: 225, element: 'Thổ', color: '#fbbf24', loShu: 2, lines: [false, false, false], kiepSat: 'SÁT MÃO' },
  { code: 'T', name: 'Tây', trigram: 'Đoài', symbol: '☱', degree: 270, element: 'Kim', color: '#e2e8f0', loShu: 7, lines: [true, true, false], kiepSat: 'SÁT THÌN' },
  { code: 'TB', name: 'Tây Bắc', trigram: 'Càn', symbol: '☰', degree: 315, element: 'Kim', color: '#cbd5e1', loShu: 6, lines: [true, true, true], kiepSat: 'SÁT NGỌ' },
];

export const ELEMENT_COLORS: Record<Mountain24['element'], string> = {
  Thủy: '#38bdf8',
  Mộc: '#4ade80',
  Hỏa: '#f87171',
  Thổ: '#fbbf24',
  Kim: '#e2e8f0',
};

/** 64 Hexagrams (names ordered clockwise from Tý 0° for Huyền Không Đại Quái) */
export const HEXAGRAMS_64: { name: string; van: number; group: 'T' | 'N' | 'Đ' | 'M' | 'P'; bits: number }[] = [
  { name: 'Phục', van: 1, group: 'Đ', bits: 0b000001 },
  { name: 'Di', van: 1, group: 'M', bits: 0b100001 },
  { name: 'Truân', van: 2, group: 'N', bits: 0b010001 },
  { name: 'Ích', van: 2, group: 'T', bits: 0b110001 },
  { name: 'Chấn', van: 8, group: 'M', bits: 0b001001 },
  { name: 'Phệ Hạp', van: 8, group: 'T', bits: 0b101001 },
  { name: 'Tùy', van: 7, group: 'N', bits: 0b011001 },
  { name: 'Vô Vọng', van: 7, group: 'Đ', bits: 0b111001 },
  { name: 'Minh Di', van: 6, group: 'Đ', bits: 0b000101 },
  { name: 'Bí', van: 6, group: 'N', bits: 0b100101 },
  { name: 'Ký Tế', van: 7, group: 'M', bits: 0b010101 },
  { name: 'Gia Nhân', van: 7, group: 'T', bits: 0b110101 },
  { name: 'Phong', van: 3, group: 'T', bits: 0b001101 },
  { name: 'Ly', van: 3, group: 'P', bits: 0b101101 },
  { name: 'Cách', van: 4, group: 'Đ', bits: 0b011101 },
  { name: 'Đồng Nhân', van: 4, group: 'N', bits: 0b111101 },
  { name: 'Lâm', van: 2, group: 'N', bits: 0b000011 },
  { name: 'Tổn', van: 2, group: 'Đ', bits: 0b100011 },
  { name: 'Tiết', van: 1, group: 'T', bits: 0b010011 },
  { name: 'Trung Phu', van: 1, group: 'M', bits: 0b110011 },
  { name: 'Quy Muội', van: 7, group: 'T', bits: 0b001011 },
  { name: 'Khuê', van: 7, group: 'N', bits: 0b101011 },
  { name: 'Đoài', van: 8, group: 'M', bits: 0b011011 },
  { name: 'Lý', van: 8, group: 'Đ', bits: 0b111011 },
  { name: 'Thái', van: 9, group: 'Đ', bits: 0b000111 },
  { name: 'Đại Súc', van: 9, group: 'M', bits: 0b100111 },
  { name: 'Nhu', van: 8, group: 'N', bits: 0b010111 },
  { name: 'Tiểu Súc', van: 8, group: 'T', bits: 0b110111 },
  { name: 'Đại Tráng', van: 4, group: 'T', bits: 0b001111 },
  { name: 'Đại Hữu', van: 4, group: 'Đ', bits: 0b101111 },
  { name: 'Quải', van: 9, group: 'N', bits: 0b011111 },
  { name: 'Càn', van: 9, group: 'P', bits: 0b111111 },
  { name: 'Cấu', van: 1, group: 'Đ', bits: 0b111110 },
  { name: 'Đại Quá', van: 1, group: 'M', bits: 0b011110 },
  { name: 'Đỉnh', van: 2, group: 'N', bits: 0b101110 },
  { name: 'Hằng', van: 2, group: 'T', bits: 0b001110 },
  { name: 'Tốn', van: 8, group: 'M', bits: 0b110110 },
  { name: 'Tỉnh', van: 8, group: 'T', bits: 0b010110 },
  { name: 'Cổ', van: 7, group: 'N', bits: 0b100110 },
  { name: 'Thăng', van: 7, group: 'Đ', bits: 0b000110 },
  { name: 'Tụng', van: 6, group: 'Đ', bits: 0b111010 },
  { name: 'Khốn', van: 6, group: 'N', bits: 0b011010 },
  { name: 'Vị Tế', van: 7, group: 'M', bits: 0b101010 },
  { name: 'Giải', van: 7, group: 'T', bits: 0b001010 },
  { name: 'Hoán', van: 3, group: 'T', bits: 0b110010 },
  { name: 'Khảm', van: 3, group: 'P', bits: 0b010010 },
  { name: 'Mông', van: 4, group: 'Đ', bits: 0b100010 },
  { name: 'Sư', van: 4, group: 'N', bits: 0b000010 },
  { name: 'Độn', van: 2, group: 'N', bits: 0b111100 },
  { name: 'Hàm', van: 2, group: 'Đ', bits: 0b011100 },
  { name: 'Lữ', van: 1, group: 'T', bits: 0b101100 },
  { name: 'Tiểu Quá', van: 1, group: 'M', bits: 0b001100 },
  { name: 'Tiệm', van: 7, group: 'T', bits: 0b110100 },
  { name: 'Kiển', van: 7, group: 'N', bits: 0b010100 },
  { name: 'Cấn', van: 8, group: 'M', bits: 0b100100 },
  { name: 'Khiêm', van: 8, group: 'Đ', bits: 0b000100 },
  { name: 'Bĩ', van: 9, group: 'Đ', bits: 0b111000 },
  { name: 'Tụy', van: 9, group: 'M', bits: 0b011000 },
  { name: 'Tấn', van: 8, group: 'N', bits: 0b101000 },
  { name: 'Dự', van: 8, group: 'T', bits: 0b001000 },
  { name: 'Quán', van: 4, group: 'T', bits: 0b110000 },
  { name: 'Tỷ', van: 4, group: 'Đ', bits: 0b010000 },
  { name: 'Bác', van: 9, group: 'N', bits: 0b100000 },
  { name: 'Khôn', van: 9, group: 'P', bits: 0b000000 },
];

export const THUY_PHAP_PHASES = [
  'Trường Sinh',
  'Mộc Dục',
  'Quan Đới',
  'Lâm Quan',
  'Đế Vượng',
  'Suy',
  'Bệnh',
  'Tử',
  'Mộ',
  'Tuyệt',
  'Thai',
  'Dưỡng',
];

/** Starting degree (center of starting mountain) for the 4 Trường Sinh Thủy Pháp */
export const TRUONG_SINH_START_DEG: Record<
  'truong-sinh-hoa' | 'truong-sinh-thuy' | 'truong-sinh-kim' | 'truong-sinh-moc',
  { label: string; startDeg: number; element: string }
> = {
  'truong-sinh-hoa': { label: 'Hỏa cục', startDeg: 60, element: 'Hỏa' }, // Dần
  'truong-sinh-thuy': { label: 'Thủy cục', startDeg: 240, element: 'Thủy' }, // Thân
  'truong-sinh-kim': { label: 'Kim cục', startDeg: 150, element: 'Kim' }, // Tỵ
  'truong-sinh-moc': { label: 'Mộc cục', startDeg: 330, element: 'Mộc' }, // Hợi
};

export const HEAVENLY_STEMS = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
export const EARTHLY_BRANCHES = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];

/** Get solar Feng Shui year using Lập Xuân (Feb 4) cutoff */
export function getSolarYear(date: Date = new Date()): number {
  const y = date.getFullYear();
  const m = date.getMonth() + 1; // 1..12
  const d = date.getDate();
  if (m < 2 || (m === 2 && d < 4)) return y - 1;
  return y;
}

export function getCanChiYear(year: number): { stemIndex: number; branchIndex: number; label: string } {
  const stemIndex = ((year - 4) % 10 + 10) % 10;
  const branchIndex = ((year - 4) % 12 + 12) % 12;
  return {
    stemIndex,
    branchIndex,
    label: `${HEAVENLY_STEMS[stemIndex]} ${EARTHLY_BRANCHES[branchIndex]}`,
  };
}

export type AnnualAfflictionKind = 'tam-sat' | 'ngu-hoang' | 'tue-pha' | 'thai-tue' | 'mau-ky';

export interface AnnualAfflictionSector {
  kind: AnnualAfflictionKind;
  name: string;
  /** Center degree of the sector (0 = North/Tý) */
  centerDeg: number;
  /** Angular width in degrees (15° for mountain, 45° for trigram/Tam sát) */
  spanDeg: number;
  color: string;
  fillRgba: string;
  description: string;
}

export const AFFLICTION_COLORS: Record<AnnualAfflictionKind, { label: string; stroke: string; fill: string }> = {
  'tam-sat': { label: 'Tam sát', stroke: '#ef4444', fill: 'rgba(220, 30, 30, 0.42)' },
  'ngu-hoang': { label: 'Ngũ hoàng', stroke: '#eab308', fill: 'rgba(240, 190, 0, 0.42)' },
  'tue-pha': { label: 'Tuế phá', stroke: '#94a3b8', fill: 'rgba(15, 23, 42, 0.52)' },
  'thai-tue': { label: 'Thái tuế', stroke: '#a855f7', fill: 'rgba(123, 44, 191, 0.45)' },
  'mau-ky': { label: 'Mậu kỷ', stroke: '#f97316', fill: 'rgba(235, 105, 0, 0.46)' },
};

/**
 * Compute Annual Afflictions (Sát của năm) based on Lập Xuân solar year:
 * - Thái Tuế: 15° sector of the year's Earthly Branch (Tý=0°, Sửu=30°, ... Hợi=330°).
 * - Tuế Phá: 15° sector directly opposite Thái Tuế.
 * - Tam Sát: 3 adjacent mountains (45° span) opposite the branch's Tam Hợp element:
 *   - Thân/Tý/Thìn (Thủy) → Nam (Tỵ 150°, Ngọ 180°, Mùi 210° -> center 180° ±22.5° spans Bính/Ngọ/Đinh, or 3 branches).
 *   - Dần/Ngọ/Tuất (Hỏa) → Bắc (Hợi 330°, Tý 0°, Sửu 30° -> center 0°).
 *   - Tỵ/Dậu/Sửu (Kim) → Đông (Dần 60°, Mão 90°, Thìn 120° -> center 90°).
 *   - Hợi/Mão/Mùi (Mộc) → Tây (Thân 240°, Dậu 270°, Tuất 300° -> center 270°).
 * - Ngũ Hoàng: 45° trigram palace receiving annual Flying Star 5.
 * - Mậu Kỷ Đô Thiên Sát: pair of 15° sectors by Heavenly Stem pair (Ngũ Hổ Độn rule).
 */
export function getAnnualAfflictions(solarYear: number): {
  solarYear: number;
  canChi: string;
  annualCenterStar: number;
  sectors: AnnualAfflictionSector[];
} {
  const { stemIndex, branchIndex, label } = getCanChiYear(solarYear);

  // 1. Thái Tuế & Tuế Phá (branchIndex * 30°)
  const thaiTueDeg = branchIndex * 30;
  const tuePhaDeg = normalizeAngle(thaiTueDeg + 180);

  // 2. Tam Sát (center degree of the 3-mountain/branch affliction)
  let tamSatCenter = 0;
  if ([8, 0, 4].includes(branchIndex)) tamSatCenter = 180; // Thân-Tý-Thìn -> Nam
  else if ([2, 6, 10].includes(branchIndex)) tamSatCenter = 0; // Dần-Ngọ-Tuất -> Bắc
  else if ([5, 9, 1].includes(branchIndex)) tamSatCenter = 90; // Tỵ-Dậu-Sửu -> Đông
  else tamSatCenter = 270; // Hợi-Mão-Mùi -> Tây

  // 3. Ngũ Hoàng (annual flying star center: 2024=3, 2025=2, 2026=1, 2027=9...)
  const annualCenterStar = (((2026 - solarYear) % 9) + 9) % 9 + 1;
  const flightOrder = [5, 6, 7, 8, 9, 1, 2, 3, 4];
  let fivePalace = 5;
  for (let i = 0; i < 9; i++) {
    const star = ((annualCenterStar - 1 + i) % 9) + 1;
    if (star === 5) {
      fivePalace = flightOrder[i];
      break;
    }
  }
  const nguHoangDir = DIRECTIONS_8.find((d) => d.loShu === fivePalace);

  // 4. Mậu Kỷ Đô Thiên Sát (by Heavenly Stem pair, centered on corresponding mountains)
  const mauKyMap: Record<number, [number, number]> = {
    0: [90, 120], // Giáp/Kỷ -> Thìn-Tỵ/Mão-Thìn
    1: [60, 90],  // Ất/Canh -> Dần-Mão
    2: [300, 330], // Bính/Tân -> Tuất-Hợi
    3: [240, 270], // Đinh/Nhâm -> Thân-Dậu
    4: [180, 210], // Mậu/Quý -> Ngọ-Mùi
  };
  const mauKyDegs = mauKyMap[stemIndex % 5];

  const sectors: AnnualAfflictionSector[] = [
    {
      kind: 'tam-sat',
      name: 'Tam sát',
      centerDeg: tamSatCenter,
      spanDeg: 45,
      color: AFFLICTION_COLORS['tam-sat'].stroke,
      fillRgba: AFFLICTION_COLORS['tam-sat'].fill,
      description: '3 phương phạm Tam Sát trong năm',
    },
    ...(nguHoangDir
      ? [
          {
            kind: 'ngu-hoang' as const,
            name: `Ngũ hoàng (${nguHoangDir.name})`,
            centerDeg: nguHoangDir.degree,
            spanDeg: 45,
            color: AFFLICTION_COLORS['ngu-hoang'].stroke,
            fillRgba: AFFLICTION_COLORS['ngu-hoang'].fill,
            description: `Sao Ngũ Hoàng (5) lưu niên tại cung ${nguHoangDir.trigram}`,
          },
        ]
      : []),
    {
      kind: 'thai-tue',
      name: `Thái tuế (${EARTHLY_BRANCHES[branchIndex]})`,
      centerDeg: thaiTueDeg,
      spanDeg: 15,
      color: AFFLICTION_COLORS['thai-tue'].stroke,
      fillRgba: AFFLICTION_COLORS['thai-tue'].fill,
      description: `Phương Thái Tuế năm ${label}`,
    },
    {
      kind: 'tue-pha',
      name: `Tuế phá (${EARTHLY_BRANCHES[(branchIndex + 6) % 12]})`,
      centerDeg: tuePhaDeg,
      spanDeg: 15,
      color: AFFLICTION_COLORS['tue-pha'].stroke,
      fillRgba: AFFLICTION_COLORS['tue-pha'].fill,
      description: 'Phương đối xung Thái Tuế',
    },
    ...mauKyDegs.map((deg) => ({
      kind: 'mau-ky' as const,
      name: 'Mậu kỷ',
      centerDeg: deg,
      spanDeg: 15,
      color: AFFLICTION_COLORS['mau-ky'].stroke,
      fillRgba: AFFLICTION_COLORS['mau-ky'].fill,
      description: 'Mậu Kỷ Đô Thiên Sát theo Thiên Can năm',
    })),
  ];

  return { solarYear, canChi: label, annualCenterStar, sectors };
}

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
