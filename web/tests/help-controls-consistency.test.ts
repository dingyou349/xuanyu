import { describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  CONTROL_PARITY,
  controlMentions,
  entriesWithVerdict,
  helpDir,
  helpFiles,
  normalizeToken,
  uiCorpus,
  uiCorpusHas,
  unregisteredMentions,
} from "./helpers/helpControlParity";

/**
 * E10 门禁：帮助文档 ↔ 真实控件一致性。
 *
 * 失败含义：有人在帮助文档里写了一个「点『X』」，而 X 在本仓界面源码（web/src 除 renderers/help + web/public）
 * 里查不到字面量，又没有在 tests/helpers/helpControlParity.ts 登记判定与证据 —— 也就是「教用户点一个不存在的按钮」。
 * 通过方式二选一：把文档改成真实标签（并登记 renamed），或在登记表里写清 absent/drift/concept 与证据。
 */
describe("help docs ↔ real controls", () => {
  const docs = helpFiles();
  const docText = docs.map((file) => fs.readFileSync(path.join(helpDir(), file), "utf8")).join("\n");
  const mentions = controlMentions();

  it("扫描面递归覆盖章节、共享部件及数百条控件指称", () => {
    expect(docs).toContain(path.join("direction","chaptersDirectional.tsx"));
    expect(docs).toContain(path.join("direction","chaptersTimelord.tsx"));
    expect(docs.length).toBeGreaterThanOrEqual(41);
    expect(mentions.length).toBeGreaterThan(500);
  });

  it("帮助里每个查不到字面量的控件指称都已登记（否则就是教用户点不存在的按钮）", () => {
    const offenders = unregisteredMentions().map(
      (mention) => `${mention.file}:${mention.line} 「${mention.token}」 → ${mention.text.slice(0, 90)}`,
    );
    expect(offenders).toEqual([]);
  });

  it("登记表本身干净：token 不重复、note 有实质内容与证据", () => {
    const seen = new Map<string, string>();
    for (const entry of CONTROL_PARITY) {
      const key = normalizeToken(entry.token);
      expect(seen.has(key), `登记表重复 token：${entry.token}（已由 ${seen.get(key)} 占用）`).toBe(false);
      seen.set(key, entry.verdict);
      expect(entry.note.length).toBeGreaterThan(15);
    }
  });

  it("renamed 项：旧 token 已从帮助文档消失，且真实标签确实存在于语料", () => {
    const corpus = uiCorpus();
    for (const entry of entriesWithVerdict("renamed")) {
      expect(docText.includes(entry.token), `旧控件名「${entry.token}」仍留在帮助文档里`).toBe(false);
      expect(entry.realLabel, `renamed 项缺少 realLabel：${entry.token}`).toBeTruthy();
      const label = entry.realLabel as string;
      expect(corpus.includes(label), `真实标签「${label}」在 UI 语料里查不到`).toBe(true);
    }
  });

  it("concept / drift / absent 项仍出现在文档里（登记表不能腐烂）", () => {
    const stale: string[] = [];
    for (const entry of CONTROL_PARITY) {
      if (entry.verdict === "renamed") continue;
      if (!docText.includes(entry.token)) stale.push(`${entry.verdict}:${entry.token}`);
    }
    expect(stale).toEqual([]);
  });

  it("absent 项自带代码证据（note 里必须给出 file:line 或明确实现缺席的文件）", () => {
    for (const entry of entriesWithVerdict("absent")) {
      expect(entry.note, `absent 项缺证据：${entry.token}`).toMatch(/\.(ts|tsx|js|jsx|html)(:\d+)?/);
    }
  });

  it("登记表的 token 必须真的不在语料里（界面已补上该控件时应删表项）", () => {
    const alreadyImplemented = CONTROL_PARITY.filter((entry) => entry.verdict !== "renamed" && uiCorpusHas(entry.token)).map(
      (entry) => entry.token,
    );
    expect(alreadyImplemented).toEqual([]);
  });

  it("已核对的控件差异必须落实为真实标签或明确的缺失说明", () => {
    expect(entriesWithVerdict("drift")).toEqual([]);
    expect(entriesWithVerdict("absent")).toEqual([]);
    expect(CONTROL_PARITY.length).toBeLessThanOrEqual(40);
  });

  it("本轮修复过的 5 个控件名不再被判为未匹配（回归锚点）", () => {
    const fixed = ["藏干版本 = 分野加权", "断命流派 · 主用流派", "自定（每年度数）", "导入为命盘", "跳至 __ / n"];
    for (const token of fixed) {
      expect(docText.includes(token), `${token} 又回来了`).toBe(false);
      expect(uiCorpusHas(token), `${token} 不应存在于语料（说明它本来就是参考端名字）`).toBe(false);
    }
  });
});
