import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { useContext, useEffect, useMemo, useState } from "react";
import { registerAiSnapshot } from "../ai/snapshotRegistry";
import * as qiankun from "../platform/fengshui/qiankun.js";
import * as jinsuo from "../platform/fengshui/jinsuo.js";
import * as zibai from "../platform/fengshui/zibai.js";
import * as fuxing from "../platform/fengshui/fuxing.js";
import * as jingyin from "../platform/fengshui/jingyin.js";
import * as dagua from "../platform/fengshui/dagua.js";
import * as xingshi from "../platform/fengshui/xingshi.js";
import * as zeri from "../platform/fengshui/zeri.js";
import * as huasha from "../platform/fengshui/huasha.js";
import * as zhaiduan from "../platform/fengshui/zhaiduan.js";
import * as shuilong from "../platform/fengshui/shuilong.js";
import * as mingli from "../platform/fengshui/mingli.js";
import * as xuankong from "../platform/fengshui/xuankong.js";
import * as xuankongLiufa from "../platform/fengshui/xuankongLiufa.js";
import * as sanhe from "../platform/fengshui/sanhe.js";
import * as luopanTools from "../platform/fengshui/luopanTools.js";
import { XQSelect } from "../components/xq-ui/XQSelect";

import { XQCheckbox } from "../components/xq-ui/XQCheckbox";
import { XQInput, XQTextArea } from "../components/xq-ui/XQInput";
import { ResponsiveWorkbench } from "../components/workbench/ResponsiveWorkbench";
import { TechniqueVisibility } from "../pages/technique/TechniqueVisibility";

/**
 * 风水其余流派工作台。
 *
 * 计算全部由原版星阙 Windows `components/fengshui/*.js` 的逐字副本在本地完成，
 * 原版对拍由原版文件独立执行生成（460 组源码真值，38 个导出函数）。
 * 未实现的参数组合会由原版函数返回 `available:false` 或明确提示，不伪造结果。
 */
type FieldType = "select" | "number" | "text" | "boolean" | "json";
interface Field {
  key: string;
  label: string;
  type: FieldType;
  choices?: string[];
  default: any;
  hint?: string;
}
interface SchoolDef {
  key: string;
  label: string;
  fields: Field[];
  run: (v: Record<string, any>) => any;
  /** 必录输入缺失时返回中文项名；依赖这些输入的判读会被 UI 标为「未判/未取数」。 */
  unentered?: (v: Record<string, any>) => string[];
  /** 把依赖缺失输入的结论字段替换为明确的「未判」标记（不改原版算法与数据契约）。 */
  mask?: (v: Record<string, any>, result: any) => any;
}

const GUAS = Array.from("乾兑离震巽坎艮坤");
const SHANS = Array.from("壬子癸丑艮寅甲卯乙辰巽巳丙午丁未坤申庚酉辛戌乾亥");
const JI8 = [1, 2, 3, 4, 6, 7, 8, 9];

const jsonField = (key: string, label: string, def: any, hint?: string): Field => ({ key, label, type: "json", default: def, hint });

/** 空对象/空数组/空白字符串 = 未录入。 */
function isBlankJson(v: any): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") return !v.trim();
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "object") return Object.keys(v).length === 0;
  return false;
}

function withUnjudged<T extends Record<string, any>>(result: T, patch: Record<string, any>): T {
  const out: Record<string, any> = { ...result, ...patch };
  out.__inputStatus = {
    ...(result && (result as any).__inputStatus ? (result as any).__inputStatus : {}),
    unjudged: true,
    note: "未录入项相关的判读已标为未判/未取数，不构成吉凶结论。",
  };
  return out as T;
}

const SCHOOLS: SchoolDef[] = [
  {
    key: "qiankun", label: "乾坤国宝",
    fields: [
      { key: "zuoGua", label: "坐卦", type: "select", choices: GUAS, default: "乾" },
      jsonField("waters", "九水位来去水", {}),
    ],
    run: (v) => qiankun.qiankun({ zuoGua: v.zuoGua, waters: v.waters }),
    unentered: (v) => (isBlankJson(v.waters) ? ["四方水法（九水位来去水）"] : []),
    mask: (v, r) => (isBlankJson(v.waters)
      ? withUnjudged(r, {
        heJu: "未判（未录来去水）",
        heJuStatus: "未取数",
        positions: (r.positions || []).map((p: any) => ({
          ...p, water: p.water || "未录", result: "未判（未录来去水）", jx: "unjudged",
        })),
      })
      : r),
  },
  {
    key: "jinsuo", label: "金锁玉关",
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
    mask: (v, r) => (isBlankJson(v.sectors) && isBlankJson(v.shans)
      ? withUnjudged(r, {
        judged: false,
        deCount: null,
        score: null,
        palaces: (r.palaces || []).map((p: any) => ({
          ...p,
          actual: p.actual || "未录",
          deWei: null,
          desc: "未判（该宫砂水未录）",
          remedy: null,
          ...(p.yingqi ? { yingqi: { ...p.yingqi, jx: "unjudged", text: "未判（未录砂水）" } } : {}),
        })),
      })
      : r),
  },
  {
    key: "zibai", label: "紫白飞星",
    fields: [
      { key: "mode", label: "取盘", type: "select", choices: ["年/月", "日", "时", "综合"], default: "年/月" },
      { key: "year", label: "年", type: "number", default: 2026 },
      { key: "month", label: "月", type: "number", default: 1 },
      { key: "day", label: "日", type: "number", default: 1 },
      { key: "hour", label: "时", type: "number", default: 12 },
    ],
    run: (v) => {
      const y = Number(v.year), m = Number(v.month), d = Number(v.day), h = Number(v.hour);
      if (v.mode === "日") return zibai.dayCenter(y, m, d);
      if (v.mode === "时") return zibai.hourCenter(y, m, d, h);
      if (v.mode === "综合") return zibai.zibai({ year: y, month: m, date: d });
      return zibai.monthCenter(y, m);
    },
  },
  {
    key: "fuxing", label: "辅星水法",
    fields: [
      { key: "benGua", label: "本卦", type: "select", choices: GUAS, default: "坎" },
      { key: "qiFrom", label: "起气", type: "select", choices: ["xiang", "zuo"], default: "xiang" },
      jsonField("waters", "水法（宫位→lai/qu/ju）", {}),
    ],
    run: (v) => fuxing.fuxing({ benGua: v.benGua, qiFrom: v.qiFrom, waters: v.waters }),
    unentered: (v) => (isBlankJson(v.waters) ? ["八方来去水（来水/去水）"] : []),
    mask: (v, r) => (isBlankJson(v.waters)
      ? withUnjudged(r, {
        heFa: "未判（未录来去水）",
        heFaStatus: "未取数",
        palaces: (r.palaces || []).map((p: any) => ({
          ...p, result: p.water ? p.result : "未判（未录来去水）", verdictJx: "unjudged",
        })),
      })
      : r),
  },
  {
    key: "jingyin", label: "净阴净阳",
    fields: [
      { key: "long", label: "龙", type: "select", choices: ["乾", "坤", "艮", "巽", "甲", "乙", "丙", "丁"], default: "乾" },
      { key: "xiang", label: "向", type: "select", choices: ["甲", "乙", "丙", "丁", "子", "午", "卯", "酉"], default: "甲" },
      { key: "water", label: "水", type: "select", choices: ["坤", "乾", "艮", "巽"], default: "坤" },
    ],
    run: (v) => jingyin.jingyin({ long: v.long, xiang: v.xiang, water: v.water }),
  },
  {
    key: "dagua", label: "玄空大卦",
    fields: [
      { key: "xiangLower", label: "下卦（向）", type: "select", choices: GUAS, default: "乾" },
      { key: "xiangUpper", label: "上卦（向）", type: "select", choices: GUAS, default: "乾" },
      { key: "yun", label: "卦运", type: "number", default: 9 },
      { key: "yunScheme", label: "卦运取法", type: "select", choices: ["struct", "input"], default: "struct" },
      { key: "deg", label: "度数（可选，按度数取卦）", type: "number", default: "" },
      { key: "chouYao", label: "抽爻", type: "number", default: 0 },
    ],
    run: (v) => dagua.dagua({
      xiangLower: v.xiangLower, xiangUpper: v.xiangUpper, yun: Number(v.yun),
      yunScheme: v.yunScheme, deg: v.deg === "" ? undefined : Number(v.deg), chouYao: Number(v.chouYao) || 0,
    }),
  },
  {
    key: "xingshi", label: "形势峦头",
    fields: [
      // 默认空对象：不得预置 longSheng/boHuan 等示例勾选冒充实勘结果。
      jsonField("sel", "形势选项（龙/星/水城/穴法/证穴/砂等）", {}, "键值须按左栏参考表/古籍口径填写；未勾选任何条目时不出总评。"),
    ],
    run: (v) => xingshi.xingshi(v.sel || {}),
    unentered: (v) => (isBlankJson(v.sel) ? ["形势条目（龙/穴/砂/水/向勾选）"] : []),
    mask: (v, r) => (isBlankJson(v.sel)
      ? withUnjudged(r, {
        total: null,
        grade: { text: "未判（未勾选任何形势条目）", jx: "unjudged" },
        long: { ...(r.long || {}), score: null, jx: "unjudged" },
        xue: { ...(r.xue || {}), score: null, jx: "unjudged" },
        sha: { ...(r.sha || {}), score: null, jx: "unjudged" },
        shui: { ...(r.shui || {}), score: null, jx: "unjudged" },
        xiang: { ...(r.xiang || {}), score: null, jx: "unjudged" },
      })
      : r),
  },
  {
    key: "zeri", label: "择日造命（年神/日课）",
    fields: [
      { key: "mode", label: "取法", type: "select", choices: ["年神", "日课", "造命"], default: "日课" },
      { key: "year", label: "年", type: "number", default: 2026 },
      { key: "month", label: "月", type: "number", default: 1 },
      { key: "day", label: "日", type: "number", default: 1 },
      { key: "zuoShan", label: "造命坐山", type: "select", choices: SHANS, default: "子" },
      { key: "laiLong", label: "来龙", type: "select", choices: ["", ...SHANS], default: "" },
    ],
    run: (v) => {
      const y = Number(v.year), m = Number(v.month), d = Number(v.day);
      if (v.mode === "年神") return zeri.yearGods(y);
      if (v.mode === "造命") return zeri.zaoMing({ zuoShan: v.zuoShan, y, m, d, laiLong: v.laiLong || undefined });
      return zeri.dayCourse(y, m, d);
    },
  },
  {
    key: "huasha", label: "改造化煞",
    fields: [
      { key: "xiangShan", label: "向山", type: "select", choices: SHANS, default: "子" },
      { key: "yun", label: "元运", type: "number", default: 9 },
      { key: "year", label: "年份", type: "number", default: 2026 },
      { key: "zhaiType", label: "宅型", type: "select", choices: ["yang", "yin"], default: "yang" },
      jsonField("xingSha", "形煞（[{key}]）", []),
    ],
    run: (v) => huasha.huasha({ xiangShan: v.xiangShan, yun: Number(v.yun), year: Number(v.year), zhaiType: v.zhaiType, xingSha: v.xingSha }),
    unentered: (v) => (isBlankJson(v.xingSha) ? ["形煞清单（[{\"key\":\"...\",\"gong\":1}]）"] : []),
    mask: (v, r) => (isBlankJson(v.xingSha) ? withUnjudged(r, {}) : r),
  },
  {
    key: "zhaiduan", label: "阳宅判断",
    fields: [
      { key: "xiangShan", label: "向山", type: "select", choices: SHANS, default: "子" },
      { key: "yun", label: "元运", type: "number", default: 9 },
      { key: "isCity", label: "城市宅", type: "boolean", default: true },
      jsonField("waiJu", "外局（宫位→shan/shui）", {}, "如 {\"1\":\"shan\",\"9\":\"shui\"}；未录入则外局未判。"),
      jsonField("neiJu", "内局（宫位→menhu/wofang/chufang/keting/yuce）", {}, "如 {\"menhu\":1,\"wofang\":9}；未录入则内局未判。"),
      jsonField("xiongGe", "峦头凶格 key 列表", []),
      jsonField("neiXiong", "室内凶局（条 key→原子项索引数组）", {}),
      { key: "qiaoGong", label: "峤星宫位（0=未定）", type: "number", default: 0 },
      { key: "year", label: "流年（客星用，0=不取）", type: "number", default: 0 },
    ],
    run: (v) => zhaiduan.zhaiduan({
      xiangShan: v.xiangShan, yun: Number(v.yun), isCity: v.isCity,
      waiJu: v.waiJu, neiJu: v.neiJu, xiongGe: v.xiongGe, neiXiong: v.neiXiong,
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
    // 总断（内外四象限）必须外局+内局都有登记才成立；单侧缺失时原版会按 0 项推出「内外皆吉/凶」，
    // 这里必须遮蔽，避免空输入冒充合参结论。凶格/客星即使已录也不单独出总断。
    mask: (v, r) => (isBlankJson(v.waiJu) || isBlankJson(v.neiJu)
      ? withUnjudged(r, {
        quad: null,
        verdict: { text: "未判：外局/内局未登记齐全，不作内外合参总断（客星只作用，不能单独定吉凶）", jx: "unjudged" },
      })
      : r),
  },
  {
    key: "shuilong", label: "水龙平洋",
    fields: [
      { key: "dixing", label: "地形", type: "select", choices: ["平原", "山地"], default: "平原" },
      jsonField("opts", "水龙参数（玄武/四级/缠护/曲直等）", {}, "未录入任何水龙实况时不出总评（默认缠护层数不得冒充实勘）。"),
    ],
    run: (v) => shuilong.shuilong({ dixing: v.dixing, ...(v.opts || {}) }),
    unentered: (v) => (isBlankJson(v.opts) ? ["水龙实况（玄武/四级/缠护/吉凶字/穴形等）"] : []),
    mask: (v, r) => (isBlankJson(v.opts)
      ? withUnjudged(r, {
        total: null, goodN: null, badN: null, items: [],
        grade: { text: "未判（未录水龙实况）", jx: "unjudged" },
      })
      : r),
  },
  {
    key: "mingli", label: "命理派 · 以命配宅",
    fields: [
      { key: "mingYear", label: "出生年份", type: "number", default: 1990 },
      { key: "isMale", label: "男命", type: "boolean", default: true },
      { key: "zhaiZuoGua", label: "宅坐卦", type: "select", choices: GUAS, default: "坎" },
    ],
    run: (v) => mingli.mingli({ mingYear: Number(v.mingYear), isMale: v.isMale, zhaiZuoGua: v.zhaiZuoGua }),
  },
  {
    key: "xuankong", label: "玄空飞星（沈氏）",
    fields: [
      { key: "yun", label: "元运", type: "number", default: 9 },
      { key: "xiangShan", label: "向山", type: "select", choices: SHANS, default: "午" },
    ],
    run: (v) => xuankong.xuankong(Number(v.yun), v.xiangShan),
  },
  {
    key: "xuankongLiufa", label: "玄空六法（谈养吾）",
    fields: [
      { key: "yun", label: "元运", type: "number", default: 9 },
      { key: "zuoShan", label: "坐山", type: "select", choices: SHANS, default: "子" },
      { key: "xiangShan", label: "向山", type: "select", choices: SHANS, default: "午" },
      { key: "year", label: "年份", type: "number", default: 2026 },
      { key: "shuiKou", label: "水口", type: "select", choices: ["", ...SHANS], default: "" },
    ],
    run: (v) => xuankongLiufa.xuankongLiufa({ yun: Number(v.yun), zuoShan: v.zuoShan, xiangShan: v.xiangShan, year: Number(v.year), shuiKou: v.shuiKou || undefined }),
  },
  {
    key: "sanhe", label: "三合水法（全向法）",
    fields: [
      { key: "shuiKou", label: "水口", type: "select", choices: SHANS, default: "戌" },
      { key: "waterFlow", label: "水势", type: "select", choices: ["leftToRight", "rightToLeft"], default: "leftToRight" },
      { key: "xiangFaType", label: "立向法（留空=自动）", type: "text", default: "" },
      { key: "zuoDeg", label: "坐度（可选）", type: "number", default: "" },
      jsonField("sands", "拨砂（山→砂形）", {}),
    ],
    run: (v) => sanhe.sanhe({
      shuiKou: v.shuiKou, waterFlow: v.waterFlow,
      xiangFaType: v.xiangFaType || undefined,
      zuoDeg: v.zuoDeg === "" ? undefined : Number(v.zuoDeg),
      sands: v.sands,
    }),
  },
  {
    key: "luopan", label: "罗盘工具（分金/穿山/校验/向导）",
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

const STORAGE_KEY = "horosa.fengshui.remainder-school.v1";

function initialValues(school: SchoolDef): Record<string, any> {
  const out: Record<string, any> = {};
  for (const f of school.fields) out[f.key] = f.default;
  return out;
}

function restore(): { school: string; values: Record<string, Record<string, any>> } {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      school: typeof parsed.school === "string" && SCHOOLS.some((s) => s.key === parsed.school) ? parsed.school : SCHOOLS[0].key,
      values: parsed.values && typeof parsed.values === "object" ? parsed.values : {},
    };
  } catch {
    return { school: SCHOOLS[0].key, values: {} };
  }
}

/** 诸派判读中共用的字段名称。 */
const RESULT_LABELS: Record<string, string> = {
  zuoGua: "坐卦",
  houtianFang: "后天方",
  xianTian: "先天位",
  houTian: "后天位",
  anJie: "案劫位",
  xianTianPos: "先天宫位",
  houTianPos: "后天宫位",
  anJiePos: "案劫宫位",
  positions: "水位",
  palaces: "宫位",
  heJu: "合局",
  heJuStatus: "合局状态",
  name: "名称",
  role: "作用",
  dir: "方位",
  pos: "宫位",
  posName: "方位",
  water: "水况",
  want: "宜",
  jx: "吉凶",
  result: "结果",
  note: "说明",
  text: "说明",
  gua: "卦",
  gong: "宫",
  desc: "判读",
  verdict: "判读",
  zhaiGroup: "宅组",
  mingGroup: "命组",
  ming: "命卦",
  zhai: "宅卦",
  match: "宅命相配",
  jiFang: "吉方",
  xiongFang: "凶方",
  fangwei: "方位",
  ganzhi: "干支",
  wuxing: "五行",
  group: "所属组",
  star: "星",
  yun: "元运",
  grade: "总评",
  total: "总计",
  items: "条目",
  steps: "步骤",
  rows: "条目",
  shan: "山",
  center: "中心度数",
  deCount: "得位数",
  score: "评分",
  remedies: "调整建议",
  year: "年份",
  yearPan: "流年盘",
  granularity: "登记方式",
  shans: "二十四山",
  mixedGuas: "参差方位",
  duanjue: "断诀",
  yingqiList: "应期",
  judged: "是否已判",
};

const WATER_LABELS = { come: "来水", go: "去水", none: "无水" };
const RESULT_VALUES: Record<string, Record<string, string>> = {
  granularity: { gong8: "八方", shan24: "二十四山" },
  jx: { good: "吉", bad: "凶", neutral: "平", unknown: "未判" },
  water: WATER_LABELS,
  want: WATER_LABELS,
};

function scalarText(value: any): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "是" : "否";
  return String(value);
}

function itemSummary(value: any, index: number): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return scalarText(value);
  const parts = [
    value.name,
    value.posName ?? value.gua ?? value.gong,
    value.result ?? (typeof value.verdict === "object" && value.verdict ? value.verdict.text : value.verdict) ?? value.desc ?? value.text,
  ]
    .filter((part: any) => typeof part === "string" || typeof part === "number")
    .map(String);
  return parts.length ? parts.join(" · ") : `第 ${index + 1} 项`;
}

function ResultTree({ value, depth = 0 }: { value: any; depth?: number }) {
  if (Array.isArray(value)) {
    if (!value.length) return <p className="fengshui-result-empty">无</p>;
    return (
      <ol className="fengshui-result-list">
        {value.map((item, index) => (
          <li key={index}>
            {item && typeof item === "object" ? (
              <details>
                <summary>{itemSummary(item, index)}</summary>
                <ResultTree value={item} depth={depth + 1} />
              </details>
            ) : (
              scalarText(item)
            )}
          </li>
        ))}
      </ol>
    );
  }
  if (!value || typeof value !== "object") return <span>{scalarText(value)}</span>;
  return (
    <dl className="fengshui-result-fields">
      {Object.entries(value)
        .filter(([key]) => !["__inputStatus", "available", "key", "tuFig"].includes(key))
        .map(([key, entry]) => {
          const label = RESULT_LABELS[key] || key;
          if (entry && typeof entry === "object") {
            const count = Array.isArray(entry) ? `（${entry.length}）` : "";
            if (depth === 0 && (key === "positions" || key === "palaces")) {
              return (
                <SharedKeyValueRow as="div" className="fengshui-result-group" key={key} label={<>{label}{count}</>} value={<ResultTree value={entry} depth={depth + 1} />} />
              );
            }
            return (
              <div className="fengshui-result-group" key={key}>
                <dd>
                  <details>
                    <summary>{label}{count}</summary>
                    <ResultTree value={entry} depth={depth + 1} />
                  </details>
                </dd>
              </div>
            );
          }
          const displayed = RESULT_VALUES[key]?.[String(entry)] ?? scalarText(entry);
          return (
            <SharedKeyValueRow as="div" className="fengshui-result-field" key={key} label={<>{label}</>} value={<>{displayed}</>} />
          );
        })}
    </dl>
  );
}

export interface FengshuiRemainderSchoolsPanelProps {
  /** 工作台是否处于可见页签：false 时不注册快照、不挂手机端抽屉。 */
  active?: boolean;
  /** 外部快捷入口请求切到某个诸派工作台流派/工具；消费后回调清空。 */
  requestedSchool?: string | null;
  onRequestedSchoolDone?: () => void;
}

export function FengshuiRemainderSchoolsPanel({
  active = true,
  requestedSchool = null,
  onRequestedSchoolDone,
}: FengshuiRemainderSchoolsPanelProps = {}) {
  const restored = useMemo(restore, []);
  const [schoolKey, setSchoolKey] = useState(restored.school);
  const [allValues, setAllValues] = useState<Record<string, Record<string, any>>>(restored.values);
  const techniqueVisible = useContext(TechniqueVisibility);

  const school = SCHOOLS.find((s) => s.key === schoolKey) || SCHOOLS[0];
  const values = { ...initialValues(school), ...(allValues[school.key] || {}) };

  useEffect(() => {
    if (!requestedSchool) return;
    if (SCHOOLS.some((s) => s.key === requestedSchool)) setSchoolKey(requestedSchool);
    onRequestedSchoolDone?.();
  }, [requestedSchool, onRequestedSchoolDone]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ school: schoolKey, values: allValues }));
    } catch {
      /* 隐私模式忽略 */
    }
  }, [schoolKey, allValues]);

  const setValue = (key: string, value: any) =>
    setAllValues((prev) => ({ ...prev, [school.key]: { ...(prev[school.key] || {}), [key]: value } }));

  const result = useMemo(() => {
    // JSON 文本框解析失败时不得把字符串当对象继续起盘（会静默产出通用结果）。
    const invalid = school.fields
      .filter((f) => f.type === "json" && typeof values[f.key] === "string")
      .map((f) => f.label);
    if (invalid.length) {
      return { ok: false as const, error: `JSON 尚未解析：${invalid.join("、")}。请修正为合法 JSON（{} 或 []）后再起盘。` };
    }
    try {
      return { ok: true as const, value: school.run(values) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [school.key, JSON.stringify(values)]);

  // 必录输入缺失：UI 只显示「未判/未取数」，不把空输入的通用输出当吉凶结论。
  const missing = school.unentered ? school.unentered(values) : [];
  const maskedValue = result.ok && result.value && result.value.available !== false && missing.length && school.mask
    ? school.mask(values, result.value)
    : (result.ok ? result.value : null);

  // AI 快照：仅当原版源码副本真算出结果（非 available=false、非异常）时注册；
  // 输入参数与结果字段全部照实序列化，缺失写「未取数」。
  useEffect(() => {
    if (!active || !result.ok) return;
    const value: any = result.value;
    if (value === null || value === undefined) return;
    if (typeof value === "object" && value.available === false) return;
    const txt = (v: unknown, cap = 320): string => {
      if (v === null || v === undefined) return "未取数";
      const text = typeof v === "string" ? v : JSON.stringify(v);
      if (text === undefined) return "未取数";
      return text.length > cap ? `${text.slice(0, cap)}…（共 ${text.length} 字符）` : text;
    };
    const missingInputs = school.unentered ? school.unentered(values) : [];
    const lines = [
      `来源：风水诸派工作台（本地实算）· ${school.label}（${school.key}）`,
      `输入参数：${txt(values, 400)}`,
      ...(missingInputs.length
        ? [`未取数/未判：未录入 ${missingInputs.join("、")}；与这些输入相关的判读不得作为吉凶结论（下列原始输出仅供核对）。`]
        : []),
      "结果：",
    ];
    const pushField = (label: string, v: any) => {
      if (Array.isArray(v)) {
        lines.push(`· ${label}（${v.length} 项）：`);
        v.slice(0, 16).forEach((item, i) => lines.push(`  · [${i}] ${txt(item)}`));
        if (v.length > 16) lines.push(`  · …其余 ${v.length - 16} 项略`);
        return;
      }
      lines.push(`· ${label}：${txt(v)}`);
    };
    if (typeof value === "object") {
      for (const [key, v] of Object.entries(value)) pushField(key, v);
    } else {
      lines.push(`· 结果值：${txt(value)}`);
    }
    return registerAiSnapshot("fengshui.remainder-schools", () => ({
      id: "fengshui.remainder-schools",
      title: `来源：风水诸派工作台 · ${school.label}（本地实算）`,
      text: lines.join(String.fromCharCode(10)),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, result, school.key, school.label, JSON.stringify(values), missing.join("|")]);

  const selector = (
    <div className="pd-tool-group">
      <span className="pd-label">流派 / 工具</span>
      <XQSelect
        ariaLabel="风水其余流派"
        value={school.key}
        options={SCHOOLS.map((s) => ({ value: s.key, label: s.label }))}
        onChange={setSchoolKey}
      />
    </div>
  );

  const settings = (
    <div data-workbench-settings="" className="horosa-pd-toolbar fengshui-remainder-fields">
      {school.fields.map((field) => {
        const blank = isBlankJson(values[field.key]);
        const invalidJson = field.type === "json" && typeof values[field.key] === "string";
        return (
          <div className="pd-tool-group" key={field.key}>
            <span className="pd-label">{field.label}</span>
            {field.type === "select" ? (
              <XQSelect
                ariaLabel={`风水参数 ${field.label}`}
                value={String(values[field.key] ?? "")}
                options={(field.choices ?? []).map((value) => ({ value, label: value || "（空）" }))}
                onChange={(value: string) => setValue(field.key, value)}
              />
            ) : field.type === "boolean" ? (
              <XQCheckbox
                ariaLabel={`风水参数 ${field.label}`}
                checked={Boolean(values[field.key])}
                onChange={(value: boolean) => setValue(field.key, value)}
              />
            ) : field.type === "json" ? (
              <XQTextArea
                aria-label={`风水参数 ${field.label}`}
                className="fengshui-remainder-json"
                placeholder={Array.isArray(field.default) ? "[]（未录入）" : "{}（未录入）"}
                value={typeof values[field.key] === "string" ? values[field.key] : JSON.stringify(values[field.key] ?? null)}
                onChange={(e) => {
                  const text = e.target.value;
                  try {
                    setValue(field.key, text.trim() ? JSON.parse(text) : {});
                  } catch {
                    setValue(field.key, text);
                  }
                }}
              />
            ) : (
              <XQInput
                aria-label={`风水参数 ${field.label}`}
                className="fengshui-remainder-input"
                type={field.type === "number" ? "number" : "text"}
                value={values[field.key] ?? ""}
                onChange={(e) =>
                  setValue(field.key, field.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)
                }
              />
            )}
            {field.type === "json" ? (
              <small className={invalidJson ? "fs-entered-badge is-bad" : blank ? "fs-unentered-badge" : "fs-entered-badge"}>
                {invalidJson ? "JSON 未解析" : blank ? "未录入" : "已录入"}
              </small>
            ) : null}
            {field.hint ? <small className="fengshui-remainder-hint">{field.hint}</small> : null}
          </div>
        );
      })}
    </div>
  );

  const readings = !result.ok ? (
    <ResultFeedback compact error={result.error} />
  ) : (
    <section className="fengshui-school-result" aria-label={`${school.label}结果`}>
      <h4>{school.label}结果</h4>
      {missing.length ? (
        <div className="fs-input-status" role="status" aria-label="未录入输入提示">
          <strong>未取数 / 未判</strong>
          <span>以下输入尚未录入：{missing.join("、")}。相关判读已标为「未判/未取数」。</span>
        </div>
      ) : null}
      {typeof result.value === "object" && result.value && "available" in result.value && (result.value as any).available === false ? (
        <ResultFeedback compact empty="该参数组合暂无法计算，请检查输入。" />
      ) : result.value == null ? (
        <ResultFeedback compact empty="未取数：请补齐该工具或流派的必录参数。" />
      ) : (
        <ResultTree key={school.key} value={maskedValue} />
      )}
    </section>
  );

  return (
    <section className="technique-sub-panel fengshui-remainder-workspace" aria-label="风水其余流派工作台">
      <div className="sub-panel-banner">
        <h3>风水诸派 · 工作台</h3>
        <p>
          乾坤国宝、金锁玉关、紫白飞星等流派与罗盘工具，按所选参数计算。
          计算全部由本地引擎完成。
        </p>
      </div>
      <div className="fengshui-remainder-selector">{selector}</div>
      <TechniqueVisibility.Provider value={techniqueVisible && active}>
        <ResponsiveWorkbench
          title="诸派"
          className="fengshui-remainder-workbench"
          active={active}
          settings={settings}
          stage={readings}
          details={null}
          showDetails={false}
        />
      </TechniqueVisibility.Provider>
    </section>
  );
}
