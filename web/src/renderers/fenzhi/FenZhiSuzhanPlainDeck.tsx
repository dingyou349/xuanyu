import { useMemo } from "react";
import { Compass, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlanetIcon } from "@/components/shared/PlanetIcon";
import { FourSymbolsIcon, LunarMansionIcon, WuXingIcon } from "@/components/shared/EasternSymbolIcon";
import { StudioReadingCard, StudioReadingDeck } from "../../components/workbench";
import type { SuZhanMansionFact, SuZhanWorkbenchModel } from "../suzhan/SuZhanPanel";
import type { SolarTermItem } from "./fenZhiEngine";
import { getSolarTermRichMeta } from "./fenzhiPlainCopy";
import { PLANET_ZH } from "../astro/astroConstants";

interface FourSymbolGroup {
  id: "east" | "north" | "west" | "south";
  title: string;
  season: string;
  element: string;
  mansions: readonly string[];
}

const FOUR_SYMBOLS: readonly FourSymbolGroup[] = [
  { id: "east", title: "东方苍龙", season: "春 · 生发", element: "木", mansions: ["角", "亢", "氐", "房", "心", "尾", "箕"] },
  { id: "north", title: "北方玄武", season: "冬 · 伏藏", element: "水", mansions: ["斗", "牛", "女", "虚", "危", "室", "壁"] },
  { id: "west", title: "西方白虎", season: "秋 · 肃敛", element: "金", mansions: ["奎", "娄", "胃", "昴", "毕", "觜", "参"] },
  { id: "south", title: "南方朱雀", season: "夏 · 升明", element: "火", mansions: ["井", "鬼", "柳", "星", "张", "翼", "轸"] },
];

const KEY_BODY_MATCHERS: ReadonlyArray<{ key: string; label: string; ids: readonly string[] }> = [
  { key: "Sun", label: "太阳", ids: ["Sun"] },
  { key: "Moon", label: "月亮", ids: ["Moon"] },
  { key: "Asc", label: "命度 / 上升", ids: ["Asc", "ASC", "Ascendant"] },
  { key: "MC", label: "中天 MC", ids: ["MC", "Midheaven"] },
];

export interface FenZhiSuzhanPlainDeckProps {
  selectedTerm: string;
  termRow?: SolarTermItem;
  yearLabel: string;
  placeName: string;
  slots: SuZhanWorkbenchModel;
  onSwitchPro: () => void;
  onAskPrompt: (prompt: string) => void;
}

function findBodyEntry(
  mansionFacts: SuZhanMansionFact[],
  ids: readonly string[],
): { mansion: string; line: string; retrograde: boolean } | null {
  for (const fact of mansionFacts) {
    for (let i = 0; i < fact.planets.length; i += 1) {
      const planet = fact.planets[i];
      if (ids.includes(planet.id)) {
        return {
          mansion: fact.name,
          line: fact.planetLines[i] || `${PLANET_ZH[planet.id] ?? planet.id}入${fact.name}宿`,
          retrograde: planet.retrograde,
        };
      }
    }
  }
  return null;
}

export function FenZhiSuzhanPlainDeck({
  selectedTerm,
  termRow,
  yearLabel,
  placeName,
  slots,
  onSwitchPro,
  onAskPrompt,
}: FenZhiSuzhanPlainDeckProps) {
  const rich = getSolarTermRichMeta(selectedTerm);

  const factByName = useMemo(() => {
    const map = new Map<string, SuZhanMansionFact>();
    for (const fact of slots.mansionFacts) map.set(fact.name, fact);
    return map;
  }, [slots.mansionFacts]);

  const keyEntries = useMemo(
    () =>
      KEY_BODY_MATCHERS.map((matcher) => ({
        ...matcher,
        hit: findBodyEntry(slots.mansionFacts, matcher.ids),
      })),
    [slots.mansionFacts],
  );

  const quadrantSummary = useMemo(() => {
    return FOUR_SYMBOLS.map((group) => {
      const items = group.mansions.map((name) => factByName.get(name) ?? null);
      const planetCount = items.reduce((acc, item) => acc + (item?.planets.length ?? 0), 0);
      return { ...group, items, planetCount };
    });
  }, [factByName]);

  const dominantQuadrant = useMemo(() => {
    const sorted = quadrantSummary.toSorted((a, b) => b.planetCount - a.planetCount);
    return sorted[0]?.planetCount ? sorted[0] : null;
  }, [quadrantSummary]);

  const aiPrompts = useMemo(() => {
    const sunHit = keyEntries.find((item) => item.key === "Sun")?.hit;
    const moonHit = keyEntries.find((item) => item.key === "Moon")?.hit;
    const anchorSummary = [
      sunHit ? `太阳入${sunHit.mansion}宿（${sunHit.line}）` : null,
      moonHit ? `月亮入${moonHit.mansion}宿（${moonHit.line}）` : null,
      dominantQuadrant ? `四象以${dominantQuadrant.title}聚星最盛（${dominantQuadrant.planetCount}颗）` : null,
    ]
      .filter(Boolean)
      .join("；");
    const stamp = termRow?.time ? `${yearLabel} ${selectedTerm}（${termRow.time}，${placeName}）` : `${yearLabel} ${selectedTerm}（${placeName}）`;
    return [
      {
        id: "sun-moon-su",
        label: `解读${selectedTerm}日月入宿`,
        prompt: `请结合${stamp}的真实二十八宿宿盘${anchorSummary ? `（${anchorSummary}）` : ""}，用通俗清晰的语言解读太阳与月亮入宿的天象特征与本季重点提示。`,
      },
      {
        id: "four-symbols",
        label: "四象聚星气象分析",
        prompt: `请结合${stamp}宿盘的四象星宿分布${dominantQuadrant ? `（${dominantQuadrant.title}聚星 ${dominantQuadrant.planetCount} 颗）` : ""}，分析本节气东方苍龙、北方玄武、西方白虎、南方朱雀的气机强弱与顺应策略。`,
      },
      {
        id: "east-west-compare",
        label: "宿盘与西占交节互参",
        prompt: `请把${stamp}的东方二十八宿宿盘与西方太阳交节星盘结合对照，提炼三条本季最值得关注的趋势与节奏建议。`,
      },
    ];
  }, [keyEntries, dominantQuadrant, termRow?.time, yearLabel, selectedTerm, placeName]);

  // 原版 SZConst：0 = 圆形盘，1 = 方形盘
  const isRound = Number(slots.options.szshape) === 0;

  return (
    <StudioReadingDeck
      testId="fenzhi-plain-suzhan-deck"
      ariaLabel={`${selectedTerm}简明二十八宿导读舱`}
      proSwitchPrompt={{
        text: "查看完整宿界距星度、宫宿落度表、果老神煞与原始快照？",
        buttonLabel: "切换专业分至",
        onSwitch: onSwitchPro,
      }}
    >
      <StudioReadingCard
        eyebrow={`二十八宿交节实盘 · ${selectedTerm}`}
        title={dominantQuadrant ? `星气聚于${dominantQuadrant.title}` : `${selectedTerm}交节星宿气象`}
        extra={
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => slots.updateOptions({ szshape: isRound ? 1 : 0 })}
          >
            <Compass size={13} aria-hidden="true" />
            <span>{isRound ? "切回方盘" : "切换圆盘"}</span>
          </Button>
        }
      >
        <p className="fenzhi-plain-paragraph">
          以「{selectedTerm}」实算交节时刻（
          <span className="xy-telemetry-num">{termRow?.time ?? "待实算"}</span>
          ）起二十八宿实盘，将周天星曜落入四象二十八宿界，直观观察本季日月归宿与四方星气聚散。
        </p>
        {rich.cardinal && <p className="fenzhi-plain-callout">{rich.cardinal.mundaneRole}</p>}
      </StudioReadingCard>

      <StudioReadingCard
        eyebrow="日月与关键星曜入宿"
        title={slots.ready ? "核心落宿一目了然" : slots.loading ? "正在排定二十八宿…" : "宿盘暂无数据"}
      >
        {slots.ready ? (
          <div className="fenzhi-anchor-grid">
            {keyEntries.map((item) => (
              <div key={item.key} className="fenzhi-anchor-box">
                <span className="fenzhi-anchor-k inline-flex items-center gap-1">
                  <PlanetIcon planet={item.key} size={13} />
                  <span>{item.label}</span>
                </span>
                <strong className="fenzhi-anchor-v inline-flex items-center gap-1.5">
                  {item.hit ? (
                    <>
                      <LunarMansionIcon mansion={item.hit.mansion} size={16} tone="wuxing" />
                      <span>{item.hit.mansion}宿</span>
                    </>
                  ) : "暂无数据"}
                </strong>
                <small className="xy-telemetry-num">
                  {item.hit ? `${item.hit.line}${item.hit.retrograde ? " · 逆行" : ""}` : "本盘未落显"}
                </small>
              </div>
            ))}
          </div>
        ) : (
          <p className="fenzhi-plain-paragraph">{slots.statusText}</p>
        )}
      </StudioReadingCard>

      <StudioReadingCard
        eyebrow="四象二十八宿实算分布"
        title={slots.ready ? "苍龙 · 玄武 · 白虎 · 朱雀" : "等待实算二十八宿宿界"}
      >
        {slots.ready && slots.mansionFacts.length === 28 ? (
          <div className="fenzhi-suzhan-quadrants">
            {quadrantSummary.map((group) => (
              <div key={group.id} className="fenzhi-suzhan-quadrant">
                <div className="fenzhi-suzhan-quadrant-head">
                  <strong className="inline-flex items-center gap-1.5">
                    <FourSymbolsIcon symbol={group.id} size={20} tone="wuxing" />
                    <span>{group.title}</span>
                  </strong>
                  <span className="inline-flex items-center gap-1">
                    {group.season} · <WuXingIcon wuxing={group.element} size={12} tone="wuxing" />{group.element}
                  </span>
                  <span className="fenzhi-suzhan-quadrant-count xy-telemetry-num">
                    {group.planetCount} 星
                  </span>
                </div>
                <div className="fenzhi-suzhan-mansion-row">
                  {group.mansions.map((name) => {
                    const fact = factByName.get(name);
                    const count = fact?.planets.length ?? 0;
                    const detailText = fact?.planetLines.length ? fact.planetLines.join("、") : "无星曜入宿";
                    return (
                      <div
                        key={name}
                        data-suzhan-mansion={name}
                        className={`fenzhi-suzhan-mansion-chip${count > 0 ? " has-planets" : ""}`}
                        title={`${name}宿（${fact?.width != null ? `宽 ${fact.width.toFixed(1)}°` : "宿宽暂无数据"}）：${detailText}`}
                      >
                        <LunarMansionIcon mansion={name} size={14} tone={count > 0 ? "wuxing" : "muted"} />
                        <span className="fenzhi-suzhan-mansion-name">{name}</span>
                        {count > 0 && (
                          <span className="fenzhi-suzhan-mansion-dots xy-telemetry-num">
                            {fact?.planetLines.slice(0, 2).map((line) => line.slice(0, 1)).join("")}
                            {count > 2 ? `+${count - 2}` : ""}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="fenzhi-plain-paragraph">
            {slots.loading ? "正在计算二十八宿距星与入宿度…" : "二十八宿分布：暂无数据"}
          </p>
        )}
      </StudioReadingCard>

      <StudioReadingCard eyebrow="灵枢 AI · 宿盘速问" title="一键合参星宿与节气">
        <div className="fenzhi-ai-prompt-list">
          {aiPrompts.map((chip) => (
            <Button
              key={chip.id}
              type="button"
              size="sm"
              variant="outline"
              className="fenzhi-ai-prompt-btn"
              onClick={() => onAskPrompt(chip.prompt)}
            >
              <Sparkles size={13} aria-hidden="true" />
              <span>{chip.label}</span>
            </Button>
          ))}
        </div>
      </StudioReadingCard>

      <details className="fenzhi-plain-snapshot-box">
        <summary>展开原盘宿占文本快照</summary>
        <pre className="suzhan-snapshot" data-testid="suzhan-snapshot">
          {slots.snapshotText || "暂无数据"}
        </pre>
      </details>
    </StudioReadingDeck>
  );
}
