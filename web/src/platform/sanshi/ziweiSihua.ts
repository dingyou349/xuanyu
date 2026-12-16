import { calculateChartNative } from '../tauriBridge';

type Gender = 'male' | 'female';
type ZiweiBasis = {
  date: string;
  time: string;
  zone: string;
  longitude?: number;
  latitude?: number;
  gender: Gender | undefined;
  timeAlg: number;
  after23NewDay: boolean;
  lateZiHourUseNextDay: boolean;
};

export interface SanshiZiweiHouse {
  ganzi?: string;
  direction?: unknown[] | null;
  [key: string]: unknown;
}

export interface SanshiZiweiChart {
  houses?: SanshiZiweiHouse[];
  [key: string]: unknown;
}

export function sanshiZiweiGender(value: unknown): Gender | undefined {
  const text = String(value ?? '').trim().toLowerCase();
  if (['female', '女', '坤造', '0'].includes(text)) return 'female';
  if (['male', '男', '乾造', '1'].includes(text)) return 'male';
  return undefined;
}

export async function requestSanshiZiweiChart({ timeAlg, after23NewDay, lateZiHourUseNextDay, gender, ...moment }: ZiweiBasis): Promise<SanshiZiweiChart> {
  const response = await calculateChartNative<{ result?: { chart?: SanshiZiweiChart } }>({
    kind: 'ziwei',
    name: '三式紫微四化',
    contractZiwei: true,
    params: { ...moment, gender: gender ?? 'male', options: { timeAlg, after23NewDay, lateZiHourUseNextDay } },
  });
  const chart = response?.result?.chart;
  if (
    !chart
    || !Array.isArray(chart.houses)
    || chart.houses.length !== 12
    || chart.houses.some((house) => !house?.ganzi || !Array.isArray(house.direction) || house.direction.length !== 2)
  ) {
    throw Error('紫微后端未返回完整十二宫与大运数据。');
  }
  return chart;
}

export function initialSanshiSihua(chart: SanshiZiweiChart | null | undefined, gender?: Gender) {
  if (!chart) return null;
  return {
    // With no confirmed gender, only the birth-year transformations are determined.
    chart: gender ? chart : { ...chart, houses: (chart.houses || []).map((house) => ({ ...house, direction: null })) },
    daxianIdx: 0,
    liunianIdx: 0,
  };
}
