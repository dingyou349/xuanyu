/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it } from "vitest";
import { primaryVisibleRows } from "../src/direction/primaryDirectionVisibility";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

describe("direction-mundane-visibility-v313", () => {
const row=(promittorId:string,significatorId:string)=>({promittorId,significatorId});
const rows=[
 row('N_Sun_0','N_Moon_0'), row('N_Pluto_0','N_Antivertex_0'),
 row('N_Sun_0','N_Desc_0'), row('N_Moon_0','N_IC_0'),
 row('T_Mars_Aries','N_Sun_0'), row('A_Sun_0','N_Moon_0'),
 row('FSD_Sirius_60','N_Sun_0'), row('MP_Sun_HOR','N_Moon_0'),
 row('N_Sun_0','N_Cusp2_0'), row('N_Sun_0','N_Syzygy_0'),
];

describe('3.13 主限表行显示与已应用扩展',()=>{
 it('默认核心方法只显示原版白名单及自身扩展前缀',()=>{
  expect(primaryVisibleRows(rows,{pdMethod:'core_alchabitius'})).toEqual([rows[0],rows[6],rows[7]]);
 });
 it('显式勾选界、映点与扩展应星后放行对应事件',()=>{
  const selected={pdMethod:'core_alchabitius',pdTerms:1,pdAntiscia:1,pdSignificators:['Desc','IC','Cusps','Syzygy']};
  expect(primaryVisibleRows(rows,selected)).toEqual(rows.filter((_,i)=>i!==1));
 });
 it('恒星或阿拉伯点扩展按参考端的广义应星放行；旧版投影不套核心白名单',()=>{
  expect(primaryVisibleRows(rows,{pdMethod:'core_alchabitius',pdSignificators:['Stars']})).toContain(rows[1]);
  expect(primaryVisibleRows(rows,{pdProjection:'horosa_legacy'})).toEqual(rows);
  expect(primaryVisibleRows(rows,{pdMethod:'placidus'})).toEqual(rows);
 });
 it('独立界行、释放框架及顺逆界限向运保留其原生事件',()=>{
  for(const settings of [
   {pdMethod:'core_alchabitius',pdFramework:'bounds'},
   {pdMethod:'core_alchabitius',pdFramework:'release'},
   {pdMethod:'core_alchabitius',pdtype:2},
   {pdMethod:'core_alchabitius',pdtype:3},
  ])expect(primaryVisibleRows(rows,settings)).toEqual(rows);
 });
});
});

describe("direction-technique-panels-dead-fakes-removed", () => {
// 无消费方的固定假表面板必须删除：
//  - chronocratorPanels.tsx HarmonicKeyPointsPanel（固定「本命盘命中示例」谐波表）
//  - primaryDirectionPanels.tsx PersianDirectedPanel（固定波斯年三限表）
// 二者仅经 techniquePanels.tsx barrel 导出，全仓无引用。

const WEB_ROOT = path.dirname(fileURLToPath(import.meta.url)) + path.sep + "..";
const readIfExists = (rel: string): string => {
  const abs = path.join(WEB_ROOT, rel);
  return existsSync(abs) ? readFileSync(abs, "utf8") : "";
};

describe("星运技法 barrel 不再导出无消费方的固定假表", () => {
  it("techniquePanels barrel 不导出 HarmonicKeyPointsPanel / PersianDirectedPanel", async () => {
    const barrel: Record<string, unknown> = await import(
      "../src/direction/techniquePanels"
    );
    expect(barrel.HarmonicKeyPointsPanel).toBeUndefined();
    expect(barrel.PersianDirectedPanel).toBeUndefined();
    // 有真实实现的原生面板仍须保留导出
    expect(barrel.PrimaryDirChartPanel).toBeDefined();
    expect(barrel.PrimaryDirSpherePanel).toBeDefined();
  });

  it("固定谐波示例表与固定波斯年表源码已删除", () => {
    const chrono = readIfExists("src/direction/panels/chronocratorPanels.tsx");
    expect(chrono).not.toContain("本命盘命中示例");
    expect(chrono).not.toContain("HarmonicKeyPointsPanel");

    const persian = readIfExists("src/direction/panels/primaryDirectionPanels.tsx");
    expect(persian).not.toContain("波斯古典断语");
    expect(persian).not.toContain("PersianDirectedPanel");
  });

  it("chronocratorPanels 其余六面板（固定示例数据、无消费方）亦不再导出或存在", async () => {
    const barrel: Record<string, unknown> = await import(
      "../src/direction/techniquePanels"
    );
    for (const name of [
      "PlanetaryArcPanel",
      "DecennialsPanel",
      "PlanetaryAgesPanel",
      "YearSystem129Panel",
      "BalbillusPanel",
      "TriplicityRulersPanel",
    ]) {
      expect(barrel[name], name).toBeUndefined();
    }
    // 真实实现的面板（原生/原版源码移植）仍须保留
    expect(barrel.SecondaryProgressionPanel).toBeDefined();
    expect(barrel.EphemerisPanel).toBeDefined();
    expect(barrel.ReturnTimelinePanel).toBeDefined();
  });

  it("chronocratorPanels.tsx 整文件已删除（内容全为固定示例面板）", () => {
    expect(readIfExists("src/direction/panels/chronocratorPanels.tsx")).toBe("");
  });
});
});
