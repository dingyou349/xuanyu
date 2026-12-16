import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import oracle from "./fixtures/tieban-framework-oracle.json";
import { restoreProjectDisplaySource } from "./helpers/restoreProjectDisplaySource";
import {
  buildTiebanFramework,
  buildTiebanFrameworkSnapshot,
  TIEBAN_SCHOOLS,
  TIEBAN_KE_SYSTEMS,
} from "../src/platform/shusuan/tiebanFramework.js";
import {
  calcTieban,
  calcTiebanBenming,
  calcTiebanLiunian,
  correctTiebanVerse,
  loadTiebanVerses,
  TIEBAN_META,
} from "../src/platform/shusuan/zhengchuanTieban.js";
import {
  attachTiebanVerseText,
  buildTiebanZhengchuanModel,
  buildTiebanZhengchuanSnapshot,
  deriveTiebanLunarFromPillars,
  tiebanBenmingRows,
  tiebanVerseSegment,
} from "../src/platform/shusuan/tiebanZhengchuanModel.js";
import TABLES from "../src/data/zhengchuanTiebanTables.json";
import VERSES from "../src/data/zhengchuanTiebanVerses.json";
import GOLDEN from "../src/data/zhengchuanTiebanGolden.json";

const sha = (text: string | Buffer) => createHash("sha256").update(text).digest("hex");

const pillarsOf = (input: any) => ({
  year: input.yearGz,
  month: input.monthGz,
  day: input.dayGz,
  hour: input.hourGz,
});

describe("数算 · 铁板框架层（原版逐字随包）", () => {
  it("引擎文件还原登记的显示适配后与原版逐字节一致", async () => {
    const file = path.resolve(process.cwd(), "src/platform/shusuan/tiebanFramework.js");
    const bytes = restoreProjectDisplaySource(await readFile(file), file);
    expect(sha(bytes)).toBe((oracle.meta.originalFiles as Record<string, string>)["utils/tiebanFrameworkLocal.js"]);
    expect(Object.keys(TIEBAN_SCHOOLS).length).toBe(2);
    expect(Object.keys(TIEBAN_KE_SYSTEMS).length).toBeGreaterThanOrEqual(2);
  });

  it("框架全字段与原版金标一致（≥150 例）", () => {
    let passed = 0;
    const failures: string[] = [];
    for (const item of oracle.cases as any[]) {
      const got = buildTiebanFramework(item.fourPillars, item.opts);
      const expected = item.expected;
      if (JSON.stringify(got) !== JSON.stringify(expected)) {
        failures.push(`${item.fourPillars?.join?.("-") ?? JSON.stringify(item.fourPillars)}|${JSON.stringify(item.opts)}`);
      } else {
        passed += 1;
      }
    }
    expect(failures.slice(0, 4)).toEqual([]);
    expect(passed).toBe((oracle.cases as any[]).length);
    expect(passed).toBeGreaterThanOrEqual(150);
  });

  it("框架快照文本逐字一致（段名与报告层契约相同）", () => {
    for (const item of oracle.snapshots as any[]) {
      const fw = buildTiebanFramework(item.fourPillars, item.opts);
      expect(buildTiebanFrameworkSnapshot(fw), JSON.stringify(item.opts)).toBe(item.expected);
    }
    expect((oracle.snapshots as any[]).length).toBeGreaterThanOrEqual(10);
  });

  it("边界：四柱不全返回 null（不补造框架）", () => {
    expect(buildTiebanFramework(null)).toBeNull();
    expect(buildTiebanFramework({ year: "甲子" })).toBeNull();
    expect(buildTiebanFramework({})).toBeNull();
    const fw: any = buildTiebanFramework(
      { year: "甲子", month: "乙丑", day: "丙寅", hour: "丁卯" },
      { keSystem: "qing8", ke: 99 },
    );
    expect(fw.ke).toBe(1);
  });
});

describe("数算 · 铁板正传（原版 zhengchuanTiebanLocal 逐函数移植）", () => {
  it("数表 / 条文库 / golden 与权威原版逐字节一致", async () => {
    const root = process.cwd();
    const tables = await readFile(path.resolve(root, "src/data/zhengchuanTiebanTables.json"));
    const verses = await readFile(path.resolve(root, "src/data/zhengchuanTiebanVerses.json"));
    const golden = await readFile(path.resolve(root, "src/data/zhengchuanTiebanGolden.json"));
    expect(sha(tables)).toBe("83cb646d1caffc1f510bb21dac97a739f0d179d5b9aab25bae62dad63f9f564a");
    expect(sha(verses)).toBe("5981f0508d592b78d3e8cb9c60743389381936b2cdc4eb8ef81a40bc39e21dea");
    expect(sha(golden)).toBe("8e9e4d25772172997bcef0d5e85e5ebde690ef3084fd6acfc95f6bd906e68c2c");
    expect(Object.keys(VERSES).length).toBe(12000);
  });

  it("数表内部不变式：辟卦 181~930 全覆盖、初/正刻互为对冲，秘数表 12 卦齐全", () => {
    const OPP: Record<string, string> = {
      復: "姤", 姤: "復", 臨: "遁", 遁: "臨", 泰: "否", 否: "泰",
      大壯: "觀", 觀: "大壯", 夬: "剝", 剝: "夬", 乾: "坤", 坤: "乾",
    };
    const keys = Object.keys(TABLES.biguaChu);
    expect(keys.length).toBe(750);
    expect(Object.keys(TABLES.biguaZheng).length).toBe(750);
    expect(keys.filter((n: string) => OPP[(TABLES.biguaChu as any)[n]] !== (TABLES.biguaZheng as any)[n])).toEqual([]);
    for (let n = 181; n <= 930; n += 1) expect((TABLES.biguaChu as any)[String(n)]).toBeTruthy();
    expect(Object.keys(TABLES.benmingSecret).length).toBe(12);
    const bases = Object.keys(TABLES.benmingSecret).map((g) => (TABLES.benmingSecret as any)[g].base).sort((a, b) => a - b);
    expect(bases).toEqual([410, 420, 430, 440, 450, 460, 470, 480, 490, 500, 510, 520]);
  });

  it("缺口台账：16 处未印格全部登记（古籍未印处不臆造）", () => {
    expect(TIEBAN_META.gaps.length).toBe(16);
    TIEBAN_META.gaps.forEach((g: any) => expect(g.age).toBeGreaterThanOrEqual(72));
    const main = TIEBAN_META.gaps.filter((g: any) => g.kind === "liunianVerseMain");
    expect(main.map((g: any) => g.age)).toEqual([72, 74, 76, 78, 80]);
  });

  it("古籍三算例本命链逐步一致", () => {
    for (const c of (GOLDEN as any).cases) {
      const r: any = calcTiebanBenming(c.input);
      expect(r.xianTian, c.name).toBe(c.benming.xianTian);
      expect(r.wuYin, c.name).toBe(c.benming.wuYin);
      expect(r.wuYinNum, c.name).toBe(c.benming.wuYinNum);
      expect(r.riMing, c.name).toBe(c.benming.riMing);
      expect(r.shiYun, c.name).toBe(c.benming.shiYun);
      expect(r.ke, c.name).toBe(c.benming.ke);
      expect(r.benMingShu, c.name).toBe(c.benming.benMingShu);
      expect(r.biGua, c.name).toBe(c.benming.biGua);
      expect(r.base, c.name).toBe(c.benming.base);
      expect(r.xuShu, c.name).toBe(c.benming.xuShu);
      expect(r.notes, c.name).toEqual([]);
      if (c.benming.items) {
        Object.keys(c.benming.items).forEach((cn) => {
          if (c.benming.items[cn] === null) expect(r.items[cn].skipped).toBe(true);
          else expect(r.items[cn].nums).toEqual(c.benming.items[cn]);
        });
      }
    }
  });

  it("古籍算例条文号可解出正文；未载项显式跳过", () => {
    const r: any = calcTiebanBenming((GOLDEN as any).cases[0].input);
    ["性格", "才能前程", "财运", "兄弟个数"].forEach((cn) => {
      (r.items[cn].nums || []).forEach((n: number) => expect((VERSES as any)[String(n)]).toBeTruthy());
    });
    expect((VERSES as any)["2408"]).toBe("吹落黃花弄笛聲,愁人聽後思難禁");
    expect((VERSES as any)["3188"]).toBe("童年三四歲,皎皎碧玉枝");
    const c2: any = calcTiebanBenming((GOLDEN as any).cases[1].input);
    expect(c2.items["才能前程"].skipped).toBe(true);
    expect(c2.items["才能前程"].nums).toBeUndefined();
  });

  it("流年链：golden 逐行四锚点（天四声/标记/字母/条文号）全中", () => {
    for (const c of (GOLDEN as any).cases.filter((x: any) => x.liunian.length)) {
      const bm: any = calcTiebanBenming(c.input);
      const ln: any = calcTiebanLiunian(bm, { yearGz: c.input.yearGz, gender: c.input.gender });
      expect(ln.houTian, c.name).toBe(c.houTian);
      const byAge: Record<number, any> = {};
      ln.rows.forEach((r: any) => { byAge[r.age] = r; });
      c.liunian.forEach((g: any) => {
        const r = byAge[g.age];
        expect(`${c.name}/${g.age}/天四声=${r.tianSiSheng}`).toBe(`${c.name}/${g.age}/天四声=${g.tianSiSheng}`);
        expect(`${c.name}/${g.age}/标记=${r.mark}`).toBe(`${c.name}/${g.age}/标记=${g.mark}`);
        expect(`${c.name}/${g.age}/字母=${r.letter}`).toBe(`${c.name}/${g.age}/字母=${g.letter}`);
        expect(`${c.name}/${g.age}/条文=${r.num}`).toBe(`${c.name}/${g.age}/条文=${g.num}`);
      });
    }
  });

  it("流年覆盖 1~108 岁；古籍未印格显式 missing 且与缺口台账对得上", () => {
    const c: any = (GOLDEN as any).cases[1];
    const bm: any = calcTiebanBenming(c.input);
    const ln: any = calcTiebanLiunian(bm, { yearGz: c.input.yearGz, gender: c.input.gender });
    expect(ln.rows.length).toBe(108);
    expect(ln.rows[0].gz).toBe("甲子");
    expect(ln.rows[1].gz).toBe("乙丑");
    expect(ln.rows[59].gz).toBe("癸亥");
    expect(ln.rows[60].gz).toBe("甲子");
    const miss = ln.rows.filter((r: any) => r.missing);
    expect(miss.length).toBeGreaterThan(0);
    miss.forEach((r: any) => {
      expect(r.num).toBeNull();
      const g: any = TIEBAN_META.gaps.find((x: any) => x.age === r.age
        && x.kind === (r.young ? "liunianVerseYoung" : "liunianVerseMain"));
      expect(`${r.age}岁标缺应在台账`).toBe(g ? `${r.age}岁标缺应在台账` : `${r.age}岁未登记`);
      expect(g.fix).toContain(String(r.fix));
    });
  });

  it("条文校正：幼年 +2（>6 减 6）保奇偶；其余 +3（>20 减 20）", () => {
    const c: any = (GOLDEN as any).cases[0];
    const bm: any = calcTiebanBenming(c.input);
    const ln: any = calcTiebanLiunian(bm, { yearGz: c.input.yearGz, gender: c.input.gender, toAge: 20 });
    const r1 = ln.rows.find((x: any) => x.age === 1);
    expect(r1.young).toBe(true);
    const [c1, c2] = correctTiebanVerse(r1, 2);
    expect(c1.fix).toBe(((r1.fix + 2 - 1) % 6) + 1);
    expect(c2.fix % 2).toBe(r1.fix % 2);
    const r15 = ln.rows.find((x: any) => x.age === 15);
    expect(r15.young).toBe(false);
    const [d1] = correctTiebanVerse(r15, 1);
    expect(d1.fix).toBe(r15.fix + 3 > 20 ? r15.fix + 3 - 20 : r15.fix + 3);
    expect(d1.letter).toBeTruthy();
  });

  it("闰月按下月计；负先天命数按十二循环归一", () => {
    const base: any = { yearGz: "甲子", monthGz: "庚午", dayGz: "乙丑", hourGz: "甲申", gender: "男", lunarDay: 15, askGz: "己巳" };
    const a: any = calcTiebanBenming({ ...base, lunarMonth: 8, isLeapMonth: true });
    const b: any = calcTiebanBenming({ ...base, lunarMonth: 9, isLeapMonth: false });
    expect(a.xianTian).toBe(b.xianTian);
    expect(a.benMingShu).toBe(b.benMingShu);
    const neg: any = calcTiebanBenming({ ...base, lunarMonth: 5, isLeapMonth: false });
    expect(neg.xianTian).toBe(11);
  });

  it("入口守卫：非法四柱返回 null；坏求测时辰回落本人时柱", () => {
    expect(calcTieban(null)).toBeNull();
    expect(calcTieban({ yearGz: "甲子", monthGz: "XX", dayGz: "乙丑", hourGz: "甲申" })).toBeNull();
    const good = calcTieban({
      yearGz: "甲子", monthGz: "庚午", dayGz: "乙丑", hourGz: "甲申",
      gender: "男", lunarMonth: 5, lunarDay: 15, isLeapMonth: false, askGz: "坏字",
    });
    expect(good).toBeTruthy();
    expect((good as any).input.askGz).toBe("甲申");
  });
});

describe("数算 · 铁板正传模型层（农历反推 + 条文装配）", () => {
  it("由四柱 + 出生年唯一反推农历日（真实历法日）", () => {
    const lunar: any = deriveTiebanLunarFromPillars(
      { year: "癸未", month: "癸亥", day: "乙巳", hour: "甲申" },
      2003,
    );
    expect(lunar.ok).toBe(true);
    expect(lunar.month).toBe(11);
    expect(lunar.day).toBe(5);
    expect(lunar.leap).toBe(false);
    expect(lunar.solar).toBe("2003-11-28");
  });

  it("四柱与历法日不符时显式失败（不猜农历日）", () => {
    const lunar: any = deriveTiebanLunarFromPillars(
      { year: "甲子", month: "庚午", day: "乙丑", hour: "甲申" },
      1984,
    );
    expect(lunar.ok).toBe(false);
    expect(lunar.reason).toMatch(/未能|无法/);
  });

  it("显式农历优先：古籍算例一完整装配条文号/号段", () => {
    const c: any = (GOLDEN as any).cases[0];
    const res: any = buildTiebanZhengchuanModel({
      pillars: pillarsOf(c.input),
      opts: { gender: c.input.gender, lunar: { month: c.input.lunarMonth, day: c.input.lunarDay, leap: c.input.isLeapMonth }, askGz: c.input.askGz },
    });
    expect(res.ok).toBe(true);
    expect(res.lunarSource).toBe("input");
    expect(res.model.benming.benMingShu).toBe(794);
    expect(res.model.benming.biGua).toBe("大壯");
    const rows = tiebanBenmingRows(res);
    expect(rows.map((r: any) => r.num)).toEqual([8319, 1796, 4699, 6017, 7314]);
    expect(rows[0].segment).toBe("8001–8999 号段");
    expect(tiebanVerseSegment(13000)).toBe("13000 号段");
    const withText = attachTiebanVerseText(rows, VERSES as any);
    expect(withText[0].text).toBe("性秉仁慈無吝嗇,氣存和厚少驕矜");
    expect(withText[2].text).toBe("事業不專,進三退四");
    const snap = buildTiebanZhengchuanSnapshot(res, VERSES as any);
    expect(snap).toContain("[正传·本命条文]");
    expect(snap).toContain("8319");
    expect(snap).toContain("性秉仁慈無吝嗇,氣存和厚少驕矜");
    expect(snap).toContain("[正传·流年]");
    expect(snap).toContain("童年三四歲,皎皎碧玉枝");
  });

  it("缺农历且无出生年 → 显式未取数，不补造", () => {
    const c: any = (GOLDEN as any).cases[0];
    const res: any = buildTiebanZhengchuanModel({ pillars: pillarsOf(c.input), opts: { gender: c.input.gender } });
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/出生年份|农历月/);
  });

  it("真实四柱可端到端起数（农历反推 → 本命 → 流年）", () => {
    const res: any = buildTiebanZhengchuanModel({
      pillars: { year: "癸未", month: "癸亥", day: "乙巳", hour: "甲申" },
      opts: { gender: 1, birthYear: 2003 },
    });
    expect(res.ok).toBe(true);
    expect(res.lunarSource).toBe("derived");
    expect(res.model.benming.benMingShu).toBeGreaterThan(0);
    expect(res.model.liunian.rows.length).toBe(108);
  });

  it("条文库按需载入且与原版同源（12000 条）", async () => {
    const v: any = await loadTiebanVerses();
    expect(Object.keys(v).length).toBe(12000);
    expect(v["2408"]).toBe("吹落黃花弄笛聲,愁人聽後思難禁");
  });

  it("正文加载失败后重试，并在成功后复用结果", async () => {
    vi.resetModules();
    let attempts = 0;
    vi.doMock("../src/data/zhengchuanTiebanVerses.json", () => {
      attempts += 1;
      if (attempts === 1) throw new Error("chunk 503");
      return { default: { "2408": "合成条文" } };
    });
    try {
      const { loadTiebanVerses: load } = await import("../src/platform/shusuan/zhengchuanTieban.js");
      await expect(load()).rejects.toThrow();
      await expect(load()).resolves.toEqual({ "2408": "合成条文" });
      expect(load()).toBe(load());
      expect(attempts).toBe(2);
    } finally {
      vi.doUnmock("../src/data/zhengchuanTiebanVerses.json");
      vi.resetModules();
    }
  });
});
