import { SectionHeader } from "@/components/shared/SectionHeader";
import { Table } from "@/components/ui/table";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { ZHI_CANGGAN } from "../../platform/liuyao/LiuYaoConst.js";
import type { LiuyaoComputeResult } from "../../platform/liuyao/compute";
import { readRiYue } from "../../platform/liuyao/riYueResult";
import { visibleChangsheng } from "./liuyaoChangsheng";
import { pickDefaultFocusYao } from "./liuyaoPlainCopy";
import { hasCompleteRelatedData } from "./liuyaoRelatedData";
import { RELATED_CARDS } from "./liuyaoBoardHelpers";
import { LiuYaoShenShaEx } from "./LiuYaoShenShaEx";
import {
  asArray,
  isRecord,
  type LiuYaoAnalysis,
  type LiuYaoFushen,
  type LiuYaoLiuShenItem,
  type LiuYaoMove,
  type LiuYaoRelatedGua,
  type LiuYaoRelatedMap,
  type LiuYaoRiYueData,
  type LiuYaoRiYuePerYao,
  type LiuYaoRiYueTag,
  type LiuYaoSettings,
  type LiuYaoShenShaPerYao,
  type LiuYaoYao,
} from "./liuyaoTypes";

const YAO_STATE = (yin: boolean) => (yin ? "阴" : "阳");
const ZHI_CANGGAN_MAP = ZHI_CANGGAN as Record<string, string | undefined>;

type ChipTone = "bad" | "good";

function resultChip(text: string, tone?: ChipTone) {
  return <span key={text} className="xy-liuyao-result-chip" data-tone={tone}>{text}</span>;
}

function indexByPos<T extends { pos?: number }>(items: unknown): Map<number, T> {
  return new Map<number, T>(
    asArray<T>(items)
      .filter((item): item is T & { pos: number } => Boolean(item && typeof item.pos === "number" && Number.isInteger(item.pos)))
      .map((item) => [item.pos, item]),
  );
}

export interface LiuYaoProZhuangPanelProps {
  shown: LiuyaoComputeResult;
  settings: LiuYaoSettings;
  selectedYaoPos: number | null;
  onSelectYaoPos: (pos: number) => void;
}

export function LiuYaoProZhuangPanel({
  shown,
  settings,
  selectedYaoPos,
  onSelectYaoPos,
}: LiuYaoProZhuangPanelProps) {
  const result = isRecord(shown.analysis) ? (shown.analysis as LiuYaoAnalysis) : null;
  if (!shown.ok || !result) {
    return (
      <p role="status" className="xy-liuyao-reading-status">
        装卦暂无数据：{shown.error || "先完成起卦，再查看此处。"}
      </p>
    );
  }

  const { context, cast } = shown;
  const dongBian = result.dongBian;
  const movingCount = Number(dongBian?.movingCount ?? cast?.moving?.length ?? 0);
  const related: LiuYaoRelatedMap = isRecord(result.related) ? (result.related as LiuYaoRelatedMap) : {};
  const showWangShuai = settings?.wangShuaiCol !== false;
  const tipsOn = settings?.showTips !== false;
  const showLiu = !!settings?.sixGods;
  const showSha = !!settings?.shensha?.on;
  const direction = settings?.writeDir === "topDown" ? 1 : -1;
  const moves = new Map<number, LiuYaoMove>((dongBian?.moves || []).map((move) => [move.pos, move]));

  const renderTable = (
    data: LiuYaoAnalysis | LiuYaoRelatedGua,
    label: string,
    primary: boolean,
    simplify: boolean,
  ) => {
    const liuByPos = indexByPos<LiuYaoLiuShenItem>(data.liuShen);
    const shaByPos = indexByPos<LiuYaoShenShaPerYao>(data.shenSha?.perYao);
    const riYue = primary ? readRiYue(data, context) : null;
    const riYueData = riYue?.status === "valid" ? (riYue.value.riYue as unknown as LiuYaoRiYueData) : null;
    const ryByPos = indexByPos<LiuYaoRiYuePerYao>(primary ? riYueData?.perYao : data.riYue?.perYao);
    const fuByPos = indexByPos<LiuYaoFushen>(data.fushenAll);
    const showBian = primary && movingCount > 0;
    const gans = asArray<unknown>(data.gans);
    const yaos = asArray<LiuYaoYao>(data.yaos);
    const tags = (value: LiuYaoRiYueTag[] | undefined) => Array.isArray(value) && value.length
      ? value.map((tag, index) => <span key={index} title={tipsOn ? tag.why || undefined : undefined}>{resultChip(tag.t, tag.tone)}</span>)
      : "—";

    return (
      <Table className="xy-liuyao-zhuang-table" aria-label={label} density="compact" wrap
        containerProps={{ className: "xy-liuyao-table-wrap" }}>
        <thead><tr>
          {showLiu ? <th>六神</th> : null}<th>伏神</th><th>本爻</th><th>纳甲</th><th>六亲</th>
          <th>世应</th>{showWangShuai ? <th>旺衰</th> : null}<th>日辰</th><th>月建</th><th>状态</th>{showSha ? <th>神煞</th> : null}{showBian ? <th>动→变</th> : null}
        </tr></thead>
        <tbody>
          {yaos.toSorted((a, b) => direction * (Number(a.pos) - Number(b.pos))).map((y) => {
            const ls = liuByPos.get(y.pos);
            const ry = ryByPos.get(y.pos);
            const sha = shaByPos.get(y.pos)?.shensha || [];
            const gan = gans[y.pos - 1];
            const fu = y.fushen || fuByPos.get(y.pos);
            const move = primary ? moves.get(y.pos) : null;
            const simple = simplify && !moves.has(y.pos);
            const changshengText = visibleChangsheng(y.changsheng, settings);
            const canggan = y.zhi ? ZHI_CANGGAN_MAP[y.zhi] : undefined;
            const state = [
              y.xunKong ? resultChip(y.voidKind || "旬空", "bad") : null,
              y.yuePo ? resultChip("月破", "bad") : null,
              y.ruMu ? resultChip("入墓", "bad") : null,
              changshengText ? <span key="changsheng" data-testid="liuyao-changsheng">{resultChip(changshengText)}</span> : null,
              y.anDong === "暗动" ? resultChip("暗动", "good") : null,
              ...(Array.isArray(y.sanCeng) ? y.sanCeng.filter((t) => t === "岁破" || t === "日破").map((t) => resultChip(t, "bad")) : []),
              y.yuqiStrong ? resultChip("余气强", "good") : null,
            ].filter(Boolean);

            return (
              <tr
                key={y.pos}
                aria-label={`第${y.pos}爻`}
                data-moving={move ? true : undefined}
                data-selected={primary && (selectedYaoPos ?? pickDefaultFocusYao(result)) === Number(y.pos) ? true : undefined}
                onClick={primary ? () => onSelectYaoPos(Number(y.pos)) : undefined}
              >
                {showLiu ? <td>{ls?.liushen || "—"}</td> : null}
                <td>{fu ? `${fu.liuqin || ""}${fu.zhi || ""}${fu.wuxing || ""}` : "—"}</td>
                <td className="whitespace-nowrap">{move ? "○ " : ""}{YAO_STATE(Boolean(y.yin))}{move ? " 动" : ""}</td>
                <td><span title={!simple && tipsOn && canggan ? `藏干 ${canggan}` : undefined}>{simple ? y.zhi : <>{gan ? String(gan) : ""}{y.zhi}{y.wuxing ? `（${y.wuxing}）` : ""}</>}</span></td>
                <td>{simple ? "" : y.liuqin || "—"}</td><td>{y.shiYing || "—"}</td>
                {showWangShuai ? <td>{y.wangShuai || "—"}</td> : null}
                <td>{tags(ry?.day?.tags)}</td><td>{tags(ry?.month?.tags)}</td>
                <td>{state.length ? state : "—"}</td>
                {showSha ? <td>{sha.length ? sha.map((name) => resultChip(name)) : "—"}</td> : null}
                {showBian ? <td>{move ? <>{move.bian?.zhi}{move.bian?.wuxing}{move.bian?.liuqin}{move.jinShen ? resultChip("进神", "good") : null}{move.tuiShen ? resultChip("退神", "bad") : null}{move.fanYin ? resultChip("反吟", "bad") : null}{move.fuYin ? resultChip("伏吟", "bad") : null}{move.huiTou?.sheng ? resultChip("回头生", "good") : null}{move.huiTou?.ke ? resultChip("回头克", "bad") : null}{move.huiTou?.chong ? resultChip("回头冲", "bad") : null}{move.huiTou?.he ? resultChip("回头合", "good") : null}{move.huaKong ? resultChip("化空", "bad") : null}{move.huaPo ? resultChip("化破", "bad") : null}{move.huaMu ? resultChip("化墓", "bad") : null}{move.huaJue ? resultChip("化绝", "bad") : null}</> : "—"}</td> : null}
              </tr>
            );
          })}
        </tbody>
      </Table>
    );
  };

  const selected = Array.isArray(settings?.relatedCards) ? settings.relatedCards : null;
  const cards = RELATED_CARDS.filter(({ key }) => (!selected || selected.includes(key)) &&
    (key !== "bian" || (movingCount > 0 && settings?.biangua !== "movingOnly")));

  return (
    <div className="xy-liuyao-stack">
      <section className="xy-liuyao-stack" aria-label="本卦装卦">
        <SectionHeader title={result.gua?.name ? `本卦 · ${result.gua.name}` : "本卦装卦"} titleAs="h5" titleClassName="text-sm" />
        {renderTable(result, "六爻装卦表", true, false)}
      </section>
      {cards.length ? <InspectorSection title="关联卦" description="完整装卦 · 六亲皆按本卦宫">
        {cards.map(({ key, label }) => {
          const data = related[key];
          const complete = Boolean(data && hasCompleteRelatedData(data, settings));
          const typ = typeof data?.palaceType?.palace === "string" && data.palaceType.palace.trim() &&
            typeof data.palaceType.type === "string" && data.palaceType.type.trim()
            ? `${data.palaceType.palace}宫·${data.palaceType.type}` : "";
          return <section key={key} aria-label={`${label}关联卦`} className="grid min-w-0 gap-1.5 pb-2">
            <SectionHeader title={complete && data ? `${label} · ${data.name}` : label} description={complete ? typ : undefined} />
            {complete && data ? renderTable(data, `${label}装卦表`, false, key === "bian" && !!settings?.bianguaSimplify) : <p role="status">{label}逐爻数据不完整，未显示。</p>}
          </section>;
        })}
      </InspectorSection> : null}

      <LiuYaoShenShaEx analysis={result} context={context} />

      {dongBian && Number(dongBian.movingCount ?? 0) > 0 && (
        <InspectorSection title="动变">
          <div>
            {dongBian.bianGua?.name ? `之卦「${dongBian.bianGua.name}」` : ""}
            {dongBian.guaFuYin ? resultChip("卦伏吟", "bad") : null}
            {dongBian.guaFanYin ? resultChip("卦反吟", "bad") : null}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(dongBian.moves || []).map((m) => (
              <span key={m.pos} className="rounded-md border border-xy-border px-1.5 py-0.5 text-xs">
                {m.pos}爻 {m.ben?.zhi}{m.ben?.wuxing} → {m.bian?.zhi}{m.bian?.wuxing}
                {m.jinShen ? resultChip("进神", "good") : null}
                {m.tuiShen ? resultChip("退神", "bad") : null}
                {m.fuYin ? resultChip("伏吟", "bad") : null}
                {m.fanYin ? resultChip("反吟", "bad") : null}
                {m.huiTou?.sheng ? resultChip("化回头生", "good") : null}
                {m.huiTou?.ke ? resultChip("化回头克", "bad") : null}
                {m.huiTou?.chong ? resultChip("化冲", "bad") : null}
                {m.huiTou?.he ? resultChip("化合", "good") : null}
                {m.huaKong ? resultChip("化空", "bad") : null}
                {m.huaPo ? resultChip("化破", "bad") : null}
                {m.huaMu ? resultChip("化墓", "bad") : null}
                {m.huaJue ? resultChip("化绝", "bad") : null}
              </span>
            ))}
          </div>
          {Array.isArray(dongBian.blindEffects) && dongBian.blindEffects.length > 0 ? (
            <section aria-label="盲派变爻作用" style={{ marginTop: 8 }}>
              <strong>盲派 · 变爻作用本卦他爻</strong>
              {dongBian.blindEffects.map((effect, index) => (
                <div key={`${effect.from}-${effect.to}-${index}`}>{`第${effect.from}爻(变)${effect.rel}第${effect.to}爻 ${effect.toLiuqin || ""}`}</div>
              ))}
            </section>
          ) : null}
        </InspectorSection>
      )}
    </div>
  );
}
