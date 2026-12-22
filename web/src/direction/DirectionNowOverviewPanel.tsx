import { ArrowRight, Compass, LayoutGrid, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import type { Chart } from "../types";
import { invokeUniversalBackendRpc } from "../platform/tauriBridge";
import { loadDirectionCalculation } from "./directionCalculationCache";
import { deriveProfection, profectionDateTimesFromParams } from "../ai/original/astro/profectionSummary";
import { natalChatObjFrom } from "../ai/original/predictive/panelAdapters";
import { getFirdariaInterp } from "../ai/original/predictive/firdariaInterp";
import { boundedCurrentPeriod } from "../renderers/astro/FirdariaMobileWorkbench";
import type { FirdariaPeriod } from "../renderers/astro/FirdariaPeriods";
import { chartZoneCurrentCivil } from "../renderers/astro/astroOriginalRadixParams";
import { meaningLabel } from "../renderers/astro/AstroMeaningTooltip";
import { useAstroLiveTransit } from "../renderers/astro/useAstroLiveTransit";
import { ZODIAC_SIGNS } from "../renderers/astro/astroConstants";
import { PlanetIcon } from "../components/shared/PlanetIcon";
import { ZodiacIcon } from "../components/shared";
import { PredictiveAspectTable } from "./PredictiveAspectTable";
import { renderDirectionTechniqueIcon } from "./directionIcons";
import { dispatchOracleAsk } from "../ai/oracleBridge";
import { asRecord, asString, asUnknownArray, type UnknownRecord } from "./directionTypes";

const HOUSE_THEMES_ZH: Record<number, string> = {
  1: "自我形象、新起点与个人主见",
  2: "财务收入、资产配置与自我价值",
  3: "沟通学习、短途出行与日常往来",
  4: "家庭居住、内在安全感与根基",
  5: "恋爱桃花、创意表达与生活乐趣",
  6: "日常工作、职场习惯与身心健康",
  7: "亲密伴侣、一对一合作与重要人际",
  8: "深层蜕变、共有资源与情绪洞察",
  9: "远行深造、视野拓展与信念成长",
  10: "事业高度、公众形象与长期目标",
  11: "社群人脉、团队协作与未来愿景",
  12: "休整沉淀、潜意识觉察与幕后蓄力",
};

const QUICK_SCENARIO_ENTRIES = [
  { key: "solarreturn", name: "太阳返照", summary: "看今年整年运势底盘与重心" },
  { key: "lunarreturn", name: "月亮返照", summary: "看本月情绪节奏与生活重点" },
  { key: "progressions", name: "次限推运", summary: "看内在心境与阶段慢变化" },
  { key: "primarydirect", name: "主限法", summary: "看人生重大转折与关键节点" },
  { key: "zodialrelease", name: "黄道星释", summary: "看事业与财富的高峰周期" },
  { key: "solararc", name: "太阳弧", summary: "看一年一度的精准弧度推进" },
] as const;

type FirdariaEnvelope = {
  ResultCode?: number;
  Result?: FirdariaPeriod[];
  completeWesternTimingAvailable?: boolean;
};

function findCurrentSubPeriod(period: FirdariaPeriod, today: string | null) {
  if (!today || !period.subDirect.length) return period.subDirect[0] ?? null;
  for (let i = period.subDirect.length - 1; i >= 0; i -= 1) {
    const sub = period.subDirect[i];
    if (sub?.date && sub.date <= today) return sub;
  }
  return period.subDirect[0] ?? null;
}

export interface DirectionNowOverviewPanelProps {
  chart: Chart;
  queryParams: UnknownRecord;
  onSelectTechnique?: (tab: string) => void;
  onOpenTechniqueDrawer?: () => void;
}

export function DirectionNowOverviewPanel({
  chart,
  queryParams,
  onSelectTechnique,
  onOpenTechniqueDrawer,
}: DirectionNowOverviewPanelProps) {
  const chartRec = asRecord(chart);
  const payload = asRecord(chartRec.result);
  const innerRes = Object.keys(asRecord(payload.result)).length ? asRecord(payload.result) : payload;
  const rawChart = asRecord(innerRes.chart);
  const cDate = asRecord(rawChart.date);
  const rDate = asRecord(innerRes.date);
  const calcId = asString(chartRec.calculationId) || undefined;

  const jd = [cDate.jd, rDate.jd, innerRes.jd].find((v): v is number => typeof v === "number" && Number.isFinite(v));
  const zone =
    [cDate.utcoffset, innerRes.zone, queryParams.zone, chart.params?.zone].find(
      (v): v is string => typeof v === "string" && /^[+-]\d{2}:\d{2}$/.test(v),
    ) || "+08:00";
  const diurnal = [rawChart.isDiurnal, innerRes.isDiurnal].find((v): v is boolean => typeof v === "boolean");

  const todayCivil = useMemo(() => {
    try {
      return chartZoneCurrentCivil(new Date(), zone);
    } catch {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      return {
        date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
        time: `${pad(now.getHours())}:${pad(now.getMinutes())}:00`,
      };
    }
  }, [zone]);

  // 1. Synchronous verified Annual Profection (0ms, exact reference formula)
  const profection = useMemo(() => {
    const rawBirthDate = String(queryParams.date ?? chart.params?.date ?? "").replace(/\//g, "-");
    const rawBirthTime = String(queryParams.time ?? chart.params?.time ?? "12:00:00");
    if (!rawBirthDate) return null;
    const natalObj = natalChatObjFrom(chart);
    const { birthDt, targetDt } = profectionDateTimesFromParams({
      date: rawBirthDate,
      time: rawBirthTime,
      datetime: `${todayCivil.date} ${todayCivil.time}`,
      dirZone: zone,
    });
    return deriveProfection(birthDt, targetDt, "y", "asc", natalObj);
  }, [chart, queryParams.date, queryParams.time, todayCivil.date, todayCivil.time, zone]);

  // 2. Real verified Firdaria timing calculation (cached per chart)
  const [firdariaPeriods, setFirdariaPeriods] = useState<FirdariaPeriod[] | null>(null);
  const [firdariaLoading, setFirdariaLoading] = useState(false);

  useEffect(() => {
    if (typeof jd !== "number" || typeof diurnal !== "boolean") {
      setFirdariaPeriods(null);
      return;
    }
    let cancelled = false;
    setFirdariaLoading(true);
    const req = { method: "firdaria", jd, zone, diurnal };
    loadDirectionCalculation(
      calcId,
      "predictive:firdaria-overview",
      req,
      () => invokeUniversalBackendRpc<FirdariaEnvelope>("western/timing/compute", req),
      {
        cacheable: (res) =>
          res?.ResultCode === 0 && Array.isArray(res.Result) && res.Result.length === 9,
      },
    )
      .then((res) => {
        if (cancelled) return;
        if (res?.ResultCode === 0 && Array.isArray(res.Result) && res.Result.length === 9) {
          setFirdariaPeriods(res.Result);
        }
        setFirdariaLoading(false);
      })
      .catch(() => {
        if (!cancelled) setFirdariaLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [calcId, jd, zone, diurnal]);

  const currentFirdaria = useMemo(() => {
    if (!firdariaPeriods) return null;
    const idx = boundedCurrentPeriod(firdariaPeriods, todayCivil.date);
    if (idx < 0) return null;
    const period = firdariaPeriods[idx];
    const nextStart = firdariaPeriods[idx + 1]?.subDirect[0]?.date ?? "";
    const sub = findCurrentSubPeriod(period, todayCivil.date);
    const interp = getFirdariaInterp(period.mainDirect);
    return { period, sub, nextStart, interp };
  }, [firdariaPeriods, todayCivil.date]);

  // 3. Real verified today's transits calculation
  const transit = useAstroLiveTransit(chart, true);
  const natalLabels = useMemo(
    () => ({
      ...natalChatObjFrom(chart),
      lots: asUnknownArray(payload.lots ?? chartRec.lots),
    }),
    [chart, payload.lots, chartRec.lots],
  );

  const profSign = profection ? ZODIAC_SIGNS[((profection.signIdx % 12) + 12) % 12] : null;
  const profRulerLabel = profection?.rulerId ? meaningLabel(profection.rulerId) : "";
  const profHouseTheme = profection ? HOUSE_THEMES_ZH[profection.house] ?? "" : "";

  const handleAskOverview = () => {
    const parts: string[] = [];
    if (currentFirdaria) {
      parts.push(
        `法达当前处于「${meaningLabel(currentFirdaria.period.mainDirect)}主限${currentFirdaria.sub ? ` / ${meaningLabel(currentFirdaria.sub.subDirect)}子限` : ""}」`,
      );
    }
    if (profection && profSign) {
      parts.push(
        `年度小限在第 ${profection.house} 宫（${profSign.zh}，年主星${profRulerLabel}，已满 ${profection.ageYears} 岁）`,
      );
    }
    const summaryText = parts.length ? parts.join("；") : `日期 ${todayCivil.date}`;
    dispatchOracleAsk({
      label: `此刻运势总览 · ${todayCivil.date}`,
      prompt: `请结合我的本命盘与当下推运（${summaryText}）以及今日精准行运，给我一份清晰易懂的近期运势重点与行动建议。`,
      technique: "direction",
      anchor: "此刻运势",
    });
  };

  return (
    <section className="direction-now-overview" aria-label="此刻运势总览">
      <header className="direction-now-hero">
        <div className="direction-now-hero-top">
          <div className="direction-now-hero-eyebrow">
            <Compass size={14} aria-hidden="true" />
            <span>此刻运势</span>
            <span className="direction-now-dot" aria-hidden="true">·</span>
            <span className="xy-telemetry-num">{todayCivil.date}</span>
          </div>
          {typeof diurnal === "boolean" && (
            <span className="direction-now-sect-badge">{diurnal ? "日生盘" : "夜生盘"}</span>
          )}
        </div>
        <h2 className="direction-now-hero-title">
          {chart.name || "当前命盘"}
          {profection ? <small className="xy-telemetry-num"> · 满 {profection.ageYears} 岁</small> : null}
        </h2>
        <p className="direction-now-hero-sub">
          同步汇总你当下的法达大限、年度小限与今日精准行运，轻触任意卡片可直达深度盘面。
        </p>
        <ShadcnButton
          type="button"
          size="sm"
          className="direction-now-ai-cta"
          onClick={handleAskOverview}
        >
          <Sparkles size={14} aria-hidden="true" />
          <span>问 AI 综合解读当下运势</span>
        </ShadcnButton>
      </header>

      <div className="direction-now-cycle-grid" role="group" aria-label="当下双核心运限">
        <button
          type="button"
          className="direction-now-cycle-card"
          onClick={() => onSelectTechnique?.("profection")}
        >
          <div className="direction-now-cycle-head">
            <span className="direction-now-cycle-kicker">年度小限</span>
            <ArrowRight size={14} aria-hidden="true" />
          </div>
          {profection && profSign ? (
            <>
              <div className="direction-now-cycle-main">
                <ZodiacIcon sign={profSign.id} size={18} />
                <strong>第 {profection.house} 宫 · {profSign.zh}</strong>
              </div>
              <div className="direction-now-cycle-meta">
                <span>年主星：</span>
                {profection.rulerId && <PlanetIcon planet={profection.rulerId} size={13} />}
                <b>{profRulerLabel}</b>
              </div>
              {profHouseTheme && <p className="direction-now-cycle-desc">{profHouseTheme}</p>}
            </>
          ) : (
            <p className="direction-now-cycle-desc">进入查看本年度流宫与主星</p>
          )}
        </button>

        <button
          type="button"
          className="direction-now-cycle-card"
          onClick={() => onSelectTechnique?.("firdaria")}
        >
          <div className="direction-now-cycle-head">
            <span className="direction-now-cycle-kicker">法达星限</span>
            <ArrowRight size={14} aria-hidden="true" />
          </div>
          {currentFirdaria ? (
            <>
              <div className="direction-now-cycle-main">
                <PlanetIcon planet={currentFirdaria.period.mainDirect} size={18} />
                <strong>{meaningLabel(currentFirdaria.period.mainDirect)}主限</strong>
              </div>
              <div className="direction-now-cycle-meta">
                {currentFirdaria.sub ? (
                  <>
                    <span>子限：</span>
                    <PlanetIcon planet={currentFirdaria.sub.subDirect} size={13} />
                    <b>{meaningLabel(currentFirdaria.sub.subDirect)}</b>
                  </>
                ) : null}
                {currentFirdaria.nextStart && (
                  <small className="xy-telemetry-num">至 {currentFirdaria.nextStart}</small>
                )}
              </div>
              {currentFirdaria.interp?.mainTheme && (
                <p className="direction-now-cycle-desc">{currentFirdaria.interp.mainTheme}</p>
              )}
            </>
          ) : (
            <p className="direction-now-cycle-desc">
              {firdariaLoading ? "正在推算当前大限与子限…" : "进入查看完整法达星限周期表"}
            </p>
          )}
        </button>
      </div>

      <section className="direction-now-section" aria-label="今日精准行运共振">
        <div className="direction-now-section-head">
          <div>
            <h3>今日精准行运共振</h3>
            <p>按误差紧密排序，点按右侧可立即追问</p>
          </div>
          <ShadcnButton
            type="button"
            size="xs"
            variant="outline"
            onClick={() => onSelectTechnique?.("givenyear")}
          >
            <span>流年双盘</span>
            <ArrowRight size={13} aria-hidden="true" />
          </ShadcnButton>
        </div>

        {transit.error && (
          <p role="alert" className="direction-now-error">{transit.error}</p>
        )}

        {transit.loading && !transit.result ? (
          <p role="status" className="direction-now-loading">正在同步今日行运星历…</p>
        ) : transit.result ? (
          <PredictiveAspectTable
            result={transit.result}
            natal={natalLabels}
            label="今日行运本命相位"
            moverTitle="行运星"
            maxCards={6}
          />
        ) : null}
      </section>

      <section className="direction-now-section" aria-label="高频推运直达">
        <div className="direction-now-section-head">
          <div>
            <h3>按场景深入推运</h3>
            <p>33 项专业古典与现代推运均已就绪</p>
          </div>
          <ShadcnButton
            type="button"
            size="xs"
            variant="ghost"
            onClick={() => onOpenTechniqueDrawer?.()}
          >
            <LayoutGrid size={13} aria-hidden="true" />
            <span>全部 33 项</span>
          </ShadcnButton>
        </div>

        <div className="direction-now-entry-grid">
          {QUICK_SCENARIO_ENTRIES.map((item) => (
            <button
              key={item.key}
              type="button"
              className="direction-now-entry-card"
              onClick={() => onSelectTechnique?.(item.key)}
            >
              <span className="direction-now-entry-icon" aria-hidden="true">
                {renderDirectionTechniqueIcon(item.key, 17)}
              </span>
              <span className="direction-now-entry-copy">
                <strong>{item.name}</strong>
                <small>{item.summary}</small>
              </span>
            </button>
          ))}
        </div>
      </section>
    </section>
  );
}
