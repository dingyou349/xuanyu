import { FieldSelect } from "../../components/shared/FieldSelect";
import { MotionCollapse } from "../../components/motion/MotionPrimitives";
import { TechniqueTabList } from "../../components/workbench/TechniqueTabList";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SCHOOL_NAV, type ShuSuanSchool } from "./shusuanConstants";

const ZHENGCHUAN_SUBSCHOOLS: ReadonlyArray<{
  id: string;
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  { id: "tieban", label: "铁板神数", shortLabel: "铁板正传", hint: "月时起数 · 十二辟卦 · 12000 条文" },
  { id: "shaozi", label: "邵子神数", shortLabel: "邵子正传", hint: "先后天命卦 · 三命数 · 装卦" },
  { id: "dading", label: "大定神数", shortLabel: "大定正传", hint: "七位策数 · 四十五除 · 死月扫描" },
  { id: "liuqin", label: "六亲属相姓氏断", shortLabel: "六亲正传", hint: "十二宫旬遁 · 妻室姓氏 · 玄机卦" },
  { id: "xinyi", label: "铁算心易（查询）", shortLabel: "铁算心易", hint: "八刻分命 · 项声查表层" },
];

const SCHOOL_HINTS: Record<string, string> = {
  shaozi: "邵子神数 · 四位起数与七言诗条文",
  tieban: "铁板神数 · 考时定刻、十二宫条文与框架层",
  fendjing: "推荐入门 · 鬼谷两头钳（年干×时干百格，1分钟看懂宏观格局）",
  beiji: "北极神数 · 年时起刻、九项条文与八步大运",
  nanji: "南极神数 · 宫部条文、大运与星图宿度",
  chunzi: "蠢子数 · 二十八宿缠度与诗词候选",
  canping: "邵子参评数 · 顺逆本命数与 1–120 岁流年岁运",
  heluo: "推荐入门 · 河洛理数（以易经先后天卦与元堂爻辞推命）",
  zhengchuan: "神数正传 · 铁板 / 邵子 / 大定 / 六亲 / 心易五门正传",
};

const schoolItems = SCHOOL_NAV.map(({ id, label }) => ({
  value: id,
  label,
  title: SCHOOL_HINTS[id] ?? label,
}));

const zhengchuanOptions = ZHENGCHUAN_SUBSCHOOLS.map((sub) => ({
  value: sub.id,
  label: sub.shortLabel,
  title: sub.hint,
}));

export interface ShuSuanSchoolBarProps {
  activeSchool: ShuSuanSchool;
  onSelectSchool: (school: ShuSuanSchool) => void;
  zhengchuanSchool?: string;
  onSelectZhengchuanSchool?: (subschool: string) => void;
  compact: boolean;
  /** Hide the 9-school bar when routed via top workbench subtabs or outer mobile switcher. */
  hideSchoolNav?: boolean;
}

/**
 * Low-profile Apple iOS 27 horizontal rail for ShuSuan's 9 schools
 * plus a spring-expanding sliding SegmentedControl for 神数正传's 5 sub-schools.
 * Preserves semantic `navigation "数算技法导航"` and mobile `combobox "数算技法"` contracts.
 */
export function ShuSuanSchoolBar({
  activeSchool,
  onSelectSchool,
  zhengchuanSchool = "tieban",
  onSelectZhengchuanSchool,
  compact,
  hideSchoolNav = false,
}: ShuSuanSchoolBarProps) {
  const value = activeSchool === "zhengguan" ? "zhengchuan" : activeSchool;
  const showZhengchuanSubbar = value === "zhengchuan" && Boolean(onSelectZhengchuanSchool);
  if (hideSchoolNav && !showZhengchuanSubbar) return null;

  return (
    <div className="shusuan-school-bar-wrap">
      {!hideSchoolNav ? (
        <nav
          className="shusuan-school-bar"
          aria-label="数算技法导航"
          data-testid="technique-subtabs"
          data-compact={compact ? "true" : undefined}
        >
          {compact ? (
            <FieldSelect
              ariaLabel="数算技法"
              value={value}
              options={schoolItems}
              onChange={(next) => onSelectSchool(next as ShuSuanSchool)}
            />
          ) : (
            <TechniqueTabList
              label="数算技法列表"
              value={value}
              items={schoolItems}
              onReselect={(next) => onSelectSchool(next as ShuSuanSchool)}
            />
          )}
        </nav>
      ) : null}

      <MotionCollapse open={showZhengchuanSubbar} className="shusuan-zhengchuan-subbar-motion">
        <div className="shusuan-zhengchuan-subbar">
          <span className="shusuan-zhengchuan-subbar-label">正传子派</span>
          <SegmentedControl
            ariaLabel="神数正传流派切换"
            size="sm"
            value={zhengchuanSchool}
            options={zhengchuanOptions}
            onValueChange={(next) => onSelectZhengchuanSchool?.(next)}
            className="shusuan-zhengchuan-segmented"
            buttonClassName="shusuan-zhengchuan-subbtn"
          />
        </div>
      </MotionCollapse>
    </div>
  );
}
