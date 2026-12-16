import { Button } from "@/components/ui/button";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { object, literal } from "../../utils/resultValue";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { canonicalSourceValue, sourceSignature } from "../../ai/sourceIdentity";
import { resolveDiFenBySource } from "../../platform/jinkou/JinKouCalc.js";
import { JinKouInfoDeck } from "./JinKouInfoDeck";
import { JinKouPan } from "./JinKouPan";
import { readJinKouBirth, type JinKouBirth } from "./JinKouBirthSection";
import { ResultShell } from "../result-shell/ResultShell";
import { notFetched } from "../degradeCopy";
import { parseCoordinateDegrees } from "../../components/time/TimePlaceControls";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { CnyibuDualPersonaWrapper } from "../divination/CnyibuDualPersonaWrapper";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import {
  pulseAnchorElement,
  useChartAnchorFocus,
} from "../../components/workbench/useChartAnchorFocus";
import { Sparkles } from "lucide-react";
import { JinKouSettingsSidebar } from "./JinKouSettingsSidebar";
import { buildJinKouAskPayload, useJinKouCourseData } from "./useJinKouCourseData";
import {
  DI_FEN_SOURCES,
  INFO_TABS,
  infoTabFrom,
  jinkouDraft,
  saveSchools,
  schoolsFrom,
  topicSettingsFrom,
  type JinKouDraft,
  type JinKouInfoTab,
  type JinKouSchools,
  type JinKouTopicSettings,
} from "./jinKouTypes";

interface JinKouBoardProps {
  result: Record<string, unknown>;
  /**
   * 起课参数（date/time/zone/guirengType/gender/runyear/wuxing…）；缺省时回落到 result.params/result.fields。
   * 类型放宽为 unknown：调用方可能传 `chart.params`（Params 类型）等不同形状，由映射层取所需字段。
   */
  chartParams?: unknown;
  sourceChart?: unknown;
  onRecalculate?: (params: Record<string, unknown>) => void;
  calculating?: boolean;
  onSave?: () => void;
  onWorkspaceOptionsChange?: (options: Record<string, string | number | boolean>) => void;
}

export function JinKouBoard({ result, chartParams, sourceChart, onRecalculate, calculating = false, onSave, onWorkspaceOptionsChange }: JinKouBoardProps): ReactNode {
  const phone = useCompactViewport("(max-width: 767px)");
  const [zoomed, setZoomed] = useState(false);
  const sourceKey = sourceChart ? sourceSignature(sourceChart) : canonicalSourceValue({ chartParams, ganzhi: result.ganzhi });
  const [draft, setDraft] = useState<JinKouDraft>(() => jinkouDraft(chartParams, result));
  const [schools, setSchools] = useState<JinKouSchools>(() => schoolsFrom(chartParams));
  const [draftError, setDraftError] = useState("");
  const [wuxingChoice, setWuxingChoice] = useState(() => String(object(object(chartParams).options).wuxingChoice || "auto"));
  const [diFenSource, setDiFenSource] = useState(() => {
    const value = String(object(object(chartParams).options).diFenSource || "zhi");
    return DI_FEN_SOURCES.includes(value) ? value : "zhi";
  });
  const [diFenInput, setDiFenInput] = useState(() => String(object(object(chartParams).options).diFenInput || ""));
  const [topic, setTopic] = useState<JinKouTopicSettings>(() => topicSettingsFrom(chartParams));
  const [infoTab, setInfoTab] = useState<JinKouInfoTab>(() => infoTabFrom(chartParams));
  const [birth, setBirth] = useState<JinKouBirth | null>(() => readJinKouBirth(object(object(chartParams).options).jinkouBirth));
  const initialDraft = useMemo(() => jinkouDraft(chartParams, result), [sourceKey]);

  useEffect(() => {
    setDraft(jinkouDraft(chartParams, result));
    setSchools(schoolsFrom(chartParams));
    setWuxingChoice(String(object(object(chartParams).options).wuxingChoice || "auto"));
    const options = object(object(chartParams).options);
    const source = String(options.diFenSource || "zhi");
    setDiFenSource(DI_FEN_SOURCES.includes(source) ? source : "zhi");
    setDiFenInput(String(options.diFenInput || ""));
    setTopic(topicSettingsFrom(chartParams));
    setInfoTab(infoTabFrom(chartParams));
    setBirth(readJinKouBirth(options.jinkouBirth));
    setDraftError("");
  }, [sourceKey]);

  const {
    currentBirth,
    currentContext,
    calculated,
    data,
    storedYongYao,
    rows,
    difen,
    yuejiang,
    zhanshi,
    xunKong,
    siDaKong,
    conclusionText,
    ageDifference,
    xuSui,
    birthGanZi,
    benMing,
    runyear,
    retryBirth,
    retryContext,
  } = useJinKouCourseData({
    sourceKey,
    result,
    chartParams,
    initialDraft,
    schools,
    wuxingChoice,
    topic,
    birth,
  });

  const changed = JSON.stringify(draft) !== JSON.stringify(initialDraft);
  const syncOptions = (patch: Record<string, string | number | boolean>) => onWorkspaceOptionsChange?.({
    ...schools, wuxingChoice, ...topic, diFenSource, diFenInput, jinkouInfoTab: infoTab,
    jinkouBirth: birth ? JSON.stringify(birth) : "", ...patch,
  });
  const changeSchool = (key: keyof JinKouSchools, value: string) => {
    const next = { ...schools, [key]: value };
    setSchools(next); saveSchools(next); syncOptions(next);
  };
  const changeTopic = (key: keyof JinKouTopicSettings, value: string) => {
    setTopic((current) => ({ ...current, [key]: value })); syncOptions({ [key]: value });
  };
  const cast = (place = draft.place) => {
    const latitude = parseCoordinateDegrees(place.latitude, "latitude");
    const longitude = parseCoordinateDegrees(place.longitude, "longitude");
    if (!place.date || !place.time || !place.zone || latitude === undefined || longitude === undefined) {
      setDraftError("请先选择完整的起课时间、时区和地点。"); return;
    }
    const derivedDiFen = diFenSource === "zhi" ? draft.difen : resolveDiFenBySource(diFenSource, diFenInput);
    if (!derivedDiFen) { setDraftError("请填写有效的地分取法输入。"); return; }
    setDraftError("");
    onRecalculate?.({
      ...object(chartParams), technique: "jinkou", ...place, latitude, longitude,
      options: {
        ...object(object(chartParams).options), ...schools, wuxingChoice, ...topic, diFenSource, diFenInput,
        jinkouBirth: birth ? JSON.stringify(birth) : "", jinkouInfoTab: infoTab, difen: derivedDiFen, yuejiang: draft.yuejiang,
        zhanshi: draft.zhanshi, timeBasis: draft.timeBasis, after23NewDay: draft.after23NewDay,
        lateZiHourUseNextDay: draft.lateZiHourUseNextDay,
      },
    });
  };

  const nowCast = () => {
    try {
      const place = { ...draft.place, ...chartZoneCurrentCivil(new Date(), draft.place.zone) };
      setDraft((current) => ({ ...current, place })); cast(place);
    } catch { setDraftError("时区无效，无法取此刻。请检查时区后重试。"); }
  };

  useEffect(() => {
    invalidateTechniqueSnapshot("jinkou");
    if (!conclusionText) return;
    saveTechniqueSnapshot("jinkou", conclusionText, { tab: "四位格局", ...(sourceKey ? { sourceSignature: sourceKey } : {}) });
  }, [conclusionText, sourceKey]);

  const jinkouPlainResult = useMemo(
    () => (result ? { ...result, rows, difen, yuejiang, zhanshi } : undefined),
    [result, rows, difen, yuejiang, zhanshi],
  );

  useChartAnchorFocus(["jinkou", "cnyibu"], () => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = document.querySelector(".jinkou-chart-viewport");
        pulseAnchorElement(el);
      });
    });
  });

  const handleAskJinKou = () => {
    dispatchOracleAsk(buildJinKouAskPayload({
      rows, data, storedYongYao, difen, yuejiang, zhanshi, xunKong, siDaKong, conclusionText, sourceChart,
    }));
  };

  return (
    <CnyibuDualPersonaWrapper
      kind="jinkou"
      title="大六壬金口诀"
      result={jinkouPlainResult}
      getSummaryText={() => conclusionText || undefined}
    >
      <ResultShell
        kind="jinkou"
        rootClassName="result-block jinkou-section xy-workbench-frame"
        tools={false}
        state={{ empty: !result, emptyText: notFetched("金口四位格局结果") }}
      >
        <TechniqueQuickFunctions
          kind="jinkou"
          label="金口诀"
          save
          hasResult={Boolean(conclusionText) && !changed && !calculating}
          onSave={onSave}
          actions={[
            { label: "起课", onClick: () => cast(), disabled: !onRecalculate || calculating },
            { label: "此刻起课", onClick: nowCast, disabled: !onRecalculate || calculating },
          ]}
        />
        <ResponsiveWorkbench
          desktopColumns="standard"
          desktopFill
          title="金口诀"
          className="jinkou-workspace"
          overlayClassName="jinkou-mobile-overlay"
          settings={
            <JinKouSettingsSidebar
              sourceKey={sourceKey}
              draft={draft}
              setDraft={setDraft}
              schools={schools}
              changeSchool={changeSchool}
              wuxingChoice={wuxingChoice}
              onWuxingChoiceChange={(value) => { setWuxingChoice(value); syncOptions({ wuxingChoice: value }); }}
              diFenSource={diFenSource}
              onDiFenSourceChange={(value) => { setDiFenSource(value); syncOptions({ diFenSource: value }); }}
              diFenInput={diFenInput}
              onDiFenInputChange={(value) => { setDiFenInput(value); syncOptions({ diFenInput: value }); }}
              topic={topic}
              changeTopic={changeTopic}
              birth={birth}
              onBirthConfirm={(value) => { setBirth(value); syncOptions({ jinkouBirth: value ? JSON.stringify(value) : "" }); }}
              birthGanZi={birthGanZi}
              benMing={benMing}
              xuSui={xuSui}
              ageDifference={ageDifference}
              currentBirth={currentBirth}
              onRetryBirth={retryBirth}
              changed={changed}
              draftError={draftError}
              clearDraftError={() => setDraftError("")}
              calculating={calculating}
              canRecalculate={Boolean(onRecalculate)}
              onCast={cast}
              onSave={onSave}
            />
          }
          stage={
            <main className="jinkou-stage" aria-label="金口排盘舞台">
              <div className="jinkou-stage-actions flex flex-wrap items-center gap-2">
                {phone && (
                  <Button size="sm" aria-pressed={zoomed} onClick={() => setZoomed((value) => !value)} variant="outline" type="button">
                    {zoomed ? "适合屏幕" : "放大盘面"}
                  </Button>
                )}
                <Button size="sm" variant="outline" type="button" disabled={!conclusionText && rows.length === 0} onClick={handleAskJinKou}>
                  <Sparkles size={13} aria-hidden="true" />
                  <span>✦ 问灵枢（带金口课传）</span>
                </Button>
              </div>
              {currentContext?.status === "loading" && <p role="status">正在读取同课六壬数据…</p>}
              {currentContext?.status === "error" && (
                <p role="alert">
                  {currentContext.error}{" "}
                  <Button size="sm" onClick={retryContext} variant="outline" type="button">
                    重试同课数据
                  </Button>
                </p>
              )}
              {typeof storedYongYao.label === "string" && storedYongYao.label.trim() && (
                <p data-testid="jinkou-yongyao">
                  用神：{storedYongYao.label}
                  {storedYongYao.reason ? `（${literal(storedYongYao.reason)}）` : ""}
                </p>
              )}
              {data?.daySourceNote && <p role="note">{data.daySourceNote}</p>}
              {data?.dayBasis === "branch" && <p role="note">昼夜按时支粗判；真实地平数据未取到。</p>}
              <div className={`jinkou-chart-viewport${zoomed && phone ? " is-zoomed" : ""}`}>
                <JinKouPan
                  data={data}
                  liureng={currentContext?.liureng}
                  astroChart={currentContext?.astroChart}
                  rows={rows}
                  difen={difen}
                  yuejiang={yuejiang}
                  zhanshi={zhanshi}
                  xunKong={xunKong}
                  siDaKong={siDaKong}
                  runyear={runyear}
                  birthGender={birth?.gender}
                />
              </div>
            </main>
          }
          details={
            <aside className="jinkou-deck" aria-label="金口诀信息">
              <h3 className="jinkou-column-title">金口诀信息</h3>
              <JinKouInfoDeck
                data={data}
                liureng={currentContext?.liureng}
                params={object(chartParams)}
                wuxing={calculated?.wuxing || ""}
                birthGanZi={birthGanZi}
                birthGender={birth?.gender}
                xuSui={xuSui}
                runyear={runyear}
                activeKey={infoTab}
                onTabChange={(value) => {
                  if (!INFO_TABS.includes(value as JinKouInfoTab)) return;
                  setInfoTab(value as JinKouInfoTab);
                  syncOptions({ jinkouInfoTab: value });
                }}
              />
            </aside>
          }
        />
      </ResultShell>
    </CnyibuDualPersonaWrapper>
  );
}
