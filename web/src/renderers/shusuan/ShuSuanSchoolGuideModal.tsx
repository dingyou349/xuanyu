import { useMemo, useState } from "react";
import { BookOpen, Compass, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { AdaptiveDialog } from "../../components/ui/adaptive-dialog";
import type { ShuSuanSchool } from "./shusuanConstants";

interface SchoolGuideEntry {
  id: ShuSuanSchool;
  subschool?: string;
  name: string;
  precision: string;
  summary: string;
  focus: string;
}

interface SchoolGuideGroup {
  key: string;
  title: string;
  entries: SchoolGuideEntry[];
}

const GUIDE_GROUPS: readonly SchoolGuideGroup[] = [
  {
    key: "starter",
    title: "入门速览 · 快速把握一生格局",
    entries: [
      {
        id: "fendjing",
        name: "鬼谷分定经",
        precision: "年干 × 时干",
        summary: "以两头钳百格诗诀定人生总纲，1 分钟读懂基业、兄弟、婚姻与晚景。",
        focus: "适合初次接触数算、先看宏观命格气象",
      },
      {
        id: "canping",
        name: "邵子参评数",
        precision: "出生四柱",
        summary: "汇总四柱数理，对照顺逆两路本命断语，并列出 1–120 岁大运流年条文。",
        focus: "适合按虚岁回看过去与推演流年起伏",
      },
    ],
  },
  {
    key: "ke-precision",
    title: "考刻精断 · 逐刻校对细节条文",
    entries: [
      {
        id: "shaozi",
        name: "邵子神数",
        precision: "需考刻定分",
        summary: "四位起数配六十四钥匙，七言古诗直断性情、境遇与元会运世。",
        focus: "推荐在盘面顶部逐刻试算核对六亲",
      },
      {
        id: "tieban",
        name: "铁板神数",
        precision: "需考刻定分",
        summary: "集扣入法、算盘打数与十二宫条文于一体，兼具八步大运与考刻框架。",
        focus: "适合精查十二宫与早年中年关键节点",
      },
      {
        id: "beiji",
        name: "北极神数",
        precision: "需考刻定分",
        summary: "由年时起刻推演九项生活主题条文与八步大运，侧重家亲财官。",
        focus: "适合聚焦家宅六亲与财官走势",
      },
      {
        id: "chunzi",
        name: "蠢子数",
        precision: "需考刻定分",
        summary: "合二十八宿缠度与干支密码，列出多组诗词候选供交叉印证。",
        focus: "适合对照宿度意象与多候选条文参研",
      },
    ],
  },
  {
    key: "hexagram-flow",
    title: "易卦流年 · 卦象爻辞与星图推运",
    entries: [
      {
        id: "heluo",
        name: "河洛理数",
        precision: "出生四柱",
        summary: "以天数地数起先天卦与后天卦，借元堂爻辞下钻大限、流年、流月与流日。",
        focus: "最适合有周易基础、看人生前后半程转折",
      },
      {
        id: "nanji",
        name: "南极神数",
        precision: "出生四柱",
        summary: "按宫部宿度起局，呈现各宫断语、大运步序与星图密码。",
        focus: "适合观宫部脉络与大运节奏",
      },
    ],
  },
  {
    key: "zhengchuan",
    title: "古籍正传 · 五门传统演算原法",
    entries: [
      {
        id: "zhengchuan",
        subschool: "tieban",
        name: "神数正传 · 铁板",
        precision: "生辰 + 求测时",
        summary: "完整展示月时起数、十二辟卦与十步本命推算链，并列 108 岁流年。",
        focus: "适合研习传统十步推演过程",
      },
      {
        id: "zhengchuan",
        subschool: "shaozi",
        name: "神数正传 · 邵子",
        precision: "生辰 + 父母龄",
        summary: "依父母生龄与元运起先后天命卦、三命数与装卦断辞。",
        focus: "适合按古法结合双亲年岁起卦",
      },
      {
        id: "zhengchuan",
        subschool: "dading",
        name: "神数正传 · 大定",
        precision: "出生四柱",
        summary: "推演七位策数与四十五除古法，并带流年岁运与死月扫描。",
        focus: "适合研读皇极大定策数体系",
      },
      {
        id: "zhengchuan",
        subschool: "liuqin",
        name: "神数正传 · 六亲",
        precision: "生辰 + 演算时",
        summary: "以十二宫旬遁推六亲属相、妻室姓氏线索与玄机变卦。",
        focus: "适合专题查验六亲属相与姓氏线索",
      },
      {
        id: "zhengchuan",
        subschool: "xinyi",
        name: "神数正传 · 铁算心易",
        precision: "刻数 × 八宫",
        summary: "免复杂前置，直接按八刻分命、八宫项声与性情余数查表。",
        focus: "适合即时查表对照刻宫项声",
      },
    ],
  },
];

export interface ShuSuanSchoolGuideModalProps {
  open: boolean;
  onClose: () => void;
  activeSchool: ShuSuanSchool;
  zhengchuanSchool?: string;
  onSelectSchool: (school: ShuSuanSchool) => void;
  onSelectZhengchuanSchool?: (subschool: string) => void;
}

export function ShuSuanSchoolGuideModal({
  open,
  onClose,
  activeSchool,
  zhengchuanSchool,
  onSelectSchool,
  onSelectZhengchuanSchool,
}: ShuSuanSchoolGuideModalProps) {
  const [query, setQuery] = useState("");
  const current = activeSchool === "zhengguan" ? "zhengchuan" : activeSchool;

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return GUIDE_GROUPS;
    return GUIDE_GROUPS.map((group) => ({
      ...group,
      entries: group.entries.filter((item) =>
        `${item.name} ${item.precision} ${item.summary} ${item.focus}`.toLowerCase().includes(q),
      ),
    })).filter((group) => group.entries.length > 0);
  }, [query]);

  return (
    <AdaptiveDialog
      open={open}
      onClose={onClose}
      width={760}
      popupClassName="shusuan-guide-modal-popup"
      title={
        <span className="inline-flex items-center gap-2">
          <Compass size={16} aria-hidden="true" />
          <span>数算九派图谱导览</span>
        </span>
      }
      subtitle="按出生时刻精度与阅读目标挑选适合你的数算门派，点击卡片即可切换"
    >
      <div className="shusuan-guide-body">
        <div className="shusuan-search-wrap">
          <Search size={14} className="shusuan-search-icon" aria-hidden="true" />
          <Input
            unstyled
            type="search"
            className="shusuan-search-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索门派名称、考刻、易卦、流年或六亲…"
            aria-label="搜索数算门派"
          />
        </div>

        {filteredGroups.length === 0 ? (
          <p className="nanji-empty">未找到匹配的门派，可清空关键词浏览全部九派。</p>
        ) : (
          filteredGroups.map((group) => (
            <section key={group.key} aria-label={group.title}>
              <h3 className="shusuan-guide-section-title">{group.title}</h3>
              <div className="shusuan-guide-grid">
                {group.entries.map((entry) => {
                  const isActive = entry.subschool
                    ? current === "zhengchuan" && zhengchuanSchool === entry.subschool
                    : current === entry.id;
                  return (
                    <button
                      key={`${entry.id}-${entry.subschool || "main"}`}
                      type="button"
                      className="shusuan-guide-card"
                      data-active={isActive ? "true" : undefined}
                      aria-current={isActive ? "true" : undefined}
                      onClick={() => {
                        if (entry.subschool) {
                          onSelectZhengchuanSchool?.(entry.subschool);
                        }
                        onSelectSchool(entry.id);
                        onClose();
                      }}
                    >
                      <div className="shusuan-guide-card-head">
                        <span className="shusuan-guide-card-name">
                          {entry.name}
                          {isActive ? " · 当前" : ""}
                        </span>
                        <span className="shusuan-guide-card-tag">{entry.precision}</span>
                      </div>
                      <p className="shusuan-guide-card-desc">{entry.summary}</p>
                      <span className="shusuan-guide-card-foot inline-flex items-center gap-1">
                        <BookOpen size={11} aria-hidden="true" />
                        <span>{entry.focus}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>
    </AdaptiveDialog>
  );
}
