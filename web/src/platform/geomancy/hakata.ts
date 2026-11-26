import { object } from "../../utils/resultValue";

export type HakataTablet = { id: string; label: string; open: boolean };
export type HakataResult = { tablets: HakataTablet[]; bits: number[]; int: number; figure: string;
  figure_zh: string; tone: string; reading: string; orientation: string };

/** Check the returned four-tablet structure before rendering, recording or sharing it. */
export function readHakata(reading: unknown): HakataResult | null {
  const value = object(object(reading).hakata);
  if (!Array.isArray(value.tablets) || value.tablets.length !== 4 || !Array.isArray(value.bits)
      || value.bits.length !== 4 || !value.bits.every((bit: unknown) => bit === 0 || bit === 1)) return null;
  const ids = ["laonan", "laonv", "shaonan", "shaonv"];
  for (let i = 0; i < 4; i++) {
    const tablet = object(value.tablets[i]);
    if (tablet.id !== ids[i] || typeof tablet.label !== "string" || !tablet.label.trim()
        || typeof tablet.open !== "boolean" || tablet.open !== (value.bits[i] === 1)) return null;
  }
  const number = value.bits.reduce((acc: number, bit: number) => (acc << 1) | bit, 0);
  if (value.int !== number || ![value.figure, value.figure_zh, value.tone, value.reading, value.orientation]
      .every((item) => typeof item === "string" && item.trim().length > 0)) return null;
  return value as HakataResult;
}

/** Never record an earlier or incomplete response as a requested Hakata cast. */
export function hakataResultMatches(reading: unknown, options: unknown): boolean {
  const r = object(reading), requested = object(options).tradition, mode = object(r.settings).chart_mode;
  if (requested !== "hakata" && r.profileId !== "hakata" && mode !== "hakata") return true;
  return (requested == null || requested === "hakata") && r.profileId === "hakata"
    && mode === "hakata" && readHakata(r) !== null;
}
