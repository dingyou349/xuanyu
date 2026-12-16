import { useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import type { TimePlaceValue } from "../../components/time/TimePlaceControls";
import { liuyaoYearGanZhi } from "../../platform/liuyao/adapter";
import { LIUYAO_GENDER_LABELS, liuyaoCastLabel, type LiuyaoCastFields } from "../../platform/liuyao/castFields";
import type { LiuyaoComputeResult } from "../../platform/liuyao/compute";
import { zhouyiOrdinal } from "../../platform/liuyao/zhouyiOrdinal";
import { LiuYaoBasicShenSha, LiuYaoOverviewDetails } from "./LiuYaoOverviewDetails";
import { LiuYaoRiYue } from "./LiuYaoRiYue";
import { LiuYaoShenShaEx } from "./LiuYaoShenShaEx";
import { LiuYaoYueLiuShen } from "./LiuYaoYueLiuShen";
import { asArray, isRecord, type LiuYaoAnalysis, type LiuYaoRelatedMap, type LiuYaoSettings, type LiuYaoYao } from "./liuyaoTypes";

export interface LiuYaoProOverviewPanelProps {
  shown: LiuyaoComputeResult;
  draft: TimePlaceValue;
  gender: keyof typeof LIUYAO_GENDER_LABELS;
  castInputs: LiuyaoCastFields;
  settings: LiuYaoSettings;
  randomRunning: boolean;
}

export function LiuYaoProOverviewPanel({
  shown,
  draft,
  gender,
  castInputs,
  settings,
  randomRunning,
}: LiuYaoProOverviewPanelProps) {
  const result = isRecord(shown.analysis) ? (shown.analysis as LiuYaoAnalysis) : null;
  const yaos = useMemo(() => asArray<LiuYaoYao>(result?.yaos), [result?.yaos]);

  const liuqinGroups = useMemo(() => {
    const order = ["父母", "兄弟", "子孙", "妻财", "官鬼"];
    const found = new Map<string, number[]>();
    yaos
      .toSorted((a, b) => Number(a?.pos) - Number(b?.pos))
      .forEach((y) => {
        if (!y?.liuqin) return;
        const arr = found.get(y.liuqin) || [];
        arr.push(Number(y.pos));
        found.set(y.liuqin, arr);
      });
    return order.filter((k) => found.has(k)).map((k) => ({ liuqin: k, positions: found.get(k) as number[] }));
  }, [yaos]);

  if (!shown.ok || !result) {
    return (
      <p role="status" className="xy-liuyao-reading-status">
        概览暂无数据：{shown.error || "先完成起卦，再查看此处。"}
      </p>
    );
  }

  const { nongli, cast, context } = shown;
  const related: LiuYaoRelatedMap = isRecord(result.related) ? (result.related as LiuYaoRelatedMap) : {};
  const dongBian = result.dongBian;
  const yongShen = result.yongShen;
  const yingqi = result.yingqi;
  const shiYao = yaos.find((y) => y?.shiYing === "世");
  const yingYao = yaos.find((y) => y?.shiYing === "应");
  const movingCount = Number(dongBian?.movingCount ?? cast?.moving?.length ?? 0);
  const ordinal = zhouyiOrdinal(result.gua?.value);

  return (
    <div className="xy-liuyao-stack">
      <Card as="section" size="sm" className="xy-liuyao-gua-summary gap-0 py-0" aria-label="本卦与空亡">
        <CardContent className="grid gap-2 py-3">
          <SectionHeader title={result.gua?.name || cast?.guaName || "本卦"} titleAs="h4" titleClassName="xy-liuyao-gua-name"
            description={`${result.palaceType?.palace || "—"}宫 · ${result.palaceType?.type || "—"}`}
            action={ordinal !== null ? <span className="xy-liuyao-gua-ordinal">第 {ordinal} 卦</span> : null} />
          {(result.guaXing?.ben || result.guaXing?.bian) && <div className="xy-liuyao-reading-tags">
            {result.guaXing.ben && <span>本卦 {result.guaXing.ben}</span>}
            {result.guaXing.bian && <span>之卦 {result.guaXing.bian}</span>}
          </div>}
        </CardContent>
        <dl className="xy-liuyao-kong-pairs">
          <div><dt>旬空</dt><dd>{result.kongPair || "—"}</dd></div>
          <div><dt>月空</dt><dd>{result.monthKong || "—"}</dd></div>
        </dl>
      </Card>

      <InspectorSection title="世应与动爻" label="六爻概览汇总">
        <div className="xy-liuyao-position-pair" role="group" aria-label="世应">
          <div>
            <strong>{shiYao ? `世在 ${shiYao.pos} 爻` : "世爻暂无数据"}</strong>
            {shiYao && <span>{shiYao.liuqin || "—"}{shiYao.zhi || ""}</span>}
          </div>
          {yingYao && <div>
            <strong>{`应在 ${yingYao.pos} 爻`}</strong>
            <span>{yingYao.liuqin || "—"}{yingYao.zhi || ""}</span>
          </div>}
        </div>
        <dl className="xy-liuyao-reading-rows">
          <KeyValueRow as="div" label="动爻" value={<>
            <strong>{movingCount > 0 ? `${movingCount} 爻发动` : "静卦"}</strong>
            {movingCount > 0 && <span className="text-xy-text-secondary"> · 第 {cast?.moving.join("、")} 爻</span>}
            {dongBian?.bianGua?.name && <span className="block">之卦 {dongBian.bianGua.name}</span>}
          </>} />
          <KeyValueRow as="div" label="六亲落爻" value={
            liuqinGroups.length ? <ul className="xy-liuyao-reading-tags">
              {liuqinGroups.map((group) => <li key={group.liuqin}>{group.liuqin} {group.positions.map((pos) => `${pos}爻`).join("")}</li>)}
            </ul> : "暂无数据"
          } />
          {result.guaShen?.body && <KeyValueRow as="div" label="卦身" value={
            `${result.guaShen.body}${result.guaShen.onChart ? "（在卦）" : "（不上卦）"}`
          } />}
        </dl>
      </InspectorSection>

      {yongShen && (
        <InspectorSection title="用神" label="用神、原神、忌神与仇神">
          <p className="xy-liuyao-yong-primary">
            <strong>{yongShen.label}（{yongShen.yong}）</strong>
            {yongShen.located?.yong?.primary ? <span> · 取 {yongShen.located.yong.primary} 爻</span> : null}
          </p>
          {yongShen.located?.yong?.candidates?.length ? <p className="text-xy-text-secondary">
            候选：{yongShen.located.yong.candidates.map((c) => `${c.pos}爻(${c.score})`).join("、")}
          </p> : null}
          {yongShen.note && <p className="text-xy-text-muted">{yongShen.note}</p>}
          <dl className="xy-liuyao-cast-facts">{([
            ["secondary", "兼看"], ["yuan", "原神"], ["ji", "忌神"], ["chou", "仇神"],
          ] as const).map(([key, label]) => {
            const role = yongShen.located?.[key];
            return role && <div key={key}><dt>{label}</dt><dd>{role.target}{role.primary ? ` · 第 ${role.primary} 爻` : ""}</dd></div>;
          })}</dl>
        </InspectorSection>
      )}

      <InspectorSection title="起卦资料">
        <dl className="xy-liuyao-reading-rows">
          <KeyValueRow as="div" label="起卦时间" value={`${draft.date} ${draft.time}`} />
          <KeyValueRow as="div" label="地点" value={[draft.cityName, [draft.longitude, draft.latitude].filter((value) => value != null && value !== "").join(" · ")].filter(Boolean).join(" · ") || "—"} />
          <KeyValueRow as="div" label="四柱" value={[liuyaoYearGanZhi(nongli, settings.yearBoundary), nongli?.monthGanZi, nongli?.dayGanZi, nongli?.timeGanZi || nongli?.time].filter(Boolean).join(" · ") || "—"} />
          <KeyValueRow as="div" label="起卦方式" value={randomRunning ? "随机预览" : liuyaoCastLabel(cast?.mode) || "—"} />
          <KeyValueRow as="div" label="求测人性别" value={LIUYAO_GENDER_LABELS[gender]} />
          <KeyValueRow as="div" label="数字" value={cast?.mode === "number" && castInputs.numberValue ? castInputs.numberValue : "—"} />
          {nongli?.jieqi && <KeyValueRow as="div" label="节气" value={nongli.jieqi} />}
          {!!result.heHui?.length && <KeyValueRow as="div" label="合会" value={result.heHui.map((h) => `${h.type || ""}${h.zhis || ""}${h.wuxing || ""}`).join("；")} />}
        </dl>
      </InspectorSection>

      <InspectorSection title="关联卦">
        <dl className="xy-liuyao-cast-facts">
          {([["bian", "变卦"], ["hu", "互卦"], ["zong", "综卦"], ["cuo", "错卦"]] as const).map(([key, label]) => (
            <div key={key}><dt>{label}</dt><dd>{related[key]?.name || "—"}</dd></div>
          ))}
        </dl>
      </InspectorSection>

      <LiuYaoOverviewDetails analysis={result} />

      {yingqi?.rules?.length ? (
        <InspectorSection title="应期">
          <ul className="xy-liuyao-overview-list">
            {yingqi.rules.slice(0, 8).map((r, i) => (
              <li key={i}>{r.rule}{r.targets?.length ? `（${r.targets.join("、")}）` : ""} — {r.hint || r.scope || ""}</li>
            ))}
          </ul>
        </InspectorSection>
      ) : null}

      <LiuYaoRiYue analysis={result} context={context} />
      <LiuYaoShenShaEx analysis={result} context={context} />
      <LiuYaoYueLiuShen analysis={result} settings={settings} />
      <LiuYaoBasicShenSha shenSha={result.shenSha} />
    </div>
  );
}
