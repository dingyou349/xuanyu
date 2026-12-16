import { Button as ShadcnButton } from "@/components/ui/button";
import {
  INGRESSES,
  SEASON_INGRESS_CN,
  ingressDurationMonths,
  ingressGovernance,
} from "../../platform/mundane/index";
import {
  ascendingRulerOf,
  type MundaneBackendTask,
  type MundaneChartResult,
  type MundaneFacts,
  type MundaneIngressItem,
  type MundaneRulesetConfig,
  type MundaneSeasonalSeed,
} from "./mundaneTypes";
import {
  Block,
  DANGER,
  Missing,
  MundaneSkeletonBlock,
  MundaneSpecialAxesBlock,
  MundaneWeatherBlock,
  noteStyle,
  rowStyle,
} from "./MundaneSharedBlocks";

const seasonIngressCn = SEASON_INGRESS_CN as Record<string, string | undefined>;

export function MundaneIngressOverviewBlocks({
  referenceLayout,
  ingressMoment,
  ingressTerm,
  ingressRule,
  yearNow,
  value,
  facts,
  type,
  cfg,
  seasonal,
  onRunSeasonal,
  onCastSeasonalIngress,
}: {
  referenceLayout: boolean;
  ingressMoment: string;
  ingressTerm: string;
  ingressRule: string;
  yearNow: number;
  value: MundaneChartResult | null;
  facts: MundaneFacts | null;
  type: string;
  cfg: MundaneRulesetConfig;
  seasonal: MundaneBackendTask<MundaneSeasonalSeed>;
  onRunSeasonal: () => void;
  onCastSeasonalIngress: (term: string, time: string) => void;
}) {
  const ingresses = INGRESSES as MundaneIngressItem[];
  return (
    <>
      <Block
        title="年盘概要"
        extra={<ShadcnButton variant="outline" size="compact" type="button" onClick={onRunSeasonal} disabled={seasonal.busy}>{seasonal.busy ? "计算中…" : "起四季盘"}</ShadcnButton>}
      >
        {referenceLayout && !ingressMoment ? <div style={noteStyle}>左栏选年份与入宫节气，点「排入宫盘」按精确入宫时刻起盘。春分白羊入宫盘 = 该年年盘。</div> : !value ? <Missing what="请先起盘" /> : (() => {
          const yl = ascendingRulerOf(value);
          const term = referenceLayout ? ingressTerm : "春分";
          const ing = ingresses.find(i => i.term === term);
          const effRule = ingressRule !== "auto" ? ingressRule : cfg.ingressRule;
          const gov = yl ? ingressGovernance(yl.signKey, effRule, term) : null;
          return (
            <>
              <div style={rowStyle}>{`年份 ${yearNow} · ${ing ? ing.label.split("（")[0] : "春分入宫"}`}</div>
              {yl ? (
                <div style={rowStyle}>
                  {`上升 ${yl.signCn} → 年主星(命主) ${yl.rulerCn}（本盘上升 ${yl.modality === "fixed" ? "固定" : (yl.modality === "mutable" ? "变动" : "基本")}星座 · ${cfg.label} → 主管约 ${gov ? gov.spanMonths : ingressDurationMonths(yl.signKey)} 个月）`}
                </div>
              ) : <Missing what="上升座（本盘缺四轴）" />}
              {gov ? <div style={noteStyle}>{`${gov.note}${gov.needSeasonal && gov.needSeasonal.length ? `；须再起 ${(gov.needSeasonal as string[]).map(s => seasonIngressCn[s] || s).join(" / ")} 入境盘` : ""}`}</div> : null}
            </>
          );
        })()}
        {seasonal.err ? <div style={{ ...noteStyle, color: DANGER, marginTop: 4 }}>{seasonal.err}</div> : null}
        {seasonal.data ? (
          <div style={{ ...rowStyle, marginTop: 4 }}>
            {ingresses.map(ing => {
              const hit = seasonal.data?.[ing.term];
              return (
                <div key={ing.term}>
                  {`${seasonIngressCn[ing.signKey] || ing.term}：${hit && hit.time ? String(hit.time).slice(0, 16) : "暂无数据"}`}
                  {referenceLayout && hit?.time && (
                    <ShadcnButton variant="outline" size="compact" type="button" onClick={() => onCastSeasonalIngress(ing.term, hit.time!)}>起此季盘</ShadcnButton>
                  )}
                </div>
              );
            })}
          </div>
        ) : <Missing what="四季入宫时刻（请点击「起四季盘」计算）" />}
      </Block>
      {facts ? <MundaneSkeletonBlock facts={facts} /> : null}
      {facts ? <MundaneWeatherBlock facts={facts} type={type} /> : null}
      {facts ? <MundaneSpecialAxesBlock facts={facts} /> : null}
    </>
  );
}
