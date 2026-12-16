import { useMemo, useState } from "react";
import { ArrowUpRight, Compass, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ZodiacIcon } from "../../components/shared/ZodiacIcon";
import {
  StudioReadingCard,
  StudioReadingDeck,
  type StudioReadingTabItem,
} from "../../components/workbench";
import type { SolarTermItem } from "./fenZhiEngine";
import type { FenZhiSeasonalChart } from "./fenzhiTypes";
import {
  FENZHI_CARDINAL_META,
  buildFenzhiIngressAiPrompts,
  extractIngressHighlights,
  getSolarTermRichMeta,
} from "./fenzhiPlainCopy";

type IngressPlainTab = "summary" | "aspects" | "ask";

const INGRESS_TABS: readonly StudioReadingTabItem<IngressPlainTab>[] = [
  { value: "summary", label: "天象提要" },
  { value: "aspects", label: "核心相位" },
  { value: "ask", label: "世运追问" },
];

export interface FenZhiPlainIngressDeckProps {
  activeView: "二十四节气" | "星盘" | "宿盘" | "3D盘";
  selectedTerm: string;
  termRow?: SolarTermItem;
  seasonalChart?: FenZhiSeasonalChart | Record<string, unknown> | null;
  seasonLoading?: boolean;
  yearLabel: string;
  placeName: string;
  onOpenView: (term: string, view: "星盘" | "宿盘" | "3D盘") => void;
  onSwitchPro: () => void;
  onAskPrompt: (prompt: string) => void;
}

export function FenZhiPlainIngressDeck({
  activeView,
  selectedTerm,
  termRow,
  seasonalChart,
  seasonLoading = false,
  yearLabel,
  placeName,
  onOpenView,
  onSwitchPro,
  onAskPrompt,
}: FenZhiPlainIngressDeckProps) {
  const [ingressTab, setIngressTab] = useState<IngressPlainTab>("summary");
  const rich = getSolarTermRichMeta(selectedTerm);
  const highlights = useMemo(() => extractIngressHighlights(seasonalChart), [seasonalChart]);
  const promptChips = useMemo(
    () => buildFenzhiIngressAiPrompts(termRow, selectedTerm, highlights, yearLabel, placeName, activeView),
    [termRow, selectedTerm, highlights, yearLabel, placeName, activeView],
  );

  if (activeView === "二十四节气") {
    return (
      <StudioReadingDeck
        testId="fenzhi-plain-overview-deck"
        ariaLabel="简明岁时节气导读"
        proSwitchPrompt={{
          text: "需要配置公元前跨年、恒星岁差或对照原版专业表？",
          buttonLabel: "切换专业分至",
          onSwitch: onSwitchPro,
        }}
      >
        <StudioReadingCard
          eyebrow="分至入门 · 怎么看全年天象"
          title="二分二至定年季，二十四节气观细脉"
        >
          <p className="fenzhi-plain-paragraph">
            传统世运占星与东方历算同以太阳黄经交节瞬间起盘：<strong>春分（0°）</strong>为岁首总纲，
            <strong>夏至（90°）、秋分（180°）、冬至（270°）</strong>分主四季气机流转。点击左侧黄经环或任意节气卡片即可切换详览并直接排盘。
          </p>
          <div className="fenzhi-plain-cardinal-list">
            {(["春分", "夏至", "秋分", "冬至"] as const).map((term) => {
              const meta = FENZHI_CARDINAL_META[term];
              return (
                <button
                  key={term}
                  type="button"
                  className="fenzhi-plain-cardinal-row"
                  onClick={() => onOpenView(term, "星盘")}
                >
                  <div className="fenzhi-plain-cardinal-row-main">
                    <strong>{term}</strong>
                    <span>{meta.roleTitle}</span>
                  </div>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </StudioReadingCard>

        <StudioReadingCard eyebrow="灵枢 AI · 快捷问岁时" title="一键带着实算年表提问">
          <div className="fenzhi-ai-prompt-list">
            {promptChips.map((chip) => (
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
      </StudioReadingDeck>
    );
  }

  if (activeView === "宿盘") {
    return (
      <StudioReadingDeck
        testId="fenzhi-plain-suzhan-deck"
        ariaLabel="简明二十八宿交节导读"
        proSwitchPrompt={{
          text: "需要切换专业斗柄定房、外盘型或展开完整宿占文本快照？",
          buttonLabel: "切换专业分至",
          onSwitch: onSwitchPro,
        }}
      >
        <StudioReadingCard
          eyebrow={`二十八宿交节实盘 · ${selectedTerm}`}
          title="以东方星宿格局看本季气机"
        >
          <p className="fenzhi-plain-paragraph">
            宿盘直接取用「{selectedTerm}」真实交节时刻（
            <span className="xy-telemetry-num">{termRow?.time ?? "待实算"}</span>
            ）与当前经纬度排定二十八宿界与七政四余入宿位置，可与西方交节星盘互参印证。
          </p>
          {rich.cardinal && (
            <p className="fenzhi-plain-callout">{rich.cardinal.mundaneRole}</p>
          )}
        </StudioReadingCard>

        <StudioReadingCard eyebrow="灵枢 AI · 宿盘速问" title="一键合参星宿与节气">
          <div className="fenzhi-ai-prompt-list">
            {promptChips.map((chip) => (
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
      </StudioReadingDeck>
    );
  }

  // activeView === "星盘"
  return (
    <StudioReadingDeck<IngressPlainTab>
      testId="fenzhi-plain-ingress-deck"
      ariaLabel={`${selectedTerm}交节天象简明甲板`}
      tabs={INGRESS_TABS}
      activeTab={ingressTab}
      onTabChange={setIngressTab}
      tabsAriaLabel="交节星盘简明页签"
      proSwitchPrompt={{
        text: "查看完整星曜度分秒、十二宫头与古典格局表？",
        buttonLabel: "切换专业分至",
        onSwitch: onSwitchPro,
      }}
    >
      {seasonLoading ? (
        <StudioReadingCard eyebrow="实算中" title={`正在排布${selectedTerm}交节天象…`}>
          <p className="fenzhi-plain-paragraph">
            正在由瑞士星历计算「{selectedTerm}」精确交节星曜与分宫数据，完成后自动生成简明提要。
          </p>
        </StudioReadingCard>
      ) : !highlights ? (
        <StudioReadingCard eyebrow="尚未生成" title="交节星盘数据暂未就绪">
          <p className="fenzhi-plain-paragraph">
            当前尚未获取到「{selectedTerm}」的交节盘数据，请稍候或检查输入后重试。
          </p>
        </StudioReadingCard>
      ) : ingressTab === "summary" ? (
        <div className="fenzhi-plain-stack">
          <StudioReadingCard
            eyebrow={`${highlights.zodiacalLabel}${highlights.hsysLabel ? ` · ${highlights.hsysLabel}` : ""}${highlights.isDiurnalLabel ? ` · ${highlights.isDiurnalLabel}` : ""}`}
            title={`${selectedTerm}交节核心四锚`}
          >
            {rich.cardinal && (
              <p className="fenzhi-plain-callout">{rich.cardinal.mundaneRole}</p>
            )}
            <div className="fenzhi-anchor-grid">
              <div className="fenzhi-anchor-box">
                <span className="fenzhi-anchor-k">上升点 (ASC)</span>
                <strong className="fenzhi-anchor-v">
                  {highlights.asc ? (
                    <>
                      <ZodiacIcon sign={highlights.asc.signId} variant="medallion" tone="element" size={24} />
                      <span>{highlights.asc.signZh}座</span>
                    </>
                  ) : "暂无数据"}
                </strong>
                <small className="xy-telemetry-num">
                  {highlights.asc ? highlights.asc.degText : "需分宫数据"}
                </small>
              </div>
              <div className="fenzhi-anchor-box">
                <span className="fenzhi-anchor-k">中天 (MC)</span>
                <strong className="fenzhi-anchor-v">
                  {highlights.mc ? (
                    <>
                      <ZodiacIcon sign={highlights.mc.signId} variant="medallion" tone="element" size={24} />
                      <span>{highlights.mc.signZh}座</span>
                    </>
                  ) : "暂无数据"}
                </strong>
                <small className="xy-telemetry-num">
                  {highlights.mc ? highlights.mc.degText : "需分宫数据"}
                </small>
              </div>
              <div className="fenzhi-anchor-box">
                <span className="fenzhi-anchor-k">太阳 ☉</span>
                <strong className="fenzhi-anchor-v">
                  {highlights.sun ? (
                    <>
                      <ZodiacIcon sign={highlights.sun.signId} variant="medallion" tone="element" size={24} />
                      <span>{highlights.sun.signZh}座</span>
                    </>
                  ) : "暂无数据"}
                </strong>
                <small className="xy-telemetry-num">
                  {highlights.sun
                    ? `${highlights.sun.degText}${highlights.sun.houseNum ? ` · ${highlights.sun.houseNum}宫` : ""}`
                    : "暂无数据"}
                </small>
              </div>
              <div className="fenzhi-anchor-box">
                <span className="fenzhi-anchor-k">月亮 ☽</span>
                <strong className="fenzhi-anchor-v">
                  {highlights.moon ? (
                    <>
                      <ZodiacIcon sign={highlights.moon.signId} variant="medallion" tone="element" size={24} />
                      <span>{highlights.moon.signZh}座</span>
                    </>
                  ) : "暂无数据"}
                </strong>
                <small className="xy-telemetry-num">
                  {highlights.moon
                    ? `${highlights.moon.degText}${highlights.moon.houseNum ? ` · ${highlights.moon.houseNum}宫` : ""}`
                    : "暂无数据"}
                </small>
              </div>
            </div>
          </StudioReadingCard>

          <StudioReadingCard
            eyebrow="角宫强星与元素气机"
            title={
              highlights.dominantElement
                ? `主气偏${highlights.dominantElement.label}（${highlights.dominantElement.trait}）`
                : "主要行星分布"
            }
          >
            {highlights.angularBodies.length > 0 ? (
              <div className="fenzhi-angular-strip">
                <span className="fenzhi-angular-label">强入四轴角宫（1/4/7/10 宫）</span>
                <div className="fenzhi-angular-pills">
                  {highlights.angularBodies.map((body) => (
                    <span key={body.id} className="fenzhi-angular-pill">
                      {body.sym} {body.zh} · {body.signZh} {body.houseNum}宫
                      {body.isRetrograde ? " ℞" : ""}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <p className="fenzhi-plain-muted">
                当前盘面四轴角宫（1/4/7/10 宫）未有主要行星落入，或分宫宫头未返回。
              </p>
            )}

            <div className="fenzhi-element-bars" aria-label="交节盘四元素行星分布">
              {highlights.elements.map((el) => (
                <div key={el.key} className="fenzhi-element-row">
                  <span className="fenzhi-element-name">{el.label}</span>
                  <div className="fenzhi-element-track">
                    <div
                      className={`fenzhi-element-fill is-${el.key}`}
                      style={{ width: `${el.pct}%` }}
                    />
                  </div>
                  <span className="fenzhi-element-val xy-telemetry-num">{el.count} 颗</span>
                </div>
              ))}
            </div>
          </StudioReadingCard>
        </div>
      ) : ingressTab === "aspects" ? (
        <StudioReadingCard
          eyebrow={`实算相位 · 共提炼 ${highlights.aspects.length} 组`}
          title={`${selectedTerm}交节盘紧密度前序相位`}
        >
          {highlights.aspects.length > 0 ? (
            <ul className="fenzhi-aspect-list">
              {highlights.aspects.map((asp) => (
                <li key={asp.key} className="fenzhi-aspect-item">
                  <div className="fenzhi-aspect-pair">
                    <strong>{asp.p1Zh}</strong>
                    <span className={`fenzhi-aspect-sym is-${asp.tone}`}>{asp.aspSym}</span>
                    <strong>{asp.p2Zh}</strong>
                    <span className="fenzhi-aspect-name">{asp.aspLabel}</span>
                  </div>
                  <div className="fenzhi-aspect-meta">
                    <span className={`fenzhi-aspect-tone is-${asp.tone}`}>{asp.toneLabel}</span>
                    <span className="fenzhi-aspect-orb xy-telemetry-num">
                      容许 {asp.orb.toFixed(2)}°
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="fenzhi-plain-muted">
              本交节星盘当前容许度范围内未检出主要相位（0°/60°/90°/120°/180°）。
            </p>
          )}
        </StudioReadingCard>
      ) : (
        <StudioReadingCard
          eyebrow="灵枢 AI · 一键世运与流季问答"
          title={`围绕${yearLabel}${selectedTerm}交节盘发问`}
        >
          <p className="fenzhi-plain-paragraph">
            点击下方任意问题，系统将自动携带当前实算的二十四节气四柱与「{selectedTerm}」交节星盘数据开启 AI 解读。
          </p>
          <div className="fenzhi-ai-prompt-list">
            {promptChips.map((chip) => (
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
          <div className="fenzhi-plain-quick-views">
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={() => onOpenView(selectedTerm, "宿盘")}
            >
              <Compass size={13} aria-hidden="true" />
              <span>对照东方二十八宿盘</span>
            </Button>
          </div>
        </StudioReadingCard>
      )}
    </StudioReadingDeck>
  );
}
