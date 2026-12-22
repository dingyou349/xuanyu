import * as qiankun from "../../platform/fengshui/qiankun.js";
import * as jinsuo from "../../platform/fengshui/jinsuo.js";
import * as zibai from "../../platform/fengshui/zibai.js";
import * as fuxing from "../../platform/fengshui/fuxing.js";
import * as jingyin from "../../platform/fengshui/jingyin.js";
import * as dagua from "../../platform/fengshui/dagua.js";
import * as xingshi from "../../platform/fengshui/xingshi.js";
import * as zeri from "../../platform/fengshui/zeri.js";
import * as huasha from "../../platform/fengshui/huasha.js";
import * as zhaiduan from "../../platform/fengshui/zhaiduan.js";
import * as shuilong from "../../platform/fengshui/shuilong.js";
import * as mingli from "../../platform/fengshui/mingli.js";
import * as xuankong from "../../platform/fengshui/xuankong.js";
import * as xuankongLiufa from "../../platform/fengshui/xuankongLiufa.js";
import * as sanhe from "../../platform/fengshui/sanhe.js";
import * as luopanTools from "../../platform/fengshui/luopanTools.js";
import {
  asRemainderRecord,
  asRemainderRecordArray,
  isBlankJson,
  withUnjudged,
} from "./fengshuiRemainderHelpers";

export {
  REMAINDER_STORAGE_KEY,
  initialRemainderValues,
  isBlankJson,
  restoreRemainderState,
} from "./fengshuiRemainderHelpers";

export type FieldType = "select" | "number" | "text" | "boolean" | "json";
export type SchoolFieldValue = string | number | boolean | Record<string, unknown> | unknown[] | null | undefined;
export type SchoolValues = Record<string, SchoolFieldValue>;
export type RemainderResultRecord = Record<string, unknown>;

export interface RemainderField {
  key: string;
  label: string;
  type: FieldType;
  choices?: string[];
  default: SchoolFieldValue;
  hint?: string;
}

export interface RemainderSchoolDef {
  key: string;
  label: string;
  fields: RemainderField[];
  run: (v: SchoolValues) => unknown;
  /** 必录输入缺失时返回中文项名；依赖这些输入的判读会被 UI 标为暂缺。 */
  unentered?: (v: SchoolValues) => string[];
  /** 把依赖缺失输入的结论字段替换为明确的「未判」标记（不改原版算法与数据契约）。 */
  mask?: (v: SchoolValues, result: unknown) => unknown;
}

const GUAS = Array.from("乾兑离震巽坎艮坤");
const SHANS = Array.from("壬子癸丑艮寅甲卯乙辰巽巳丙午丁未坤申庚酉辛戌乾亥");

const jsonField = (key: string, label: string, def: SchoolFieldValue, hint?: string): RemainderField => ({
  key,
  label,
  type: "json",
  default: def,
  hint,
});

const asRecord = asRemainderRecord;
const asRecordArray = asRemainderRecordArray;

export const REMAINDER_SCHOOLS: RemainderSchoolDef[] = [
  {
    key: "qiankun",
    label: "乾坤国宝",
    fields: [
      { key: "zuoGua", label: "坐卦", type: "select", choices: GUAS, default: "乾" },
      jsonField("waters", "九水位来去水", {}),
    ],
    run: (v) => qiankun.qiankun({ zuoGua: v.zuoGua, waters: v.waters }),
    unentered: (v) => (isBlankJson(v.waters) ? ["四方水法（九水位来去水）"] : []),
    mask: (v, r) => {
      if (!isBlankJson(v.waters)) return r;
      const rec = asRecord(r);
      return withUnjudged(rec, {
        heJu: "未判（未录来去水）",
        heJuStatus: "暂无数据",
        positions: asRecordArray(rec.positions).map((p) => ({
          ...p,
          water: p.water || "未录",
          result: "未判（未录来去水）",
          jx: "unjudged",
        })),
      });
    },
  },
  {
    key: "jinsuo",
    label: "金锁玉关",
    fields: [
      { key: "yun", label: "元运", type: "number", default: 9 },
      jsonField(
        "sectors",
        "八方砂水（卦→sand/water/flat）",
        {},
        '例如 {"坎":"sand","离":"water"}；flat 表示平洋，未写的方位按平洋计算。',
      ),
      jsonField(
        "shans",
        "二十四山砂水（山→sand/water/flat）",
        {},
        '录入后按二十四山细式推算，例如 {"子":"sand"}；未写的山按平洋。同方仅录部分山时算法会按已录砂水归纳，建议完整登记。',
      ),
      jsonField("xings", "山形（山→形态键）", {}, "仅二十四山细式使用，例如先在二十四山砂水登记对应山。"),
      { key: "year", label: "年份", type: "number", default: 2026 },
    ],
    run: (v) =>
      jinsuo.jinsuo({
        yun: Number(v.yun),
        sectors: v.sectors,
        shans: v.shans,
        xings: v.xings,
        year: Number(v.year),
      }),
    unentered: (v) =>
      isBlankJson(v.sectors) && isBlankJson(v.shans) ? ["八方或二十四山砂水实况"] : [],
    mask: (v, r) => {
      if (!(isBlankJson(v.sectors) && isBlankJson(v.shans))) return r;
      const rec = asRecord(r);
      return withUnjudged(rec, {
        judged: false,
        deCount: null,
        score: null,
        palaces: asRecordArray(rec.palaces).map((p) => ({
          ...p,
          actual: p.actual || "未录",
          deWei: null,
          desc: "未判（该宫砂水未录）",
          remedy: null,
          ...(p.yingqi && typeof p.yingqi === "object"
            ? { yingqi: { ...asRecord(p.yingqi), jx: "unjudged", text: "未判（未录砂水）" } }
            : {}),
        })),
      });
    },
  },
  {
    key: "zibai",
    label: "紫白飞星",
    fields: [
      { key: "mode", label: "取盘", type: "select", choices: ["年/月", "日", "时", "综合"], default: "年/月" },
      { key: "year", label: "年", type: "number", default: 2026 },
      { key: "month", label: "月", type: "number", default: 1 },
      { key: "day", label: "日", type: "number", default: 1 },
      { key: "hour", label: "时", type: "number", default: 12 },
    ],
    run: (v) => {
      const y = Number(v.year);
      const m = Number(v.month);
      const d = Number(v.day);
      const h = Number(v.hour);
      if (v.mode === "日") return zibai.dayCenter(y, m, d);
      if (v.mode === "时") return zibai.hourCenter(y, m, d, h);
      if (v.mode === "综合") return zibai.zibai({ year: y, month: m, date: d });
      return zibai.monthCenter(y, m);
    },
  },
  {
    key: "fuxing",
    label: "辅星水法",
    fields: [
      { key: "benGua", label: "本卦", type: "select", choices: GUAS, default: "坎" },
      { key: "qiFrom", label: "起气", type: "select", choices: ["xiang", "zuo"], default: "xiang" },
      jsonField("waters", "水法（宫位→lai/qu/ju）", {}),
    ],
    run: (v) => fuxing.fuxing({ benGua: v.benGua, qiFrom: v.qiFrom, waters: v.waters }),
    unentered: (v) => (isBlankJson(v.waters) ? ["八方来去水（来水/去水）"] : []),
    mask: (v, r) => {
      if (!isBlankJson(v.waters)) return r;
      const rec = asRecord(r);
      return withUnjudged(rec, {
        heFa: "未判（未录来去水）",
        heFaStatus: "暂无数据",
        palaces: asRecordArray(rec.palaces).map((p) => ({
          ...p,
          result: p.water ? p.result : "未判（未录来去水）",
          verdictJx: "unjudged",
        })),
      });
    },
  },
  {
    key: "jingyin",
    label: "净阴净阳",
    fields: [
      { key: "long", label: "龙", type: "select", choices: ["乾", "坤", "艮", "巽", "甲", "乙", "丙", "丁"], default: "乾" },
      { key: "xiang", label: "向", type: "select", choices: ["甲", "乙", "丙", "丁", "子", "午", "卯", "酉"], default: "甲" },
      { key: "water", label: "水", type: "select", choices: ["坤", "乾", "艮", "巽"], default: "坤" },
    ],
    run: (v) => jingyin.jingyin({ long: v.long, xiang: v.xiang, water: v.water }),
  },
  {
    key: "dagua",
    label: "玄空大卦",
    fields: [
      { key: "xiangLower", label: "下卦（向）", type: "select", choices: GUAS, default: "乾" },
      { key: "xiangUpper", label: "上卦（向）", type: "select", choices: GUAS, default: "乾" },
      { key: "yun", label: "卦运", type: "number", default: 9 },
      { key: "yunScheme", label: "卦运取法", type: "select", choices: ["struct", "input"], default: "struct" },
      { key: "deg", label: "度数（可选，按度数取卦）", type: "number", default: "" },
      { key: "chouYao", label: "抽爻", type: "number", default: 0 },
    ],
    run: (v) => dagua.dagua({
      xiangLower: v.xiangLower,
      xiangUpper: v.xiangUpper,
      yun: Number(v.yun),
      yunScheme: v.yunScheme,
      deg: v.deg === "" ? undefined : Number(v.deg),
      chouYao: Number(v.chouYao) || 0,
    }),
  },
  {
    key: "xingshi",
    label: "形势峦头",
    fields: [
      jsonField("sel", "形势选项（龙/星/水城/穴法/证穴/砂等）", {}, "键值须按左栏参考表/古籍口径填写；未勾选任何条目时不出总评。"),
    ],
    run: (v) => xingshi.xingshi(v.sel || {}),
    unentered: (v) => (isBlankJson(v.sel) ? ["形势条目（龙/穴/砂/水/向勾选）"] : []),
    mask: (v, r) => {
      if (!isBlankJson(v.sel)) return r;
      const rec = asRecord(r);
      return withUnjudged(rec, {
        total: null,
        grade: { text: "未判（未勾选任何形势条目）", jx: "unjudged" },
        long: { ...asRecord(rec.long), score: null, jx: "unjudged" },
        xue: { ...asRecord(rec.xue), score: null, jx: "unjudged" },
        sha: { ...asRecord(rec.sha), score: null, jx: "unjudged" },
        shui: { ...asRecord(rec.shui), score: null, jx: "unjudged" },
        xiang: { ...asRecord(rec.xiang), score: null, jx: "unjudged" },
      });
    },
  },
  {
    key: "zeri",
    label: "择日造命（年神/日课）",
    fields: [
      { key: "mode", label: "取法", type: "select", choices: ["年神", "日课", "造命"], default: "日课" },
      { key: "year", label: "年", type: "number", default: 2026 },
      { key: "month", label: "月", type: "number", default: 1 },
      { key: "day", label: "日", type: "number", default: 1 },
      { key: "zuoShan", label: "造命坐山", type: "select", choices: SHANS, default: "子" },
      { key: "laiLong", label: "来龙", type: "select", choices: ["", ...SHANS], default: "" },
    ],
    run: (v) => {
      const y = Number(v.year);
      const m = Number(v.month);
      const d = Number(v.day);
      if (v.mode === "年神") return zeri.yearGods(Number.isInteger(m) && Number.isInteger(d) && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? zeri.liChunYearOfDate(y, m, d) : y);
      if (v.mode === "造命") return zeri.zaoMing({ zuoShan: v.zuoShan, y, m, d, laiLong: v.laiLong || undefined });
      return zeri.dayCourse(y, m, d);
    },
  },
  {
    key: "huasha",
    label: "改造化煞",
    fields: [
      { key: "xiangShan", label: "向山", type: "select", choices: SHANS, default: "子" },
      { key: "yun", label: "元运", type: "number", default: 9 },
      { key: "year", label: "年份", type: "number", default: 2026 },
      { key: "zhaiType", label: "宅型", type: "select", choices: ["yang", "yin"], default: "yang" },
      jsonField("xingSha", "形煞（[{key}]）", []),
    ],
    run: (v) => huasha.huasha({ xiangShan: v.xiangShan, yun: Number(v.yun), year: Number(v.year), zhaiType: v.zhaiType, xingSha: v.xingSha }),
    unentered: (v) => (isBlankJson(v.xingSha) ? ['形煞清单（[{"key":"...","gong":1}]）'] : []),
    mask: (v, r) => (isBlankJson(v.xingSha) ? withUnjudged(r, {}) : r),
  },
  {
    key: "zhaiduan",
    label: "阳宅判断",
    fields: [
      { key: "xiangShan", label: "向山", type: "select", choices: SHANS, default: "子" },
      { key: "yun", label: "元运", type: "number", default: 9 },
      { key: "isCity", label: "城市宅", type: "boolean", default: true },
      jsonField("waiJu", "外局（宫位→shan/shui）", {}, '如 {"1":"shan","9":"shui"}；未录入则外局未判。'),
      jsonField("neiJu", "内局（宫位→menhu/wofang/chufang/keting/yuce）", {}, '如 {"menhu":1,"wofang":9}；未录入则内局未判。'),
      jsonField("xiongGe", "峦头凶格 key 列表", []),
      jsonField("neiXiong", "室内凶局（条 key→原子项索引数组）", {}),
      { key: "qiaoGong", label: "峤星宫位（0=未定）", type: "number", default: 0 },
      { key: "year", label: "流年（客星用，0=不取）", type: "number", default: 0 },
    ],
    run: (v) => zhaiduan.zhaiduan({
      xiangShan: v.xiangShan,
      yun: Number(v.yun),
      isCity: v.isCity,
      waiJu: v.waiJu,
      neiJu: v.neiJu,
      xiongGe: v.xiongGe,
      neiXiong: v.neiXiong,
      qiaoGong: Number(v.qiaoGong) || 0,
      year: Number(v.year) > 0 ? Number(v.year) : null,
    }),
    unentered: (v) => {
      const missing: string[] = [];
      if (isBlankJson(v.waiJu)) missing.push("外局（八方山水）");
      if (isBlankJson(v.neiJu)) missing.push("内局（门/卧/厨/厅/厕）");
      if (isBlankJson(v.xiongGe)) missing.push("峦头凶格");
      return missing;
    },
    mask: (v, r) => (isBlankJson(v.waiJu) || isBlankJson(v.neiJu)
      ? withUnjudged(r, {
        quad: null,
        verdict: { text: "未判：外局/内局未登记齐全，不作内外合参总断（客星只作用，不能单独定吉凶）", jx: "unjudged" },
      })
      : r),
  },
  {
    key: "shuilong",
    label: "水龙平洋",
    fields: [
      { key: "dixing", label: "地形", type: "select", choices: ["平原", "山地"], default: "平原" },
      jsonField("opts", "水龙参数（玄武/四级/缠护/曲直等）", {}, "未录入任何水龙实况时不出总评（默认缠护层数不得冒充实勘）。"),
    ],
    run: (v) => shuilong.shuilong({ dixing: v.dixing, ...asRecord(v.opts) }),
    unentered: (v) => (isBlankJson(v.opts) ? ["水龙实况（玄武/四级/缠护/吉凶字/穴形等）"] : []),
    mask: (v, r) => (isBlankJson(v.opts)
      ? withUnjudged(r, {
        total: null,
        goodN: null,
        badN: null,
        items: [],
        grade: { text: "未判（未录水龙实况）", jx: "unjudged" },
      })
      : r),
  },
  {
    key: "mingli",
    label: "命理派 · 以命配宅",
    fields: [
      { key: "mingYear", label: "出生年份", type: "number", default: 1990 },
      { key: "isMale", label: "男命", type: "boolean", default: true },
      { key: "zhaiZuoGua", label: "宅坐卦", type: "select", choices: GUAS, default: "坎" },
    ],
    run: (v) => mingli.mingli({ mingYear: Number(v.mingYear), isMale: v.isMale, zhaiZuoGua: v.zhaiZuoGua }),
  },
  {
    key: "xuankong",
    label: "玄空飞星（沈氏）",
    fields: [
      { key: "yun", label: "元运", type: "number", default: 9 },
      { key: "xiangShan", label: "向山", type: "select", choices: SHANS, default: "午" },
    ],
    run: (v) => xuankong.xuankong(Number(v.yun), v.xiangShan),
  },
  {
    key: "xuankongLiufa",
    label: "玄空六法（谈养吾）",
    fields: [
      { key: "yun", label: "元运", type: "number", default: 9 },
      { key: "zuoShan", label: "坐山", type: "select", choices: SHANS, default: "子" },
      { key: "xiangShan", label: "向山", type: "select", choices: SHANS, default: "午" },
      { key: "year", label: "年份", type: "number", default: 2026 },
      { key: "shuiKou", label: "水口", type: "select", choices: ["", ...SHANS], default: "" },
    ],
    run: (v) => xuankongLiufa.xuankongLiufa({
      yun: Number(v.yun),
      zuoShan: v.zuoShan,
      xiangShan: v.xiangShan,
      year: Number(v.year),
      shuiKou: v.shuiKou || undefined,
    }),
  },
  {
    key: "sanhe",
    label: "三合水法（全向法）",
    fields: [
      { key: "shuiKou", label: "水口", type: "select", choices: SHANS, default: "戌" },
      { key: "waterFlow", label: "水势", type: "select", choices: ["leftToRight", "rightToLeft"], default: "leftToRight" },
      { key: "xiangFaType", label: "立向法（留空=自动）", type: "text", default: "" },
      { key: "zuoDeg", label: "坐度（可选）", type: "number", default: "" },
      jsonField("sands", "拨砂（山→砂形）", {}),
    ],
    run: (v) => sanhe.sanhe({
      shuiKou: v.shuiKou,
      waterFlow: v.waterFlow,
      xiangFaType: v.xiangFaType || undefined,
      zuoDeg: v.zuoDeg === "" ? undefined : Number(v.zuoDeg),
      sands: v.sands,
    }),
  },
  {
    key: "luopan",
    label: "罗盘工具（分金/穿山/校验/向导）",
    fields: [
      { key: "tool", label: "工具", type: "select", choices: ["fenjinPick", "chuanshanPick", "degToShan", "jianCheck", "panxiangWizard", "magneticWizard"], default: "fenjinPick" },
      { key: "shan", label: "山", type: "select", choices: SHANS, default: "子" },
      { key: "deg", label: "度数", type: "number", default: 0 },
      { key: "jianShan", label: "兼山（jianCheck）", type: "select", choices: SHANS, default: "午" },
      { key: "jianDeg", label: "兼度（jianCheck）", type: "number", default: 3 },
      { key: "school", label: "校验流派", type: "select", choices: ["xuankong", "sanhe"], default: "xuankong" },
      jsonField("wizard", "向导参数", {}),
    ],
    run: (v) => {
      switch (v.tool) {
        case "chuanshanPick": return luopanTools.chuanshanPick(v.shan);
        case "degToShan": return luopanTools.degToShan(Number(v.deg));
        case "jianCheck": return luopanTools.jianCheck(v.shan, v.jianShan, Number(v.jianDeg), v.school);
        case "panxiangWizard": return luopanTools.panxiangWizard(v.wizard || {});
        case "magneticWizard": return luopanTools.magneticWizard(v.wizard || {});
        default: return luopanTools.fenjinPick(v.shan);
      }
    },
    unentered: (v) => (
      (v.tool === "panxiangWizard" || v.tool === "magneticWizard") && isBlankJson(v.wizard)
        ? ["罗盘向导参数"]
        : []
    ),
  },
];
