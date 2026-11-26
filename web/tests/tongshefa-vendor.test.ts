import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

// 金标夹具按运行时读取（3.1MB）；避免 resolveJsonModule 为整份 JSON 推断巨型字面量类型拖垮 tsc。
const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/tongshefa-original-source-oracle.json"), "utf8"),
);

/**
 * 统摄法 · 逐字提取段验收：
 * - `tongshefaReference.js` 为 scripts/generate-tongshefa-original-source-oracle.cjs 的生成产物，
 *   正文 = 原版 `components/tongshefa/TongSheFaMain.js` 第 26-1086 行逐字节复制（行尾按 LF 归一化后核验）；
 * - 文件头注明来源与两处 sha256；两处依赖 import 归一化到移动端同源副本（liuyao/*）；
 * - 段内允许的「非纯计算」内容为零：无 import、无组件类、除原版自带两个具名导出外全部经尾部清单导出。
 */
const MARK_BEGIN = "// @vendored-body-below";
const MARK_END = "// @vendored-body-end";
const sha = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
const lf = (text: string) => text.replace(/\r\n/g, "\n");

const fileText = readFileSync(path.resolve(process.cwd(), "src/platform/tongshefa/tongshefaReference.js"), "utf8");

function vendoredBody(text: string): string {
  const begin = text.indexOf(MARK_BEGIN);
  const end = text.indexOf(MARK_END);
  if (begin < 0 || end < 0 || end <= begin) {
    throw new Error("缺少 @vendored-body-below/@vendored-body-end 标记（生成产物必须带边界标记）");
  }
  return text.slice(text.indexOf("\n", begin) + 1, end);
}

describe("统摄法 · 逐字提取段与原版一致", () => {
  it("正文为原版 TongSheFaMain.js 行 26-1086 的逐字节复制（LF 归一化后 sha256 一致）", () => {
    const meta = oracle.meta;
    const body = vendoredBody(fileText);
    expect(sha(lf(body)), "提取段正文必须与原版一致").toBe(meta.block.shaLf);
    expect(lf(body).split("\n").length - 1, "提取段行数").toBe(meta.block.lines);
  });

  it("文件头注明来源、原文件 sha256、提取段 sha256 与行号范围", () => {
    const meta = oracle.meta;
    expect(fileText, "来源路径").toContain(meta.source);
    expect(fileText, "原文件 sha256").toContain(meta.sourceSha256);
    expect(fileText, "提取段 sha256").toContain(meta.block.shaLf);
    expect(fileText, "行号范围").toContain(`行 ${meta.block.start}-${meta.block.end}`);
  });

  it("两处依赖导入归一化到移动端同源副本（唯一允许的差异）", () => {
    expect(fileText).toContain('from "../liuyao/helper.js"');
    expect(fileText).toContain('from "../liuyao/GuaConst.js"');
  });

  it("提取段内无 import、无组件类；原版自带两个具名导出之外的符号全部经尾部清单导出", () => {
    const body = vendoredBody(fileText);
    expect(/^import /m.test(body), "段内不得出现 import").toBe(false);
    expect(body, "不得吞入 React 组件类").not.toContain("class TongSheFaMain");
    const inline = body.match(/export function (\w+)/g) || [];
    expect(inline).toEqual(["export function buildShiYingSection", "export function buildWuXingRelationSection"]);
    // 计算与 UI 共用的常量/辅助必须可导入（单一真值来源）
    for (const name of [
      "BAGUA_LIST",
      "DEFAULT_SELECTION",
      "POSITION_KEYS",
      "POSITION_META",
      "LEFT_YAO_META",
      "RIGHT_YAO_META",
      "OBSERVE_32",
      "SANJIE_TEXT",
      "BAGUA_DETAIL",
      "YAO_ORIGIN",
      "FIVE_FRIEND_EXPLANATIONS",
      "MATRIX_PANEL_META",
      "linePolarity",
      "lineAdmit",
      "lineVerb",
      "shortGuaName",
      "relationByElem",
      "groupFiveFriendItems",
      "fiveFriendDynamicText",
      "patternExplanation",
      "safeText",
    ]) {
      expect(new RegExp(`\\n\\t${name},`).test(fileText), `尾部导出清单须含 ${name}`).toBe(true);
    }
  });
});
