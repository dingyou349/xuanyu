import { closeAiSettings, openAiSettingsDialog, openAiSettingsTab } from "./helpers/aiWorkspaceNavigation";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { AIPanel } from "../src/AIPanel";
import { loadMaterials } from "../src/ai/aiWorkspaceStore";
import { saveStoredCustomConfig, setStoredAiMode, streamChatCompletion } from "../src/aiModelService";

vi.mock("../src/aiModelService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/aiModelService")>()),
  streamChatCompletion: vi.fn(async () => "模拟回复"),
}));

// The production parser is exercised in the browser; jsdom cannot run its
// worker or Mammoth's browser entry, so these doubles check the UI contract.
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: ({ data }: { data: Uint8Array }) => {
    if (new TextDecoder().decode(data.slice(0, 5)) !== "%PDF-") throw new Error("invalid PDF");
    return {
      promise: Promise.resolve({
        numPages: 1,
        getPage: async () => ({
          getTextContent: async () => ({ items: [{ str: "Sample PDF reference material", hasEOL: true }] }),
          cleanup: () => {},
        }),
      }),
      destroy: async () => {},
    };
  },
}));
vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({ default: "worker.js" }));
vi.mock("mammoth", () => ({
  default: {
    extractRawText: async ({ arrayBuffer }: { arrayBuffer: ArrayBuffer }) => {
      if (new Uint8Array(arrayBuffer)[0] !== 0x50) throw new Error("invalid DOCX");
      return { value: "Sample DOCX reference material" };
    },
  },
}));

async function openMaterials() {
  await openAiSettingsDialog();
  await openAiSettingsTab("资料与记忆");
}

async function returnToChat() {
  await closeAiSettings();
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setStoredAiMode("custom");
  saveStoredCustomConfig({ providerPreset: "custom", endpoint: "https://example.test/v1", apiKey: "sk-test", model: "test", temperature: 0.7, maxTokens: 2048 });
  vi.mocked(streamChatCompletion).mockClear();
});

it("imports a text file locally, then sends its content only after enabling it", async () => {
  render(<AIPanel session={null} currentChart={null} />);
  await openMaterials();
  const file = new File(["测试资料内容：木火通明"], "笔记.txt", { type: "text/plain" });
  fireEvent.change(screen.getByLabelText("选择资料文件"), { target: { files: [file] } });

  await screen.findByText("笔记.txt");
  expect(loadMaterials()).toMatchObject([{ name: "笔记.txt", content: "测试资料内容：木火通明", enabled: false }]);
  fireEvent.click(screen.getByLabelText("启用资料 笔记.txt"));
  await returnToChat();
  fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "结合资料回答" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));
  await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
  expect(vi.mocked(streamChatCompletion).mock.calls[0][0].messages[0].content).toContain("测试资料内容：木火通明");
});

it("reports an unsupported file without adding it to the library", async () => {
  render(<AIPanel session={null} currentChart={null} />);
  await openMaterials();
  const file = new File(["content"], "未知.xyz", { type: "application/octet-stream" });
  fireEvent.change(screen.getByLabelText("选择资料文件"), { target: { files: [file] } });
  expect(await screen.findByRole("alert")).toHaveTextContent("未知.xyz");
  expect(loadMaterials()).toEqual([]);
});

it("sends PDF and DOCX bytes to local parsers and leaves results disabled", async () => {
  render(<AIPanel session={null} currentChart={null} />);
  await openMaterials();
  const fixture = (name: string, type: string) => new File(
    [Uint8Array.from(readFileSync(resolve(process.cwd(), "tests/fixtures", name)))], name, { type },
  );
  fireEvent.change(screen.getByLabelText("选择资料文件"), { target: { files: [
    fixture("ai-material-test.pdf", "application/pdf"),
    fixture("ai-material-test.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
  ] } });
  await waitFor(() => expect(screen.getByLabelText("选择资料文件")).not.toBeDisabled(), { timeout: 20000 });
  expect(screen.queryByRole("alert")?.textContent).toBeUndefined();
  expect(loadMaterials()).toHaveLength(2);
  expect(loadMaterials()).toEqual(expect.arrayContaining([
    expect.objectContaining({ name: "ai-material-test.pdf", content: "Sample PDF reference material", enabled: false }),
    expect.objectContaining({ name: "ai-material-test.docx", content: "Sample DOCX reference material", enabled: false }),
  ]));
});

it("keeps importing when switching tabs and reports rejected files without truncation", async () => {
  render(<AIPanel session={null} currentChart={null} />);
  await openMaterials();
  const files = [
    new File(["可用内容"], "可用.md", { type: "text/markdown" }),
    new File(["a".repeat(100_001)], "太长.txt", { type: "text/plain" }),
    new File(["legacy"], "旧版.doc", { type: "application/msword" }),
  ];
  fireEvent.change(screen.getByLabelText("选择资料文件"), { target: { files } });
  await returnToChat();
  await waitFor(() => expect(loadMaterials()).toMatchObject([{ name: "可用.md", content: "可用内容", enabled: false }]));
  await openMaterials();
  expect(await screen.findByRole("alert")).toHaveTextContent("太长.txt");
  expect(screen.getByRole("alert")).toHaveTextContent("旧版.doc");
  expect(loadMaterials()).toHaveLength(1);
});
