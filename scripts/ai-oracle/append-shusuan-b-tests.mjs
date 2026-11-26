/**
 * task-25 收尾：给 ai-snapshot-shusuan-b.test.ts 追加 canping / heluo / zhengchuan 三键用例。
 * 数据源全部为仓库内真实 oracle（原生模型 / 原生响应），不手造数值。
 */
import { readFileSync, writeFileSync } from "node:fs";

const url = new URL("../../web/tests/ai-snapshot-shusuan-b.test.ts", import.meta.url);
let text = readFileSync(url, "utf8");

const importsAnchor = 'import { SHUSUAN_B_KEYS, SHUSUAN_B_KEY_MAP, SHUSUAN_B_WIRED_KEYS } from "../src/ai/original/shusuan/keys";';
const newImports = `${importsAnchor}
import {
  canpingModelFromNative,
  canpingSnapshotFromNative,
  heluoModelFromNative,
  heluoSnapshotFromNative,
  zhengchuanModelFromSchools,
  zhengchuanSnapshotFromSchools,
  saveShusuanBSnapshot,
} from "../src/ai/original/shusuan/adapters-b";
import { buildShuSuanSnapshotModels, ShuSuanBoard } from "../src/renderers/ShuSuanBoard";
import canpingOracle from "../src-tauri/test-data/shusuan-canping-source-oracle.json";
import heluoOracle from "./fixtures/heluo-native-period-original-ui.json";`;

if (!text.includes("canpingModelFromNative")) {
  text = text.replace(importsAnchor, newImports);
}

const cases = `

/* ─────────────── canping / heluo / zhengchuan（task-25 续做） ─────────────── */

describe("canping · native→原版模型适配层 + 落库", () => {
  const fixture = (canpingOracle as any).cases[4];
  const nativeModel = () => ({ ...fixture.expected, nativePillars: { ...fixture.request, year: fixture.request.yearGz } });

  it("真实 oracle 原生模型 → 适配层保留原版字段 → 原版 builder 出 [起盘]/[本命]/[大运·歲運]", () => {
    const model = canpingModelFromNative(nativeModel())!;
    expect(model).toBeTruthy();
    expect(model.element).toBe(fixture.expected.element);
    expect(model.partName).toBe(fixture.expected.partName);
    expect(model.benming.verses.numShun).toBe(fixture.expected.benming.verses.numShun);
    const text = canpingSnapshotFromNative(nativeModel())!;
    expect(text).toContain("[起盘]");
    expect(text).toContain("[本命]");
    expect(text).toContain("[大运·歲運]");
    expect(text).toContain(fixture.expected.partName);
    expect(text).not.toMatch(/undefined|NaN/);
  });

  it("模型不齐（缺本命顺逆辞 / 缺大运 / 缺起运岁）→ 适配层返回 null（不写键）", () => {
    const base = nativeModel();
    expect(canpingModelFromNative(null)).toBeNull();
    expect(canpingSnapshotFromNative({ ...base, benming: {} })).toBeNull();
    expect(canpingSnapshotFromNative({ ...base, dayun: undefined })).toBeNull();
    expect(canpingSnapshotFromNative({ ...base, qiyunAge: undefined })).toBeNull();
  });

  it("面板级：ShuSuanBoard 渲染真实参评盘 → 落库 canping（正文含原版段头）", () => {
    const rendered = render(React.createElement(ShuSuanBoard, {
      chart: {
        kind: "canping",
        params: { date: fixture.request.date || "2003-11-28", time: fixture.request.time || "16:30:25" },
        result: { ...fixture.expected, nativePillars: { ...fixture.request, year: fixture.request.yearGz } },
      } as any,
    } as any));
    const record = loadTechniqueSnapshot("canping");
    expect(record).toBeTruthy();
    expect(record!.content).toContain("[起盘]");
    expect(record!.meta?.tab).toBe("canping");
    rendered.unmount();
  });
});

describe("heluo · native→原版 chart/jg/dy 适配层 + 落库", () => {
  const snap = (heluoOracle as any).snapshots[0];
  const nativeResult = snap.response.Result;
  const request = snap.request;

  it("真实 oracle 原生响应 → chart=reading / dy=daYun → 原版 builder 出 [起命]/先天卦/后天卦", () => {
    const model = heluoModelFromNative(nativeResult, request)!;
    expect(model).toBeTruthy();
    expect(model.chart.xian && model.chart.xian.name).toBe(nativeResult.reading.xian.name);
    expect(model.chart.tian).toBe(nativeResult.reading.tian);
    const text = heluoSnapshotFromNative(nativeResult, request)!;
    expect(text).toContain("[起命]");
    expect(text).toContain("先天卦：");
    expect(text).toContain("后天卦：");
    expect(text).toContain("元堂");
    expect(text).not.toMatch(/undefined/);
  });

  it("缺先天/后天卦或天地数 → 适配层 null（不写键）", () => {
    expect(heluoModelFromNative(null)).toBeNull();
    expect(heluoSnapshotFromNative({ reading: { tian: 1, di: 2 } })).toBeNull();
    expect(heluoSnapshotFromNative({ reading: { xian: {}, hou: {}, tian: 1 } })).toBeNull();
  });

  it("saveShusuanBSnapshot 空文本不写、非空写入", () => {
    expect(saveShusuanBSnapshot("heluo", "   ")).toBeNull();
    expect(loadTechniqueSnapshot("heluo")).toBeNull();
    const rec = saveShusuanBSnapshot("heluo", "[起命]\\n真实正文");
    expect(rec?.content).toContain("[起命]");
  });
});

describe("zhengchuan · 公共层只读汇总出口（ShuSuanBoard.buildShuSuanSnapshotModels）", () => {
  const fixture = (canpingOracle as any).cases[4];
  const nativeModel = { ...fixture.expected, nativePillars: { ...fixture.request, year: fixture.request.yearGz } };

  it("汇总出口：canping 模型可汇总；无合格正传模型时 zhengchuan=null（不写键）", () => {
    const summary = buildShuSuanSnapshotModels({ canping: nativeModel, schools: null });
    expect(summary.canping).toBeTruthy();
    expect(summary.zhengchuan).toBeNull();
    expect(zhengchuanSnapshotFromSchools(summary.zhengchuan ? { tieban: summary.zhengchuan } : null)).toBeNull();
    expect(loadTechniqueSnapshot("zhengchuan")).toBeNull();
  });

  it("不合格模型（缺 input.pillars / 缺 benming）→ 一律不认", () => {
    expect(zhengchuanModelFromSchools(null)).toBeNull();
    expect(zhengchuanModelFromSchools({ tieban: { school: "tieban" } })).toBeNull();
    expect(zhengchuanModelFromSchools({ tieban: { school: "tieban", input: { pillars: [] }, benming: {} } })).toBeNull();
    expect(zhengchuanModelFromSchools({ tieban: { school: "tieban", input: { pillars: ["丙午"] }, benming: null } })).toBeNull();
  });

  it("合格模型（真实四柱 + benming 结构）→ 原版分派出 [起盘信息]（含真实四柱）", () => {
    const p = fixture.request;
    const model = {
      school: "tieban",
      input: { pillars: [p.yearGz, p.monthBranch, p.dayBranch, p.hourBranch], gender: "男", lunarMonth: 1, lunarDay: 1, isLeapMonth: false, askGz: p.hourBranch },
      benming: { steps: [], items: {} },
    };
    expect(zhengchuanModelFromSchools({ tieban: model })).toBeTruthy();
    const text = zhengchuanSnapshotFromSchools({ tieban: model })!;
    expect(text).toContain("[起盘信息]");
    expect(text).toContain(p.yearGz);
  });
});
`;

if (!text.includes("canping · native→原版模型适配层")) {
  text = `${text.trimEnd()}\n${cases}`;
}

writeFileSync(url, text);
console.log("appended cases; imports:", text.includes("canpingModelFromNative"));
