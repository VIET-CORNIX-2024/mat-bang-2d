import { MOUNTAINS_24, normalizeAngle } from './fengshui';

export type FlyingStarDisplayMode = 'grid-9' | 'sector-8' | 'sector-24';

export type FrontSide = 'bottom' | 'top' | 'left' | 'right';

export const FRONT_SIDE_LABELS: Record<FrontSide, string> = {
  bottom: 'Phía dưới',
  top: 'Phía trên',
  left: 'Bên trái',
  right: 'Bên phải',
};

export interface PalaceStar {
  /** Lo Shu number 1..9 */
  loShu: number;
  /** Vietnamese palace name */
  name: string;
  /** Short compass label */
  dirLabel: string;
  /** Grid position (row 0..2 top-to-bottom, col 0..2 left-to-right when North is UP) */
  row: number;
  col: number;
  /** Vận Tinh (Period Star) */
  period: number;
  /** Sơn Tinh (Mountain Star) */
  mountain: number;
  /** Hướng Tinh (Water/Facing Star) */
  facing: number;
}

/**
 * Standard Lo Shu layout (0=North at top, 180=South at bottom, 90=East at right, 270=West at left).
 * Note: In traditional Feng Shui charts South is sometimes drawn at top; here we match
 * the architectural floor plan where 0° (Bắc / Khảm) is UP by default so it lines up with our La Kinh!
 */
export const LO_SHU_GRID_MAP: Record<number, { row: number; col: number; name: string; dirLabel: string }> = {
  // Top row (North)
  8: { row: 0, col: 2, name: 'Cấn', dirLabel: 'ĐB' },
  1: { row: 0, col: 1, name: 'Khảm', dirLabel: 'B' },
  6: { row: 0, col: 0, name: 'Càn', dirLabel: 'TB' },
  // Middle row
  3: { row: 1, col: 2, name: 'Chấn', dirLabel: 'Đ' },
  5: { row: 1, col: 1, name: 'Trung cung', dirLabel: 'TT' },
  7: { row: 1, col: 0, name: 'Đoài', dirLabel: 'T' },
  // Bottom row (South)
  4: { row: 2, col: 2, name: 'Tốn', dirLabel: 'ĐN' },
  9: { row: 2, col: 1, name: 'Ly', dirLabel: 'N' },
  2: { row: 2, col: 0, name: 'Khôn', dirLabel: 'TN' },
};

/** 24 Mountains metadata for Flying Stars (Lo Shu palace index & dragon parity) */
interface MountainStarInfo {
  name: string;
  degree: number;
  palace: number; // 1,2,3,4,6,7,8,9
  dragon: 'earth' | 'heaven' | 'human';
  /** Base parity (true = Dương / forward, false = Âm / backward) for star 1/2/3/4/6/7/8/9 */
  yang: boolean;
}

/**
 * Exact Xuan Kong Flying Star polarity (Dương = Thuận, Âm = Nghịch) for the 24 Mountains:
 * Earth Dragons (Địa): Nhâm(+), Tý(-), Sửu(-), Cấn(+), Dần(+)... mapped per palace & dragon rule:
 * Standard 3-Dragon Yin/Yang table (Địa/Thiên/Nhân):
 *   Khảm(1): Nhâm(+), Tý(-), Quý(-)
 *   Cấn(8):  Sửu(-), Cấn(+), Dần(+)
 *   Chấn(3): Giáp(+), Mão(-), Ất(-)
 *   Tốn(4):  Thìn(-), Tốn(+), Tỵ(+)
 *   Ly(9):   Bính(+), Ngọ(-), Đinh(-)
 *   Khôn(2): Mùi(-), Khôn(+), Thân(+)
 *   Đoài(7): Canh(+), Dậu(-), Tân(-)
 *   Càn(6):  Tuất(-), Càn(+), Hợi(+)
 * For star 5 entering center (Ngũ Hoàng), use the Yuan Long (Dragon) of the Period Star's home palace.
 */
export const MOUNTAIN_STAR_TABLE: MountainStarInfo[] = [
  { name: 'Tý', degree: 0, palace: 1, dragon: 'heaven', yang: false },
  { name: 'Quý', degree: 15, palace: 1, dragon: 'human', yang: false },
  { name: 'Sửu', degree: 30, palace: 8, dragon: 'earth', yang: false },
  { name: 'Cấn', degree: 45, palace: 8, dragon: 'heaven', yang: true },
  { name: 'Dần', degree: 60, palace: 8, dragon: 'human', yang: true },
  { name: 'Giáp', degree: 75, palace: 3, dragon: 'earth', yang: true },
  { name: 'Mão', degree: 90, palace: 3, dragon: 'heaven', yang: false },
  { name: 'Ất', degree: 105, palace: 3, dragon: 'human', yang: false },
  { name: 'Thìn', degree: 120, palace: 4, dragon: 'earth', yang: false },
  { name: 'Tốn', degree: 135, palace: 4, dragon: 'heaven', yang: true },
  { name: 'Tỵ', degree: 150, palace: 4, dragon: 'human', yang: true },
  { name: 'Bính', degree: 165, palace: 9, dragon: 'earth', yang: true },
  { name: 'Ngọ', degree: 180, palace: 9, dragon: 'heaven', yang: false },
  { name: 'Đinh', degree: 195, palace: 9, dragon: 'human', yang: false },
  { name: 'Mùi', degree: 210, palace: 2, dragon: 'earth', yang: false },
  { name: 'Khôn', degree: 225, palace: 2, dragon: 'heaven', yang: true },
  { name: 'Thân', degree: 240, palace: 2, dragon: 'human', yang: true },
  { name: 'Canh', degree: 255, palace: 7, dragon: 'earth', yang: true },
  { name: 'Dậu', degree: 270, palace: 7, dragon: 'heaven', yang: false },
  { name: 'Tân', degree: 285, palace: 7, dragon: 'human', yang: false },
  { name: 'Tuất', degree: 300, palace: 6, dragon: 'earth', yang: false },
  { name: 'Càn', degree: 315, palace: 6, dragon: 'heaven', yang: true },
  { name: 'Hợi', degree: 330, palace: 6, dragon: 'human', yang: true },
  { name: 'Nhâm', degree: 345, palace: 1, dragon: 'earth', yang: true },
];

const FLIGHT_ORDER = [5, 6, 7, 8, 9, 1, 2, 3, 4];

function flyStars(centerStar: number, forward: boolean): Record<number, number> {
  const result: Record<number, number> = {};
  for (let i = 0; i < 9; i++) {
    const palace = FLIGHT_ORDER[i];
    const star = forward
      ? ((centerStar - 1 + i) % 9) + 1
      : ((centerStar - 1 - i + 9) % 9) + 1;
    result[palace] = star;
  }
  return result;
}

/** Determine whether a given star flying into center goes forward (Dương/Thuận) or backward (Âm/Nghịch) */
function isYangForStar(star: number, dragon: 'earth' | 'heaven' | 'human', period: number): boolean {
  if (star === 5) {
    // Ngũ Hoàng takes the polarity of the period's own polarity in the same dragon
    return isYangForStar(period, dragon, period);
  }
  // Standard Xuan Kong rule: match the mountain in star's original Lo Shu palace with the same dragon
  const match = MOUNTAIN_STAR_TABLE.find((m) => m.palace === star && m.dragon === dragon);
  return match ? match.yang : true;
}

export function getMountainByDegree(deg: number): MountainStarInfo {
  const normalized = normalizeAngle(deg);
  const idx = Math.floor(((normalized + 7.5) % 360) / 15);
  const name = MOUNTAINS_24[idx].name;
  return MOUNTAIN_STAR_TABLE.find((m) => m.name === name) || MOUNTAIN_STAR_TABLE[0];
}

export function getOppositeMountain(m: MountainStarInfo): MountainStarInfo {
  return getMountainByDegree(normalizeAngle(m.degree + 180));
}

export function calculateFlyingStars(period: number, facingDegree: number): {
  period: number;
  facing: MountainStarInfo;
  sitting: MountainStarInfo;
  palaces: PalaceStar[];
} {
  const safePeriod = Math.max(1, Math.min(9, Math.round(period)));
  const facing = getMountainByDegree(facingDegree);
  const sitting = getOppositeMountain(facing);

  // 1. Period chart (Vận bàn) always flies forward
  const periodChart = flyStars(safePeriod, true);

  // 2. Mountain star (Sơn tinh) comes from the sitting palace of the Period chart
  const mountainCenter = periodChart[sitting.palace];
  const mountainForward = isYangForStar(mountainCenter, sitting.dragon, safePeriod);
  const mountainChart = flyStars(mountainCenter, mountainForward);

  // 3. Facing star (Hướng tinh) comes from the facing palace of the Period chart
  const facingCenter = periodChart[facing.palace];
  const facingForward = isYangForStar(facingCenter, facing.dragon, safePeriod);
  const facingChart = flyStars(facingCenter, facingForward);

  const palaces: PalaceStar[] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((loShu) => {
    const meta = LO_SHU_GRID_MAP[loShu];
    return {
      loShu,
      name: meta.name,
      dirLabel: meta.dirLabel,
      row: meta.row,
      col: meta.col,
      period: periodChart[loShu],
      mountain: mountainChart[loShu],
      facing: facingChart[loShu],
    };
  });

  return { period: safePeriod, facing, sitting, palaces };
}

export function getStarColor(star: number, period: number): string {
  // Đương vận (Current Period star) & Sinh khí (Next Period star) highlighted!
  if (star === period) return '#fbbf24'; // Gold: Vượng khí
  if (star === (period % 9) + 1) return '#4ade80'; // Green: Sinh khí
  if (star === 5) return '#f87171'; // Red: Ngũ hoàng
  if (star === 2) return '#fb923c'; // Orange: Nhị hắc
  if (star === 1 || star === 6 || star === 8) return '#7dd3fc'; // Light blue: Cát tinh
  return '#cbd5e1';
}

/** Annual center Flying Star (Lưu niên nhập trung: 2024=3, 2025=2, 2026=1, 2027=9...) */
export function getAnnualStarCenter(solarYear: number): number {
  return (((2026 - solarYear) % 9) + 9) % 9 + 1;
}

/** Annual Flying Star chart keyed by Lo Shu palace number (1..9) */
export function getAnnualStarChart(solarYear: number): Record<number, number> {
  return flyStars(getAnnualStarCenter(solarYear), true);
}

/** Clockwise angle offset (degrees) to orient the drawing's front side against true facing */
export function getFrontSideAngleOffset(frontSide: FrontSide): number {
  if (frontSide === 'top') return 0;
  if (frontSide === 'right') return 90;
  if (frontSide === 'bottom') return 180;
  return 270;
}
