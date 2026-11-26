import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import oracle from "./fixtures/fengshui-remainder-original-source-oracle.json";
import { restoreProjectDisplaySource, withoutRecordedDisplayGlyphs } from "./helpers/restoreProjectDisplaySource";

import * as fengshuiData from "../src/platform/fengshui/fengshuiData.js";
import * as liqiCore from "../src/platform/fengshui/liqiCore.js";
import * as fengshuiGeom from "../src/platform/fengshui/fengshuiGeom.js";
import * as fengshuiDaguaDeepData from "../src/platform/fengshui/fengshuiDaguaDeepData.js";
import * as fengshuiDeclinationData from "../src/platform/fengshui/fengshuiDeclinationData.js";
import * as fengshuiDuanyuData from "../src/platform/fengshui/fengshuiDuanyuData.js";
import * as fengshuiHuashaData from "../src/platform/fengshui/fengshuiHuashaData.js";
import * as fengshuiJinsuoDuanjue from "../src/platform/fengshui/fengshuiJinsuoDuanjue.js";
import * as fengshuiLiqiDeepData from "../src/platform/fengshui/fengshuiLiqiDeepData.js";
import * as fengshuiLuopanData from "../src/platform/fengshui/fengshuiLuopanData.js";
import * as fengshuiSanheShuifa from "../src/platform/fengshui/fengshuiSanheShuifa.js";
import * as fengshuiShuilongData from "../src/platform/fengshui/fengshuiShuilongData.js";
import * as fengshuiStanceData from "../src/platform/fengshui/fengshuiStanceData.js";
import * as fengshuiXingshiData from "../src/platform/fengshui/fengshuiXingshiData.js";
import * as fengshuiZeriDeepData from "../src/platform/fengshui/fengshuiZeriDeepData.js";
import * as fengshuiZhaiduanData from "../src/platform/fengshui/fengshuiZhaiduanData.js";
import * as baguaData from "../src/platform/fengshui/baguaData.js";
import * as baguaCore from "../src/platform/fengshui/baguaCore.js";
import * as bazhai from "../src/platform/fengshui/bazhai.js";
import * as dagua from "../src/platform/fengshui/dagua.js";
import * as daxuankong from "../src/platform/fengshui/daxuankong.js";
import * as fuxing from "../src/platform/fengshui/fuxing.js";
import * as huasha from "../src/platform/fengshui/huasha.js";
import * as jingyin from "../src/platform/fengshui/jingyin.js";
import * as jinsuo from "../src/platform/fengshui/jinsuo.js";
import * as luopanTools from "../src/platform/fengshui/luopanTools.js";
import * as mingli from "../src/platform/fengshui/mingli.js";
import * as naqiRules from "../src/platform/fengshui/naqiRules.js";
import * as neijuGeometry from "../src/platform/fengshui/neijuGeometry.js";
import * as qiankun from "../src/platform/fengshui/qiankun.js";
import * as sanhe from "../src/platform/fengshui/sanhe.js";
import * as shuilong from "../src/platform/fengshui/shuilong.js";
import * as xingshi from "../src/platform/fengshui/xingshi.js";
import * as xuankong from "../src/platform/fengshui/xuankong.js";
import * as xuankongLiufa from "../src/platform/fengshui/xuankongLiufa.js";
import * as zeri from "../src/platform/fengshui/zeri.js";
import * as zeriDeep from "../src/platform/fengshui/zeriDeep.js";
import * as zhaiduan from "../src/platform/fengshui/zhaiduan.js";
import * as zibai from "../src/platform/fengshui/zibai.js";

const v314 = JSON.parse(readFileSync(path.resolve("tests/fixtures/eastasia-zhufang-v314.json"), "utf8"));
const zibaiDelta = JSON.parse(readFileSync(path.resolve("tests/fixtures/eastasia-zhufang-v314-source.json"), "utf8")).fengshui;
const stanceV314=JSON.parse(readFileSync(path.resolve('tests/fixtures/help-port-v314-source.json'),'utf8')).files['web/src/platform/fengshui/fengshuiStanceData.js'];

/**
 * 风水其余流派逐字移植验收：
 * 39 个原版纯 JS 文件按独立迁移记录及显示适配还原后逐字节校验，金标由
 * `scripts/generate-fengshui-remainder-original-source-oracle.cjs`
 * 直接执行**原版文件**生成（460 组、38 个导出函数）。
 */
const MODULES: Record<string, any> = {
  fengshuiData, liqiCore, fengshuiGeom, fengshuiDaguaDeepData, fengshuiDeclinationData,
  fengshuiDuanyuData, fengshuiHuashaData, fengshuiJinsuoDuanjue, fengshuiLiqiDeepData,
  fengshuiLuopanData, fengshuiSanheShuifa, fengshuiShuilongData, fengshuiStanceData,
  fengshuiXingshiData, fengshuiZeriDeepData, fengshuiZhaiduanData, baguaData,
  baguaCore, bazhai, dagua, daxuankong, fuxing, huasha, jingyin, jinsuo,
  luopanTools, mingli, naqiRules, neijuGeometry, qiankun, sanhe, shuilong,
  xingshi, xuankong, xuankongLiufa, zeri, zeriDeep, zhaiduan, zibai,
};

function resolveFunction(fn: string): (...args: any[]) => any {
  const [modName, methodName] = fn.includes(".") ? fn.split(".") : [null, fn];
  if (modName) {
    const fnCandidate = MODULES[modName]?.[methodName];
    if (typeof fnCandidate !== "function") throw Error(`缺少原版导出 ${fn}`);
    return fnCandidate;
  }
  for (const mod of Object.values(MODULES)) {
    if (typeof mod[methodName] === "function") return mod[methodName];
  }
  throw Error(`缺少原版导出 ${fn}`);
}

describe("风水其余流派 · 原版源码逐字移植", () => {
  it("39 个原版文件按版本及显示适配记录逐字节校验", async () => {
    const root = path.resolve(process.cwd(), "src/platform/fengshui");
    const files = oracle.meta.originalFiles as Record<string, string>;
    expect(Object.keys(files).length).toBe(39);
    for (const [name, expected] of Object.entries(files)) {
      let bytes = await readFile(path.join(root, name));
      if(name==='fengshuiStanceData.js'){
        // This explanatory table changed in v3.14. Keep the previous oracle's
        // hash and restore the independently recorded current reference text.
        expect(stanceV314.previousOracleSha256).toBe(expected);
        const text=bytes.toString('utf8').replace(/\r\n/g,'\n');
        expect(createHash('sha256').update(text).digest('hex')).toBe(stanceV314.normalizedPortedSha256);
        const split=(value:string)=>value.match(/[^\n]*\n|[^\n]+$/g)??[];
        const restored=split(text);
        for(const edit of [...stanceV314.edits].reverse()){
          const count=split(edit.to).length;
          expect(restored.slice(edit.portedLine,edit.portedLine+count).join('')).toBe(edit.to);
          restored.splice(edit.portedLine,count,...split(edit.from));
        }
        const value=restored.join('');
        const previous=Buffer.from(stanceV314.originalLineEndings==='crlf'?value.replace(/\n/g,'\r\n'):value);
        expect(createHash('sha256').update(previous).digest('hex')).toBe(stanceV314.originalSha256);
        continue;
      }
      if (name === "zibai.js") {
        expect(createHash("sha256").update(bytes).digest("hex"), "3.14 shared purple-white engine").toBe(zibaiDelta.updatedSha256);
        for (const edit of [...zibaiDelta.changes].reverse()) {
          const after = Buffer.from(edit.after, "base64");
          expect(bytes.subarray(edit.start, edit.end).equals(after)).toBe(true);
          bytes = Buffer.concat([bytes.subarray(0, edit.start), Buffer.from(edit.before, "base64"), bytes.subarray(edit.end)]);
        }
        expect(createHash("sha256").update(bytes).digest("hex")).toBe(zibaiDelta.beforeSha256);
      }
      expect(createHash("sha256").update(restoreProjectDisplaySource(bytes,path.join(root,name))).digest("hex"), `${name} 必须与原版逐字节一致`).toBe(expected);
    }
  });

  it("全部 460 组原版函数输出逐字段一致", () => {
    const cases = oracle.cases as Array<any>;
    expect(cases.length).toBeGreaterThan(400);
    let checked = 0;
    for (const item of cases) {
      const fn = resolveFunction(item.fn);
      let actual: any;
      try {
        actual = fn(...item.args);
        actual = actual === undefined ? null : JSON.parse(JSON.stringify(actual));
      } catch (error: any) {
        actual = { __error: String(error?.message ?? error) };
      }
      let expected = item.expected;
      if (["zibai", "dayCenter", "hourCenter"].includes(item.fn)) {
        const updated = v314.zibaiReplay.find((sample: any) => sample.fn === item.fn && JSON.stringify(sample.args) === JSON.stringify(item.args));
        expect(updated, `3.14 reference required for ${item.fn} ${JSON.stringify(item.args)}`).toBeDefined();
        expected = updated.expected;
      }
      expect(actual, `${item.fn} ${JSON.stringify(item.args).slice(0, 120)}`).toEqual(withoutRecordedDisplayGlyphs(expected));
      checked += 1;
    }
    expect(checked).toBe(cases.length);
  });

  it("覆盖的流派入口完整（乾坤/金锁/紫白/辅星/净阴净阳/大卦/形势/择日/化煞/宅断/水龙/命理/玄空/六法/三合/八宅/大玄空/罗盘工具）", () => {
    const functions = new Set((oracle.meta.functions as string[]).flatMap((f) => [f, f.split(".").pop()!]));
    for (const expected of [
      "qiankun", "jinsuo", "zibai", "fuxing", "jingyin", "dagua", "xingshi", "yearGods",
      "huasha", "zhaiduan", "shuilong", "mingli", "xuankong", "xuankongLiufa", "sanhe",
      "dayouNian", "yuanOf", "computeRankShift", "fenjinPick",
    ]) {
      expect(functions.has(expected), `缺少 ${expected} 覆盖`).toBe(true);
    }
  });
});
