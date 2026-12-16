import {
  GanZiWuXing,
  ZiCong,
  ZiHai,
  ZiHe,
  ZiList,
  ZiSangHe,
  ZiXing,
  shortTianJiang,
} from "../../platform/liureng/LRConst.js";

export type WuXingKey = "木" | "火" | "土" | "金" | "水";

export function shortJiangName(name: string): string {
  return shortTianJiang(name) || "—";
}

export function wuxingOf(char: string): WuXingKey | "" {
  const key = String(char || "").trim().slice(0, 1);
  const wx = (GanZiWuXing as Record<string, string>)[key];
  return wx === "木" || wx === "火" || wx === "土" || wx === "金" || wx === "水" ? wx : "";
}

const SHENG_MAP: Record<WuXingKey, WuXingKey> = {
  木: "火",
  火: "土",
  土: "金",
  金: "水",
  水: "木",
};

const KE_MAP: Record<WuXingKey, WuXingKey> = {
  木: "土",
  土: "水",
  水: "火",
  火: "金",
  金: "木",
};

export type SiKeRelationTone = "zei" | "ke" | "sheng" | "bi" | "none";

export interface SiKeCellMeta {
  /** 0=一课(干阳), 1=二课(干阴), 2=三课(支阳), 3=四课(支阴) */
  index: number;
  jiang: string;
  up: string;
  down: string;
  proLabel: string;
  proShort: string;
  plainLabel: string;
  plainRole: string;
  relationTag: string;
  relationArrow: string;
  relationTone: SiKeRelationTone;
}

const KE_LABELS = [
  { proLabel: "一课 · 干阳", proShort: "一课", plainLabel: "我之表", plainRole: "问事人外在处境" },
  { proLabel: "二课 · 干阴", proShort: "二课", plainLabel: "我之里", plainRole: "问事人内情后劲" },
  { proLabel: "三课 · 支阳", proShort: "三课", plainLabel: "事之表", plainRole: "对方/所占之事表象" },
  { proLabel: "四课 · 支阴", proShort: "四课", plainLabel: "事之里", plainRole: "对方/事态深层实情" },
] as const;

export function analyzeSiKeRelations(keRaw: string[][] | undefined): SiKeCellMeta[] {
  const rows = Array.isArray(keRaw) ? keRaw : [];
  return [0, 1, 2, 3].map((idx) => {
    const row = rows[idx] || [];
    const jiang = String(row[0] || "");
    const up = String(row[1] || "");
    const down = String(row[2] || "");
    const upWx = wuxingOf(up);
    const downWx = wuxingOf(down);
    let relationTag = "";
    let relationArrow = "";
    let relationTone: SiKeRelationTone = "none";
    if (upWx && downWx) {
      if (KE_MAP[downWx] === upWx) {
        relationTag = "下贼上";
        relationArrow = "↑";
        relationTone = "zei";
      } else if (KE_MAP[upWx] === downWx) {
        relationTag = "上克下";
        relationArrow = "↓";
        relationTone = "ke";
      } else if (SHENG_MAP[upWx] === downWx) {
        relationTag = "上生下";
        relationArrow = "↓";
        relationTone = "sheng";
      } else if (SHENG_MAP[downWx] === upWx) {
        relationTag = "下生上";
        relationArrow = "↑";
        relationTone = "sheng";
      } else if (upWx === downWx) {
        relationTag = "比和";
        relationArrow = "＝";
        relationTone = "bi";
      }
    }
    const meta = KE_LABELS[idx];
    return {
      index: idx,
      jiang,
      up,
      down,
      proLabel: meta.proLabel,
      proShort: meta.proShort,
      plainLabel: meta.plainLabel,
      plainRole: meta.plainRole,
      relationTag,
      relationArrow,
      relationTone,
    };
  });
}

export interface TianJiangGlossaryItem {
  name: string;
  short: string;
  polarity: "吉" | "中" | "凶";
  element: WuXingKey;
  keywords: string;
  plain: string;
}

export const TIAN_JIANG_GLOSSARY: TianJiangGlossaryItem[] = [
  { name: "贵人", short: "贵", polarity: "吉", element: "土", keywords: "尊长 · 提携 · 逢凶化吉", plain: "十二将之首，主贵人相助、高层拍板、体面化解阻力。" },
  { name: "青龙", short: "龙", polarity: "吉", element: "木", keywords: "喜庆 · 财禄 · 升迁", plain: "主喜事、正财、文书升迁与顺畅增长，旺相时尤为吉利。" },
  { name: "六合", short: "合", polarity: "吉", element: "木", keywords: "合作 · 婚姻 · 交易", plain: "主和合撮合、签约成交、感情互动，也主中间人牵线。" },
  { name: "太常", short: "常", polarity: "吉", element: "土", keywords: "衣食 · 宴会 · 稳健", plain: "主日常稳定、酒食礼仪、印绶契约与长久守成。" },
  { name: "太阴", short: "阴", polarity: "吉", element: "金", keywords: "暗助 · 细腻 · 女贵", plain: "主幕后相助、低调稳妥、细心筹划与女性贵人。" },
  { name: "天后", short: "后", polarity: "吉", element: "水", keywords: "庇护 · 家宅 · 柔顺", plain: "主阴德庇护、家庭安宁、后勤稳固与柔和化解。" },
  { name: "天空", short: "空", polarity: "中", element: "土", keywords: "虚浮 · 承诺 · 创意", plain: "主口头空许、虚而不实或创意空想，签约须落纸为安。" },
  { name: "朱雀", short: "雀", polarity: "凶", element: "火", keywords: "文书 · 口舌 · 消息", plain: "主音信、考试文书与表达；受克或休囚时易生口舌是非。" },
  { name: "螣蛇", short: "蛇", polarity: "凶", element: "火", keywords: "虚惊 · 焦虑 · 纠缠", plain: "主心神不宁、虚惊怪梦、反复拉扯，宜稳住心态核实信息。" },
  { name: "勾陈", short: "勾", polarity: "凶", element: "土", keywords: "争执 · 拖延 · 田土", plain: "主滞留牵绊、对峙争讼或房产田土事务，推进节奏偏慢。" },
  { name: "白虎", short: "虎", polarity: "凶", element: "金", keywords: "急变 · 压力 · 刚决", plain: "主突发迅猛、硬碰硬与病伤阻压；得制有力时反主果断魄力。" },
  { name: "玄武", short: "玄", polarity: "凶", element: "水", keywords: "隐匿 · 失脱 · 欺瞒", plain: "主暗中变动、信息不透明、防失物或小人暗算，宜留心底牌。" },
];

export const TIAN_JIANG_BY_NAME: Record<string, TianJiangGlossaryItem> = Object.fromEntries(
  TIAN_JIANG_GLOSSARY.map((item) => [item.name, item]),
);

export const PAN_STYLE_PLAIN: Record<string, string> = {
  伏吟式: "天地重叠，事态偏滞留守旧、原地反复，宜静守待时，不宜冒进。",
  反吟式: "天地相冲，局势变动反复、进退拉锯，须防突发反转与来回折腾。",
  进连茹式: "三传顺步递进，节奏层层推进，宜顺势而为、逐步扩大成果。",
  退连茹式: "步步回撤内收，适合复盘收尾、退守保本，不宜急于扩张。",
  进间传式: "跨步向前跳跃推进，中间有阶段跨越，注意衔接关键节点。",
  退间传式: "间隔回退整理，旧事易被翻出复议，宜查漏补缺。",
  顺三合式: "气机成党汇聚，合作聚力之象明显，适合联合多方成事。",
  逆三合式: "反向聚势，多因外部牵动或旧缘再合而聚，宜理顺主次。",
  生胎式: "孕育萌发之象，处于新阶段筹备起步期，重在培根蓄势。",
  病胎式: "初萌而带疲态，构想虽起但资源偏紧，须补足短板再行。",
  四墓覆生式: "气机受掩受困，信息易被遮蔽或拖延，宜主动破开迷雾。",
  四绝体式: "旧局将尽、新局未开，适合断舍离与重整方向，忌恋旧硬撑。",
};

export function plainWangShuaiHint(ws: string): string {
  switch (ws) {
    case "旺":
      return "得月令当权，力量最充沛";
    case "相":
      return "得月令生扶，顺势有助力";
    case "休":
      return "退气平缓，宜稳不宜强求";
    case "囚":
      return "受令牵制，推进偏吃力";
    case "死":
      return "失令偏弱，宜借外力或待时";
    default:
      return "";
  }
}

export function plainStageRole(index: number): { tag: string; plain: string } {
  if (index === 0) return { tag: "初传 · 发用", plain: "事情起因 / 眼下破局点" };
  if (index === 1) return { tag: "中传 · 移易", plain: "中间演变 / 关键过程" };
  return { tag: "末传 · 归计", plain: "最终落脚 / 走势归宿" };
}

export function plainLinkLabel(rel: string): string {
  switch (rel) {
    case "生":
      return "顺生推进";
    case "克":
      return "阻克转折";
    case "生入":
      return "反生回助";
    case "克入":
      return "受制反克";
    case "比和":
      return "平和延续";
    default:
      return rel;
  }
}

export function branchRelationTag(selectedBranch: string, targetBranch: string): string {
  const s = String(selectedBranch || "").trim().slice(0, 1);
  const t = String(targetBranch || "").trim().slice(0, 1);
  if (!s || !t || s === t) return "";
  if (!(ZiList as string[]).includes(s) || !(ZiList as string[]).includes(t)) return "";
  if ((ZiCong as Record<string, string>)[s] === t) return "冲";
  if ((ZiHe as Record<string, string>)[s] === t) return "合";
  const sanhe = (ZiSangHe as Record<string, string[]>)[s];
  if (Array.isArray(sanhe) && sanhe.includes(t)) return "三合";
  const xing = (ZiXing as Record<string, string | string[]>)[s];
  if (Array.isArray(xing) ? xing.includes(t) : xing === t) return "刑";
  if ((ZiHai as Record<string, string>)[s] === t) return "害";
  return "";
}

export const LIUREN_QUICK_GUIDE = [
  {
    title: "① 天地盘（大环境与时空底座）",
    summary: "外圈大字是「天盘神」，右下小字是固定不动的「地盘位」，顶上古铜字是「十二天将」。把当令「月将」加在「占时」之上转动一圈，整张时空局就立起来了。",
  },
  {
    title: "② 四课（我与对方的表里实情）",
    summary: "按古法从右往左看：一课(干阳)·二课(干阴)代表「我」的外在处境与内心后劲；三课(支阳)·四课(支阴)代表「对方/所问之事」的表面与底牌。带朱砂「↑下贼上」或「↓上克下」的位置，就是矛盾爆发点。",
  },
  {
    title: "③ 三传（事情的起、承、结时间线）",
    summary: "从四课矛盾中按「九宗门」挑出三步演进：初传（发用）看起因和眼前第一动向，中传看中途变化与波折，末传看最终结果归宿。配合月令旺衰与递生递克，一眼知顺逆。",
  },
  {
    title: "④ 旬空、月将与怎么点盘",
    summary: "带「空」徽记代表旬空（事多虚浮、延迟或待出空应验）。点击天地盘任意一宫、四课或三传，都会自动点亮冲合关联宫位，并弹出今义与古籍并呈的「宫神精判卡」。",
  },
] as const;
