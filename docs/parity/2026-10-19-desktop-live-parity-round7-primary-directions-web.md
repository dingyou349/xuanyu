# 与星阙桌面端逐功能比对 · 第 7 轮：主限法 Web 后端打通（/predict/pd）

- 时间：2026-10-19（Asia/Shanghai）
- 目标：让「星运 · 主限法」在 Web（浏览器）模式也能出真实事件表，而不是 fail-closed 占位。

## 一、实现

### 后端（Spring BFF）
1. 新增 `backend/src/main/java/com/horosa/mobile/PredictiveController.java`：
   - `POST /api/v1/predict/pd`，入参 `{date,time,zone,latitude,longitude,pd:{…}}`；
   - 严格校验：日期 ISO → 核心用斜杠；time/zone/经纬度格式与范围；`pd` 仅转发白名单键
     （pdMethod/pdProjection/pdFramework/pdtype/pdTimeKey/pdSignificators/pdPromissorTypes/
     pdRaptParallel/pdParallel/pdaspects/pdFrame/zodiacal/siderealAyanamsa/hsys/ad…）；
   - 经 `CoreTransport.postFixed("/predict/pd", args, false)` 转发固定核心（与桌面端同一端点）。
2. `CoreTransport` 显式放行 `/predict/pd`（不进入 39 模块目录，verify-modules 计数不变）。
3. 构建：`scripts/prepare-backend-build.py` → maven package（需先 stop-local 释放运行中的 jar）→
   `start-local.ps1 -SkipBuild` 重启；`/api/v1/health` 返回 UP、coreVersion=90269b7e…。

### 前端
- `web/src/direction/primaryDirectionEngine.ts`：非 Tauri 分支改为调用 `publicApi('/predict/pd','POST', …)`，
  把核心 `Result.pd` 五字段行复用 `formatPdRawRow` 映射；缺经纬度/核心失败继续 fail-closed。
- `web/src/api.ts`：公开端点白名单加入 `POST /predict/pd`。

## 二、实测

- 直接调用端点（1990-01-01 12:00 / 30N 120E / Ptolemy 相位框架）：`Result.pd` **680 行**，
  首行形如 `[-0.2185,"S_Pluto_90","N_North Node_0","Z","1990-03-21 22:20:48"]`（与桌面端五字段同构）。
- 浏览器（390px）点「星运 → 主限法」：
  - 面板由「⚠️ 主限推运计算未连接」变为 **「Web 端经 backend 代理调用固定核心 /predict/pd 实算…」**；
  - **主限生命时间轴 680 条已计算事件 · 100 年**（此前 0 条）；
  - 截图 `.artifacts/env/ours-pd-tab.png`。
- console-probe：`/api/v1/predict/pd` 200；无 400/500。

## 三、测试

- 新增 `web/tests/primary-direction-web-backend.test.ts`（3 例）：
  - 非 Tauri → 调 backend `/predict/pd`，ISO 日期/经纬度/口径正确下发，`Result.pd → rows` 映射；
  - 核心失败 → 空行 + error（不伪造）；
  - 缺经纬度 → 拒绝计算且不发请求。
- 回归：direction-primary 相关 5 套 **68/68** 全绿；`tsc --noEmit` 0。

## 四、下一轮

- 用同样模式接其余 27 个页签中「backend 已有模块」的技法（太阳/月亮返照、行星弧、小限、太阳弧等，
  可先复用 `/charts/calculate` 结果映射）；
- 每接一个，用 console-probe 复跑：目标为该页签产生自己的 200 请求且有真实行/盘数据；
- 星历/赤纬/界推运等需要额外内核端点的，按本轮方式逐个补 backend 代理端点（保持白名单 + fail-closed）。
