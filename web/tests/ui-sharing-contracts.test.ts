import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it, vi } from "vitest";
// @ts-expect-error The maintenance CLI is a local ESM module.
import { auditUiSharing, collectUiCandidates, candidateDelta } from "../../scripts/audit/check-ui-sharing.mjs";

describe("共享 UI 增量检查", () => {
  it("保留已有例外，报告新增的 unstyled 和通用外观字面量", () => {
    const old = collectUiCandidates("view.tsx", 'const x = <Input unstyled />');
    const next = collectUiCandidates("view.tsx", 'const x = <Input unstyled />; const y = <Input unstyled style={{borderRadius:6}} />');
    const delta = candidateDelta(old, next);
    expect(delta.map((item: {kind:string}) => item.kind).sort()).toEqual(["appearance", "unstyled"]);
    expect(candidateDelta(old, collectUiCandidates("view.tsx", '\n const x = <Input   unstyled />'))).toEqual([]);
    expect(collectUiCandidates("view.tsx", 'const x = <Input unstyled={false} style={{color:"var(--xy-text)"}} />')).toEqual([]);
  });
  it("注册断点和有边界的旧控件规则可用，新增裸规则及未登记断点需复核", () => {
    expect(collectUiCandidates("view.css", 'input:where(:not([data-slot])) {color:var(--xy-text)} @media(max-width:767px){}')).toEqual([]);
    expect(collectUiCandidates("view.css", 'input {color:red} @media(max-width:713px){}').map((item: {kind:string}) => item.kind).sort()).toEqual(["breakpoint", "global-control"]);
  });
  it("新增独立浮层的定位和数字层级进入复核范围", () => {
    expect(collectUiCandidates("view.css", '.tip {position:fixed;z-index:9999}').map((item: {kind:string}) => item.kind).sort()).toEqual(["floating-layer", "floating-position"]);
    expect(collectUiCandidates("view.tsx", 'createPortal(<div>说明</div>, document.body)').map((item: {kind:string}) => item.kind)).toEqual(["floating-position"]);
  });

  it("禁止在 TSX 中新增内联 <style> 标签，并对超限 CSS Module 触发体积门禁", () => {
    expect(collectUiCandidates("view.tsx", 'export const x = <section><style>{".a{color:red}"}</style></section>')
      .map((item: { kind: string }) => item.kind)).toEqual(["inline-style-tag"]);
    const hugeModule = Array.from({ length: 1005 }, (_, i) => `.c${i} { display: block; }`).join("\n");
    expect(collectUiCandidates("Board.module.css", hugeModule)
      .map((item: { kind: string }) => item.kind)).toEqual(["css-module-budget"]);
    expect(collectUiCandidates("Board.module.css", ".board { display: grid; }")).toEqual([]);
  });

  it("共享组件和跨端协议应沿公共接口取用能力", () => {
    const input = 'import { Wheel } from "@/renderers/Chart"; export type { Draft } from "../../pages/chart/Draft"; const panel = import("../../direction/Panel");';
    expect(collectUiCandidates("web/src/components/shared/View.tsx", input)
      .map((item: { kind: string }) => item.kind)).toEqual(["shared-dependency", "shared-dependency", "shared-dependency"]);
    expect(collectUiCandidates("web/src/renderers/Chart.tsx", 'import { Card } from "@/components/ui/card";')).toEqual([]);
    expect(collectUiCandidates("web/src/components/workbench/Pane.tsx", 'import { Card } from "../ui/card";')).toEqual([]);
    expect(collectUiCandidates("shared/techniques/contract.ts", 'export * from "../../backend/cloud-go/internal/runtime";')[0]?.kind)
      .toBe("shared-dependency");
  });

  it("暂存审计按 Git 中的内容工作，能区分暂存、未暂存和删除", () => {
    const repo = mkdtempSync(join(tmpdir(), "xuanyu-sharing-index-"));
    const git = (...args: string[]) => execFileSync("git", ["-c", "core.hooksPath=.git/hooks", ...args], { cwd: repo, stdio: "pipe" });
    const write = (file: string, content: string) => {
      const absolute = join(repo, file);
      mkdirSync(dirname(absolute), { recursive: true });
      writeFileSync(absolute, content);
    };
    const source = "web/src/views/测试 空格.tsx";
    try {
      // Tests can run inside a real pre-commit hook, where Git sets its own index.
      const localEnv = git("rev-parse", "--local-env-vars").toString().trim().split(/\r?\n/);
      for (const name of localEnv) {
        if (process.env[name] !== undefined) vi.stubEnv(name, undefined);
      }
      git("init", "--quiet", "--template=");
      write("shared/design/breakpoints.json", JSON.stringify({
        shellDesktop: "(min-width:1024px)", shellCompact: "(max-width:1023px)",
        workbenchPhone: "(max-width:767px)", smallTools: "(max-width:767px)", techniqueTabs: "(max-width:767px)",
      }));
      write("web/src/styles/v2/shell.css", "@media(min-width:1024px){} @media(max-width:1023px){}");
      for (const file of ["web/src/styles/v2/components.css", "web/src/tools/small-tools-dialog.css", "web/src/components/workbench/technique-rail.css"]) {
        write(file, "@media(max-width:767px){}");
      }
      write("scripts/audit/ui-sharing-baseline.json", '{"counts":{}}');
      write(source, "export const view = <Card />;");
      git("add", "--", ".");
      git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "base");
      write(source, 'export const view = <Card unstyled />;');
      expect(auditUiSharing({ repoRoot: repo, staged: true })).toMatchObject({ checked: false, added: [] });
      git("add", "--", source);
      write(source, "export const view = <Card />;");
      write("scripts/audit/ui-sharing-baseline.json", "unstaged baseline");
      write("shared/design/breakpoints.json", "unstaged breakpoints");
      const checked = auditUiSharing({ repoRoot: repo, staged: true });
      expect(checked).toMatchObject({ checked: true, files: 1, added: [{ file: source, kind: "unstyled" }] });
      git("rm", "-f", "--", source);
      expect(auditUiSharing({ repoRoot: repo, staged: true })).toMatchObject({ files: 0, added: [] });
    } finally {
      vi.unstubAllEnvs();
      rmSync(repo, { recursive: true, force: true });
    }
  });
});
