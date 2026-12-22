import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Play, Sparkles } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import type { VerifyClaimSpec } from "./claimDraft";
import { buildExampleClaim, VERIFY_PRESETS } from "./verifyPresets";

export interface StarterPresetCard {
  id: string;
  tag: string;
  title: string;
  plainDesc: string;
  claimName: string;
  claim: VerifyClaimSpec;
}

export interface VerifyStarterGalleryProps {
  busy: boolean;
  onQuickTry: (name: string, claim: VerifyClaimSpec) => void;
}

/**
 * Observable / Metaculus style beginner-friendly starter gallery:
 * lets newcomers run empirical classical checks in 1 click without touching alpha or regexes.
 */
export function VerifyStarterGallery({ busy, onQuickTry }: VerifyStarterGalleryProps) {
  const [collapsed, setCollapsed] = useState(false);

  const cards = useMemo<StarterPresetCard[]>(() => {
    const baziEx = buildExampleClaim();
    const list: StarterPresetCard[] = [
      {
        id: "starter-bazi-shangguan",
        tag: "八字古诀",
        title: "八字见伤官，婚姻变动更常见吗？",
        plainDesc: "自动取精确时辰样本排八字，对比带伤官与不带伤官人群的实际差异。",
        claimName: baziEx.title,
        claim: baziEx.claim,
      },
    ];
    const presetMeta: Record<string, { tag: string; title: string; plainDesc: string }> = {
      "sun-leo-performer": {
        tag: "西洋占星",
        title: "太阳狮子座更容易成为演艺名人吗？",
        plainDesc: "用 300 位精确时辰名人样本，检验狮子座在演艺职业中的比例是否显著偏高。",
      },
      "gender-rate-baseline": {
        tag: "基线比例",
        title: "名人里火象太阳星座占比偏离 25% 吗？",
        plainDesc: "检验白羊、狮子、射手三火象星座的合计占比是否偏离随机理论值 1/4。",
      },
      "implication-check": {
        tag: "反例检验",
        title: "「凡 A 必 B」的绝对断语有反例吗？",
        plainDesc: "演示如何用全称蕴含检验快速找出反例，避免以偏概全。",
      },
    };
    for (const p of VERIFY_PRESETS) {
      const meta = presetMeta[p.id];
      list.push({
        id: p.id,
        tag: meta?.tag || "精选示例",
        title: meta?.title || p.name,
        plainDesc: meta?.plainDesc || p.summary,
        claimName: p.name,
        claim: p.claim,
      });
    }
    return list;
  }, []);

  return (
    <section className="xy-verify-starter" aria-label="精选实证示例一键试跑" data-testid="verify-starter-gallery">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="size-3.5 text-xy-accent" aria-hidden="true" />
          <span className="text-xs font-semibold text-xy-text">精选实证示例 · 一键试跑</span>
          <span className="hidden text-xs text-xy-text-muted sm:inline">
            无需先配统计参数，点任意命题即可看 60 人快速试跑结果
          </span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((prev) => !prev)}
        >
          <span>{collapsed ? "展开示例" : "收起"}</span>
          {collapsed ? <ChevronDown className="size-3.5" aria-hidden="true" /> : <ChevronUp className="size-3.5" aria-hidden="true" />}
        </Button>
      </div>

      {!collapsed ? (
        <div className="xy-verify-starter-grid">
          {cards.map((card) => (
            <article key={card.id} className="xy-verify-starter-card">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="outline" size="xs">{card.tag}</Badge>
                <Button
                  type="button"
                  size="xs"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => onQuickTry(card.claimName, card.claim)}
                >
                  <Play className="size-3" aria-hidden="true" />
                  <span>一键试跑</span>
                </Button>
              </div>
              <h3 className="m-0 text-xs font-semibold leading-snug text-xy-text">{card.title}</h3>
              <p className="m-0 text-[11.5px] leading-relaxed text-xy-text-secondary">{card.plainDesc}</p>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
