import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BaZiFineBoard } from "../src/renderers/BaZiFineBoard";
import { BaZiAncientBoard } from "../src/renderers/BaZiAncientBoard";
import { BaZiSimpleGods } from "../src/renderers/BaZiSimpleGods";
import { getChangSheng } from "../src/renderers/BaZiLuckFlowPanel";
import { collectBaZiPillarGods } from "../src/renderers/baziPillarGodsSource";
import { filterBaziShenShaByGroups } from "../src/renderers/baziShenShaGroupsSource";

// Frozen actual Windows baziLunarLocal.js UI result, not a synthetic natal chart.
const source = JSON.parse(readFileSync(resolve(process.cwd(), "src-tauri/test-data/bazi-ui-oracle.json"), "utf8"));
function sourceNode(index: number, memo = new Map<number, any>()): any {
  if (memo.has(index)) return memo.get(index);
  const n = source.nodes[index];
  if (Object.prototype.hasOwnProperty.call(n, "atom")) return n.atom;
  const val: any = n.array ? [] : {};
  memo.set(index, val);
  if (n.array) for (const child of n.array) val.push(sourceNode(child, memo));
  else for (const [key, child] of n.object) val[key] = sourceNode(child, memo);
  return val;
}
const baseline = sourceNode(source.cases.find((c: any) => c.id === "baseline").expectedRef).bazi;
const pillars = ["year", "month", "day", "time"] as const;

function fineRow(container: HTMLElement, label: string) {
  const row = Array.from(container.querySelectorAll(".horosa-bazi-fine-info-row"))
    .find(el => el.querySelector(".horosa-bazi-fine-label")?.textContent === label);
  expect(row, "原版细盘必须有独立的 " + label + " 行").toBeTruthy();
  return Array.from(row!.querySelectorAll(".horosa-bazi-fine-cell")).map(el => el.textContent?.trim() || "");
}

describe("八字原版细盘与多盘联动：源金标和交互", () => {
  it("三档长生语义按原版独立输出，缺参保持旧版阳顺阴逆", () => {
    expect(getChangSheng("乙", "子", 0)).toBe("沐浴");
    expect(getChangSheng("乙", "子", 1)).toBe("沐浴");
    expect(getChangSheng("乙", "子", 2)).toBe("病");
    expect(getChangSheng("乙", "子")).toBe("病");
    expect(getChangSheng("戊", "申", 0)).toBe("病");
    expect(getChangSheng("戊", "申", 1)).toBe("长生");
    expect(getChangSheng("戊", "申", 2)).toBe("病");
    expect(getChangSheng("无", "子", 0)).toBe("");
  });

  it("原版真实四柱在细盘分别显示星运(日干)与自坐(本干)，三档逐柱验证", () => {
    for (const phaseType of [0, 1, 2]) {
      const { container, unmount } = render(
        <BaZiFineBoard baziResult={baseline} showDaYun={false} phaseType={phaseType} />
      );
      const day = baseline.fourColumns.day.stem.cell;
      expect(fineRow(container, "星运")).toEqual(pillars.map(k =>
        getChangSheng(day, baseline.fourColumns[k].branch.cell, phaseType)
      ));
      expect(fineRow(container, "自坐")).toEqual(pillars.map(k =>
        getChangSheng(baseline.fourColumns[k].stem.cell, baseline.fourColumns[k].branch.cell, phaseType)
      ));
      expect(container.querySelector(".horosa-bazi-fine-label")?.textContent).not.toBe("长生");
      unmount();
    }
  });

  it("根柱、干、支的神煞按原版 collectGods 顺序去重，不仅取 branch.goodGods", () => {
    const pillar = baseline.fourColumns.year;
    const expected: string[] = [];
    const collect = (node: any) => {
      if (!node) return;
      for (const key of ["shenSha", "goodGods", "neutralGods", "badGods"]) {
        if (Array.isArray(node[key])) expected.push(...node[key]);
      }
      if (node.stem) collect(node.stem);
      if (node.branch) collect(node.branch);
    };
    collect(pillar);
    expect(collectBaZiPillarGods(pillar)).toEqual(Array.from(new Set(expected.filter(Boolean))));
  });

  it("古法盘神煞显隐真正移除行，重新开启后匹配源数组和分类", () => {
    const { container, rerender } = render(<BaZiAncientBoard baziResult={baseline} showShenSha={false} />);
    expect(container.querySelector(".horosa-bazi-anc-gods")).toBeNull();
    rerender(<BaZiAncientBoard baziResult={baseline} showShenSha={true} shenshaGroups={{ ji: false }} />);
    const cells = Array.from(container.querySelectorAll(".horosa-bazi-anc-gods"));
    expect(cells.length).toBeGreaterThanOrEqual(4);
    expect(cells[0]?.textContent).toBe(
      filterBaziShenShaByGroups(collectBaZiPillarGods(baseline.fourColumns.year), { ji: false })
        .slice(0, 6).join("、") || "—"
    );
  });

  it("神煞显隐不是仅隐藏右栏：简盘盘面切换时重新收集并筛选（细盘神煞由右栏甲板呈现）", () => {
    const { container, rerender } = render(
      <BaZiFineBoard baziResult={baseline} mode="simple" showShenSha />
    );
    expect(container.querySelector(".horosa-bazi-fine-shensha-row")).toBeTruthy();
    rerender(<BaZiFineBoard baziResult={baseline} mode="simple" showShenSha={false} />);
    expect(container.querySelector(".horosa-bazi-fine-shensha-row")).toBeNull();
    // 原版细盘盘面不列神煞行
    rerender(<BaZiFineBoard baziResult={baseline} showDaYun={false} showShenSha />);
    expect(container.querySelector(".horosa-bazi-fine-shensha-row")).toBeNull();
    rerender(
      <BaZiFineBoard baziResult={baseline} mode="simple" showShenSha shenshaGroups={{ ji: false }} />
    );
    const row = container.querySelector(".horosa-bazi-fine-shensha-row");
    expect(row).toBeTruthy();
    const first = row?.querySelector(".horosa-bazi-fine-cell");
    const names = filterBaziShenShaByGroups(
      collectBaZiPillarGods(baseline.fourColumns.year), { ji: false }
    );
    for (const name of names.slice(0, 5)) expect(first?.textContent).toContain(name);
  });

  it("简盘只呈现真实存在的神煞且服从原版分组过滤", () => {
    const pillar = baseline.fourColumns.day;
    const groups = { xiong: false };
    const gods = filterBaziShenShaByGroups(collectBaZiPillarGods(pillar), groups);
    const { container } = render(<BaZiSimpleGods pillar={pillar} groups={groups} />);
    expect(Array.from(container.querySelectorAll(".shensha-chip")).map(el => el.textContent)).toEqual(gods);
  });

  it("细盘流派标记匹配当前所选学校，而不是永远第一项", () => {
    const school = baseline.gejuYongShen.schools.find((s: any) => s.school === "格局派");
    expect(school).toBeTruthy();
    const { container, rerender } = render(<BaZiFineBoard baziResult={baseline} showDaYun={false}
      school="geju" showSchoolMarks />);
    expect(container.querySelector(".horosa-bazi-fine-school-name")?.textContent).toContain("格局派");
    rerender(<BaZiFineBoard baziResult={baseline} showDaYun={false}
      school="zonghe" showSchoolMarks />);
    expect(container.querySelector(".horosa-bazi-fine-school-bar")).toBeNull();
  });
  it("原版盲派主宾标记按源四柱角色定位，不误标流年列", () => {
    const mp = baseline.mangpai;
    const { container, rerender } = render(
      <BaZiFineBoard baziResult={baseline} showDaYun={false}
        school="mangpai" showSchoolMarks />
    );
    expect(container.querySelector(".horosa-bazi-fine-school-name")?.textContent).toBe("盲派");
    const bar = container.querySelector(".horosa-bazi-fine-school-role")?.textContent || "";
    expect(bar).toContain("主位");
    expect(bar).toContain("宾位");
    const headers = Array.from(container.querySelectorAll(".horosa-bazi-fine-header .horosa-bazi-fine-cell"));
    for (const c of mp.cells) {
      const header = headers.find(el => el.textContent?.startsWith(c.label));
      expect(header?.querySelector(".horosa-bazi-fine-role-tag")?.textContent).toBe(c.role);
    }
    rerender(<BaZiFineBoard baziResult={baseline} showDaYun={false}
      school="mangpai" showSchoolMarks={false}/>);
    expect(container.querySelector(".horosa-bazi-fine-school-role")).toBeNull();
    expect(container.querySelectorAll(".horosa-bazi-fine-role-tag")).toHaveLength(0);
  });

  it("扶抑派标记直接引用 source 喜忌五行，尊重标记开关", () => {
    const sourceSchool = baseline.gejuYongShen.schools.find((s: any) => s.school === "扶抑派");
    const { container, rerender } = render(<BaZiFineBoard
      baziResult={baseline} showDaYun={false} school="fuyi" showSchoolMarks />);
    expect(container.querySelector(".horosa-bazi-fine-school-name")?.textContent).toContain("扶抑派");
    expect(container.querySelector(".horosa-bazi-fine-school-xi")?.textContent).toContain(sourceSchool.xi.join(" · "));
    const marked = container.querySelectorAll(".horosa-bazi-fine-glyph.is-yong, .horosa-bazi-fine-glyph.is-ji");
    expect(marked.length).toBeGreaterThan(0);
    rerender(<BaZiFineBoard baziResult={baseline} showDaYun={false}
      school="fuyi" showSchoolMarks={false}/>);
    expect(container.querySelectorAll(".horosa-bazi-fine-glyph.is-yong, .horosa-bazi-fine-glyph.is-ji")).toHaveLength(0);
  });

  it("刑冲破害关后仍保留原版合化及五行生克连线", () => {
    const {container,rerender} = render(<BaZiFineBoard
      baziResult={baseline} showDaYun={false} showRelations />);
    expect(container.querySelectorAll(".horosa-bazi-fine-relation-clash").length).toBeGreaterThan(0);
    expect(container.querySelector(".horosa-bazi-fine-vconn-row")).toBeTruthy();
    const hasHorizontal = container.querySelectorAll(".horosa-bazi-fine-hconn-layer").length;
    rerender(<BaZiFineBoard baziResult={baseline} showDaYun={false} showRelations={false}/>);
    expect(container.querySelectorAll(".horosa-bazi-fine-relation-clash")).toHaveLength(0);
    expect(container.querySelector(".horosa-bazi-fine-vconn-row")).toBeTruthy();
    expect(container.querySelectorAll(".horosa-bazi-fine-hconn-layer")).toHaveLength(hasHorizontal);
  });

});
