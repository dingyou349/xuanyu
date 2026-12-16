import React, { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { HelpSheet } from "../src/renderers/help/HelpSheet";
import { AiTechniqueSheetModal } from "../src/ai/AiTechniqueSheetModal";
import { AiCustomConfigModal } from "../src/ai/AiCustomConfigModal";
import { AiPosterModal } from "../src/ai/AiPosterModal";
import type { CustomApiProfiles } from "../src/aiModelService";

vi.mock("../src/platform/tauriBridge", () => ({ triggerHaptic: vi.fn() }));

const blankConfig: CustomApiProfiles = { version: 2, selection: null, profiles: [{ id: 'test', name: '测试供应商', models: [],
  config: {providerPreset:"custom", endpoint:"", apiKey:"", model:"", temperature:0.7, maxTokens:4096} }] };
function Demo() {
  const [help, setHelp] = useState(false), [sheet, setSheet] = useState(false), [config, setConfig] = useState(false), [poster, setPoster] = useState(false);
  const [values, setValues] = useState(blankConfig);
  return <>
    <button onClick={() => setHelp(true)}>打开手册</button>
    <button onClick={() => setSheet(true)}>打开技法抽屉</button>
    <button onClick={() => setPoster(true)}>打开海报</button>
    <HelpSheet open={help} kind="bazi" onClose={() => setHelp(false)} />
    <AiTechniqueSheetModal isOpen={sheet} onClose={() => setSheet(false)}><button onClick={() => setConfig(true)}>打开配置</button></AiTechniqueSheetModal>
    {config && <AiCustomConfigModal initial={values} onClose={() => setConfig(false)} onSave={profiles => {
      setValues(current => ({ ...current, profiles })); setConfig(false);
    }} />}
    <AiPosterModal isOpen={poster} onClose={() => setPoster(false)} messageContent="这是一段用于展示的测试文字" />
  </>;
}
async function escape() { fireEvent.keyDown(document.activeElement!, {key:"Escape"}); }

describe("帮助与 AI 弹窗的焦点和滚动", () => {
  it("手册打开后焦点进入窗口，Escape 返回入口", async () => {
    render(<Demo />);
    const trigger = screen.getByRole("button", {name:"打开手册"}); trigger.focus(); fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", {name:"四柱八字 · 操作手册"});
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    expect(document.body.style.overflow).toBe("hidden");
    await escape();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus(); expect(document.body.style.overflow).not.toBe("hidden");
  });
  it("AI 抽屉中的配置可独立关闭，放弃未保存草稿并保持外层滚动锁", async () => {
    render(<Demo />);
    const trigger = screen.getByRole("button", {name:"打开技法抽屉"}); trigger.focus(); fireEvent.click(trigger);
    const sheet = await screen.findByRole("dialog", {name:"技法与排盘设置"});
    await waitFor(() => expect(sheet.contains(document.activeElement)).toBe(true));
    const openConfig = within(sheet).getByRole("button", {name:"打开配置"}); openConfig.focus(); fireEvent.click(openConfig);
    const dialog = await screen.findByRole("dialog", {name:/管理供应商/});
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    const endpoint = within(dialog).getByLabelText("服务地址");
    fireEvent.change(endpoint, {target:{value:"https://example.invalid/v1"}});
    fireEvent.click(within(dialog).getByText("高级请求设置"));
    const temperature = within(dialog).getByRole("slider", {name:/Temperature/});
    fireEvent.keyDown(temperature, {key:"ArrowRight"});
    expect(temperature).toHaveValue("0.8");
    await escape();
    await waitFor(() => expect(screen.queryByRole("dialog", {name:/管理供应商/})).not.toBeInTheDocument());
    expect(openConfig).toHaveFocus(); expect(document.body.style.overflow).toBe("hidden");
    fireEvent.click(openConfig);
    expect((await screen.findByLabelText("服务地址"))).toHaveValue("");
    const reopened = await screen.findByRole("dialog", {name:/管理供应商/});
    fireEvent.click(within(reopened).getByText("高级请求设置"));
    expect(within(reopened).getByRole("slider", {name:/Temperature/})).toHaveValue("0.7");
    await waitFor(() => expect(reopened.contains(document.activeElement)).toBe(true));
    await escape(); await waitFor(() => expect(openConfig).toHaveFocus()); await escape();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus(); expect(document.body.style.overflow).not.toBe("hidden");
  });
  it("海报窗口用 Escape 关闭并恢复入口焦点", async () => {
    render(<Demo />);
    const trigger = screen.getByRole("button", {name:"打开海报"}); trigger.focus(); fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", {name:"典藏命书海报工作室"});
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    await escape(); await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });
});
