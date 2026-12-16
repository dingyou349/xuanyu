import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { BaZiFineBoard } from "../src/renderers/bazi/BaZiFineBoard";
import { BaZiAncientBoard } from "../src/renderers/bazi/BaZiAncientBoard";
import { BaZiStudio } from "../src/renderers/bazi/BaZiStudio";
import { getBaZiLuckList, getChangSheng, getXunEmpty } from "../src/renderers/bazi/BaZiLuckFlowPanel";
import { collectBaZiPillarGods } from "../src/renderers/bazi/baziPillarGodsSource";
import { filterBaziShenShaByGroups } from "../src/renderers/bazi/baziShenShaGroupsSource";

describe("八字原版细盘与多盘联动：源金标和交互", () => {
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
    const row = Array.from(container.querySelectorAll(".xuanyu-bazi-fine-info-row"))
      .find((el) => el.querySelector(".xuanyu-bazi-fine-label")?.textContent === label);
    expect(row, "原版细盘必须有独立的 " + label + " 行").toBeTruthy();
    return Array.from(row!.querySelectorAll(".xuanyu-bazi-fine-cell")).map((el) => el.textContent?.trim() || "");
  }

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
      const { container, unmount } = render(<BaZiFineBoard baziResult={baseline} showDaYun={false} phaseType={phaseType} />);
      const day = baseline.fourColumns.day.stem.cell;
      expect(fineRow(container, "星运")).toEqual(pillars.map((k) => getChangSheng(day, baseline.fourColumns[k].branch.cell, phaseType)));
      expect(fineRow(container, "自坐")).toEqual(pillars.map((k) => getChangSheng(baseline.fourColumns[k].stem.cell, baseline.fourColumns[k].branch.cell, phaseType)));
      expect(container.querySelector(".xuanyu-bazi-fine-label")?.textContent).not.toBe("长生");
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
    expect(container.querySelector(".xuanyu-bazi-anc-gods")).toBeNull();
    rerender(<BaZiAncientBoard baziResult={baseline} showShenSha={true} shenshaGroups={{ ji: false }} />);
    const cells = Array.from(container.querySelectorAll(".xuanyu-bazi-anc-gods"));
    expect(cells.length).toBeGreaterThanOrEqual(4);
    expect(cells[0]?.textContent).toBe(
      filterBaziShenShaByGroups(collectBaZiPillarGods(baseline.fourColumns.year), { ji: false }).slice(0, 6).join("、") || "—",
    );
  });

  it("神煞显隐不是仅隐藏右栏：简盘盘面切换时重新收集并筛选（细盘神煞由右栏甲板呈现）", () => {
    const { container, rerender } = render(<BaZiFineBoard baziResult={baseline} mode="simple" showShenSha />);
    expect(container.querySelector(".xuanyu-bazi-fine-shensha-row")).toBeTruthy();
    rerender(<BaZiFineBoard baziResult={baseline} mode="simple" showShenSha={false} />);
    expect(container.querySelector(".xuanyu-bazi-fine-shensha-row")).toBeNull();
    rerender(<BaZiFineBoard baziResult={baseline} showDaYun={false} showShenSha />);
    expect(container.querySelector(".xuanyu-bazi-fine-shensha-row")).toBeNull();
    rerender(<BaZiFineBoard baziResult={baseline} mode="simple" showShenSha shenshaGroups={{ ji: false }} />);
    const row = container.querySelector(".xuanyu-bazi-fine-shensha-row");
    expect(row).toBeTruthy();
    const first = row?.querySelector(".xuanyu-bazi-fine-cell");
    const names = filterBaziShenShaByGroups(collectBaZiPillarGods(baseline.fourColumns.year), { ji: false });
    for (const name of names.slice(0, 5)) expect(first?.textContent).toContain(name);
  });

  it("细盘流派标记匹配当前所选学校，而不是永远第一项", () => {
    const school = baseline.gejuYongShen.schools.find((s: any) => s.school === "格局派");
    expect(school).toBeTruthy();
    const { container, rerender } = render(<BaZiFineBoard baziResult={baseline} showDaYun={false} school="geju" showSchoolMarks />);
    expect(container.querySelector(".xuanyu-bazi-fine-school-name")?.textContent).toContain("格局派");
    rerender(<BaZiFineBoard baziResult={baseline} showDaYun={false} school="zonghe" showSchoolMarks />);
    expect(container.querySelector(".xuanyu-bazi-fine-school-bar")).toBeNull();
  });

  it("原版盲派主宾标记按源四柱角色定位，不误标流年列", () => {
    const mp = baseline.mangpai;
    const { container, rerender } = render(<BaZiFineBoard baziResult={baseline} showDaYun={false} school="mangpai" showSchoolMarks />);
    expect(container.querySelector(".xuanyu-bazi-fine-school-name")?.textContent).toBe("盲派");
    const bar = container.querySelector(".xuanyu-bazi-fine-school-role")?.textContent || "";
    expect(bar).toContain("主位");
    expect(bar).toContain("宾位");
    const headers = Array.from(container.querySelectorAll(".xuanyu-bazi-fine-header .xuanyu-bazi-fine-cell"));
    for (const c of mp.cells) {
      const header = headers.find((el) => el.textContent?.startsWith(c.label));
      expect(header?.querySelector(".xuanyu-bazi-fine-role-tag")?.textContent).toBe(c.role);
    }
    rerender(<BaZiFineBoard baziResult={baseline} showDaYun={false} school="mangpai" showSchoolMarks={false} />);
    expect(container.querySelector(".xuanyu-bazi-fine-school-role")).toBeNull();
    expect(container.querySelectorAll(".xuanyu-bazi-fine-role-tag")).toHaveLength(0);
  });

  it("扶抑派标记直接引用 source 喜忌五行，尊重标记开关", () => {
    const sourceSchool = baseline.gejuYongShen.schools.find((s: any) => s.school === "扶抑派");
    const { container, rerender } = render(<BaZiFineBoard baziResult={baseline} showDaYun={false} school="fuyi" showSchoolMarks />);
    expect(container.querySelector(".xuanyu-bazi-fine-school-name")?.textContent).toContain("扶抑派");
    expect(container.querySelector(".xuanyu-bazi-fine-school-xi")?.textContent).toContain(sourceSchool.xi.join(" · "));
    const marked = container.querySelectorAll(".xuanyu-bazi-fine-glyph.is-yong, .xuanyu-bazi-fine-glyph.is-ji");
    expect(marked.length).toBeGreaterThan(0);
    rerender(<BaZiFineBoard baziResult={baseline} showDaYun={false} school="fuyi" showSchoolMarks={false} />);
    expect(container.querySelectorAll(".xuanyu-bazi-fine-glyph.is-yong, .xuanyu-bazi-fine-glyph.is-ji")).toHaveLength(0);
  });

  it("刑冲破害关后仍保留原版合化及五行生克连线", () => {
    const { container, rerender } = render(<BaZiFineBoard baziResult={baseline} showDaYun={false} showRelations />);
    expect(container.querySelectorAll(".xuanyu-bazi-fine-relation-clash").length).toBeGreaterThan(0);
    expect(container.querySelector(".xuanyu-bazi-fine-vconn-row")).toBeTruthy();
    const hasHorizontal = container.querySelectorAll(".xuanyu-bazi-fine-hconn-layer").length;
    rerender(<BaZiFineBoard baziResult={baseline} showDaYun={false} showRelations={false} />);
    expect(container.querySelectorAll(".xuanyu-bazi-fine-relation-clash")).toHaveLength(0);
    expect(container.querySelector(".xuanyu-bazi-fine-vconn-row")).toBeTruthy();
    expect(container.querySelectorAll(".xuanyu-bazi-fine-hconn-layer")).toHaveLength(hasHorizontal);
  });
});

describe("BaZi DaYun & LiuNian Linkage Suite", () => {
  const sampleBaziResult = {
    nongli: { year: 1990, date: "1990-09-02" },
    fourColumns: {
      year: { ganzi: "壬申", stem: { cell: "壬", element: "Water", relative: "食" }, branch: { cell: "申", element: "Metal", relative: "禄" }, stemInBranch: [{ cell: "庚", element: "Metal", relative: "比" }, { cell: "壬", element: "Water", relative: "食" }, { cell: "戊", element: "Earth", relative: "枭" }], naying: "剑锋金", nayingPhase: "临官", ganziPhase: "临官", xunEmpty: "戌亥" },
      month: { ganzi: "丁未", stem: { cell: "丁", element: "Fire", relative: "官" }, branch: { cell: "未", element: "Earth", relative: "冠带" }, stemInBranch: [{ cell: "己", element: "Earth", relative: "印" }, { cell: "丁", element: "Fire", relative: "官" }, { cell: "乙", element: "Wood", relative: "财" }], naying: "天河水", nayingPhase: "冠带", ganziPhase: "冠带", xunEmpty: "寅卯" },
      day: { ganzi: "庚辰", stem: { cell: "庚", element: "Metal", relative: "日元" }, branch: { cell: "辰", element: "Earth", relative: "养" }, stemInBranch: [{ cell: "戊", element: "Earth", relative: "枭" }, { cell: "乙", element: "Wood", relative: "财" }, { cell: "癸", element: "Water", relative: "伤" }], naying: "白蜡金", nayingPhase: "养", ganziPhase: "养", xunEmpty: "申酉" },
      time: { ganzi: "丙子", stem: { cell: "丙", element: "Fire", relative: "杀" }, branch: { cell: "子", element: "Water", relative: "死" }, stemInBranch: [{ cell: "癸", element: "Water", relative: "伤" }], naying: "涧下水", nayingPhase: "死", ganziPhase: "死", xunEmpty: "申酉" },
    },
    direction: [
      {
        startYear: 2010, age: 7,
        mainDirect: { ganzi: "壬戌", stem: { cell: "壬", relative: "食" }, branch: { cell: "戌", relative: "衰" }, stemInBranch: [{ cell: "戊", relative: "枭" }, { cell: "辛", relative: "劫" }, { cell: "丁", relative: "官" }], naying: "大海水", nayingPhase: "衰", ganziPhase: "衰", xunEmpty: "子丑" },
        subDirect: [{ year: 2010, age: 7, ganzi: "庚寅", stem: { cell: "庚", relative: "比" }, branch: { cell: "寅", relative: "绝" }, stemInBranch: [{ cell: "甲", relative: "财" }, { cell: "丙", relative: "杀" }, { cell: "戊", relative: "枭" }], naying: "松柏木", nayingPhase: "绝", ganziPhase: "绝", xunEmpty: "午未" }],
      },
      {
        startYear: 2020, age: 17,
        mainDirect: { ganzi: "辛酉", stem: { cell: "辛", relative: "劫" }, branch: { cell: "酉", relative: "旺" }, stemInBranch: [{ cell: "辛", relative: "劫" }], naying: "石榴木", nayingPhase: "帝旺", ganziPhase: "帝旺", xunEmpty: "子丑" },
        subDirect: [
          { year: 2020, age: 17, ganzi: "庚子", stem: { cell: "庚", relative: "比" }, branch: { cell: "子", relative: "死" }, stemInBranch: [{ cell: "癸", relative: "伤" }], naying: "壁上土", nayingPhase: "死", ganziPhase: "死", xunEmpty: "辰巳" },
          { year: 2021, age: 18, ganzi: "辛丑", stem: { cell: "辛", relative: "劫" }, branch: { cell: "丑", relative: "墓" }, stemInBranch: [{ cell: "己", relative: "印" }, { cell: "癸", relative: "伤" }, { cell: "辛", relative: "劫" }], naying: "壁上土", nayingPhase: "墓", ganziPhase: "墓", xunEmpty: "辰巳" },
        ],
      },
    ],
  };

  function getFineBoardPillar(container: HTMLElement, colIndex: number) {
    const stemCells = container.querySelectorAll(".xuanyu-bazi-fine-stem-row .xuanyu-bazi-fine-cell");
    const branchCells = container.querySelectorAll(".xuanyu-bazi-fine-branch-row .xuanyu-bazi-fine-cell");
    const mainStarCells = container.querySelectorAll(".xuanyu-bazi-fine-main-star-row .xuanyu-bazi-fine-cell");
    return {
      stem: stemCells[colIndex]?.textContent?.trim() || "",
      branch: branchCells[colIndex]?.textContent?.trim() || "",
      mainStar: mainStarCells[colIndex]?.textContent?.trim() || "",
    };
  }

  it("derives exact XunEmpty (空亡) and ChangSheng (十二长生)", () => {
    expect(getXunEmpty("庚", "辰")).toBe("申酉");
    expect(getXunEmpty("庚", "寅")).toBe("午未");
    expect(getXunEmpty("壬", "戌")).toBe("子丑");
    expect(getXunEmpty("甲", "子")).toBe("戌亥");

    expect(getChangSheng("庚", "寅")).toBe("绝");
    expect(getChangSheng("庚", "戌")).toBe("衰");
    expect(getChangSheng("庚", "申")).toBe("临官");
    expect(getChangSheng("庚", "酉")).toBe("帝旺");
    expect(getChangSheng("庚", "子")).toBe("死");
    expect(getChangSheng("庚", "辰")).toBe("养");
  });

  it("extracts luckList with rawDirect and subYears correctly", () => {
    const list = getBaZiLuckList(sampleBaziResult);
    expect(list).toHaveLength(2);
    expect(list[0].ganzi).toBe("壬戌");
    expect(list[0].rawDirect.ganzi).toBe("壬戌");
    expect(list[0].subYears[0].ganzi).toBe("庚寅");
    expect(list[1].ganzi).toBe("辛酉");
    expect(list[1].rawDirect.ganzi).toBe("辛酉");
    expect(list[1].subYears[0].ganzi).toBe("庚子");
    expect(list[1].subYears[1].ganzi).toBe("辛丑");
  });

  it("renders BaZiFineBoard and dynamically reflects activeLuck and activeYear", () => {
    const luckList = getBaZiLuckList(sampleBaziResult);
    const { container, rerender } = render(
      <BaZiFineBoard baziResult={sampleBaziResult} activeLuck={luckList[0]} activeYear={luckList[0].subYears[0]} />,
    );
    expect(getFineBoardPillar(container, 0)).toEqual({ stem: "庚", branch: "寅", mainStar: "比肩" });
    expect(getFineBoardPillar(container, 1)).toEqual({ stem: "壬", branch: "戌", mainStar: "食神" });
    expect(container.textContent).toContain("松柏木");
    expect(container.textContent).toContain("大海水");

    rerender(<BaZiFineBoard baziResult={sampleBaziResult} activeLuck={luckList[1]} activeYear={luckList[1].subYears[0]} />);
    expect(getFineBoardPillar(container, 0)).toEqual({ stem: "庚", branch: "子", mainStar: "比肩" });
    expect(getFineBoardPillar(container, 1)).toEqual({ stem: "辛", branch: "酉", mainStar: "劫财" });
    expect(container.textContent).toContain("石榴木");
    expect(container.textContent).toContain("壁上土");
    expect(container.textContent).not.toContain("大海水");
  });

  it("updates BaZiFineBoard when user clicks a DaYun and LiuNian in BaZiResultSection", () => {
    const { container } = render(
      <BaZiStudio baziResult={sampleBaziResult} columns={sampleBaziResult.fourColumns} chartName="测试命盘" chartParams={{}} baziChartStyle="fine" setBaziChartStyle={() => {}} />,
    );
    expect(getFineBoardPillar(container, 0)).toEqual({ stem: "庚", branch: "子", mainStar: "比肩" });
    expect(getFineBoardPillar(container, 1)).toEqual({ stem: "辛", branch: "酉", mainStar: "劫财" });

    fireEvent.click(screen.getByRole("radio", { name: /2020.*17岁.*辛.*酉/i }));
    expect(getFineBoardPillar(container, 0)).toEqual({ stem: "庚", branch: "子", mainStar: "比肩" });
    expect(getFineBoardPillar(container, 1)).toEqual({ stem: "辛", branch: "酉", mainStar: "劫财" });

    fireEvent.click(screen.getByRole("radio", { name: /2021.*18岁.*辛.*丑/i }));
    expect(getFineBoardPillar(container, 0)).toEqual({ stem: "辛", branch: "丑", mainStar: "劫财" });
    expect(getFineBoardPillar(container, 1)).toEqual({ stem: "辛", branch: "酉", mainStar: "劫财" });
  });

  it("authentically handles pre-luck child period (小运童限): routes child luck pillar to DaYun column and true calendar pillar to LiuNian column", () => {
    const childBaziResult = {
      gender: "female",
      nongli: { year: 2003, date: "2003-08-08" },
      fourColumns: {
        year: { ganzi: "癸未", stem: { cell: "癸", relative: "枭" }, branch: { cell: "未", relative: "养" } },
        month: { ganzi: "庚申", stem: { cell: "庚", relative: "官" }, branch: { cell: "申", relative: "胎" } },
        day: { ganzi: "乙亥", stem: { cell: "乙", relative: "日元" }, branch: { cell: "亥", relative: "死" } },
        time: { ganzi: "甲申", stem: { cell: "甲", relative: "劫" }, branch: { cell: "申", relative: "胎" } },
      },
      direction: [{
        startYear: 2010, age: 7, mainDirect: { ganzi: "壬戌", stem: { cell: "壬", relative: "印" }, branch: { cell: "戌", relative: "墓" }, naying: "大海水" },
        subDirect: [{ year: 2010, age: 7, ganzi: "庚寅", stem: { cell: "庚", relative: "官" }, branch: { cell: "寅", relative: "帝旺" }, naying: "松柏木" }],
      }],
      smallDirection: [
        { year: 2003, age: 1, direct: { ganzi: "癸未", stem: { cell: "癸", relative: "枭" }, branch: { cell: "未", relative: "养" } }, yearGanzi: { ganzi: "癸未" } },
        { year: 2004, age: 2, direct: { ganzi: "壬午", stem: { cell: "壬", relative: "印" }, branch: { cell: "午", relative: "长生" } }, yearGanzi: { ganzi: "甲申" } },
        { year: 2005, age: 3, direct: { ganzi: "辛巳", stem: { cell: "辛", relative: "杀" }, branch: { cell: "巳", relative: "沐浴" } }, yearGanzi: { ganzi: "乙酉" } },
        { year: 2006, age: 4, direct: { ganzi: "庚辰", stem: { cell: "庚", relative: "官" }, branch: { cell: "辰", relative: "冠带" } }, yearGanzi: { ganzi: "丙戌" } },
        { year: 2007, age: 5, direct: { ganzi: "己卯", stem: { cell: "己", relative: "财" }, branch: { cell: "卯", relative: "临官" } }, yearGanzi: { ganzi: "丁亥" } },
        { year: 2008, age: 6, direct: { ganzi: "戊寅", stem: { cell: "戊", relative: "才" }, branch: { cell: "寅", relative: "帝旺" } }, yearGanzi: { ganzi: "戊子" } },
      ],
    };

    const luckList = getBaZiLuckList(childBaziResult);
    expect(luckList).toHaveLength(2);
    expect(luckList[0].type).toBe("small");
    expect(luckList[0].labelOnly).toEqual(["小", "运"]);
    expect(luckList[0].subYears).toHaveLength(6);

    const year2006 = luckList[0].subYears[3];
    expect(year2006.year).toBe(2006);
    expect(year2006.smallPillar.ganzi).toBe("庚辰");
    expect(year2006.liunianPillar.ganzi).toBe("丙戌");

    const { container } = render(
      <BaZiStudio baziResult={childBaziResult} columns={childBaziResult.fourColumns} chartName="小运童限测试" chartParams={{}} baziChartStyle="fine" setBaziChartStyle={() => {}} />,
    );

    fireEvent.click(screen.getByRole("radio", { name: /2006.*4岁.*庚.*辰/i }));
    const liuNian2006 = getFineBoardPillar(container, 0);
    const daYun2006 = getFineBoardPillar(container, 1);
    expect(liuNian2006).toEqual({ stem: "丙", branch: "戌", mainStar: "伤官" });
    expect(daYun2006).toEqual({ stem: "庚", branch: "辰", mainStar: "正官" });
    expect(daYun2006.stem).not.toBe("小");
    expect(daYun2006.branch).not.toBe("运");
    expect(daYun2006.mainStar).not.toBe("运");

    fireEvent.click(screen.getByRole("radio", { name: /2010.*7岁.*壬.*戌/i }));
    expect(getFineBoardPillar(container, 0)).toEqual({ stem: "庚", branch: "寅", mainStar: "正官" });
    expect(getFineBoardPillar(container, 1)).toEqual({ stem: "壬", branch: "戌", mainStar: "正印" });
  });
});
