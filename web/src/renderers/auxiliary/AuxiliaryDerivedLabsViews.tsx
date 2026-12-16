import { ResultFeedback } from "@/components/ui/feedback";
import { CivilPlaceField } from "@/components/time/CivilTimeControls";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Field, FieldLabel, FieldTitle } from "@/components/ui/field";
import { Input as ShadcnInput } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { MapPin, RotateCcw } from "lucide-react";
import { useMemo } from "react";
import { AstroInfoDeck } from "../astro/AstroInfoDeck";
import type { AstroInfoDeckTab } from "../deck/astroDeckConstants";
import type { AstroWheelSettings } from "../astro/astroTypes";
import { FieldSelect } from "../../components/shared";
import { DRACONIC_HOUSE_LABELS, saveDraconicHouseMode, type DraconicHouseMode } from "../../direction/draconicHouseSettings";
import { InspectorSection } from "../../components/workbench/InspectorSection";
import { InspectorTabStrip } from "../../components/workbench/InspectorTabStrip";
import { StudioProTable } from "../../components/workbench/StudioProTable";
import { auxTableHighlightProps } from "./labText";
import type { useChartCrossHighlight } from "../../hooks/useChartCrossHighlight";
import type { analyzeRelocationData } from "./auxPlainInsights";
import {
  CONJUNCTION_COLUMNS,
  QUICK_HARMONICS,
  RELOCATION_ANGLE_COLUMNS,
  RELOCATION_HOUSE_COLUMNS,
  RELOCATION_SHIFT_COLUMNS,
  RELOCATION_SHIFT_FILTERS,
  buildPositionColumns,
  clampHarmonic,
  formatLabCoordinate,
  formatLabNumber,
  type DerivedLabMethod,
  type DerivedLabPoint,
  type DerivedLabResult,
} from "./AuxiliaryDerivedLabsColumns";

export function AuxiliaryDerivedLabSettings({
  method,
  harmonicInputId,
  harmonic,
  setHarmonic,
  h,
  valid,
  result,
  currentError,
  onReload,
  isTrueNode,
  houseMode,
  setHouseMode,
  place,
  setPlace,
  targetLat,
  targetLon,
  onOpenCityPicker,
}: {
  method: DerivedLabMethod;
  harmonicInputId: string;
  harmonic: string;
  setHarmonic: (value: string) => void;
  h: number;
  valid: boolean;
  result?: DerivedLabResult;
  currentError?: string;
  onReload: () => void;
  isTrueNode: boolean;
  houseMode: DraconicHouseMode;
  setHouseMode: (value: DraconicHouseMode) => void;
  place: { lat: number; lon: number; name: string } | null;
  setPlace: (value: { lat: number; lon: number; name: string } | null) => void;
  targetLat: number | null;
  targetLon: number | null;
  onOpenCityPicker: () => void;
}) {
  if (method === "harmonic") {
    return (
      <div className="aux-lab-stack">
        <InspectorSection title="调波参数">
          <Field>
            <FieldLabel htmlFor={harmonicInputId}>调波数</FieldLabel>
            <ShadcnInput
              id={harmonicInputId}
              aria-label="调波数"
              placeholder="1–360"
              type="number"
              min="1"
              max="360"
              step="1"
              value={harmonic}
              onChange={(e) => setHarmonic(e.target.value)}
              onBlur={(e) => setHarmonic(String(clampHarmonic(e.target.value)))}
            />
          </Field>
          <div className="aux-lab-quick-harmonics">
            <div className="aux-lab-quick-caption">
              <span>常用谐波快选</span>
              <span className="xy-telemetry-num">{result ? `当前 H${result.harmonic}` : currentError ? "计算失败" : `正在计算 H${h}`}</span>
            </div>
            <RadioGroup<string>
              className="aux-lab-shortcuts flex flex-wrap gap-1.5"
              aria-label="侧栏快捷调波数"
              value={String(h)}
              onValueChange={setHarmonic}
            >
              {QUICK_HARMONICS.map((value) => (
                <RadioGroupItem
                  variant="segment"
                  nativeButton
                  render={<button type="button" />}
                  key={value}
                  value={value}
                  disabled={!valid}
                >
                  H{value}
                </RadioGroupItem>
              ))}
            </RadioGroup>
          </div>
          <ShadcnButton
            variant="outline"
            size="sm"
            type="button"
            onClick={() => {
              setHarmonic(String(h));
              onReload();
            }}
          >
            计算调波盘
          </ShadcnButton>
        </InspectorSection>
      </div>
    );
  }

  if (method === "draconic") {
    return (
      <div className="aux-lab-stack">
        <InspectorSection title="龙盘（Draconic）参数">
          <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">
            北交点 <span className="xy-telemetry-num">{formatLabNumber(result?.nodeLon)}°</span>（{isTrueNode ? "真交点" : "平交点"}） → 归零白羊 0°
          </p>
          <Field>
            <FieldTitle>宫位口径</FieldTitle>
            <FieldSelect
              ariaLabel="宫位口径"
              value={houseMode}
              onChange={(next) => {
                if (next !== "whole" && next !== "shift") return;
                saveDraconicHouseMode(next);
                setHouseMode(next);
              }}
              options={[
                { value: "whole", label: DRACONIC_HOUSE_LABELS.whole },
                { value: "shift", label: DRACONIC_HOUSE_LABELS.shift },
              ]}
            />
          </Field>
        </InspectorSection>
      </div>
    );
  }

  return (
    <div className="aux-lab-stack">
      <InspectorSection title="异地重置设置">
        <CivilPlaceField
          label="重置地点"
          cityName={place ? place.name : "出生地（未重置）"}
          coordinateLabel={`${formatLabCoordinate(targetLat, "lat")} · ${formatLabCoordinate(targetLon, "lon")}`}
          onClick={onOpenCityPicker}
        />
        <div className="flex flex-wrap gap-2">
          <ShadcnButton size="sm" variant="default" type="button" onClick={onOpenCityPicker}>
            <MapPin size={14} aria-hidden="true" />
            <span>{place ? "更换城市" : "选择目标城市"}</span>
          </ShadcnButton>
          {place ? (
            <ShadcnButton size="sm" variant="outline" type="button" onClick={() => setPlace(null)}>
              <RotateCcw size={13} aria-hidden="true" />
              <span>回出生地</span>
            </ShadcnButton>
          ) : null}
        </div>
        <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">
          保留出生时刻与行星黄经，仅按新经纬度重算四轴、十二宫、昼夜盘与希腊点。
        </p>
      </InspectorSection>
    </div>
  );
}

export function AuxiliaryDerivedLabProDeck({
  method,
  h,
  result,
  houses,
  derivedChart,
  relocationAnalysis,
  relocProTab,
  setRelocProTab,
  placeName,
  extrasStatus,
  onExtrasReload,
  settings,
  inspectorTab,
  setInspectorTab,
  highlight,
}: {
  method: DerivedLabMethod;
  h: number;
  result?: DerivedLabResult;
  houses: DerivedLabPoint[];
  derivedChart: unknown;
  relocationAnalysis: ReturnType<typeof analyzeRelocationData> | null;
  relocProTab: "compare" | "houses" | "deck";
  setRelocProTab: (value: "compare" | "houses" | "deck") => void;
  placeName?: string;
  extrasStatus: "pending" | "complete" | "partial";
  onExtrasReload: () => void;
  settings: AstroWheelSettings;
  inspectorTab: AstroInfoDeckTab;
  setInspectorTab: (tab: AstroInfoDeckTab) => void;
  highlight: ReturnType<typeof useChartCrossHighlight>;
}) {
  const posColumns = useMemo(() => buildPositionColumns(method), [method]);

  if (method === "relocation") {
    return (
      <div className="aux-lab-stack" data-testid="aux-relocation-pro-deck">
        <InspectorTabStrip<"compare" | "houses" | "deck">
          aria-label="重置盘专业视图"
          value={relocProTab}
          onValueChange={setRelocProTab}
          items={[
            { value: "compare", label: "四角与落宫迁移" },
            { value: "houses", label: "重置十二宫" },
            { value: "deck", label: "完整古典盘面" },
          ]}
        />
        {relocProTab === "compare" && relocationAnalysis ? (
          <>
            <StudioProTable
              title="四角对比（本命 → 重置）"
              note={
                relocationAnalysis.sectFlipped
                  ? `提示：本次重置触发昼夜翻面（${relocationAnalysis.natalDiurnal ? "日生→夜生" : "夜生→日生"}），福点等希腊点同步重算。`
                  : relocationAnalysis.sameCoord
                    ? "当前重置坐标与出生地一致；请在左栏或顶栏切换目标城市查看四轴偏移。"
                    : `目标地点：${placeName || "异地重置"}。点击任意行在星盘高亮定位。`
              }
              rows={relocationAnalysis.angleDeltas}
              columns={RELOCATION_ANGLE_COLUMNS}
              {...auxTableHighlightProps(highlight)}
              interactionHint="点击或悬停角点行，左侧星盘即时高亮联动"
              testId="relocation-angles-table"
            />
            <StudioProTable
              title="行星落宫迁移与角化（≤5°）"
              rows={relocationAnalysis.houseShifts}
              columns={RELOCATION_SHIFT_COLUMNS}
              {...auxTableHighlightProps(highlight)}
              searchable
              filters={RELOCATION_SHIFT_FILTERS}
              defaultSort={{ key: "status", dir: "asc" }}
              testId="relocation-shifts-table"
            />
          </>
        ) : null}
        {relocProTab === "houses" ? (
          <StudioProTable
            title="重置十二宫头"
            note="按目标城市经纬度重算的完整十二宫头度数，单行等宽显示。"
            rows={houses}
            columns={RELOCATION_HOUSE_COLUMNS}
            getRowKey={(row) => row.id}
            testId="relocation-houses-table"
          />
        ) : null}
        {relocProTab === "deck" && derivedChart ? (
          <div className="xy-workbench-fit-deck">
            {extrasStatus === "pending" && <ResultFeedback status={<>正在准备盘面细节与古典格局…</>} />}
            {extrasStatus === "partial" && (
              <ResultFeedback
                status={
                  <span className="inline-flex items-center gap-2">
                    <span>部分资料未取得。</span>
                    <ShadcnButton size="xs" variant="outline" type="button" onClick={onExtrasReload}>
                      重试完整资料
                    </ShadcnButton>
                  </span>
                }
              />
            )}
            <AstroInfoDeck
              chartData={derivedChart}
              settings={settings}
              persistNatalSnapshot={false}
              referenceTabsOnly
              hideEgyptTab
              initialTab={inspectorTab}
              onTabChange={setInspectorTab}
            />
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="aux-lab-stack" data-testid={`aux-${method}-pro-deck`}>
      <StudioProTable
        title={method === "harmonic" ? `调波位置（H${result?.harmonic ?? h}）` : "龙盘位置（北交归零）"}
        rows={result?.positions || []}
        columns={posColumns}
        {...auxTableHighlightProps(highlight)}
        searchable
        interactionHint="点击星体行，在左侧星盘锁定高亮对应星体"
      />
      <StudioProTable
        title={method === "harmonic" ? "调波合相 / 同频（≤2°）" : "龙盘合相 / 同频（≤2°）"}
        rows={result?.conjunctions || []}
        columns={CONJUNCTION_COLUMNS}
        getRowKey={(row, idx) => `${row.a}-${row.b}-${idx}`}
        getHighlightKey={(row) => `${row.a}::${row.b}`}
        selectedKey={highlight.highlightedPair ? `${highlight.highlightedPair[0]}::${highlight.highlightedPair[1]}` : null}
        onSelectRow={(row) => highlight.togglePair(row.a, row.b)}
        searchable
        filters={[{ key: "tight", label: "仅看极紧 ≤0.5°", predicate: (r) => r.orb <= 0.5 }]}
        defaultSort={{ key: "orb", dir: "asc" }}
        emptyText="2° 容许度内无紧密同频合相"
        interactionHint="点击合相对，左侧星盘高亮该组相位连线"
      />
    </div>
  );
}
