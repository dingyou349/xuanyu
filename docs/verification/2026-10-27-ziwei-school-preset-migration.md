# 紫微斗数「流派预设」完整移植 · 验证记录

日期：2026-10-27
范围：`web/src/renderers/ziwei/**`、`web/src/platform/ziwei/**`、`web/src/platform/zeri/**`、`web/src/components/result/ZiWeiStudio.tsx`
参考端：`astrostudyui/src/components/ziwei/{ziweiPresets.js, ziweiOptions.js, ziweiOverlays.js, ziweiCore.js, ZWCommHouse.js, ZWInput.js, ZiWeiInput.js, ZWLuckPanel.js, ZiWeiMain.js}`

## 1. 问题

参考端「流派预设」下拉是 **10 档**，每档 = 「四化 school + 全部 28 个 `ZWEngineOptions` 字段」的组合。
本端此前只有 **3 档可选中**（三合 / 飞星 / 全书），其余 7 档置灰，原因是本端引擎选项模型只有 6 个键
（`timeAlg/lateZi/leapMonth/yearBoundary/tianmaBasis/chartType`），另外 22 个键**在本端无处存放**：

| 预设 | 依赖的额外开关 | 层级 |
| --- | --- | --- |
| 中州派 | `shangShi: 'yinyang'` + `borrowPalace` | 安星 + 显示 |
| 钦天派 | `daxianSpan: 'ju'` | 安星 |
| 河洛派 | `starSet: 'north18'` + `qishuWei` | 安星 + 显示 |
| 紫云派 | `taiSuiRuGua` | 显示 |
| 沈氏派 | `zhongxian` | 显示 |
| 透派 | `huoPan` | 显示 |
| 占验派 | `huoPan` + `starSet: 'north18'` | 显示 + 安星 |

## 2. 分层结论（决定实现位置）

`ziweiOptions.js` 的注释已把 28 键分了两组，本端照此分：

- **安星级**（`daxianSpan/starSet/shangShi/sanPan/huoling/...`）：改安星结果，必须重排盘面。
  本端走**逐字引擎**（`platform/zeri/ZiweiCalc.js`，原版整文件随包）而不是往自研 6 键引擎里硬塞。
- **显示层**（`borrowPalace/taiSuiRuGua/zhongxian/huoPan/qishuWei/childLimit`）：零碰安星，
  纯由已起好的 chart 推导 —— 参考端就在 `ZWCommHouse.drawOverlayMarks` 里画盘期后处理，
  本端同样放在渲染层。

## 3. 实现

### 3.1 随包与校验

- `web/src/platform/zeri/ziweiPresets.js` —— 原版 `ziweiPresets.js` **整文件逐字搬运**
  （头注 + `// ── vendored-body-begin ──` + 原始字节；已登记进
  `web/tests/fixtures/zeri-original-source-oracle.json`，由 `tests/zeri-original-source-parity.test.ts` 逐字节复核）。
  导出 `ZIWEI_SCHOOL_PRESETS`（10 档 × 28 键）、`ZIWEI_PRESET_OPTIONS`、`ZIWEI_PRESET_OPT_KEYS`、
  `presetMatches`、`presetOf(school, opts, lastPicked)`。
- `web/src/platform/ziwei/ziweiExtraOptions.ts` —— 28 键的读取与校验：
  **值域直接取原版选项表**（不另抄一份），不在表内的值一律抛 `ZiWeiExtraOptionError`（fail-closed，
  宁可报错也不静默按默认口径出盘）。

### 3.2 引擎路由

`ZiWeiStudio` 的本地引擎路径：

```
extras = readZiWeiExtraOptions({ options: schoolOptions })
needsVerbatim = ziweiExtraNeedsLocalEngine(extras)   // 任一安星级扩展键偏离默认
needsSixKey   = ziweiNeedsLocalEngine(engineOptions) // 既有 6 键判据
if (needsVerbatim) → calculateZiweiViaVerbatimEngine(...)   // 逐字引擎
else if (needsSixKey) → calculateZiweiFull(...)             // 既有自研引擎
```

⚠️ `lateZi/leapMonth/yearBoundary/tianmaBasis` 四键在两张表里**同名同义**，已被 6 键路径覆盖。
`ziweiExtraNeedsLocalEngine` 按名剔除它们 —— 否则单改「岁首定年界线」会把整个盘从既有（金标钉死的）
6 键路径切到逐字引擎，属无谓口径漂移（本轮实际踩到并修掉）。

### 3.3 显示层叠加

- `web/src/renderers/ziwei/ziweiOverlayState.ts`（新增）—— `buildZiWeiOverlayState({chart, extras, taijiIdx, taiSuiRelatives})`
  → `{ marksByZi, borrowedByZi, houseNameByZi, qiShu, taiSui }`，逐字 helper 取自
  `ai/original/eastern/ziweiVerbatim/{ziweiOverlays,ziweiCore}`（`qiShuWei`/`borrowedStars`/`taiSuiRuGua`/`relabelPalaces`）。
  后端盘不带 `lifeHouseIndex` 时按 `isLife` 反查补齐（不臆造命宫）。
- `ZiWeiGridMatrix` / `ZiWeiMobileCards` 新增 `overlayMarksByZi` / `borrowedByZi` / `houseNameByZi` 三个可选 prop：
  角标（气数 / 太岁 / 太极）、空宫「借：星名…」（opacity 0.45）、活盘重排后的人事宫名。
- `ZiWeiLuckPanel` 新增 `overlayExtras`：`childLimit` 开才显示童限轴、`zhongxian` 开才在所选大限下画四段中限
  （各 2.5 年，宫位沿本大限宫，与 `ziweiCore.zhongxianOf` 同源）。
- 活盘点宫设/取消太极点，与参考端 `ZWChart.js:83` 同款（再点同一宫即取消）。
- 侧栏新增「流派叠层（显示）」小节：6 个开关 + 紫云关系人编辑器（生肖 / 角色 / 性别，可增删；
  关系人列表随盘存、不入预设比较，与 `ziweiPresets.js:6` 注释同口径）。

## 4. 验证

### 4.1 自动化

| 门 | 结果 |
| --- | --- |
| `npx tsc --noEmit` | 通过 |
| `npx vitest run`（web 全量） | **546 文件 / 全通过** |
| `npx vite build` | 通过 |
| `scripts/audit/ui-unification.mjs --check` | 5 门全 PASS，文档逐字符一致 |
| `scripts/audit/technique-dod.mjs --check` | 7 门全 PASS |
| `tests/zeri-original-source-parity.test.ts` | 9/9（含新登记的 `ziweiPresets.js`） |

新增/更新的测试：

- `tests/ziwei-school-preset-migration.test.tsx`（新增，8 例）—— 10 档逐档：值域合法、`presetOf` 原样读回、
  安星级判定正确、选档后对应开关真的点亮、中州派切逐字引擎且盘面确有差异。
- `tests/ziwei-no-dead-switches.test.tsx` —— 通用断言要求「每个可点击开关切换后盘面必须变化」。
  童限/三限只改运限页签，借宫/活盘/太岁入卦需前置数据，故把 5 个标签让开通用断言，
  **并新增一节逐标签行为证明 + 一节「白名单标签必须真在面板里」**（防白名单变成藏死开关的后门）。
- `tests/helpers/helpControlParity.ts` —— 按该表契约「界面已补上该控件时应删表项」，移除
  「流派叠层·显示」登记（此前登记为 drift「本仓不存在」）。

### 4.2 浏览器实测（内置浏览器，1600×1000）

| 预设 | 期望 | 实测 |
| --- | --- | --- |
| 三合派 | 无角标、`data-ziwei-engine=backend` | ✅ |
| 中州派 | 借宫开、切逐字引擎 | ✅（借宫 checked，engine=local-ts） |
| 河洛派 | 气数位开、官禄宫出「气数」角标、切逐字引擎 | ✅ |
| 紫云派 | 太岁入卦开、关系人编辑器出现；生肖设「午」→ 庚午宫出「太岁」 | ✅ |
| 沈氏派 | 三限开；运限页签出现中限1~4（5~7.5 / 7.5~10 / 10~12.5 / 12.5~15 岁） | ✅ |
| 透派 | 活盘开；点迁移宫（丁丑）→ 出「太极」角标且丑宫改名命宫、子→兄弟、亥→夫妻（逆布） | ✅ |
| 童限开关 | 运限页签出现童限轴（1~4 岁逐岁本命宫） | ✅ |
| 复位三合派 | 角标清空、engine 回 backend | ✅ |

本盘 12 宫皆非空宫，故「借宫」在该盘无借入行（数据依赖，非缺陷）；
空宫借对宫正曜的行为由 `tests/ziwei-no-dead-switches.test.tsx` 用带空宫的夹具覆盖。

### 4.3 视觉修正

侧栏通用样式对开关标签有 `white-space: nowrap; overflow: hidden`，叠层开关标签带括注较长，
首轮被裁成「河洛气数位（」这类残句。已为 `.ziwei-overlay-grid` 单独放开换行并改单列排布。

## 5. 未做（明确记录，非遗漏）

- 参考端 `ZiWeiInput.js:924-954` 的「流鸾流喜 / 流火流铃 / 流年神煞上盘」三开关本端仍无对应控件
  （不属十档预设的依赖项）。若要补齐，需先做流曜上盘渲染。
- 关系人列表未持久化到 `localStorage`（参考端用 `ziweiTaiSuiRelatives` 单独存）；
  本端存在会话内的 `schoolOptions` 里，随盘参数回显路径已接通。
