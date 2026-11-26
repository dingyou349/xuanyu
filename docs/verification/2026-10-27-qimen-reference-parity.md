# 奇门遁甲 · 与参考端逐项比对与修复（2026-10-27）

参考端：`C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows`
（前端 `astrostudyui` + Java 核心 19099 + Python kin 服务 19089）
本端：`horosa-mobile`（web 5173 + Rust 核心 8090）

用户口径：**奇门板块前后端与参考端有大量不一致，要深入修复**。本文记录查到的每一处分歧、
根因与修法，以及新增的机器门禁。

---

## 1. 先认清参考端的链路（这决定了「一致」是什么）

奇门是**混合链路**，判据在参考端 `astrostudyui/src/components/dunjia/DunJiaCalc.js`：

```
isKinqimenMode(t)      = (t === 3 || t === 5)          // 只有时家(3)/综合(5)可能走后端
qimenLocalOnlyOverrides(o)  // 七组后端不收的口径键，任一非缺省即列出键名
isQimenLocalRoute(o):
  !isKinqimenMode(o.paiPanType)                      → true（本地）
  o.school === '飞盘' || '混合' || o.qijuMethod==='shuzi' → true（本地）
  qimenLocalOnlyOverrides(o).length > 0               → true（本地）
  否则                                                 → false（后端）
```

- **走后端**（参考端称「转盘字节护栏」）：时家/综合 · 转盘 · 全缺省口径 → `fetchQimenPan` → `/qimen/pan`。
- **走本地**：年/月/日/刻/金函家、飞盘/混合、阴盘报数、七组本地专有口径任一非缺省 → 本地 `calcDunJia`。

参考端自带测试 `dunjia/__tests__/DunJiaCalc.test.js` 把这套判据逐条钉住（含
`[0,1,2,4,6].forEach(t => isQimenLocalRoute({...BASE, paiPanType: t}) === true)`）。

---

## 2. 查出的分歧与修法

### 2.1 路由：年家/刻家/金函家被错发到后端（影响最大）

本端 `web/src/platform/qimen/route.ts` **没有**复用参考端的判据，而是自己写了一套：

```ts
const PAIPAN_TYPE_TO_BACKEND_MODE = { 0:"year", 1:null, 2:null, 3:"hour", 4:"minute", 5:"overall", 6:"golden" };
if (backendMode === null) → 本地；否则 → 后端
```

于是 年家(0)/刻家(4)/金函(6) 被发去后端（`year`/`minute`/`golden` 模式），而参考端这三家一律走本地全盘
（各家局法 + 各柱锚点只在本地实现）。**两端算的根本不是同一张盘。**

修法：`resolveQimenRoute` 改为**直接委派** `DunJiaCalc.js::isQimenLocalRoute`（该文件本端逐字保留，
已核对 5 个路由辅助函数与参考端 `IDENTICAL`），并把 `localReason()` 按参考端分支顺序给出起因。
`PAIPAN_TYPE_TO_BACKEND_MODE` 保留全表（与参考端 `getKinqimenMode` 同形）但**不再用于路由判定**。

### 2.2 七组本地专有口径未参与路由

参考端把 `zhiShiType / zhirunLeapDays / godsPreset / jiGongMode / anGanMode / kongMarkBoth /
shiftPalace+shiftZhiFuMode` 七项纳入判据：任一非缺省 → 切本地。原因是后端 options 白名单不收这些键，
若仍走后端会「页面按缺省出盘、快照却标所选」。

本端完全没判这一条 → 用户改「值使取法 / 八神取神 / 中宫寄宫 / 暗干 / 空亡并标 / 移星重定」时，
界面显示的是**后端按缺省算的盘**，与所选不符。

修法：同 2.1，委派后自动覆盖；并新增按键分档的测试。

### 2.3 盘式飞盘/混合未切本地

参考端 `school ∈ {飞盘, 混合}` → 本地。本端把 `school` 直接发给后端。修法同上。

### 2.4 「maoshan / wurun 属本地口径」是错的

本端 `route.ts` 原写：

```ts
export const LOCAL_ONLY_QIJU_METHODS = ["maoshan", "wurun", "shuzi"];
export const BACKEND_QIJU_METHODS  = ["zhirun", "chaibu"];
```

实测两端后端**都认**茅山与无闰：

- 参考端 `astropy/websrv/webqimensrv.py:217`：`_qm_option_map = {chaibu:1, zhirun:2, maoshan:3, wurun:4}`；
- 本端契约 `rust/horosa-contract/src/lib.rs:178`：`QIJU_METHODS = [zhirun, chaibu, maoshan, wurun]`。

后果：选茅山/无闰时本端走本地引擎、参考端走后端 —— 两条链路结果不同。

修法：`LOCAL_ONLY_QIJU_METHODS = ["shuzi"]`（参考端唯一单列的本地起局口径），
`BACKEND_QIJU_METHODS` 补齐四项。

### 2.5 后端 23 点日界：`after23NewDay=1` + `lateZiHourUseNextDay=0` 这一格算错（198 个字段）

后端扫描（见 §3）发现 64 个组合里**只有这一格**不一致，且一错就是 198 个字段
（值符值使、天盘、九星、八门、八神全偏）。

实测参考端四格口径（1990-01-01 23:30，当日丙寅、次日丁卯）：

| after23NewDay | lateZiHourUseNextDay | 日柱 | 时柱 |
| --- | --- | --- | --- |
| 1 | 1 | 丁卯 | 庚子 |
| 1 | 0 | 丁卯 | **庚子** |
| 0 | 1 | 丙寅 | 庚子 |
| 0 | 0 | 丙寅 | 戊子 |

即**两条轴相互独立**：日柱只随 `after23NewDay`；时干取「进位日子时干」当 `a || l` 为真，
只有 `a=0 && l=0` 才用当日子时干。

本端 `horosa-bazi` 的时干只随 `lateZiHourUseNextDay`（**八字口径**），故 `a=1,l=0` 算成当日子时干 ——
与参考端差一个字，进而把整盘带偏。

根因旁证：`rust/horosa-qimen/src/qimen_native_birth.rs` 的金标测试里**显式跳过**了这一格：

```rust
if row["options"]["after23NewDay"]==1 || row["options"]["lateZiHourUseNextDay"]==0{continue}
```

夹具的 23h 各「开关变体」行不是独立录制的（同一 (date, 盘家) 下 `a=1,l=1` 与 `a=0,l=0` 给出同一个时柱、
缺省行又是另一个），所以拿它们当期望值会把实现钉在错口径上 —— skip 本身没错，但**没有别的门禁补上这一格**。

修法：在 `qimen_native_birth.rs` 里按 kinqimen 口径补算该格（仅 `hour==23 && a && !l` 时，
用 `lateZiHourUseNextDay=true` 重取一次时柱），并：

- 新增 Rust 单测 `qimen_hour_pillar_follows_kinqimen_day_boundary_rule`（期望值取自参考端实测）；
- 新增 `qimen_day_boundary_switches_are_noop_outside_23h`（非 23h 两开关无作用）；
- 把原 skip 的注释改写为「夹具不可用 + 权威校验在何处」，不删守卫、补真门禁。

修后重扫：**64/64 组合逐字段一致**。

---

## 3. 新增的机器门禁

| 门禁 | 位置 | 作用 |
| --- | --- | --- |
| 后端选项扫描 | `scripts/audit/gen-qimen-options-sweep.mjs` | 同时打参考端 kinqimen(19089) 与本端 Rust(8090)，逐字段比对；不一致即失败且**不落盘**。64 组合 = 2 时刻 × {时家,综合} × 4 起局法 × 2 日界开关 × 2 晚子时开关 |
| 离线复现 | `web/tests/qimen-options-sweep-parity.test.ts` | 消费金标 `web/tests/fixtures/qimen-options-sweep-golden.json`，逐字段断言 + 23 点四格四柱专项 |
| 路由判据 | `web/tests/qimen-mode-routing.test.ts` | 按参考端 `isQimenLocalRoute` 全分支（盘家/盘式/口径/本地专有键/后端不可用） |
| 重算链路 | `web/tests/qimen-mode-hook-routing.test.tsx` | 端到端：哪些组合**不发**核心请求、哪些发且 body 只含白名单键 |
| Rust 侧 | `rust/horosa-qimen/src/qimen_native_birth.rs` 两个新单测 | 23 点四格时柱/日柱、非 23 点无作用 |

生成命令：

```
node scripts/audit/gen-qimen-options-sweep.mjs          # 需 19089 与 8090 在跑
```

---

## 4. 选项表逐项比对（参考端 vs 本端）

用脚本把参考端 `DunJiaCalc.js` 的 29 张 `*_OPTIONS` 表与本端 `platform/qimen/DunJiaOptions.js`
逐表比对（忽略注释与空白），查出两处**真实差异**：

1. **`YIXING_OPTIONS`（移星宫数）本端只有 0..4，参考端 0..7** —— 少了「顺转五/六/七宫」。
   引擎侧 `normalizeShiftPalace` 接受 0..7、`rotateOuterMapByShift` 是通用环旋转，0..7 全部可用，
   属选项表被截断。**已补齐。**
2. **盘家下拉本端 7 项（多「综合排盘」），参考端 6 项** —— 参考端 `PAIPAN_OPTIONS` 里 5 被显式注释掉：
   「综合(5):暂无确切算法,不暴露(引擎/后端分支保留,待校准后再开)」。**已按参考端收敛为 6 项**
   （引擎与后端对 5 的支持保留，只是不在下拉暴露）。

其余 27 张表**值完全一致**（差异仅为注释位置）。

### 4.1 一处探针假象（非缺陷）

首次扫描时本端「盘家下拉出现两次」。实为 `QiMenNinePalaceBoard` 在 `showDrawer` 为真时用
`createPortal` 再渲一份设置栏（移动端抽屉），而 `showMobileQiMenDrawer` 默认 `false` ——
是探针点了开抽屉的按钮造成的，**桌面端 DOM 里只有一份**。

### 4.2 一处非缺陷差异

时间步进：参考端 5 档（年/月/天/小时/四分钟），本端 7 档（四分钟/一分钟/十分钟/一小时/一天/一月/一年）
——本端是**超集**，能力不缺。未改动；若要严格同形可另行收敛。

---

## 5. 本地算法核心的等价性

`DunJiaCalc.js` 本端是**重构过的**（选项表外移到 `DunJiaOptions.js`、`LRConst` 内联、
新增 `buildQimenShaSha`/`buildLocalJieqiYearSeed`），不能靠哈希判定。逐函数比对结果：

- **107 个函数与参考端逐字一致**；
- 仅 3 个不同：`fetchQimenPanRaw`（后端取数，本端已移至 route 层）、`parseDateTime`（本端为**超集**：
  额外接受字符串入参并把 `HH:mm` 补成 `HH:mm:ss`，核心 `parseDateParts` 同源）、
  `buildQimenShenSha`（逐行相同，此前报 DIFF 系重名函数导致的重取样假象）；
- 参考端另有 3 个函数（`qijuMethodOptionsFor` 等）在本端移到了 `DunJiaOptions.js`；本端多 1 个
  `buildLocalJieqiYearSeed`（自 utils 移入）。

结论：**本地这半边与参考端等价**，此前的「大量不一致」来自 §2 的路由与日界口径。

---

## 6. 验证

| 项 | 结果 |
| --- | --- |
| 后端选项扫描（参考端 kinqimen vs Rust） | **64/64 组合逐字段一致** |
| 奇门 BFF 金标（148 例） | 通过 |
| `cargo test -p horosa-qimen -p horosa-contract` | 89 + 54 通过 |
| 奇门 web 测试（19 文件） | 232 通过 |
| `tsc --noEmit` | 干净 |

### 6.1 金标未覆盖此缺陷的原因（供后续补测参考）

`rust/server-rs/tests/goldens/qimen.json.gz` 148 例里有 43 例是 23 点档，但**没有一例携带
`after23NewDay` / `lateZiHourUseNextDay`** —— 录制时只用了缺省口径。故该缺陷对金标完全隐形。
新的扫描门禁专门把这两个开关的四种组合 × 两个时刻都录了进去。

---

## 7. UI 差异（用户第二轮反馈：图1 重构端 / 图2 参考端）

用户指出「遁甲这个技法当前的 UI 差异还没修复」。实测后定位到**一个把整页布局压垮的真实缺陷**，
外加两处信息/选项层面的收敛。

### 7.1 三栏与九宫盘被「核心分段」挤成 0 高度（主因）

现象：结果页只看到「核心分段（起盘/值符值使/九宫/马星/长生运）」的文字卡，
**看不到九宫盘、左栏设置、右栏信息** —— 而 DOM 里它们都在。

实测（1600×900）：

| 元素 | 高度 | 说明 |
| --- | --- | --- |
| `.qimen-triple-layout` | **0** | `flex:1 1 auto` + `overflow:hidden`，被同级挤成 0 |
| `.horosa-dunjia-settings-stage` / `center-stage` / `info-stage` | 各 **30** | 三栏一起被压 |
| `.horosa-dunjia-grid` | 479 | 盘面本身渲染了，但被父级 `overflow:hidden` 裁掉 |

根因：`QiMenNinePalaceBoard` 把「核心分段 / 综合家族」这一块（task-27 加的补充渲染）
放在**三栏容器的同级**，而三栏容器在 flex 列里是 `flex:1 1 auto`；补充块内容高（5 张卡），
flex 收缩把三栏压到 0。**验证**：把 `.qimen-core-sections` 临时 `display:none`，三栏立刻恢复 445px。

修法：把补充块（核心来源 / 核心分段 / 综合家族）移进**右栏滚动容器内部**
（`QiMenLensSidebar` 新增 `children` 出口）。信息一条不少，三栏恢复正常，页面无整体滚动。

### 7.2 盘面底部被裁：格子高度按 `17vh` 固定

三栏恢复后中列高 485px，而盘面需要「盘头 192 + 格网 479」= 564px（`scrollHeight 564 > clientHeight 485`），
且盘壳自身也在裁（`clientHeight 285 < 格网 479`）。

根因：`.horosa-dunjia-cell { height: clamp(140px, 17vh, 214px) }` —— 900px 视窗下每格 153px、
三行 479px，与「列高减去盘头」的剩余空间无关，必然溢出。

修法（`metaphysics.css`，**限定 `@media (min-width:1281px)`**）：格网 `height:100%` +
`grid-template-rows: repeat(3, minmax(0,1fr))`，格子 `height:auto` —— 盘面按可用高度均分，
窗口更高格子自然变大，列高不足时也不裁。窄屏（≤1280px）三栏纵向堆叠、中列是 `height:auto`，
若套用 `height:100%` 会因格内元素全为绝对定位而塌成 0，故窄屏保持原固定格高（实测 1024px 下 9 格仍 153px）。

### 7.3 上方两块页级 chrome 已按用户要求整块移除

盘面要 564px、中列只有 485px，另一半原因是上方两块**参考端没有的**页级区块：
`ResultShell` 统一工具条（复制结论 / 导出 TXT / 重算）与「奇门九宫」标题行
（英文眉标 `SAN SHI · QI MEN DUN JIA · LUO SHU 9 PALACES` + 副标题 + 局法说明 + 盘式切换）。

用户第二轮反馈「图中框选的部分可以去掉」，故：

- 工具条：`tools={false}`。功能去处 —— 重算＝左栏「起盘」；导出全盘文字＝右栏「全盘原典文字」卡；
  复制结论在本页不再有入口（若后续需要，建议并入技法页头而非恢复整条）。
- 标题行：整行删除。标题在技法页头已有、盘头自带日期与四柱，属重复。
- **局法追溯文案不丢**：改挂盘式标签的 `title` 悬停说明（`QiMenHeroStrip` 的 `boardTagTitle`），
  内容（核心对 maoshan/wurun 标签的归一说明）一字不变，只是不再占版面。

效果：中列高度 485 → **890px**，格子 103 → **198×215**，盘面完整无裁切；
`documentElement.scrollHeight === innerHeight`（无页面滚动）。

### 7.3.1 视图切换条与「宫位流式卡」已删除（用户第二轮追加要求）

用户第二轮追加：「框选的这个地方去掉，只使用九宫方阵，宫位流式卡去掉并删除对应功能」。
按**删除功能**（而非上一步的「挪进盘头」）执行：

- 删文件 `web/src/renderers/qimen/QiMenStreamView.tsx`（91 行，仅被棋盘引用）；
- `QiMenNinePalaceBoard.tsx`：去掉 `QiMenStreamView` import、`viewMode` state、整块切换条 JSX、
  以及 `viewMode === "matrix" ? … : …` 分支 —— 盘面**恒为九宫方阵**；
- `QiMenHeroStrip.tsx`：删掉上一步为承载切换条而加的 `controls` 插槽（保留 `boardTagTitle`）；
- `metaphysics.css`：删掉流式卡专用样式（`.qimen-stream-list` / `.stream-card*` /
  `.stream-grid-metrics` / `.stream-interaction-box`）——已确认 `PdCardsView` 用的是
  `pd-event-stream-card`，与本组无重叠；
- 测试：`qimen-matrix.test.tsx` 的「在九宫方阵盘与宫位流式卡之间无缝切换」用例删除，
  换成「盘面只有九宫方阵一种呈现，且不再有视图切换条」。
- 棘轮：原生 `<button>` 1035 → **1032**，`ui-unification --write` 已把该下降记入 board 文档。

内置浏览器实测（结果页）：`盘式切换` / `宫位流式卡` / `九宫方阵盘` 按钮计数均为 **0**，
`奇门九宫方阵盘` grid = 1，右栏「导出奇门全盘完整文字」仍在（=1）。

### 7.4 收敛项（同 §4）

- 盘家下拉 7 → **6** 项（去掉参考端刻意不暴露的「综合排盘」）；
- **输入表单的「起盘方式」也去掉 overall（综合排盘）** —— 同一条参考端理由；契约仍接受 `overall`，
  只是前端不再给入口（结果面板与输入表单两处口径一致，都是 6/4 项、均无综合）。
- 移星补齐 **顺转五/六/七宫**（0..7 全档）；
- 「源码试算」面板的排盘家列表不再靠数组下标映射，去掉那个必然报错的「综合」。

### 7.4.1 已撤掉表单的「起盘方式」，只留盘家一处（用户决定）

按用户要求收敛为**单一选择器**：结果面板左栏的「排盘」（盘家 `paiPanType`）。

- 模块表单（两条来源都改）：
  - 后端目录 `rust/horosa-service/data/modules.json` —— 前端实际取的是它（`/modules` 静态文件直出）；
  - 离线兜底 `web/src/components/moduleForm/completeModuleDirectory.ts`。
  两处都删掉 qimen 的 `qimenMode` 字段（连带其中的「综合排盘」选项）。
- `web/src/platform/qimen/qimenAdapter.ts`：本地链路原先读表单的 `qimenMode` 当上报 `mode`，
  改为**按盘家推导**（复用 `route.ts::paiPanTypeToBackendMode`），否则撤掉字段后会恒报 `hour`。
- 验证：内置浏览器实测输入表单「起盘方式」与「综合排盘」计数均为 **0**，「定局法」保留；
  `/modules` 返回的 qimen `optionFields` = `["qijuMethod","school"]`；Rust `horosa-service` 测试全绿。

**已解决**：此前「表单改了起盘方式、后端盘不变、本地盘变」的两套口径不同步问题，随字段撤除消失。

### 7.3.2 来源说明一律不上屏（用户第三轮要求）

用户第三轮：「整条去掉，只要计算结果和参考端一致即可，**无需说明计算来源**」。

本端原先把「这张盘不是核心算的」标在**三处**，全部移除：

| # | 位置 | 原样 | 处理 |
| --- | --- | --- | --- |
| ① | 页顶可关闭提示条（`role="status" .xy-notice`） | 「月家盘由本地引擎计算（核心只承接时家/综合的转盘默认口径，其余盘家走本地），结果来源标注为本地引擎。」 | `useTechniqueCalculation` 的 qimen 分支不再 `setNotice` 来源说明 |
| ② | 右栏「核心来源：kinqimen-core-…（时家奇门）」一行 | `.qimen-core-provenance` | 删除该行（`corePan.sections` 面板保留 —— 那是真实数据） |
| ③ | 技法页头盘名后缀 | 「奇门遁甲**（本地引擎）**」 | 去掉后缀，盘名恒为「奇门遁甲」 |

**保留**（有意，非来源说明）：

- **核心请求失败**的提示仍会上屏（「…（核心请求失败，已改用本地引擎）」）—— 那是真实故障，
  静默失败比缺一条来源说明严重得多。
- 出处仍在**数据**里可查：`result.provenance`（`source: local-original-engine` / `reason` / `note`）
  与 `coreVersion: local-original-engine-1.0`。只是不渲染。
- `describeQimenRoute()` 保留：仍被 `buildBackendQimenParams` 的守卫报错与 `provenance.note` 使用。

测试同步：`qimen-mode-hook-routing` 的月家用例改为断言「没有弹出任何来源说明」（注意每次重算开头
会 `setNotice("")` 清空，不能断言「从未调用」）；`qimen-core-render` 断言 `奇门核心来源` 已不存在；
`qimen-mode-routing` 的盘名断言反转为 `not.toContain("本地引擎")` 并补验 `provenance`/`coreVersion`。

内置浏览器实测（切到月家后）：`.xy-notice` = 0、`奇门核心来源` = 0、页头标题块 = 「奇门遁甲 /
奇门遁甲匿名排盘」、九宫方阵 grid = 1、盘式标签 = 「月家·转盘（符头）」。

### 7.3.3 「奇门全模式案例库（本机）」整块移除（用户第四轮要求）

左栏 `QiMenSettingsSidebar` 底部的案例库折叠块（`<details data-testid="qimen-archive-fold">`）
按用户要求整块去掉，并**连功能一并删除**（参考端左栏也没有这一块；它的保存/载入走应用级档案）：

| 删掉的东西 | 位置 |
| --- | --- |
| 折叠块 JSX（案例名称 / 保存当前完整九宫案例 / 已有案例 / 按原始参数重算恢复 / 更名 / 以当前实盘更新 / 删除 / 导入 JSON / 导出 JSON / 迁入旧版金函案例库 / 状态行） | `QiMenSettingsSidebar.tsx` |
| 状态与处理器约 130 行：`archive` / `archiveId` / `archiveName` / `archiveStatus` / `archiveOpen` / `selectedArchive` + `save`/`restore`/`rename`/`update`/`import`/`export`/`delete`/`migrateLocalJinhanArchive` | 同上 |
| `readQimenArchive()` 与 `QiMenSavedCase` 类型别名 | 同上 |
| `useMinWidth` / `QIMEN_WIDE_QUERY` 的引入（只服务于案例库折叠态） | 同上 |
| 文件 `src/renderers/qimen/useMinWidth.ts`（仅被上述引入使用） | 删文件 |
| 测试 `tests/qimen-windows-archive-ui.test.tsx`（专测该 UI） | 删文件 |
| `tests/qimen-all-mode-settings-source.test.tsx` 中 6 个依赖案例库的用例（案例库增删改查、旧金函迁移、参数回显等），保留 2 个不依赖它的用例 | 该文件 177 → 71 行 |

**保留**：`src/platform/qimen/qimenArchiveCodec.ts` 及其单测 `tests/qimen-windows-archive-codec.test.ts`
—— 它是自洽的编解码模块（Windows 旧版 JSON 格式），删它属于更大的决定，用户没提；但它现在
**已无 UI 引用**，留作待决。

棘轮：原生 `<button>` 1035 → **1025**（↓10），`ui-unification --write` 已记账。

内置浏览器实测：`qimen-archive-fold` = 0、`奇门全盘家案例管理` = 0、「保存当前完整九宫案例」按钮 = 0、
「奇门全模式案例库（本机）」文字 = 0；左栏只剩「起盘 / 保存」，九宫方阵 grid = 1。

---

## 8. 全技法逐选项比对：探针现状与一处已核实差异（2026-10-27 第二轮）

用户要求「参考端也用内置浏览器打开，然后逐一对比参考端和重构端，各个技法各个选项下的变化」。

### 8.1 已做的比对基础设施修复

- `scripts/audit/technique-parity-probe.mjs` 的 `--only` **两端键不匹配**：本端用英文 id（`dunjia`）、
  参考端用中文标签（`遁甲`），而 `--only dunjia` 在参考端被过滤成空集 → **参考端整侧静默不出数据**
  （表现为「参考端抓不到」）。已改为按两端同序清单配对翻译，两个键都认。
- 控件标签解析加了多级回退（`aria-label` → `aria-labelledby` → antd `.ant-form-item-label` →
  逐级 `<label>` → 前兄弟短文本 → 容器内文本节点），并按「标签+值+类型」去重（移动端抽屉会把
  同一控件渲染两份，重复计数会让「仅本端有控件」虚增）。

### 8.2 现状：**本轮扫描结果不可作为结论**（勿引用其 diff）

27 技法 × 两端跑完后核对，发现两类提取缺陷，使 diff 不可信：

1. **参考端（antd）控件标签仍读不准** —— 大量落成「未标注#N」或把「标签+当前值」黏成
   `排盘时家奇门`；报告于是把「时间步进」与「流派预设」这类**不同控件**错位配成一对来 diff。
2. **本端有 14 个技法采到 0 个控件**（六爻 / 六壬 / 3D星盘 / 辅盘 / 黄历 / 三式 / 太乙 / 风水 /
   AI分析 / 天文馆 / 辅助 / 数据库 / 择日 / 其他），而参考端有十几个 —— 这些面板**确实存在**
   （例如太乙左栏有 12 个下拉），是探针的进入流程没驱动到结果态，不是真缺失。

要让这份比对可信，探针还需：按端各写一套标签解析器、按端各写展开策略（antd `.ant-collapse-header`）、
为需要交互才出面板的技法补进入流程。**在此之前，本文不引用该扫描的任何 diff。**

### 8.3 一处**已独立核实**的差异：时间步进的单位下拉

该差异在 5 个技法（占星 / 八字 / 印占 / 塔罗 / 分至）的扫描里重复出现，且已用内置浏览器在两端各自实测：

| | 参考端 | 本端 |
| --- | --- | --- |
| 占星 时间步进 | 年 / 月 / 天 / 小时 / 四分钟（5 档） | 1分钟 / 5分钟 / 10分钟 / 30分钟 / 1小时 / 1天 / 1月 / 1年（超集） |
| **遁甲 时间步进** | `− [四分钟 ▾] +`（**有单位下拉**） | 只有 `−4分 / +4分` 两个按钮（**无单位下拉**） |

即：占星一类是「本端档位更多（超集，能力不缺）」；**遁甲是参考端有的单位下拉本端没有**——
用户无法按天/月/年步进。这条是实测结论，可作修复依据。

实测方式（内置浏览器，非探针）：参考端展开 `.ant-select` 读 `.ant-select-item-option-content`
得 `["年","月","天","小时","四分钟"]`；本端读 `.horosa-dunjia-settings-stage` 内 button 与 select，
时间行只有 `-4分`/`+4分`，无单位选择控件。

### 7.5 仍未对齐（未改，供决策）

| 项 | 参考端 | 本端 | 说明 |
| --- | --- | --- | --- |
| 底部「快捷功能」栏 | 起局 / 此刻起局 / 保存 / 载入 / AI 助手 | 无（动作在页头与左栏） | 本端把动作收进了技法页头，属既定统一化方向 |
| 顶部工具条 | 无（AI 导出在顶栏） | 复制结论 / 导出 TXT / 重算 | 参考端无此条 |
| 时间步进档位 | 年 / 月 / 天 / 小时 / 四分钟（5 档） | 四分钟 / 一分钟 / 十分钟 / 一小时 / 一天 / 一月 / 一年（7 档，超集） | 能力不缺 |

### 7.6 验证

| 项 | 结果 |
| --- | --- |
| 三栏 + 九宫盘可见 | 1600×900 与 1920×1080 实测三栏各 485/563px、格网 9 格完整、无裁切 |
| 窄屏未回归 | 1024×900 实测 9 格仍 153px，无塌陷 |
| 页面整体滚动 | `documentElement.scrollHeight === innerHeight`（无多余滚动） |
| 奇门 web 测试 | 232 通过（19 文件） |

