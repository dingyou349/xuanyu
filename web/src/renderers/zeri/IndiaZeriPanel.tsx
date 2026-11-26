import { Table as SharedTable } from "@/components/ui/table";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useMemo, useState } from "react";
import { publicApi } from "../../api";
import {VedicSouthChart} from "../vedic/VedicSouthChart";
import {VedicNorthChart} from "../vedic/VedicNorthChart";
import {VedicEastChart} from "../vedic/VedicEastChart";
import {useIndiaChartStyle,writeIndiaChartStyle} from "../vedic/indiaChartStyleStore";
import { IN_NAK27, IN_SIGNS } from "../../platform/zeri/indiaZeriConditionTypes.js";
import { DEFAULT_OBJECTS, DEFAULT_LOTS } from "../astroClassical/astroConst.js";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import { ConditionBuilder } from "./ConditionBuilder";
import { ZERI_CONDITION_REGISTRIES, type ZeriUiNode } from "./zeriRegistries";
import { ZERI_C, ZeriKV, ZeriNotFetched, ZeriSection, ZeriSelect } from "./zeriUi";
import { notFetchedLine, useZeriAiSnapshot, useZeriConditionTree, zeriDateTimeOf, type ZeriPanelProps } from "./zeriPanelBits";

/**
 * 印度择日分册（原版 IndiaZeriMain + IndiaZeriWorkbench 的移动端等价物）。
 *
 * 原版数据来源（读源确认）：显示盘=IndiaChartMain（A 类星盘链，本时刻五支/须臾）；判定与扫描=
 * 远端 astropy /indiaelectionscan（Muhurta：Panchanga 五肢/Lagna/日凶段/本命 Tara·Chandra，分钟粒度）。
 * 本机：显示盘五支/须臾=原生 Rust india/chart（india_engine::compute_india_chart → jyotish.panchanga
 * + jyotish.muhurta，与主印度页同一引擎；离线 TS 近似已被 fail-closed 拒绝）；命中时段扫描=
 * `horosa-india::india_election_scan`（原版 695 行逐函数移植，86 scan + 31 explain 金标），
 * 桌面走 universal_backend_rpc、网页走 /predict/native。缺 dateStr/timeStr / 缺实测经纬度 /
 * 返回结构缺 jyotish.panchanga 一律显式未取数。
 */
export function IndiaZeriPanel(props: ZeriPanelProps) {
  const registry = ZERI_CONDITION_REGISTRIES.india;
  const { tree, setTree, outcome } = useZeriConditionTree(registry);
  const [ayanamsa, setAyanamsa] = useState<string>("lahiri");
  const [nodeType, setNodeType] = useState<string>("mean");
  const [latStr, setLatStr] = useState<string>(() => coordFromChart(props.chart, "lat"));
  const [lonStr, setLonStr] = useState<string>(() => coordFromChart(props.chart, "lon"));
  const [panchanga, setPanchanga] = useState<any | null>(null);
  const [indiaChart, setIndiaChart] = useState<{result:any;ayanamsa:string} | null>(null);
  const chartStyle = useIndiaChartStyle() ?? "south";
  const [muhurta, setMuhurta] = useState<any | null>(null);
  // 本命与择日时刻是两个独立的盘；不得用择日盘月亮冒充本命。
  const [natalMoonNak, setNatalMoonNak] = useState(0);
  const [natalMoonSign, setNatalMoonSign] = useState(0);
  const [stamp, setStamp] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);
  // 命中时段扫描：原版 /indiaelectionscan/scan（分钟粒度区间）。
  const [scanStart, setScanStart] = useState<string>(() => props.dateStr || "");
  const [scanEnd, setScanEnd] = useState<string>(() => addDays(props.dateStr || "", 30));
  const [scan, setScan] = useState<any | null>(null);
  const [scanStamp, setScanStamp] = useState<{key:string;startDate:string;endDate:string;enabledLeaves:number} | null>(null);
  const [scanError, setScanError] = useState<string>("");
  const [scanBusy, setScanBusy] = useState<boolean>(false);

  const ctx = zeriDateTimeOf(props);
  const lat = latStr.trim() === "" ? null : Number(latStr);
  const lon = lonStr.trim() === "" ? null : Number(lonStr);
  const coordsOk = lat !== null && lon !== null && Number.isFinite(lat) && Number.isFinite(lon)
    && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  const canRun = !!ctx && coordsOk;
  // 结果与输入的指纹（原版 resultsStale 同律：改时刻/地点/岁差制后旧盘必须显式标「上一次实算」）
  const basisKeyOf = () => JSON.stringify({ dateStr: ctx?.dateStr, timeStr: ctx?.timeStr, zone: ctx?.zone, latStr, lonStr, ayanamsa, nodeType });
  const stale = !!panchanga && stamp !== basisKeyOf();
  const natal = {
    ...(Number.isInteger(natalMoonNak) && natalMoonNak >= 1 && natalMoonNak <= 27 ? {moonNak:natalMoonNak} : {}),
    ...(Number.isInteger(natalMoonSign) && natalMoonSign >= 1 && natalMoonSign <= 12 ? {moonSign:natalMoonSign - 1} : {}),
  };
  const scanParams = {
    startDate: scanStart, startTime: "00:00:00", endDate: scanEnd, endTime: "23:59:59",
    zone: ctx?.zone, gpsLat: lat, gpsLon: lon, ayanamsa, nodeType, conditions: outcome.compiled,
    ...(Object.keys(natal).length ? { natal } : {}),
  };
  const scanKey = JSON.stringify(scanParams);
  const scanStale = !!scan && scanStamp?.key !== scanKey;

  useZeriAiSnapshot("择日·印度", () => {
    if (!panchanga && !scan) return "";
    const basis = stamp ? JSON.parse(stamp) : null;
    const lines: string[] = [];
    if (panchanga) {
      lines.push(`实算时间：${basis?.dateStr} ${basis?.timeStr}（时区 ${basis?.zone}）`, `实算地点：经度 ${basis?.lonStr}　纬度 ${basis?.latStr}　岁差制 ${basis?.ayanamsa}`);
      if (stale) lines.push("面板时刻/地点/岁差制在实算后已改动：以下为「上一次实算」口径的数值，未按活值重算。");
      lines.push(`Tithi：${panchanga.tithi?.name || "—"}（${panchanga.tithi?.paksha || "—"} 第 ${panchanga.tithi?.index ?? "—"}）`);
      lines.push(`Vara：${panchanga.vara?.label || panchanga.vara?.name || "—"}（主曜 ${panchanga.vara?.lord?.label || panchanga.vara?.lord?.id || "—"}）`);
      lines.push(`Nakshatra：${panchanga.nakshatra?.name || "—"}（${panchanga.nakshatra?.label || ""}·pada ${panchanga.nakshatra?.pada ?? "—"}·主 ${panchanga.nakshatra?.lord || "—"}）`);
      lines.push(`Yoga：${panchanga.yoga?.name || "—"}（第 ${panchanga.yoga?.index ?? "—"}）　Karana：${panchanga.karana?.name || "—"}（第 ${panchanga.karana?.index ?? "—"}）`);
    } else {
      lines.push(notFetchedLine("五支与须臾", "尚未取得当前排盘结果"));
    }
    if (panchanga && muhurta) {
      const bm = muhurta.birthMuhurta;
      lines.push(`时刻所在须臾：${bm ? `${bm.index}.${bm.name}（${bm.nameEn || ""}·${bm.period === "night" ? "夜" : "昼"}·${bm.nature || ""}）` : "—"}`);
      if (muhurta.panchaka) {
        lines.push(`Panchaka：${muhurta.panchaka.typeLabel || "—"}（余 ${muhurta.panchaka.remainder ?? "—"}）`);
      }
      if (muhurta.abhijit) {
        lines.push(`Abhijit：${muhurta.abhijit.auspicious ? "通用吉" : "非通用吉"}（第 ${muhurta.abhijit.muhurtaIndex ?? "—"} 昼须臾）`);
      }
      if (muhurta.sunrise) {
        lines.push(`日出/日落：${muhurta.sunrise || "—"} / ${muhurta.sunset || "—"}`);
      }
    } else if (panchanga) {
      lines.push(notFetchedLine("须臾（muhurta）", "原生返回结构不含 jyotish.muhurta"));
    }
    if (scan) {
      const intervals = Array.isArray(scan.intervals) ? scan.intervals : [];
      lines.push(`命中时段扫描：${intervals.length} 段（${scanStamp?.startDate} → ${scanStamp?.endDate}${scan.truncated ? "，已截断" : ""}${scanStale ? "，参数已改动，以下为上一次扫描" : ""}）`);
      if (scanStamp) {
        const scanned = JSON.parse(scanStamp.key);
        lines.push(`扫描口径：时区 ${scanned.zone}，经纬 ${scanned.gpsLon}/${scanned.gpsLat}，岁差 ${scanned.ayanamsa}，交点 ${scanned.nodeType}，启用 ${scanStamp.enabledLeaves} 条条件；本命月宿 ${scanned.natal?.moonNak ?? "未设"}，月座 ${scanned.natal?.moonSign === undefined ? "未设" : IN_SIGNS[scanned.natal.moonSign]}`);
      }
      for (const row of intervals.slice(0, 8)) {
        lines.push(`  ${row.start} → ${row.end}（取 ${row.pick}）`);
      }
    } else {
      lines.push(notFetchedLine("命中时段扫描", scanError || "尚未运行 /indiaelectionscan/scan"));
    }
    lines.push(outcome.ok ? `当前择时条件（已编译）：${outcome.enabledLeaves} 条启用` : `当前择时条件：编译不通过——${outcome.error}`);
    return lines.join("\n");
  }, [ctx?.dateStr, ctx?.timeStr, ctx?.zone, latStr, lonStr, ayanamsa, nodeType, stamp, panchanga, muhurta, stale, outcome.ok, outcome.error, outcome.enabledLeaves, scan, scanStamp, scanStale, scanError]);

  const runChart = async () => {
    setError("");
    if (!ctx) { setError("未取数：缺 dateStr/timeStr 参数（需提供 dateStr/timeStr 参数）。"); return; }
    if (!coordsOk) { setError("未取数：印度择日须实测经纬度（日出界/上升/昼段切分依赖地点），缺则不以近似值顶替。"); return; }
    setBusy(true);
    try {
      const data: any = await publicApi("/charts/calculate", "POST", {
        kind: "india",
        name: "印度择日",
        params: {
          date: ctx.dateStr,
          time: ctx.timeStr,
          zone: ctx.zone,
          latitude: lat,
          longitude: lon,
          lat,
          lon,
          ad: 1,
          gender: 1,
          indiaAyanamsa: ayanamsa,
          indiaNodeType: nodeType,
          nodeType,
        },
      });
      const r = data && data.result ? data.result : data;
      const pan = r && r.jyotish && typeof r.jyotish.panchanga === "object" ? r.jyotish.panchanga : null;
      if (!pan) {
        setPanchanga(null);
        setMuhurta(null);
        setIndiaChart(null);
        setError("未取数：原生返回结构不含 jyotish.panchanga（不以示例值顶替）。");
        return;
      }
      setPanchanga(pan);
      const objects = r?.chart?.objects;
      const validObjects = Array.isArray(objects)
        ? objects.filter((item: any) => typeof item?.id === "string" && Number.isFinite(item.lon)) : [];
      const hasPosition = (ids: string[]) => validObjects.some((item: any) => ids.includes(item.id));
      const validChart = hasPosition(["Sun"]) && hasPosition(["Moon"]) && hasPosition(["Asc", "Ascendant", "ASC"]);
      setIndiaChart(validChart
        ? {result:{...r,chart:{...r.chart,objects:validObjects.filter((item: any)=>INDIA_DEFAULT_DISPLAY.has(item.id))},
          lots:Array.isArray(r.lots) ? r.lots.filter((item: any)=>(INDIA_DEFAULT_DISPLAY.has(item?.id) || INDIA_DEFAULT_LOTS.has(item?.id)) && Number.isFinite(item?.lon)) : []},ayanamsa} : null);
      setMuhurta(r.jyotish.muhurta && typeof r.jyotish.muhurta === "object" ? r.jyotish.muhurta : null);
      setStamp(basisKeyOf());
    } catch (e) {
      setPanchanga(null);
      setMuhurta(null);
      setIndiaChart(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const runScan = async () => {
    setScanError("");
    if (!ctx) { setScanError("未取数：缺 dateStr/timeStr 参数。"); return; }
    if (!coordsOk) { setScanError("未取数：扫描须实测经纬度（日出界/上升/昼段切分依赖地点）。"); return; }
    if (!outcome.ok) { setScanError(`择时条件编译不通过：${outcome.error}`); return; }
    if (!scanStart || !scanEnd) { setScanError("请填写扫描起止日期。"); return; }
    if (scanEnd < scanStart) { setScanError("结束日期必须不早于开始日期。"); return; }
    setScanBusy(true);
    try {
      const response: any = await invokeUniversalBackendRpc("indiaelectionscan/scan", scanParams);
      if (response?.ResultCode !== 0) {
        const payload = response?.Result;
        const detail = payload?.detail ? `${payload.err || "scan"}: ${payload.detail}` : payload?.err;
        throw new Error(String(detail || "印度择日扫描失败"));
      }
      const result = response?.Result;
      if (!result || !Array.isArray(result.intervals)) {
        throw new Error("印度择日扫描未返回 intervals（不以示例时段顶替）");
      }
      setScan(result);
      setScanStamp({key:scanKey,startDate:scanStart,endDate:scanEnd,enabledLeaves:outcome.enabledLeaves});
    } catch (e) {
      setScan(null);
      setScanStamp(null);
      setScanError(e instanceof Error ? e.message : String(e));
    } finally {
      setScanBusy(false);
    }
  };

  const scanIntervals = useMemo(
    () => (scan && Array.isArray(scan.intervals) ? scan.intervals : []),
    [scan],
  );

  return (
    <div style={{ padding: 12 }}>
      <ZeriSection title="印度择日（原生 Rust Jyotish）" hint="显示盘=india/chart（五支/须臾）；判定扫描=indiaelectionscan 原生实现">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8, alignItems: "center" }}>
          <span style={{ fontSize: 11, color: ZERI_C.dim }}>纬度</span>
          <ShadcnInput unstyled aria-label="印度纬度" type="number" value={latStr} onChange={(e) => setLatStr(e.target.value)} style={inputStyle} />
          <span style={{ fontSize: 11, color: ZERI_C.dim }}>经度</span>
          <ShadcnInput unstyled aria-label="印度经度" type="number" value={lonStr} onChange={(e) => setLonStr(e.target.value)} style={inputStyle} />
          <ZeriSelect
            label="印度岁差制"
            value={ayanamsa}
            options={[
              { value: "lahiri", label: "岁差制·Lahiri" },
              { value: "raman", label: "岁差制·Raman" },
              { value: "krishnamurti", label: "岁差制·KP" },
            ]}
            onChange={(v) => setAyanamsa(String(v))}
            width={148}
          />
          <ZeriSelect
            label="印度交点"
            value={nodeType}
            options={[{ value: "mean", label: "罗计·平交点" }, { value: "true", label: "罗计·真交点" }]}
            onChange={(v) => setNodeType(String(v))}
            width={132}
          />
        </div>
        <ZeriKV label="时刻" value={ctx ? `${ctx.dateStr} ${ctx.timeStr}（${ctx.zone}）` : "未取数（缺 dateStr/timeStr）"} />
        <ZeriKV label="地点" value={coordsOk ? `经度 ${lonStr}　纬度 ${latStr}` : "未取数（缺实测经纬度）"} />
        <div style={{ marginTop: 4, fontSize: 11, color: ZERI_C.dim }}>
          原生 Rust india/chart 与主印度页同一引擎（22 份基准样本）；离线 TS 近似已被 fail-closed 拒绝。
        </div>
        {error ? <div role="alert" style={{ marginTop: 6, fontSize: 12, color: ZERI_C.danger }}>{error}</div> : null}
      </ZeriSection>

      <ZeriSection title="印度择日星盘">
        <ZeriSelect label="印度择日盘式" value={chartStyle} options={[
          {value:"south",label:"南印"}, {value:"north",label:"北印"}, {value:"east",label:"东印"},
        ]} onChange={writeIndiaChartStyle} />
        {indiaChart && stale ? <div role="status" style={{marginTop:6,color:ZERI_C.danger}}>时刻、地点或口径已改动，星盘显示上一次实算结果。</div> : null}
        {indiaChart ? (
          <div aria-label="印度择日星盘" style={{width:"min(100%, 600px)",aspectRatio:"1 / 1",margin:"8px auto 0"}}>
            {chartStyle === "north" ? <VedicNorthChart chartObj={indiaChart.result} label="择日盘" ayanamsaLabel={indiaChart.ayanamsa} />
              : chartStyle === "east" ? <VedicEastChart chartObj={indiaChart.result} label="择日盘" ayanamsaLabel={indiaChart.ayanamsa} />
              : <VedicSouthChart chartObj={indiaChart.result} label="择日盘" ayanamsaLabel={indiaChart.ayanamsa} />}
          </div>
        ) : <ZeriNotFetched label="星盘" reason={panchanga ? "星位缺太阳、月亮或上升点，无法绘制宫位" : "按时刻排盘后显示服务端返回的星位"} />}
      </ZeriSection>

      <ZeriSection title="本时刻五支与须臾（原生）" hint="panchanga tithi/vara/nakshatra/yoga/karana + muhurta 须臾/Abhijit/Panchaka">
        {!ctx ? (
          <ZeriNotFetched label="五支与须臾" reason="缺 dateStr/timeStr 参数（需提供 dateStr/timeStr 参数）" />
        ) : (
          <>
            {!coordsOk ? (
              <ZeriNotFetched label="五支与须臾" reason="需实测经纬度（面板输入或宿主 chart.params），缺则不以近似值顶替" />
            ) : null}
            <ShadcnButton unstyled type="button" disabled={busy || !canRun} onClick={() => { void runChart(); }}>
              {busy ? "排盘中…" : "按时刻排盘（原生 india/chart）"}
            </ShadcnButton>
            {panchanga ? (
              <div style={{ marginTop: 8 }}>
                {stale ? (
                  <div style={{ fontSize: 12, color: ZERI_C.danger, marginBottom: 4 }}>
                    时刻/地点/岁差制已改动：下方为「上一次实算」结果，请重新点「按时刻排盘」。
                  </div>
                ) : null}
                <ZeriKV
                  label="Tithi"
                  value={`${panchanga.tithi?.name || "—"}（${panchanga.tithi?.paksha || "—"} 第 ${panchanga.tithi?.index ?? "—"}）`}
                />
                <ZeriKV
                  label="Vara"
                  value={`${panchanga.vara?.label || panchanga.vara?.name || "—"}（${panchanga.vara?.name || "—"}·主曜 ${panchanga.vara?.lord?.label || panchanga.vara?.lord?.id || "—"}）`}
                />
                <ZeriKV
                  label="Nakshatra"
                  value={`${panchanga.nakshatra?.name || "—"}（${panchanga.nakshatra?.label || ""}·pada ${panchanga.nakshatra?.pada ?? "—"}·主 ${panchanga.nakshatra?.lord || "—"}）`}
                />
                <ZeriKV label="Yoga" value={`${panchanga.yoga?.name || "—"}（第 ${panchanga.yoga?.index ?? "—"}）`} />
                <ZeriKV label="Karana" value={`${panchanga.karana?.name || "—"}（第 ${panchanga.karana?.index ?? "—"}）`} />
                {muhurta?.birthMuhurta ? (
                  <ZeriKV
                    label="时刻所在须臾"
                    value={`${muhurta.birthMuhurta.index}.${muhurta.birthMuhurta.name}（${muhurta.birthMuhurta.nameEn || ""}·${muhurta.birthMuhurta.period === "night" ? "夜" : "昼"}·${muhurta.birthMuhurta.nature || ""}）`}
                  />
                ) : (
                  <ZeriNotFetched label="须臾" reason="原生返回结构不含 jyotish.muhurta.birthMuhurta" />
                )}
                {muhurta?.sunrise ? <ZeriKV label="日出/日落" value={`${muhurta.sunrise || "—"} / ${muhurta.sunset || "—"}`} /> : null}
                {muhurta?.panchaka ? (
                  <ZeriKV
                    label="Panchaka"
                    value={`余 ${muhurta.panchaka.remainder ?? "—"}·${muhurta.panchaka.typeLabel || "—"}（${muhurta.panchaka.note || ""}）`}
                  />
                ) : null}
                {muhurta?.abhijit ? (
                  <ZeriKV
                    label="Abhijit"
                    value={`第 ${muhurta.abhijit.muhurtaIndex ?? "—"} 昼须臾·${muhurta.abhijit.auspicious ? "通用吉" : "非通用吉"}（${muhurta.abhijit.note || ""}）`}
                  />
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </ZeriSection>

      <ZeriSection title="择时条件" hint="五肢/上升/曜位/日段/本命（Tara·Chandra）· 条件注册表（编译为后端扫描 conditions）">
        <ConditionBuilder registry={registry} tree={tree} onChange={(next: ZeriUiNode) => setTree(next)} />
      </ZeriSection>

      <ZeriSection title="命中时段扫描" hint="原生 /indiaelectionscan（分钟粒度，Muhurta）">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 6 }}>
          <span style={{ fontSize: 11, color: ZERI_C.dim }}>起</span>
          <ShadcnInput unstyled aria-label="印度扫描开始日期" type="date" value={scanStart} onChange={(e) => setScanStart(e.target.value)} style={inputStyle} />
          <span style={{ fontSize: 11, color: ZERI_C.dim }}>止</span>
          <ShadcnInput unstyled aria-label="印度扫描结束日期" type="date" value={scanEnd} onChange={(e) => setScanEnd(e.target.value)} style={inputStyle} />
          <ShadcnButton unstyled type="button" disabled={scanBusy || !canRun || !outcome.ok} onClick={() => { void runScan(); }}>
            {scanBusy ? "扫描中…" : "扫描命中时段（原生 Muhurta）"}
          </ShadcnButton>
        </div>
        <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
          <span style={{fontSize:11,color:ZERI_C.dim}}>本命月宿</span>
          <ZeriSelect label="本命月宿" value={natalMoonNak} options={[
            {value:0,label:"本命月宿·未设"}, ...IN_NAK27.map((name:string,index:number)=>({value:index+1,label:`${index+1}.${name}`})),
          ]} onChange={(value)=>setNatalMoonNak(Number(value))} width={160} />
          <span style={{fontSize:11,color:ZERI_C.dim}}>本命月座</span>
          <ZeriSelect label="本命月座" value={natalMoonSign} options={[
            {value:0,label:"本命月座·未设"}, ...IN_SIGNS.map((name:string,index:number)=>({value:index+1,label:name})),
          ]} onChange={(value)=>setNatalMoonSign(Number(value))} width={130} />
        </div>
        <div style={{marginTop:4,fontSize:11,color:ZERI_C.dim}}>本命月宿和月座请按本命盘选择；择日盘不会自动作为本命。未设的本命条件不命中。</div>
        {scanError ? <div role="alert" style={{ marginTop: 6, fontSize: 12, color: ZERI_C.danger }}>{scanError}</div> : null}
        {scan ? (
          <div style={{ marginTop: 6 }}>
            {scanStale ? <div role="status" style={{color:ZERI_C.danger}}>扫描参数已改动，以下为上一次扫描结果。</div> : null}
            <ZeriKV
              label="结果"
              value={`${scanIntervals.length} 段${scan.truncated ? "（已截断）" : ""}　评估点 ${scan.stats?.evalPoints ?? "—"}　岁差制 ${scan.stats?.ayanamsa || "—"}`}
            />
            {scanIntervals.length ? (
              
                <SharedTable density="compact" containerProps={{"style":{ marginTop: 4, maxHeight: 220, overflow: "auto", border: `1px solid ${ZERI_C.border}`, borderRadius: 6 }}} style={{width: "100%"}}>
                  <thead>
                    <tr style={{ color: ZERI_C.dim, textAlign: "left" }}>
                      <th style={cellStyle}>开始</th>
                      <th style={cellStyle}>结束</th>
                      <th style={cellStyle}>取用</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scanIntervals.slice(0, 100).map((row: any, index: number) => (
                      <tr key={`${row.start}-${row.end}-${index}`}>
                        <td style={cellStyle}>{row.start || "—"}</td>
                        <td style={cellStyle}>{row.end || "—"}</td>
                        <td style={cellStyle}>{row.pick || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </SharedTable>
              
            ) : (
              <div style={{ marginTop: 4, fontSize: 12, color: ZERI_C.dim }}>该区间内无满足全部启用条件的时段。</div>
            )}
          </div>
        ) : null}
        <div style={{ marginTop: 4, fontSize: 11, color: ZERI_C.dim }}>
          条件树在此面板内先行编译（条件注册表同源）；扫描由 horosa-india 引擎按分钟栅格真算，
          单次上限 93 天。本命 Tara/Chandra Bala 使用上方单独选择的本命月宿/月座。
        </div>
      </ZeriSection>
    </div>
  );
}

// 与上游嵌入式 IndiaChartMain 的默认显示集一致；上升别名兼容旧数据。
const INDIA_DEFAULT_DISPLAY = new Set<string>([...DEFAULT_OBJECTS,"Ascendant","ASC"]);
const INDIA_DEFAULT_LOTS = new Set<string>(DEFAULT_LOTS);

// ── 输入换算（与七政面板同律） ──
const cellStyle = {
  padding: "4px 6px",
  borderTop: `1px solid ${ZERI_C.border}`,
  whiteSpace: "nowrap",
} as const;

function addDays(dateStr: string, days: number): string {
  const match = /^(\d{1,4})-(\d{1,2})-(\d{1,2})$/.exec(String(dateStr || "").trim());
  if (!match) return "";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (!Number.isFinite(date.getTime())) return "";
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const inputStyle = {
  background: ZERI_C.control, color: ZERI_C.text, border: `1px solid ${ZERI_C.border}`,
  borderRadius: 6, fontSize: 12, padding: "3px 6px", width: 130,
} as const;

function coordFromChart(chart: any, which: "lat" | "lon"): string {
  const p = (chart && (chart.params || (chart.result && chart.result.params))) || {};
  const v = which === "lat" ? (p.latitude ?? p.lat ?? p.gpsLat) : (p.longitude ?? p.lon ?? p.gpsLon);
  return v === undefined || v === null || v === "" ? "" : String(v);
}
