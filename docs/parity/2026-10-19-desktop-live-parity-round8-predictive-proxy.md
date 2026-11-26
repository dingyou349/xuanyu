# 与星阙桌面端逐功能比对 · 第 8 轮：预测类通用代理（/predict/native）

- 时间：2026-10-19（Asia/Shanghai）
- 本轮目标：用一条通用代理把星运其余页签接到固定核心，减少逐页签加端点的工作量。

## 一、实现

### 后端
- `CoreTransport` 放行预测类内核路径：`/predict/pd`、`/predict/solarreturn`、`/predict/lunarreturn`、
  `/predict/planetaryarc`、`/predict/profection`、`/predict/solararc`、`/astroextra/progressions`、
  `/astroextra/ephemeris`（不进入 39 模块目录）。
- `PredictiveController` 新增 `POST /api/v1/predict/native`：
  - 入参 `{endpoint, method, params}`；
  - `astro_predictive_native` → 按 `method` 映射：`primary_direction→/predict/pd`、
    `solar_return→/predict/solarreturn`、`lunar_return→/predict/lunarreturn`、
    `planetary_arc→/predict/planetaryarc`、`profection→/predict/profection`、`solar_arc→/predict/solararc`；
  - 端点式：`astroextra/ephemeris`、`astroextra/progressions`；
  - `params` 只转发合法键（`^[A-Za-z][A-Za-z0-9_]{0,39}$`、字符串≤200、容器≤8KB），
    date 转核心斜杠、lat/lon 转方向串，其余未列组合 400（fail-closed）。
- 重建 backend jar 并重启；`/api/v1/health` UP。

### 前端
- `tauriBridge.invokeUniversalBackendRpc`：非 Tauri 时，白名单端点
  （`astro_predictive_native` / `astroextra/ephemeris` / `astroextra/progressions`）改走
  `POST /api/v1/predict/native`，响应原样返回（`{ResultCode, Result}` 与原生一致）；
  非白名单端点保持原 fail-closed。

## 二、实测

| 调用 | 结果 |
|---|---|
| `astroextra/ephemeris`（1990-01-01 起一日） | **OK**：`dailyPositions / ingresses / stations / lunarPhases / eclipses / transitAspects / riseSet` 全有 |
| `astro_predictive_native · primary_direction` | 走既有 `/predict/pd`：680 行（第 7 轮已验证） |
| `astro_predictive_native · solar_return / profection`（手工构造参数） | **502 核心返回无效**：说明这两条内核端点需要原生层同款的参数适配（如 `targetDate → datetime + dirLat/dirLon/dirZone`、返照求根包装），代理目前未完成该适配 |

结论：**通用代理骨架 + 星历类端点已可用**；返照/小限/行星弧等仍需在内核参数适配层补映射
（Rust 原生层做过的 target→datetime、返回包装等），否则会 502（fail-closed，不伪造）。

## 三、待办（精确）

1. 返照：`solar_lunar_return` 的 `returnType/returnParams` 包装、`targetDate → datetime`、
   `returnLat/returnLon/returnZone → dirLat/dirLon/dirZone`；月亮返照二次返回 `secondReturn` 结构；
2. 小限/太阳弧/行星弧：同 target→dir 参数族映射；
3. 前端：把 `invokeRustBackend("astro_predictive_native")` 的直调面板（返照/推运/主限事件等）
   统一改为可注入的预测调用入口（Tauri 走原生、Web 走代理），避免每面板重复分支；
4. 每接入一项用 `console-probe` 验证该页签产生自己的 200 请求与真实行数据。

## 四、验证

- `tsc --noEmit` 0；`primary-direction-web-backend` 3/3、direction-primary 5 套 68/68 保持全绿；
- 后端构建产物 `backend/target/local-runtime/build/horosa-mobile-backend.jar`（05:52 重建）；
- 服务：19089/19099/8088/5173 全部在听，`/api/v1/health` UP。
