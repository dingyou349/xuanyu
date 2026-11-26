/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it } from "vitest";
import { HELP_DOC_BY_KEY, HELP_UNMAPPED_KINDS, getHelpDoc, getHelpTitle } from "../src/renderers/help/helpRegistry";
import { HELP_PAGE_KEYS, resolveHelpKey } from "../src/renderers/help/helpKeys";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";
import { contractKinds } from "./helpers/contractCatalog";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import oracle from "./fixtures/help-books-v314.json";
import provenance from "./fixtures/help-port-v314-source.json";

describe("help-coverage", () => {
/**
 * 帮助手册覆盖率：契约 40 kind 必须全覆盖，且「漏登记集合」必须等于登记的白名单。
 * 空白名单是目标值；未来契约新增 kind 而手册没跟上时，这里先红，不会静默空态。
 */
describe("help coverage — 契约 kind 全覆盖", () => {
  const contract = contractKinds();

  it("reads the 40-kind contract catalog from rust", () => {
    expect(contract).toHaveLength(40);
  });

  it("registers a manual for every contract kind", () => {
    const uncovered = contract.filter((kind) => getHelpDoc(kind) === null);
    expect(uncovered).toEqual([...HELP_UNMAPPED_KINDS]);
    expect(HELP_UNMAPPED_KINDS).toEqual([]);
  });

  it("never silently returns null for a contract kind (explicit failure mode stays for unknown keys)", () => {
    for (const kind of contract) {
      expect(getHelpDoc(kind), `契约 kind ${kind} 缺手册`).not.toBeNull();
      expect(getHelpTitle(kind)).not.toBe("");
    }
    expect(getHelpDoc("not-a-real-kind")).toBeNull();
    expect(getHelpDoc(undefined)).toBeNull();
  });

  it("covers every menu-reachable kind (menu.kind ∪ subtab.kind)", () => {
    const kinds = new Set<string>();
    for (const menu of TECHNIQUE_MENU) {
      if (menu.kind) kinds.add(menu.kind);
      for (const tab of menu.subtabs ?? []) if (tab.kind) kinds.add(tab.kind);
    }
    const missing = [...kinds].filter((kind) => getHelpDoc(kind) === null).sort();
    expect(missing).toEqual([]);
  });

  it("gives Chinese titles to kinds that have no TECHNIQUE_METADATA entry", () => {
    for (const kind of ["guice", "xiaoliuren", "feigong"]) {
      const title = getHelpTitle(kind);
      expect(title).not.toBe(kind);
      expect(title).toMatch(/[\u4e00-\u9fa5]/);
    }
  });
});

describe("help key resolution — 页面键优先于残留 kind", () => {
  it("uses the page key on AI / 数据库 / 玄学史 pages", () => {
    expect(HELP_PAGE_KEYS).toEqual(["ai", "astrodata", "xuanshi"]);
    expect(resolveHelpKey("ai", "astrology")).toBe("ai");
    expect(resolveHelpKey("astrodata", "bazi")).toBe("astrodata");
    expect(resolveHelpKey("xuanshi", "ziwei")).toBe("xuanshi");
  });

  it("falls back to the technique kind on every other page", () => {
    expect(resolveHelpKey("chart", "bazi")).toBe("bazi");
    expect(resolveHelpKey("home", null)).toBe("");
    expect(resolveHelpKey(undefined, "jinkou")).toBe("jinkou");
  });

  it("keeps page keys registered in the manual registry", () => {
    for (const key of HELP_PAGE_KEYS) expect(HELP_DOC_BY_KEY[key]).toBeTruthy();
  });
});
});

describe("help-source-v314", () => {
const repo=path.resolve(__dirname,'../..');
const sha=(text:string)=>createHash('sha256').update(text,'utf8').digest('hex');
const lines=(text:string)=>text.match(/[^\n]*\n|[^\n]+$/g)??[];

describe('reversible v3.14 help-source provenance',()=>{
  it('covers every independently recorded book and the two split direction sources',()=>{
    const entries=Object.values(provenance.files);
    for(const doc of oracle.documents){const source=entries.find(item=>item.source===doc.source);expect(source?.originalSha256,doc.name).toBe(doc.sha256);}
    expect(Object.keys(provenance.files)).toContain('web/src/renderers/help/direction/chaptersDirectional.tsx');
    expect(Object.keys(provenance.files)).toContain('web/src/renderers/help/direction/chaptersTimelord.tsx');
  });
  it.each(Object.entries(provenance.files))('%s restores the exact original reference bytes',(file,metadata)=>{
    const ported=fs.readFileSync(path.join(repo,file),'utf8').replace(/\r\n/g,'\n');
    expect(sha(ported)).toBe(metadata.normalizedPortedSha256);
    const restored=lines(ported);
    for(const edit of [...metadata.edits].reverse()){
      const count=lines(edit.to).length;
      expect(restored.slice(edit.portedLine,edit.portedLine+count).join(''),`${file}:${edit.portedLine}`).toBe(edit.to);
      restored.splice(edit.portedLine,count,...lines(edit.from));
    }
    const original=restored.join('');
    expect(sha(metadata.originalLineEndings==='crlf'?original.replace(/\n/g,'\r\n'):original)).toBe(metadata.originalSha256);
  });
});
});
