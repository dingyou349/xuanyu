import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { getChatSessions, streamChatCompletion } from "../src/aiModelService";
import { closeAiSettings, openAiSettingsTab as openTab } from "./helpers/aiWorkspaceNavigation";
import {
  createMaterialRecord,
  loadActiveTemplateId,
  loadAdvancedSettings,
  loadMaterialFolders,
  loadMaterials,
  loadTemplates,
  saveMaterials,
} from "../src/ai/aiWorkspaceStore";

vi.mock("../src/aiModelService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/aiModelService")>();
  return {
    ...actual,
    streamChatCompletion: vi.fn(async () => "模拟回复"),
  };
});

const chart = {
  name: "实时命盘",
  kind: "astrology",
  params: {
    date: "2000-01-01",
    time: "12:00:00",
    zone: "+08:00",
    latitude: 30,
    longitude: 120,
    gender: "female",
  },
  coreVersion: "v1",
  result: {},
  calculatedAt: "2026-10-01",
};

function renderPanel() {
  return render(<AIPanel session={null} currentChart={chart as any} />);
}

async function addMaterial(name: string, content: string) {
  fireEvent.click(screen.getByRole("button", { name: "新建资料" }));
  fireEvent.change(screen.getByLabelText("资料名称"), {
    target: { value: name },
  });
  fireEvent.change(screen.getByLabelText("资料正文"), {
    target: { value: content },
  });
  fireEvent.click(screen.getByRole("button", { name: "保存资料" }));
  await screen.findByText(name);
}

async function sendQuestion(question: string) {
  const input = screen.getByRole("textbox", { name: "输入研判问题" });
  fireEvent.change(input, { target: { value: question } });
  await act(async () => {
    fireEvent.click(screen.getByTitle("发送消息"));
  });
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.mocked(streamChatCompletion).mockClear();
  vi.mocked(streamChatCompletion).mockResolvedValue("模拟回复");
});

describe("AI 工作区 UI：资料 / 模版 / 进阶", () => {
  it("资料 CRUD、搜索、持久化，并在流式发送时进入 system prompt", async () => {
    const first = renderPanel();
    await openTab(/资料/);
    await addMaterial("本机笔记", "这是仅本机的测试资料内容");

    const checkbox = screen.getByRole("checkbox", { name: "启用资料 本机笔记" });
    expect(checkbox).toBeChecked();
    expect(loadMaterials()).toHaveLength(1);

    // 搜索命中名称 / 正文；不命中时列表隐藏。
    fireEvent.change(screen.getByLabelText("搜索资料"), {
      target: { value: "不存在的关键词" },
    });
    expect(screen.queryByText("本机笔记")).toBeNull();
    fireEvent.change(screen.getByLabelText("搜索资料"), {
      target: { value: "仅本机" },
    });
    expect(screen.getByText("本机笔记")).toBeVisible();

    // 卸载后重新挂载，资料仍在本机。
    first.unmount();
    renderPanel();
    await openTab(/资料/);
    expect(await screen.findByText("本机笔记")).toBeVisible();

    // 切换回对话，发送时资料进入请求。
    await closeAiSettings();
    await sendQuestion("请结合本机资料回答");
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));

    const options = vi.mocked(streamChatCompletion).mock.calls[0][0];
    expect(options.messages[0].role).toBe("system");
    expect(options.messages[0].content).toContain("这是仅本机的测试资料内容");
    expect(options.messages[0].content).toContain("【本机资料库（仅本机，已按预算注入）】");
    expect(options.messages[options.messages.length - 1]).toEqual({
      role: "user",
      content: "请结合本机资料回答",
    });
  });

  it("资料编辑、启停与删除都会持久化", async () => {
    renderPanel();
    await openTab(/资料/);
    await addMaterial("待编辑资料", "旧正文");

    const checkbox = screen.getByRole("checkbox", { name: "启用资料 待编辑资料" });
    fireEvent.click(checkbox);
    expect(checkbox).not.toBeChecked();

    fireEvent.click(screen.getByLabelText("编辑资料 待编辑资料"));
    fireEvent.change(screen.getByLabelText("资料名称"), {
      target: { value: "改名资料" },
    });
    fireEvent.change(screen.getByLabelText("资料正文"), {
      target: { value: "更新后的正文" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存资料" }));
    expect(await screen.findByText("改名资料")).toBeVisible();

    const saved = loadMaterials();
    expect(saved).toHaveLength(1);
    expect(saved[0].name).toBe("改名资料");
    expect(saved[0].content).toBe("更新后的正文");
    expect(saved[0].enabled).toBe(false);

    fireEvent.click(screen.getByLabelText("删除资料 改名资料"));
    fireEvent.click(screen.getByLabelText("确认删除资料 改名资料"));
    await waitFor(() => expect(screen.queryByText("改名资料")).toBeNull());
    expect(loadMaterials()).toEqual([]);
  });

  it("资料文件夹创建、归组与筛选", async () => {
    renderPanel();
    await openTab(/资料/);

    fireEvent.click(screen.getByRole("button", { name: "新建文件夹" }));
    fireEvent.change(screen.getByLabelText("新文件夹名称"), {
      target: { value: "案例库" },
    });
    fireEvent.click(screen.getByRole("button", { name: "创建文件夹" }));

    expect(loadMaterialFolders()).toHaveLength(1);

    // 新建资料时自动选中当前文件夹。
    await addMaterial("案例资料", "放在案例库中的资料");
    expect(screen.getByRole("heading", { name: /案例库/ })).toBeVisible();

    fireEvent.change(screen.getByLabelText("资料文件夹筛选"), {
      target: { value: "__unfiled" },
    });
    expect(screen.queryByText("案例资料")).toBeNull();

    fireEvent.change(screen.getByLabelText("资料文件夹筛选"), {
      target: { value: "all" },
    });
    expect(screen.getByText("案例资料")).toBeVisible();
  });

  it("模版 CRUD、变量预览、启用后真实进入请求，插入输入框仅预填", async () => {
    render(<AIPanel session={null} currentChart={null} />);
    await openTab(/模版/);
    fireEvent.click(screen.getByRole("button", { name: "新建模版" }));
    fireEvent.change(screen.getByLabelText("模版名称"), {
      target: { value: "专家模版" },
    });
    fireEvent.change(screen.getByLabelText("模版内容"), {
      target: {
        value:
          "请以专家口吻回答。用户问题：{{user_prompt}}；命盘：{{source_context}}",
      },
    });

    const preview = await screen.findByTestId("ai-template-preview");
    expect(preview.textContent).toContain("请以专家口吻回答");
    expect(preview.textContent).toContain("（示例）请分析我的命盘与当前运势");

    fireEvent.click(screen.getByRole("button", { name: "保存模版" }));
    expect(await screen.findByText("专家模版")).toBeVisible();
    expect(loadTemplates()).toHaveLength(1);

    // 插入输入框：只预填，不自动启用。
    fireEvent.click(screen.getByLabelText("插入输入框 专家模版"));
    const input = (await screen.findByRole("textbox", {
      name: "输入研判问题",
    })) as HTMLTextAreaElement;
    expect(input.value).toContain("请以专家口吻回答");
    expect(input.value).toContain("（示例）请分析我的命盘与当前运势");
    expect(loadActiveTemplateId()).toBeNull();

    // 启用后真实进入 system prompt。
    await openTab(/模版/);
    fireEvent.click(screen.getByLabelText("启用模版 专家模版"));
    expect(loadActiveTemplateId()).not.toBeNull();

    await closeAiSettings();
    await sendQuestion("我的问题");
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));

    const options = vi.mocked(streamChatCompletion).mock.calls[0][0];
    expect(options.messages[0].content).toContain("【本轮提示词模版：专家模版】");
    expect(options.messages[0].content).toContain("用户问题：我的问题");
    expect(options.messages[options.messages.length - 1]).toEqual({
      role: "user",
      content: "我的问题",
    });
  });

  it("模版非法变量 / 未闭合语法明确报错且不保存", async () => {
    renderPanel();
    await openTab(/模版/);
    fireEvent.click(screen.getByRole("button", { name: "新建模版" }));
    fireEvent.change(screen.getByLabelText("模版名称"), {
      target: { value: "坏模版" },
    });
    fireEvent.change(screen.getByLabelText("模版内容"), {
      target: { value: "{{unknown_variable}}" },
    });

    expect(screen.getAllByText(/模版变量不受支持/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "保存模版" }));
    expect(screen.getAllByText(/模版变量不受支持/).length).toBeGreaterThan(0);
    expect(loadTemplates()).toEqual([]);

    fireEvent.change(screen.getByLabelText("模版内容"), {
      target: { value: "{{user_prompt" },
    });
    expect(screen.getAllByText(/未闭合/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "保存模版" }));
    expect(loadTemplates()).toEqual([]);
  });

  it("流中途失败时保存并标记片段，后续上下文也说明回答未完成", async () => {
    vi.mocked(streamChatCompletion).mockImplementationOnce(async options => {
      options.onChunk("已经收到的片段");
      throw new Error("模型连接中断，请重试");
    });
    render(<AIPanel session={null} currentChart={null} />);
    await sendQuestion("第一次提问");
    expect(await screen.findByText(/回答中断，内容不完整/)).toBeVisible();
    expect(screen.getByText("已经收到的片段")).toBeVisible();
    expect(getChatSessions()[0].messages.at(-1)).toMatchObject({ content: "已经收到的片段", partial: true });
    await sendQuestion("请继续");
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(2));
    const request = vi.mocked(streamChatCompletion).mock.calls[1][0];
    expect(request.messages.find(item => item.role === "assistant")?.content).toContain("该回答因中断未完成");
  });

  it("窗口策略在预览与真实发送中使用同一组历史", async () => {
    renderPanel();
    await openTab(/进阶/);
    fireEvent.change(screen.getByLabelText("对话历史策略"), { target: { value: "window" } });
    fireEvent.change(screen.getByLabelText("历史预算"), { target: { value: "500" } });
    expect(loadAdvancedSettings()).toMatchObject({ historyMode: "window", historyTokenBudget: 500 });
    await closeAiSettings();
    for (let i = 0; i < 3; i++) {
      await sendQuestion(`${i}${"甲".repeat(1200)}`);
      await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(i + 1));
      await waitFor(() => expect(screen.queryByTitle("停止生成")).toBeNull());
    }
    fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "最后一问" } });
    fireEvent.click(screen.getByRole("button", { name: "详情" }));
    expect(screen.getByTestId("ai-send-context-preview").textContent).toContain("省略 4 条");
    await act(async () => { fireEvent.click(screen.getByTitle("发送消息")); });
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(4));
    const request = vi.mocked(streamChatCompletion).mock.calls[3][0];
    expect(request.messages.map(message => message.role)).toEqual(["system", "user", "assistant", "user"]);
    expect(request.messages[1].content).toBe(`【该历史提问挂载：本人 实时命盘；与本轮挂载区分】\n2${"甲".repeat(1200)}`);
    expect(request.messages.at(-1)?.content).toBe("最后一问");
  });

  it("进阶设置真实影响发送 payload，且本版未提供的能力没有可点击假开关", async () => {
    saveMaterials([
      createMaterialRecord({
        name: "超长资料",
        content: "甲".repeat(600),
        enabled: true,
      }),
    ]);

    renderPanel();
    await openTab(/进阶/);

    expect(screen.getByText("本版未提供的能力（需原生 / 后端）")).toBeVisible();
    expect(screen.getAllByText("需原生/后端").length).toBeGreaterThanOrEqual(7);
    expect(screen.getByText("Agent 编排")).toBeVisible();
    expect(screen.queryByRole("checkbox", { name: /Agent 编排/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Agent 编排/ })).toBeNull();
    expect(screen.queryByRole("checkbox", { name: /自动化任务/ })).toBeNull();

    fireEvent.change(screen.getByLabelText("本机资料字符预算"), {
      target: { value: "120" },
    });
    fireEvent.change(screen.getByLabelText("携带历史消息条数"), {
      target: { value: "2" },
    });

    expect(loadAdvancedSettings().materialBudgetChars).toBe(120);
    expect(loadAdvancedSettings().historyMessageLimit).toBe(2);

    await closeAiSettings();
    expect(screen.getByTestId("ai-send-context-preview").textContent).toContain(
      "已截断",
    );
    expect(screen.getByTestId("ai-send-context-preview").textContent).toContain(
      "120",
    );

    await sendQuestion("第一问");
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
    // 第一轮结束后输入框已清空，发送按钮会因“无问题”而禁用；
    // 这里等待流式停止按钮消失，确认历史已经落盘。
    await waitFor(() => expect(screen.queryByTitle("停止生成")).toBeNull());
    expect(await screen.findAllByText("模拟回复")).not.toHaveLength(0);

    await sendQuestion("第二问");
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(2));

    const secondOptions = vi.mocked(streamChatCompletion).mock.calls[1][0];
    expect(secondOptions.messages[0].content).toContain("后续内容被截断");
    // historyMessageLimit = 2 => system + 最近 1 条历史 + 本轮问题
    expect(secondOptions.messages).toHaveLength(3);
    expect(secondOptions.messages[1]).toEqual({
      role: "assistant",
      content: "模拟回复",
    });
    expect(secondOptions.messages[2]).toEqual({ role: "user", content: "第二问" });
  });
});
