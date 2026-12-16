import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import postcss from "postcss";

const webSrc = path.resolve(import.meta.dirname, "../src");

function readCss(relPath: string): string {
  return fs.readFileSync(path.join(webSrc, relPath), "utf8");
}

function collectCssFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...collectCssFiles(full));
    else if (entry.name.endsWith(".css")) files.push(full);
  }
  return files;
}

describe("#30 touch hygiene CSS & boot gates", () => {
  it("guards all :hover rules inside @media (hover: hover) and (pointer: fine) without shared focus selectors", () => {
    const violations: string[] = [];
    for (const file of collectCssFiles(webSrc)) {
      const root = postcss.parse(fs.readFileSync(file, "utf8"), { from: file });
      root.walkRules((rule) => {
        if (!rule.selector.includes(":hover")) return;
        const medias: string[] = [];
        let p = rule.parent;
        while (p && p.type !== "root") {
          if (p.type === "atrule" && p.name === "media") medias.push(p.params);
          p = p.parent;
        }
        const guarded = medias.some(
          (m) => m.includes("hover: hover") && m.includes("pointer: fine"),
        );
        if (!guarded) {
          violations.push(`${path.relative(webSrc, file)}:${rule.source?.start?.line ?? "?"} unprotected ${rule.selector}`);
        }
        if (rule.selectors.some((sel) => !sel.includes(":hover"))) {
          violations.push(`${path.relative(webSrc, file)}:${rule.source?.start?.line ?? "?"} shared selector ${rule.selector}`);
        }
      });
    }
    expect(violations).toEqual([]);
  });

  it("clears tap highlight globally and unifies :active press scale at 0.97 within 100-140ms", () => {
    const base = readCss("styles/v2/base.css");
    const motion = readCss("styles/v2/motion.css");
    expect(base).toMatch(/html\s*\{[\s\S]*?-webkit-tap-highlight-color:\s*transparent/);
    expect(motion).toContain("@media (prefers-reduced-motion: no-preference)");
    const pressBlocks = Array.from(
      motion.matchAll(/@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{([\s\S]*?)\n\}/g),
      (match) => match[1],
    ).join("\n");
    expect(pressBlocks.length).toBeGreaterThan(0);
    expect(pressBlocks).toMatch(/scale:\s*0\.97/);
    expect(pressBlocks).not.toMatch(/scale:\s*0\.98/);
    expect(motion).toContain(".xy-btn");
    expect(motion).toContain(".xy-tabbar-item");
    expect(motion).toMatch(/transition-duration:\s*120ms/);
  });

  it("registers a passive touchstart listener in startApplication for iOS :active", () => {
    const src = fs.readFileSync(path.join(webSrc, "startApplication.tsx"), "utf8");
    expect(src).toMatch(/document\.addEventListener\(\s*["']touchstart["'][\s\S]*passive:\s*true/);
  });

  it("keeps hover-only action controls visible under @media (hover: none)", () => {
    expect(readCss("styles/modules/direction/direction.css")).toMatch(
      /@media\s*\(hover:\s*none\)[\s\S]*\.pd-event-action[\s\S]*opacity:\s*1/,
    );
    expect(readCss("ai/ai-chat-layout.css")).toMatch(
      /@media\s*\(hover:\s*none\)[\s\S]*\.ai-user-actions[\s\S]*opacity:\s*1/,
    );
    expect(readCss("styles/modules/ai/ai.css")).toMatch(
      /@media\s*\(hover:\s*none\)[\s\S]*\.ai-mounted-pill\s+\.pill-close[\s\S]*opacity:\s*1/,
    );
    expect(readCss("styles/modules/direction/direction.css")).toMatch(
      /@media\s*\(hover:\s*none\)[\s\S]*\.pd-years-stepper[\s\S]*opacity:\s*1/,
    );
    expect(readCss("styles/modules/direction/direction.css")).toMatch(
      /@media\s*\(hover:\s*none\)[\s\S]*\.pd-rate-stepper[\s\S]*opacity:\s*1/,
    );
  });
});
