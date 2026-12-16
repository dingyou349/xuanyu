import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildLiurenPanelsFromEngine } from "../src/platform/liureng/panels";
import { buildQiZhengItems } from "../src/platform/liureng/liurenReference.js";
import { buildLiuRengLayout, buildKeData, buildSanChuan } from "../src/platform/liureng/liurenCore.js";

// 金标夹具按运行时读取（1.9MB）；避免 resolveJsonModule 为整份 JSON 推断巨型字面量类型拖垮 tsc。
const oracle: any = JSON.parse(readFileSync(path.resolve(process.cwd(), "tests/fixtures/liureng-panels-oracle.json"), "utf8"));

/**
 * 六壬右栏八面板 · 原版金标：
 * - 样例盘（≥150 组）由 scripts/generate-liureng-panels-oracle.cjs 用**原版函数体**（LiuRengMain.js 逐字提取段 +
 *   原版 liureng/*.js 文档模块）独立执行产出；
 * - 右栏上下文（buildLiuRengReferenceContext 逐字提取）与八面板命中的 digest/条目必须逐项一致；
 * - 同一盘：右栏引擎（LiuRengMain 逐字版）与盘面引擎（SanShiUnitedMain 逐字版，3600 金标）在共享字段上必须同盘。
 */
const canonical = (value: unknown): string => {
  const seen = new WeakSet<object>();
  const walk = (v: any): any => {
    if (v === null || typeof v !== "object") return v;
    if (seen.has(v)) return "[circular]";
    seen.add(v);
    if (Array.isArray(v)) return v.map(walk);
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(v).sort()) out[key] = walk(v[key]);
    return out;
  };
  return JSON.stringify(walk(value));
};
const sha = (v: unknown) => createHash("sha256").update(typeof v === "string" ? v : canonical(v)).digest("hex");

type OracleCase = {
  input: any;
  shas: { layout: string; ke: string; sanChuan: string; context: string };
  layoutFields: any;
  outputs: any;
};

const pick = (item: any): any => ({
  key: item.key,
  name: item.name,
  ...(item.group ? { group: item.group } : {}),
  evidence: item.evidence || [],
});

describe("六壬右栏 · 原版金标逐项一致", () => {
  const cases = oracle.cases as OracleCase[];

  it("样例盘 ≥150 组，覆盖 60 甲子 × 昼夜 × 五贵人法", () => {
    expect(cases.length).toBeGreaterThanOrEqual(150);
    expect(new Set(cases.map((c) => c.input.dayGanZi)).size).toBe(60);
    expect(new Set(cases.map((c) => c.input.guirengType)).size).toBe(5);
    expect(new Set(cases.map((c) => c.input.isDiurnal)).size).toBe(2);
  });

  it("右栏上下文（天地盘/四课/三传/旬空/神煞池…）与原版 digest 一致", () => {
    for (const c of cases) {
      const p = buildLiurenPanelsFromEngine(c.input);
      expect(p.ok, `${c.input.dayGanZi}${c.input.hourZhi}起课`).toBe(true);
      expect(sha(p.context), `${c.input.dayGanZi} ${c.input.hourZhi} gui${c.input.guirengType} context`).toBe(
        c.shas.context,
      );
      expect(sha(p.engine.layout)).toBe(c.shas.layout);
      expect(sha(p.engine.ke)).toBe(c.shas.ke);
      expect(sha(p.engine.sanChuan)).toBe(c.shas.sanChuan);
    }
  });

  it("毕法命中（no + 依据）逐项一致，且不为未登记 matcher 之法命中", () => {
    for (const c of cases) {
      const p = buildLiurenPanelsFromEngine(c.input);
      const got = p.bifa.map((h: any) => ({ no: h.no, evidence: h.evidence }));
      const want = c.outputs.bifa.map((h: any) => ({ no: h.no, evidence: h.evidence }));
      expect(got, `${c.input.dayGanZi}${c.input.hourZhi} 毕法`).toEqual(want);
      for (const hit of p.bifa) {
        expect(p.bifaMatchers.has(hit.no), `毕法 ${hit.no} 必须登记在原版 BIFA_MATCHERS`).toBe(true);
      }
    }
  });

  it("神煞/课体/旺衰/空亡/遁干/年命/贵神特殊态 与原版一致", () => {
    const strip = (list: any[]) =>
      list.map((s: any) => ({ name: s.name, branch: s.branch, ...(s.luck ? { luck: s.luck } : {}), inCourse: !!s.inCourse }));
    for (const c of cases) {
      const p = buildLiurenPanelsFromEngine(c.input);
      const o = c.outputs;
      expect(strip(p.shensha.list), `${c.input.dayGanZi} 常用神煞`).toEqual(o.shensha);
      expect(strip(p.shensha.yearList), `${c.input.dayGanZi} 年神煞`).toEqual(o.yearShenSha);
      expect(strip(p.shensha.monthList), `${c.input.dayGanZi} 月神煞`).toEqual(o.monthShenSha);
      expect(p.shensha.jianchuan ?? null).toEqual(o.jianchuan);
      expect(p.shensha.guiSpecials.map((g: any) => g.type)).toEqual(o.guiSpecials);
      expect(
        { hits: p.shensha.kongLoc.hits.map((h: any) => ({ pos: h.pos, branch: h.branch })), xianKong: p.shensha.kongLoc.xianKong.map((x: any) => ({ seat: x.seat, god: x.god })), allSanChuanKong: p.shensha.kongLoc.allSanChuanKong },
        `${c.input.dayGanZi} 旬空落点`,
      ).toEqual(o.kongLoc);
      expect(p.shensha.dun.map((d: any) => ({ pos: d.pos, branch: d.branch, gan: d.gan, flags: d.flags }))).toEqual(o.dunGan);
      expect(p.shensha.nianMing.map((n: any) => n.label)).toEqual(o.nianMing);
      expect(
        p.shensha.wangShuai.map((w: any) => ({ pos: w.pos, zhi: w.zhi, ws: w.ws })),
        `${c.input.dayGanZi} 三传旺衰`,
      ).toEqual(o.wangShuai);
      expect(
        p.shensha.kongZhenJia.map((k: any) => ({ zhi: k.zhi, kind: k.kind })),
        `${c.input.dayGanZi} 空亡真假`,
      ).toEqual(o.kongZhenJia);
    }
  });

  it("格局（大格/小局/参考）与概览（天将发用来意诀/杂主吉凶）命中逐项一致", () => {
    for (const c of cases) {
      const p = buildLiurenPanelsFromEngine(c.input);
      const o = c.outputs;
      expect(p.dage.map(pick)).toEqual(o.dage);
      expect(p.xiaoju.map(pick)).toEqual(o.xiaoju);
      expect(p.overview.map(pick)).toEqual(o.overview);
      // 参考文献全文（原版 buildReferenceDocumentText/buildOverviewReferenceText 逐字复制）sha 一致
      expect(p.dage.map((r: any) => sha(p.dageText(r)))).toEqual(o.dageTextSha);
      expect(p.xiaoju.map((r: any) => sha(p.xiaojuText(r)))).toEqual(o.xiaojuTextSha);
      expect(p.overview.map((r: any) => sha(p.overviewText(r)))).toEqual(o.overviewTextSha);
    }
  });

  it("取象（在位地支类象/五行/六亲/长生/刑冲合害）与三传关系与原版一致", () => {
    for (const c of cases) {
      const p = buildLiurenPanelsFromEngine(c.input);
      const o = c.outputs;
      const got = p.xiang.map((row: any) => ({
        branch: row.xiang.branch,
        wuxing: row.xiang.wuxing,
        direction: row.xiang.direction,
        liuqin: row.xiang.liuqin,
        zhangsheng: row.xiang.zhangsheng,
        zhangshengElem: row.xiang.zhangshengElem,
        yima: row.xiang.yima,
        shenName: row.xiang.shenName,
        symbolSha: sha(row.xiang.symbol || ""),
        relations: row.xiang.relations,
        noteTypes: row.xiang.relationNotes.map((n: any) => n.type),
      }));
      expect(got, `${c.input.dayGanZi} 取象`).toEqual(o.xiang);
      expect(p.sanChuanRelation.lines, `${c.input.dayGanZi} 三传递生递克`).toEqual(o.sanChuanRelations);
    }
  });

  it("占断（12 类占事）与原版一致；七政与信息投影与原版一致", () => {
    const docs = oracle.meta.zhanduanDocs as Record<string, any>;
    const firstCase = buildLiurenPanelsFromEngine(cases[0].input);
    for (const key of Object.keys(docs)) {
      const zd = firstCase.zhanduan.byCategory[key];
      expect(zd, `占断 ${key} 须有资料`).toBeTruthy();
      expect(
        {
          name: zd!.name,
          mainYong: zd!.mainYong,
          favor: zd!.favor,
          avoid: zd!.avoid,
          sanChuanTip: zd!.sanChuanTip,
          relBifaNos: zd!.relBifa.map((b: any) => b.no),
        },
        `占断资料 ${key}（原版 LRZhanDuanDoc）`,
      ).toEqual(docs[key]);
    }
    for (const c of cases) {
      const p = buildLiurenPanelsFromEngine(c.input);
      const o = c.outputs;
      for (const key of Object.keys(o.zhanduan)) {
        const zd = p.zhanduan.byCategory[key];
        const want = o.zhanduan[key];
        if (want === null) {
          expect(zd ?? null, `${c.input.dayGanZi} 占断 ${key}`).toBeNull();
          continue;
        }
        expect(
          { keyJiangPresent: zd!.keyJiangPresent, keyJiangAbsent: zd!.keyJiangAbsent },
          `${c.input.dayGanZi} 占断 ${key} 关键神将`,
        ).toEqual(want);
      }
      // The original fixture generator supplied this synthetic solar position.
      expect(buildQiZhengItems({ objects: [{ id: "Sun", sign: c.input.sign, lon: 15 }] })).toEqual(o.qizheng);
      expect(p.qizheng).toEqual([]);
      expect(p.info.projection, `${c.input.dayGanZi} 信息投影`).toEqual(o.infoProjection);
      expect(p.yingqi.map((y: any) => ({ method: y.method, dirs: y.dirs }))).toEqual(o.yingQi);
    }
  });

  it("右栏引擎与盘面引擎（3600 金标同一实现）在共享字段上同盘", () => {
    for (const c of cases) {
      const p = buildLiurenPanelsFromEngine(c.input);
      const shared = {
        yue: p.engine.layout.yue,
        timezi: p.engine.layout.timezi,
        guizi: p.engine.layout.guizi,
        downZi: p.engine.layout.downZi,
        upZi: p.engine.layout.upZi,
        houseTianJiang: p.engine.layout.houseTianJiang,
      };
      expect(shared, `${c.input.dayGanZi}${c.input.hourZhi} 右栏盘=盘面盘`).toEqual(c.layoutFields);
      // 盘面引擎（liurenCore.js = SanShiUnitedMain 逐字版）独立复算，共享字段同盘
      const coreLayout = buildLiuRengLayout(p.engine.chartObj, c.input.guirengType, null);
      expect(
        {
          yue: coreLayout.yue,
          timezi: coreLayout.timezi,
          guizi: coreLayout.guizi,
          downZi: coreLayout.downZi,
          upZi: coreLayout.upZi,
          houseTianJiang: coreLayout.houseTianJiang,
        },
        `${c.input.dayGanZi}${c.input.hourZhi} 盘面引擎复算`,
      ).toEqual(c.layoutFields);
      // 三传：盘面引擎复算（cuang/name 一致即可；右栏天将/六亲字段为原版扩展）
      const coreKe = buildKeData(coreLayout, p.engine.chartObj);
      const coreSan: any = buildSanChuan(coreLayout, coreKe.raw, p.engine.chartObj, null);
      expect(coreSan.cuang).toEqual(p.engine.sanChuan.cuang);
      expect(coreSan.name).toEqual(p.engine.sanChuan.name);
    }
  });
});
