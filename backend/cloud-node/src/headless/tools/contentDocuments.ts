import { randomUUID } from "node:crypto";
import { link, lstat, mkdir, open, realpath, unlink } from "node:fs/promises";
import { join } from "node:path";
import { SOURCE_SCHEMA } from "../sourceSchema.js";
import { HeadlessError, type LocalTool, type ToolArgs } from "../toolTypes.js";
import { readContentConversation } from "./contentConversation.js";
import { invalidContentInput, objectSchema, requireActiveContentCall, requirePrivateContent, stringSchema, textField } from "./contentFields.js";

const SAVE_DOCUMENT_MAX_BYTES = 8 * 1024 * 1024;
const mimeTypes = {
  md: "text/markdown", txt: "text/plain", pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
type DocumentFormat = keyof typeof mimeTypes;
const { cid, ...publicSourceProperties } = SOURCE_SCHEMA.properties;
const sourceSchema = {
  ...SOURCE_SCHEMA,
  properties: { ...publicSourceProperties, recordId: cid },
  allOf: SOURCE_SCHEMA.allOf.map(rule => ({
    ...rule, then: { required: rule.then.required.map(name => name === "cid" ? "recordId" : name) },
  })),
};

function objectField(value: unknown, name: string): ToolArgs {
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalidContentInput(name);
  return value as ToolArgs;
}

async function verifyExportDirectory(directory: string) {
  const entry = await lstat(directory);
  if (!entry.isDirectory() || entry.isSymbolicLink() || await realpath(directory) !== directory) {
    throw Error("Invalid local export directory");
  }
  return entry;
}

async function writeDocument(base: string, fileName: string, bytes: Uint8Array, signal: AbortSignal) {
  const directory = join(base, "exports");
  const destination = join(directory, fileName);
  const scratch = join(directory, `.${randomUUID()}.tmp`);
  let created = false;
  try {
    requireActiveContentCall(signal);
    await mkdir(directory, { mode: 0o700 }).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "EEXIST") throw error;
    });
    const before = await verifyExportDirectory(directory);
    const file = await open(scratch, "wx", 0o600);
    created = true;
    try {
      await file.writeFile(bytes, { signal });
      await file.sync();
    } finally {
      await file.close();
    }
    const after = await verifyExportDirectory(directory);
    if (before.ino !== after.ino || before.dev !== after.dev) throw Error("Export directory changed");
    requireActiveContentCall(signal);
    // Publish a complete file with exclusive destination semantics.
    await link(scratch, destination);
    return destination;
  } catch (error) {
    requireActiveContentCall(signal);
    if (error instanceof HeadlessError) throw error;
    throw new HeadlessError(507, "E_STORE_QUOTA", "无法写入本机导出目录");
  } finally {
    if (created) await verifyExportDirectory(directory).then(() => unlink(scratch)).catch(() => {});
  }
}

export const saveDocument: LocalTool = {
  name: "save_document", title: "导出文件", level: "additive", approval: true, timeoutMs: 120_000,
  description: "将指定技法正文或已有对话写入本机导出目录，支持 Markdown、纯文本、PDF 和 Word。",
  enabled: ctx => ctx.exportDocuments,
  private: args => args.kind === "conversation",
  inputSchema: objectSchema({
    kind: { type: "string", enum: ["technique", "conversation"] },
    format: { type: "string", enum: Object.keys(mimeTypes) },
    technique: stringSchema(40, 1), source: sourceSchema, conversationId: stringSchema(80, 1),
    options: { type: "object", additionalProperties: true },
  }, ["kind", "format"]),
  outputSchema: objectSchema({
    path: { type: "string" }, fileName: { type: "string" }, bytes: { type: "integer" }, format: { type: "string" },
    mime: { type: "string" }, truncated: { type: "boolean" },
  }, ["path", "fileName", "bytes", "format", "mime"]),
  async run(args, ctx) {
    if (!ctx.exportDocuments) throw new HeadlessError(403, "E_TOOL_DISABLED", "需要开启本机文件导出权限");
    const format = args.format as DocumentFormat;
    if (typeof format !== "string" || !Object.hasOwn(mimeTypes, format)) return invalidContentInput("文件格式");
    const kind = args.kind;
    if (kind !== "technique" && kind !== "conversation") return invalidContentInput("导出内容");
    let title: string;
    let body: string;
    let truncated = false;
    let prefix = "horosa_conversation";
    if (kind === "conversation") {
      requirePrivateContent(ctx.privateRead);
      const id = textField(args.conversationId, "对话编号", 80, true);
      const { conversation, messages } = readContentConversation(ctx.store.snapshot(), id);
      title = conversation.title || "对话";
      const lines = [`# ${title}`, ""];
      for (const message of messages) {
        const role = message.role === "user" ? "用户" : "星阙 AI";
        const stamp = message.createdAt ? `(${message.createdAt})` : "";
        lines.push(`## ${role}${stamp}`, "", message.content, "");
      }
      body = lines.join("\n");
    } else {
      const technique = textField(args.technique, "技法", 40, true);
      const source = objectField(args.source, "技法来源");
      if (Object.hasOwn(source, "cid")) return invalidContentInput("技法来源");
      const { recordId, ...rest } = source;
      const castArgs: ToolArgs = {
        technique, source: recordId === undefined ? rest : { ...rest, cid: recordId }, maxChars: 60_000,
        ...(args.options === undefined ? {} : { options: objectField(args.options, "技法选项") }),
      };
      const result = await ctx.invokeTool<{ title?: string; content?: string; truncated?: boolean }>("cast_technique", castArgs);
      title = result?.title || technique;
      body = result?.content ?? "";
      truncated = result?.truncated === true;
      prefix = `horosa_${technique}`;
    }
    if (!body.trim()) throw new HeadlessError(404, "E_SNAPSHOT_MISSING", "没有可导出的正文");
    if (Buffer.byteLength(body, "utf8") > SAVE_DOCUMENT_MAX_BYTES) return invalidContentInput("文件超过 8 MB 上限");
    requireActiveContentCall(ctx.signal);
    let bytes: Uint8Array;
    try {
      bytes = format === "md" || format === "txt"
        ? new TextEncoder().encode(body)
        : await ctx.web<Uint8Array>("renderHeadlessDocument", { format, title, text: body });
      if (!(bytes instanceof Uint8Array) || !bytes.byteLength) throw Error("Empty output");
    } catch {
      requireActiveContentCall(ctx.signal);
      throw new HeadlessError(422, "E_CAST_FAILED", "文件生成失败");
    }
    if (bytes.byteLength > SAVE_DOCUMENT_MAX_BYTES) return invalidContentInput("文件超过 8 MB 上限");
    const stamp = ctx.now().toISOString().slice(0, 19).replace(/[:-]/g, "").replace("T", "-");
    const fileName = `${prefix.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40)}-${stamp}-${randomUUID()}.${format}`;
    const path = await writeDocument(ctx.store.directory, fileName, bytes, ctx.signal);
    return { path, fileName, bytes: bytes.byteLength, format, mime: mimeTypes[format], ...(truncated ? { truncated: true } : {}) };
  },
};
