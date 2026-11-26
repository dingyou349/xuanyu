export const SPACE_CENTERS = [
  { value: "geo", label: "地心" }, { value: "helio", label: "日心" },
  { value: "moon", label: "月心" }, { value: "mercury", label: "水星心" },
  { value: "venus", label: "金星心" }, { value: "mars", label: "火星心" },
  { value: "jupiter", label: "木星心" }, { value: "saturn", label: "土星心" },
  { value: "uranus", label: "天王心" }, { value: "neptune", label: "海王心" },
  { value: "pluto", label: "冥王心" },
] as const;
export type SpaceCenter = typeof SPACE_CENTERS[number]["value"];
export function isSpaceCenter(value: unknown): value is SpaceCenter {
  return SPACE_CENTERS.some(item => item.value === value);
}
