import { useCallback, useEffect, useMemo, useState } from "react";
import { ZeriTab } from "./zeriUi";
import { Tabs, TabsContent, TabsList } from "../../components/ui/tabs";
import { WorkspaceChunk } from "../../components/WorkspaceChunk";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { StudioPlainInsightDeck } from "../../components/workbench/StudioPlainInsightDeck";
import { buildZeriPlainModel } from "./zeriPlainInsights";
import { ZERI_WORKBENCHES, zeriWorkbenchOf } from "./zeriWorkbenches";
import type { ZeriAdoptPayload, ZeriPanelProps } from "./zeriPanelBits";
import { chartOwnParams } from "./zeriTypes";

/**
 * 「择日」主导航模块外壳（移动端等价物；原版 components/zeri/ZeriMain.js）。
 *
 * 十个分册页签（键与原版 ZERI_SUBTABS 逐字一致）；分册面板经 zeriWorkbenches 注册表挂载
 * ——新增分册只需在本目录加面板文件并在注册表登记。
 * 十分册全部可用（天星/奇门/黄历/八字/太乙 + 紫微/六壬/三式/七政/印度）；
 * 若未来有页签缺 Panel，仍显式渲染「尚未移植」占位（绝不空白/占位数值）。
 * 同屏只挂当前分册（原版右栏 rail 同律），使 AI 快照 id `zeri.scan` 每次只有一个真实来源。
 */
/**
 * 采用载荷 → 宿主 chart.params 补丁（纯函数，供 ZeriBoard 与测试共用）。
 * 只含时空事实；options/conditions/结果行永不进入补丁。
 */
export function buildZeriAdoptPatch(payload: ZeriAdoptPayload): Record<string, unknown> {
  const patch: Record<string, unknown> = {
    date: payload.dateStr,
    time: payload.timeStr,
    zone: payload.zone,
  };
  if (payload.latitude !== undefined) patch.latitude = payload.latitude;
  if (payload.longitude !== undefined) patch.longitude = payload.longitude;
  if (payload.pos) {
    patch.cityName = payload.pos;
    patch.place = payload.pos;
  }
  return patch;
}

export interface ZeriBoardProps extends ZeriPanelProps {
  /** 初始页签（默认 tianxing；非法值回退默认）。 */
  initialTab?: string;
  /** The host already supplies the technique rail. */
  externalTabs?: boolean;
  /**
   * 宿主标准重算/重开回调（ModuleResults.onRecalculate）。「采用找局结果」把
   * 日期/时刻/时区/冻结经纬度并入 chart.params 后走既有链路；不传扫描判读结果。
   */
  onRecalculate?: (updatedParams?: Record<string, unknown>, updatedName?: string) => void;
}

export function ZeriBoard({ chart, dateStr, timeStr, zone, referenceDate, initialTab, externalTabs = false, onRecalculate, onAdoptMoment }: ZeriBoardProps) {
  const requested = zeriWorkbenchOf(initialTab);
  const [tab, setTab] = useState(() => requested?.key ?? ZERI_WORKBENCHES[0].key);

  useEffect(() => {
    if (!externalTabs && requested) setTab(requested.key);
  }, [externalTabs, requested]);

  const active = (externalTabs ? requested : zeriWorkbenchOf(tab)) ?? ZERI_WORKBENCHES[0];

  /**
   * 采用找局结果 → 宿主参数补丁。只写时空事实：
   *  - date/time/zone 是结果行冻结时刻；
   *  - latitude/longitude/place 仅在扫描冻结值真实存在时携带（不猜地点）；
   *  - options/conditions/结果行一律不写（宿主按自己的标准链路重开）。
   */
  const adoptMoment = useCallback((payload: ZeriAdoptPayload) => {
    if (onAdoptMoment) {
      onAdoptMoment(payload);
      return;
    }
    if (!onRecalculate) return;
    onRecalculate(buildZeriAdoptPatch(payload));
  }, [onAdoptMoment, onRecalculate]);

  const Panel = (externalTabs ? active.Workspace ?? active.Panel : active.Panel)?.Component;
  const delegatesStudioChrome = Boolean(externalTabs && active.Workspace && active.hasOwnStudioChrome);
  const activeContent = Panel ? (
    <Panel chart={chart} dateStr={dateStr} timeStr={timeStr} zone={zone} referenceDate={referenceDate}
      onAdoptMoment={onRecalculate || onAdoptMoment ? adoptMoment : undefined} />
  ) : <ZeriPendingPanel tab={active} />;

  const chartParams = chartOwnParams(chart);
  const placeLabel = String(chartParams.cityName || chartParams.place || "");
  const zeriPlain = useMemo(
    () => buildZeriPlainModel({
      activeKey: active.key,
      activeLabel: active.label,
      dateStr: dateStr || referenceDate || (typeof chartParams.date === "string" ? chartParams.date : undefined),
      timeStr: timeStr || (typeof chartParams.time === "string" ? chartParams.time : undefined),
      zone: zone || (chartParams.zone != null ? String(chartParams.zone) : undefined),
      place: placeLabel || undefined,
    }),
    [active.key, active.label, dateStr, referenceDate, timeStr, zone, chartParams.date, chartParams.time, chartParams.zone, placeLabel],
  );

  // Inner full studios (BaZi/ZiWei/QiMen/TaiYi/SanShi/QiZheng/Vedic) already mount their own
  // StudioCommandBar + settings + live plain deck — render them directly to avoid double chrome.
  if (delegatesStudioChrome) {
    return (
      <div className="zeri-board" data-zeri-chrome="delegated">
        <div className="zeri-board-scroll">
          <WorkspaceChunk label={active.label} loadingVariant="text">{activeContent}</WorkspaceChunk>
        </div>
      </div>
    );
  }

  return (
    <DualPersonaStudioFrame
      studio="zeri"
      title={externalTabs ? active.label : "多术择日"}
      testId="zeri-dual-studio"
      guideSummary={zeriPlain.model.guideLine}
      commandCenter={
        <span className="text-xs text-xy-text-secondary">{zeriPlain.model.headline}</span>
      }
      getSummaryText={() => zeriPlain.summaryText}
      aiPrompt={zeriPlain.model.aiPrompts[0]?.prompt}
      plainDeck={({ setViewMode }) => (
        <StudioPlainInsightDeck
          model={zeriPlain.model}
          onSwitchToPro={() => setViewMode("pro")}
          testId="zeri-plain-deck"
        />
      )}
    >
      <div className="zeri-board" data-zeri-chrome="frame">
        <Tabs unstyled value={active.key} onValueChange={(value) => setTab(String(value))} className="zeri-board-tabs">
          {!externalTabs && (
            <TabsList variant="line" activateOnFocus className="zeri-board-subtabs" aria-label="择日分册">
              {ZERI_WORKBENCHES.map((item) => (
                <ZeriTab key={item.key} value={item.key} text={item.status === "ready" ? item.label : `${item.label}·尚未支持`} active={item.key === active.key} />
              ))}
            </TabsList>
          )}
          {externalTabs ? (
            <div className="zeri-board-scroll">
              <WorkspaceChunk label={active.label} loadingVariant="text">{activeContent}</WorkspaceChunk>
            </div>
          ) : (
            ZERI_WORKBENCHES.map((item) => (
              <TabsContent unstyled keepMounted key={item.key} value={item.key} className="zeri-board-scroll">
                {item.key === active.key && <WorkspaceChunk label={item.label} loadingVariant="text">{activeContent}</WorkspaceChunk>}
              </TabsContent>
            ))
          )}
        </Tabs>
      </div>
    </DualPersonaStudioFrame>
  );
}

function ZeriPendingPanel({ tab }: { tab: { label: string } }) {
  return (
    <div className="zeri-pending-wrap">
      <div className="zeri-pending-card">
        <div className="zeri-pending-title">{tab.label}：尚未支持</div>
      </div>
    </div>
  );
}
