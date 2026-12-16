import { InspectorSection } from "@/components/workbench/InspectorSection";
import type { LiuyaoComputeResult } from "../../platform/liuyao/compute";
import { readRiYue } from "../../platform/liuyao/riYueResult";
import { liuyaoOpeningInfo } from "./liuyaoChangsheng";
import { LiuYaoDuanJue } from "./LiuYaoDuanJue";
import { LiuYaoGuFa } from "./LiuYaoGuFa";
import { LiuYaoRiYue } from "./LiuYaoRiYue";
import { LiuYaoShenShaEx } from "./LiuYaoShenShaEx";
import { LiuYaoShiKan } from "./LiuYaoShiKan";
import { LiuYaoYueLiuShen } from "./LiuYaoYueLiuShen";
import { isRecord, type LiuYaoAnalysis, type LiuYaoSettings } from "./liuyaoTypes";

export interface LiuYaoProDuanJuePanelProps {
  shown: LiuyaoComputeResult;
  settings: LiuYaoSettings;
}

export function LiuYaoProDuanJuePanel({ shown, settings }: LiuYaoProDuanJuePanelProps) {
  const result = isRecord(shown.analysis) ? (shown.analysis as LiuYaoAnalysis) : null;
  if (!shown.ok || !result) {
    return (
      <p role="status" className="xy-liuyao-reading-status">
        未起卦：先在上方选起卦方式并填齐输入，再来看断诀。
      </p>
    );
  }

  const { cast, context } = shown;
  const opening = liuyaoOpeningInfo(result, context, settings);
  const riYue = readRiYue(result, context);
  const yingqi = result.yingqi;

  return (
    <div className="xy-liuyao-stack">
      {riYue.status === "valid" ? (
        <section className="xy-liuyao-opening" aria-label="开局信息（三层环境）">
          <h5 className="m-0 font-semibold">开局信息（三层环境）</h5>
          <div className="xy-liuyao-environment">
            {[
              { tier: "太岁", sub: "一年之主", zhi: riYue.value.env.taiSui, poName: "岁破", po: riYue.value.env.suiPo },
              { tier: "月建", sub: "一月司令", zhi: riYue.value.env.yueJian, poName: "月破", po: riYue.value.env.yuePo, note: "最忌爻冲月建" },
              { tier: "日建", sub: "一日之君", zhi: riYue.value.env.riZhi, poName: "日破", po: riYue.value.env.riPo, note: "日下暗中之应" },
            ].map((tier) => (
              <div key={tier.tier}>
                <span>{tier.tier} {tier.sub}</span> <b>{tier.zhi || "—"}</b> <span>{tier.poName} {tier.po || "—"}</span>
                {tier.note ? <small>{tier.note}</small> : null}
              </div>
            ))}
          </div>
          {riYue.value.nayinDay ? <div>日辰纳音 {riYue.value.nayinDay.name}({riYue.value.nayinDay.wuxing})</div> : null}
          {opening.day ? <div role="region" aria-label="日干禄马生旺墓">日干禄马生旺墓（{opening.modeLabel}）：{opening.day}</div> : null}
          {opening.yong ? <div role="region" aria-label="用神禄马生旺墓">用神禄马生旺墓：{opening.yong}</div> : null}
          {result.shiShen ? (
            <div>世身（{result.shiShen.mode === "lichunfeng" ? "亥子起" : "子午起"}）：第{result.shiShen.pos}爻 {result.shiShen.zhi}{result.shiShen.wuxing}{result.shiShen.liuqin}</div>
          ) : null}
        </section>
      ) : null}
      <LiuYaoRiYue analysis={result} context={context} />
      <LiuYaoShenShaEx analysis={result} context={context} />
      <LiuYaoYueLiuShen analysis={result} settings={settings} />
      <LiuYaoShiKan analysis={result} context={context} settings={settings} cast={cast} />
      <LiuYaoDuanJue analysis={result} context={context} settings={settings} cast={cast} />
      {yingqi ? (
        <InspectorSection title="应期候选">
          <ul className="xy-liuyao-overview-list">
            {[...(Array.isArray(yingqi.rules) ? yingqi.rules : []), ...(Array.isArray(yingqi.byAsk) ? yingqi.byAsk : [])].map((rule, i) => (
              <li key={i} className="border-b border-xy-border pb-2 last:border-0">
                <div className="text-xy-text">
                  <strong>{rule.rule}</strong>{Array.isArray(rule.targets) && rule.targets.length ? ` → ${rule.targets.join("、")}` : ""}
                </div>
                <p className="text-xy-text-muted">{`[${rule.scope || ""}·${rule.source || ""}]`}{rule.hint ? ` ${rule.hint}` : ""}</p>
              </li>
            ))}
          </ul>
        </InspectorSection>
      ) : null}
      <LiuYaoGuFa analysis={result} context={context} settings={settings} />
    </div>
  );
}
