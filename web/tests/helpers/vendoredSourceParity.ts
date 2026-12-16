import { createHash } from "node:crypto";
import { expect } from "vitest";

export type NormalizationOp =
  | { op?: string; from: string; to: string; count: number }
  | { op: "insertBefore"; anchor: string; text: string; count: number };

export const sha256 = (bytes: Buffer | string): string =>
  createHash("sha256").update(bytes).digest("hex");

export function occurrences(text: string, needle: string): number {
  if (!needle) return 0;
  let n = 0;
  let at = text.indexOf(needle);
  while (at >= 0) {
    n += 1;
    at = text.indexOf(needle, at + needle.length);
  }
  return n;
}

export function undoNormalizations(
  vendoredBody: string,
  ops: NormalizationOp[],
  label: string,
  checkOpSub = true,
): string {
  let text = vendoredBody;
  for (let i = ops.length - 1; i >= 0; i -= 1) {
    const op = ops[i];
    if (op.op === "insertBefore" && "anchor" in op) {
      expect(occurrences(text, op.anchor), `${label} 逆向(${i}) 锚点 ${JSON.stringify(op.anchor)}`).toBe(op.count);
      expect(occurrences(text, op.text + op.anchor), `${label} 逆向(${i}) 注入文本`).toBe(op.count);
      text = text.split(op.text + op.anchor).join(op.anchor);
    } else if ("to" in op) {
      if (checkOpSub) expect(op.op, `${label} 只登记 sub 归一化`).toBe("sub");
      expect(occurrences(text, op.to), `${label} 逆向(${i}) 期望 ${op.count} 处 ${JSON.stringify(op.to)}`).toBe(op.count);
      text = text.split(op.to).join(op.from);
    } else {
      throw new Error(`${label} 未知归一化操作(${i}): ${JSON.stringify(op)}`);
    }
  }
  return text;
}

export function bodyOf(vendoredText: string, bodyMark: string, label: string): string {
  const at = vendoredText.indexOf(bodyMark);
  expect(at, `${label} 缺正文开始标记`).toBeGreaterThanOrEqual(0);
  return vendoredText.slice(at + bodyMark.length);
}

export function extractFunction(text: string, name: string): string {
  const lines = text.split(/\r?\n/);
  let start = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (new RegExp(`^(export )?function ${name}\\s*\\(`).test(lines[i])) {
      start = i;
      break;
    }
  }
  expect(start, `${name} 在 vendored 文件中必须存在`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let i = start; i < lines.length; i += 1) {
    for (const ch of lines[i]) {
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
    }
    if (depth === 0) return lines.slice(start, i + 1).join("\r\n").replace(/^export /, "");
  }
  throw new Error(`${name} 未闭合`);
}

export function extractConst(text: string, name: string): string {
  const lines = text.split(/\r?\n/);
  let start = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (new RegExp(`^(export )?const ${name}\\s*=`).test(lines[i])) {
      start = i;
      break;
    }
  }
  expect(start, `${name} 在 vendored 文件中必须存在`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let i = start; i < lines.length; i += 1) {
    for (const ch of lines[i]) {
      if (/[{([]/.test(ch)) depth += 1;
      else if (/[})\]]/.test(ch)) depth -= 1;
    }
    if (depth === 0) return lines.slice(start, i + 1).join("\r\n").replace(/^export /, "");
  }
  throw new Error(`${name} 未闭合`);
}
