/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { QIMEN_ARCHIVE_EXPORT_FORMAT, decodeQimenArchiveImport, encodeQimenArchiveExport } from "../src/platform/qimen/qimenArchiveCodec";

describe("qimen-options-sweep-parity", () => {
/**
 * 奇门「选项扫描」一致性门禁（离线可跑）。
 *
 * 标准（用户口径）：**所有选项下，两端算出来的结果都要一致**。
 *
 * 奇门是混合链路（参考端 `DunJiaCalc.js::isQimenLocalRoute`）：
 *   · 时家/综合 + 转盘 + 全缺省口径 → 走后端；
 *   · 年/月/日/刻/金函家、飞盘/混合、阴盘报数、七组本地专有口径任一非缺省 → 走本地引擎。
 * 本用例管**后端那半边**：金标 `tests/fixtures/qimen-options-sweep-golden.json` 由
 * `node scripts/audit/gen-qimen-options-sweep.mjs` 生成 —— 该脚本**同时**打参考端 kinqimen
 * 服务（19089）与本端 Rust（8090），逐字段比对，不一致就失败且**不落盘**。
 * 本地那半边的等价性由 `DunJiaCalc.js` 与参考端逐函数比对保证（见审计文档）。
 *
 * 🔴 禁止改金标来迁就实现：不一致就是实现要改。
 */




interface Side {
  mode: string;
  modeLabel: string;
  qijuMethod: string;
  school: string;
  selected: Record<string, unknown>;
}
interface SweepCase {
  id: string;
  request: {
    date: string;
    time: string;
    zone: string;
    latitude: number;
    longitude: number;
    options: {
      qimenMode: string;
      qijuMethod: string;
      school: string;
      after23NewDay: number;
      lateZiHourUseNextDay: number;
    };
  };
  reference: Side;
  rust: Side;
}

const golden = JSON.parse(
  readFileSync(resolve(process.cwd(), "tests/fixtures/qimen-options-sweep-golden.json"), "utf8"),
) as { schema: number; verifiedEqual: boolean; cases: SweepCase[] };

/** 逐字段展平（数组整体比较，避免下标漂移掩盖差异）。 */
const flatten = (obj: unknown, prefix = ""): Array<[string, string]> =>
  Object.entries((obj ?? {}) as Record<string, unknown>).flatMap(([k, v]) => {
    if (v && typeof v === "object" && !Array.isArray(v)) return flatten(v, `${prefix}${k}.`);
    if (Array.isArray(v)) return [[`${prefix}${k}`, JSON.stringify(v)]];
    return [[`${prefix}${k}`, v === undefined || v === null ? "" : String(v)]];
  });

describe("奇门选项扫描 · 两端后端逐字段一致", () => {
  it("金标结构完整，且标记为「生成时已逐字段校验相等」", () => {
    expect(golden.schema).toBe(1);
    expect(golden.verifiedEqual).toBe(true);
    // 扫描空间：2 时刻 × {时家,综合} × 4 起局法 × 2 日界开关 × 2 晚子时开关
    expect(golden.cases.length).toBe(64);
    for (const c of golden.cases) {
      expect(c.reference.selected, `${c.id} 参考端 selected`).toBeTruthy();
      expect(c.rust.selected, `${c.id} 本端 selected`).toBeTruthy();
    }
  });

  it("扫描覆盖两个盘家、四种起局法与两档时刻（含 23 点日界档）", () => {
    const modes = new Set(golden.cases.map((c) => c.request.options.qimenMode));
    expect([...modes].sort()).toEqual(["hour", "overall"]);
    const methods = new Set(golden.cases.map((c) => c.request.options.qijuMethod));
    expect([...methods].sort()).toEqual(["chaibu", "maoshan", "wurun", "zhirun"]);
    const times = new Set(golden.cases.map((c) => c.request.time));
    expect(times.has("12:00:00")).toBe(true);
    expect(times.has("23:30:00")).toBe(true);
    // 日界两开关四格必须都在（这正是曾经漏掉的组合）
    const combos = new Set(
      golden.cases.map((c) => `${c.request.options.after23NewDay}${c.request.options.lateZiHourUseNextDay}`),
    );
    expect([...combos].sort()).toEqual(["00", "01", "10", "11"]);
  });

  for (const c of golden.cases) {
    it(`${c.id}：两端逐字段相等`, () => {
      expect(c.rust.mode, `${c.id} mode`).toBe(c.reference.mode);
      expect(c.rust.modeLabel, `${c.id} modeLabel`).toBe(c.reference.modeLabel);
      expect(c.rust.qijuMethod, `${c.id} qijuMethod`).toBe(c.reference.qijuMethod);
      expect(c.rust.school, `${c.id} school`).toBe(c.reference.school);

      const a = Object.fromEntries(flatten(c.reference.selected));
      const b = Object.fromEntries(flatten(c.rust.selected));
      expect(Object.keys(b).sort(), `${c.id} 字段集`).toEqual(Object.keys(a).sort());
      for (const [key, want] of Object.entries(a)) {
        expect(b[key], `${c.id} · ${key}`).toBe(want);
      }
    });
  }

  it("23 点档四格日界组合的四柱逐字对上（曾漏掉 a=1,l=0 这一格）", () => {
    const at = (a: number, l: number) =>
      golden.cases.find(
        (c) =>
          c.request.time === "23:30:00" &&
          c.request.options.qimenMode === "hour" &&
          c.request.options.qijuMethod === "zhirun" &&
          c.request.options.after23NewDay === a &&
          c.request.options.lateZiHourUseNextDay === l,
      );
    // 日柱只随 after23NewDay；时干在 a 或 l 任一为真时取进位日子时干。
    // 站点是金标里的 23:30 档（2003-11-28：当日乙巳、次日丙午）。
    const cases: Array<[number, number, string, string]> = [
      [1, 1, "丙午", "戊子"],
      [1, 0, "丙午", "戊子"],
      [0, 1, "乙巳", "戊子"],
      [0, 0, "乙巳", "丙子"],
    ];
    for (const [a, l, day, hour] of cases) {
      const c = at(a, l);
      expect(c, `缺少 a=${a} l=${l} 的用例`).toBeTruthy();
      const gz = String((c as SweepCase).reference.selected["干支"] ?? "");
      expect(gz, `a=${a} l=${l} 日柱`).toContain(`${day}日`);
      expect(gz, `a=${a} l=${l} 时柱`).toContain(`${hour}時`);
    }
  });
});
});

describe("qimen-windows-archive-codec", () => {
describe("Windows 星阙原版奇门命盘/事盘/玄语案例导入导出及安全恢复",()=>{
 const winCase={
  event:"奇门占断 2025-10-10 23:30:00",caseType:"dunjia",sourceModule:"dunjia",
  cid:{value:"windows-case-a"},divTime:"2025-10-10 23:30:00",
  zone:"+08:00",lon:116.4,lat:39.9,pos:"北京",
  payload:JSON.stringify({module:"dunjia",
    options:{paiPanType:3,school:"阴盘",shuziReportNumber:"12345",chartCategory:"shi",
      timeAlg:1,daySwitch:0,lateZiHourUseNextDay:1,feiMenZhongCan:false,jiGongMode:"kun"},
    pan:{cells:[{palaceNum:1,tianGan:"伪造不可回放"}]},
    fieldSnapshot:{after23NewDay:0,lateZiHourUseNextDay:1,guaAfter23NewDay:0,timeAlg:1},faRelatedPeople:[{name:"同事"}]})
 };
 const winChart={
  cid:{value:"windows-chart-m"},birth:"2001-06-21 02:14:00",
  zone:"+08:00",lon:121.47,lat:31.23,pos:"上海",
  gender:"female",
  payload:{qimen:{version:1,
    options:{paiPanType:1,school:"混合",chartCategory:"shi",sex:"女",
      mixTian:"fei",mixXing:"zhuan",feiMenZhongCan:false,dayJiaJu:"shitian"},
    faRelatedPeople:[{name:"家人"}]}}
 };
 it("原版 Windows 事盘带 fieldSnapshot 和阴盘旧口径：应恢复参数、拒绝回放缓存盘",()=>{
  const records=decodeQimenArchiveImport({localCases:[winCase]});
  expect(records).toHaveLength(1);
  expect(records[0]).toMatchObject({
   id:"windows-case-a",sourceEngine:"legacy",originalSource:"Windows 玄语事盘",
   params:{date:"2025-10-10",time:"23:30:00",zone:"+08:00",lon:116.4,lat:39.9,
    options:{paiPanType:3,school:"转盘",qijuMethod:"shuzi",shuziReportNumber:"12345",
     chartCategory:"shi",feiMenZhongCan:false,after23NewDay:0,lateZiHourUseNextDay:1,
     guaAfter23NewDay:0,timeAlg:1},after23NewDay:0,lateZiHourUseNextDay:1,
     guaAfter23NewDay:0,timeAlg:1}});
  expect(records[0].params.faRelatedPeople).toEqual([{name:"同事"}]);
  expect(records[0].params.legacyFieldSnapshot).toEqual({after23NewDay:0,lateZiHourUseNextDay:1,guaAfter23NewDay:0,timeAlg:1});
  expect(records[0].result).toEqual({});
 });
 it("原版 Windows 命盘 payload.qimen：保存混合飞转原始口径与命局分类",()=>{
  const records=decodeQimenArchiveImport({localCharts:[winChart]});
  expect(records).toHaveLength(1);
  expect(records[0].originalSource).toBe("Windows 玄语命盘");
  expect(records[0].params).toMatchObject({
   date:"2001-06-21",time:"02:14:00",zone:"+08:00",
   options:{paiPanType:1,chartCategory:"ming",school:"混合",
    mixTian:"fei",mixXing:"zhuan",feiMenZhongCan:false}});
  expect(records[0].result).toEqual({});
 });
 it("导出-重新导入仍保留原始时区、精度及全部设置，不产生缓存重算结果",()=>{
  const input=decodeQimenArchiveImport({localCases:[winCase],localCharts:[winChart]});
  expect(input).toHaveLength(2);
  const encoded=encodeQimenArchiveExport(input);
  const root=JSON.parse(encoded);
  expect(root.format).toBe(QIMEN_ARCHIVE_EXPORT_FORMAT);
  const result=decodeQimenArchiveImport(encoded);
  expect(result.map(x=>x.params)).toEqual(input.map(x=>x.params));
  expect(result[0].result).toEqual({});
  expect(result[1].params.options.chartCategory).toBe("ming");
 });
 it("遇到未公开盘5、缺时间、非法坐标、畸形 JSON，整批严格拒绝",()=>{
  const invalid={...winCase,payload:{options:{paiPanType:5}},divTime:"2025-10-10 23:30"};
  expect(()=>decodeQimenArchiveImport({localCases:[winCase,invalid]})).toThrow("整批未导入");
  expect(()=>decodeQimenArchiveImport({localCases:[{...winCase,divTime:"bad"}]})).toThrow();
  expect(()=>decodeQimenArchiveImport({localCases:[{...winCase,lon:999}]})).toThrow();
  expect(()=>decodeQimenArchiveImport("{invalid")).toThrow();
  expect(()=>decodeQimenArchiveImport([])).toThrow();
 });
 it("绝不接收其他技法伪装成奇门历史案例",()=>{
  expect(()=>decodeQimenArchiveImport({localCases:[
   {...winCase,caseType:"bazi",sourceModule:"bazi"}
  ]})).toThrow();
 });
 it("既有金函案例 fullPan+sourceFingerprint 可导入统一案例库，但仍须重新起盘",()=>{
  const old={
   id:"jinhan-old-1",name:"书表直录",savedAt:"2025-08-20T00:00:00Z",
   params:{date:"2025-08-20",time:"11:59:00",zone:"+08:00",
    lon:116.4,lat:39.9,options:{paiPanType:6,jinhanMenPai:"book"}},
   sourceFingerprint:{dayGz:"乙未",pantype:"阴",menPai:"book"},
   snapshot:"请勿原文直接当作计算完成",fullPan:{jinhan:{dayGz:"乙未"}}
  };
  const rows=decodeQimenArchiveImport({jinhanCases:[old]});
  expect(rows).toMatchObject([{id:"jinhan-old-1",sourceEngine:"legacy",
   originalSource:"玄语旧版金函案例",params:{options:{paiPanType:6,jinhanMenPai:"book"}}}]);
  expect(rows[0].result).toEqual({});
 });
 it("既有玄语盘可以重导入，但原版输入必须有明确的公开排盘选项",()=>{
  const existing={
   id:"existing-1",name:"刻家实盘",savedAt:"2025-11-01T00:00:00.000Z",
   sourceEngine:"rust" as const,params:{date:"2025-11-01",time:"23:48",zone:"+08:00",
    lon:114.5,lat:22.7,options:{paiPanType:4,keJiaFenDun:"jieqi"}},
   result:{nativeOriginalSource:true,pan:{cells:Array.from({length:9},(_,i)=>({palaceNum:i+1}))}}
  };
  expect(decodeQimenArchiveImport(encodeQimenArchiveExport([existing]))).toMatchObject([
   {id:"existing-1",name:"刻家实盘",sourceEngine:"rust",
    params:{options:{paiPanType:4,keJiaFenDun:"jieqi"}}}
  ]);
  expect(()=>decodeQimenArchiveImport({record:{
   divTime:"2025-11-01 00:00:00",caseType:"dunjia",payload:{pan:{cells:[]}}
  }})).toThrow();
 });
});
});
