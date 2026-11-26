export const GREG_START_JD: number;
export interface CivilYmd { year: number; month: number; day: number }
export interface CivilWallParts extends CivilYmd {
  hour: number; minute: number; second: number; ms: number;
}
export interface CivilParts extends CivilYmd {
  astroYear: number; hour: number; minute: number; second: number; date: string; time: string;
}
export function astroYear(year: number): number;
export function displayYear(year: number): number;
export function julday(year: number, month: number, day: number, hour: number, gregorian: boolean): number;
export function revjul(jd: number, gregorian: boolean): [number, number, number, number];
export function civilJulday(year: number, month: number, day: number, hour?: number): number;
export function civilJuldayDisplay(year: number, month: number, day: number, hour?: number): number;
export function civilRevjul(jd: number): [number, number, number, number];
export function formatCivilDate(year: number, month: number, day: number, sep?: string): string;
export function splitHms(hour: number): [number, number, number, number];
export function civilPartsFromJd(jd: number): CivilParts;
export function civilWallMs(year: number, month: number, day: number, hour?: number, minute?: number, second?: number): number;
export function gregJdnOfYmd(year: number, month: number, day: number): number;
export function gregYmdOfJdn(jdn: number): { astroYear: number; month: number; day: number };
export function civilJdnOfYmd(year: number, month: number, day: number): number;
export function civilYmdOfJdn(jdn: number): CivilYmd;
export function civilYmdExists(year: number, month: number, day: number): boolean;
export function parseCivilInputDate(value: unknown): CivilYmd | null;
export function civilInputDateToSlash(value: unknown): string;
export function civilInputDateKey(value: unknown, ad?: unknown): string;
export function civilInputMomentWallMs(value: unknown): number;
export function formatCivilMomentWallMs(value: number): string;
export function civilMonthDays(year: number, month: number): number[];
export function civilDaysInMonth(year: number, month: number): number;
export function civilLastDayOfMonth(year: number, month: number): number;
export function civilPartsFromWallMs(ms: number): CivilWallParts | null;
export function civilYearLength(year: number): number;
export function civilLocalDate(year: number, month: number, day: number): Date;
export function civilYmdOfLocalDate(date: Date): CivilYmd;
