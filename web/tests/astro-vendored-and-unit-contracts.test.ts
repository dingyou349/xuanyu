import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { sha256, undoNormalizations, bodyOf } from "./helpers/vendoredSourceParity";
import { restoreHistoricalSource } from "./helpers/restoreHistoricalSource";
import { restoreProjectDisplaySource } from "./helpers/restoreProjectDisplaySource";
import { restoreV3161Source } from "./helpers/restoreV3161Source";
import classicalOracle from "./fixtures/astro-classical-original-source-oracle.json";
import v314Source from "./fixtures/astro-classical-v314-source.json";
import uiSharingSource from "./fixtures/ui-sharing-source-adaptations.json";
import egyptOracle from "./fixtures/astro-egypt-original-source-oracle.json";
import migrations from "./fixtures/eastern-v3132-source-updates.json";
import monomoiriaOracle from "./fixtures/monomoiria-triplicity-oracle.json";
import { monomoiriaTriplicityLord } from "../src/renderers/deck/astroDeckConstants";
import { shiftAstroCivilTime } from "../src/renderers/astroSettings/astroCivilStep";

type Op = { op: "sub"; from: string; to: string; count: number } | { op: "insertBefore"; anchor: string; text: string; count: number };

async function assertVendoredHeader(root: string, files: Record<string, any>, headerBegin: string) {
  for (const [name, entry] of Object.entries(files)) {
    expect(entry.source, `${name} fixture 必须记录原版路径`).toBeTruthy();
    expect(entry.originalSha256, `${name} fixture 必须记录原版 sha256`).toMatch(/^[0-9a-f]{64}$/);
    if (entry.kind === "json") continue;
    const text = (await readFile(path.join(root, name))).toString("utf8");
    expect(text.startsWith(headerBegin), `${name} 必须带来源头`).toBe(true);
    expect(text.includes(entry.source), `${name} 头部必须记录原版路径`).toBe(true);
    expect(text.includes(entry.originalSha256), `${name} 头部必须记录原版 sha256`).toBe(true);
  }
}

describe("古典页 vendored 文件 · 原版 sha256 逐文件核对", () => {
  const META = classicalOracle.meta as any;
  const FILES = { ...META.files, ...v314Source.files, ...uiSharingSource.files } as Record<string, any>;
  const SHIMS = (META.shims || {}) as Record<string, any>;
  const ROOT = path.resolve(process.cwd(), "src/renderers/astroClassical");

  it("每个 vendored 文件去除来源头、逆向声明变更后与原版字节一致", async () => {
    const names = Object.keys(FILES).sort();
    expect(names.length).toBeGreaterThanOrEqual(20);
    for (const name of names) {
      const entry = FILES[name];
      const bytes = restoreV3161Source(await readFile(path.join(ROOT, name)), path.join(ROOT, name));
      expect(sha256(bytes), `${name} 落盘 sha256 与 fixture 不符`).toBe(entry.vendoredSha256);
      if (entry.kind === "json") {
        expect((entry.normalizations || []).length, `${name} JSON 不容许归一化`).toBe(0);
        expect(sha256(bytes), `${name} 必须与原版逐字节一致`).toBe(entry.originalSha256);
        continue;
      }
      const body = bodyOf(bytes.toString("utf8"), entry.bodyMark || META.bodyMark, name);
      const original = undoNormalizations(body, entry.normalizations as Op[], name);
      expect(sha256(Buffer.from(original, "utf8")), `${name} 正文还原后必须与原版逐字节一致`).toBe(entry.originalSha256);
      if (entry.sourceGitBlob) {
        const raw = Buffer.from(original, "utf8");
        const blob = createHash("sha1").update(`blob ${raw.length}`).update(Buffer.from([0])).update(raw).digest("hex");
        expect(raw.length, `${name} 原版字节数`).toBe(entry.originalBytes);
        expect(blob, `${name} 原版 Git blob`).toBe(entry.sourceGitBlob);
      }
    }
  });

  it("每个 vendored 文件头部记录原版路径与原版 sha256", () => assertVendoredHeader(ROOT, FILES, META.headerBegin));

  it("无 antd 依赖的移动端降级实现单独登记，不被冒充为原版逐字副本", async () => {
    for (const [name, entry] of Object.entries(SHIMS)) {
      const bytes = restoreV3161Source(await readFile(path.join(ROOT, name)), path.join(ROOT, name));
      expect(sha256(bytes), `${name} shim sha256 与 fixture 不符`).toBe(entry.sha256);
      expect(bytes.toString("utf8").includes("mobile"), `${name} 必须自证为移动端实现`).toBe(true);
    }
  });

  it("目录内所有非 .ts/.tsx 文件都已在 fixture 登记（无匿名副本）", async () => {
    const listed = (await readdir(ROOT)).filter((f) => !f.endsWith(".ts") && !f.endsWith(".tsx"));
    expect(listed.sort()).toEqual([...Object.keys(FILES), ...Object.keys(SHIMS)].sort());
  });
});

describe("埃及页 vendored 文件 · 原版 sha256 逐文件核对", () => {
  const META = egyptOracle.meta as any;
  const FILES = META.files as Record<string, any>;
  const ROOT = path.resolve(process.cwd(), "src/renderers/astroEgypt");

  it("每个 vendored 文件去除来源头、逆向声明变更后与原版字节一致", async () => {
    const names = Object.keys(FILES).sort();
    expect(names.length).toBeGreaterThanOrEqual(4);
    for (const name of names) {
      const entry = FILES[name];
      const bytes = restoreProjectDisplaySource(await readFile(path.join(ROOT, name)), path.join(ROOT, name));
      const historical = name === "egyptianData.js"
        ? restoreHistoricalSource(bytes, migrations.files["web/src/renderers/astroEgypt/egyptianData.js"], name)
        : bytes.toString("utf8");
      expect(sha256(historical), `${name} 历史副本 sha256 与 fixture 不符`).toBe(entry.vendoredSha256);
      const body = bodyOf(historical, META.bodyMark, name);
      const original = undoNormalizations(body, entry.normalizations as Array<{ op: "sub"; from: string; to: string; count: number }>, name, false);
      expect(sha256(Buffer.from(original, "utf8")), `${name} 正文还原后必须与原版逐字节一致`).toBe(entry.originalSha256);
    }
  });

  it("每个 vendored 文件头部记录原版路径与原版 sha256", () => assertVendoredHeader(ROOT, FILES, META.headerBegin));

  it("复用的既有随包件（众神/恒星表）与冻结的原版 sha256 一致，未私改", async () => {
    const gods = await readFile(path.resolve(process.cwd(), "src/platform/zeri/egyptianGods.js"));
    const electionStars = await readFile(path.resolve(process.cwd(), "src/platform/election/fixedStars.js"), "utf8");
    expect(electionStars.replace(/\r\n/g, "\n")).toBe('export * from "../horary/fixedStars.js";\nexport { default } from "../horary/fixedStars.js";\n');
    const fixedStars = await readFile(path.resolve(process.cwd(), "src/platform/horary/fixedStars.js"));
    expect(gods.toString("utf8")).toContain("972933d87fdb44f017de748161c833597631024546c7575d1f32cf237b5ea76e");
    expect(fixedStars.toString("utf8")).toContain("6b19190d0f75be168c09dfd0bd6fcc7ceb7f8275b99e09c76ee0f45ec16ce165");
  });

  it("目录内所有非 .ts/.tsx 文件都已在 fixture 登记（无匿名副本）", async () => {
    const listed = (await readdir(ROOT)).filter((f) => !f.endsWith(".ts") && !f.endsWith(".tsx"));
    expect(listed.sort()).toEqual(Object.keys(FILES).sort());
  });
});

describe("单度主星三分序 · 原版逐字金标", () => {
  it("全量 7224 例与原版输出逐例相等", () => {
    const mismatches: string[] = [];
    for (const c of monomoiriaOracle.cases) {
      const got = monomoiriaTriplicityLord(c.lon, c.isDiurnal);
      if (got !== c.lord) mismatches.push(`lon=${c.lon} diurnal=${c.isDiurnal}: 期望 ${c.lord} 实得 ${got}`);
    }
    expect(mismatches.slice(0, 10)).toEqual([]);
  });

  it("原版样例锚点：白羊 0° 昼=太阳；白羊 5° 昼=金星；天秤 20.5° 昼=土星", () => {
    expect(monomoiriaTriplicityLord(0, true)).toBe("Sun");
    expect(monomoiriaTriplicityLord(5, true)).toBe("Venus");
    expect(monomoiriaTriplicityLord(200.5, true)).toBe("Saturn");
  });
});

describe("占星输入时间 微调不丢失0点、不误入1900年代或宿主时区", () => {
  it("公元1-99年准确推进，1年不是1901年", () => {
    expect(shiftAstroCivilTime("0009-01-01", "00:00:00", "1d", -1)).toEqual({ date: "0008-12-31", time: "00:00:00" });
    expect(shiftAstroCivilTime("0099-12-31", "23:59:59", "1m", 1)).toEqual({ date: "0100-01-01", time: "00:00:59" });
    expect(shiftAstroCivilTime("0001-12-31", "00:00:00", "1y", 1)).toEqual({ date: "0002-12-31", time: "00:00:00" });
  });

  it("午夜无静默替换为18:35:25，分钟零、秒零准确", () => {
    expect(shiftAstroCivilTime("2024-10-14", "00:00:00", "10m", -1)).toEqual({ date: "2024-10-13", time: "23:50:00" });
    expect(shiftAstroCivilTime("2024-10-14", "00:00:00", "5m", 1)).toEqual({ date: "2024-10-14", time: "00:05:00" });
  });

  it("公历闰年/月底切换自然截断，年月不会溢入3月", () => {
    expect(shiftAstroCivilTime("2024-01-31", "12:00:00", "1mo", 1)).toEqual({ date: "2024-02-29", time: "12:00:00" });
    expect(shiftAstroCivilTime("2023-01-31", "12:00:00", "1mo", 1)).toEqual({ date: "2023-02-28", time: "12:00:00" });
    expect(shiftAstroCivilTime("2000-02-29", "11:10:20", "1y", 1)).toEqual({ date: "2001-02-28", time: "11:10:20" });
    expect(shiftAstroCivilTime("1700-02-28", "00:00:00", "1d", 1)).toEqual({ date: "1700-03-01", time: "00:00:00" });
  });

  it("输入非法日期拒绝而不是让JS静默归一化", () => {
    for (const [d, t] of [["2025-02-29", "00:00:00"], ["2024-01-01", "24:00:00"], ["2024-13-01", "08:00:00"], ["0000-01-01", "00:00:00"], ["2024-01-01", "08:60:00"]]) {
      expect(() => shiftAstroCivilTime(d, t, "1m", 1)).toThrow();
    }
  });

  it("公历时间变化不会由宿主 DST 跳变改写民用时刻", () => {
    expect(shiftAstroCivilTime("2026-03-08", "01:59:59", "1m", 1)).toEqual({ date: "2026-03-08", time: "02:00:59" });
    expect(shiftAstroCivilTime("2026-11-01", "01:30:00", "1h", 1)).toEqual({ date: "2026-11-01", time: "02:30:00" });
  });
});
