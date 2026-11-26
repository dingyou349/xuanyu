# 下一阶段 P0 预研：返照/小限/行星弧的 Web 参数与结果形状

- 时间：2026-10-19（Asia/Shanghai）
- 目的：为"把星运余下页签接到 Web 后端"确定最短路径，避免盲改。

## 一、已确认：backend catalog 里的预测模块全部可用

对 `POST /api/v1/charts/calculate`（固定核心）逐一实测（出生 1990-01-01 12:00 / 30N 120E）：

| kind | 结果 keys | 说明 |
|---|---|---|
| `solarreturn` | `date / pos / chart / dirParams / lots / dirChart` | `date` 为返照时刻（实测 2027-01-01 11:37:33），`dirParams` 为返照盘参数，`dirChart` 为完整返照盘 |
| `lunarreturn` | 同上 | 同构 |
| `profection` | `date / chart / lots` | 小限盘 |
| `solararc` | `date / chart / natalChart / lots` | 太阳弧对照盘 |
| `planetaryarc` | `date / arcSource / chart / natalChart / lots` | 行星弧对照盘 |

→ 核心能力齐备；缺口在**前端面板期望的原生形状**与**代理参数适配**。

## 二、缺口一：面板期望的返回形状

星运面板（如 `AstroSolarLunarReturnOriginalPanel`）调用
`invokeRustBackend('astro_predictive_native',{method:'solar_lunar_return',params})`，并校验：

```
result.returnParams 存在；Number.isFinite(result.jd)；
Number.isFinite(result.residual) 且 0 ≤ residual ≤ 0.00001；
Number.isFinite(result.natalLongitude / returnLongitude)
```

而核心 `solarreturn` 只回 `date/dirParams/dirChart/...`，**没有 jd/residual/求根黄经**。
因此代理不能只转发，需要在适配层二选一：
1. 由核心补字段（改核心不可行）；
2. 前端面板改为"Web 后端形状"分支：用 `dirChart + date` 直接渲染返照盘，
   并把"求根残差/jd/双黄经"栏目标注「核心未返回（未取数）」——符合 fail-closed 纪律；
3. 或代理层用返回日期与目标太阳/月亮黄经自行求根（需 Swiss 星历，浏览器不可靠，不推荐）。

**建议**：采用方案 2（面板双形状适配），并把校验从"必须 jd/residual"改为
"原生形状才校验；后端形状则校验 dirChart.objects 非空"。

## 三、缺口二：参数族映射（target → dir）

原生面板传给 Rust 的字段：`targetDate / targetTime / returnType / solarReturnVariant /
returnLatitudeMode / returnZone / returnLat / returnLon`（及 natal `date/time/zone/lat/lon`）。

核心 `/predict/solarreturn|/lunarreturn|/profection|/solararc|/planetaryarc` 需要：
`datetime = targetDate + ' ' + targetTime`、`dirZone`、`dirLat/dirLon`（方向串）、
`arcSource`（行星弧）。
→ 代理 `/predict/native` 需按 method 做这层映射（ModuleArguments 已有同款 target→dir 逻辑可复用）。

## 四、下一步（按顺序）

1. 后端：`PredictiveController.predictiveArgs` 增加 method 级适配（solar_lunar_return 按 returnType
   选 solarreturn/lunarreturn；profection/solararc/planetaryarc 映射 target→dir）；
2. 前端：面板双形状分支（原生 jd/residual 校验 vs 后端 dirChart 校验），缺字段显示「未取数」；
3. console-probe 验证：太阳返照/月亮返照/小限/太阳弧/行星弧 五页签各自产生 200 请求 + 盘面非空；
4. 记录桌面端同盘截图对照（同一出生/目标年）。

## 五、本轮不做的事（避免半成品）

- 不在未完成形状适配前强行打开这些页签的 Web 请求（会从"未连接提示"退化为 502/校验失败提示）；
- 不伪造 jd/residual/求根黄经（核心里没有，就不显示）。
