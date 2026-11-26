import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Button } from "@/components/ui/button";
import { useEffect, useRef, useState } from "react";
import { XQInput } from "../../components/xq-ui";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import { ConditionBuilder } from "./ConditionBuilder";
import { QizhengZeriSearch } from "./QizhengZeriSearch";
import { ZERI_CONDITION_REGISTRIES, type ZeriConditionRegistry, type ZeriUiNode } from "./zeriRegistries";
import { ZERI_C, ZeriKV, ZeriNotFetched, ZeriSection, ZeriSelect } from "./zeriUi";
import { notFetchedLine, useZeriAiSnapshot, useZeriConditionTree, zeriDateTimeOf, zeriPreviewTime, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";

/**
 * 七政择日分册（原版 QizhengZeriMain + QizhengZeriWorkbench 的移动端等价物）。
 *
 * 原版数据来源（读源确认）：显示盘=内嵌七政主页 GuoLaoChartMain（/chart + 果老链）；判定与扫描=
 * 远端 astropy /qizhengelectionscan（swisseph 直连，分钟粒度）+ /qizhengelectionexplain。
 * 本机对应真值链=原生 Rust `universal_backend_rpc` 端点族 qizheng/election/*（swisseph 直连，
 * 与 astropy 同判定表 guolao_const↔guolaoData 成对）：
 *   · explain-at：单时刻逐叶判读（60s 窗内判定 + 逐叶「设定 vs 实际」）——工作台「详情▼」同形；
 *   · scan-partial：区间扫描（原版分钟粒度、上限 93 天，命中区间 + 逐分钟行）。
 * fail-closed：原生与网页两环境无分支差异——网页端经 /api/v1/predict/native 调同一套
 *    qizheng/election/* 内核（放行清单见 web/src/platform/tauriBridge.ts:322-329）；
 *    缺 dateStr/timeStr → 未取数；缺实测经纬度 → 未取数（七政判定必须有地点，绝不近似）；
 *    原生返回错误如实上屏。本分册只做判定/扫描面，不重复展示盘面正文（原版显示盘由七政主页承接）。
 *    E4a 第二批：删除「网页端无对应 HTTP 端点」的过期判定、常量 nativeOk 与其三个永不触发的分支。
 */
type FrozenBasis = { dateStr: string; timeStr: string; zone: string; latitude: number; longitude: number; pos?: string; su28Mode: number; nodeType: string; lilithType: string; enabledLeaves: number };
function basisDescription(basis: FrozenBasis): string {
  return `${basis.dateStr} ${basis.timeStr}（时区 ${basis.zone}），经度 ${basis.longitude}、纬度 ${basis.latitude}，${basis.su28Mode === 3 ? "开禧古制" : "回归今宿"}，${basis.nodeType === "true" ? "真交点" : "平交点"}，${basis.lilithType === "true" ? "真远地点" : "平远地点"}，条件 ${basis.enabledLeaves} 条`;
}

type QizhengZeriPanelProps = ZeriPanelProps & { compact?: boolean; initialScanOptions?: { su28Mode?: number; nodeType?: string; lilithType?: string }; onPickSearch?: (payload: ZeriAdoptPayload, options: { su28Mode: number; nodeType: string; lilithType: string }) => void };

export function QizhengZeriPanel(props: QizhengZeriPanelProps) {
  if (props.compact && props.onPickSearch) return <QizhengZeriSearch {...props} onPickSearch={props.onPickSearch} />;
  return <LegacyQizhengZeriPanel {...props} />;
}

function LegacyQizhengZeriPanel(props: QizhengZeriPanelProps) {
  const registry = ZERI_CONDITION_REGISTRIES.qizheng;
  const { tree, setTree, outcome } = useZeriConditionTree(registry);
  const [su28Mode, setSu28Mode] = useState<number>(props.initialScanOptions?.su28Mode ?? 2);
  const [nodeType, setNodeType] = useState(props.initialScanOptions?.nodeType === "true" ? "true" : "mean");
  const [lilithType, setLilithType] = useState(props.initialScanOptions?.lilithType === "true" ? "true" : "mean");
  const initialOptionsKey = JSON.stringify(props.initialScanOptions || {});
  useEffect(() => {
    if (!props.compact) return;
    setSu28Mode(props.initialScanOptions?.su28Mode ?? 2);
    setNodeType(props.initialScanOptions?.nodeType === "true" ? "true" : "mean");
    setLilithType(props.initialScanOptions?.lilithType === "true" ? "true" : "mean");
  }, [initialOptionsKey, props.compact]);
  const [latStr, setLatStr] = useState<string>(() => coordFromChart(props.chart, "lat"));
  const [lonStr, setLonStr] = useState<string>(() => coordFromChart(props.chart, "lon"));
  const [endDate, setEndDate] = useState<string>("");
  const [endTime, setEndTime] = useState<string>("");
  const [explainResult, setExplainResult] = useState<any | null>(null);
  const [scanResult, setScanResult] = useState<any | null>(null);
  const [explainStamp, setExplainStamp] = useState<string>("");
  const [scanStamp, setScanStamp] = useState<string>("");
  const [explainBasis, setExplainBasis] = useState<FrozenBasis | null>(null);
  const [scanBasis, setScanBasis] = useState<FrozenBasis | null>(null);
  const requestSequence = useRef(0);
  useEffect(() => () => { requestSequence.current++; }, []);
  const chartLat = coordFromChart(props.chart, "lat");
  const chartLon = coordFromChart(props.chart, "lon");
  useEffect(() => { setLatStr(chartLat); setLonStr(chartLon); }, [chartLat, chartLon]);
  const [error, setError] = useState<string>("");
  const [adoptMsg, setAdoptMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<boolean>(false);

  const ctx = zeriDateTimeOf(props);
  const lat = latStr.trim() === "" ? null : Number(latStr);
  const lon = lonStr.trim() === "" ? null : Number(lonStr);
  const coordsOk = lat !== null && lon !== null && Number.isFinite(lat) && Number.isFinite(lon)
    && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  // 原生端走 Tauri RPC，网页端走本地服务 /predict/native（同一 qizheng/election/* 内核）。
  // 结果与输入的指纹（原版 resultsStale 同律：改条件/时间/地点后旧结果必须显式标「上一次实算」）
  const basisKeyOf = () => JSON.stringify({ dateStr: ctx?.dateStr, timeStr: ctx?.timeStr, zone: ctx?.zone, latStr, lonStr, su28Mode, nodeType, lilithType, conditions: outcome.ok ? outcome.compiled : null });
  const scanKeyOf = () => JSON.stringify({ basis: basisKeyOf(), endDate, endTime });
  const explainStale = !!explainResult && explainStamp !== basisKeyOf();
  const scanStale = !!scanResult && scanStamp !== scanKeyOf();

  useZeriAiSnapshot("择日·七政", () => {
    if ((!explainResult || !explainBasis) && (!scanResult || !scanBasis)) return "";
    const lines: string[] = [];
    if (explainResult?.tree && explainBasis) {
      lines.push(`逐叶判读的实算口径：${basisDescription(explainBasis)}${explainStale ? "（当前输入已更改）" : ""}`);
      lines.push(...explainLines(explainResult.tree, registry));
    } else lines.push(notFetchedLine("逐叶判读", "本次未执行"));
    if (scanResult && scanBasis) {
      lines.push(`区间扫描的实算口径：${basisDescription(scanBasis)}${scanStale ? "（当前输入已更改）" : ""}`);
      lines.push(`区间扫描：${(scanResult.intervals || []).length} 个时间窗；实算时刻 ${scanResult.stats?.evalPoints ?? "—"} 个${scanResult.truncated ? "（已达上限截断）" : ""}`);
      for (const row of (scanResult.minuteRows || []).slice(0, 20)) lines.push(`· ${row.start} — ${row.end}；候选时刻 ${row.pick}`);
      if ((scanResult.minuteRows || []).length > 20) lines.push(`…共 ${(scanResult.minuteRows || []).length} 行（仅列前 20）`);
    } else lines.push(notFetchedLine("区间扫描", "本次未执行"));
    return lines.join("\n");
  }, [explainResult, explainBasis, scanResult, scanBasis, explainStale, scanStale], undefined, true, !props.compact);

  const gates = (): string => {
    if (!ctx) return "未取数：缺 dateStr/timeStr 参数（需提供 dateStr/timeStr 参数）。";
    if (!coordsOk) return "未取数：七政判定需实测经纬度（面板输入或宿主 chart.params），缺则不以近似值顶替。";
    if (!outcome.ok) return `条件编译不通过：${outcome.error}`;
    if (su28Mode !== 2 && su28Mode !== 3) return "当前宿度制暂不能用于找局，请选择回归今宿或开禧古制。";
    if (zoneOffsetMinutes(ctx.zone) === null) return "时区格式须为 ±HH:MM（固定偏移口径）。";
    return "";
  };

  const freezeBasis = (): FrozenBasis => ({
    dateStr: ctx!.dateStr, timeStr: ctx!.timeStr, zone: ctx!.zone,
    latitude: lat!, longitude: lon!, su28Mode, nodeType, lilithType,
    ...(latStr === chartLat && lonStr === chartLon && (props.chart?.params?.cityName || props.chart?.params?.place)
      ? { pos: String(props.chart.params.cityName || props.chart.params.place) } : {}),
    enabledLeaves: outcome.ok ? outcome.enabledLeaves : 0,
  });

  const runExplain = async () => {
    setError("");
    const gate = gates();
    if (gate) { setError(gate); return; }
    const minutes = zoneOffsetMinutes(ctx!.zone)!;
    const jd = jdOfLocal(ctx!.dateStr, ctx!.timeStr, minutes);
    if (jd === null) { setError("未取数：时刻无法换算为儒略日（1900–2100 年，±HH:MM 时区）。"); return; }
    const basis = freezeBasis();
    const stamp = basisKeyOf();
    const ticket = ++requestSequence.current;
    setBusy(true);
    try {
      const response: any = await invokeUniversalBackendRpc("qizheng/election/explain-at", {
        jd, gpsLat: lat, gpsLon: lon, zone: ctx!.zone, su28Mode, nodeType, lilithType, conditions: outcome.compiled,
      });
      if (ticket !== requestSequence.current) return;
      if (response?.ResultCode !== 0 || response.completeQizhengElectionScanAvailable !== false || !response.Result?.tree) {
        throw new Error("原生逐叶判读返回错误或缺少范围声明");
      }
      setExplainResult(response.Result);
      setExplainBasis(basis);
      setExplainStamp(stamp);
    } catch (e) {
      if (ticket !== requestSequence.current) return;
      setExplainResult(null);
      setExplainBasis(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (ticket === requestSequence.current) setBusy(false);
    }
  };

  const runScan = async () => {
    setError("");
    const gate = gates();
    if (gate) { setError(gate); return; }
    if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(endDate) || !/^\d{1,2}:\d{2}(:\d{2})?$/.test(endTime)) {
      setError("未取数：请填写扫描结束日期与时刻（区间扫描为按需实算）。");
      return;
    }
    const minutes = zoneOffsetMinutes(ctx!.zone)!;
    const startJd = jdOfLocal(ctx!.dateStr, ctx!.timeStr, minutes);
    const endJd = jdOfLocal(endDate.replace(/^(\d{4})-(\d{1,2})-(\d{1,2})$/, (_m, y, mo, d) => `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`), endTime.length === 5 ? `${endTime}:00` : endTime, minutes);
    if (startJd === null || endJd === null || endJd <= startJd) {
      setError("未取数：起止时刻无效（结束须晚于开始）。");
      return;
    }
    if (endJd - startJd > 93) {
      setError("区间扫描上限 93 天（单请求上限），请缩小范围。");
      return;
    }
    const basis = freezeBasis();
    const stamp = scanKeyOf();
    const ticket = ++requestSequence.current;
    setAdoptMsg(null);
    setBusy(true);
    try {
      const response: any = await invokeUniversalBackendRpc("qizheng/election/scan-partial", {
        startJd, endJd, gpsLat: lat, gpsLon: lon, zone: ctx!.zone, su28Mode, nodeType, lilithType, conditions: outcome.compiled,
      });
      if (ticket !== requestSequence.current) return;
      if (response?.ResultCode !== 0 || response.completeQizhengElectionScanAvailable !== false || !Array.isArray(response.Result?.intervals)) {
        throw new Error("原生区间扫描返回错误或缺少范围声明");
      }
      setScanResult(response.Result);
      setScanBasis(basis);
      setScanStamp(stamp);
    } catch (e) {
      if (ticket !== requestSequence.current) return;
      setScanResult(null);
      setScanBasis(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (ticket === requestSequence.current) setBusy(false);
    }
  };

  /** 采用扫描行：只写回冻结/实算时的时刻与经纬度，不重算扫描、不搬运判读结果。 */
  const adoptScanRow = (row: any) => {
    if ((!props.onAdoptMoment && !props.onPickSearch) || !scanBasis) return;
    const moment = String(row?.pick || row?.start || "");
    const parsed = zeriPreviewTime(moment);
    if (!parsed) {
      setAdoptMsg({ ok: false, text: `该行候选时刻「${moment || "空"}」无法解析，未写回宿主。` });
      return;
    }
    const payload: ZeriAdoptPayload = {
      moment,
      dateStr: parsed.dateStr,
      timeStr: parsed.timeStr,
      zone: scanBasis.zone,
      latitude: scanBasis.latitude,
      longitude: scanBasis.longitude,
      ...(scanBasis.pos ? { pos: scanBasis.pos } : {}),
    };
    try {
      if (props.onPickSearch) props.onPickSearch(payload, { su28Mode: scanBasis.su28Mode, nodeType: scanBasis.nodeType, lilithType: scanBasis.lilithType });
      else props.onAdoptMoment?.(payload);
      setAdoptMsg({
        ok: true,
        text: `已写回宿主：${payload.dateStr} ${payload.timeStr}（时区 ${payload.zone}）。扫描结果未重算；宿主按该时刻标准链路重开。`,
      });
    } catch (e: any) {
      setAdoptMsg({ ok: false, text: `写回宿主失败：${(e && e.message) || e}` });
    }
  };

  const gateText = gates();
  const canRun = !gateText;

  return (
    <div style={{ padding: 12 }}>
      <ZeriSection title={props.compact ? "七政择日" : "七政择日（原生 Swiss 星历）"} hint={props.compact ? "设置地点和盘法后搜索时段。" : "判定=astropy qizheng_election_scan 同源判定表（guolao_const↔guolaoData）；本机经 qizheng/election/* 端点真算"}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8, alignItems: "center" }}>
          <span style={{ fontSize: 11, color: ZERI_C.dim }}>纬度</span>
          <XQInput
            aria-label="七政纬度"
            type="number"
            value={latStr}
            onChange={(e) => setLatStr(e.target.value)}
            style={inputStyle}
          />
          <span style={{ fontSize: 11, color: ZERI_C.dim }}>经度</span>
          <XQInput
            aria-label="七政经度"
            type="number"
            value={lonStr}
            onChange={(e) => setLonStr(e.target.value)}
            style={inputStyle}
          />
          <ZeriSelect
            label="七政宿度制"
            value={su28Mode}
            options={[...(su28Mode !== 2 && su28Mode !== 3 ? [{ value: su28Mode, label: "当前宿制暂不支持" }] : []), { value: 2, label: "宿制·回归今宿" }, { value: 3, label: "宿制·开禧古制" }]}
            onChange={(v) => setSu28Mode(Number(v))}
            width={150}
          />
          <ZeriSelect label="七政罗计取法" value={nodeType} options={[{ value: "mean", label: "平交点" }, { value: "true", label: "真交点" }]} onChange={value => setNodeType(String(value))} width={120} />
          <ZeriSelect label="七政月孛取法" value={lilithType} options={[{ value: "mean", label: "平远地点" }, { value: "true", label: "真远地点" }]} onChange={value => setLilithType(String(value))} width={120} />
        </div>
        <ZeriKV label="时刻" value={ctx ? `${ctx.dateStr} ${ctx.timeStr}（${ctx.zone}）` : "未取数（缺 dateStr/timeStr）"} />
        <ZeriKV label="地点" value={coordsOk ? `经度 ${lonStr}　纬度 ${latStr}` : "未取数（缺实测经纬度）"} />
        {su28Mode !== 2 && su28Mode !== 3 && <ResultFeedback  status={<>当前宿度制暂不能用于找局，请选择回归今宿或开禧古制。</>} />}
        {props.chart && !props.compact ? (
          <div style={{ marginTop: 4, fontSize: 11, color: ZERI_C.dim }}>
            宿主盘对象本分册不消费：显示盘=内嵌七政主页（GuoLaoChartMain）完整盘面；本分册为判定/扫描面（原生 qizheng/election/* 实值），不重复展示盘面正文。
          </div>
        ) : null}
        {error ? <div role="alert" style={{ marginTop: 6, fontSize: 12, color: ZERI_C.danger }}>{error}</div> : null}
      </ZeriSection>

      <ZeriSection title="单时刻逐叶判读（explain-at）" hint="explain_at 同形：60s 窗内判定 + 逐叶「设定 vs 实际」">
        {!ctx ? (
          <ZeriNotFetched label="逐叶判读" reason="缺 dateStr/timeStr 参数（需提供 dateStr/timeStr 参数）" />
        ) : (
          <>
            {!coordsOk ? (
              <ZeriNotFetched label="逐叶判读" reason="需实测经纬度（面板输入或宿主 chart.params），缺则不以近似结果顶替" />
            ) : null}
            <Button disabled={busy || !canRun} onClick={() => { void runExplain(); }} variant="outline" type="button">
              {busy ? "实算中…" : "逐叶判读"}
            </Button>
            {explainResult?.tree ? (
              <div style={{ marginTop: 8 }}>
                {explainStale ? (
                  <div style={{ fontSize: 12, color: ZERI_C.danger, marginBottom: 4 }}>
                    条件/时间/地点已改动：下方为「上一次实算」结果，请重新点「逐叶判读」。
                  </div>
                ) : null}
                <ExplainNodeView node={explainResult.tree} registry={registry} />
                <div style={{ marginTop: 4, fontSize: 11, color: ZERI_C.dim }}>
                  实算时刻 {explainResult.stats?.evalPoints ?? "—"} · 叶数 {explainResult.stats?.leafCount ?? "—"} · 宿制 {explainResult.stats?.suMode === 3 ? "开禧古制" : "回归今宿"}
                </div>
              </div>
            ) : null}
          </>
        )}
      </ZeriSection>

      <ZeriSection title="区间扫描（scan-partial）" hint="分钟粒度命中区间 + 逐分钟行；单请求上限 93 天">
        {!ctx ? (
          <ZeriNotFetched label="区间扫描" reason="缺 dateStr/timeStr 参数（起点时刻）" />
        ) : (
          <>
            {!coordsOk ? (
              <ZeriNotFetched label="区间扫描" reason="需实测经纬度（面板输入或宿主 chart.params），缺则不以近似结果顶替" />
            ) : null}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8, alignItems: "center" }}>
              <span style={{ fontSize: 11, color: ZERI_C.dim }}>结束日期</span>
              <XQInput aria-label="七政扫描结束日期" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} style={inputStyle} />
              <span style={{ fontSize: 11, color: ZERI_C.dim }}>结束时刻</span>
              <XQInput aria-label="七政扫描结束时刻" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} style={inputStyle} />
              <Button disabled={busy || !canRun} onClick={() => { void runScan(); }} variant="outline" type="button">
                {busy ? "实算中…" : "区间扫描"}
              </Button>
            </div>
            {scanResult ? (
              <div>
                {scanStale ? (
                  <div style={{ fontSize: 12, color: ZERI_C.danger, marginBottom: 4 }}>
                    条件/时间/地点已改动：下方为「上一次实算」结果，请重新点「区间扫描」。
                  </div>
                ) : null}
                {scanBasis && <ZeriKV label="实算口径" value={basisDescription(scanBasis)} />}
                <ZeriKV
                  label="命中"
                  value={`${(scanResult.intervals || []).length} 个时间窗；实算时刻 ${scanResult.stats?.evalPoints ?? "—"} 个${scanResult.truncated ? "（已达上限截断，请缩小时间段）" : ""}`}
                />
                {adoptMsg ? (
                  <div
                    role="status"
                    style={{
                      fontSize: 12, margin: "4px 0", padding: "4px 8px", borderRadius: 6,
                      color: adoptMsg.ok ? ZERI_C.ok : ZERI_C.danger,
                      background: adoptMsg.ok ? "rgba(16,185,129,.10)" : "rgba(239,68,68,.10)",
                    }}
                  >
                    {adoptMsg.text}
                  </div>
                ) : null}
                {(scanResult.minuteRows || []).slice(0, 50).map((row: any, i: number) => (
                  <div key={i} style={{ fontSize: 12, borderBottom: `1px dashed ${ZERI_C.border}`, padding: "3px 0" }}>
                    {row.start} — {row.end}；候选时刻 {row.pick}
                    {props.onAdoptMoment || props.onPickSearch ? (
                      <Button size="sm" disabled={!scanBasis} style={{ marginLeft: 8 }} onClick={() => adoptScanRow(row)} variant="outline" type="button">
                        采用
                      </Button>
                    ) : null}
                  </div>
                ))}
                {(scanResult.minuteRows || []).length > 50 ? (
                  <div style={{ fontSize: 11, color: ZERI_C.dim, marginTop: 4 }}>共 {(scanResult.minuteRows || []).length} 行（仅列前 50）。</div>
                ) : null}
                {!(scanResult.intervals || []).length ? (
                  <div style={{ fontSize: 12, color: ZERI_C.dim }}>所选时段内没有命中窗口。</div>
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </ZeriSection>

      <ZeriSection title="择时条件" hint="落宫/落宿/庙旺/行度/伏焦/昼夜/命宫/会照/化曜 · 条件注册表（编译直发原生 conditions）">
        <ConditionBuilder registry={registry} tree={tree} onChange={(next: ZeriUiNode) => setTree(next)} />
      </ZeriSection>
    </div>
  );
}

// ── 原生说明树渲染（原版工作台「详情▼」同形：分组门 + 逐叶设定/实际） ──
const GATE_CN: Record<string, string> = { all: "且(全部满足)", any: "或(任一满足)", xor: "异或(奇数满足)", not: "非(取反)" };

function PassTag({ pass }: { pass: boolean }) {
  return <span style={{ fontWeight: 700, color: pass ? ZERI_C.ok : ZERI_C.danger }}>{pass ? "命中" : "未命中"}</span>;
}

function ExplainNodeView({ node, registry, depth = 0 }: { node: any; registry: ZeriConditionRegistry; depth?: number }) {
  if (!node) return null;
  if (node.kind === "group") {
    return (
      <div style={{ paddingLeft: depth ? 12 : 0, borderLeft: depth ? `2px solid ${ZERI_C.border}` : "none", marginTop: 4 }}>
        <div style={{ fontSize: 12, color: ZERI_C.dim }}>
          {GATE_CN[node.op] || node.op} <PassTag pass={!!node.pass} />
        </div>
        {(node.children || []).map((child: any, i: number) => (
          <ExplainNodeView key={i} node={child} registry={registry} depth={depth + 1} />
        ))}
      </div>
    );
  }
  const label = registry?.types?.[node.type]?.label || node.type;
  return (
    <div style={{ marginLeft: depth ? 12 : 0, fontSize: 12, padding: "4px 0", borderBottom: `1px dashed ${ZERI_C.border}` }}>
      <div>
        设定：{label}　实际：{node.actual || "—"} <PassTag pass={!!node.pass} />
      </div>
    </div>
  );
}

function explainLines(node: any, registry: any, depth = 0, index = 0, out: string[] = []): string[] {
  const indent = "  ".repeat(depth);
  if (!node) return out;
  if (node.kind === "group") {
    out.push(`${indent}${GATE_CN[node.op] || node.op}：${node.pass ? "命中" : "未命中"}`);
    (node.children || []).forEach((child: any, i: number) => explainLines(child, registry, depth + 1, i, out));
    return out;
  }
  const label = registry?.types?.[node.type]?.label || node.type;
  out.push(`${indent}${label}：${node.pass ? "命中" : "未命中"}（实际 ${node.actual || "—"}）`);
  return out;
}

// ── 输入换算（与原版工作台/prior 面板同律：±HH:MM 固定偏移 → 儒略日） ──
const inputStyle = {
  background: ZERI_C.control, color: ZERI_C.text, border: `1px solid ${ZERI_C.border}`,
  borderRadius: 6, fontSize: 12, padding: "3px 6px", width: 130,
} as const;

function coordFromChart(chart: any, which: "lat" | "lon"): string {
  const p = (chart && (chart.params || (chart.result && chart.result.params))) || {};
  const v = which === "lat" ? (p.latitude ?? p.lat ?? p.gpsLat) : (p.longitude ?? p.lon ?? p.gpsLon);
  return v === undefined || v === null || v === "" ? "" : String(v);
}

export function zoneOffsetMinutes(zone: string): number | null {
  const text = `${zone || ""}`.trim();
  const m = /^([+-])(\d{1,2}):(\d{2})$/.exec(text);
  if (m) {
    const minutes = Number(m[2]) * 60 + Number(m[3]);
    return minutes <= 14 * 60 && Number(m[3]) < 60 ? (m[1] === "-" ? -minutes : minutes) : null;
  }
  const n = Number(text);
  return Number.isFinite(n) && Math.abs(n) <= 14 ? Math.round(n * 60) : null;
}

export function jdOfLocal(dateStr: string, timeStr: string, minutes: number): number | null {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const tm = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(timeStr);
  if (!dm || !tm) return null;
  const [y, mo, d] = [Number(dm[1]), Number(dm[2]), Number(dm[3])];
  const [h, mi] = [Number(tm[1]), Number(tm[2])];
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const ms = Date.UTC(y, mo - 1, d, h, mi, 0) - minutes * 60000;
  const test = new Date(ms + minutes * 60000);
  if (test.getUTCFullYear() !== y || test.getUTCMonth() !== mo - 1 || test.getUTCDate() !== d) return null;
  return ms / 86400000 + 2440587.5;
}
