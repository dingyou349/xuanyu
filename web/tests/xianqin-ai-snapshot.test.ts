import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { buildYanqinYanfaSnapshot } from "../src/platform/yanqin/yanqinSnapshot.js";
import { setYanqinSchool } from "../src/platform/yanqin/yanqinStore.js";
import { XianQinPanel } from "../src/renderers/xianqin/XianQinPanel";
import { collectAiSnapshots, collectMountedAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";

/**
 * 演法 AI 快照（原版 yanqinSnapshot.js 逐字移植）：把右栏演法结果（起禽四禽/择日值日/占卜我彼/
 * 投胎 + 当前流派）序列化成文本；真值全部来自引擎 + store（单一真值源，所见即所得）。
 * 面板在已取得真实起禽结果时注册快照构造器（id: xianqin.yanfa）；缺时间则一律不注册。
 */
const HEADS = ["[演法·流派]", "[演法·起禽]", "[演法·择日]", "[演法·占卜]", "[演法·投胎]"];

beforeEach(() => {
  __resetAiSnapshots();
  __resetTechniqueSnapshots();
  setYanqinSchool("chibenli");
});

describe("演法 AI 快照 · 模块直调（原版 yanqinSnapshot.test.js 复现）", () => {
  it("含 流派/起禽/择日/占卜/投胎 五段 + 具体禽名（2008-01-01 午时金标真值）", () => {
    const snap = buildYanqinYanfaSnapshot({ year: 2008, month: 1, day: 1, hour: 12 });
    HEADS.forEach((h) => expect(snap).toContain(h));
    expect(snap).toContain("日禽");
    expect(snap).toContain("翻禽");
    // 原版引擎金标（tests/fixtures/yanqin-oracle.json panelSamples）
    expect(snap).toContain("箕水豹"); // 年禽
    expect(snap).toContain("毕月乌"); // 月禽（农历十一月）
    expect(snap).toContain("翼火蛇"); // 日禽/翻禽
    expect(snap).toContain("星日马"); // 时禽
    expect(snap).toContain("值日宿 翼火蛇(凶)"); // 择日段
    expect(snap).toContain("农历11月午时 → 朱雀"); // 投胎段
  });
  it("随流派变化：池本理(翻禽=我) vs 凤凰(时禽=我) → 占卜段我彼不同", () => {
    setYanqinSchool("chibenli");
    const a = buildYanqinYanfaSnapshot({ year: 2008, month: 1, day: 1, hour: 12 });
    setYanqinSchool("fenghuang");
    const b = buildYanqinYanfaSnapshot({ year: 2008, month: 1, day: 1, hour: 12 });
    setYanqinSchool("chibenli");
    const bodyAfter = (txt: string, head: string) => {
      const ls = txt.split("\n");
      const i = ls.findIndex((l) => l === head);
      return i >= 0 ? ls[i + 1] : undefined;
    };
    const lineA = bodyAfter(a, "[演法·占卜]");
    const lineB = bodyAfter(b, "[演法·占卜]");
    expect(lineA).toBeTruthy();
    expect(lineB).toBeTruthy();
    expect(lineA).not.toBe(lineB); // 我彼反转 → 占卜段不同
    expect(lineA).toContain("我翼火蛇");
    expect(lineB).toContain("我星日马");
  });
  it("边界：空/非法 payload 不抛、返空串", () => {
    expect(buildYanqinYanfaSnapshot(null)).toBe("");
    expect(buildYanqinYanfaSnapshot({})).toBe("");
    expect(buildYanqinYanfaSnapshot({ year: 0, month: 1, day: 1, hour: 1 })).toBe("");
    expect(() => buildYanqinYanfaSnapshot({ year: 2008, month: 1, day: 1, hour: 25 })).not.toThrow();
  });
  it("🔴 BC 演法快照生成 + 用注入的桥农历月（月禽/投胎）", () => {
    // BC12026-07-20：公历月 7，桥权威农历月 3（三月）。注入 lunarMonth=3。
    const snap = buildYanqinYanfaSnapshot({ year: -12026, month: 7, day: 20, hour: 12, lunarMonth: 3 });
    expect(snap).not.toBe("");
    HEADS.forEach((h) => expect(snap).toContain(h));
    expect(snap).toContain("日禽");
    expect(snap).toContain("农历3月");
    expect(snap).not.toContain("农历7月");
  });
  it("BC 未注入桥月：退公历月兜底（原版口径）、绝不抛/空", () => {
    const snap = buildYanqinYanfaSnapshot({ year: -12026, month: 7, day: 20, hour: 12 });
    expect(snap).not.toBe("");
    expect(snap).toContain("[演法·投胎]");
  });
  it("汪绂派自陈「禽星五行汪绂重配」（与页面同传 qinWuxing）", () => {
    setYanqinSchool("wangfu");
    const txt = buildYanqinYanfaSnapshot({ year: 2024, month: 5, day: 18, hour: 10 });
    expect(txt).toContain("[演法·占卜]");
    expect(txt).toContain("禽星五行汪绂重配");
    setYanqinSchool("chibenli");
  });
});

describe("演法 AI 快照 · 面板注册（xianqin.yanfa）", () => {
  const Panel = (props: any) => React.createElement(XianQinPanel, props);
  it("挂载且有真实起禽结果 → 注册快照，文本含引擎真值；卸载注销", () => {
    const { unmount } = render(Panel({ dateStr: "2008-01-01", timeStr: "12:30:00" }));
    const snaps = collectAiSnapshots();
    const mine = snaps.find((s) => s.id === "xianqin.yanfa");
    expect(mine, "应注册 xianqin.yanfa 快照").toBeTruthy();
    HEADS.forEach((h) => expect(mine!.text).toContain(h));
    expect(mine!.text).toContain("翼火蛇"); // 日禽/翻禽真值
    expect(mine!.text).toContain("毕月乌"); // 月禽真值
    unmount();
    expect(collectAiSnapshots().find((s) => s.id === "xianqin.yanfa")).toBeFalsy();
  });
  it("缺时间（无 dateStr/timeStr/chart）→ 不注册任何快照", () => {
    const { unmount } = render(Panel({}));
    // 挂载注册表为空；持久化仓库（原版 saveModuleAISnapshot 语义）本用例内亦无写入。
    expect(collectMountedAiSnapshots()).toEqual([]);
    expect(collectAiSnapshots().filter((s) => s.id === "xianqin")).toEqual([]);
    unmount();
  });
});
