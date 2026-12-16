import type { Chart } from '../types';
import { chartZoneCurrentCivil } from '../renderers/astro/astroOriginalRadixParams';
import { parseCoordinateDegrees } from '../components/time/TimePlaceControls';
import { validPlace } from '../renderers/liuren/liurenSource';

export interface QuickMountDraft {
  date: string; time: string; zone: string; latitude: string | number; longitude: string | number;
  cityName: string; name: string; gender: 'male' | 'female';
}
export type QuickMountMode = 'natal' | 'event';

export function newQuickMountDraft(chart: Chart | null | undefined, now = new Date()): QuickMountDraft {
  const params = chart?.params;
  let zone = typeof params?.zone === 'string' && params.zone ? params.zone : '+08:00';
  let moment: { date: string; time: string };
  try { moment = chartZoneCurrentCivil(now, zone); zone = zone.trim().replace(/^([+-]\d{2})(\d{2})$/, '$1:$2'); }
  catch { zone = '+08:00'; moment = chartZoneCurrentCivil(now, zone); }
  const latitude = params?.latitude ?? params?.lat, longitude = params?.longitude ?? params?.lon;
  return { ...moment, zone, latitude: latitude ?? '', longitude: longitude ?? '', cityName: params?.cityName || '', name: '',
    gender: ['female', '0', 'false', '女', '坤造'].includes(String(params?.gender ?? '').toLowerCase()) ? 'female' : 'male' };
}

/** A quick source lives only in this view until the user saves a real result. */
export function buildQuickMountSource(mode: QuickMountMode, draft: QuickMountDraft, id: string): Chart & { aiSource: { namespace: 'quick'; id: string } } {
  const latitude = parseCoordinateDegrees(draft.latitude, 'latitude'), longitude = parseCoordinateDegrees(draft.longitude, 'longitude');
  if (!id || !validPlace(draft) || latitude === undefined || longitude === undefined || draft.name.length > 80 || !['female', 'male'].includes(draft.gender)) {
    throw Error('请填写完整、有效的时间、时区和地点，名称不超过 80 字。');
  }
  const date = /^(-?)(\d{1,5})[-/](\d{1,2})[-/](\d{1,2})$/.exec(draft.date.trim());
  const time = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(draft.time.trim());
  if (!date || !time) throw Error('请填写完整、有效的时间、时区和地点。');
  const normalizedDate = `${date[1]}${date[2].padStart(4, '0')}-${date[3].padStart(2, '0')}-${date[4].padStart(2, '0')}`;
  const normalizedTime = `${time[1].padStart(2, '0')}:${time[2]}:${time[3] || '00'}`;
  const zone = draft.zone.trim().replace(/^([+-]\d{2})(\d{2})$/, '$1:$2');
  const name = draft.name.trim() || (mode === 'event' ? '即时起课' : '即时命盘');
  return { id, name, recordType: mode === 'event' ? 'case' : 'chart', kind: mode === 'event' ? 'liureng-gods' : 'astrology',
    params: { date: normalizedDate, time: normalizedTime, zone, latitude, longitude, gender: draft.gender,
      cityName: draft.cityName, place: draft.cityName, ...(mode === 'event' ? { options: { liurengBirth: '' } } : {}) },
    result: mode === 'event' ? { aiQuickTimepoint: true } : {}, coreVersion: 'ai-quick-v1', calculatedAt: new Date().toISOString(),
    aiSource: { namespace: 'quick', id } };
}
