import { Button as ShadcnButton } from "@/components/ui/button";
import { useMemo, useRef, useState } from "react";
import * as HLSE from "../../platform/zeri/huangliZeriScanEngine.js";
import * as HLSNAP from "../../platform/zeri/huangliZeriSnapshot.js";
import { huangliZeriSchemeStore } from "../../platform/zeri/schemeStore.js";
import { buildHuangliDay } from "../../platform/calendar/huangliDay.js";
import { ConditionBuilder } from "./ConditionBuilder";
import { HuangliDayPopup } from "./HuangliDayPopup";
import { ZeriScanWorkbench, type ZeriScanRow } from "./ZeriScanWorkbench";
import { ZERI_CONDITION_REGISTRIES, type ZeriUiNode } from "./zeriRegistries";
import { ZERI_C, ZeriKV, ZeriNotFetched, ZeriSection } from "./zeriUi";
import { notFetchedLine, parseZeriDate, useZeriAiSnapshot, useZeriConditionTree, zeriPreviewTime, type ZeriPanelProps } from "./zeriPanelBits";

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

  const day = useMemo(() => {
    if (!date) return null;
    try {
      return buildHuangliDay(date.y, date.m, date.d, 12);
    } catch {
      return null;
    }
  }, [date?.y, date?.m, date?.d]);

  const explain = useMemo(() => {
    if (!date || !outcome.ok) return null;
    try {
      return HLSE.explainHuangliAt({ tree: outcome.compiled as any, t: `${date.y}-${String(date.m).padStart(2, "0")}-${String(date.d).padStart(2, "0")}` });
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
      const d: any = day;
      lines.push(`公历：${d.solar?.ymd || ""}（周${d.solar?.week || ""}）`);
      lines.push(`农历：${d.lunar?.text || ""}　年${d.lunar?.yearGZ || ""} 月${d.lunar?.monthGZ || ""} 日${d.lunar?.dayGZ || ""}`);
      lines.push(`建除：${d.jianchu?.name || ""}　值宿：${d.xiu?.name || ""}（${d.xiu?.xiang || ""}）　黄黑道：${d.tianshen?.type || ""}(${d.tianshen?.name || ""})`);
      lines.push(`宜：${(d.yi || []).join("、") || "—"}`);
      lines.push(`忌：${(d.ji || []).join("、") || "—"}`);
      lines.push(`冲煞：${d.chong?.desc || ""} 煞${d.chong?.sha || ""}　彭祖百忌：${d.pengzu?.gan || ""}${d.pengzu?.zhi || ""}`);
      lines.push(`吉神：${(d.jishen || []).join("、") || "—"}　凶煞：${(d.xiongsha || []).join("、") || "—"}`);
      lines.push(`六曜：${d.liuyao || ""}　月相：${d.yuexiang || ""}　物候：${d.hou || ""}`);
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

  if (props.compact) {
    return <div className="tianxing-search-grid">
      <ZeriSection title="构造条件"><ConditionBuilder registry={registry} tree={tree} compact onChange={setTree} /></ZeriSection>
      <ZeriSection title="搜索与结果"><ZeriScanWorkbench
        label="黄历择日" registry={registry} uiTree={tree} options={{}} step="daily" needsGeo={false}
        compact seedDate={props.dateStr} initialSpanDays={1} zone={props.zone}
        runScan={HLSE.scanHuangli} explainAt={HLSE.explainHuangliAt}
        badgeColumns={[{ label: "黄历", pick: row => String(row.badge || "—") }]}
        durationOf={row => `${row.days} 天`} schemeStore={huangliZeriSchemeStore} schemeFileLabel="黄历择日方案"
        rowPreview={rowPreview}
        onTreeChange={setTree} onPreviewMoment={moment => {
          const selected = zeriPreviewTime(moment);
          if (selected) props.onPickDate?.(selected.dateStr);
        }}
        onAdoptMoment={payload => props.onPickDate?.(payload.dateStr)}
        snapshotBuilder={f => HLSNAP.buildHuangliZeriSnapshotExtra({ cfg: f.cfg, tree: f.uiTree,
          results: f.results, truncated: f.truncated, explainAt: f.explainAt })} onSnapshotText={setScanSnap} />
      </ZeriSection>
      {dayPopup}
    </div>;
  }

  return (
    <div style={{ padding: 12 }}>
      {previewMoment ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", border: `1px solid ${ZERI_C.accent}`, background: ZERI_C.chip, borderRadius: 8, padding: "6px 10px", marginBottom: 10, fontSize: 12 }}>
          <span style={{ color: ZERI_C.accent }}>找局预览：{previewMoment}（本面板内按该日看日课，未回写宿主）</span>
          <ShadcnButton unstyled type="button" onClick={() => setPreviewMoment(null)} style={{ fontSize: 12, padding: "2px 10px", borderRadius: 8, border: `1px solid ${ZERI_C.border}`, background: "transparent", color: ZERI_C.text, cursor: "pointer" }}>
            返回宿主日期
          </ShadcnButton>
        </div>
      ) : null}

      <ZeriSection title="老黄历日课" hint="buildHuangliDay（通书与卡片/吉日榜同源）·缺日期未取数">
        {!date ? (
          <ZeriNotFetched label="日课" reason="缺 dateStr 参数（需提供 dateStr 参数；黄历为日粒度，时刻可缺）" />
        ) : !day ? (
          <ZeriNotFetched label="日课" reason="lunar 域外或供数失败" />
        ) : (
          <>
            <ZeriKV label="公历" value={`${(day as any).solar?.ymd || ""}（周${(day as any).solar?.week || ""}）`} />
            <ZeriKV label="农历" value={(day as any).lunar?.text || ""} />
            <ZeriKV label="年/月/日干支" value={`${(day as any).lunar?.yearGZ || ""} ${(day as any).lunar?.monthGZ || ""} ${(day as any).lunar?.dayGZ || ""}`} />
            <ZeriKV label="建除" value={`${(day as any).jianchu?.name || ""}（${(day as any).jianchu?.jx || ""}）`} />
            <ZeriKV label="值宿" value={`${(day as any).xiu?.name || ""}·${(day as any).xiu?.xiang || ""}（${(day as any).xiu?.luck || ""}）`} />
            <ZeriKV label="黄黑道" value={`${(day as any).tianshen?.type || ""}·${(day as any).tianshen?.name || ""}（${(day as any).tianshen?.luck || ""}）`} />
            <ZeriKV label="宜" value={((day as any).yi || []).slice(0, 12)} />
            <ZeriKV label="忌" value={((day as any).ji || []).slice(0, 12)} />
            <ZeriKV label="冲煞" value={`${(day as any).chong?.desc || ""} 煞${(day as any).chong?.sha || ""}`} />
            <ZeriKV label="彭祖百忌" value={`${(day as any).pengzu?.gan || ""}${(day as any).pengzu?.zhi || ""}`} />
            <ZeriKV label="吉神/凶煞" value={`${((day as any).jishen || []).slice(0, 8).join("、") || "—"} / ${((day as any).xiongsha || []).slice(0, 8).join("、") || "—"}`} />
            <ZeriKV label="六曜/月相/物候" value={`${(day as any).liuyao || ""} / ${(day as any).yuexiang || ""} / ${(day as any).hou || ""}`} />
          </>
        )}
      </ZeriSection>

      <ZeriSection title="当日判读" hint="条件树逐叶：设定 → 实际（explainHuangliAt 本地引擎）">
        {!date ? (
          <ZeriNotFetched label="判读" reason="缺 dateStr" />
        ) : !outcome.ok ? (
          <div style={{ fontSize: 12, color: ZERI_C.danger }}>条件编译不通过：{outcome.error}</div>
        ) : explain && explain.tree ? (
          <div style={{ fontSize: 12, lineHeight: 1.8 }}>
            {collectExplainLines(explain.tree).map((line, i) => (
              <div key={i} style={{ color: line.includes("✓") ? ZERI_C.ok : ZERI_C.text }}>{line}</div>
            ))}
          </div>
        ) : (
          <ZeriNotFetched label="判读" reason="未取到当日判读（域外日或无盘）" />
        )}
      </ZeriSection>

      <ZeriSection title="择时条件" hint="宜忌/建除/黄黑道/值宿/通书诸法 · 条件注册表">
        <ConditionBuilder registry={registry} tree={tree} onChange={(next: ZeriUiNode) => setTree(next)} />
      </ZeriSection>

      <ZeriSection title="找局工作台" hint="时间范围（逐日）→ 找局（本地日粒度引擎）→ 结果表 → 点击结果行本面板内看该日课">
        <ZeriScanWorkbench
          label="黄历择日"
          registry={registry}
          uiTree={tree}
          options={{}}
          step="daily"
          needsGeo={false}
          defaultGeo={undefined}
          zone={props.zone}
          seedDate={props.dateStr}
          runScan={HLSE.scanHuangli}
          explainAt={HLSE.explainHuangliAt}
          badgeColumns={[{ label: "黄历", pick: (row) => String(row.badge || "—") }]}
          durationOf={(row) => `${row.days} 天`}
          schemeStore={huangliZeriSchemeStore}
          schemeFileLabel="黄历择日方案"
          rowPreview={rowPreview}
          onLoadScheme={() => { /* 黄历无分册参数 */ }}
          onTreeChange={(next) => setTree(next)}
          onPreviewMoment={(moment) => setPreviewMoment(moment)}
          onAdoptMoment={props.onAdoptMoment}
          snapshotBuilder={(f) => HLSNAP.buildHuangliZeriSnapshotExtra({
            cfg: f.cfg, tree: f.uiTree,
            results: f.results, truncated: f.truncated, explainAt: f.explainAt,
          })}
          onSnapshotText={setScanSnap}
        />
      </ZeriSection>
      {dayPopup}
    </div>
  );
}

/** 判读树 → 文本行（与原版 renderExplainNode 同构：组带门中文+pass 标记；叶 设定→实际）。 */
export function collectExplainLines(node: any, out: string[] = [], depth = 0): string[] {
  if (!node) return out;
  const pad = "  ".repeat(depth);
  if (node.kind === "group") {
    const gate = { all: "且(全部满足)", any: "或(任一满足)", xor: "异或(奇数满足)", not: "非(取反)" }[node.op as string] || node.op || "分组";
    out.push(`${pad}${gate} ${node.pass ? "✓" : "✗"}`);
    (node.children || []).forEach((child: any) => collectExplainLines(child, out, depth + 1));
    return out;
  }
  const actual = node.actual === undefined || node.actual === null || `${node.actual}` === "" ? "—" : `${node.actual}`;
  out.push(`${pad}· ${node.type || "(条件)"} → ${actual} ${node.pass ? "✓" : "✗"}`);
  return out;
}

function walkExplain(node: any, emit: (line: string) => void) {
  collectExplainLines(node).forEach(emit);
}
