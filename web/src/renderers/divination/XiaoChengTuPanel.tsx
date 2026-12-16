import { useEffect, useMemo, useRef, useState } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { ResponsiveWorkbench } from "@/components/workbench/ResponsiveWorkbench";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { CnyibuDualPersonaWrapper } from "./CnyibuDualPersonaWrapper";
import { XiaoChengTuBoard } from "./XiaoChengTuBoard";
import { XiaoChengTuDetails } from "./XiaoChengTuDetails";
import { XiaoChengTuSettings } from "./XiaoChengTuSettings";
import {
  DEFAULT_INPUT,
  DI_PAN,
  buildXiaoChengTuView,
  castXiaoChengTu,
  klineOpt,
  klineYongGong,
  suggestGong,
  type KlineForm,
  type Koujing,
  type QiguaFa,
  type XiaoChengTuInput,
  type XiaoChengTuQi,
} from "../../platform/xiaochengtu/adapter";
import { buildXiaoChengTuSnapshotText } from "../../ai/original/mantic/xiaochengtuSnapshot";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import {
  readSmallDivinationWorkspace,
  smallDivinationSnapshotMeta,
  smallDivinationSourceKey,
  smallDivinationTimeLines,
} from "../../platform/smallDivinationCase";
import type { TimePlaceValue } from "../../components/time/TimePlaceControls";

export interface XiaoChengTuPanelProps {
  /** 宿主命盘对象；`result.qi` 为存档/挂载的冻结之卦（回放不重起）。 */
  chart?: {
    kind?: string;
    params?: unknown;
    result?: unknown;
  };
}

interface FrozenXiaoChengTuState {
  moment?: TimePlaceValue;
  fa?: QiguaFa;
  input?: XiaoChengTuInput;
  kline?: KlineForm;
  tabKey?: string;
  qi?: XiaoChengTuQi;
  yongGong?: number;
  koujing?: Koujing;
  askEvent?: string;
}

/** 宿主 result 里冻结之卦（存档/挂载回放）：有则回放，绝不重起。 */
function frozenFromChart(chart: XiaoChengTuPanelProps["chart"]): {
  qi: XiaoChengTuQi | null;
  options: Record<string, unknown>;
  askEvent: string;
  state: FrozenXiaoChengTuState | undefined;
} {
  const workspace = readSmallDivinationWorkspace(chart);
  if (workspace?.kind === "xiaochengtu") {
    const s = workspace.state as FrozenXiaoChengTuState;
    return {
      qi: (s.qi as XiaoChengTuQi) ?? null,
      options: { yongGong: s.yongGong, piKoujing: s.koujing },
      askEvent: typeof s.askEvent === "string" ? s.askEvent : "",
      state: s,
    };
  }
  const result = chart && typeof chart === "object" && chart.result && typeof chart.result === "object"
    ? (chart.result as Record<string, unknown>)
    : null;
  const qi = result?.qi && typeof result.qi === "object" && (result.qi as XiaoChengTuQi).ben
    ? (result.qi as XiaoChengTuQi)
    : null;
  const options = result?.options && typeof result.options === "object"
    ? (result.options as Record<string, unknown>)
    : {};
  return {
    qi,
    options,
    askEvent: typeof result?.askEvent === "string" ? result.askEvent : "",
    state: undefined,
  };
}

export function XiaoChengTuPanel({ chart }: XiaoChengTuPanelProps) {
  return <XiaoChengTuWorkspace key={chart ? smallDivinationSourceKey(chart) : "standalone"} chart={chart} />;
}

function XiaoChengTuWorkspace({ chart }: XiaoChengTuPanelProps) {
  const frozen = useMemo(() => frozenFromChart(chart), [chart]);
  const frozenKey = frozen.qi ? JSON.stringify(frozen.qi) : "";
  const sourceParams: Record<string, unknown> = chart?.params && typeof chart.params === "object"
    ? (chart.params as Record<string, unknown>)
    : {};

  const [moment, setMoment] = useState<TimePlaceValue>(() => {
    const initial: TimePlaceValue = frozen.state?.moment || {
      date: String(sourceParams.date || ""),
      time: String(sourceParams.time || ""),
      zone: String(sourceParams.zone || ""),
      latitude: (sourceParams.latitude ?? sourceParams.lat) as number | string | undefined,
      longitude: (sourceParams.longitude ?? sourceParams.lon) as number | string | undefined,
      cityName: String(sourceParams.cityName || sourceParams.place || ""),
    };
    const date = String(initial.date || "");
    return {
      ...initial,
      date: date && !date.startsWith("-") && Number(sourceParams.ad) < 0 ? `-${date.replace(/^\+/, "")}` : date,
    };
  });
  const [includeMoment, setIncludeMoment] = useState(() => !frozen.qi || Boolean(frozen.state?.moment));
  const hasMoment = Boolean(moment.date && moment.time && moment.zone);
  const changeTimePlace = (next: TimePlaceValue) => {
    setMoment(next);
    setIncludeMoment(true);
  };

  const [fa, setFa] = useState<QiguaFa>(frozen.state?.fa || frozen.qi?.mode || "manual");
  const [input, setInput] = useState<XiaoChengTuInput>(() =>
    frozen.state?.input || {
      ...DEFAULT_INPUT,
      ...(frozen.qi
        ? { up: frozen.qi.ben.up, lo: frozen.qi.ben.lo, dongYaos: frozen.qi.dongYaos || [], counts: frozen.qi.counts || DEFAULT_INPUT.counts }
        : {}),
    },
  );
  const [yongGong, setYongGong] = useState<number>(Number(frozen.options.yongGong) || 1);
  const [koujing, setKoujing] = useState<Koujing>(frozen.options.piKoujing === "yiwen" ? "yiwen" : "zheng");
  const [askEvent, setAskEvent] = useState<string>(frozen.askEvent);
  const [kline, setKline] = useState<KlineForm>(frozen.state?.kline || { body: "", upper: false, lower: false });
  const [qi, setQi] = useState<XiaoChengTuQi | null>(frozen.qi);
  const [error, setError] = useState("");
  const [tabKey, setTabKey] = useState(frozen.state?.tabKey || "tuidao");
  const appliedKey = useRef(frozenKey);

  useEffect(() => {
    if (!frozen.qi || appliedKey.current === frozenKey) return;
    appliedKey.current = frozenKey;
    setQi(frozen.qi);
    setYongGong(Number(frozen.options.yongGong) || 1);
    setKoujing(frozen.options.piKoujing === "yiwen" ? "yiwen" : "zheng");
    setAskEvent(frozen.askEvent);
    setError("");
  }, [frozen, frozenKey]);

  const view = useMemo(
    () => (qi ? buildXiaoChengTuView({ qi, yongGong, piKoujing: koujing, askEvent, kline }) : null),
    [qi, yongGong, koujing, askEvent, kline],
  );

  useEffect(() => {
    if (!view || !view.pan || !view.qi) {
      invalidateTechniqueSnapshot("xiaochengtu");
      return;
    }
    const text = buildXiaoChengTuSnapshotText(view.pan, view.qi, {
      yongGong: view.yongGong,
      piKoujing: koujing,
      askEvent,
      kline: klineOpt(kline),
      timeLines: includeMoment && hasMoment ? smallDivinationTimeLines({ moment }) : [],
    });
    saveTechniqueSnapshot("xiaochengtu", text, {
      tab: "xiaochengtu",
      builder: "buildXiaoChengTuSnapshotText",
      source: "ai/original/mantic/xiaochengtuSnapshot",
      ...(chart?.kind === "xiaochengtu"
        ? smallDivinationSnapshotMeta(
            chart,
            { fa, input, qi, yongGong, koujing, askEvent, kline, tabKey, ...(includeMoment && hasMoment ? { moment } : {}) },
            text,
          )
        : {}),
    });
  }, [chart, view, fa, input, yongGong, koujing, askEvent, kline, tabKey, moment, includeMoment, hasMoment]);

  const patch = (p: Partial<XiaoChengTuInput>) => setInput((prev) => ({ ...prev, ...p }));
  const doQiGua = () => {
    const result = castXiaoChengTu(fa, input);
    if (!result.ok || !result.qi) {
      setError(result.error || "起卦失败");
      setQi(null);
      invalidateTechniqueSnapshot("xiaochengtu");
      return;
    }
    setError("");
    setQi(result.qi);
  };

  const klineHit = klineYongGong(kline);
  const suggest = suggestGong(askEvent);
  const tabs = useMemo(() => {
    const list = ["tuidao", "sixiang", "yingqi", "gongyi"];
    if (qi && qi.mode === "stock") list.push("stock");
    list.push("qigua");
    return list;
  }, [qi]);
  const activeTab = tabs.indexOf(tabKey) >= 0 ? tabKey : "tuidao";
  const g0 = view?.yongGong ?? yongGong;

  const settings = (
    <XiaoChengTuSettings
      hasMoment={hasMoment}
      moment={moment}
      fa={fa}
      input={input}
      yongGong={yongGong}
      koujing={koujing}
      askEvent={askEvent}
      kline={kline}
      klineHit={klineHit}
      suggest={suggest}
      hasQi={Boolean(qi)}
      error={error}
      onChangeTimePlace={changeTimePlace}
      onFaChange={setFa}
      onPatchInput={patch}
      onYongGongChange={setYongGong}
      onKoujingChange={setKoujing}
      onAskEventChange={setAskEvent}
      onKlineChange={setKline}
      onDoQiGua={doQiGua}
    />
  );

  const stage = (
    <main className="xy-chart-side-stage flex min-h-48 min-w-0 flex-col rounded-xl border border-xy-border bg-xy-surface p-3 lg:min-h-0" aria-label="小成图盘面">
      {!qi || !view ? (
        <div className="m-auto flex flex-col items-center gap-3 text-center text-sm text-xy-text-muted">
          <p className="m-0">未起卦：择起卦法并点「起卦」后出盘。</p>
          <ShadcnButton type="button" size="sm" variant="default" onClick={doQiGua}>
            立即起卦
          </ShadcnButton>
        </div>
      ) : (
        <XiaoChengTuBoard view={view} />
      )}
    </main>
  );

  const details = (
    <XiaoChengTuDetails
      qi={qi}
      view={view}
      tabs={tabs}
      activeTab={activeTab}
      g0={g0}
      kline={kline}
      klineHit={klineHit}
      onTabChange={setTabKey}
    />
  );

  const xctPlainResult = qi && view
    ? {
        title: `${qi.ben.name} 之 ${qi.zhi.name}`,
        subBadge: view.siXiang.ben ? `${view.siXiang.ben.type} · 用宫 ${g0}${DI_PAN[g0]}` : `用宫 ${g0}${DI_PAN[g0]}`,
        detailNote: view.siXiang.ben
          ? `本卦四象「${view.siXiang.ben.type}」（${view.siXiang.ben.yi}），${view.siXiang.ben.dePei ? "得配" : "失配"}为${view.siXiang.ben.qingWei}。`
          : undefined,
      }
    : undefined;

  return (
    <CnyibuDualPersonaWrapper kind="xiaochengtu" title="周易小成图" result={xctPlainResult}>
      <div className="flex min-h-0 flex-col gap-2 lg:h-full">
        <TechniqueQuickFunctions
          kind="xiaochengtu"
          label="小成图"
          save
          hasResult={Boolean(view && qi)}
          actions={[{ label: "起卦", desktopOnly: true, onClick: doQiGua }]}
        />
        <ResponsiveWorkbench
          desktopColumns="standard"
          desktopFill
          title="小成图"
          className="min-h-0 flex-1"
          workspaceLabel="小成图工作台"
          settings={settings}
          details={details}
          desktopContent={<>{settings}{stage}{details}</>}
          stage={
            <div className="min-w-0">
              <ShadcnButton type="button" className="mb-2 w-full" onClick={doQiGua}>起卦</ShadcnButton>
              {error ? <p role="alert" className="mb-2 text-xs text-xy-danger">{error}</p> : null}
              {stage}
            </div>
          }
        />
      </div>
    </CnyibuDualPersonaWrapper>
  );
}
