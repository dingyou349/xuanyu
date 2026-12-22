import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  __resetCommandsForTests,
  findCommand,
  listCommands,
  registerCommands,
  runCommand,
} from "../src/shell/commandRegistry";
import {
  __resetNavHistoryForTests,
  canGoBack,
  canGoForward,
  stepPage,
  visitPage,
} from "../src/shell/navHistory";
import {
  ariaKeys,
  eventMatchesKeys,
  formatKeyCaps,
  formatKeys,
  parseKeys,
} from "../src/shell/commandShortcuts";
import { codePointCut, sliceResourceTextSafe, truncateCodePointSafe } from "../src/ai/v317/utf16SafeSlice";
import {
  __resetPageControlsForTests,
  operateControl,
  previewControl,
  scanControls,
} from "../src/ai/v317/pageControlRegistry";
import {
  isAiPageControlEnabled,
  setAiPageControlEnabled,
} from "../src/ai/v317/pageControlPrefs";
import { createV317PageControlTools, formatPageControlApprovalPreview } from "../src/ai/v317/pageCommandTools";
import { isPageControlApprovalPreview, PageControlApprovalCard } from "../src/ai/v317/PageControlApprovalCard";

describe("v3.17.0 command registry, shortcuts, history, and AI page controls", () => {
  beforeEach(() => {
    __resetCommandsForTests();
    __resetNavHistoryForTests();
    __resetPageControlsForTests();
    setAiPageControlEnabled(true);
    document.body.innerHTML = "";
  });

  afterEach(() => {
    __resetCommandsForTests();
    __resetNavHistoryForTests();
    __resetPageControlsForTests();
    document.body.innerHTML = "";
  });

  it("registers, sorts, deduplicates, and executes commands from commandRegistry", () => {
    let ran = 0;
    const disposeA = registerCommands("a", [
      { id: "help.one", title: "帮助", group: "帮助", agent: "ui", run: () => { ran += 1; } },
      { id: "curr.one", title: "当前操作", group: "当前页", agent: "ui", run: () => { ran += 10; } },
      { id: "disabled.one", title: "禁用项", group: "界面", disabled: true, agent: "ui", run: () => {} },
    ]);
    const disposeB = registerCommands("b", [
      { id: "curr.one", title: "重复忽略", group: "前往", agent: "ui", run: () => { ran += 999; } },
    ]);

    const items = listCommands();
    expect(items.map((c) => c.id)).toEqual(["curr.one", "disabled.one", "help.one"]);
    expect(findCommand("curr.one")?.title).toBe("当前操作");
    expect(runCommand("curr.one").ok).toBe(true);
    expect(ran).toBe(10);
    expect(runCommand("disabled.one")).toMatchObject({ ok: false, reason: "disabled" });
    expect(runCommand("missing").reason).toBe("not-found");

    disposeA();
    disposeB();
    expect(listCommands()).toHaveLength(0);
  });

  it("tracks back/forward route navigation history without duplicates", () => {
    visitPage("#home");
    visitPage("#home");
    visitPage("#techniques");
    visitPage("#lidian");
    expect(canGoBack()).toBe(true);
    expect(canGoForward()).toBe(false);

    expect(stepPage(-1)?.route).toBe("#techniques");
    expect(canGoForward()).toBe(true);
    expect(stepPage(-1)?.route).toBe("#home");
    expect(canGoBack()).toBe(false);
    expect(stepPage(1)?.route).toBe("#techniques");

    // New visit after stepping back drops forward branch
    visitPage("#dianshi");
    expect(canGoForward()).toBe(false);
    expect(stepPage(-1)?.route).toBe("#techniques");
  });

  it("parses, formats, and matches OS-adaptive shortcuts", () => {
    expect(parseKeys("Mod+Shift+L")).toEqual({
      mod: true,
      alt: false,
      shift: true,
      key: "l",
    });
    expect(formatKeys("Mod+/", false)).toBe("Ctrl+/");
    expect(formatKeys("Mod+/", true)).toBe("⌘/");
    expect(formatKeyCaps("Mod+Shift+L", false)).toEqual(["Ctrl", "Shift", "L"]);
    expect(formatKeyCaps("Mod+Shift+L", true)).toEqual(["⌘", "⇧", "L"]);
    expect(ariaKeys("Mod+/", false)).toBe("Control+/");

    const winEvt = new KeyboardEvent("keydown", { key: "/", ctrlKey: true });
    expect(eventMatchesKeys(winEvt, "Mod+/", false)).toBe(true);
    expect(eventMatchesKeys(winEvt, "Mod+/", true)).toBe(false);
  });

  it("slices UTF-16 text without splitting surrogate pairs (CJK Ext-B / emoji)", () => {
    const sample = "甲𠀀乙🌟丙";
    // "甲" (0..1), "𠀀" (1..3 surrogate pair), "乙" (3..4), "🌟" (4..6 surrogate pair), "丙" (6..7)
    expect(codePointCut(sample, 2)).toBe(1);
    expect(truncateCodePointSafe(sample, 2).text.startsWith("甲\n")).toBe(true);
    expect(truncateCodePointSafe(sample, 5).text.startsWith("甲𠀀乙\n")).toBe(true);
    const sliced = sliceResourceTextSafe(sample, 0, 5);
    expect(sliced.text.startsWith("甲𠀀乙\n")).toBe(true);
    expect(sliced.truncated).toBe(true);
  });

  it("scans #home stage controls, excludes AI chat surface, and blocks destructive/sensitive controls", async () => {
    document.body.innerHTML = `
      <main id="xy-main">
        <section data-ai-chat-surface="1">
          <button type="button">发送提问</button>
        </section>
        <section data-home-stage-root="1">
          <button type="button" id="safe-btn">专业研盘</button>
          <button type="button" id="del-btn">删除档案</button>
          <button type="button" id="exp-btn">导出 PNG</button>
          <input type="password" aria-label="登录密码" />
          <label for="frame-sel">交节比较</label>
          <select id="frame-sel">
            <option value="trueSolar">真太阳时</option>
            <option value="absolute">绝对时刻</option>
          </select>
        </section>
      </main>
    `;

    const scan = scanControls();
    expect(scan.area).toBe("page");
    // AI chat surface button must never be scanned
    expect(scan.controls.some((c) => c.name === "发送提问")).toBe(false);

    const safeBtn = scan.controls.find((c) => c.name === "专业研盘");
    const delBtn = scan.controls.find((c) => c.name === "删除档案");
    const expBtn = scan.controls.find((c) => c.name === "导出 PNG");
    const pwdInput = scan.controls.find((c) => c.name === "登录密码");
    const frameSel = scan.controls.find((c) => c.name === "交节比较");

    expect(safeBtn && !safeBtn.blocked).toBe(true);
    expect(delBtn?.blocked).toBeTruthy();
    expect(expBtn?.blocked).toBeTruthy();
    expect(pwdInput?.blocked).toBeTruthy();
    expect(frameSel && !frameSel.blocked).toBe(true);

    // Previewing a blocked control returns reject reason
    const delPreview = previewControl(delBtn!.ref);
    expect(delPreview.reject?.code).toBe("E_USER_ONLY");

    // Operating a safe select updates value cleanly
    const preview = previewControl(frameSel!.ref, "绝对时刻");
    expect(preview.before).toBe("真太阳时");
    expect(preview.after).toBe("绝对时刻");
    const res = await operateControl(frameSel!.ref, "绝对时刻", async () => {});
    expect(res.ok).toBe(true);
    expect(res.data?.after?.value).toBe("绝对时刻");
  });

  it("enforces AI page control Settings toggle and tiered approval preview on operate_page_control", async () => {
    document.body.innerHTML = `
      <main id="xy-main">
        <button type="button" id="b1">细盘</button>
      </main>
    `;
    // When toggle is OFF, tool catalog omits AI page control tools
    setAiPageControlEnabled(false);
    expect(isAiPageControlEnabled()).toBe(false);
    expect(createV317PageControlTools()).toHaveLength(0);

    // Turn back ON
    setAiPageControlEnabled(true);
    const tools = createV317PageControlTools();
    const listTool = tools.find((t) => t.name === "list_page_controls")!;
    const opTool = tools.find((t) => t.name === "operate_page_control")!;
    const listed = await listTool.prepare({}, new AbortController().signal, "call-1", 1);
    const parsed = JSON.parse(listed.content) as { controls: Array<{ ref: string }> };
    const ref = parsed.controls[0]!.ref;

    expect(opTool.authorizationScope).toBe("local");
    const preview = await opTool.authorize!({ ref });
    expect(isPageControlApprovalPreview(preview)).toBe(true);
    expect(preview).toContain("目标控件：细盘");
  });

  it("renders PageControlApprovalCard with target control, before -> after, and approve/deny actions", () => {
    let approved = 0;
    let denied = 0;
    const preview = formatPageControlApprovalPreview("操作「交节比较」", "交节比较", "真太阳时", "绝对时刻");
    render(
      <PageControlApprovalCard
        label="操作当前页控件"
        preview={preview}
        onApprove={() => { approved += 1; }}
        onDeny={() => { denied += 1; }}
      />,
    );

    expect(screen.getByText("交节比较")).toBeTruthy();
    expect(screen.getByText("真太阳时")).toBeTruthy();
    expect(screen.getByText("绝对时刻")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "允许操作" }));
    fireEvent.click(screen.getByRole("button", { name: "拒绝" }));
    expect(approved).toBe(1);
    expect(denied).toBe(1);
  });
});
