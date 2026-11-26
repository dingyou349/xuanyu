import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useEffect, useMemo, useRef, useState } from "react";
import { computeLiurenCase } from "../../platform/liureng/compute";
import { buildLiurenPanels } from "../../platform/liureng/panels";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveManticSnapshot } from "../../ai/original/mantic/index";
import { ResultShell } from "../result-shell/ResultShell";
import { notFetched } from "../degradeCopy";
import { LiuRenRightDeck } from "./LiuRenRightDeck";
import { LiuRenSquareBoard } from "./LiuRenSquareBoard";
import { LiuRenDial } from "../LiuRenDial";
import { LIUREN_WIDE_QUERY, useMinWidth } from "./useMinWidth";
import "./liuren-workspace.css";

/**
 * 大六壬真实工作台（原版源码引擎）。
 *
 * 天地盘/月将/贵人五法/四课/三传（九宗门）由原版函数体逐字提取的引擎计算，
 * 金标 3600 组（60 甲子 × 12 时 × 5 贵人法）。右栏八面板（格局/信息/毕法/参考/概览/占断/取象/七政）
 * 由原版文档模块（逐字节 vendored）与 LiuRengMain 逐字提取段计算，金标 160 组；
 * 无命中、无数据一律如实显示，不生成模拟内容。
 */
const GUI_RENG_LABELS = [
  "六壬法（昼夜贵人）",
  "遁甲法",
  "星占法（甲戊庚牛羊）",
  "甲戊兼牛羊",
  "干合阳阴贵",
];
const YUEJIANG_OPTIONS = Array.from("子丑寅卯辰巳午未申酉戌亥");

const card = (label: string, value: unknown) => (
  <div key={label} className="xy-liuren-pair">
    <span className="xy-liuren-pair-label">{label}</span>
    <strong className="xy-liuren-pair-value">{value === null || value === undefined || value === "" ? "—" : String(value)}</strong>
  </div>
);

/**
 * 面板取值 state：初值来自盘参数（模块目录表单写入 params.options，旧写法为顶层同名参数），
 * 面板内改动即时生效；换盘时跟随新盘参数，避免旧盘选项回灌。
 */
function useParamState<T>(incoming: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(incoming);
  const seen = useRef<T>(incoming);
  useEffect(() => {
    if (!Object.is(seen.current, incoming)) {
      seen.current = incoming;
      setValue(incoming);
    }
  }, [incoming]);
  return [value, setValue];
}

export function LiuRenNativeBoard({ chart }: { chart?: any }) {
  const params = chart?.params || {};
  // 模块目录表单把用户选择写在 params.options.*（旧写法为顶层同名参数）——表单选择优先。
  const options: Record<string, unknown> = params.options && typeof params.options === "object" ? params.options : {};
  const paramOf = (key: string): unknown => (options[key] !== undefined ? options[key] : params[key]);
  const [guirengType, setGuirengType] = useParamState<number>(Number(paramOf("guirengType") ?? 2));
  const [diurnal, setDiurnal] = useParamState<"auto" | "day" | "night">((paramOf("diurnal") as any) ?? "auto");
  const [yuejiangMethod, setYuejiangMethod] = useParamState<"zhongqi" | "manual">((paramOf("yuejiangMethod") as any) ?? "zhongqi");
  const [yuejiang, setYuejiang] = useParamState<string>(String(paramOf("yuejiang") ?? "子"));
  const [yinyangSystem, setYinyangSystem] = useParamState<"default" | "yinyang">((paramOf("yinyangSystem") as any) ?? "default");
  const [viewMode, setViewMode] = useState<"square" | "dial" | "table">("square");
  // 手机把起课设置收进 details，平板/桌面默认展开；时间事实始终在摘要外可见。
  const wide = useMinWidth(LIUREN_WIDE_QUERY);
  const [optionsOpen, setOptionsOpen] = useState(wide);
  useEffect(() => setOptionsOpen(wide), [wide]);

  const computeParams = useMemo(
    () => ({
      ...params,
      guirengType,
      diurnal,
      yuejiangMethod,
      yuejiang,
      yinyangSystem,
    }),
    [params, guirengType, diurnal, yuejiangMethod, yuejiang, yinyangSystem],
  );
  const computed = useMemo(() => computeLiurenCase(computeParams), [computeParams]);

  // 右栏八面板：同一套起课参数（原版右栏管线，与盘面引擎共享字段同盘；金标 160 组）。
  const panels = useMemo(() => buildLiurenPanels(computeParams as any), [computeParams]);

  const layout: any = computed.layout;
  const ke: any = computed.ke;
  const san: any = computed.sanChuan;
  const meta = computed.meta;
  // E7 后端结论字段（spec liureng-gods）：result.liureng.xun{旬首,旬空} 与 gods{禄勋/日德/驿马}、fourColumns.day.ganzi；
  // 此前面板只跑本地移植引擎，后端结论一个字段都没显示。
  const backendLiuren: any = (chart?.result as any)?.liureng ?? null;
  const backendXun: any = backendLiuren?.xun ?? null;
  const backendGods: any = backendLiuren?.gods ?? null;
  const bx = (v: unknown): string => (v === null || v === undefined || v === "" ? "—" : Array.isArray(v) ? v.join("、") : String(v));

  const tianPan = useMemo(() => {
    if (!layout) return [];
    return (layout.downZi as string[]).map((down, i) => ({
      down,
      up: layout.upZi[i],
      jiang: layout.houseTianJiang[i],
    }));
  }, [layout]);

  // AI 快照：仅在原版引擎真实起课成功（computed.ok）时注册；缺字段写「未取数」。
  // 右栏八面板的命中（格局/毕法/概览/常用神煞/取象/占断/七政）同源并入快照，避免「页面看得见、AI 看不见」。
  useEffect(() => {
    if (!computed.ok || !layout) return;
    const dash = (v: unknown) => (v === null || v === undefined || v === "" ? "未取数" : String(v));
    const panelLines = panels.ok
      ? [
          `右栏·大格：${panels.dage.map((r: any) => r.name).join("、") || "未命中"}`,
          `右栏·小局：${panels.xiaojuMain.map((r: any) => r.name).join("、") || "未命中"}`,
          `右栏·毕法命中：${panels.bifa.map((h: any) => `${h.no}.${h.name}（${h.evidence.join("；")}）`).join("；") || "未机械命中可判定之毕法"}`,
          `右栏·概览：${panels.overview.map((r: any) => r.name).join("、") || "未命中"}`,
          `右栏·常用神煞：${panels.shensha.list.map((s: any) => `${s.name}${s.branch}${s.inCourse ? "(入课传)" : ""}`).join("、")}`,
          `右栏·年月神煞：${panels.shensha.yearList.concat(panels.shensha.monthList).map((s: any) => `${s.name}${s.branch}`).join("、")}`,
          ...(panels.shensha.jianchuan ? [`右栏·课体结构：${panels.shensha.jianchuan.name}（${panels.shensha.jianchuan.text}）`] : []),
          ...(panels.xiang.length
            ? panels.xiang.map((row: any) => `右栏·取象·${row.branch}：五行${dash(row.xiang.wuxing)}、方位${dash(row.xiang.direction)}、六亲${dash(row.xiang.liuqin)}；${row.xiang.symbol || ""}`)
            : ["右栏·取象：未取数"]),
          ...(panels.zhanduan.current
            ? [
                `右栏·占断（${panels.zhanduan.current.name}）：主用神${panels.zhanduan.current.mainYong.join("；")}`,
                `右栏·占断·关键神将：现=${panels.zhanduan.current.keyJiangPresent.join("、") || "—"}；缺=${panels.zhanduan.current.keyJiangAbsent.join("、") || "—"}`,
              ]
            : []),
          `右栏·七政：${panels.qizheng.map((q: any) => `${q.name}临${dash(q.branch)}${q.isYue ? "(月将)" : ""}`).join("、") || "未取数"}（除太阳外缺星历，未取数）`,
        ]
      : ["右栏八面板：未取数"];
    const lines = [
      `起课时间：${params.date ? `${params.date} ${params.time || ""}`.trim() : "未取数"}`,
      `四柱：${meta?.dayGanZi ? `${meta.dayGanZi}日` : "未取数"}${meta?.hourZhi ? ` ${meta.hourZhi}时` : ""}${meta?.monthGanZi ? `（${meta.monthGanZi}月）` : ""}`,
      `月将：${meta?.yue ? `${meta.yue}${meta.yuejiangSource === "zhongqi" ? `（${meta.midTerm || "中气"}后）` : "（手动）"}` : "未取数"}；昼夜：${meta?.isDiurnal === undefined ? "未取数" : meta.isDiurnal ? "昼占" : "夜占"}；贵人：${layout.guizi || "未取数"}`,
      `课式：${san?.name || "未取数"}；三传：${Array.isArray(san?.cuang) && san.cuang.length ? san.cuang.join(" / ") : "未取数"}；三传天将：${(san?.tianJiang || []).join(" / ") || "未取数"}；三传六亲：${(san?.liuQin || []).join(" / ") || "未取数"}`,
      ...(ke?.raw || []).map((row: any, i: number) =>
        `· ${["一课", "二课", "三课", "四课"][i]}：天将${row[0] || "—"} 上神${row[1] || "—"} 下神${row[2] || "—"}`),
      ...((ke?.lines || []) as string[]).map((line) => `· ${line}`),
      `天地盘（月将加时）：${tianPan.map((row: any) => `${row.down}→${row.up}(${row.jiang || "—"})`).join("；") || "未取数"}`,
      ...panelLines,
    ];
    // 原版键 liureng 的模块快照（task-17）。
    // 原版 buildLiuRengSnapshotText 的入参是「params + 四课/三传/天地盘/贵人法/长生五行」等 8 个分立对象，
    // 本面板把它们收在 computeLiurenCase 的 computed 结果里（与原版入参不同构），故这里用**同一份真实结果**
    // 按原版段落顺序（起课信息 → 课式/三传 → 四课 → 天地盘 → 右栏各面板）组装后落库，键仍写 liureng。
    // 报告中标记为「同构改写」，不声明逐字。
    saveManticSnapshot("liureng", () => lines.join(String.fromCharCode(10)), "天地盘/四课/三传");
    return registerAiSnapshot("liureng.course", () => ({
      id: "liureng.course",
      title: "大六壬天地盘/四课/三传（原版引擎实算）",
      text: lines.join(String.fromCharCode(10)),
    }));
  }, [computed, layout, ke, san, meta, tianPan, panels, params.date, params.time]);

  return (
    <ResultShell
      kind="liureng-gods"
      className="xy-liuren"
      ariaLabel="大六壬真实起课"
      testId="liuren-workspace"
      rootAttrs={{ "data-layout": wide ? "wide" : "narrow" }}
      bannerClassName="sub-panel-banner xy-liuren-banner"
      title="大六壬 · 天地盘 / 四课 / 三传"
      description={
        <>
          月将按中气过宫（或手动指定）取定，贵人五法与昼夜归属均可选择；四课由日干寄宫与日支上神起课，三传按九宗门算法计算。无命中或无数据时如实标注，不生成模拟内容。
        </>
      }
      toolbar={
        <>
      <div className="xy-liuren-options-bar">
        <div className="xy-liuren-rail-card xy-liuren-time-card">
          <h4 className="xy-liuren-rail-card-title">起课时空</h4>
          <p className="xy-liuren-time">
            起课时间：{String(params.date || "—")} {String(params.time || "")}
          </p>
          {meta?.dayGanZi && (
            <p className="xy-liuren-time" style={{ color: "var(--lr-accent)" }}>
              干支四柱：{meta.dayGanZi}日 {meta.hourZhi ? `${meta.hourZhi}时` : ""} {meta.monthGanZi ? `(${meta.monthGanZi}月)` : ""}
            </p>
          )}
          {Boolean(params.lon && params.lat) && (
            <p className="xy-liuren-time" style={{ opacity: 0.85 }}>
              地理经纬：{String(params.lon)}, {String(params.lat)}
            </p>
          )}
        </div>
        <details
          className="xy-liuren-options"
          data-testid="liuren-options-fold"
          open={optionsOpen}
          onToggle={(event) => setOptionsOpen((event.currentTarget as HTMLDetailsElement).open)}
        >
          <summary className="xy-liuren-options-summary">起课设置（贵人法 · 昼夜 · 月将 · 阴阳）</summary>
          <div className="horosa-pd-toolbar xy-liuren-toolbar">
            <div className="pd-tool-group">
              <span className="pd-label">贵人法</span>
              <ShadcnNativeSelect unstyled aria-label="六壬贵人法" className="pd-select" value={guirengType} onChange={(e) => setGuirengType(Number(e.target.value))}>
                {GUI_RENG_LABELS.map((label, i) => <option key={i} value={i}>{label}</option>)}
              </ShadcnNativeSelect>
            </div>
            <div className="pd-tool-group">
              <span className="pd-label">昼夜（贵人）</span>
              <ShadcnNativeSelect unstyled aria-label="六壬昼夜" className="pd-select" value={diurnal} onChange={(e) => setDiurnal(e.target.value as any)}>
                <option value="auto">自动（卯至申为昼）</option>
                <option value="day">昼占</option>
                <option value="night">夜占</option>
              </ShadcnNativeSelect>
            </div>
            <div className="pd-tool-group">
              <span className="pd-label">月将法</span>
              <ShadcnNativeSelect unstyled aria-label="六壬月将法" className="pd-select" value={yuejiangMethod} onChange={(e) => setYuejiangMethod(e.target.value as any)}>
                <option value="zhongqi">中气过宫</option>
                <option value="manual">手动指定</option>
              </ShadcnNativeSelect>
            </div>
            {yuejiangMethod === "manual" && (
              <div className="pd-tool-group">
                <span className="pd-label">月将</span>
                <ShadcnNativeSelect unstyled aria-label="六壬月将" className="pd-select" value={yuejiang} onChange={(e) => setYuejiang(e.target.value)}>
                  {YUEJIANG_OPTIONS.map((z) => <option key={z} value={z}>{z}</option>)}
                </ShadcnNativeSelect>
              </div>
            )}
            <div className="pd-tool-group">
              <span className="pd-label">阴阳归属</span>
              <ShadcnNativeSelect unstyled aria-label="六壬阴阳归属" className="pd-select" value={yinyangSystem} onChange={(e) => setYinyangSystem(e.target.value as any)}>
                <option value="default">旦暮系（默认）</option>
                <option value="yinyang">星历考原阴阳系</option>
              </ShadcnNativeSelect>
            </div>
          </div>
        </details>
        {san?.name && (
          <div className="xy-liuren-rail-card xy-liuren-quick-card">
            <h4 className="xy-liuren-rail-card-title">九宗门课式</h4>
            <div className="xy-liuren-rail-ke">{san.name}</div>
            <div className="xy-liuren-rail-desc">
              {Array.isArray(san.cuang) && san.cuang.length
                ? `初传 ${san.cuang[0]} · 中传 ${san.cuang[1] || "—"} · 末传 ${san.cuang[2] || "—"}`
                : "三传已生成"}
            </div>
          </div>
        )}
      </div>
        </>
      }
      state={
        !computed.ok
          ? { error: computed.error, alertClassName: "xy-liuren-alert" }
          : !chart
            ? { empty: true, emptyText: notFetched("真实本命盘（chart）与大六壬起课参数") }
            : null
      }
    >
      {computed.ok && (
        <div className="xy-liuren-content">
          <div className="xy-liuren-main">
            <div className="xy-liuren-stats">
              <div className="xy-liuren-stat-block">
                {card("四柱", `${meta?.dayGanZi || ""}日 ${meta?.hourZhi || ""}时（${meta?.monthGanZi || ""}月）`)}
                {card("月将", `${meta?.yue}${meta?.yuejiangSource === "zhongqi" ? `（${meta.midTerm}后）` : "（手动）"}`)}
                {card("贵人", layout.guizi)}
                {card("昼夜", meta?.isDiurnal ? "昼占" : "夜占")}
              </div>
              <div className="xy-liuren-stat-block">
                {card("课式", san?.name || "—")}
                {card("三传", (san?.cuang || []).join(" / "))}
                {card("三传天将", (san?.tianJiang || []).join(" / "))}
                {card("三传六亲", (san?.liuQin || []).join(" / "))}
                {backendLiuren && card("旬首 / 旬空", bx(backendXun?.["旬首"]) + " / " + bx(backendXun?.["旬空"]))}
                {backendLiuren && card("禄勋 / 日德 / 驿马", bx(backendGods?.["禄勋"]) + " / " + bx(backendGods?.["日德"]) + " / " + bx(backendGods?.["驿马"]))}
                {backendLiuren && card("日干支", bx(backendLiuren?.fourColumns?.day?.ganzi))}
              </div>
            </div>

            {/* 盘面模式切换工具条（1:1 对齐星阙端：十二宫方盘 / 浑天式盘 / 流式表格） */}
            <RadioGroup<"square" | "dial" | "table"> liquidTabs className="xy-liuren-view-switchers flex" aria-label="大六壬盘式切换"
              value={viewMode} onValueChange={setViewMode}>
              <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="square"
                className={`xy-liuren-view-btn ${viewMode === "square" ? "is-active" : ""}`}
              >
                十二宫方阵盘（经典）
              </RadioGroupItem>
              <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="dial"
                className={`xy-liuren-view-btn ${viewMode === "dial" ? "is-active" : ""}`}
              >
                 浑天双环式盘
              </RadioGroupItem>
              <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="table"
                className={`xy-liuren-view-btn ${viewMode === "table" ? "is-active" : ""}`}
              >
                流式明细表
              </RadioGroupItem>
            </RadioGroup>

            {viewMode === "square" && (
              <LiuRenSquareBoard
                computed={computed}
                backendLiuren={backendLiuren}
              />
            )}

            {viewMode === "dial" && (
              <div className="xy-liuren-dial-wrap">
                <LiuRenDial
                  // 课式/三传/四课由本地引擎 computed 算出，不在 chart.result 里；
                  // 必须合并下发，否则式盘只能显示「未取数」（旧写法仅在后端结果缺失时才带上它们）。
                  result={{
                    ...((chart?.result as any) || {}),
                    liureng: {
                      ...((chart?.result as any)?.liureng || {}),
                      nongli: { dayGanZi: meta?.dayGanZi, time: meta?.hourZhi },
                      xun: backendXun,
                      sanchuan: san,
                      sike: ke,
                    },
                  }}
                />
              </div>
            )}

            {(viewMode === "table" || viewMode === "square") && (
              <div className={`xy-liuren-pan-grid ${viewMode === "square" ? "xy-liuren-pan-grid--companion" : ""}`}>
                <div className="desktop-table-container xy-liuren-table-wrap">
                  <table className="horosa-pd-pixel-table xy-liuren-table" aria-label="六壬天地盘">
                    <thead><tr><th>地盘</th><th>天盘（月将加时）</th><th>天将</th></tr></thead>
                    <tbody>{tianPan.map((row: any, i: number) => (
                      <tr key={row.down} className={i % 2 === 1 ? "odd-row" : ""}>
                        <th>{row.down}</th>
                        <td>{row.up}</td>
                        <td>{row.jiang}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>

                <div className="xy-liuren-pan-side">
                  <div className="desktop-table-container xy-liuren-table-wrap">
                    <table className="horosa-pd-pixel-table xy-liuren-table" aria-label="六壬四课">
                      <thead><tr><th>课</th><th>天将</th><th>上神</th><th>下神</th></tr></thead>
                      <tbody>{(ke?.raw || []).map((row: any, i: number) => (
                        <tr key={i} className={i % 2 === 1 ? "odd-row" : ""}>
                          <th>{["一课", "二课", "三课", "四课"][i]}</th>
                          <td>{row[0] || "—"}</td>
                          <td>{row[1] || "—"}</td>
                          <td>{row[2] || "—"}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                  {(ke?.lines || []).length > 0 && (
                    <div className="xy-liuren-note">{ke.lines.join("；")}</div>
                  )}
                  <div className="xy-liuren-note xy-liuren-note--muted">
                    说明：天盘由月将加时支排布，天将按贵人落宫顺逆分布；三传为九宗门（贼克/比用/涉害/昴星/别责/八专/伏吟/反吟等）算法结果。
                  </div>
                </div>
              </div>
            )}
        </div>

          <div className="xy-liuren-deck-host">
            <LiuRenRightDeck panels={panels} />
          </div>

        </div>
      )}
    </ResultShell>
  );
}
