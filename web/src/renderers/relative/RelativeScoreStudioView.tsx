import { Button as ShadcnButton } from "@/components/ui/button";
import { RotateCw, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { StudioReadingCard, StudioReadingDeck } from "../../components/workbench";
import { RelativeObservatoryGauge } from "./RelativeObservatoryGauge";
import {
  RELATIVE_MODE_GUIDE,
  groupScoreAspectsByTheme,
  scoreBandLabel,
} from "./relativePlainCopy";
import {
  NO_PARTNERS_TEXT,
  aspectLabel,
  pointLabel,
  type RelativeStudioRenderSlots,
} from "./relativePanelCommon";

export interface RelativeScoreItem {
  a: string;
  b: string;
  aspect: number;
  orb: number;
  impact: number;
  direction?: string;
}

export interface RelativeScorePayload {
  score: number;
  aspects?: RelativeScoreItem[];
  highlights?: RelativeScoreItem[];
  challenges?: RelativeScoreItem[];
}

export function buildRelativeScoreStudioSlots({
  data,
  hasPair,
  loading,
  error,
  nameA,
  nameB,
  viewMode,
  tables,
  onRecalculate,
  onSwitchPro,
  onAskPrompt,
  onOpenMobileDetails,
}: {
  data: RelativeScorePayload | null;
  hasPair: boolean;
  loading: boolean;
  error: string;
  nameA: string;
  nameB: string;
  viewMode: "plain" | "pro";
  tables: ReactNode;
  onRecalculate: () => void;
  onSwitchPro?: () => void;
  onAskPrompt?: (prompt: string) => void;
  onOpenMobileDetails?: () => void;
}): RelativeStudioRenderSlots {
  const highlights = data?.highlights || [];
  const challenges = data?.challenges || [];
  const aspects = data?.aspects || [];
  const band = data ? scoreBandLabel(data.score) : null;
  const positiveSum = highlights.reduce((acc, item) => acc + Math.max(0, Number(item.impact) || 0), 0);
  const tensionSum = challenges.reduce((acc, item) => acc + Math.abs(Math.min(0, Number(item.impact) || 0)), 0);
  const totalSum = positiveSum + tensionSum;
  const positivePct = totalSum > 0 ? Math.round((positiveSum / totalSum) * 100) : 50;
  const themes = groupScoreAspectsByTheme(highlights, challenges);

  const studioStage = (
    <div className="relative-quant-stage">
      <div className="relative-score-card relative-score-summary relative-quant-hero-card">
        <div className="relative-quant-hero-head">
          <div>
            <span className="relative-quant-eyebrow">{RELATIVE_MODE_GUIDE.scoring.eyebrow}</span>
            <div className="relative-score-card-title">关系量化</div>
          </div>
          <ShadcnButton
            type="button"
            size="sm"
            variant="outline"
            disabled={!hasPair || loading}
            onClick={onRecalculate}
          >
            <RotateCw size={13} aria-hidden="true" />
            <span>重新计算</span>
          </ShadcnButton>
        </div>

        <div className="relative-quant-partners" aria-label="量化双盘双方">
          <span className="relative-partner-tag is-a">A · {nameA}</span>
          <span className="relative-quant-cross" aria-hidden="true">×</span>
          <span className="relative-partner-tag is-b">B · {nameB}</span>
        </div>

        <RelativeObservatoryGauge
          value={data ? data.score : null}
          max={100}
          benchmark={50}
          benchmarkLabel="中性 50"
          displayText={data ? `${data.score}` : "-"}
          bandLabel={band?.label}
          tone={band?.tone ?? "neutral"}
          ariaLabel={data ? `关系量化总分 ${data.score}（满分 100）` : "关系量化精密仪表"}
          subtitle="以 50 分为中性基准 · 综合双向真实相位权重"
        />

        {data && (
          <div className="relative-quant-balance">
            <div className="relative-quant-balance-labels">
              <span className="relative-tone-good xy-telemetry-num">
                顺畅连接 {highlights.length} 条 (+{positiveSum.toFixed(1)})
              </span>
              <span className="relative-tone-tension xy-telemetry-num">
                张力连接 {challenges.length} 条 (-{tensionSum.toFixed(1)})
              </span>
            </div>
            <div className="relative-quant-balance-track" role="img" aria-label={`顺畅占比 ${positivePct}%，张力占比 ${100 - positivePct}%`}>
              <span className="relative-quant-balance-good" style={{ width: `${positivePct}%` }} />
              <span className="relative-quant-balance-tension" style={{ width: `${100 - positivePct}%` }} />
            </div>
            <div className="relative-quant-meta-row xy-telemetry-num">
              <span>共计算 {aspects.length} 条计权相位</span>
              <span>双盘实时测算</span>
            </div>
          </div>
        )}

        {!hasPair && !data && <p role="status" className="relative-studio-status">{NO_PARTNERS_TEXT}</p>}
        {loading && <p role="status" className="relative-studio-status">正在计算关系量化…</p>}
        {error && <p role="alert" className="relative-studio-alert">关系量化计算失败：{error}</p>}
      </div>
    </div>
  );

  const scoreAiPrompt = data
    ? `请结合实算关系量化分 ${data.score}/100（顺畅连接 ${highlights.length} 条、张力连接 ${challenges.length} 条）解读「${nameA}」与「${nameB}」的相处顺畅点与磨合重点，并给出务实建议。`
    : `请解读「${nameA}」与「${nameB}」的关系量化评分与高权重相位。`;

  const studioDeck = !data ? null : viewMode === "pro" ? (
    <div className="relative-score-pro-deck">{tables}</div>
  ) : (
    <StudioReadingDeck
      testId="relative-score-plain-deck"
      ariaLabel="关系量化简明解读舱"
      proSwitchPrompt={{
        text: "查看完整「顺畅连接 / 张力连接 / 全部权重相位」逐条明细表？",
        buttonLabel: "切换专业合盘",
        onSwitch: () => onSwitchPro?.(),
      }}
    >
      <StudioReadingCard eyebrow="三大互动维度" title="按真实计权相位归类">
        <div className="relative-score-theme-list">
          {themes.map((theme) => (
            <div key={theme.id} className="relative-score-theme-card">
              <div className="relative-score-theme-head">
                <div>
                  <strong>{theme.title}</strong>
                  <small>{theme.subtitle}</small>
                </div>
                <span className="relative-score-theme-counts xy-telemetry-num">
                  <span className="relative-tone-good">{theme.positiveCount > 0 ? `+${theme.positiveCount}` : "0"} 顺畅</span>
                  <span>·</span>
                  <span className="relative-tone-tension">{theme.tensionCount} 张力</span>
                </span>
              </div>
              {theme.topItems.length > 0 ? (
                <div className="relative-score-theme-items">
                  {theme.topItems.map((item, idx) => (
                    <div key={`${theme.id}-${idx}`} className="relative-score-mini-row">
                      <span>{pointLabel(item.a)} {aspectLabel(item.aspect)} {pointLabel(item.b)}</span>
                      <span className={`xy-telemetry-num ${item.impact >= 0 ? "relative-tone-good" : "relative-tone-tension"}`}>
                        {item.impact >= 0 ? `+${Number(item.impact).toFixed(2)}` : Number(item.impact).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="relative-plain-empty">本维度暂未触发严格计权相位。</p>
              )}
            </div>
          ))}
        </div>
      </StudioReadingCard>

      <StudioReadingCard eyebrow="核心亮点" title={`最显著顺畅连接（${highlights.length} 条）`}>
        {highlights.length > 0 ? (
          <div className="relative-compact-aspect-list">
            {highlights.slice(0, 6).map((row, idx) => (
              <div key={`hi-${row.a}-${row.b}-${idx}`} className="relative-compact-aspect-row is-harmonic">
                <span className="relative-compact-aspect-main">
                  <strong>{pointLabel(row.a)}</strong>
                  <span className="relative-aspect-pill is-harmonic">{aspectLabel(row.aspect)}</span>
                  <strong>{pointLabel(row.b)}</strong>
                </span>
                <span className="relative-plain-orb xy-telemetry-num">
                  误差 {Number(row.orb).toFixed(2)}° · <strong className="relative-tone-good">+{Number(row.impact).toFixed(2)}</strong>
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="relative-plain-empty">暂无显著正向计权连接。</p>
        )}
      </StudioReadingCard>

      <StudioReadingCard eyebrow="磨合提醒" title={`最显著张力连接（${challenges.length} 条）`}>
        {challenges.length > 0 ? (
          <div className="relative-compact-aspect-list">
            {challenges.slice(0, 6).map((row, idx) => (
              <div key={`ch-${row.a}-${row.b}-${idx}`} className="relative-compact-aspect-row is-tension">
                <span className="relative-compact-aspect-main">
                  <strong>{pointLabel(row.a)}</strong>
                  <span className="relative-aspect-pill is-tension">{aspectLabel(row.aspect)}</span>
                  <strong>{pointLabel(row.b)}</strong>
                </span>
                <span className="relative-plain-orb xy-telemetry-num">
                  误差 {Number(row.orb).toFixed(2)}° · <strong className="relative-tone-tension">{Number(row.impact).toFixed(2)}</strong>
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="relative-plain-empty">暂无明显硬相位张力扣分项。</p>
        )}
      </StudioReadingCard>

      <StudioReadingCard eyebrow="灵枢 AI · 关系速问" title="带着量化分与高权重相位追问">
        <div className="relative-plain-ai-list">
          <ShadcnButton type="button" size="sm" variant="outline" className="relative-plain-ai-btn" onClick={() => onAskPrompt?.(scoreAiPrompt)}>
            <Sparkles size={13} aria-hidden="true" />
            <span>解读 {data.score} 分背后的核心顺畅与张力</span>
          </ShadcnButton>
          <ShadcnButton
            type="button"
            size="sm"
            variant="outline"
            className="relative-plain-ai-btn"
            onClick={() => onAskPrompt?.(`请针对「${nameA}」与「${nameB}」关系量化中权重最高的张力连接，给出日常相处中可执行的缓和策略。`)}
          >
            <Sparkles size={13} aria-hidden="true" />
            <span>如何化解最高权重的张力磨合？</span>
          </ShadcnButton>
        </div>
      </StudioReadingCard>
    </StudioReadingDeck>
  );

  const mobileSummary = data ? (
    <div className="relative-mobile-summary-card" aria-label="关系量化速览">
      <div className="relative-mobile-summary-head">
        <span className="relative-mobile-summary-title">{band?.label ?? "关系量化"}</span>
        <span className="relative-mobile-summary-stats xy-telemetry-num">
          顺畅 <strong className="relative-tone-good">{highlights.length}</strong> · 张力{" "}
          <strong className="relative-tone-tension">{challenges.length}</strong>
        </span>
      </div>
      {highlights[0] && (
        <div className="relative-mobile-summary-line">
          <span>最强顺畅：{pointLabel(highlights[0].a)} {aspectLabel(highlights[0].aspect)} {pointLabel(highlights[0].b)}</span>
          <span className="relative-tone-good xy-telemetry-num">+{Number(highlights[0].impact).toFixed(2)}</span>
        </div>
      )}
      {onOpenMobileDetails && (
        <button type="button" className="relative-mobile-summary-link" onClick={onOpenMobileDetails}>
          查看完整解读与权重明细表 →
        </button>
      )}
    </div>
  ) : null;

  return {
    stage: studioStage,
    deck: studioDeck,
    mobileSummary,
    hasResult: Boolean(data),
    aiPrompt: scoreAiPrompt,
  };
}
