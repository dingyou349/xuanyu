import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowRight, BookOpen, Check, ChevronDown, Copy, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SegmentedControl, type SegmentedOption } from "@/components/ui/segmented-control";
import { useDianjiScriptDisplay } from "../../dianji/dianjiScriptDisplay";
import { LidianSectionHead } from "./LidianSectionHead";
import { useGlobalScriptMode } from "./LidianScriptToggle";
import { LidianAuspiciousPanel } from "./LidianAuspiciousPanel";
import {
  excerptBySentence,
  getLidianCelestials,
  getLidianStories,
  getLidianTechniques,
} from "./lidianData";
import { useAlmanacClock } from "./useAlmanacClock";

type CurationKind = "story" | "technique" | "celestial";

const CURATION_KIND_OPTIONS: readonly SegmentedOption<CurationKind>[] = [
  { value: "story", label: "正史秘录" },
  { value: "technique", label: "术数谱系" },
  { value: "celestial", label: "天象占辞" },
];

export interface LidianDailyCurationProps {
  onOpenXuanshi?: () => void;
  onOpenDianji?: () => void;
  onOpenAlmanacDate?: (date: string, hour?: number, view?: "huangli" | "tongshu" | "nongli" | "rizi") => void;
  /** 当外部四栏视图已把「近期吉日」独立放入「月历择吉」栏时，可传入自定义右栏内容（如典藏六卷）。 */
  rightSlot?: ReactNode;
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
  rightSlot,
}: LidianDailyCurationProps) {
  const { now: anchor } = useAlmanacClock();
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
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(id);
  }, [copied]);

  const activeStory = stories.length ? stories[(daySeed + stepOffset) % stories.length] : null;
  const activeTechnique = techniques.length ? techniques[(daySeed + stepOffset) % techniques.length] : null;
  const activeCelestial = celestials.length ? celestials[(daySeed + stepOffset) % celestials.length] : null;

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

  const copyCurrentExcerpt = async () => {
    let text = "";
    if (kind === "story" && activeStory) {
      text = `${activeStory.title}（${activeStory.dynasty}）\n${activeStory.originalQuote || ""}\n${storyBodySource}`.trim();
    } else if (kind === "technique" && activeTechnique) {
      text = `${activeTechnique.name} · ${activeTechnique.oneLiner}\n${activeTechnique.excerpt}`.trim();
    } else if (kind === "celestial" && activeCelestial) {
      text = `${activeCelestial.name} · ${activeCelestial.oneLiner}\n${activeCelestial.excerpt}`.trim();
    }
    if (!text) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopied(true);
      }
    } catch {
      /* ignore clipboard denial */
    }
  };

  return (
    <section className="xy-lidian-curation-section" aria-labelledby="xy-lidian-curation-heading">
      <LidianSectionHead
        id="xy-lidian-curation-heading"
        title={rightSlot ? "日读典藏 · 六卷书目" : "典籍一读 · 近期吉日"}
        lead={rightSlot ? "每日摘读正史天象与术数源流，一键直达六大离线典藏馆" : "每日摘读正史天象与术数源流，速览近十四日通书吉辰"}
        summary={rightSlot ? "离线典藏精选 · 中外术数合流" : "离线典藏精选 · 通书择吉实算"}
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

            <div className="inline-flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="compact"
                type="button"
                className="max-md:h-(--xy-touch) max-md:min-h-(--xy-touch)"
                onClick={() => void copyCurrentExcerpt()}
              >
                {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                <span>{copied ? "已复制" : "摘录"}</span>
              </Button>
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

        {/* 右栏：外部传入的典藏六卷，或独立渲染时的近十四日吉日速递 */}
        {rightSlot ?? <LidianAuspiciousPanel onOpenAlmanacDate={onOpenAlmanacDate} />}
      </div>
    </section>
  );
}
