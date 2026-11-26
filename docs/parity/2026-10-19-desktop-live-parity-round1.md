# 与星阙桌面端（运行中）逐功能比对 · 第 1 轮

- 时间：2026-10-19（Asia/Shanghai）
- 对象：用户已打开的 **星阙桌面端**（Electron，`Horosa.exe`，bundle v3.11.3；窗口标题「星阙 - 玄学与星座云平台」）
- 本仓：`horosa-mobile`（web/Tauri + 固定核心）
- 结论：**尚未全部一致**；已定位首批差异并修复 1 项（八字节气天数口径）。余项按 P0/P1/P2 列在文末。

## 一、如何"操作"桌面端（可复跑）

桌面端渲染器是 Umi 打包的静态站点 + 内嵌运行时（Python 图表核心、Java 后端）：

| 部件 | 事实 | 位置 |
|---|---|---|
| 渲染器入口 | `file:///…/rt/bundle/dist-file/index.html?srv=<java>&chartSrv=<python>&kentangSrv=<python>` | `<HorosaDesktop>/embedded-runtime/2e01b672…/rt/bundle/dist-file/index.html` |
| Java 后端 | `http://127.0.0.1:9999`（`/horosaIdentity` 可探测，proto 2） | 进程 `java.exe`（embedded-runtime） |
| Python 图表核心 | `http://127.0.0.1:8899`（`/healthz` = `{"ok":true,"service":"chart","pdSyncRev":"pd_method_sync_v15"}`） | 进程 `python.exe`（embedded-runtime） |
| 运行时版本 | `payloadId=2e01b672faf2cbee4145dba1e1bc4453d2a69eba`，prepared `2026-10-03` | `<HorosaDesktop>/.runtime-fast-path.json` |
| UI 构建 | commit `b8a26e17…`，built `2026-10-01` | `<rt>/bundle/dist-file/build-info.json` |

三种操作方式（均已实测）：

1. **无头 Chrome 加载同一份打包 UI**（最有效）：`scripts/audit/xq-desktop-probe.mjs`
   - 用 CDP 打开 `file://` 入口并带 `srv/chartSrv/kentangSrv` 参数（与 Electron main 的 `getRendererIndexUrl()` 同构）；
   - 页面完整渲染、真实出盘；可点击「选择功能模块」、逐模块截图、抓 DOM 快照；
   - `Network.enable` 可抓到桌面端自己发出的核心请求（请求/响应体为加密信封）。
2. **窗口截图**：`PrintWindow`（user32 + GDI）抓真实窗口，1936×1048 清晰可读。
3. **核心 API 探测**：`/horosaIdentity`、`/healthz` 等明文端点可直接对拍；业务接口需加密/签名，故首轮数值对比走「页面渲染值」层。

复跑示例：

```powershell
node scripts/audit/xq-desktop-probe.mjs --width 1440 --height 900 --wait 7000 \
  --steps-file scripts/audit/xq-steps-mingpan.json \
  --out .artifacts/xq-desktop/mingpan-report.json \
  --capture .artifacts/xq-desktop/mingpan-network.json
```

## 二、桌面端模块盘点（27 个模块 / 3 组，实测）

「选择功能模块」弹层分三组（`命盘与推运` / `易与三式` / `工具工作台`）：

| 组 | 模块（页签数） |
|---|---|
| 命盘与推运（10） | 占星(7)、星运(28)、八字(单页)、紫微(4)、七政(6)、印占、辅盘、合盘、数算、其他 |
| 易与三式（9） | 三式、六壬、遁甲、六爻、太乙、分至、风水、塔罗、其他 |
| 工具工作台（8） | 天文馆、黄历、辅助、玄学史、3D 星盘、数据库、择日、小工具 |

逐模块页签全量见 `.artifacts/xq-desktop/desktop-inventory.json`；截图在 `.artifacts/xq-desktop/mods/*.png`。

### 与本仓移动端覆盖对照（首轮）

| 桌面端 | 本仓 | 判定 |
|---|---|---|
| 占星（信息/相位/行星/古典/可能性/格局/埃及） | 占星星盘（对应页签基本齐） | ✅ 基本对齐 |
| 星运（28 页签：赤纬推运/恒星推运/主限/界推运/法达/太阳弧/返照…） | 星运工作台（页签数量少于桌面端，需逐项核对） | ⚠️ P1 待核 |
| 八字（单页：四柱/藏干/神煞/大运/流年/流月/流日/五行力量/格局·用神/月令司令） | 四柱八字（简盘/细盘/古法盘 + 信息面板） | ⚠️ 字段覆盖待逐项核 |
| 紫微（命盘/格局/资料参考/运限） | 紫微斗数 | ✅ 基本对齐 |
| 七政（概览/星曜/宫限/神煞/格局/相位） | 七政四余 | ✅ 基本对齐 |
| 印占 / 辅盘 / 合盘 / 数算 / 其他 | 印占有；辅盘、数算无同名入口；合盘拆为比较盘/组合盘 | ⚠️ P1 |
| 易与三式 9 项 | 三式合一/六壬/奇门/六爻/太乙/分至/风水/塔罗 均有 | ✅ 模块级对齐 |
| 工具工作台：天文馆/黄历/3D 星盘/择日 | 3D 真实天文馆/农历月历/三维星图/择日 | ✅ 有对应 |
| 工具工作台：辅助/玄学史/数据库/小工具 | 无同名模块入口（玄学、书库、数据为平级导航） | ❌ P2 缺口 |

> 信息架构差异：桌面端为「三组模块 + 全局模块选择器 + ⌘K 搜索；顶栏 AI导出/设置/帮助；底部 8 个快捷功能」；本仓为「底部 8 项导航 + 门户 57 模块平铺」。属结构性差异，非单点 bug。

## 三、算法对拍首例：八字（同一起盘参数）

输入（桌面端默认「此刻」，从页面读取）：`2026-10-19 04:05:48`，地点 `119°19′E · 26°04′N`（119.3167 / 26.0667），时区 `+08:00`，男，真太阳时。

| 字段 | 星阙桌面端页面 | 本仓固定核心（`/charts/calculate` kind=bazi） | 判定 |
|---|---|---|---|
| 四柱 | 丙午 / 戊戌 / 丙寅 / 庚寅 | 丙午 / 戊戌 / 丙寅 / 庚寅 | ✅ 一致 |
| 农历 | 二〇二六年九月初十 | 2026 年九月 初十（`nongli` 同值） | ✅ 一致 |
| 真太阳时 | `04:18:00`（输入 04:05:48） | `04:17:28`（输入 04:05:16） | ✅ 一致：两者偏移均为 **+12 分 12 秒**（732s），此前"差 32 秒"是**输入秒数不同**造成的误判，已更正 |
| 节气天数 | `寒露后第12天` | `寒露后第11天` | ❌ 已修（见下） |
| 藏干/神煞 | 丁劫/己伤/戊食…；羊刃、月德贵人… | 核心 `fourColumns[*].stem.goodGods/badGods` 等 | ⏳ 待逐项比对 |
| 大运/流年/流月/流日 | 起运 2026，交运 2033-04-29 04:18；逐年列表 | 核心 `direction`/`smallDirection`（结构待核） | ⏳ 待逐项比对 |
| 五行力量 / 格局·用神 / 月令司令 | 木16.3% 火38% 土30.2% 金15.5% 水0%；食神格；司令 丁… | 本仓由前端本地引擎（`platform/zeri/baziLunarLocal`）出 | ⏳ 待逐项比对 |

### 已修复 1：节气天数口径（含头计日）

- 事实：桌面端前端口径 = `出生时刻与交节时刻的整日差 + 1`（交节当天=第 1 天）。
  - `2026-10-19 04:05:48`，寒露 `2026-10-08 14:29:17`（lunar-javascript）→ 整日差 11 → 显示 **第 12 天**。
  - 固定核心 `nongli.jiedelta` 为非含头口径 → **第 11 天**；本仓八字页原样显示核心值。
- 证据：桌面端 `rt/bundle/dist-file` 的 `horosa-uber.jar` 内**不含**「后第」字符串（`NongliHelper.class` 仅出现在本仓旧核心），说明该字段本应由前端计算；本仓 `platform/zeri/baziLunarLocal.js` 的原版公式与桌面端一致（实测同为第 12 天）。
- 修复：新增 `web/src/renderers/baziJiedelta.ts`（`resolveBaziJiedelta`，仅 +08:00 且可解析时重算，否则回退核心字符串，不伪造）；
  `BaZiResultStudio` 改用该值；新增 `web/tests/bazi-jiedelta-desktop-parity.test.ts`（5 例，含交节当天=第 1 天、非东八区回退）。
- 结果：`tsc --noEmit` 0；该测试 5/5 通过。

## 四、根因：核心版本漂移（本仓核心 ≠ 桌面端运行核心）

| 项 | 本仓 | 桌面端运行中 |
|---|---|---|
| 核心指纹 | `90269b7e14cece…`（`.runtime/active-core.json`） | `2e01b672faf2cbee…`（`.runtime-fast-path.json`，prepared 2026-10-03） |
| `horosa-core.jar` sha256 | `2C91DF8305471892…` | `75F07949A7883AC3…` |
| jar 大小 | （本仓快照） | 334,030,893 bytes |
| 类差异示例 | 含 `NongliHelper` 的「后第」字符串 | 不含该字符串 |

这解释了真太阳时 32 秒差、节气天数差等数值类差异，也意味着**只改前端只能修显示口径**；要整体对齐需把本仓快照升级到桌面端当前 runtime（`scripts/import-core.py` 重新导入 + 切换 `.runtime/active-core.json` + 重启核心 + 跑 `verify-modules` 39 模块验收，失败可回滚 active-core.json）。

## 五、后续（按优先级）

- **P0**：核心刷新（对齐 `2e01b672`）→ 重跑 39 模块 verify；重点复核真太阳时/节气/起运等数值。
- **P1**：星运 28 页签逐页签比对；八字字段逐项（藏干/神煞/大运/五行/格局/司令）；合盘/辅盘/数算入口与页面结构。
- **P2**：工具工作台缺口（辅助/玄学史/数据库/小工具）与本仓导航对齐方案。

## 六、可复跑产物

- 探测工具：`scripts/audit/xq-desktop-probe.mjs`
- 模块步骤：`scripts/audit/xq-steps-{mingpan,yi,tools}.json`
- 桌面端抓取：`.artifacts/xq-desktop/{mingpan,yi,tools}-report.json`、`desktop-inventory.json`、截图 `mods/*.png`
- 八字对拍：`.artifacts/xq-desktop/bazi-desktop-body.txt`、`bazi-mobile-core.json`、`bazi-parity-mobile.json`

## 七、第 2 轮补充（同日 04:2x）

### 7.1 更正：真太阳时一致（此前误判）

桌面端输入 `2026-10-19 04:05:48` → 真太阳时 `04:18:00`；本仓核心输入 `04:05:16` → `04:17:28`。
两者都是 **+732 秒**（12 分 12 秒），公式一致。第 1 轮把它列为 32 秒差是拿不同秒数的输入对比所致，已在本表更正。

### 7.2 八字派生段：本仓本地原版引擎与桌面端 1:1

用本仓 `platform/offline/offlineBazi.computeBazi`（原版 `utils/baziLunarLocal` 移植）按同一输入
（`2026-10-19 04:05:48 / 119.3167E / 26.0667N / +08:00 / 男 / timeAlg=0`）计算，与桌面端页面逐项对照：

| 字段 | 桌面端 | 本仓本地原版引擎 | 判定 |
|---|---|---|---|
| 四柱 | 丙午/戊戌/丙寅/庚寅 | 同 | ✅ |
| 真太阳时 | 04:18:00 | 04:18:00 | ✅ |
| 节气天数 | 寒露后第12天 | 寒露后第12天 | ✅ |
| 五行力量 | 木16.3% 火38% 土30.2% 金15.5% 水0% | 同（分数 200/465/370/190/0） | ✅ |
| 日主旺衰 | 火「中和」，同党 54.3% | 同 | ✅ |
| 三维 | 失令(囚)·得地(4根)·得势(1透) | 同 | ✅ |
| 格局 | 食神格（月令食·本气透干；相神金透干(庚)得力） | 同 | ✅ |
| 月令分野 | 节后 10.6 日 · 丁司令 / 中气辛 / … | `fenYe` 含 ruler 丁 与轮值段 | ✅（数值同源） |

结论：**本仓本地原版引擎 = 桌面端前端引擎**；差异只出现在「Web 走后端固定核心」这条链路上——核心不返回
`wuxingStat/gejuYongShen/fenYe/mangpai`，各面板只能退回前端默认口径，AI 快照还会把这些段落标「未取数」。

### 7.3 已修：Web 后端模式的八字派生段补齐（`f26f816` 之后由本轮提交）

- 新增 `web/src/platform/bazi/baziLocalDerived.ts`：`mergeBaziLocalDerived`
  - 只补核心缺失的 `wuxing/wuxingStat/geju/yongshen/gejuYongShen/fenYe/mangpai/dayun`；
  - **不覆盖**核心四柱/农历/大运等权威字段；
  - **四柱一致性闸门**：本地与核心四柱逐柱相同才合并，否则拒绝并记录 `skipped=pillar-mismatch`；
  - 表单 `options` 里的排盘口径（`cangVersion/fenyeVersion/phaseType/…`）按「options 打底、顶层优先」透传，
    避免静默退回缺省；
  - 合并结果写 `bazi.localDerived`（source/engine/fields/note），可审计、不冒充核心。
- 接线：`useTechniqueCalculation` 通用计算链 `targetKind === "bazi"` 时合并后再 `openResult`。
- 测试：`web/tests/bazi-local-derived-desktop-parity.test.ts`（5 例：数值对齐、四柱闸门、口径透传、非八字/缺 bazi 原样返回）。

### 7.4 观察：本仓八字结果页本身已有派生面板

`BaZiAppInfoPanel` 在 `wuxingStat/gejuYongShen` 缺失时会用 `computeWuxingStrength(four)` 兜底计算并展示
（390px 实测：五行力量/格局用神/月令分野/神煞吉凶/三元命身 均在），但其兜底忽略用户所选口径，
且 AI 快照按缺口写「未取数」。本轮合并让「展示值 / AI 快照 / 桌面端口径」三者统一。
