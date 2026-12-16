import React, { useMemo } from "react";
import { ArrowUpRight, Sparkles } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ZodiacIcon } from "../../components/shared/ZodiacIcon";
import { PlanetIcon } from "../../components/shared/PlanetIcon";
import { AspectIcon } from "../../components/shared/AspectIcon";
import { HOUSE_ZH_NAMES } from "./astroConstants";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import { ZH_NAMES, ZH_SYMBOLS } from "../deck/astroDeckConstants";
import {
  ELEMENT_META,
  SIGN_ELEMENT,
  SIGN_KEYWORDS,
  SIGN_MODALITY,
  SIGN_RULERS,
  extractBeginnerAspects,
  formatCoord,
  parseChartBodies,
  type AstroBeginnerProps,
  type BeginnerAspectItem,
} from "./astroPlainDeckModel";

export function AspectPairButton({
  asp,
  highlightedAspectPair,
  onHoverAspectPair,
  onSelectAspectPair,
  pillText,
  orbText,
}: {
  asp: BeginnerAspectItem;
  highlightedAspectPair?: [string, string] | null;
  onHoverAspectPair?: (pair: [string, string] | null) => void;
  onSelectAspectPair?: (pair: [string, string] | null) => void;
  pillText: string;
  orbText: string;
}) {
  const isSelected = Boolean(
    highlightedAspectPair &&
      ((highlightedAspectPair[0] === asp.p1 && highlightedAspectPair[1] === asp.p2) ||
        (highlightedAspectPair[0] === asp.p2 && highlightedAspectPair[1] === asp.p1)),
  );
  return (
    <button
      type="button"
      className={`astro-simple-aspect-row tone-${asp.tone}${isSelected ? " is-active" : ""}`}
      aria-pressed={isSelected}
      onMouseEnter={() => onHoverAspectPair?.([asp.p1, asp.p2])}
      onMouseLeave={() => onHoverAspectPair?.(null)}
      onClick={() => onSelectAspectPair?.(isSelected ? null : [asp.p1, asp.p2])}
    >
      <span className="astro-simple-asp-bodies">
        <span className="inline-flex items-center gap-1">
          <PlanetIcon planet={asp.p1} size={14} fallback={ZH_SYMBOLS[asp.p1] || ""} />
          {ZH_NAMES[asp.p1] || asp.p1}
        </span>
        <em className="astro-simple-asp-sym">
          <AspectIcon aspect={asp.asp} size={13} fallback={asp.symbol} />
        </em>
        <span className="inline-flex items-center gap-1">
          <PlanetIcon planet={asp.p2} size={14} fallback={ZH_SYMBOLS[asp.p2] || ""} />
          {ZH_NAMES[asp.p2] || asp.p2}
        </span>
      </span>
      <span className="astro-simple-asp-meta">
        <span className={`astro-tone-pill tone-${asp.tone}`}>{pillText}</span>
        <small className="xy-telemetry-num">{orbText}</small>
      </span>
    </button>
  );
}

export function AstroBeginnerOverview({
  chartData,
  selectedPlanetId,
  highlightedAspectPair,
  onSelectPlanet,
  onHoverPlanet,
  onSelectAspectPair,
  onHoverAspectPair,
  onOpenDirection,
  onOpenMulti,
}: AstroBeginnerProps) {
  const { byId } = useMemo(() => parseChartBodies(chartData), [chartData]);
  const aspects = useMemo(() => extractBeginnerAspects(chartData), [chartData]);

  const sun = byId.get("Sun");
  const moon = byId.get("Moon");
  const asc = byId.get("Asc");
  const ascLordId = asc?.signId ? SIGN_RULERS[asc.signId] : "";
  const ascLord = ascLordId ? byId.get(ascLordId) : null;

  const balance = useMemo(() => {
    const el = { 火: 0, 土: 0, 风: 0, 水: 0 };
    const mod = { 基本: 0, 固定: 0, 变动: 0 };
    const keys = [
      "Sun", "Moon", "Mercury", "Venus", "Mars",
      "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto", "Asc",
    ];
    let total = 0;
    for (const id of keys) {
      const b = byId.get(id);
      if (!b?.signId) continue;
      const e = SIGN_ELEMENT[b.signId];
      const m = SIGN_MODALITY[b.signId];
      if (e) {
        el[e] += 1;
        total += 1;
      }
      if (m) mod[m] += 1;
    }
    const sortedEl = (Object.entries(el) as Array<[keyof typeof el, number]>).sort((a, b) => b[1] - a[1]);
    const topEl = sortedEl[0]?.[0] || "火";
    const lowEl = sortedEl[sortedEl.length - 1];
    const sortedMod = (Object.entries(mod) as Array<[keyof typeof mod, number]>).sort((a, b) => b[1] - a[1]);
    return { el, mod, total: Math.max(1, total), topEl, lowEl, topMod: sortedMod[0]?.[0] || "基本" };
  }, [byId]);

  const bigThree = [
    { key: "big3-sun", role: "太阳 · 核心自我", body: sun, desc: sun ? SIGN_KEYWORDS[sun.signId] : "—" },
    { key: "big3-moon", role: "月亮 · 情绪内核", body: moon, desc: moon ? SIGN_KEYWORDS[moon.signId] : "—" },
    { key: "big3-asc", role: "上升 · 外在气质", body: asc, desc: asc ? SIGN_KEYWORDS[asc.signId] : "—" },
    {
      key: "big3-asc-lord",
      role: "命主星 · 人生舵手",
      body: ascLord,
      desc: ascLord?.houseNum
        ? HOUSE_ZH_NAMES[ascLord.houseNum] || `落第${ascLord.houseNum}宫`
        : "掌管全盘基调",
    },
  ];

  const venus = byId.get("Venus");
  const mars = byId.get("Mars");
  const mc = byId.get("MC");
  const jupiter = byId.get("Jupiter");
  const saturn = byId.get("Saturn");

  const lifeThemes = [
    {
      id: "personality",
      title: "性格底色",
      summary: [sun && `太阳${sun.signZh}`, moon && `月亮${moon.signZh}`, asc && `上升${asc.signZh}`]
        .filter(Boolean)
        .join(" · "),
      prompt: `请用通俗易懂的语言，结合本命盘太阳（${formatCoord(sun)}）、月亮（${formatCoord(moon)}）与上升（${formatCoord(asc)}），解读我的核心性格底色、内在需求与给人的第一印象。`,
    },
    {
      id: "love",
      title: "情感关系",
      summary: [venus && `金星${venus.signZh}`, mars && `火星${mars.signZh}`].filter(Boolean).join(" · ") || "查看亲密与吸引模式",
      prompt: `请结合本命盘金星（${formatCoord(venus)}）、火星（${formatCoord(mars)}）与月亮，通俗解读我在亲密关系里的心动模式、相处需求与需要注意的情感课题。`,
    },
    {
      id: "career",
      title: "事业天赋",
      summary: [mc && `中天${mc.signZh}`, saturn && `土星${saturn.signZh}`].filter(Boolean).join(" · ") || "查看职业发展与专长",
      prompt: `请结合本命盘中天（${formatCoord(mc)}）、太阳与土星（${formatCoord(saturn)}），通俗解读我的天赋优势、适合的职业赛道与长期成长路径。`,
    },
    {
      id: "luck",
      title: "幸运与成长",
      summary:
        [jupiter && `木星${jupiter.signZh}`, saturn && `土星第${saturn.houseNum || "?"}宫`]
          .filter(Boolean)
          .join(" · ") || "查看机遇与功课",
      prompt: `请结合本命盘木星（${formatCoord(jupiter)}）与土星（${formatCoord(saturn)}），告诉我生命中最容易获得贵人助力的领域，以及需要耐心打磨的人生功课。`,
    },
  ];

  const topAspects = aspects.slice(0, 6);

  return (
    <div className="astro-beginner-flow" aria-label="简明核心画像">
      <section className="astro-beginner-section" aria-label="星盘三巨头">
        <div className="astro-beginner-sec-head">
          <h4 className="astro-beginner-sec-title">核心配置 · 三巨头</h4>
          <span className="astro-beginner-sec-hint">点击卡片高亮星盘并查看详解</span>
        </div>
        <div className="astro-big3-grid">
          {bigThree.map((item) => {
            const targetId = item.body?.id;
            const active = Boolean(targetId && selectedPlanetId === targetId);
            return (
              <button
                key={item.key}
                type="button"
                className={`astro-big3-card${active ? " is-active" : ""}`}
                disabled={!targetId}
                aria-pressed={active}
                onMouseEnter={() => targetId && onHoverPlanet?.(targetId)}
                onMouseLeave={() => onHoverPlanet?.(null)}
                onClick={() => targetId && onSelectPlanet?.(targetId)}
              >
                <div className="astro-big3-top">
                  <span className="astro-big3-role">{item.role}</span>
                  <span
                    className="astro-big3-sym"
                    style={{ color: item.body?.signColor || "var(--xy-accent)" }}
                    aria-hidden="true"
                  >
                    <PlanetIcon planet={item.body?.id || item.key} size={18} fallback={item.body?.sym || "✦"} />
                  </span>
                </div>
                <div className="astro-big3-main">
                  <strong className="inline-flex items-center gap-1.5">
                    {item.body && <ZodiacIcon sign={item.body.signId} variant="medallion" tone="element" size={24} />}
                    <span>{item.body ? item.body.signZh : "—"}</span>
                  </strong>
                  {item.body && (
                    <span className="astro-big3-deg xy-telemetry-num">
                      {item.body.deg}°{String(item.body.min).padStart(2, "0")}′{String(item.body.sec).padStart(2, "0")}″
                      {item.body.houseNum ? ` · ${item.body.houseNum}宫` : ""}
                    </span>
                  )}
                </div>
                <p className="astro-big3-desc">{item.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      <Card as="section" variant="default" size="sm" className="astro-energy-card" aria-label="四元素与三模式能量">
        <div className="astro-beginner-sec-head">
          <h4 className="astro-beginner-sec-title">元素能量平衡</h4>
          <span className="astro-energy-badge">
            主导：{ELEMENT_META[balance.topEl].label} · {balance.topMod}宫
          </span>
        </div>
        <div className="astro-energy-bars">
          {(["火", "土", "风", "水"] as const).map((key) => {
            const count = balance.el[key];
            const pct = Math.round((count / balance.total) * 100);
            const meta = ELEMENT_META[key];
            return (
              <div key={key} className="astro-energy-row">
                <div className="astro-energy-row-head">
                  <span className="astro-energy-name">
                    <i className="astro-energy-dot" style={{ background: meta.color }} aria-hidden="true" />
                    {meta.label}
                    <small>{meta.trait}</small>
                  </span>
                  <span className="astro-energy-val xy-telemetry-num">
                    {count}星 ({pct}%)
                  </span>
                </div>
                <div className="astro-energy-track" aria-hidden="true">
                  <div
                    className="astro-energy-fill"
                    style={{ width: count === 0 ? "0%" : `${Math.max(6, pct)}%`, background: meta.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <div className="astro-modality-pills">
          {(["基本", "固定", "变动"] as const).map((m) => (
            <span key={m} className="astro-modality-pill xy-telemetry-num">
              {m}星座 <strong>{balance.mod[m]}</strong>
            </span>
          ))}
          {balance.lowEl && balance.lowEl[1] === 0 && (
            <span className="astro-modality-pill is-note">缺{balance.lowEl[0]}象元素</span>
          )}
        </div>
      </Card>

      <section className="astro-beginner-section" aria-label="人生主题解读入口">
        <div className="astro-beginner-sec-head">
          <h4 className="astro-beginner-sec-title">按人生主题快速看盘</h4>
          <span className="astro-beginner-sec-hint">一键唤起 AI 深度解盘</span>
        </div>
        <div className="astro-themes-grid">
          {lifeThemes.map((t) => (
            <button
              key={t.id}
              type="button"
              className="astro-theme-card"
              onClick={() =>
                dispatchOracleAsk({
                  label: `本命占星 · ${t.title}`,
                  prompt: t.prompt,
                  technique: "astrology",
                  anchor: t.title,
                })
              }
            >
              <div className="astro-theme-card-top">
                <strong>{t.title}</strong>
                <Sparkles size={13} aria-hidden="true" />
              </div>
              <span className="astro-theme-card-sub">{t.summary}</span>
            </button>
          ))}
        </div>
      </section>

      {topAspects.length > 0 && (
        <section className="astro-beginner-section" aria-label="核心紧相位">
          <div className="astro-beginner-sec-head">
            <h4 className="astro-beginner-sec-title">核心紧相位（前 {topAspects.length} 组）</h4>
            <span className="astro-beginner-sec-hint">点选或悬停即点亮星盘连线</span>
          </div>
          <div className="astro-simple-aspect-list">
            {topAspects.map((asp) => (
              <AspectPairButton
                key={asp.key}
                asp={asp}
                highlightedAspectPair={highlightedAspectPair}
                onHoverAspectPair={onHoverAspectPair}
                onSelectAspectPair={onSelectAspectPair}
                pillText={asp.toneLabel}
                orbText={asp.orb < 90 ? `${asp.orb.toFixed(1)}°` : ""}
              />
            ))}
          </div>
        </section>
      )}

      {(onOpenDirection || onOpenMulti) && (
        <div className="astro-beginner-next-strip">
          {onOpenDirection && (
            <ShadcnButton type="button" variant="outline" size="sm" onClick={() => onOpenDirection("solarreturn")}>
              看今年运势（太阳返照）
              <ArrowUpRight size={14} aria-hidden="true" />
            </ShadcnButton>
          )}
          {onOpenMulti && (
            <ShadcnButton type="button" variant="outline" size="sm" onClick={onOpenMulti}>
              双人合盘配对
              <ArrowUpRight size={14} aria-hidden="true" />
            </ShadcnButton>
          )}
        </div>
      )}
    </div>
  );
}
