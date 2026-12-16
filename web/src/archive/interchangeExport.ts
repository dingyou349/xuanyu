import type { ChatSession } from "../aiModelService";
import { archiveKindLabel } from "./archiveWorkspacePrefs";
import {
  caseVerdictOf,
  hasRecordedVerdict,
  OUTCOME_LABEL,
  statsExclusionReason,
} from "./caseOutcome";
import type { ArchiveRecord, ArchiveSummary } from "./types";

export type InterchangeExportFormat = "json" | "csv" | "ndjson" | "md";

const UTF8_BOM = "\uFEFF";

/** RFC 4180 CSV 单元格转义（含换行、引号、逗号保护）。 */
function escapeCsvCell(value: unknown): string {
  const text = String(value ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (/[",\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function csvRow(cells: unknown[]): string {
  return cells.map(escapeCsvCell).join(",");
}

function withUtf8Bom(text: string): string {
  return text.startsWith(UTF8_BOM) ? text : `${UTF8_BOM}${text}`;
}

/** 将命盘 / 事盘记录导出为 UTF-8 (带 BOM) CSV 表格。 */
export function archivesToCsv(records: Array<ArchiveRecord | ArchiveSummary>): string {
  const headers = [
    "ID",
    "档案类型",
    "名称",
    "技法",
    "起盘日期",
    "起盘时间",
    "时区",
    "经度",
    "纬度",
    "分组",
    "标签",
    "置顶",
    "问事类别",
    "当时断语",
    "断语时间",
    "结果",
    "应期",
    "结果说明",
    "不计入应验率原因",
    "备注",
    "创建时间",
    "更新时间",
  ];
  const lines = [csvRow(headers)];
  for (const record of records || []) {
    if (!record) continue;
    const params = record.chart?.params as Record<string, unknown> | undefined;
    const isCase = record.recordType === "case";
    const verdict = isCase ? caseVerdictOf(record) : null;
    lines.push(
      csvRow([
        record.id,
        isCase ? "事盘" : "命盘",
        record.name || "未命名",
        archiveKindLabel(record.kind),
        params?.date ?? "",
        params?.time ?? "",
        params?.zone ?? "",
        params?.longitude ?? "",
        params?.latitude ?? "",
        record.group ?? "",
        Array.isArray(record.tags) ? record.tags.join("、") : "",
        record.pinned ? "是" : "否",
        verdict?.askCategory ?? "",
        verdict?.judgment?.text ?? "",
        verdict?.judgment?.at ?? "",
        verdict ? OUTCOME_LABEL[verdict.outcome.status] : "",
        verdict?.outcome.date ?? "",
        verdict?.outcome.note ?? "",
        verdict ? statsExclusionReason(verdict) : "",
        record.notes ?? "",
        record.createdAt ?? "",
        record.updatedAt ?? "",
      ]),
    );
  }
  return withUtf8Bom(lines.join("\r\n"));
}

/** NDJSON：每行一条完整档案 JSON（与星阙 `recordsToNdjson` 同口径，可逐行流式解析）。 */
export function archivesToNdjson(records: Array<ArchiveRecord | ArchiveSummary>): string {
  return (records || [])
    .filter(Boolean)
    .map((record) => JSON.stringify(record))
    .join("\n");
}

/** Markdown 人类可读档案（含事盘断语与结果，与星阙 `recordsToMarkdown` 同口径）。 */
export function archivesToMarkdown(records: Array<ArchiveRecord | ArchiveSummary>): string {
  const list = (records || []).filter(Boolean);
  const out: string[] = [
    "# 命盘与事盘档案",
    "",
    `> 共 ${list.length} 条 · 本文件为阅读版文稿 (.md)，不可直接回导；数据迁移请使用完整备份 (.json)。`,
    "",
  ];
  for (const record of list) {
    const isCase = record.recordType === "case";
    const params = record.chart?.params as Record<string, unknown> | undefined;
    out.push(`## ${record.name || "（未命名）"}`);
    out.push("");
    out.push(`- 类型：${isCase ? "事盘" : "命盘"} · ${archiveKindLabel(record.kind)}`);
    if (params?.date || params?.time) {
      const zonePart = params?.zone ? `（${params.zone}）` : "";
      const genderPart =
        !isCase && (params?.gender === "male" || params?.gender === "female")
          ? ` · ${params.gender === "male" ? "男" : "女"}`
          : "";
      out.push(`- ${isCase ? "起课" : "生辰"}：${params?.date ?? ""} ${params?.time ?? ""}${zonePart}${genderPart}`.trim());
    }
    if (params?.place || params?.cityName || params?.latitude !== undefined) {
      const place = String(params?.cityName || params?.place || "");
      const coord =
        params?.latitude !== undefined && params?.longitude !== undefined
          ? `${params.latitude}, ${params.longitude}`
          : "";
      if (place || coord) {
        out.push(`- 地点：${place}${place && coord ? `（${coord}）` : coord}`);
      }
    }
    if (record.group) out.push(`- 分组：${record.group}`);
    if (Array.isArray(record.tags) && record.tags.length) {
      out.push(`- 标签：${record.tags.join("、")}`);
    }
    if (record.notes?.trim()) {
      out.push("", `> ${record.notes.trim().split("\n").join("\n> ")}`);
    }
    if (isCase) {
      const verdict = caseVerdictOf(record);
      if (hasRecordedVerdict(verdict)) {
        if (verdict.askCategory) out.push(`- 问事类别：${verdict.askCategory}`);
        if (verdict.judgment?.text) {
          out.push(
            `- 当时的断语：${verdict.judgment.text}${verdict.judgment.at ? `（记于 ${verdict.judgment.at}）` : ""}`,
          );
        }
        const o = verdict.outcome;
        out.push(
          `- 结果：${OUTCOME_LABEL[o.status]}${o.date ? ` · 应期 ${o.date}` : ""}${o.note ? ` · ${o.note}` : ""}`,
        );
        const exclusion = statsExclusionReason(verdict);
        if (exclusion) out.push(`- 应验率说明：不计入统计（${exclusion}）`);
      }
    }
    out.push("");
  }
  return withUtf8Bom(out.join("\n"));
}

/** 对话导出：JSON（结构化包裹，与原 JSON 导出同格式）。 */
export function conversationsToJson(sessions: ChatSession[], exportedAt: string = new Date().toISOString()): string {
  return JSON.stringify(
    {
      format: "xuanyu.ai.conversations",
      version: 1,
      exportedAt,
      sessions,
    },
    null,
    2,
  );
}

/** 对话导出：NDJSON（每行一条会话 JSON）。 */
export function conversationsToNdjson(sessions: ChatSession[]): string {
  return (sessions || [])
    .filter(Boolean)
    .map((session) => JSON.stringify(session))
    .join("\n");
}

/** 对话导出：CSV（每行一条消息，UTF-8 BOM）。 */
export function conversationsToCsv(sessions: ChatSession[]): string {
  const headers = ["对话ID", "对话标题", "收藏", "归档", "消息序号", "角色", "模型", "时间", "内容"];
  const lines = [csvRow(headers)];
  for (const session of sessions || []) {
    if (!session) continue;
    const messages = Array.isArray(session.messages) ? session.messages : [];
    if (!messages.length) {
      lines.push(
        csvRow([
          session.id,
          session.title || "未命名对话",
          session.favorite ? "是" : "否",
          session.archived ? "是" : "否",
          0,
          "",
          "",
          session.updatedAt ? new Date(session.updatedAt).toISOString() : "",
          "",
        ]),
      );
      continue;
    }
    messages.forEach((msg, index) => {
      lines.push(
        csvRow([
          session.id,
          session.title || "未命名对话",
          session.favorite ? "是" : "否",
          session.archived ? "是" : "否",
          index + 1,
          msg.role || "assistant",
          msg.modelInfo?.model || "",
          msg.createdAt ? new Date(msg.createdAt).toISOString() : "",
          msg.content || "",
        ]),
      );
    });
  }
  return withUtf8Bom(lines.join("\r\n"));
}

/** 对话导出：Markdown（支持单条或多条会话）。 */
export function conversationsToMarkdown(sessions: ChatSession[]): string {
  const list = (sessions || []).filter(Boolean);
  const blocks = list.map((session) => {
    const title = session.title || "AI 分析会话";
    const meta: string[] = [];
    if (session.chartInfo?.name) meta.push(`关联盘面：${session.chartInfo.name}`);
    if (session.updatedAt) meta.push(`更新于：${new Date(session.updatedAt).toISOString()}`);
    const body = (Array.isArray(session.messages) ? session.messages : [])
      .map((item) => `## ${item.role || "assistant"}\n\n${item.content || ""}`)
      .join("\n\n");
    return [`# ${title}`, ...(meta.length ? ["", `> ${meta.join(" · ")}`] : []), "", body].join("\n");
  });
  return withUtf8Bom(blocks.join("\n\n---\n\n"));
}

export function safeExportFilenameBase(raw: string, fallback = "export"): string {
  const cleaned = String(raw || "")
    .trim()
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
}
