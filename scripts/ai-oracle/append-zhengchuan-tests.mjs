/** task-25 收尾 3c：追加「正传五校包装模型 + zhengchuan 真落键」测试。 */
import { readFileSync, writeFileSync } from "node:fs";

const url = new URL("../../web/tests/ai-snapshot-shusuan-b.test.ts", import.meta.url);
let text = readFileSync(url, "utf8");

const anchor = 'import { buildShuSuanSnapshotModels, ShuSuanBoard } from "../src/renderers/ShuSuanBoard";';
if (!text.includes("shaoziModelFromNative")) {
  text = text.replace(
    anchor,
    `${anchor}
import {
  shaoziModelFromNative,
  dadingModelFromNative,
  liuqinModelFromNative,
} from "../src/ai/original/shusuan/adapters-b";
import {
  registerShuSuanSchoolModel,
  __resetShuSuanSchoolModels,
} from "../src/renderers/shusuan/snapshotModels";`,
  );
  // beforeEach 里清登记处
  text = text.replace(
    "  __resetTechniqueSnapshots();\n  __resetAiSnapshots();",
    "  __resetTechniqueSnapshots();\n  __resetAiSnapshots();\n  __resetShuSuanSchoolModels();",
  );
}

const extra = `

describe("zhengchuan · 正传五校只搬形状包装模型（task-25 收尾）", () => {
  const SHAOZI_NATIVE = {
    reading: {
      xianTian: { tian: 30, di: 24, tianRem: 2, diRem: 4, tianGua: "坎", diGua: "离", groupA: true, gua: { name: "乾" } },
      tianMing: { q: 1, r: 2, num: 123 },
      diMing: { q: 3, r: 4, num: 456 },
      renMing: { gua: "坎", guaNum: 1, sound: "宫", qiNum: 2, num: 789 },
    },
    verses: {},
  };
  const SHAOZI_INPUTS = {
    pillars: ["丙午", "乙未", "庚辰", "庚辰"], gender: "男",
    fatherAge: "30", motherAge: "28", lunarMonth: "6", lunarDay: "5", isLeapMonth: "no",
  };

  it("邵子：真实原生结果 + 面板真实输入 → 包装模型（school/input/xianTian 齐备）", () => {
    const model = shaoziModelFromNative(SHAOZI_NATIVE, SHAOZI_INPUTS)!;
    expect(model.school).toBe("shaozi");
    expect(model.input.pillars).toEqual(SHAOZI_INPUTS.pillars);
    expect(model.input.lunarMonth).toBe(6);
    expect(model.input.lunarDay).toBe(5);
    expect(model.xianTian).toBe(SHAOZI_NATIVE.reading.xianTian);
  });

  it("邵子：缺 xianTian / 缺输入 / 缺农历日 → null（不补默认值）", () => {
    expect(shaoziModelFromNative(null, SHAOZI_INPUTS)).toBeNull();
    expect(shaoziModelFromNative({ reading: {} }, SHAOZI_INPUTS)).toBeNull();
    expect(shaoziModelFromNative(SHAOZI_NATIVE, null)).toBeNull();
    expect(shaoziModelFromNative(SHAOZI_NATIVE, { ...SHAOZI_INPUTS, lunarDay: "" })).toBeNull();
    expect(shaoziModelFromNative(SHAOZI_NATIVE, { ...SHAOZI_INPUTS, pillars: ["丙午"] })).toBeNull();
  });

  it("大定：NativeYear{derived,birthPillars,yearChain} → 包装模型；缺三运/虚岁 → null", () => {
    const native = {
      derived: { year: 2026, age: 1, dayun: "丁酉", xiaoyun: "丙子", suijun: "丙午" },
      birthPillars: ["丙午", "乙未", "庚辰", "庚辰"],
      yearChain: { items: [{ gz: "丙午", gan: "丙", zhi: "午", nayin: "天河水", ben: 1, ce: 2 }], steps: [{ label: "a", detail: "b", value: 1 }] },
    };
    const model = dadingModelFromNative(native)!;
    expect(model.school).toBe("dading");
    expect(model.input.dayun).toBe("丁酉");
    expect(model.year.items).toBe(native.yearChain.items);
    expect(dadingModelFromNative({ ...native, derived: { year: 2026, age: 1 } })).toBeNull();
    expect(dadingModelFromNative({ ...native, yearChain: { items: [] } })).toBeNull();
    expect(dadingModelFromNative(null)).toBeNull();
  });

  it("六亲：原生缺 lunarDay/gender → null；补真实 supplement 后 → 包装模型", () => {
    const native = {
      birthPillars: ["丙午", "乙未", "庚辰", "庚辰"], lunarMonth: 6, isLeapMonth: false,
      shengxiao: { steps: [], items: { spouse: { gong: "夫妻", gz: "丙午", dun: {} }, parent: { gong: "父母", gz: "乙未", dun: {} } } },
    };
    expect(liuqinModelFromNative(native)).toBeNull();
    const model = liuqinModelFromNative(native, { lunarDay: 5, gender: 1 })!;
    expect(model.school).toBe("liuqin");
    expect(model.input.lunarDay).toBe(5);
  });

  it("面板级：登记合格包装模型后，ShuSuanBoard 真正落库 zhengchuan（原版段头 + 真实四柱）", () => {
    registerShuSuanSchoolModel("shaozi", shaoziModelFromNative(SHAOZI_NATIVE, SHAOZI_INPUTS));
    const view = render(React.createElement(ShuSuanBoard, {
      chart: { kind: "shusuan", params: { date: "2026-07-18", time: "08:20:00" }, result: {} } as any,
    } as any));
    const record = loadTechniqueSnapshot("zhengchuan");
    expect(record).toBeTruthy();
    expect(record!.content).toContain("[起盘信息]");
    expect(record!.content).toContain("[五基础数据]");
    expect(record!.content).toContain(SHAOZI_INPUTS.pillars.join(" "));
    expect(record!.meta?.school).toBe("shaozi");
    expect(record!.content).not.toMatch(/undefined/);
    view.unmount();
    // 卸载后登记注销；键值按设计留存（AI 可读旧结果）
    expect(readShuSuanSchoolModels().shaozi).toBeUndefined();
  });

  it("无合格模型时 zhengchuan 不写（登记 null 也注销）", () => {
    registerShuSuanSchoolModel("shaozi", null);
    render(React.createElement(ShuSuanBoard, {
      chart: { kind: "shusuan", params: {}, result: {} } as any,
    } as any));
    expect(loadTechniqueSnapshot("zhengchuan")).toBeNull();
  });
});
`;

if (!text.includes("正传五校只搬形状包装模型")) {
  text = `${text.trimEnd()}\n${extra}`;
}
// 需要 readShuSuanSchoolModels
if (!text.includes("readShuSuanSchoolModels")) {
  text = text.replace(
    "import {\n  registerShuSuanSchoolModel,\n  __resetShuSuanSchoolModels,\n} from \"../src/renderers/shusuan/snapshotModels\";",
    "import {\n  registerShuSuanSchoolModel,\n  readShuSuanSchoolModels,\n  __resetShuSuanSchoolModels,\n} from \"../src/renderers/shusuan/snapshotModels\";",
  );
}

writeFileSync(url, text);
console.log("appended; has mappers:", text.includes("shaoziModelFromNative"), "has read:", text.includes("readShuSuanSchoolModels"));
