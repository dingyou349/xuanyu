# 与星阙桌面端逐功能比对 · 第 5 轮：星运「缺省本命基准」修复 + 400 根因

- 时间：2026-10-19（Asia/Shanghai）
- 本轮修复第 3 轮发现的 P1：**星运各页签进入即空**（radix chips 全空、28 页签只有说明文字；桌面端直接以当前本命盘为基准）。

## 一、根因（两条，均已实测）

用 `scripts/audit/console-probe.mjs`（CDP 抓 console + 网络）打开星运，抓到真实请求：

1. **日期格式导致后端 400**：`buildRadixParamsFromProfile()` 把出生日期转成斜杠形式（`1990/01/01`），
   而 `/api/v1/charts/calculate` 的 `date` 走 `LocalDate.parse`（ISO），于是**每次自动基准盘请求都 400**：
   `net | 400 http://127.0.0.1:5173/api/v1/charts/calculate`，随后面板显示「当前没有真实出生星盘…」。
2. **空壳盘被误判为「已匹配」**：`chartMatches` 在无显式档案时只判断 `Boolean(chart)`，
   传进来的空壳 chart（`result:{}`）也算匹配 → 档案重排 effect 被跳过 → 基准永远取不到。

## 二、修复（`web/src/direction/AstroDirectBoard.tsx`）

1. `buildRadixParamsFromProfile`：日期改回 **ISO（YYYY-MM-DD）** 再发后端（注释说明原因），斜杠只在显示层归一。
2. `chartMatches`：无显式档案时也必须 `chartIsValid`（盘内含 `result.chart.objects` 且 params 有 date/time），
   空壳盘不再短路。
3. 新增 `buildFallbackRadixParams(now)`：**无档案/无有效盘时**用「此刻（东八区）+ 应用缺省地点（30N/120E）+ 名称『此刻 · 默认地点』」
   由真实核心起盘（对齐桌面端「进星运即有基准盘」的行为；不伪造星位）。
4. 三处 `buildRadixParamsFromProfile(liveProfile)` 调用改为「有档案用档案，否则用此刻缺省基准」，
   避免无档案时读空对象。

## 三、验证（390px 实测，修复前 → 后）

| 指标 | 修复前 | 修复后 |
|---|---|---|
| 网络 | `/api/v1/charts/calculate` **400** | **200** |
| radix chips | `生辰 📅` / `时区 UTC—` / `地理 —` / `分宫 —` | `生辰 📅 1990-01-01 12:00:00` / `时区 UTC+08:00` / `地理 经度 120° / 纬度 30°` / `分宫 1` |
| 空盘提示 | 「当前没有真实出生星盘…」= true | **false** |

证据：`.artifacts/env/console-xingyun-summary.txt`（前）、`.artifacts/env/console-xingyun2-summary.txt`（后）、
`.artifacts/env/ours-xingyun-zhuxian-fixed.png`。

## 四、新的单测

- `web/tests/star-workbench-fallback-radix.test.ts`（4 例）：东八区「此刻」、跨日进位、缺省坐标、
  options 与顶层参数同源。
- 更新 `direction-active-profile-direct-calc.test.tsx`：日期断言改为 ISO（后端契约），
  并允许「chip + 面板」多节点命中。

验证：`tsc --noEmit` 0；direction 相关 6 套 **34/34** 全绿。

## 五、仍缺（下一轮）

- 星运「主限法」页签仍显示「主限推运计算未连接或服务异常」：`primaryDirectionEngine.ts` 在浏览器端
  显式返回离线错误（`if(!isTauri())`），主限精确计算需要原生瑞士星历；桌面端走核心 `/predict/pd`。
  要补齐需在 backend 增加 primary-directions 端点（转发核心 `/predict/pd`）并在 `primaryDirectionEngine` 接入 Web 路径。
- 其余 27 个页签的数据深度（对比桌面端 682–4000 字 vs 本仓）待逐页签核对。
