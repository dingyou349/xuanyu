import { Button as ShadcnButton } from "@/components/ui/button";
import { useMemo, useRef, useState } from "react";
import * as HLSE from "../../platform/zeri/huangliZeriScanEngine.js";
import * as HLSNAP from "../../platform/zeri/huangliZeriSnapshot.js";
import { huangliZeriSchemeStore } from "../../platform/zeri/schemeStore.js";
import { buildHuangliDay } from "../../platform/calendar/huangliDay.js";
import { ConditionBuilder } from "./ConditionBuilder";
import { HuangliDayPopup } from "./HuangliDayPopup";
import { ZeriScanWorkbench, type ZeriScanRow, type ZeriSnapshotBuilderInput } from "./ZeriScanWorkbench";
import { ZERI_CONDITION_REGISTRIES, type ZeriUiNode } from "./zeriRegistries";
import { ZERI_C, ZeriKV, ZeriNotFetched, ZeriPreviewBanner, ZeriSection } from "./zeriUi";
import { notFetchedLine, parseZeriDate, useZeriAiSnapshot, useZeriConditionTree, zeriPreviewTime, type ZeriPanelProps } from "./zeriPanelBits";
import type { ZeriExplainNode, ZeriExplainResult, ZeriHuangliDay } from "./zeriTypes";

/**
 * 黄历择日分册（原版 HuangliZeriMain + HuangliZeriWorkbench 的移动端等价物）。
 *
 * 真实值来源：日粒度 `buildHuangliDay`（老黄历卡片/吉日榜/日子馆/AI 快照同一函数）
 * + `huangliZeriScanEngine.explainHuangliAt`（判读树逐叶「设定 vs 实际」）。
 * 找局工作台=scanHuangli 逐日找局（日粒度，不套 hourly 引擎；行 pick=起日 12:00 黄金采样点）；
 * 日卡在找局工作台预览起日日课。起日、止日和采用沿用日期选择流程。
 * 仅需 dateStr（日粒度，无时刻）；缺 dateStr 显式未取数。
 */
export function HuangliZeriPanel(props: ZeriPanelProps & { compact?: boolean; onPickDate?: (date: string) => void }) {
  const registry = ZERI_CONDITION_REGISTRIES.huangli;
  const { tree, setTree, outcome } = useZeriConditionTree(registry);
  const [previewMoment, setPreviewMoment] = useState<string | null>(null);
  const [dayRow, setDayRow] = useState<ZeriScanRow | null>(null);
  const dayTrigger = useRef<HTMLButtonElement>(null);
  const [scanSnap, setScanSnap] = useState<string | null>(null);

  const date = useMemo(
    () => (previewMoment ? parseZeriDate(previewMoment.slice(0, 10)) : parseZeriDate(props.dateStr)),
    [previewMoment, props.dateStr],
  );

  const day = useMemo<ZeriHuangliDay | null>(() => {
    if (!date) return null;
    try {
      return (buildHuangliDay(date.y, date.m, date.d, 12) as ZeriHuangliDay | null) ?? null;
    } catch {
      return null;
    }
  }, [date?.y, date?.m, date?.d]);

  const explain = useMemo<ZeriExplainResult | null>(() => {
    if (!date || !outcome.ok) return null;
    try {
      return (HLSE.explainHuangliAt({ tree: outcome.compiled, t: `${date.y}-${String(date.m).padStart(2, "0")}-${String(date.d).padStart(2, "0")}` }) as ZeriExplainResult | null) ?? null;
    } catch {
      return null;
    }
  }, [date?.y, date?.m, date?.d, outcome.ok, outcome.compiled]);

  useZeriAiSnapshot("择日·黄历", () => {
    if (!date) return scanSnap || "";
    const lines = [`日期：${date.y}-${String(date.m).padStart(2, "0")}-${String(date.d).padStart(2, "0")}`];
    if (previewMoment) {
      lines.push(`预览来源：找局结果行 ${previewMoment}（本面板内预览，未回写宿主）`);
    }
    if (day) {
      lines.push(`公历：${day.solar?.ymd || ""}（周${day.solar?.week || ""}）`);
      lines.push(`农历：${day.lunar?.text || ""}　年${day.lunar?.yearGZ || ""} 月${day.lunar?.monthGZ || ""} 日${day.lunar?.dayGZ || ""}`);
      lines.push(`建除：${day.jianchu?.name || ""}　值宿：${day.xiu?.name || ""}（${day.xiu?.xiang || ""}）　黄黑道：${day.tianshen?.type || ""}(${day.tianshen?.name || ""})`);
      lines.push(`宜：${(day.yi || []).join("、") || "—"}`);
      lines.push(`忌：${(day.ji || []).join("、") || "—"}`);
      lines.push(`冲煞：${day.chong?.desc || ""} 煞${day.chong?.sha || ""}　彭祖百忌：${day.pengzu?.gan || ""}${day.pengzu?.zhi || ""}`);
      lines.push(`吉神：${(day.jishen || []).join("、") || "—"}　凶煞：${(day.xiongsha || []).join("、") || "—"}`);
      lines.push(`六曜：${day.liuyao || ""}　月相：${day.yuexiang || ""}　物候：${day.hou || ""}`);
    } else {
      lines.push(notFetchedLine("日课", "lunar 域外或供数失败"));
    }
    if (explain && explain.tree) {
      lines.push("判读（设定 → 实际）：");
      walkExplain(explain.tree, (line) => lines.push(`· ${line}`));
    } else if (outcome.ok) {
      lines.push(notFetchedLine("判读树", "未取到当日判读"));
    } else {
      lines.push(`择时条件：编译不通过——${outcome.error}`);
    }
    if (scanSnap) {
      lines.push("", scanSnap);
    }
    return lines.join("\n");
  }, [date?.y, date?.m, date?.d, day, explain, outcome.ok, outcome.error, previewMoment, scanSnap]);

  const rowPreview = {
    label: "日卡",
    render: (row: ZeriScanRow) => <ShadcnButton variant="outline" size="sm" className="zeri-button" type="button"
      aria-label={`查看 ${row.start} 日卡`} aria-haspopup="dialog" onClick={event => {
        dayTrigger.current = event.currentTarget;
        setDayRow(row);
      }}>日卡</ShadcnButton>,
  };
  const dayPopup = <HuangliDayPopup row={dayRow} onClose={() => setDayRow(null)} finalFocus={() => dayTrigger.current} />;

  const workbenchProps = {
    label: "黄历择日", registry, uiTree: tree, options: {} as Record<string, unknown>,
    step: "daily" as const, needsGeo: false, seedDate: props.dateStr, zone: props.zone,
    runScan: HLSE.scanHuangli, explainAt: HLSE.explainHuangliAt,
    badgeColumns: [{ label: "黄历", pick: (row: ZeriScanRow) => String(row.badge || "—") }],
    durationOf: (row: ZeriScanRow) => `${row.days} 天`, schemeStore: huangliZeriSchemeStore, schemeFileLabel: "黄历择日方案",
    rowPreview, onTreeChange: setTree,
    snapshotBuilder: (f: ZeriSnapshotBuilderInput) => HLSNAP.buildHuangliZeriSnapshotExtra({
      cfg: f.cfg, tree: f.uiTree, results: f.results, truncated: f.truncated, explainAt: f.explainAt,
    }),
    onSnapshotText: setScanSnap,
  };

  if (props.compact) {
    return <div className="tianxing-search-grid">
      <ZeriSection title="构造条件"><ConditionBuilder registry={registry} tree={tree} compact onChange={setTree} /></ZeriSection>
      <ZeriSection title="搜索与结果"><ZeriScanWorkbench {...workbenchProps} compact initialSpanDays={1}
        onPreviewMoment={moment => {
          const selected = zeriPreviewTime(moment);
          if (selected) props.onPickDate?.(selected.dateStr);
        }}
        onAdoptMoment={payload => props.onPickDate?.(payload.dateStr)} />
      </ZeriSection>
      {dayPopup}
    </div>;
  }

  return (
    <div style={{ padding: 12 }}>
      <ZeriPreviewBanner moment={previewMoment} note="本面板内按该日看日课，未回写宿主" buttonLabel="返回当前日期" onClear={() => setPreviewMoment(null)} />

      <ZeriSection title="老黄历日课" hint="按所选日期即时展示当日黄历宜忌与值神">
        {!date ? (
          <ZeriNotFetched label="日课" reason="请先选择日期" />
        ) : !day ? (
          <ZeriNotFetched label="日课" reason="所选日期超出黄历支持范围" />
        ) : (
          <>
            <ZeriKV label="公历" value={`${day.solar?.ymd || ""}（周${day.solar?.week || ""}）`} />
            <ZeriKV label="农历" value={day.lunar?.text || ""} />
            <ZeriKV label="年/月/日干支" value={`${day.lunar?.yearGZ || ""} ${day.lunar?.monthGZ || ""} ${day.lunar?.dayGZ || ""}`} />
            <ZeriKV label="建除" value={`${day.jianchu?.name || ""}（${day.jianchu?.jx || ""}）`} />
            <ZeriKV label="值宿" value={`${day.xiu?.name || ""}·${day.xiu?.xiang || ""}（${day.xiu?.luck || ""}）`} />
            <ZeriKV label="黄黑道" value={`${day.tianshen?.type || ""}·${day.tianshen?.name || ""}（${day.tianshen?.luck || ""}）`} />
            <ZeriKV label="宜" value={(day.yi || []).slice(0, 12)} />
            <ZeriKV label="忌" value={(day.ji || []).slice(0, 12)} />
            <ZeriKV label="冲煞" value={`${day.chong?.desc || ""} 煞${day.chong?.sha || ""}`} />
            <ZeriKV label="彭祖百忌" value={`${day.pengzu?.gan || ""}${day.pengzu?.zhi || ""}`} />
            <ZeriKV label="吉神/凶煞" value={`${(day.jishen || []).slice(0, 8).join("、") || "—"} / ${(day.xiongsha || []).slice(0, 8).join("、") || "—"}`} />
            <ZeriKV label="六曜/月相/物候" value={`${day.liuyao || ""} / ${day.yuexiang || ""} / ${day.hou || ""}`} />
          </>
        )}
      </ZeriSection>

      <ZeriSection title="当日判读" hint="对照所选条件逐项核验当日实际值">
        {!date ? (
          <ZeriNotFetched label="判读" reason="请先选择日期" />
        ) : !outcome.ok ? (
          <div style={{ fontSize: 12, color: ZERI_C.danger }}>条件设置有误：{outcome.error}</div>
        ) : explain && explain.tree ? (
          <div style={{ fontSize: 12, lineHeight: 1.8 }}>
            {collectExplainLines(explain.tree).map((line, i) => (
              <div key={i} style={{ color: line.includes("✓") ? ZERI_C.ok : ZERI_C.text }}>{line}</div>
            ))}
          </div>
        ) : (
          <ZeriNotFetched label="判读" reason="所选日期超出支持范围或暂无判读结果" />
        )}
      </ZeriSection>

      <ZeriSection title="择时条件" hint="宜忌、建除、黄黑道、值宿与通书神煞条件组合">
        <ConditionBuilder registry={registry} tree={tree} onChange={(next: ZeriUiNode) => setTree(next)} />
      </ZeriSection>

      <ZeriSection title="找局工作台" hint="设定起止日期与条件，逐日筛选吉日并点击查看日课">
        <ZeriScanWorkbench
          {...workbenchProps}
          defaultGeo={undefined}
          onLoadScheme={() => { /* 黄历无分册参数 */ }}
          onPreviewMoment={(moment) => setPreviewMoment(moment)}
          onAdoptMoment={props.onAdoptMoment}
        />
      </ZeriSection>
      {dayPopup}
    </div>
  );
}

/** 判读树 → 文本行（与原版 renderExplainNode 同构：组带门中文+pass 标记；叶 设定→实际）。 */
function collectExplainLines(node: ZeriExplainNode | null | undefined, out: string[] = [], depth = 0): string[] {
  if (!node) return out;
  const pad = "  ".repeat(depth);
  if (node.kind === "group") {
    const gate = { all: "且(全部满足)", any: "或(任一满足)", xor: "异或(奇数满足)", not: "非(取反)" }[node.op as string] || node.op || "分组";
    out.push(`${pad}${gate} ${node.pass ? "✓" : "✗"}`);
    (node.children || []).forEach((child: ZeriExplainNode) => collectExplainLines(child, out, depth + 1));
    return out;
  }
  const actual = node.actual === undefined || node.actual === null || `${node.actual}` === "" ? "—" : `${node.actual}`;
  out.push(`${pad}· ${node.type || "(条件)"} → ${actual} ${node.pass ? "✓" : "✗"}`);
  return out;
}

function walkExplain(node: ZeriExplainNode | null | undefined, emit: (line: string) => void) {
  collectExplainLines(node).forEach(emit);
}
