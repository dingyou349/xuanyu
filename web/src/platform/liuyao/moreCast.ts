import { Gua8, randYao } from "./GuaConst.js";
import { yarrowYaoFromRoll } from "./LiuYaoConst.js";
import { randomNum } from "./helper.js";

export type ManualLiuYaoCast = { lines: number[]; moving: number[] };
export type RandomLiuyaoLine = { value: number; change: boolean };
export type RandomLiuyaoFrame = Array<RandomLiuyaoLine | null>;

export function rollLiuyaoFrame(frame: RandomLiuyaoFrame, target: number | "all", algorithm: "coins" | "yarrow"): RandomLiuyaoFrame {
  return frame.map((line, index) => {
    if (target !== "all" && target !== index) return line;
    return algorithm === "yarrow" ? yarrowYaoFromRoll(randomNum() % 16) : randYao();
  });
}

/** GuaZhanMain.randomGua / randomYao takes a final draw count when the user stops. */
export function settleLiuyaoFrame(frame: RandomLiuyaoFrame, target: number | "all", algorithm: "coins" | "yarrow"): RandomLiuyaoFrame {
  const count = randomNum(2);
  const rounds = target === "all" ? count % 10 : 1 + count % 50;
  let result = frame;
  for (let i = 0; i < rounds; i++) result = rollLiuyaoFrame(result, target, algorithm);
  return result;
}

/** Reference 3.13.2 uses 1–8 for 乾兑离震巽坎艮坤 and multiples of six for 上爻. */
export function numsToGua(up: number, down: number, move: number): ManualLiuYaoCast | null {
  if (![up, down, move].every(value => Number.isSafeInteger(value) && value >= 1)) return null;
  const upper = Gua8[(up - 1) % 8];
  const lower = Gua8[(down - 1) % 8];
  return { lines: [...lower.value, ...upper.value], moving: [(move - 1) % 6 + 1] };
}

export function fourStatesToGua(states: number[]): ManualLiuYaoCast | null {
  if (!Array.isArray(states) || states.length !== 6 || Array.from(states).some(state => ![6, 7, 8, 9].includes(state))) return null;
  return {
    lines: states.map(state => state === 7 || state === 9 ? 1 : 0),
    moving: states.flatMap((state, index) => state === 6 || state === 9 ? [index + 1] : []),
  };
}

// The directional indices follow the reference's 后天八方 → 先天卦 mapping.
export const DIRECTIONS = [
  { name: "北", index: 5 }, { name: "东北", index: 6 }, { name: "东", index: 3 }, { name: "东南", index: 4 },
  { name: "南", index: 2 }, { name: "西南", index: 7 }, { name: "西", index: 1 }, { name: "西北", index: 0 },
] as const;

export function directionToGua(direction: string, hour: number): ManualLiuYaoCast | null {
  const entry = DIRECTIONS.find(item => item.name === direction);
  if (!entry || !Number.isInteger(hour) || hour < 1 || hour > 12) return null;
  const upper = Gua8[entry.index];
  const lower = Gua8[(entry.index + hour) % 8];
  return { lines: [...lower.value, ...upper.value], moving: [(entry.index + hour) % 6 + 1] };
}
