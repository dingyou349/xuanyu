# 与星阙桌面端逐功能比对 · 第 6 轮：星运 28 页签的"数据来源"盘点

- 时间：2026-10-19（Asia/Shanghai）
- 本轮目标：弄清星运 28 个页签在 **Web（浏览器）模式**下到底有没有真实数据、缺在哪一层。

## 一、方法

1. 用扩展后的 `scripts/audit/console-probe.mjs`（CDP：console + Network + 顺序点击）打开星运，
   **依次点击全部 28 个页签**，全程抓 console 与 `/charts/calculate` 请求。
2. 静态核对：统计 `web/src/direction/**` 各面板的数据获取方式（`invokeRustBackend` /
   `invokeUniversalBackendRpc` / `fetchPrimaryDirections`）。

## 二、实测结果（28 页签全点一遍）

- 点击全部成功（`赤纬推运…多重回归` 28 个）；
- **网络请求只有 1 个**：`POST /api/v1/charts/calculate` → **200**（星运缺省本命基准盘）；
- **没有 400、没有异常**（除 favicon 404 / X-Frame-Options meta 提示）；
- 各页签正文长度与内容与第 3 轮一致：多为说明/参数条 + 「未连接或服务异常」类提示，**不产生计算请求**。

证据：`.artifacts/env/console-xingyun-alltabs.json`、`console-xingyun-alltabs.err`、
`console-xingyun-alltabs-summary.txt`

## 三、根因：这些页签全部依赖**原生 RPC**，浏览器端没有对应的后端端点

静态统计（`web/src/direction/`）：

| 面板文件 | 原生调用数 | 用途 |
|---|---|---|
| AstroDeclinationOriginalPanel / AstroAgePointOriginalPanel / AstroPredictiveOriginalPanels / AstroSolarLunarReturnOriginalPanel / AstroUnifiedProgressionPanel / AstroReturnTimelineOriginalPanel / AstroSwissOriginalPanels / AstroSwissEventTimelinePanel / AstroSwissObservationPanel / AstroTermDistributionsPanel / AstroTrueSolarArcTransitPanel / AstroSiderealProgressionPanel / AstroOriginalCyclesAuditPanel / AstroOriginalDerivedPanel / AstroPlanetaryArcNativePanel / AstroPrimaryDirectedEventPanel / AstroPrimaryDirectionTable / AstroPrimaryEventTimeline … | 每个 1–4 处 | `invokeRustBackend` / `invokeUniversalBackendRpc`（Tauri 原生 RPC） |
| `primaryDirectionEngine.ts` | 2 + 显式离线分支 | `if(!isTauri()) return 离线错误`（"主限精确计算需要原生瑞士星历"） |

对照：桌面端这些页签的请求都打到它自己的内核（例如主限 `POST /predict/pd`，桌面端抓包已见）。
本仓 backend（Spring BFF）目前**没有**这些端点：`ModuleCatalog` 只有 39 个模块，`PcSchema` 只暴露
`astro.chart` 与 `calendar.jdn-date` 两个 PC 操作，均不含 `predict/pd`、`astro_predictive_native` 等。

## 四、结论与下一轮计划

- 星运页签"结构与页签名"已对齐桌面端（28/28），**缺的是 Web 端的计算后端**；
  浏览器下显示"未连接/未取数"是**如实的 fail-closed**，不是造假。
- 要让 28 页签在 Web 端可用，需要按技法补后端端点（优先级从高到低）：
  1. **主限法 `/predict/pd`**（桌面端同名端点，本仓 core jar 的 `PredictiveController` 已有该路径）：
     - 在 backend 新增 `POST /api/v1/predict/pd`（白名单 pd* 参数 → `date/time/zone/lat/lon` 适配）→
       经 `CoreTransport.postFixed("/predict/pd", args, false)` 转发核心；
     - CoreTransport 允许该路径（不污染 39 模块目录与 verify-modules 计数）；
     - 前端 `primaryDirectionEngine` 在非 Tauri 时改走该端点，复用既有 `formatPdRawRow` 五字段映射；
     - 附单测：参数白名单、`pdlist → rows` 映射、失败时报错不伪造。
  2. 返照/推运/星历等其余页签按同模式逐步接（`solarreturn/lunarreturn/planetaryarc/profection/solararc`
     在 backend 已有模块，可先复用 `/charts/calculate` 结果映射）。
- 完成一项后用本轮 console-probe 复跑：目标从"1 个请求"变为"对应页签各自产生 200 请求且有行数据"。
