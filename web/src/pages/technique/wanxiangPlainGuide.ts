import type { IconName } from "../../design/icons";
import { WANXIANG_INTENT_TITLE_BY_ID } from "../../design/uiCopy";

export interface IntentAction {
  label: string;
  menuId?: string;
  subtabId?: string;
  page?: "ai";
  quickCast?: boolean;
}

export interface IntentCardSpec {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  icon: IconName;
  primary: IntentAction;
  alternatives: readonly [IntentAction, IntentAction];
}

export const WANXIANG_INTENT_CARDS: readonly IntentCardSpec[] = [
  {
    id: "personality",
    title: WANXIANG_INTENT_TITLE_BY_ID.personality,
    badge: "命理",
    subtitle: "洞察性格特质、潜能倾向与人生节奏",
    icon: "pillars",
    primary: { label: "八字", menuId: "bazi" },
    alternatives: [
      { label: "占星", menuId: "astrochart" },
      { label: "紫微", menuId: "ziwei" },
    ],
  },
  {
    id: "love",
    title: WANXIANG_INTENT_TITLE_BY_ID.love,
    badge: "合盘",
    subtitle: "查看双方契合度、相处模式与关系走势",
    icon: "synastryRings",
    primary: { label: "比较盘", menuId: "relativechart", subtabId: "Comp" },
    alternatives: [
      { label: "关系量化", menuId: "relativechart", subtabId: "Score" },
      { label: "组合盘", menuId: "relativechart", subtabId: "Composite" },
    ],
  },
  {
    id: "decide",
    title: WANXIANG_INTENT_TITLE_BY_ID.decide,
    badge: "占问",
    subtitle: "抽牌或起卦，为眼前之事理清方向",
    icon: "tarotCard",
    primary: { label: "塔罗", menuId: "tarot" },
    alternatives: [
      { label: "六爻", menuId: "guazhan" },
      { label: "奇门起局", quickCast: true },
    ],
  },
  {
    id: "timing",
    title: WANXIANG_INTENT_TITLE_BY_ID.timing,
    badge: "时令",
    subtitle: "查阅每日宜忌、年度运势与吉日参考",
    icon: "auspiciousDay",
    primary: { label: "老黄历", menuId: "calendar", subtabId: "huangli" },
    alternatives: [
      { label: "今年星运", menuId: "direction" },
      { label: "择日", menuId: "zeri" },
    ],
  },
  {
    id: "cosmos",
    title: WANXIANG_INTENT_TITLE_BY_ID.cosmos,
    badge: "观象",
    subtitle: "三维漫游实时天球星官与中外星象史",
    icon: "planetariumDome",
    primary: { label: "天文馆", menuId: "planetarium" },
    alternatives: [
      { label: "3D星盘", menuId: "astrochart3D" },
      { label: "玄学史", menuId: "xuanshi" },
    ],
  },
  {
    id: "ask-ai",
    title: WANXIANG_INTENT_TITLE_BY_ID["ask-ai"],
    badge: "问策",
    subtitle: "结合当前盘面自由提问，即时获得清晰解读",
    icon: "ai",
    primary: { label: "进入智能问策", page: "ai" },
    alternatives: [
      { label: "名人星盘", menuId: "astrodata" },
      { label: "规则速查", menuId: "cntradition" },
    ],
  },
] as const;

export interface SceneFilterSpec {
  id: string;
  label: string;
  icon: IconName;
  entryIds: readonly string[];
}

export const WANXIANG_SCENE_FILTERS: readonly SceneFilterSpec[] = [
  {
    id: "beginner",
    label: "常用精选",
    icon: "star",
    entryIds: ["bazi", "astrochart", "ziwei", "tarot", "relativechart", "calendar", "guazhan", "planetarium", "aianalysis"],
  },
  {
    id: "love",
    label: "感情关系",
    icon: "synastryRings",
    entryIds: ["relativechart", "astrochart", "bazi", "ziwei", "tarot"],
  },
  {
    id: "career",
    label: "事业财运",
    icon: "orbitClock",
    entryIds: ["bazi", "ziwei", "direction", "astrochart", "guolao", "shusuan"],
  },
  {
    id: "divine",
    label: "遇事占卜",
    icon: "hexagram",
    entryIds: ["tarot", "guazhan", "dunjia", "liureng", "cnyibu", "sanshiunited"],
  },
  {
    id: "timing",
    label: "挑好日子",
    icon: "auspiciousDay",
    entryIds: ["calendar", "zeri", "jieqichart", "fengshui"],
  },
  {
    id: "cosmos",
    label: "观星历典",
    icon: "planetariumDome",
    entryIds: ["planetarium", "astrochart3D", "xuanshi", "astrodata", "aianalysis"],
  },
] as const;
