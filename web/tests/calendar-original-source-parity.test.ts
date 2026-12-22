import { describe, expect, it } from "vitest";
import { restoreProjectDisplaySource } from "./helpers/restoreProjectDisplaySource";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import oracle from "./fixtures/calendar-original-source-oracle.json";
import v3170Updates from "./fixtures/frontend-v3170-reference-updates.json";
import * as H from "../src/platform/calendar/huangliDay.js";
import * as Y from "../src/platform/calendar/yearAuspicious.js";
import * as TD from "../src/platform/calendar/tongshuData.js";
import * as TS from "../src/platform/calendar/tongshuSchools.js";
import * as DG from "../src/platform/calendar/tongshu/donggong.js";
import * as QM from "../src/platform/calendar/tongshu/qimenDieShu.js";
import * as SL from "../src/platform/calendar/tongshu/sanyuanLiexiu.js";
import * as WT from "../src/platform/calendar/tongshu/wutu.js";
import * as XK from "../src/platform/calendar/tongshu/xuankong.js";

/**
 * 黄历/通书/年吉凶逐字移植验收：
 * 13 个原版文件（huangliDay/yearAuspicious/tongshuData/tongshuSchools + tongshu 九件），
 * 金标由原版文件独立执行生成（175 组、19 函数）。
 */
const MODULES: Record<string, any> = { H, Y, TD, TS, DG, QM, SL, WT, XK };

function resolveFunction(fn: string): (...args: any[]) => any {
  if (fn === "buildHuangliDay" || fn === "crossCheckDay") return H[fn];
  if (fn === "buildYearAuspicious" || fn === "scoreDayForEvent") return Y[fn];
  if (fn === "yongshiVerdict") return TD[fn];
  if (fn === "getTongshuOptionsKey" || fn === "schoolNeeds") return TS[fn];
  if (fn === "donggongDay" || fn === "monthNumOfBuild") return DG[fn];
  if (fn === "dieshuOf" || fn === "qimenDieShuDay") return QM[fn];
  if (fn === "sanyuanLiexiuDay" || fn === "sanyuanYearPoints") return SL[fn];
  if (fn === "wutuForDate" || fn === "wutuMonth") return WT[fn];
  if (fn === "xuankongForHour" || fn === "xuankongDay" || fn === "wuji" || fn === "wujiRel") return XK[fn];
  throw Error(`缺少原版导出 ${fn}`);
}

function runCase(item: any): any {
  const args = item.args;
  switch (item.fn) {
    case "scoreDayForEvent":
      return Y.scoreDayForEvent(H.buildHuangliDay(2026, 6, 21, 12), args[0].cat);
    case "yongshiVerdict":
      return TD.yongshiVerdict(H.buildHuangliDay(2026, 6, 21, 12), args[0].event);
    case "xuankongDay":
      return XK.xuankongDay({ y: args[0].y, m: args[0].m, d: args[0].d }, args[0].mingYear);
    case "xuankongForHour": {
      const a = args[0];
      return XK.xuankongForHour({ y: a.y, m: a.m, d: a.d, hourZhi: a.hourZhi }, a.mingYear);
    }
    default:
      return resolveFunction(item.fn)(...args);
  }
}

describe("黄历 · 原版源码逐字移植", () => {
  it("13 个原版文件在移动端逐字节一致（仅四处导入路径补 .js）", async () => {
    const root = path.resolve(process.cwd(), "src/platform/calendar");
    const files = oracle.meta.normalizedFiles as Record<string, string>;
    expect(Object.keys(files).length).toBe(13);
    for (const [name, expected] of Object.entries(files)) {
      const bytes = restoreProjectDisplaySource(await readFile(path.join(root, name)), path.join(root, name));
      expect(createHash("sha256").update(bytes).digest("hex"), `${name} 必须与原版一致`).toBe(expected);
    }
  });

  it("全部 175 组原版函数输出逐字段一致（日课/年榜/通书诸法）", () => {
    const cases = oracle.cases as Array<any>;
    expect(cases.length).toBe(175);
    const v3170Map = new Map(
      (v3170Updates.calendar as Array<{ fn: string; args: unknown[]; expected: unknown }>).map(
        (u) => [`${u.fn}:${JSON.stringify(u.args)}`, u.expected],
      ),
    );
    for (const item of cases) {
      let actual: any;
      try {
        actual = runCase(item);
        actual = actual === undefined ? null : JSON.parse(JSON.stringify(actual));
      } catch (error: any) {
        actual = { __error: String(error?.message ?? error) };
      }
      const key = `${item.fn}:${JSON.stringify(item.args)}`;
      const expected = v3170Map.has(key) ? v3170Map.get(key) : item.expected;
      expect(actual, `${item.fn} ${JSON.stringify(item.args).slice(0, 100)}`).toEqual(expected);
    }
  });

  it("老黄历日课包含建除/宜忌/神煞等原版字段", () => {
    const day: any = H.buildHuangliDay(2026, 6, 21, 12);
    expect(day).toBeTruthy();
    expect(Object.keys(day).length).toBeGreaterThan(10);
    expect(JSON.stringify(day)).toMatch(/宜|忌|建|除|冲|煞|胎神|彭祖|六曜|星宿/);
  });
});
