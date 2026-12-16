import { Table as SharedTable } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { useMemo, useState } from "react";
import { publicApi } from "../../api";
import { TextInput } from "../../components/shared";
import { VedicSouthChart } from "../vedic/VedicSouthChart";
import { VedicNorthChart } from "../vedic/VedicNorthChart";
import { VedicEastChart } from "../vedic/VedicEastChart";
import { useIndiaChartStyle, writeIndiaChartStyle } from "../vedic/vedicChartStyleStore";
import { IN_NAK27, IN_SIGNS } from "../../platform/zeri/indiaZeriConditionTypes.js";
import { DEFAULT_OBJECTS, DEFAULT_LOTS } from "../astroClassical/astroConst.js";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import { ConditionBuilder } from "./ConditionBuilder";
import { ZERI_CONDITION_REGISTRIES, type ZeriUiNode } from "./zeriRegistries";
import { ZeriKV, ZeriNotFetched, ZeriSection, ZeriSelect } from "./zeriUi";
import { coordFromChart, notFetchedLine, useZeriAiSnapshot, useZeriConditionTree, zeriDateTimeOf, type ZeriPanelProps } from "./zeriPanelBits";
import {
  asZeriRecord, isZeriRecord,
  type ZeriIndiaCelestialItem, type ZeriIndiaMuhurta, type ZeriIndiaPanchanga,
  type ZeriIndiaScanInterval, type ZeriIndiaScanResult, type ZeriRecord, type ZeriUniversalRpcResponse,
} from "./zeriTypes";

/**
 * 印度择日分册（原版 IndiaZeriMain + IndiaZeriWorkbench 的移动端等价物）。
 *
 * 原版数据来源（读源确认）：显示盘=IndiaChartMain（A 类星盘链，本时刻五支/须臾）；判定与扫描=
 * 远端 astropy /indiaelectionscan（Muhurta：Panchanga 五肢/Lagna/日凶段/本命 Tara·Chandra，分钟粒度）。
 * 本机：显示盘五支/须臾=原生 Rust india/chart（india_engine::compute_india_chart → jyotish.panchanga
 * + jyotish.muhurta，与主印度页同一引擎；离线 TS 近似已被 fail-closed 拒绝）；命中时段扫描=
 * `xuanyu-india::india_election_scan`（原版 695 行逐函数移植，86 scan + 31 explain 金标），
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
  const [panchanga, setPanchanga] = useState<ZeriIndiaPanchanga | null>(null);
  const [indiaChart, setIndiaChart] = useState<{ result: ZeriRecord; ayanamsa: string } | null>(null);
  const chartStyle = useIndiaChartStyle() ?? "south";
  const [muhurta, setMuhurta] = useState<ZeriIndiaMuhurta | null>(null);
  // 本命与择日时刻是两个独立的盘；不得用择日盘月亮冒充本命。
  const [natalMoonNak, setNatalMoonNak] = useState(0);
  const [natalMoonSign, setNatalMoonSign] = useState(0);
  const [stamp, setStamp] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);
  // 命中时段扫描：原版 /indiaelectionscan/scan（分钟粒度区间）。
  const [scanStart, setScanStart] = useState<string>(() => props.dateStr || "");
  const [scanEnd, setScanEnd] = useState<string>(() => addDays(props.dateStr || "", 30));
  const [scan, setScan] = useState<ZeriIndiaScanResult | null>(null);
  const [scanStamp, setScanStamp] = useState<{ key: string; startDate: string; endDate: string; enabledLeaves: number } | null>(null);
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
    ...(Number.isInteger(natalMoonNak) && natalMoonNak >= 1 && natalMoonNak <= 27 ? { moonNak: natalMoonNak } : {}),
    ...(Number.isInteger(natalMoonSign) && natalMoonSign >= 1 && natalMoonSign <= 12 ? { moonSign: natalMoonSign - 1 } : {}),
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
      lines.push(notFetchedLine("须臾", "当前盘面暂未生成须臾信息"));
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
      lines.push(notFetchedLine("命中时段扫描", scanError || "尚未执行扫描"));
    }
    lines.push(outcome.ok ? `当前择时条件（已启用）：${outcome.enabledLeaves} 条` : `当前择时条件有误：${outcome.error}`);
    return lines.join("\n");
  }, [ctx?.dateStr, ctx?.timeStr, ctx?.zone, latStr, lonStr, ayanamsa, nodeType, stamp, panchanga, muhurta, stale, outcome.ok, outcome.error, outcome.enabledLeaves, scan, scanStamp, scanStale, scanError]);

  const runChart = async () => {
    setError("");
    if (!ctx) { setError("暂无数据：请先填写日期与时刻。"); return; }
    if (!coordsOk) { setError("暂无数据：印度择日需填写经纬度（日出与上升点依赖地点）。"); return; }
    setBusy(true);
    try {
      const data = await publicApi<ZeriRecord>("/charts/calculate", "POST", {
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
      const r = asZeriRecord(data?.result) ?? asZeriRecord(data);
      const jyotish = asZeriRecord(r?.jyotish);
      const pan = asZeriRecord(jyotish?.panchanga) as ZeriIndiaPanchanga | null;
      if (!r || !pan) {
        setPanchanga(null);
        setMuhurta(null);
        setIndiaChart(null);
        setError("当前盘面暂未生成五支（Panchanga）数据，请稍后重试。");
        return;
      }
      setPanchanga(pan);
      const chartRec = asZeriRecord(r.chart);
      const validObjects = Array.isArray(chartRec?.objects)
        ? chartRec.objects.filter((item): item is ZeriIndiaCelestialItem => isZeriRecord(item) && typeof item.id === "string" && Number.isFinite(item.lon)) : [];
      const hasPosition = (ids: string[]) => validObjects.some((item) => ids.includes(item.id));
      const validChart = hasPosition(["Sun"]) && hasPosition(["Moon"]) && hasPosition(["Asc", "Ascendant", "ASC"]);
      setIndiaChart(validChart
        ? {
            result: {
              ...r,
              chart: { ...(chartRec ?? {}), objects: validObjects.filter((item) => INDIA_DEFAULT_DISPLAY.has(item.id)) },
              lots: Array.isArray(r.lots) ? r.lots.filter((item): item is ZeriIndiaCelestialItem => isZeriRecord(item) && typeof item.id === "string" && (INDIA_DEFAULT_DISPLAY.has(item.id) || INDIA_DEFAULT_LOTS.has(item.id)) && Number.isFinite(item.lon)) : [],
            },
            ayanamsa,
          }
        : null);
      setMuhurta(asZeriRecord(jyotish?.muhurta) as ZeriIndiaMuhurta | null);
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
    if (!ctx) { setScanError("暂无数据：请先填写日期与时刻。"); return; }
    if (!coordsOk) { setScanError("暂无数据：扫描需填写经纬度（日出与上升点依赖地点）。"); return; }
    if (!outcome.ok) { setScanError(`择时条件有误：${outcome.error}`); return; }
    if (!scanStart || !scanEnd) { setScanError("请填写扫描起止日期。"); return; }
    if (scanEnd < scanStart) { setScanError("结束日期必须不早于开始日期。"); return; }
    setScanBusy(true);
    try {
      const response = await invokeUniversalBackendRpc("indiaelectionscan/scan", scanParams) as ZeriUniversalRpcResponse<ZeriIndiaScanResult>;
      if (response?.ResultCode !== 0) {
        const payload = response?.Result;
        const detail = payload?.detail ? `${payload.err || "scan"}: ${payload.detail}` : payload?.err;
        throw new Error(String(detail || "印度择日扫描失败"));
      }
      const result = response?.Result;
      if (!result || !Array.isArray(result.intervals)) {
        throw new Error("印度择日扫描未返回有效时段");
      }
      setScan(result);
      setScanStamp({ key: scanKey, startDate: scanStart, endDate: scanEnd, enabledLeaves: outcome.enabledLeaves });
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
    <div className="zeri-panel-stack">
      <ZeriSection title="印度择日" hint="支持五支、须臾、上升点与本命月宿综合筛选，单次最长 93 天。">
        <div className="zeri-control-row">
          <span className="zeri-inline-label">纬度</span>
          <TextInput size="small" className="zeri-plain-input" aria-label="印度纬度" type="number" value={latStr} onChange={(e) => setLatStr(e.target.value)} />
          <span className="zeri-inline-label">经度</span>
          <TextInput size="small" className="zeri-plain-input" aria-label="印度经度" type="number" value={lonStr} onChange={(e) => setLonStr(e.target.value)} />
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
        <ZeriKV label="时刻" value={ctx ? `${ctx.dateStr} ${ctx.timeStr}（${ctx.zone}）` : "暂无数据（请填写日期与时刻）"} />
        <ZeriKV label="地点" value={coordsOk ? `经度 ${lonStr}　纬度 ${latStr}` : "暂无数据（请填写经纬度）"} />
        <div className="zeri-hint-text">
          与主印度占星盘使用同一高精度星历推算口径。
        </div>
        {error ? <div role="alert" className="zeri-alert-text">{error}</div> : null}
      </ZeriSection>

      <ZeriSection title="印度择日星盘">
        <ZeriSelect label="印度择日盘式" value={chartStyle} options={[
          { value: "south", label: "南印" }, { value: "north", label: "北印" }, { value: "east", label: "东印" },
        ]} onChange={writeIndiaChartStyle} />
        {indiaChart && stale ? <div role="status" className="zeri-status-banner is-stale">时刻、地点或口径已改动，星盘显示上一次实算结果。</div> : null}
        {indiaChart ? (
          <div aria-label="印度择日星盘" className="zeri-india-chart-stage">
            {chartStyle === "north" ? <VedicNorthChart chartObj={indiaChart.result} label="择日盘" ayanamsaLabel={indiaChart.ayanamsa} />
              : chartStyle === "east" ? <VedicEastChart chartObj={indiaChart.result} label="择日盘" ayanamsaLabel={indiaChart.ayanamsa} />
              : <VedicSouthChart chartObj={indiaChart.result} label="择日盘" ayanamsaLabel={indiaChart.ayanamsa} />}
          </div>
        ) : <ZeriNotFetched label="星盘" reason={panchanga ? "星位缺太阳、月亮或上升点，暂无法绘制宫位" : "点击下方「按时刻排盘」后显示星位"} />}
      </ZeriSection>

      <ZeriSection title="本时刻五支与须臾" hint="查看当日五支（Panchanga）与须臾（Muhurta）吉凶时段">
        {!ctx ? (
          <ZeriNotFetched label="五支与须臾" reason="请先填写日期与时刻" />
        ) : (
          <>
            {!coordsOk ? (
              <ZeriNotFetched label="五支与须臾" reason="请先填写经纬度" />
            ) : null}
            <Button size="sm" variant="outline" type="button" disabled={busy || !canRun} onClick={() => { void runChart(); }}>
              {busy ? "排盘中…" : "按时刻排盘"}
            </Button>
            {panchanga ? (
              <div className="zeri-result-block">
                {stale ? (
                  <div className="zeri-status-banner is-stale">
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
                  <ZeriNotFetched label="须臾" reason="当前盘面暂未生成出生须臾信息" />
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

      <ZeriSection title="择时条件" hint="五支、上升、曜位、日段与本命（Tara · Chandra）条件组合">
        <ConditionBuilder registry={registry} tree={tree} onChange={(next: ZeriUiNode) => setTree(next)} />
      </ZeriSection>

      <ZeriSection title="命中时段扫描" hint="按分钟粒度筛选符合条件的吉时区间">
        <div className="zeri-control-row">
          <span className="zeri-inline-label">起</span>
          <TextInput size="small" className="zeri-plain-input" aria-label="印度扫描开始日期" type="date" value={scanStart} onChange={(e) => setScanStart(e.target.value)} />
          <span className="zeri-inline-label">止</span>
          <TextInput size="small" className="zeri-plain-input" aria-label="印度扫描结束日期" type="date" value={scanEnd} onChange={(e) => setScanEnd(e.target.value)} />
          <Button size="sm" variant="outline" type="button" disabled={scanBusy || !canRun || !outcome.ok} onClick={() => { void runScan(); }}>
            {scanBusy ? "扫描中…" : "扫描命中时段"}
          </Button>
        </div>
        <div className="zeri-control-row">
          <span className="zeri-inline-label">本命月宿</span>
          <ZeriSelect label="本命月宿" value={natalMoonNak} options={[
            { value: 0, label: "本命月宿·未设" }, ...IN_NAK27.map((name: string, index: number) => ({ value: index + 1, label: `${index + 1}.${name}` })),
          ]} onChange={(value) => setNatalMoonNak(Number(value))} width={160} />
          <span className="zeri-inline-label">本命月座</span>
          <ZeriSelect label="本命月座" value={natalMoonSign} options={[
            { value: 0, label: "本命月座·未设" }, ...IN_SIGNS.map((name: string, index: number) => ({ value: index + 1, label: name })),
          ]} onChange={(value) => setNatalMoonSign(Number(value))} width={130} />
        </div>
        <div className="zeri-hint-text">本命月宿和月座请按本命盘选择；择日盘不会自动作为本命。未设的本命条件不命中。</div>
        {scanError ? <div role="alert" className="zeri-alert-text">{scanError}</div> : null}
        {scan ? (
          <div className="zeri-result-block">
            {scanStale ? <div role="status" className="zeri-status-banner is-stale">扫描参数已改动，以下为上一次扫描结果。</div> : null}
            <ZeriKV
              label="结果"
              value={`${scanIntervals.length} 段${scan.truncated ? "（已截断）" : ""}　评估点 ${scan.stats?.evalPoints ?? "—"}　岁差制 ${scan.stats?.ayanamsa || "—"}`}
            />
            {scanIntervals.length ? (
              <SharedTable density="compact" containerProps={{ className: "zeri-india-table-wrap" }} className="w-full">
                <thead>
                  <tr className="zeri-india-table-head">
                    <th className="zeri-india-table-cell">开始</th>
                    <th className="zeri-india-table-cell">结束</th>
                    <th className="zeri-india-table-cell">取用</th>
                  </tr>
                </thead>
                <tbody>
                  {scanIntervals.slice(0, 100).map((row: ZeriIndiaScanInterval, index: number) => (
                    <tr key={`${row.start}-${row.end}-${index}`}>
                      <td className="zeri-india-table-cell">{row.start || "—"}</td>
                      <td className="zeri-india-table-cell">{row.end || "—"}</td>
                      <td className="zeri-india-table-cell">{row.pick || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </SharedTable>
            ) : (
              <div className="zeri-empty-note">该区间内无满足全部启用条件的时段。</div>
            )}
          </div>
        ) : null}
        <div className="zeri-hint-text">
          按分钟粒度推算命中时段，单次最长 93 天。本命 Tara/Chandra Bala 使用上方单独选择的本命月宿与月座。
        </div>
      </ZeriSection>
    </div>
  );
}

// 与上游嵌入式 IndiaChartMain 的默认显示集一致；上升别名兼容旧数据。
const INDIA_DEFAULT_DISPLAY = new Set<string>([...DEFAULT_OBJECTS, "Ascendant", "ASC"]);
const INDIA_DEFAULT_LOTS = new Set<string>(DEFAULT_LOTS);

// ── 输入换算（与七政面板同律） ──
function addDays(dateStr: string, days: number): string {
  const match = /^(\d{1,4})-(\d{1,2})-(\d{1,2})$/.exec(String(dateStr || "").trim());
  if (!match) return "";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (!Number.isFinite(date.getTime())) return "";
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
