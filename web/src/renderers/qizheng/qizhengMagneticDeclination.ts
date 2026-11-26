import MagneticModel from 'geomagnetism/lib/model.js';
import { parseQizhengElectionCoordinate } from './useQizhengElectionPan';
import { WMM_COEFFICIENTS } from './qizhengWmmCoefficients';

export interface QizhengMagneticInput {
  date?: string | null;
  latitude?: string | number | null;
  longitude?: string | number | null;
}

export interface QizhengMagneticResult {
  /** Decimal degrees, positive east. */
  declination: number;
  /** Same 2000–2020 clamp warning used by the reference. */
  outOfRange: boolean;
  clampedYear: number;
  modelEpoch: number;
  /** The reference extrapolates outside each WMM model's official five-year period. */
  extrapolated: boolean;
}

export function parseQizhengMagneticOffset(input: string): number | null {
  const normalized = input.replace(/\s/g, '').replace('−', '-').replace(/[′']/, ':').replace(/:$/, '');
  return parseQizhengElectionCoordinate(normalized, 'lon');
}

function referenceDecimalYear(date: string | null | undefined): number | null {
  const text = (date || '').trim().split(' ')[0].replace(/\//g, '-');
  const match = /^(-?)(\d{1,5})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (!match) return null;
  const year = Number(match[2]) * (match[1] ? -1 : 1);
  const month = Number(match[3]);
  const day = Number(match[4]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return year + (month - 1) / 12;
}

/** Reproduce the reference's legacy WMM2005/2010 result without a network request. */
export function getQizhengMagneticDeclination(input: QizhengMagneticInput): QizhengMagneticResult | null {
  const requestedYear = referenceDecimalYear(input.date);
  const latitude = parseQizhengElectionCoordinate(input.latitude, 'lat');
  const longitude = parseQizhengElectionCoordinate(input.longitude, 'lon');
  if (requestedYear === null || latitude === null || longitude === null) return null;
  const clampedYear = Math.max(2000, Math.min(2020, requestedYear));
  const source = clampedYear < 2010 ? WMM_COEFFICIENTS[0] : WMM_COEFFICIENTS[1];
  const mainG = [0], mainH = [0], annualG = [0], annualH = [0];
  for (const [n, m, g, h, dg, dh] of source.rows) {
    const i = n * (n + 1) / 2 + m;
    mainG[i] = g + (clampedYear - source.epoch) * dg;
    mainH[i] = h + (clampedYear - source.epoch) * dh;
    annualG[i] = dg;
    annualH[i] = dh;
  }
  const model = new MagneticModel({ epoch: source.epoch, n_max: 12, n_max_sec_var: 12,
    main_field_coeff_g: mainG, main_field_coeff_h: mainH,
    secular_var_coeff_g: annualG, secular_var_coeff_h: annualH });
  const declination = model.point([latitude, longitude, 0]).decl;
  if (!Number.isFinite(declination)) return null;
  return { declination, clampedYear, modelEpoch: source.epoch,
    outOfRange: requestedYear !== clampedYear,
    extrapolated: clampedYear < source.epoch || clampedYear >= source.epoch + 5 };
}
