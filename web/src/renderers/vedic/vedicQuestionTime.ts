import { astroYear, civilYmdExists, formatCivilDate } from '../../platform/calendar/civilCalendar';

/** Civil labels also cover BCE and Julian leap days rejected by datetime-local. */
export function questionTimeInput(raw: unknown): string {
  return String(raw || '').replace(' ', 'T');
}

export function normalizedQuestionTime(raw: string): string | null {
  const match=/^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(raw.trim());
  if (!match) return null;
  const [year,month,day,hour,minute,second]=match.slice(1).map(value=>Number(value ?? 0));
  if (!year || year>9999 || hour>23 || minute>59 || second>59 || !civilYmdExists(year,month,day)) return null;
  return `${formatCivilDate(astroYear(year),month,day)} ${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}:${String(second).padStart(2,'0')}`;
}

export function prashnaLocationParams(fields: Record<string, unknown>, chartParams?: Record<string, unknown>) {
  return {
    ...chartParams,
    ...fields,
    lat: fields.latitude ?? chartParams?.lat ?? chartParams?.latitude,
    lon: fields.longitude ?? chartParams?.lon ?? chartParams?.longitude,
    zone: chartParams?.zone ?? fields.zone ?? "+08:00",
  };
}
