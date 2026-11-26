#!/usr/bin/env node
// Layout sweep: runs ui-probe.mjs over routes × viewports and aggregates defects.
// Usage:
//   node scripts/audit/sweep.mjs --base http://127.0.0.1:5173 --out .artifacts/audit-2026-10-18/sweep.json
//   node scripts/audit/sweep.mjs --routes "#chart/input,#techniques" --widths 390

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const key = argv[i];
    const next = argv[i + 1];
    if (key.startsWith("--")) {
      const name = key.slice(2);
      if (next === undefined || next.startsWith("--")) out[name] = true;
      else { out[name] = next; i++; }
    }
  }
  return out;
}

const args = parseArgs(process.argv);
const base = String(args.base || "http://127.0.0.1:5173");
const outPath = path.resolve(String(args.out || ".artifacts/audit-2026-10-18/sweep.json"));
const shotDir = path.join(path.dirname(outPath), "sweep");
mkdirSync(shotDir, { recursive: true });

const routes = String(args.routes || [
  "#chart/input",
  "#techniques",
  "#direction",
  "#astrodata",
  "#xuanshi",
  "#astroreader",
  "#ai",
  "#member",
  "#profile",
  "#history",
].join(",")).split(",").filter(Boolean);

const widths = String(args.widths || "360,390,430").split(",").map(Number);
const heights = { 360: 800, 390: 844, 430: 932, 768: 1024, 1440: 900 };

const rows = [];
for (const width of widths) {
  const height = heights[width] || Math.round(width * 2.16);
  for (const route of routes) {
    const slug = `${route.replace(/[#/]/g, "_") || "root"}-${width}`;
    const shot = path.join(shotDir, `${slug}.png`);
    const probeArgs = [
      path.resolve("scripts/audit/ui-probe.mjs"),
      "--url", `${base}/${route}`,
      "--width", String(width),
      "--height", String(height),
      "--shot", shot,
      "--wait", String(args.wait || 2200),
    ];
    if (args.desktop) probeArgs.push("--desktop");
    let report = null;
    let error = null;
    try {
      const stdout = execFileSync(process.execPath, probeArgs, {
        encoding: "utf8",
        maxBuffer: 32 * 1024 * 1024,
        timeout: 180000,
      });
      report = JSON.parse(stdout);
    } catch (e) {
      error = String(e.message || e).slice(0, 400);
    }
    const realOffenders = report
      ? report.offenders.filter(
          (o) =>
            !o.scroller &&
            o.position !== "fixed" &&
            !String(o.sel).includes("liquid-glass-orb") &&
            !String(o.sel).includes("liquid-glass-ambient-stage"),
        )
      : [];
    rows.push({
      route, width, height, shot,
      error,
      overflow: report ? report.horizontalOverflow : null,
      delta: report ? report.scrollWidthDelta : null,
      // 真实越界：既不在横滑/裁切容器内，也不是装饰性 fixed 层。
      // 只看 document.scrollWidth 会被 `overflow-x: clip` 掩盖（见 MOB-01）。
      realOverflow: realOffenders.length > 0,
      realOffenderCount: realOffenders.length,
      offenders: realOffenders.slice(0, 12),
      fixedBars: report ? report.fixedBars : [],
      smallTargetCount: report ? report.smallTargetCount : null,
      smallTargets: report ? report.smallTargets.slice(0, 8) : [],
      title: report ? report.title : null,
    });
    process.stderr.write(
      `[sweep] ${width} ${route} scrollOverflow=${rows.at(-1).overflow} delta=${rows.at(-1).delta} realOverflow=${rows.at(-1).realOverflow}(${rows.at(-1).realOffenderCount})\n`,
    );
  }
}

const summary = {
  base,
  generatedAt: new Date().toISOString(),
  rows,
  defects: rows.filter((r) => r.realOverflow),
  scrollMasked: rows.filter((r) => !r.realOverflow && r.delta > 0),
};
writeFileSync(outPath, JSON.stringify(summary, null, 2), "utf8");
process.stderr.write(`[sweep] wrote ${outPath} · defects ${summary.defects.length}/${rows.length}\n`);
process.stdout.write(JSON.stringify(summary, null, 2) + "\n");
