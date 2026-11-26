export function dateTimeParts(value: unknown): number[] | null {
  const match = /^(-?\d{1,5})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(value ?? '').trim());
  return match ? match.slice(1).map(part => Number(part || 0)) : null;
}

export function coordinateMinutes(value: unknown, axis: 'lat' | 'lon'): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.sign(value) * Math.round(Math.abs(value) * 60);
  const text = String(value ?? '').trim().toLowerCase();
  const direction = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(text);
  if (direction) {
    const [, degrees, marker, minutes, seconds] = direction;
    if (!(axis === 'lat' ? /[ns]/ : /[ew]/).test(marker)) return null;
    const total = Number(degrees) * 60 + Number(minutes) + Number(seconds || 0) / 60;
    return /[sw]/.test(marker) ? -total : total;
  }
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) ? Math.sign(number) * Math.round(Math.abs(number) * 60) : null;
}
