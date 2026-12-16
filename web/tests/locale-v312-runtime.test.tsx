import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyScriptMode, bootScriptMode, currentScriptMode, getStoredScriptMode,
  readOriginalText, setScriptMode, toDisplayScript, withOriginalScript,
  __resetScriptModeForTest, __setConverterForTest, __setConverterLoaderForTest,
} from "../src/locale/scriptMode.js";

afterEach(async () => {
  await applyScriptMode("hans");
  __resetScriptModeForTest();
  __setConverterLoaderForTest(null);
  vi.restoreAllMocks();
  localStorage.removeItem("horosa.ui.script");
});

describe("v3.12 display-only script runtime", () => {
  it("converts text and accessible display attributes while restoring exact mixed-script originals", async () => {
    render(<div><p title="农历" aria-label="设置">真实干支 · 紫微斗数 · 子丑寅卯 · 天后 · 經云</p></div>);
    const text = screen.getByText(/真实干支/);
    const original = text.textContent;
    const node = text.firstChild;
    await applyScriptMode("hant");
    expect(text).toHaveTextContent("真實干支 · 紫微斗數 · 子丑寅卯 · 天后 · 經云");
    expect(text).toHaveAttribute("title", "農曆");
    expect(text).toHaveAttribute("aria-label", "設置");
    expect(text.firstChild).toBe(node);
    expect(readOriginalText(text, element => element.textContent)).toBe(original);
    expect(text).toHaveTextContent("真實干支");
    await applyScriptMode("hans");
    expect(text.textContent).toBe(original);
    expect(text).toHaveAttribute("title", "农历");
  });

  it("preserves model values, editable text, code, and explicitly protected content", async () => {
    const source = Object.freeze({ name: "张三", note: "真实干支", chart: ["乾", "子", "丑", "天后", "☉", "☷"] });
    const save = vi.fn();
    render(<div>
      <input aria-label="姓名" defaultValue={source.name} placeholder="输入姓名" />
      <textarea aria-label="笔记" defaultValue={source.note} placeholder="输入笔记" />
      <div contentEditable suppressContentEditableWarning>输入内容</div>
      <pre><code>const note = '真实干支'</code></pre>
      <div className="xuanyu-script-keep">张三 → 張三</div>
      <p>{source.note}</p>
      <button onClick={() => save(JSON.stringify(source))}>保存</button>
    </div>);
    const original = JSON.stringify(source);
    await applyScriptMode("hant");
    expect(screen.getByRole("textbox", { name: "姓名" })).toHaveValue("张三");
    expect(screen.getByRole("textbox", { name: "筆記" })).toHaveValue("真实干支");
    expect(screen.getByRole("textbox", { name: "姓名" })).toHaveAttribute("placeholder", "輸入姓名");
    expect(screen.getByText("输入内容")).toHaveTextContent("输入内容");
    expect(screen.getByText("const note = '真实干支'")).toBeInTheDocument();
    expect(screen.getByText("张三 → 張三")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(save).toHaveBeenCalledWith(original);
    expect(JSON.stringify(source)).toBe(original);
  });

  it("follows React 19 text updates, insertion, removal, portals, and unmount without replacing nodes", async () => {
    function View({ step }: { step: number }) {
      return <section>
        <p title={step ? "历史" : "农历"}>{step ? "历史" : "农历"}<em>{step ? "设置" : "显示"}</em></p>
        {step === 0 ? <span>星盘</span> : <aside>动态内容</aside>}
      </section>;
    }
    const view = render(<View step={0} />);
    const paragraph = view.container.querySelector("p")!;
    const firstText = paragraph.firstChild;
    await applyScriptMode("hant");
    expect(paragraph).toHaveTextContent("農曆顯示");
    expect(paragraph.firstChild).toBe(firstText);
    view.rerender(<View step={1} />);
    await waitFor(() => expect(paragraph).toHaveTextContent("歷史設置"));
    expect(paragraph).toHaveAttribute("title", "歷史");
    expect(paragraph.firstChild).toBe(firstText);
    expect(screen.getByText("動態內容")).toBeInTheDocument();
    await applyScriptMode("hans");
    expect(paragraph).toHaveTextContent("历史设置");
    expect(paragraph).toHaveAttribute("title", "历史");
    await applyScriptMode("hant");
    expect(() => view.unmount()).not.toThrow();
  });

  it("converts newly mounted portal content and reads exports as exact source text", async () => {
    const view = render(<p>排盘</p>);
    await applyScriptMode("hant");
    const { createPortal } = await import("react-dom");
    view.rerender(<>{createPortal(<p title="设置">动态内容</p>, document.body)}</>);
    await waitFor(() => expect(screen.getByText("動態內容")).toHaveAttribute("title", "設置"));
    const paragraph = screen.getByText("動態內容");
    expect(await withOriginalScript(() => paragraph.textContent, { roots: [paragraph] })).toBe("动态内容");
    expect(paragraph).toHaveTextContent("動態內容");
  });

  it("preserves a new React original equal to the previous converted text before observer delivery", async () => {
    const view = render(<p>{"简体"}</p>);
    await applyScriptMode("hant");
    const paragraph = screen.getByText("簡體");
    view.rerender(<p>{"簡體"}</p>);
    await applyScriptMode("hans");
    expect(paragraph.textContent).toBe("簡體");
  });

  it("replays persisted preferences and follows other windows including storage reset", async () => {
    localStorage.setItem("horosa.ui.script", "hant");
    render(<p>显示设置</p>);
    bootScriptMode();
    await waitFor(() => expect(screen.getByText("顯示設置")).toBeInTheDocument());
    expect(document.documentElement).toHaveAttribute("lang", "zh-Hant");
    await act(async () => {
      window.dispatchEvent(new StorageEvent("storage", { key: "horosa.ui.script", newValue: "hans" }));
    });
    expect(screen.getByText("显示设置")).toBeInTheDocument();
    await act(async () => {
      window.dispatchEvent(new StorageEvent("storage", { key: "horosa.ui.script", newValue: "hant" }));
    });
    expect(currentScriptMode()).toBe("hant");
    await act(async () => { window.dispatchEvent(new StorageEvent("storage", { key: null })); });
    expect(currentScriptMode()).toBe("hans");
    localStorage.setItem("horosa.ui.script", "unexpected");
    expect(getStoredScriptMode()).toBe("hans");
  });

  it("keeps the latest choice when the dictionary finishes loading after switching back", async () => {
    __setConverterForTest(null);
    const converter = await import("../src/locale/scriptConvert/hantConverter.js");
    let ready!: (value: typeof converter) => void;
    __setConverterLoaderForTest(() => new Promise(resolve => { ready = resolve; }));
    const pending = applyScriptMode("hant");
    await applyScriptMode("hans");
    ready(converter);
    expect(await pending).toBe("hans");
    expect(toDisplayScript("设置")).toBe("设置");
  });

  it("leaves the page usable and does not persist a failed dictionary request", async () => {
    __setConverterForTest(null);
    __setConverterLoaderForTest(() => Promise.reject(new Error("offline chunk unavailable")));
    render(<p>设置</p>);
    expect(await setScriptMode("hant")).toEqual({ mode: "hans", persisted: true });
    expect(localStorage.getItem("horosa.ui.script")).toBe("hans");
    expect(document.documentElement.style.visibility).toBe("");
    expect(screen.getByText("设置")).toBeInTheDocument();
  });

  it("reports unavailable storage while keeping the requested display and existing records", async () => {
    __setConverterForTest(null);
    localStorage.setItem("existing-chart", "真实干支");
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Full", "QuotaExceededError"); });
    const result = await setScriptMode("hant");
    expect(result).toEqual({ mode: "hant", persisted: false });
    expect(localStorage.getItem("existing-chart")).toBe("真实干支");
    expect(setItem).toHaveBeenCalledTimes(1);
    setItem.mockRestore();
    localStorage.removeItem("existing-chart");
  });
});
