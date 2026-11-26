/** 行年与金口诀“旬法”是不同的两种口径。按参考端起例计算干支行年。 */
export type JinKouRunYear = { year: string; age: number; ageCycle: number; birthGanZi: string };

const GAN = Array.from("甲乙丙丁戊己庚辛壬癸");
const ZHI = Array.from("子丑寅卯辰巳午未申酉戌亥");
const CYCLE = Array.from({ length: 60 }, (_, i) => `${GAN[i % 10]}${ZHI[i % 12]}`);
const ganZi = (value: unknown) => String(value ?? "").match(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/)?.[0] || "";
const cycleYear = (index: number, approximate: number) => {
  const base = 1984 + index;
  const first = base + Math.floor((approximate - base) / 60) * 60;
  return Math.abs(first + 60 - approximate) < Math.abs(first - approximate) ? first + 60 : first;
};
const yearAt = (ageCycle: number, gender: "unknown" | "female" | "male") => {
  const female = gender === "female";
  const start = CYCLE.indexOf(female ? "壬申" : "丙寅");
  return CYCLE[((start + (female ? -ageCycle : ageCycle)) % 60 + 60) % 60];
};

export function buildJinKouRunYear(input: {
  birthYear: number; eventYear: number; birthGanZi?: string; eventGanZi?: unknown;
  gender: "unknown" | "female" | "male";
}): JinKouRunYear | null {
  const { birthYear, eventYear, gender } = input;
  if (!Number.isInteger(birthYear) || !Number.isInteger(eventYear) || eventYear < birthYear) return null;
  const fallbackAge = eventYear - birthYear;
  const fallbackCycle = fallbackAge % 60;
  const birth = ganZi(input.birthGanZi);
  const birthIndex = CYCLE.indexOf(birth), eventIndex = CYCLE.indexOf(ganZi(input.eventGanZi));
  let age = fallbackAge, ageCycle = fallbackCycle;
  if (birthIndex >= 0 && eventIndex >= 0) {
    const sourceCycle = (eventIndex - birthIndex + 60) % 60;
    const sourceAge = cycleYear(eventIndex, eventYear) - cycleYear(birthIndex, birthYear);
    if (sourceAge >= 0) {
      const cycleDelta = Math.min(Math.abs(sourceCycle - fallbackCycle), 60 - Math.abs(sourceCycle - fallbackCycle));
      const sameAgeMismatch = sourceAge === fallbackAge && yearAt(sourceCycle, gender) !== yearAt(fallbackCycle, gender);
      if (!(sourceAge === 0 && fallbackAge > 0) && Math.abs(sourceAge - fallbackAge) < 2 && cycleDelta < 2 && !sameAgeMismatch) {
        age = sourceAge; ageCycle = sourceCycle;
      }
    }
  }
  return { year: yearAt(ageCycle, gender), age, ageCycle, birthGanZi: birth };
}
