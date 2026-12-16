import { Button } from "@/components/ui/button";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveManticSnapshot } from "../../ai/original/mantic/index";
import { archiveRepository } from "../../archive/repository";
import { FieldSelect, SidebarSection, SwitchField } from "../../components/shared/index";
import { TabNavigation } from "@/components/ui/tab-navigation";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { WorkbenchInfoTabs } from "../../components/workbench/WorkbenchInfoTabs";
import { CnyibuDualPersonaWrapper } from "../divination/CnyibuDualPersonaWrapper";
import { civilInputMomentWallMs } from "../../platform/calendar/civilCalendar";
import { normalizeDateText, normalizeTimeText } from "../../platform/election/electionNative";
import { TimePlaceControls, parseCoordinateDegrees } from "@/components/time/TimePlaceControls";
import type { SavedCalculation } from "../../types";
import {
  MATRIX_PANEL_META,
  POSITION_KEYS,
  POSITION_META,
  computeTongSheFa,
  linePolarity,
  normalizeTongSheFaSelection,
  textOrMissing,
  type TongSheFaPositionKey,
  type TongSheFaSelection,
} from "../../platform/tongshefa/compute";
import { NaJiaTab, ObserveTab, SanJieTab, YaoWeiTab } from "./TongSheFaReadingTabs";
import { TongSheFaCaseModal } from "./TongSheFaCaseModal";
import {
  MATRIX_TABS,
  POSITION_OPTIONS,
  TABS,
  asRecord,
  clearTongSheFaDrafts,
  draftKeyForChart,
  getRememberedDraft,
  momentFromChart,
  readChartObject,
  rememberDraft,
  selectionFromChart,
  selectionKeyOf,
  type DraftMoment,
  type MobileMatrix,
  type TongSheFaHex,
  type TongSheFaModel,
  type TongSheFaTabKey,
} from "./tongSheFaTypes";
import "./tongshefa-panel.css";

/**
 * 统摄法真实工作台（原版源码引擎）。
 *
 * 起局输入 = 四位置（太阴·本体/太阳·方法/少阳·认识/少阴·宇宙）各选一个八卦；
 * 统摄盘（本卦/互潜/错亲）与三十二观/三界/爻位/纳甲筮法四页签全部来自
 * platform/tongshefa 的原版逐字引擎实算（金标：256 组全字段 + 4096 全组合摘要）。
 * 本技法起卦不取占时、不取随机；非法/缺失输入回落技法默认起局且下拉如实显示；
 * 缺字段一律「未取数」；引擎无结果只显示明确原因，不伪造盘面。
 */

const MATRIX_META = MATRIX_PANEL_META as Record<string, string | undefined>;
const POS_KEYS = POSITION_KEYS as readonly TongSheFaPositionKey[];
const POS_META = POSITION_META as Record<TongSheFaPositionKey, { label: string }>;

/** 测试用：清空模块级草稿。 */
export function __resetTongSheFaDrafts() {
  clearTongSheFaDrafts();
}

function YaoStack({ lines }: { lines: number[] }) {
  const polarity = lines.toReversed().map(linePolarity);
  return (
    <span className="tongshefa-yao" role="img" aria-label={polarity.length ? `自上而下 ${polarity.join("、")}` : "卦象暂无数据"}>
      {polarity.map((value, index) => (
        <span className="tongshefa-yao-line" data-split={value === "阴" || undefined} key={index} />
      ))}
    </span>
  );
}

function MatrixPanel({
  kind,
  title,
  leftHex,
  rightHex,
  showBorder,
}: {
  kind: MobileMatrix;
  title: string;
  leftHex?: TongSheFaHex;
  rightHex?: TongSheFaHex;
  showBorder: boolean;
}) {
  const subtitle = MATRIX_META[title] || "";
  const sides = [
    { label: "左卦", gua: leftHex?.gua },
    { label: "右卦", gua: rightHex?.gua },
  ];
  const layers = [
    { left: leftHex?.upper, right: rightHex?.upper, phases: ["太阴", "太阳"], roles: ["本体", "方法"] },
    { left: leftHex?.lower, right: rightHex?.lower, phases: ["少阳", "少阴"], roles: ["认识", "宇宙"] },
  ];
  return (
    <section aria-label={`统摄盘·${title}`} className="tongshefa-matrix" data-matrix={kind}>
      <header className="tongshefa-matrix-head">
        <h3>{title}</h3>
        {subtitle && <p>{subtitle}</p>}
      </header>
      <dl className="tongshefa-hexagrams">
        {sides.map(({ label, gua }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <strong>{textOrMissing(gua?.name)}</strong>
              <small>{gua?.house ? `${gua.house.name}宫${gua.house.elem}` : "暂无数据"}</small>
            </dd>
          </div>
        ))}
      </dl>
      <table className="tongshefa-matrix-table" data-gridlines={showBorder ? "visible" : "hidden"} aria-label={`${title}卦象矩阵`}>
        <colgroup>
          <col className="tongshefa-name-column" />
          <col />
          <col />
          <col className="tongshefa-name-column" />
        </colgroup>
        <tbody>
          {layers.map(({ left, right, phases, roles }) => (
            <Fragment key={phases[0]}>
              <tr className="tongshefa-matrix-phases"><td /><td>{phases[0]}</td><td>{phases[1]}</td><td /></tr>
              <tr className="tongshefa-matrix-symbols">
                <td>{textOrMissing(left?.cname)}</td>
                <td><YaoStack lines={left?.value ?? []} /></td>
                <td><YaoStack lines={right?.value ?? []} /></td>
                <td>{textOrMissing(right?.cname)}</td>
              </tr>
              <tr className="tongshefa-matrix-roles"><td /><td>{roles[0]}</td><td>{roles[1]}</td><td /></tr>
            </Fragment>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function TongSheFaPanel({ chart }: { chart?: unknown }) {
  const tabsId = useId();
  const phone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone);
  const chartObj = readChartObject(chart);
  const incoming = useMemo(() => selectionFromChart(chart), [chart]);
  const draftKey = draftKeyForChart(chart);
  const incomingKey = JSON.stringify({ selection: selectionKeyOf(incoming), params: chartObj?.params || {}, draftKey });
  const initialDraft = getRememberedDraft(draftKey);

  const [selection, setSelection] = useState<TongSheFaSelection>(() => initialDraft?.selection || incoming);
  const [moment, setMoment] = useState<DraftMoment>(() => initialDraft?.moment || momentFromChart(chart));
  const appliedKey = useRef(incomingKey);
  const [detailTab, setDetailTab] = useState<TongSheFaTabKey>(() => initialDraft?.detailTab || "observe32");
  const [showMatrixBorder, setShowMatrixBorder] = useState<boolean>(() => initialDraft?.showMatrixBorder ?? true);
  const [mobileMatrix, setMobileMatrix] = useState<MobileMatrix>(() => initialDraft?.mobileMatrix || "base");
  const liveDraft = useRef({ selection, moment, detailTab, showMatrixBorder, mobileMatrix });
  liveDraft.current = { selection, moment, detailTab, showMatrixBorder, mobileMatrix };

  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseError, setCaseError] = useState("");
  const [caseNotice, setCaseNotice] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);
  const saving = useRef(false);

  useEffect(() => {
    if (appliedKey.current !== incomingKey) {
      appliedKey.current = incomingKey;
      const saved = getRememberedDraft(draftKey);
      setSelection(saved?.selection || incoming);
      setMoment(saved?.moment || momentFromChart(chart));
      setDetailTab(saved?.detailTab || "observe32");
      setShowMatrixBorder(saved?.showMatrixBorder ?? true);
      setMobileMatrix(saved?.mobileMatrix || "base");
      setCaseOpen(false);
      setCaseError("");
      setCaseNotice("");
    }
  }, [chart, incoming, incomingKey, draftKey]);

  // 卸载时把当前工作区草稿留到模块级 Map（同一盘再进来即恢复）。
  useEffect(() => () => rememberDraft(draftKey, liveDraft.current), [draftKey]);

  const computed = useMemo(() => computeTongSheFa(selection), [selection]);
  const model = computed.ok ? (computed.model as TongSheFaModel) : null;

  useEffect(() => {
    if (!computed.ok) return undefined;
    // 原版键 tongshefa 的模块快照（task-17）：`computed.snapshot` 即原版 buildTongSheFaSnapshot 的
    // 逐字端口输出（platform/tongshefa/compute.ts，与 TongSheFaMain 同源），故直接落库，不再另排版。
    saveManticSnapshot("tongshefa", () => computed.snapshot, "统摄盘");
    return registerAiSnapshot("tongshefa.pan", () => ({
      id: "tongshefa.pan",
      title: "统摄法统摄盘（原版源码引擎实算）",
      text: computed.snapshot,
    }));
  }, [computed]);

  const changeSelection = (key: TongSheFaPositionKey, value: string) => {
    setSelection((prev) => normalizeTongSheFaSelection({ ...prev, [key]: value }));
    setCaseNotice("");
  };

  const openCase = () => {
    setCaseName(`统摄法 ${moment.date} ${moment.time}`.trim());
    setCaseNotes("");
    setCaseError("");
    setCaseNotice("");
    setCaseOpen(true);
  };

  const saveCase = async () => {
    if (saving.current || !computed.ok) return;
    const name = caseName.trim();
    const date = normalizeDateText(moment.date);
    const time = normalizeTimeText(moment.time);
    const latitude = parseCoordinateDegrees(moment.latitude, "latitude");
    const longitude = parseCoordinateDegrees(moment.longitude, "longitude");
    if (!name || [...name].length > 80) {
      setCaseError("事件名称须为 1 至 80 个字符。");
      return;
    }
    if (!date || !time || !moment.zone || !Number.isFinite(civilInputMomentWallMs(`${date} ${time}`)) || latitude === undefined || longitude === undefined) {
      setCaseError("请先填写有效的占问时间、时区和地点。");
      return;
    }
    saving.current = true;
    setCaseBusy(true);
    setCaseError("");
    try {
      const params = asRecord(chartObj?.params);
      const existingOptions = asRecord(params.options);
      const eventChart = {
        kind: "tongshefa",
        name,
        coreVersion: typeof chartObj?.coreVersion === "string" && chartObj.coreVersion ? chartObj.coreVersion : "tongshefa-v1",
        calculatedAt: new Date().toISOString(),
        params: {
          ...params,
          date,
          time,
          zone: moment.zone,
          latitude,
          longitude,
          lat: latitude,
          lon: longitude,
          cityName: moment.cityName,
          gender: typeof params.gender === "string" ? params.gender : "unknown",
          options: { ...existingOptions, ...selection },
        },
        result: { selection, snapshot: computed.snapshot },
      } as unknown as SavedCalculation;
      await archiveRepository.saveLocal(eventChart, {
        recordType: "case",
        name,
        notes: caseNotes,
        settings: { schema: "tongshefa-case-v1", module: "tongshefa" },
      });
      setCaseOpen(false);
      setCaseNotice("事盘已保存到本地档案。");
    } catch (error) {
      setCaseError(error instanceof Error ? error.message : String(error));
    } finally {
      saving.current = false;
      setCaseBusy(false);
    }
  };

  const matrices = model
    ? {
        base: { leftHex: model.baseLeft, rightHex: model.baseRight },
        opposite: { leftHex: model.oppositeLeft, rightHex: model.oppositeRight },
        mutual: { leftHex: model.mutualLeft, rightHex: model.mutualRight },
      }
    : null;
  const renderMatrix = ({ value, label }: (typeof MATRIX_TABS)[number]) =>
    matrices && <MatrixPanel key={value} kind={value} title={label} {...matrices[value]} showBorder={showMatrixBorder} />;

  const settings = (
    <aside data-workbench-settings="" className="tongshefa-settings" aria-label="统摄法设置">
      <SidebarSection title="占问时刻与地点" storageKey="tongshefa.moment">
        <TimePlaceControls
          label="统摄法"
          value={moment}
          onChange={(value) => { setMoment(value); setCaseNotice(""); }}
          showStep={false}
          heading={null}
          className=""
        />
      </SidebarSection>
      <SidebarSection title="起局四位" storageKey="tongshefa.positions">
        <div className="xy-workbench-settings-grid">
          {POS_KEYS.map((posKey) => (
            <FieldSelect
              key={posKey}
              label={POS_META[posKey].label}
              value={selection[posKey]}
              onChange={(value) => changeSelection(posKey, value)}
              options={POSITION_OPTIONS}
            />
          ))}
        </div>
      </SidebarSection>
      <div className="tongshefa-case-action">
        <Button className="w-full" onClick={openCase} disabled={!computed.ok} variant="outline" size="sm" type="button">
          保存为事盘
        </Button>
        {caseNotice && <p role="status">{caseNotice}</p>}
      </div>
    </aside>
  );

  const details = (
    <aside className="tongshefa-readings" data-workbench-inspector="pane" aria-label="统摄法判读信息">
      <h3 data-inspector-title>统摄法判读</h3>
      {model ? (
        <WorkbenchInfoTabs
          label="统摄法推演页签"
          value={detailTab}
          onChange={setDetailTab}
          items={TABS.map((tab) => ({ value: tab.key, label: tab.label }))}
          panelClassName="tongshefa-detail"
        >
          {detailTab === "observe32" && <ObserveTab model={model} />}
          {detailTab === "sanjie" && <SanJieTab model={model} />}
          {detailTab === "yaowei" && <YaoWeiTab model={model} />}
          {detailTab === "najia" && <NaJiaTab model={model} />}
        </WorkbenchInfoTabs>
      ) : null}
    </aside>
  );

  return (
    <CnyibuDualPersonaWrapper
      kind="tongshefa"
      title="统摄法"
      chart={chart}
      result={
        model
          ? {
              title: `本盘 ${model.baseLeft?.name || ""} / ${model.baseRight?.name || ""}`.trim(),
              subBadge: POS_KEYS.map((k) => selection[k]).join("·"),
            }
          : undefined
      }
      getSummaryText={() => (computed.ok ? computed.snapshot : undefined)}
    >
      <div className="xy-workbench-frame">
        <TechniqueQuickFunctions kind="tongshefa" label="统摄法" save hasResult={computed.ok && !caseBusy} onSave={openCase} />
        <ResponsiveWorkbench
          title="统摄法"
          className="tongshefa-workspace"
          desktopColumns="standard"
          desktopFill
          workspaceLabel="统摄法真实排盘"
          settings={settings}
          details={details}
          stage={
            <main className="tongshefa-stage" aria-label="统摄法盘面">
              <header className="tongshefa-stage-head">
                <h2>统摄盘</h2>
                {computed.ok && <SwitchField size="sm" label="显示边框" checked={showMatrixBorder} onChange={setShowMatrixBorder} />}
              </header>
              {!computed.ok ? (
                <p role="alert" className="tongshefa-error">统摄法起局失败：{computed.reason}</p>
              ) : phone ? (
                <>
                  <TabNavigation
                    variant="segmented"
                    shape="rounded"
                    aria-label="统摄盘切换"
                    value={mobileMatrix}
                    onValueChange={setMobileMatrix}
                    items={MATRIX_TABS.map((tab) => ({ ...tab, id: `${tabsId}-matrix-${tab.value}-tab`, controlsId: `${tabsId}-matrix-${tab.value}-panel` }))}
                  />
                  {MATRIX_TABS.map((tab) => (
                    <div
                      key={tab.value}
                      role="tabpanel"
                      id={`${tabsId}-matrix-${tab.value}-panel`}
                      aria-labelledby={`${tabsId}-matrix-${tab.value}-tab`}
                      hidden={mobileMatrix !== tab.value}
                      tabIndex={mobileMatrix === tab.value ? 0 : -1}
                    >
                      {mobileMatrix === tab.value && renderMatrix(tab)}
                    </div>
                  ))}
                </>
              ) : (
                <div className="tongshefa-matrices">{MATRIX_TABS.map(renderMatrix)}</div>
              )}
            </main>
          }
        />
        <TongSheFaCaseModal
          open={caseOpen}
          busy={caseBusy}
          caseName={caseName}
          caseNotes={caseNotes}
          caseError={caseError}
          onCaseNameChange={setCaseName}
          onCaseNotesChange={setCaseNotes}
          onClose={() => setCaseOpen(false)}
          onSave={() => { void saveCase(); }}
        />
      </div>
    </CnyibuDualPersonaWrapper>
  );
}
