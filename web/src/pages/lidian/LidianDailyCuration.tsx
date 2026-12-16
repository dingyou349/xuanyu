import { useMemo, useState } from "react";
import { ArrowRight, BookOpen, Calendar, ChevronDown, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SegmentedControl, type SegmentedOption } from "@/components/ui/segmented-control";
import { Icon } from "../../design/icons";
import { useDianjiScriptDisplay } from "../../dianji/dianjiScriptDisplay";
import { LidianSectionHead } from "./LidianSectionHead";
import { useGlobalScriptMode } from "./LidianScriptToggle";
import {
  AUSPICIOUS_PURPOSES,
  excerptBySentence,
  formatCivilYmd,
  getLidianCelestials,
  getLidianStories,
  getLidianTechniques,
  getUpcomingAuspiciousDaysByPurpose,
  type AuspiciousPurposeId,
} from "./lidianData";
import { useAlmanacClock } from "./useAlmanacClock";

type CurationKind = "story" | "technique" | "celestial";

const CURATION_KIND_OPTIONS: readonly SegmentedOption<CurationKind>[] = [
  { value: "story", label: "正史秘录" },
  { value: "technique", label: "术数谱系" },
  { value: "celestial", label: "天象占辞" },
];

const PURPOSE_OPTIONS: readonly SegmentedOption<AuspiciousPurposeId>[] = AUSPICIOUS_PURPOSES.map((item) => ({
  value: item.id,
  label: item.label,
}));

export interface LidianDailyCurationProps {
  onOpenXuanshi?: () => void;
  onOpenDianji?: () => void;
  onOpenAlmanacDate?: (date: string, hour?: number, view?: "huangli" | "tongshu" | "nongli" | "rizi") => void;
}

function splitParagraphs(text: string): string[] {
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function LidianDailyCuration({
  onOpenXuanshi,
  onOpenDianji,
  onOpenAlmanacDate,
}: LidianDailyCurationProps) {
  const { now: anchor, todayYmd } = useAlmanacClock();
  const globalScriptMode = useGlobalScriptMode();
  const displayClassic = useDianjiScriptDisplay(globalScriptMode === "hant" ? "hant" : "hans");
  const daySeed = useMemo(
    () => anchor.getFullYear() * 1000 + anchor.getMonth() * 40 + anchor.getDate(),
    [anchor],
  );

  const stories = useMemo(() => getLidianStories(), []);
  const techniques = useMemo(() => getLidianTechniques(), []);
  const celestials = useMemo(() => getLidianCelestials(), []);

  const [kind, setKind] = useState<CurationKind>("story");
  const [stepOffset, setStepOffset] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [purpose, setPurpose] = useState<AuspiciousPurposeId>("all");

  const activeStory = stories.length ? stories[(daySeed + stepOffset) % stories.length] : null;
  const activeTechnique = techniques.length ? techniques[(daySeed + stepOffset) % techniques.length] : null;
  const activeCelestial = celestials.length ? celestials[(daySeed + stepOffset) % celestials.length] : null;

  const upcomingDays = useMemo(
    () => getUpcomingAuspiciousDaysByPurpose(anchor, purpose),
    [anchor, purpose],
  );

  const activePurposeDef = AUSPICIOUS_PURPOSES.find((item) => item.id === purpose) ?? AUSPICIOUS_PURPOSES[0];

  const switchKind = (next: CurationKind) => {
    setKind(next);
    setExpanded(false);
  };

  const nextPick = () => {
    setStepOffset((n) => n + 1);
    setExpanded(false);
  };

  const storyQuote = activeStory?.originalQuote
    ? excerptBySentence(activeStory.originalQuote, 140)
    : null;
  const storyBodySource = activeStory?.interpretation || activeStory?.translation || "";
  const storyBody = storyBodySource ? excerptBySentence(storyBodySource, 180) : null;
  const storyTruncated = Boolean(storyQuote?.truncated || storyBody?.truncated);

  const techBody = activeTechnique?.excerpt ? excerptBySentence(activeTechnique.excerpt, 200) : null;
  const celestialBody = activeCelestial?.excerpt ? excerptBySentence(activeCelestial.excerpt, 200) : null;

  const canExpand =
    (kind === "story" && storyTruncated) ||
    (kind === "technique" && Boolean(techBody?.truncated)) ||
    (kind === "celestial" && Boolean(celestialBody?.truncated));

  return (
    <section className="xy-lidian-curation-section" aria-labelledby="xy-lidian-curation-heading">
      <LidianSectionHead
        id="xy-lidian-curation-heading"
        title="典籍一读 · 近期吉日"
        lead="每日摘读正史天象与术数源流，速览近十四日通书吉辰"
        summary="离线典藏精选 · 通书择吉实算"
      />

      <div className="xy-lidian-curation-grid">
        {/* 左栏：玄学史略今日一读 */}
        <article className="xy-lidian-reading-card" aria-label="典籍今日一读">
          <div className="xy-lidian-reading-head">
            <SegmentedControl<CurationKind>
              value={kind}
              options={CURATION_KIND_OPTIONS}
              onValueChange={switchKind}
              ariaLabel="典籍栏目切换"
              size="sm"
              className="xy-lidian-reading-tabs"
              buttonClassName="xy-lidian-seg-btn max-md:h-(--xy-touch) max-md:min-h-(--xy-touch)"
            />

            <Button
              variant="outline"
              size="compact"
              type="button"
              className="max-md:h-(--xy-touch) max-md:min-h-(--xy-touch)"
              onClick={nextPick}
            >
              <RefreshCw size={12} aria-hidden="true" />
              <span>换一篇</span>
            </Button>
          </div>

          {kind === "story" && activeStory && (
            <div className="xy-lidian-reading-body">
              <div className="xy-lidian-reading-meta">
                <span className="xy-seal-badge xy-seal-badge--pill">{activeStory.dynasty}</span>
                {activeStory.sourceLabel && (
                  <span className="text-[11.5px] text-xy-text-muted">{activeStory.sourceLabel}</span>
                )}
              </div>
              <h3 className="xy-lidian-reading-title">{activeStory.title}</h3>
              {storyQuote && (
                <blockquote className="xy-lidian-reading-quote xuanyu-script-keep">
                  {displayClassic(expanded ? activeStory.originalQuote : storyQuote.preview)}
                </blockquote>
              )}
              {storyBody && (
                <div className="xy-lidian-reading-paragraphs">
                  {(expanded ? splitParagraphs(storyBodySource) : [storyBody.preview]).map((para, idx) => (
                    <p key={idx} className="xy-lidian-reading-prose">{para}</p>
                  ))}
                </div>
              )}
            </div>
          )}

          {kind === "technique" && activeTechnique && (
            <div className="xy-lidian-reading-body">
              <div className="xy-lidian-reading-meta">
                <span className="xy-seal-badge xy-seal-badge--pill">{activeTechnique.category}</span>
                <span className="text-[11.5px] text-xy-text-muted">传统术数谱系</span>
              </div>
              <h3 className="xy-lidian-reading-title">{activeTechnique.name}</h3>
              <p className="xy-lidian-reading-lead">{activeTechnique.oneLiner}</p>
              {techBody && (
                <div className="xy-lidian-reading-paragraphs">
                  {(expanded ? splitParagraphs(activeTechnique.excerpt) : [techBody.preview]).map((para, idx) => (
                    <p key={idx} className="xy-lidian-reading-prose">{para}</p>
                  ))}
                </div>
              )}
            </div>
          )}

          {kind === "celestial" && activeCelestial && (
            <div className="xy-lidian-reading-body">
              <div className="xy-lidian-reading-meta">
                <span className="xy-seal-badge xy-seal-badge--pill">天文志占辞</span>
                {activeCelestial.altNames && (
                  <span className="text-[11.5px] text-xy-text-muted">别称：{activeCelestial.altNames}</span>
                )}
              </div>
              <h3 className="xy-lidian-reading-title">{activeCelestial.name}</h3>
              <p className="xy-lidian-reading-lead">{activeCelestial.oneLiner}</p>
              {celestialBody && (
                <div className="xy-lidian-reading-paragraphs">
                  {(expanded ? splitParagraphs(activeCelestial.excerpt) : [celestialBody.preview]).map((para, idx) => (
                    <p key={idx} className="xy-lidian-reading-prose">{para}</p>
                  ))}
                </div>
              )}
            </div>
          )}

          {canExpand && (
            <div className="xy-lidian-reading-expand-row">
              <button
                type="button"
                className="xy-lidian-reading-expand"
                aria-expanded={expanded}
                onClick={() => setExpanded((v) => !v)}
              >
                <span>{expanded ? "收起正文" : "展开全文"}</span>
                <ChevronDown
                  size={13}
                  aria-hidden="true"
                  className={`transition-transform duration-150${expanded ? " rotate-180" : ""}`}
                />
              </button>
            </div>
          )}

          {(onOpenXuanshi || onOpenDianji) && (
            <div className="xy-lidian-reading-foot">
              {onOpenXuanshi && (
                <Button variant="outline" size="sm" type="button" onClick={onOpenXuanshi}>
                  <BookOpen size={14} aria-hidden="true" />
                  <span>进入玄学史略</span>
                  <ArrowRight size={13} aria-hidden="true" />
                </Button>
              )}
              {onOpenDianji && (
                <Button variant="ghost" size="sm" type="button" onClick={onOpenDianji}>
                  <span>翻阅古籍书库</span>
                  <ArrowRight size={13} aria-hidden="true" />
                </Button>
              )}
            </div>
          )}
        </article>

        {/* 右栏：近十四日 / 按事项筛选吉日速递 */}
        <aside className="xy-lidian-auspicious-card" aria-label="近十四日通书吉日速递">
          <div className="xy-lidian-auspicious-head">
            <div>
              <h3>{purpose === "all" ? "近十四日吉日速递" : `近三十日「${activePurposeDef.label}」吉日`}</h3>
              <p>
                {purpose === "all"
                  ? "黄道 · 建除吉 · 董公择净实算筛选"
                  : `按「${activePurposeDef.label}」宜事匹配未来 30 日吉辰`}
              </p>
            </div>
            {onOpenAlmanacDate && (
              <Button
                variant="outline"
                size="compact"
                type="button"
                className="max-md:h-(--xy-touch) max-md:min-h-(--xy-touch)"
                onClick={() => onOpenAlmanacDate(upcomingDays[0]?.ymd || todayYmd || formatCivilYmd(anchor), 12, "tongshu")}
              >
                <Calendar size={12} aria-hidden="true" />
                <span>更多吉日</span>
              </Button>
            )}
          </div>

          <SegmentedControl<AuspiciousPurposeId>
            value={purpose}
            options={PURPOSE_OPTIONS}
            onValueChange={setPurpose}
            ariaLabel="按生活事项筛选吉日"
            size="xs"
            className="xy-lidian-purpose-bar"
            buttonClassName="xy-lidian-seg-btn max-md:h-(--xy-touch) max-md:min-h-(--xy-touch)"
          />

          {upcomingDays.length > 0 ? (
            <div className="xy-lidian-auspicious-list">
              {upcomingDays.map((item) => (
                <button
                  key={item.ymd}
                  type="button"
                  className="xy-lidian-auspicious-row"
                  onClick={() => onOpenAlmanacDate?.(item.ymd, 12, "huangli")}
                >
                  <span className="xy-lidian-auspicious-date">
                    <strong className="xy-telemetry-num">{item.shortDate}</strong>
                    <span>周{item.week} · {item.lunarText}</span>
                  </span>
                  <span className="xy-lidian-auspicious-mid">
                    <span className="xy-lidian-auspicious-badges">
                      <span className="font-display font-semibold text-xy-text">{item.dayGZ}日</span>
                      <span className="is-good">{item.jianchu}日</span>
                      <span>{item.huangdao}</span>
                      {item.sanxing && <span className="is-sanxing">{item.sanxing}</span>}
                    </span>
                    <span className="xy-lidian-auspicious-yi">
                      宜 {item.yiTop.join(" · ") || "诸事平和"}
                    </span>
                  </span>
                  <Icon name="arrowRight" size={14} className="xy-lidian-auspicious-arrow" />
                </button>
              ))}
            </div>
          ) : (
            <p className="m-0 py-6 text-center text-xs text-xy-text-muted">
              {purpose === "all"
                ? "近期十四日内暂无高分吉日，可进入通书查看年度吉日榜。"
                : `未来 30 日内暂无高分「${activePurposeDef.label}」吉日，可点右上角「更多吉日」扩大范围查看。`}
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}
