import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { render } from "@testing-library/react";

/**
 * 数术族 A（task-24）AI 模块快照：
 * 六个键全部端到端：shaozi/tieban 走各自面板，fendjing/beiji/nanji/chunzi 走 Rust 契约的原生 snapshot。
 *
 * 口径（对齐原版 utils/moduleAiSnapshot.js）：
 * - 只有真实结果才落库，空内容不覆盖旧值；键必须是原版 ANALYSIS_TECHNIQUE_LABELS 里的原版键；
 * - 文本排版走原版 `buildSnapshotText` 的逐字端口（ai/original/eastern/kinAstroSnapshot.ts，
 *   源 KinAstroMain.js sha256 158acc4d…），adapter 只搬字段形状、不产数值。
 */
import {
  SHUSUAN_A_KEYS,
  SHUSUAN_A_NO_SOURCE_KEYS,
  SHUSUAN_A_WIRED_KEYS,
  buildShaoziSnapshotText,
  saveShusuanSnapshot,
  shaoziSectionsFromResult,
} from "../src/ai/original/shusuan/index";
import {
  __resetTechniqueSnapshots,
  loadTechniqueSnapshot,
  techniqueSnapshotAvailability,
} from "../src/ai/techniqueSnapshots";
import { __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { buildTiebanFramework, buildTiebanFrameworkSnapshot } from "../src/platform/shusuan/tiebanFramework.js";
import { TiebanFrameworkPanel } from "../src/renderers/shusuan/TiebanFrameworkPanel";
import { KinastroNativePanel } from "../src/renderers/shusuan/KinastroNativePanel";

/**
 * 邵子神数原生结果 fixture（契约形状：与 `shusuan/shaozi-natal` 回包同构——reading/verses 两段，
 * 逐字段来自本仓 `ShaoziNativePanel.tsx:35-40` 的 NatalOut 类型与校验函数）。
 * 说明：本文件不伪造引擎输出；这是**契约 fixture**（字段名/形状与原生回包一致），
 * 用于验证 adapter 只搬字段、原版 builder 排版正确。真实回包在 Tauri 端由
 * `shusuan/shaozi-natal` 提供，面板侧只在真回包通过校验后落库。
 */
const SHAOZI_NATIVE = {
  reading: {
    school: "shaozi",
    xianTian: { gua: { name: "乾为天" }, lines: [1, 1, 1, 1, 1, 1] },
    tianMing: { count: 12 },
    diMing: { count: 7 },
    renMing: { count: 3 },
    dress: {
      gua: { name: "乾为天" },
      palace: "乾",
      palaceType: { type: "本宫", shi: 6, ying: 3, palace: "乾" },
      yaos: [
        { zhi: "子", wuxing: "水", liuqin: "子孙", shiYing: "世" },
        { zhi: "寅", wuxing: "木", liuqin: "妻财" },
        { zhi: "辰", wuxing: "土", liuqin: "父母" },
        { zhi: "午", wuxing: "火", liuqin: "官鬼" },
        { zhi: "申", wuxing: "金", liuqin: "兄弟" },
        { zhi: "戌", wuxing: "土", liuqin: "父母", shiYing: "应" },
      ],
    },
    benming: null,
    notes: ["条文号以经文为准"],
  },
  verses: {
    性情: { num: 1012, text: "性禀刚明" },
    祖业: { num: 2048, text: "祖业丰厚" },
    财运: { num: null, text: null },
    职业: { num: 3077, text: "宜文职" },
  },
};

const TIEBAN_PILLARS = { year: "甲子", month: "丙寅", day: "戊辰", hour: "庚申" };
const TIEBAN_OPTS = { school: "south" as const, keSystem: "清八刻", ke: 1, gender: 1, birthYear: 1984 };

beforeEach(() => {
  __resetTechniqueSnapshots();
  __resetAiSnapshots();
  localStorage.clear();
});

describe("数术族 A · 键表与数据源状态", () => {
  it("六个原版键与可落库/无源划分一致（不造新键）", () => {
    expect([...SHUSUAN_A_KEYS]).toEqual(["shaozi", "tieban", "fendjing", "beiji", "nanji", "chunzi"]);
    expect([...SHUSUAN_A_WIRED_KEYS]).toEqual(["shaozi", "tieban", "fendjing", "beiji", "nanji", "chunzi"]);
    expect([...SHUSUAN_A_NO_SOURCE_KEYS]).toEqual([]);
  });

  it("四个 kinastro 键由原生源面板落库，空快照不写", () => {
    const src = readFileSync(resolve(process.cwd(), "src/renderers/shusuan/KinastroNativePanel.tsx"), "utf8");
    expect(src).toContain("saveShusuanSnapshot(school");
    for (const key of ["fendjing", "beiji", "nanji", "chunzi"] as const) {
      expect(SHUSUAN_A_WIRED_KEYS).toContain(key);
      expect(loadTechniqueSnapshot(key)).toBeNull();
      expect(techniqueSnapshotAvailability(key)).toBe("missing");
    }
  });
});

describe("数术族 A · kinastro 原生源面板", () => {
  it("beiji 原生 snapshot 原样落库，空 snapshot 不覆盖", () => {
    const snapshot = [
      "[起盘]",
      "起盘时间：1990-01-01 12:00:00",
      "[年时]",
      "年干：己",
    ].join(String.fromCharCode(10));
    const { unmount } = render(React.createElement(KinastroNativePanel, {
      school: "beiji",
      chart: {
        params: {},
        result: {
          title: "北极神数", engine: "kinastro-beiji", dateStr: "1990-01-01",
          timeStr: "12:00:00", gender: "男", timezoneText: "UTC+8",
          beiji: { yearStem: "己", yearBranch: "巳", yearShengxiao: "蛇" },
          sections: [{ title: "起盘", rows: [{ label: "起盘时间", value: "1990-01-01 12:00:00" }] }],
          snapshot,
        },
      },
    }));
    expect(loadTechniqueSnapshot("beiji")?.content).toBe(snapshot);
    unmount();
    render(React.createElement(KinastroNativePanel, {
      school: "beiji",
      chart: { params: {}, result: { beiji: {}, snapshot: "" } },
    }));
    expect(loadTechniqueSnapshot("beiji")?.content).toBe(snapshot);
  });
});

describe("数术族 A · shaozi（邵子神数）", () => {
  it("adapter 把真实字段搬成原版 sections，原版 builder 排出 [起数]/[三命数]/[条文] 等段", () => {
    const sections = shaoziSectionsFromResult(SHAOZI_NATIVE as any, {
      tianMing: { count: 12 },
      diMing: { count: 7 },
      renMing: { count: 3 },
      houTian: { gua: { name: "坤为地" } },
      najia: ["子", "寅"],
    } as any);
    expect(sections[0].title).toBe("起数");
    expect(sections.map((s) => s.title)).toEqual(
      expect.arrayContaining(["起数", "三命数", "卦身与六爻", "条文", "说明", "先后天根基"]),
    );

    const text = buildShaoziSnapshotText(SHAOZI_NATIVE as any, null);
    expect(text).toBeTruthy();
    // 原版排版：段名 + 「标签：值」
    expect(text!).toContain("[起数]");
    expect(text!).toContain("[三命数]");
    expect(text!).toContain("[条文]");
    // 真实值（来自 fixture 的字段，不是写死文案）
    expect(text!).toContain("先天卦：乾为天");
    expect(text!).toContain("天命：");
    expect(text!).toContain("性情：第1012条 · 性禀刚明");
    // 空值如实为 —（不补编条文）
    expect(text!).toContain("财运：—");
  });

  it("无原生结果 → null；落库函数不写空（不覆盖旧值）", () => {
    expect(buildShaoziSnapshotText(null)).toBeNull();
    expect(buildShaoziSnapshotText({} as any)).toBeNull();
    expect(saveShusuanSnapshot("shaozi", () => buildShaoziSnapshotText(null))).toBeNull();
    expect(loadTechniqueSnapshot("shaozi")).toBeNull();

    // 写入一次后再传空 → 保持旧值
    saveShusuanSnapshot("shaozi", () => buildShaoziSnapshotText(SHAOZI_NATIVE as any));
    const first = loadTechniqueSnapshot("shaozi");
    expect(first?.meta).toEqual({ tab: "shusuan" });
    saveShusuanSnapshot("shaozi", () => null);
    expect(loadTechniqueSnapshot("shaozi")?.content).toBe(first?.content);
  });
});

describe("数术族 A · tieban（铁板神数框架层）", () => {
  it("面板用真实四柱实算框架后落库：键=tieban，正文=框架层快照（与引擎逐字相同）", () => {
    const fw = buildTiebanFramework(TIEBAN_PILLARS, TIEBAN_OPTS);
    expect(fw, "真实四柱应能起框架").toBeTruthy();
    const expected = buildTiebanFrameworkSnapshot(fw);
    expect(expected.trim().length).toBeGreaterThan(20);

    render(
      React.createElement(TiebanFrameworkPanel, {
        pillars: TIEBAN_PILLARS,
        opts: TIEBAN_OPTS,
      }) as any,
    );

    const record = loadTechniqueSnapshot("tieban");
    expect(record, "tieban 快照应已落库").toBeTruthy();
    expect(record!.content).toBe(expected.trim());
    expect(record!.meta).toEqual({ tab: "shusuan" });
  });

  it("四柱不全 → 不成盘、不落库", () => {
    render(React.createElement(TiebanFrameworkPanel, { pillars: null, opts: TIEBAN_OPTS }) as any);
    expect(loadTechniqueSnapshot("tieban")).toBeNull();
    expect(techniqueSnapshotAvailability("tieban")).toBe("missing");
  });
});
