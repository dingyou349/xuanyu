import "@/styles/modules/direction/direction-styles";
import { Checkbox } from "@/components/ui/checkbox";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
/** Exact original solar/lunar return moments plus the native return wheel from the contract layer. */
import { useMemo } from "react";
import { astroYear, parseCivilInputDate, formatCivilDate } from "../platform/calendar/civilCalendar";
import type { SubmittedPredictiveTarget } from "./submittedPredictiveTarget";
import { natalChatObjFrom } from "../ai/original/predictive/panelAdapters";
import { originalChartPoints, originalChartLots } from "./astroReturnOriginalData";
import { PredictiveAspectTable } from "./PredictiveAspectTable";
import { TimedPredictiveControls } from "./TimedPredictiveControls";
import { DirectionTelemetryStrip } from "./components/DirectionTelemetryStrip";
import { FieldSelect } from "../components/shared";
import { ResponsiveWorkbench } from "../components/workbench/ResponsiveWorkbench";
import { useCompactViewport } from "../hooks/useCompactViewport";
import { setClassicalChartGlobal } from "../renderers/astroClassical/classicalChartGlobals.js";
import { useAstroChartDisplay } from "./useAstroChartDisplay";
import { useWheelArt } from "../renderers/astroSettings/wheelArtStore";
import {
  buildAstroWheelSettings,
  buildComparisonWheelSettings,
  returnOrbOptions,
} from "./directionPanelHelpers";
import { ReturnCoordinateFields } from "./DirectionSharedControls";
import {
  asRecord,
  type DirectionChartLike,
  type DirectionParamsLike,
} from "./directionTypes";
import {
  saveReturnInverse,
  useSolarLunarReturnState,
  type ReturnKind,
  type ReturnPanelSession,
  type ReturnStep,
  type ReturnView,
} from "./useSolarLunarReturnState";
import { SolarLunarReturnDetails } from "./SolarLunarReturnDetails";
import { SolarLunarReturnStage } from "./SolarLunarReturnStage";

export type { ReturnPanelSession } from "./useSolarLunarReturnState";

export function AstroSolarLunarReturnOriginalPanel({
  type,
  chart,
  chartParams,
  savedSession,
  onSessionChange,
  initialTarget,
}: {
  type: ReturnKind;
  chart?: DirectionChartLike;
  chartParams?: DirectionParamsLike;
  savedSession?: ReturnPanelSession;
  onSessionChange?: (session: ReturnPanelSession) => void;
  initialTarget?: SubmittedPredictiveTarget;
}) {
  const phone = useCompactViewport("(max-width: 767px)");
  const st = useSolarLunarReturnState({ type, chart, chartParams, savedSession, onSessionChange, initialTarget });
  const display = useAstroChartDisplay();
  const wheelArt = useWheelArt();
  const effectiveView: ReturnView =
    st.view === "secsinglechart" && !st.secondWheel
      ? "singlechart"
      : st.view === "secdoublechart" && !st.secondWheel
        ? "doublechart"
        : st.view;
  const square = wheelArt !== "classic" && effectiveView !== "doublechart" && effectiveView !== "secdoublechart";
  const chartSettings = buildAstroWheelSettings(display, { wheelStyle: wheelArt });
  const compareSettings = buildComparisonWheelSettings(display);

  const activeWheel = (effectiveView === "secsinglechart" || effectiveView === "secdoublechart") && st.secondWheel ? st.secondWheel : st.wheel;
  const planets = useMemo(() => originalChartPoints(activeWheel), [activeWheel]);
  const natalLabels = useMemo(() => {
    const rec = asRecord(st.shownNatal);
    const resRec = asRecord(rec.result);
    return { ...natalChatObjFrom(st.shownNatal), lots: resRec.lots || rec.lots || [] };
  }, [st.shownNatal]);
  const returnLots = useMemo(() => originalChartLots(st.wheel), [st.wheel]);
  const natalLots = useMemo(() => originalChartLots(st.shownNatal), [st.shownNatal]);
  const secondLots = useMemo(() => originalChartLots(st.secondWheel), [st.secondWheel]);

  const monthOptions = Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1}月` }));
  const monthControl = (
    <FieldSelect
      ariaLabel="返照日期月份"
      value={st.parsedDate ? String(st.month) : ""}
      disabled={!st.parsedDate}
      onChange={(value) => st.changeMonth(Number(value))}
      options={st.parsedDate ? monthOptions : [{ value: "", label: "—", disabled: true }, ...monthOptions]}
    />
  );

  const name = type === "solar" ? "太阳返照" : "月亮返照";
  const displayYearText = `${st.year < 0 ? "BC " : ""}${String(Math.abs(st.year)).padStart(4, "0")}`;
  const displayText = type === "solar" ? `${displayYearText} 年` : `${displayYearText}-${String(st.month).padStart(2, "0")}`;

  const feedback = (
    <>
      {!st.hasBirth && <p role="status">{st.reason || "缺少完整真实本命资料"}</p>}
      {!st.validYear && <p role="alert" className="direction-form-error">请输入有效民用日期与时间（没有公元 0 年）。</p>}
      {!st.validLocation && <p role="status">请提供有效返照经纬度（支持小数度及方位度分秒）。</p>}
      {!st.validZone && <p role="alert" className="direction-form-error">返照地点时区须为有效 ±HH:MM，不能用浏览器本地时区替代。</p>}
      {st.updating && <p role="status">{st.visible ? "返照盘更新中，当前显示上次结果。" : "正在计算返照时刻并排盘…"}</p>}
      {st.currentError && (
        <p role="alert" className="direction-form-error">
          <span>{st.currentError}</span>
          {st.visible ? "，当前显示上次结果。" : ""}
        </p>
      )}
    </>
  );

  const aspects = st.moment && (
    <div className="timed-predictive-content">
      <div className="timed-predictive-card">
        <h4>
          相位 <small>{st.visible && st.visible.orb > 0 ? `容许度 ${st.visible.orb}°` : "按星体自身平均容许度"}</small>
        </h4>
        <PredictiveAspectTable result={st.moment} natal={natalLabels} label="真实返照本命相位" moverTitle="返照星" />
      </div>
    </div>
  );

  const controls = (
    <section
      data-workbench-settings=""
      className="direction-return-side return-v3132-side timed-predictive-side"
      aria-label={`${name}设置与相位`}
      aria-busy={st.updating}
    >
      <div onChangeCapture={st.commitPicker}>
        <TimedPredictiveControls
          name={name}
          title={name}
          description={
            type === "solar"
              ? "太阳回到本命黄经的时刻起盘；地点可改为当年所在地。"
              : "月亮回到本命黄经的时刻起盘；地点可改为当时所在地。"
          }
          date={st.selectedDate}
          time={st.selectedTime}
          zone={st.returnZone}
          step={st.step}
          valid={st.validYear && st.validZone && st.validLocation}
          onMoment={(next) => {
            st.setSelectedDate(next.date);
            st.setSelectedTime(next.time);
            st.setReturnZone(next.zone);
            st.applyDraft();
          }}
          onStep={(value) => {
            st.commitPicker();
            st.setStep(value as ReturnStep);
          }}
          onMove={st.move}
          onNow={st.now}
          onConfirm={st.applyDraft}
          nowLabel="返照此刻"
          confirmLabel="确认返照时间"
          stepAriaName="返照"
          precision={type === "solar" ? "year" : "month"}
          displayText={displayText}
          stepOptions={type === "solar" ? ["1y"] : ["1mo", "1y"]}
        />
        <div className="return-v3132-settings">
          <div className="return-v3132-option">
            <span>显示</span>
            <FieldSelect<ReturnView>
              ariaLabel="返照显示"
              value={effectiveView}
              onChange={(value) => {
                st.commitPicker();
                st.setView(value);
              }}
              options={[
                { value: "singlechart", label: "返照盘" },
                { value: "nautalchart", label: "原命盘" },
                { value: "doublechart", label: "对比盘" },
                ...(type === "lunar" && st.secondWheel
                  ? [
                      { value: "secsinglechart" as const, label: "第二返照盘" },
                      { value: "secdoublechart" as const, label: "第二返照对比盘" },
                    ]
                  : []),
              ]}
            />
          </div>
          <div className="return-v3132-option">
            <span>内外盘</span>
            <FieldSelect
              ariaLabel="双盘内外圈"
              value={st.returnInside ? "return" : "natal"}
              disabled={effectiveView !== "doublechart" && effectiveView !== "secdoublechart"}
              title={effectiveView !== "doublechart" && effectiveView !== "secdoublechart" ? "仅在对比盘视图生效" : undefined}
              onChange={(selected) => {
                st.commitPicker();
                const value = selected === "return";
                st.setReturnInside(value);
                saveReturnInverse(type, value);
              }}
              options={[
                { value: "return", label: "返照盘在内盘" },
                { value: "natal", label: "原命盘在内盘" },
              ]}
            />
          </div>
          <div className="return-v3132-option return-v3132-orb">
            <span>行运星与本命星交角容许度</span>
            <FieldSelect
              ariaLabel="返照相位容许度"
              value={String(st.orb)}
              onChange={(selected) => {
                st.commitPicker();
                const value = Number(selected);
                st.setOrb(value);
                st.setApplied((prev) => ({
                  orb: value,
                  useOtherLocation: st.useOtherLocation,
                  returnLat: st.returnLat,
                  returnLon: st.returnLon,
                  revision: prev.revision + 1,
                  locationSource: st.locationSource,
                  natalSeed: st.natalSeed,
                }));
              }}
              options={returnOrbOptions(st.orb)}
            />
          </div>
        </div>
      </div>
      <div className="timed-predictive-caption">返照地点</div>
      <ReturnCoordinateFields
        prefix="返照"
        latValue={st.returnLat}
        lonValue={st.returnLon}
        zone={st.returnZone}
        pickerOpen={st.locationPickerOpen}
        pickerLat={st.picker.coordinates.latitude}
        pickerLon={st.picker.coordinates.longitude}
        submitDisabled={!st.validLocation || !st.validYear || !st.validZone}
        submitButton="small"
        onSetCoordinate={st.setCoordinate}
        onCommitPicker={st.commitPicker}
        onOpenPicker={() => st.setLocationPickerOpen(true)}
        onCancelPicker={() => st.setLocationPickerOpen(false)}
        onConfirmLocation={(nextLat, nextLon, coords) => {
          st.setReturnLat(nextLat);
          st.setReturnLon(nextLon);
          st.picker.stage(coords);
          st.setUseOtherLocation(true);
          st.setLocationPickerOpen(false);
        }}
        onSubmit={st.applyDraft}
      />
      {feedback}
      <details className="direction-return-advanced">
        <summary>更多返照设置</summary>
        <details className="return-direct-input">
          <summary>直接输入日期和时间</summary>
          <div className="pd-tool-group">
            {monthControl}
            <FieldSelect
              ariaLabel="返照日期日"
              value={st.parsedDate ? String(st.parsedDate.day) : ""}
              disabled={!st.parsedDate}
              onChange={(value) => st.changeDay(Number(value))}
              options={[
                ...(!st.parsedDate ? [{ value: "", label: "—", disabled: true }] : []),
                ...Array.from({ length: 31 }, (_, i) => {
                  const day = i + 1;
                  return {
                    value: String(day),
                    label: String(day),
                    disabled: !parseCivilInputDate(formatCivilDate(astroYear(st.year), st.month, day)),
                  };
                }),
              ]}
            />
          </div>
          <div className="pd-tool-group" aria-label="返照分项时间">
            <span className="pd-label">时间</span>
            {(["小时", "分钟", "秒"] as const).map((label, index) => (
              <FieldSelect
                key={label}
                ariaLabel={`返照${label}`}
                value={String(Number(st.selectedTime.split(":")[index] || 0))}
                disabled={!st.validYear}
                onChange={(value) => st.changeTimePart(index, Number(value))}
                options={Array.from({ length: index === 0 ? 24 : 60 }, (_, i) => ({
                  value: String(i),
                  label: String(i).padStart(2, "0"),
                }))}
              />
            ))}
          </div>
          <ShadcnButton unstyled type="button" aria-label="返照直接输入此刻" disabled={!st.validZone} onClick={st.now}>
            此刻
          </ShadcnButton>
          <div className="pd-tool-group">
            <span className="pd-label">目标年份</span>
            <ShadcnInput
              unstyled aria-label="返照目标年份" className="pd-number-input" type="number" min={-999999} max={999999}
              value={st.year || ""} onChange={(e) => st.changeYear(Number(e.target.value))}
            />
          </div>
          {type === "lunar" && (
            <div className="pd-tool-group">
              <span className="pd-label">目标月份</span>
              <FieldSelect ariaLabel="月亮返照目标月份" value={String(st.month)} onChange={(value) => st.changeMonth(Number(value))} options={monthOptions} />
            </div>
          )}
          <div className="pd-tool-group">
            <span className="pd-label">目标日期</span>
            <ShadcnInput
              unstyled aria-label="返照目标日期" className="pd-text-input" value={st.selectedDate}
              onChange={(e) => { st.setSelectedDate(e.target.value); st.applyDraft(); }} placeholder="YYYY-MM-DD"
            />
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">目标时间</span>
            <ShadcnInput
              unstyled aria-label="返照目标时间" className="pd-text-input" value={st.selectedTime}
              onChange={(e) => { st.setSelectedTime(e.target.value); st.applyDraft(); }} placeholder="HH:MM:SS"
            />
          </div>
        </details>
        <div className="xuanyu-pd-toolbar">
          {type === "solar" && (
            <div className="pd-tool-group">
              <span className="pd-label">返照流派</span>
              <FieldSelect
                ariaLabel="太阳返照流派" value={st.variant}
                onChange={(value) => setClassicalChartGlobal("solarReturnVariant", value)}
                options={[{ value: "precise", label: "精密太阳返照（默认）" }, { value: "hellenistic", label: "希腊式（附近月返照）" }]}
              />
            </div>
          )}
          {type === "solar" && (
            <div className="pd-tool-group">
              <span className="pd-label">落宫投影</span>
              <FieldSelect
                ariaLabel="返照落宫投影" value={st.latitudeMode}
                onChange={(value) => setClassicalChartGlobal("returnLatitudeMode", value)}
                options={[{ value: "ecliptic", label: "黄经落宫（默认）" }, { value: "withLatitude", label: "计入黄纬（赤经落宫）" }]}
              />
            </div>
          )}
          <div className="pd-tool-group">
            <span className="pd-label">自定义时区</span>
            <ShadcnInput
              unstyled aria-label="返照地点时区" className="pd-text-input" type="text"
              value={st.returnZone} onChange={(e) => { st.setReturnZone(e.target.value); st.applyDraft(); }}
              placeholder="+08:00" style={{ width: 85 }}
            />
          </div>
          <label className="pd-checkbox-wrap" style={{ marginLeft: 8 }}>
            <Checkbox
              aria-label="返照地点不同于本命地" checked={st.useOtherLocation}
              onCheckedChange={(checked) => {
                st.hostLocation.current = { ...st.hostLocation.current, useOtherLocation: checked };
                st.setUseOtherLocation(checked);
              }}
            />
            地点异于本命
          </label>
        </div>
        {st.useOtherLocation && (
          <div className="xuanyu-pd-toolbar direction-return-advanced-fields">
            <div className="pd-tool-group">
              <span className="pd-label">返照纬度</span>
              <ShadcnInput
                unstyled aria-label="返照地点纬度" className="pd-text-input" type="text" value={st.returnLat}
                onChange={(e) => { st.hostLocation.current = { ...st.hostLocation.current, returnLat: e.target.value }; st.setReturnLat(e.target.value); }}
                placeholder="39.9 或 39n54"
              />
            </div>
            <div className="pd-tool-group">
              <span className="pd-label">返照经度</span>
              <ShadcnInput
                unstyled aria-label="返照地点经度" className="pd-text-input" type="text" value={st.returnLon}
                onChange={(e) => { st.hostLocation.current = { ...st.hostLocation.current, returnLon: e.target.value }; st.setReturnLon(e.target.value); }}
                placeholder="116.4 或 116e24"
              />
            </div>
          </div>
        )}
      </details>
      {st.moment && (
        <DirectionTelemetryStrip
          ariaLabel={`${name}关键参数`}
          items={[
            { label: "精确返照", value: `${st.moment.dirParams?.date || String(st.moment.date).split(/[ T]/)[0]} ${st.moment.dirParams?.time || String(st.moment.date).split(/[ T]/)[1] || ""}`.trim() },
            { label: "时区", value: `UTC${st.moment.dirParams?.zone || st.visible?.zone}` },
            { label: "星体", value: `${Array.isArray(st.moment.dirChart?.chart?.objects) ? st.moment.dirChart!.chart!.objects!.length : 0} 项` },
            { label: "坐标", value: st.moment.pos && Number.isFinite(st.moment.pos.lat) && Number.isFinite(st.moment.pos.lon) ? `${Number(st.moment.pos.lat).toFixed(4)}°, ${Number(st.moment.pos.lon).toFixed(4)}°` : "" },
          ]}
        />
      )}
      {!phone && aspects}
    </section>
  );

  const stage = (
    <SolarLunarReturnStage
      phone={phone} feedback={feedback} type={type} view={effectiveView}
      moment={st.moment} wheel={st.wheel} secondWheel={st.secondWheel}
      shownNatal={st.shownNatal} returnInside={st.returnInside}
      visibleParams={st.visible?.params || st.params}
      visibleZone={st.visible?.zone} visibleVariant={st.visible?.variant}
      square={square} display={display}
      chartSettings={chartSettings} compareSettings={compareSettings}
      quickTime={{ label: name, valueText: displayText || st.selectedDate, step: st.step, stepOptions: type === "solar" ? ["1y"] : ["1mo", "1y"], busy: st.updating, onMove: st.move, onNow: st.now, onStepChange: type === "lunar" ? (next) => { st.commitPicker(); st.setStep(next as ReturnStep); } : undefined }}
    />
  );

  const details = st.moment && st.wheel && (
    <SolarLunarReturnDetails
      type={type} moment={st.moment} visibleZone={st.visible?.zone} planets={planets}
      showLots={st.showLots} onShowLotsChange={st.setShowLots}
      natalLots={natalLots} returnLots={returnLots} secondLots={secondLots} secondWheel={st.secondWheel}
    />
  );

  return (
    <ResponsiveWorkbench
      loadingSkeleton={{ layout: "wheel" }}
      initialLoading={st.updating && !st.visible}
      loadingLabel={`${name}盘`}
      title={name}
      detailsLabel="相位"
      workspaceLabel={type === "solar" ? "真实太阳返照盘" : "真实月亮返照盘"}
      className="technique-sub-panel direction-return direction-solar-lunar"
      overlayClassName="return-workbench-overlay"
      preserveStage
      settings={controls}
      stage={stage}
      details={phone ? <>{aspects}{details}</> : details}
    />
  );
}
