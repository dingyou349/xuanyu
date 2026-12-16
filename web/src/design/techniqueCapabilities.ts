import type { IconName } from "./icons";
import { TECHNIQUE_MENU, type TechniqueMenuId } from "./techniqueMenu";
import {
  DEDICATED_PAGE_BASE,
  KIND_LOOKUP,
  SUBTAB_CAPABILITY_OVERRIDES,
  TECHNIQUE_UI_CAPABILITIES,
} from "./techniqueCapabilitiesMatrix";

/**
 * 29 门技法统一 UI / 输入 / 工具栏 / AI / 导出能力真值表与解析入口。
 *
 * 新技法接入 `DECLARED_MENU` 时必须先注册到 `TechniqueMenuId`，
 * `Record<TechniqueMenuId, TechniqueUiCapabilities>` 在编译期强制声明全部 UI 能力，
 * 杜绝跨技法控件、参数、设置域或文案串台。
 */

export type TechniqueTimeKind = "natal" | "event" | "date" | "none";
export type TechniqueSettingsDomain =
  | "astro"
  | "astro-wheel-style"
  | "chinese-calendar"
  | "zeri"
  | "general";
export type TechniqueTimeSource = "profile" | "now" | "none";
export type TechniqueAiMode = "natal-multi" | "single-technique" | "none";
export type TechniqueSaveRecordType = "chart" | "case" | "none";

export interface TechniqueUiCapabilities {
  timeKind: TechniqueTimeKind;
  /** 启动或新建空白排盘时的默认时间来源：本命取档案生辰，事占/择日/历法一律取当下时刻。 */
  defaultTimeSource: TechniqueTimeSource;
  /** 盘面发起 AI 分析时的默认挂载模式：本命支持多体系合参，事占/择日/历法/塔罗/风水仅单盘单技法。 */
  aiMode: TechniqueAiMode;
  /** 保存记录默认归类（本命命盘 vs 事占/起课案例）。 */
  saveRecordType: TechniqueSaveRecordType;
  requiresLocation: boolean;
  requiresGender: boolean;
  /** 仅中式真太阳时技法为 true；西洋占星/印占/3D星盘/分至/七政UT/宿占/东亚直算严禁开启，避免破坏标准 UT。 */
  usesTrueSolarTime: boolean;
  /** 仅西占/印占/宿占/诸方等消费分宫制与黄道口径的技法为 true（控制 hsys / zodiacal 读写与展示）。 */
  usesAstroHouseZodiac: boolean;
  supportsDualPersonInput: boolean;
  /** 仅西洋占星本命工作台为 true（挂载单盘 / 双人合盘 / 推运对比条）。 */
  supportsAstroCompareBar: boolean;
  /** 允许顶栏/输入页切换档案并按档案生辰重排（事占/择日/交互/静表为 false，防误覆起课）。 */
  supportsProfileSwitch: boolean;
  supportsInputForm: boolean;
  supportsRecalculate: boolean;
  supportsSave: boolean;
  supportsExport: boolean;
  exportContentModule?: string;
  settingsDomains: readonly TechniqueSettingsDomain[];
  formFootNote: string;
  submitLabel: string;
  ctaIcon: IconName;
  saveLabel: string;
}

export interface TechniqueTimeLabels {
  sectionTitle: string;
  mastheadBadge: string;
  dateTimeLabel: string;
  pickerTitle: string;
  yearPickerTitle: string;
  locationLabel: string;
  editAction: string;
  newAction: string;
  newNotice: string;
  recalcHintPrefix: string;
  exportTimePrefix: string;
  aiPromptTimeLabel: string;
}

export { DEDICATED_PAGE_BASE, TECHNIQUE_UI_CAPABILITIES };

const VALID_MENU_ID_SET = new Set<string>(TECHNIQUE_MENU.map((m) => m.id));
const MENU_OWNED_KINDS = new Map<TechniqueMenuId, Set<string>>(
  TECHNIQUE_MENU.map((m) => [
    m.id,
    new Set<string>([m.kind, ...(m.subtabs ?? []).map((s) => s.kind)].filter((v): v is string => Boolean(v))),
  ]),
);

export function isValidTechniqueMenuId(id?: string | null): id is TechniqueMenuId {
  return Boolean(id && VALID_MENU_ID_SET.has(id));
}

export function lookupTechniqueByKind(kind?: string | null): { menuId: TechniqueMenuId; subtabId?: string } | undefined {
  if (!kind) return undefined;
  return KIND_LOOKUP[kind];
}

export function resolveTechniqueCapabilities(input: {
  menuId?: string | null;
  subtabId?: string | null;
  kind?: string | null;
}): TechniqueUiCapabilities {
  const mappedFromKind = input.kind ? KIND_LOOKUP[input.kind] : undefined;
  const validMenuId = isValidTechniqueMenuId(input.menuId) ? input.menuId : undefined;
  const menuOwnsKind =
    !validMenuId || !input.kind || !mappedFromKind || mappedFromKind.menuId === validMenuId ||
    Boolean(MENU_OWNED_KINDS.get(validMenuId)?.has(input.kind));
  const resolvedMenuId: TechniqueMenuId | undefined = menuOwnsKind
    ? (validMenuId ?? mappedFromKind?.menuId)
    : mappedFromKind.menuId;
  if (!resolvedMenuId) return DEDICATED_PAGE_BASE;

  const base = TECHNIQUE_UI_CAPABILITIES[resolvedMenuId];
  const resolvedSubtab = (menuOwnsKind ? input.subtabId : undefined) || mappedFromKind?.subtabId;
  const patch = resolvedSubtab ? SUBTAB_CAPABILITY_OVERRIDES[resolvedMenuId]?.[resolvedSubtab] : undefined;
  const merged = patch ? { ...base, ...patch } : base;

  // 独立推运 kind（如 secondary / solarreturn）经模块表单直选时允许输入与重算。
  if (resolvedMenuId === "direction" && input.kind && input.kind !== "astrology" && input.kind !== "direction") {
    return { ...merged, supportsInputForm: true, supportsRecalculate: true };
  }
  return merged;
}

export function techniqueTimeLabels(timeKind: TechniqueTimeKind): TechniqueTimeLabels {
  if (timeKind === "natal") {
    return {
      sectionTitle: "出生资料",
      mastheadBadge: "本命基准",
      dateTimeLabel: "出生时间",
      pickerTitle: "出生日期与时刻滚动选择器",
      yearPickerTitle: "出生年份选择",
      locationLabel: "出生地点",
      editAction: "改生辰",
      newAction: "新命盘",
      newNotice: "已新建空白命盘：默认取此刻，可直接排盘，或改回当前主档案。",
      recalcHintPrefix: "按已录生辰重排 ",
      exportTimePrefix: "出生",
      aiPromptTimeLabel: "公历生辰",
    };
  }
  if (timeKind === "date") {
    return {
      sectionTitle: "日期设置",
      mastheadBadge: "日期基准",
      dateTimeLabel: "查询日期",
      pickerTitle: "日期与时刻滚动选择器",
      yearPickerTitle: "年份选择",
      locationLabel: "查询地点",
      editAction: "改日期",
      newAction: "重选日期",
      newNotice: "已重置为今日日期，可直接查看或调整时段。",
      recalcHintPrefix: "按所选日期刷新 ",
      exportTimePrefix: "日期",
      aiPromptTimeLabel: "查询日期",
    };
  }
  return {
    sectionTitle: "起课资料",
    mastheadBadge: "起课时刻",
    dateTimeLabel: "起课时间",
    pickerTitle: "起课日期与时刻滚动选择器",
    yearPickerTitle: "起课年份选择",
    locationLabel: "起课地点",
    editAction: "改起课时间",
    newAction: "新起一局",
    newNotice: "已新建空白起课：默认取此刻，可直接起局。",
    recalcHintPrefix: "按当前起课时间重排 ",
    exportTimePrefix: "起课",
    aiPromptTimeLabel: "起盘时间",
  };
}
