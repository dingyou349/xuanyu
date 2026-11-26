import { liuyaoCoordinate } from '../../renderers/liuyao/LiuYaoTimePlace';

export interface JinKouBirth {
  date: string; time: string; zone: string; latitude: number; longitude: number;
  cityName: string; gender: 'unknown' | 'female' | 'male';
  after23NewDay: boolean; lateZiHourUseNextDay: boolean;
}

/** Decode the same saved birth data for the workbench and AI reconstruction. */
export function readJinKouBirth(value: unknown): JinKouBirth | null {
  if (typeof value !== 'string' || !value) return null;
  try {
    const source = JSON.parse(value);
    if (!source || typeof source !== 'object') return null;
    const latitude = liuyaoCoordinate(source.latitude, 'latitude'), longitude = liuyaoCoordinate(source.longitude, 'longitude');
    if (typeof source.date !== 'string' || typeof source.time !== 'string' || typeof source.zone !== 'string' ||
        latitude === undefined || longitude === undefined || !['unknown', 'female', 'male'].includes(source.gender)) return null;
    return { date: source.date, time: source.time, zone: source.zone, latitude, longitude,
      cityName: typeof source.cityName === 'string' ? source.cityName : '', gender: source.gender,
      after23NewDay: source.after23NewDay !== false, lateZiHourUseNextDay: source.lateZiHourUseNextDay !== false };
  } catch { return null; }
}
