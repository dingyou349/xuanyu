import type { PiTool } from "./piAgentRuntime";

const statuses = ["todo", "doing", "done"] as const;
const label = "记录进度";

export const noteProgressTool: PiTool = {
  name: "note_progress",
  label,
  timeoutMs: 2000,
  description: "更新本轮进度清单，每次整份替换。三步以上任务先列步骤，每完成一步更新一次，单步问答无需调用。",
  parameters: {
    type: "object", additionalProperties: false, required: ["items"],
    properties: {
      items: {
        type: "array", minItems: 1, maxItems: 20,
        items: {
          type: "object", additionalProperties: false, required: ["text"],
          properties: {
            text: { type: "string", minLength: 1, maxLength: 120 },
            status: { type: "string", enum: [...statuses], default: "todo" },
          },
        },
      },
    },
  },
  async prepare(args) {
    const raw = args && typeof args === "object" && !Array.isArray(args) ? args as Record<string, unknown> : {};
    if (!Array.isArray(raw.items) || raw.items.length < 1 || raw.items.length > 20 ||
        Object.keys(raw).some((key) => key !== "items")) {
      return { label, content: JSON.stringify({ ok: false, code: "E_ARGS_INVALID" }) };
    }
    const items: Array<{ text: string; status: typeof statuses[number] }> = [];
    for (const item of raw.items) {
      if (!item || typeof item !== "object" || Array.isArray(item) ||
          Object.keys(item).some((key) => key !== "text" && key !== "status") ||
          typeof item.text !== "string" || !item.text.length || item.text.length > 120 ||
          (item.status !== undefined && !statuses.includes(item.status))) {
        return { label, content: JSON.stringify({ ok: false, code: "E_ARGS_INVALID" }) };
      }
      const text = item.text.trim();
      if (text) items.push({ text, status: item.status ?? "todo" });
    }
    const done = items.filter((item) => item.status === "done").length;
    const doing = items.find((item) => item.status === "doing");
    const summary = `进度 ${done}/${items.length}${doing ? `:${doing.text}` : ""}`;
    return {
      label, content: JSON.stringify({ ok: true, data: { items, done, total: items.length }, summary }),
      progress: { items, summary },
    };
  },
};
