# horosa-mobile 移动端布局/适配缺陷审计

- 审计对象：`horosa-mobile`（Tauri + React 19 跨平台客户端，dev server `http://127.0.0.1:5173`）
- 审计时间窗：**2026-10-18 19:12 – 20:50（Asia/Shanghai）**
- 审计方式：headless Chrome + CDP 自动化量测（`scripts/audit/ui-probe.mjs` 及其批量化封装），只读审计，未修改任何源码
- 证据目录：`.artifacts/audit-2026-10-18/`
- 量测基准：CDP `Emulation.setDeviceMetricsOverride`，`mobile:false`（关闭 shrink-to-fit，保证**布局视口 = 视口宽度**，媒体查询按真实 CSS px 判定），`deviceScaleFactor:2`，`--hide-scrollbars`

> ⚠️ **重要前提：本次审计期间源码正在被并发修改**
> 审计窗内检测到另一会话在我量测的同时提交了修复（`portal.css` 19:21:43、`mobile-shell.css` 19:31:03、`workspace.css` 19:41:46、`portal.css` 19:41:57、`mobile-shell.css` 19:46:34）。
> 因此本文对每条缺陷标注状态：**【仍存】/【已修（含修复前量测）】/【被掩盖】**。
> 所有「仍存」结论均以 **20:00 之后**的重测量为准（`report-final.json` 30 个 job + `report-aistage.json`），「已修」保留修复前量测作为回归基线。
> **收尾复验（20:57）**：`#ai` 的 `.ai-chat-stage` 仍为 489px（父 346px、`align-items:start`）；`#profile` 的 `.profile-tab-switcher` 仍 `flex-wrap:nowrap`（w 336）。两条 P0 在最后一次写入（`mobile-shell.css` 19:47:51）之后依然存在 → 见 `report-verify.json`。

---

## 0. 结论摘要（最严重 8 条）

| # | 缺陷 | 一句话结论 | 状态 |
|---|---|---|---|
| 1 | **AI 页内容宽 489px > 视口 390px**，右侧 1/4 被静默裁掉（提示胶囊右边界 x=787，溢出 397px） | `.ai-desktop-studio-grid` 在窄屏仍是 `align-items:start`，列向 flex 子项按内容宽度排布；`main.app-main{overflow-x:clip}` 把溢出裁掉而不是修好 | **仍存** |
| 2 | **`#profile`/`#history` 档案页签溢出 195px**：「🌌 名人数据库」整块（`r=555`）不可见不可点 | `.profile-tab-switcher` 无 `flex-wrap`，≤640 断点给子项 `flex:1 1 50%`（4 项=200% 基准）却仍单行 | **仍存** |
| 3 | **底部胶囊导航 8 项过密**：390px 下每项 41px、360px 下 37px；「书籍阅读」文本 35px 装 42px → 显示「书籍…」 | 8 个导航项塞进 64px 高、`calc(100%-24px)` 宽的 dock，`flex:1 1 0` 均分 | **仍存** |
| 4 | **safe-area 全部失效**：14 处 `env(safe-area-inset-*)` 恒为 0 | `web/index.html:5` viewport meta 缺 `viewport-fit=cover` | **仍存** |
| 5 | **触控目标 <32px 规模化**：xuanshi 75 个、direction 56 个、profile 14 个、chart-input 12 个、ai 10 个、techniques 8 个 | 各域 chip/pill 统一缺 `min-height:32px`（多数仅 26–31px 高） | **仍存** |
| 6 | **技法库 realm 页签被压成 54×106 竖排中文** | 组件用 `realm-tab-pill`，CSS 只有 `.mobile-realm-tab`，类名漂移导致用浏览器默认按钮样式 | **已修**（19:41 `workspace.css:898`） |
| 7 | **整个门户在 390px 下横向溢出 72px**（原报告数字，`scrollWidth 462`） | `.mobile-realms-sticky-navbar` 未做容器内横滑 | **已修**（19:21 `portal.css:673-698`，`overflow-x:auto`） |
| 8 | **顶栏「登录/注册」与主题胶囊被裁**（`button.quiet` 右边界 549 > 视口 390，`header.topbar` scrollWidth 549 / clientWidth 366） | `.topbar` 单行 flex + `overflow:hidden`，三组内容合计 517px | **已修**（19:31 `mobile-shell.css:30-73` 两行布局 + 主题胶囊移入「我的」） |

**P0 剩余 2 条（#1、#2）+ P1 剩余 5 条（#4、#5、#3 及工作台二级顶栏、门户 430px 双列）**。

---

## 1. 缺陷总表

> 视口标注：`360×800`、`390×844`、`430×932`、`768×1024`、`1440×900`。
> 「量测」列均为 `getBoundingClientRect()` / `scrollWidth` 实测值（CSS px）。

| ID | 严重度 | 路由 | 视口 | 量测证据 | 根因（文件:行） | 建议修法（具体选择器/规则） | 验收标准 | 状态 |
|---|---|---|---|---|---|---|---|---|
| **MOB-01** | **P0** | `#ai` | 360 / 390 / 430 | `main.ai-chat-stage` **l=22 r=511 w=489**（视口 390）；父 `.ai-desktop-studio-grid` w=346；`.ai-messages-scroll-area` w=487；`.ai-floating-input-dock` w=487 l=23；`button.ai-dock-prompt-pill` 右边界 **787**（溢出 397@390、423@360、357@430）；`div.ai-novice-master-hero-card` clientW 421 / scrollW 505；`main.app-main` deadScroller clientW 390 / scrollW 511 | `web/src/styles/modules/ai/ai.css:138`（`.ai-desktop-studio-grid{ align-items:start }`）+ `ai.css:2117-2122`（≤900 只把 grid 改 `flex; flex-direction:column`，未重置 `align-items`）→ 列向 flex 子项按 max-content（489px）排布 | `ai.css` ≤900 块内追加：`.ai-desktop-studio-grid{align-items:stretch}`、`.ai-chat-stage{width:100%;min-width:0}`、`.ai-messages-scroll-area{min-width:0}`、`.ai-floating-input-dock{min-width:0}` | 360/390 下 `.ai-chat-stage` 宽度 ≤ `main.app-main.clientWidth-24`；offenders 中无 `.ai-dock-prompt-pill` 右越界；`main.app-main` scrollWidth == clientWidth | **仍存** |
| **MOB-02** | **P0** | `#profile`、`#history` | 360 / 390 / 430 | 360：`button.profile-tab-pill.profile-database-pill` **l=378 r=555（溢出 195）**、`🪐命盘档案库` r=372（溢出 12）；390：r=559（溢出 169）；430：r=559（溢出 129）；`main.app-main` scrollWidth 555 / clientWidth 360 | `web/src/styles/modules/profile/profile.css:203`（`.profile-tab-switcher{display:inline-flex}` 无 `flex-wrap`）+ `profile.css:464-478`（≤640 只给 `width:100%` 与子项 `flex:1 1 50%`，仍 `nowrap`） | `profile.css` 移动断点内：`.profile-tab-switcher{flex-wrap:wrap;width:100%}`、`.profile-tab-pill{flex:1 1 auto;min-width:0}`（或改横滑容器 `overflow-x:auto`+`flex:0 0 auto`） | 360 下 4 个页签右边界全部 ≤ 视口，`main.app-main` scrollWidth == clientWidth；点「名人数据库」可命中 | **仍存** |
| **MOB-03** | P0→已修 | `#techniques` | 360 / 390 | 修复前（19:38）：`.realm-tab-pill` **w=54 h=106**，`.mobile-realms-tab-strip` scrollWidth 459 / clientW 366，截图 `.artifacts/audit-2026-10-18/tech/astrology-input-390.png` | 组件 `web/src/MobileTechniquesPage.tsx:194,210` 用 `realm-tab-pill`；CSS 只有 `web/src/styles/layout/workspace.css:889` 的 `.mobile-realm-tab` → 类名漂移，页签退化为浏览器默认按钮并被 flex 压到 min-content | 修复方式（已落地）：新增 `workspace.css:898 .realm-tab-pill{flex:0 0 auto;white-space:nowrap;…}`；组件类名建议同步统一为 `.mobile-realm-tab` | 每个页签高度 ≤40px、宽度 ≥ 内容宽度、横向可滑；`#techniques` 无竖排文字 | **已修（19:41）** |
| **MOB-04** | P1 | 全站 | ≤768 | 14 处 `env(safe-area-inset-*)` 全部命中 0：`workspace.css:1201/1340/1346/1454/1483/1975`、`portal.css:1861`、`mobile-shell.css:38/218`、`ai.css:2112`、`bazi.css:708`、`direction.css:1199`、`xuanshi.css:617/662`；`web/index.html:5` = `content="width=device-width,initial-scale=1.0"` | `web/index.html:5` 缺 `viewport-fit=cover` → iOS/安卓在 `env()` 恒 0 时安全区不生效 | 改为 `<meta name="viewport" content="width=device-width,initial-scale=1.0,viewport-fit=cover" />` | 刘海/手势条机身上 `env(safe-area-inset-bottom)>0`；`aside.sidebar` 底边距屏幕底 >14px，内容不被手势条遮挡 | **仍存** |
| **MOB-05** | P1 | 全站外壳 | 360 / 390 / 430 | dock 8 项：390 每项 **41×52**、360 每项 **37×52**、430 每项 41×52；`span.nav-btn-text`（书籍阅读）**clientWidth 35 / scrollWidth 42**（390、360）、40/42（430）→ 省略号；`.sidebar` 矩形 12→378（390）/ 12→348（360），h=64 | `web/src/components/AppSidebar.tsx:22-129`（8 个导航项）+ `workspace.css:1250-1266`（`.nav-btn{flex:1 1 0}`）；`mobile-shell.css:187-193` 只加 `text-overflow:ellipsis`（把溢出改成省略号） | 二选一：(a) 文案 2 字化（数据库→数据、玄学史→玄史、书籍阅读→书籍、AI 解读→AI），并 `letter-spacing:0`；(b) `.sidebar nav{overflow-x:auto}` + `.nav-btn{flex:0 0 auto;min-width:56px}` | 360/390 下每个 `.nav-btn-text` 的 `scrollWidth <= clientWidth`（无省略号）；8 项全部可点且不重叠 | **仍存** |
| **MOB-06** | P1 | 多路由 | 360/390/430 | `smallTargetCount`：**xuanshi 75**（`.xuanshi-fchip` 69–109×31、`.xuanshi-btn` 60×31）、**direction 56**（`.ribbon-tab-chip` 45–68×29、`.action-pill-btn` 90×26）、**profile/history 14**（`.birth-act-btn.edit/delete` 45×29）、**chart-input 12**（`.scenario-act-btn` 142–153×**30**、`.portal-profile-switch-btn` 90×**23**）、**ai 10**（`.ai-dock-prompt-pill` 181×**26**、`.sq-direct-ask-btn` 73×28）、**techniques 8**（`summary` 320×**20**、`.mobile-shortcut-pill` 65×30、搜索框 `input` 20×44） | 各域 chip/pill 只有 padding 无最小高度：`direction.css`（`.ribbon-tab-chip`）、`xuanshi.css`（`.xuanshi-fchip`）、`profile.css`（`.birth-act-btn`）、`portal.css`（`.scenario-act-btn`/`.portal-profile-switch-btn`）、`ai.css`（`.ai-dock-prompt-pill`/`.sq-direct-ask-btn`）、`workspace.css`（`.mobile-shortcut-pill`） | 统一加 `.xuanshi-fchip,.ribbon-tab-chip,.action-pill-btn,.birth-act-btn,.scenario-act-btn,.mobile-shortcut-pill,.ai-dock-prompt-pill,.sq-direct-ask-btn{min-height:32px}`；`summary{padding:8px 0}`；搜索框 `input{min-height:44px;min-width:44px}` | 探针 `smallTargetCount`：xuanshi ≤5、direction ≤5、其余 ≤2 | **仍存** |
| **MOB-07** | P1 | `#chart/input` 门户 | 430（双列断点） | `button.scenario-act-btn.primary` **clientWidth 74 / scrollWidth 78**（「排四柱八字 ❯」被切 4px）；`.portal-beginner-steps-bar` 横滑 delta 65（390），第三枚 chip（「3 AI 导师白话详批」）在 430 下被视口右缘裁切 | `portal.css` 门户场景卡在 ≤860 走双列（`grid-template-columns: repeat(2,1fr)`），按钮 `white-space:nowrap` 但卡宽不足；步骤条 `overflow-x:auto` 无渐隐提示 | `.portal-scenario-card` 在 ≤480 强制单列；`.scenario-act-btn{padding:0 8px;font-size:12px}`；`.portal-beginner-steps-bar{mask-image:linear-gradient(90deg,#000 85%,transparent)}` | 430 下 `.scenario-act-btn` scrollWidth == clientWidth；步骤条有可滑提示 | **仍存** |
| **MOB-08** | P1 | 工作台输入页（从门户「排四柱八字 ❯」进入） | 390 | `div.mobile-secondary-workbench-header` **366×102**（占屏高 12%）；内含 `button.secondary-help-btn` **51×84**（异常竖长）、`button.secondary-profile-pill` **94×24**（<32px）、`button.mobile-back-to-portal-btn` 83×32；`div.chart-view-page.step-input.mobile-workbench-mode` 366×170 | `web/src/components/MobileSecondaryWorkbenchHeader.tsx` + `portal.css:34-48`（`.mobile-secondary-workbench-header{display:flex;justify-content:space-between;padding:8px 12px}`，未定义按钮尺寸/换行） | 二级顶栏改两行：第一行「返回 + 技法名」，第二行「命盘 pill + 全部 ❯」；`.secondary-help-btn{width:32px;height:32px}`、`.secondary-profile-pill{min-height:32px}` | 二级顶栏高度 ≤72px；内部按钮全部 ≥32×32；390 下不换行不截断 | **仍存** |
| **MOB-09** | P2 | `#techniques` | 360 / 390 | 点击技法卡片（`[title^="占星"]`，ok=true，选中态 ✓ 生效）后：`location.hash` 仍为 `#techniques`，`docScrollHeight` 1099 前后不变，`.mobile-secondary-techniques-page` 仍在，无工作台/结果区出现；两次点击（间隔 1.8s）均无跳转；而门户入口 `button.scenario-act-btn.primary` 点击可正常进入 `mobile-workbench-mode` | `web/src/MobileTechniquesPage.tsx:254` `onClick={() => onSelectTechnique(m.kind)}` → `App.tsx` 中 `onSelectTechnique` 在 `page==="techniques"` 分支只更新 `kind`，未切页/未退出二级页 | 在 `onSelectTechnique` 内同时执行「离开 techniques 页 + 进入 `mobile-workbench-mode`」；或卡片点击后 `onOpenMobileSecondary()` | 点击技法卡片后 `#techniques` 内不再停留；出现 `.mobile-secondary-workbench-header` | **仍存（需产品确认是否预期）** |
| **MOB-10** | P2 | 全站 ≤768 | 360/390 | `div.topbar-actions` 仅 91–98px 宽（登录按钮），`div.theme-switcher-bar` 在 ≤768 被 `display:none`（`mobile-shell.css:60-62`） | 设计决策：把主题切换移入「我的 → 界面外观风格」 | 保留现状，但需在「我的」页给出显式入口说明；或顶栏放 1 枚「主题」图标按钮 | 用户在手机端 ≤2 次点击可切换主题 | 已修（功能性取舍） |
| **MOB-11** | P2 | `#techniques` | 390 | 滚到页底时 `<details>其他卜术…` 区块 **被 dock 覆盖 64px**（`underDock.maxOverlap=64`） | `workspace.css:690`（`.mobile-secondary-techniques-page{padding-bottom:40px}`）< dock 高 64 + 底部间距 14 | `.mobile-secondary-techniques-page{padding-bottom:calc(96px + env(safe-area-inset-bottom,0px))}` | 滚到页底时最后一行文本完整可见 | **仍存** |
| **MOB-12** | P2 | 全站装饰层 | 360–430 | `div.liquid-glass-orb.orb-2` w=683–732（left −84 / −120），`.liquid-glass-ambient-stage` scrollWidth 561–648 / clientWidth 360–430 | `liquid-glass.css` 中 orb 固定 px 尺寸 + 负偏移，靠父级 `overflow:hidden` 兜住 | `.liquid-glass-orb{max-width:100%}` 或父级 `contain:paint` | 装饰层不参与任何 scrollWidth 计算 | 可接受（有兜底） |
| **MOB-13** | P2 | 桌面 1440 / 平板 768 | 1440/768 | `metaphysics.css:5707-5708 {width:100vw!important;max-width:100vw!important}`；探针 `--hide-scrollbars` 掩盖了滚动条宽度 | 100vw 含滚动条宽度 | 改 `width:100%` | 1440 下 `documentElement.scrollWidth == clientWidth`（有滚动条时也成立） | **仍存** |
| **MOB-14** | P2 | 桌面 1440 | 1440 | `smallTargetCount=15`（`button.theme-pill` 26×26 等） | 主题胶囊桌面端同样 26px | `.theme-pill{min-height:32px;min-width:32px}` | 桌面端 `smallTargetCount ≤5` | 仍存（桌面用鼠标，低优先） |

---

## 2. 分域明细

### 2.1 外壳（AppShell：顶栏 / 侧边 dock / 主区）

**当前几何（390×844，`mobile:false`）**

| 元素 | 实测 | 说明 |
|---|---|---|
| `main.app-main` | 0→390，padding `12px`，`overflow-x: clip` | 移动端主区 |
| `header.topbar` | 12→378（366×**两行**，`flex-wrap:wrap`） | 19:31 后改两行：行1 品牌+登录，行2 技法条+目录提示 |
| `div.topbar-actions` | 270→368，w=98 | 仅剩「登录/注册」（`89–96×28/30`） |
| `div.topbar-center-dock` | 22→368，w=346，`overflow-x:auto` | 技法 tab 横滑 |
| `aside.sidebar`（底部 dock） | 12→378，h=64，`bottom:14px` | 8 项 ×41px |

**已修（保留回归基线）**
- **顶栏裁切**：修复前 `header.topbar` clientW 366 / scrollW **549**，`div.topbar-actions` l=295 **r=551**（溢出 161），`button.quiet` r=549、`button.theme-pill`「素雪」r=413、「星穹」r=442 全部越界且被 `overflow:hidden` 裁掉 → 手机端**无法登录、无法切主题**。修复后（`mobile-shell.css:30-73`）两行布局 + 主题胶囊移入「我的」。回归：`header.topbar` scrollWidth == clientWidth，且 `button.quiet` 右边界 ≤ 视口。
- **底部 dock 宽度**：修复前 `aside.sidebar` 在 462px 布局视口下 w=438、r=450（越界 60），`button.nav-btn`「我的」r=441 被裁；现 w=366/r=378 正常。回归：`aside.sidebar` 右边界 ≤ 视口 − 12。

**仍存**
- **MOB-05 dock 文案截断**：`span.nav-btn-text`「书籍阅读」clientW 35 / scrollW 42。8 项文案分别是 2/2/3/3/4/4/2/2 字，最长的两个正好撑破 41px 均分宽度。
- **MOB-06 触控目标**：dock 项高 52 ✓，但 `button.quiet` 高 28–30（<32）。
- **MOB-04 safe-area**：dock 用 `bottom: calc(14px + env(safe-area-inset-bottom,0))`（`workspace.css:1201`）写法正确，但 `env()` 恒 0 → iPhone 底部手势条会压住 dock。

### 2.2 门户（`#chart/input`，MobileDashboardPortal）

实测 390：`docScrollHeight 2118`、`deltaX 0`、`offenders 8`（全部为装饰 orb / 容器内横滑子项）、`smallTargets 12`。

- **已修**：`nav.mobile-realms-sticky-navbar` 曾使整页横向溢出 **72px**（`documentElement.scrollWidth 462` vs `clientWidth 390`，`scrollWidthDelta=72`；`button.realm-all-library-link-btn` r=462）。现 `portal.css:673-698` 给了 `max-width:100%;overflow-x:auto`，现 deltaX=0，容器自身横滑 delta 114（可滑）。
- **仍存 MOB-07**：430×932 下门户场景卡走双列，`.scenario-act-btn.primary` cW 74 / sW 78（文字被切）；`.portal-beginner-steps-bar`（步骤条）横滑 65px 且无渐隐提示，第三枚「3 AI 导师白话详批」在 430 下被右缘裁切（截图 `.artifacts/audit-2026-10-18/routes/chart-input-430.png`）。
- **仍存 MOB-06**：`.scenario-act-btn` 高 30、`.portal-profile-switch-btn` 90×23、`.portal-bell-btn` 38×36。

### 2.3 技法库（`#techniques`，MobileTechniquesPage）

实测 390：`docScrollHeight 1022`、`deltaX 0`、`smallTargets 8`。

- **已修 MOB-03**：realm 页签修复前 54×106 竖排（截图 `tech/astrology-input-390.png`，量测 `report-chain.json → chain-techniques-390`）。修复后 `workspace.css:898` 提供 `.realm-tab-pill`，页签横向 ~26px 高（截图 `tech/workbench-astrology-390.png`）。
- **仍存 MOB-06**：`summary`（「其他卜术…」）高 **20px**；`.mobile-shortcut-pill` 65×30；搜索框内的 `input` 20×44（两个隐藏的 spin/clear 控件）；`.mobile-header-customize-btn` 68×28。
- **仍存 MOB-09**：点击技法卡片不跳转（详见总表）。

### 2.4 工作台 / 结果页

- **可进入路径**：门户 `button.scenario-act-btn.primary`（「排四柱八字 ❯」）→ `div.chart-view-page.step-input.mobile-workbench-mode`（390 下 366×170 起）。
- **MOB-08**：`div.mobile-secondary-workbench-header` 366×102；`button.secondary-help-btn` **51×84**（竖长异常）、`button.secondary-profile-pill` 94×24、`button.mobile-back-to-portal-btn` 83×32。
- **未能完成「结果页」量测（环境阻塞，非布局缺陷）**：审计窗内后端 `/api/*` 全部返回 **500**（`Invoke-WebRequest http://127.0.0.1:5173/api/modules → 500`），前端降级提示「模块目录暂不可用，暂提供基础三项。」并弹「请求失败 (500)」。因此：
  - 模块目录只剩 **占星星盘 / 四柱八字 / 紫微斗数** 3 项 → 奇门、六爻、塔罗等技法卡片根本不存在（`[title^="奇门"]`/`[title^="六爻"]`/`[title^="塔罗"]` 命中 0），「6 个技法面板」只能覆盖 3 个；
  - 工作台内 `button.calculate-btn / .quick-calc-top-btn / .floating-calculate-btn` 均不存在（`ok:false`），排盘无法执行 → **结果页未能量测**。
  - 建议：后端恢复后按第 4 节脚本补跑 `#chart/input → 技法卡 → 开始排盘` 三视口回归。

### 2.5 其他路由

| 路由 | 390 实测 | 结论 |
|---|---|---|
| `#direction` | docH 1860，offenders 63，**smallTargets 56**，容器内横滑：`.radix-summary-strip` delta 151 / `.mobile-ribbon-scroll` delta 1726 / `.compact-chips-scroll` 169 / `.filter-pills-row` 168 | 无页面级溢出；横滑均可达（`.mobile-ribbon-scroll` 1726px 极长，建议加左右渐隐 + 滚动指示）；MOB-06 主要贡献者 |
| `#xuanshi` | docH 3931，offenders 11，**smallTargets 75**，`.xuanshi-side` 容器横滑 delta 626 | 无页面级溢出；`.xuanshi-fchip` 69–109×31 是 MOB-06 最大来源 |
| `#astrodata` | docH 1135，smallTargets 2 | 健康；仅 `a.astrodata-attribution-tag` 139×26 |
| `#astroreader` | docH = 视口高（800/844/932），正文「尚未导入书籍…」 | 健康（空态） |
| `#member` | docH = 视口高，正文「MEMBERSHIP & ORDERS 会员与订单…」 | 健康（空态） |
| `#ai` | docH 1433，offenders 37（**28 条不可达**），deadScrollers 4 | **P0，见 MOB-01** |
| `#profile`/`#history` | docH 2775（360：2811），**unreachable 2**，smallTargets 14，`.ios26-theme-pill-grid` 容器横滑 60–82 | **P0 MOB-02** + MOB-06 |

### 2.6 弹窗 / 抽屉（360×800）

| 弹窗 | 打开方式 | 实测 | 结论 |
|---|---|---|---|
| 自定义常用门派快捷栏 | `#techniques` → `.mobile-header-customize-btn` | 面板 12→348（宽 336），内容 3 行选项 + 底部三按钮，无横向溢出；截图 `modals/customizer-360.png` | ✅ 正常 |
| 登录/鉴权弹窗 | `#profile` → `button.quiet` | 无横向溢出；截图 `modals/auth-360.png` | ✅ 正常 |
| 生辰编辑弹窗 | `#profile` → `button.birth-act-btn.edit` | 无横向溢出；截图 `modals/birth-edit-360.png` | ✅ 正常（但触发按钮 45×29 < 32） |
| 门户/主题相关浮层 | — | `div.liquid-glass-ambient-stage` 为全屏 fixed 装饰层（z-index 0），不拦截点击 | ✅ |

> 弹窗共 3 个实际可打开的模态，均未出现 360px 溢出；`dialogs` 量测为空说明这些弹窗用的是 `[class*=modal]` 之外的自定义类（`.customize-shortcuts-modal` 等），回归脚本需按类名选择。

---

## 3. 全局系统性根因分析

这 14 条缺陷不是零散 bug，而是 5 个设计假设在窄屏上的系统性失效：

1. **「桌面栅格直接缩到手机上」——列向 flex 未重置交叉轴对齐**
   `.ai-desktop-studio-grid` 桌面是 `grid-template-columns: 380px minmax(0,1fr)` + `align-items:start`（`ai.css:138`）。≤900 改成 `flex-direction:column` 时只改了主轴，`align-items:start` 让子项按 **max-content**（489px）排布 → 溢出被 `overflow-x:clip` 裁掉（MOB-01）。
   **系统性检查点**：所有"桌面 grid → 移动 flex column"的改造，必须同时 `align-items:stretch` 且给子项 `min-width:0`。

2. **「`overflow-x:hidden/clip` 能修溢出」——它只把溢出变不可见**
   19:31 加入 `html,body{overflow-x:clip}`（`mobile-shell.css:20-21`）后，所有 `scrollWidthDelta` 归零，但 `#ai` 真实内容仍 489–511px 宽（deadScroller 4 个、28 个不可达元素）。**这会让"回归脚本全部通过"成为假象**。
   **系统性检查点**：验收不能只看 `documentElement.scrollWidth`，必须同时断言"无右越界且不在横滑容器内的元素"。

3. **「flex 子项会自动换行」——缺 `flex-wrap` 的等分基准**
   `.profile-tab-switcher` 的 `flex:1 1 50%` × 4 项 = 200% 基准（`profile.css:470-476`），容器没 `flex-wrap`，CJK `nowrap` 文本的 `min-width:auto`（=min-content）让子项拒绝收缩 → 溢出 195px（MOB-02）。同源问题还有 `.mobile-realms-tab-strip`（MOB-03，已修）。
   **系统性检查点**：所有 `flex: 1 1 N%` 且子项含 `white-space:nowrap` 的行，必须 `flex-wrap:wrap` 或显式 `overflow-x:auto` + `flex:0 0 auto`。

4. **「px 固定尺寸 + 组件自带最小宽」**
   底部 dock 高 64、`bottom:14`、8 项 × 至少 icon 22 + 4 字 10.5px 文本 → 360px 下每项 37px 必然截断（MOB-05）；`.liquid-glass-orb` 固定 561–732px（MOB-12）。**px 尺寸在 2 个数量级（360→1440）的跨度下无法通用**。
   **系统性检查点**：dock/工具栏用 `clamp()` 或内容自适应 + 允许横滑；装饰图用 `max-width:100%`。

5. **「安全区由 CSS `env()` 自动处理」——缺 `viewport-fit=cover` 则 `env()` 恒 0**
   14 处 `env(safe-area-inset-*)` 全部无效（MOB-04）。这是最容易"看起来写了其实没生效"的一类。
   **系统性检查点**：CI 断言 `index.html` 的 viewport meta 含 `viewport-fit=cover`；真机/模拟器断言 `getComputedStyle(dock).bottom` 在带手势条设备上 ≥ 34px。

6. **「触控目标尺寸交给 padding」**
   6 个域共 175 个 <32px 目标，形态高度集中在 26–31px（MOB-06）。chip/pill 类组件在各域重复实现、没有共享的 `min-height` 令牌。
   **系统性检查点**：在 `components/buttons.css` 定义 `--touch-min: 32px` 并让所有 chip/pill 基类继承。

---

## 4. 建议修复顺序与可回归检查

### 4.1 修复顺序（按 ROI）

| 顺序 | 缺陷 | 理由 |
|---|---|---|
| 1 | **MOB-01**（AI 页 489px） | 唯一"整页布局塌陷 + 输入区不可用"，1 条 CSS（`align-items:stretch` + `min-width:0`）即可解决 |
| 2 | **MOB-02**（profile 页签 195px） | 一条 `flex-wrap:wrap` 解决，影响 2 个路由（`#profile`/`#history`） |
| 3 | **MOB-04**（`viewport-fit=cover`） | 1 行 meta，解锁全部 14 处安全区 |
| 4 | **MOB-05**（dock 文案截断） | 文案 2 字化或横滑，影响"每个页面"的第一印象 |
| 5 | **MOB-08**（工作台二级顶栏 102px + 51×84 帮助按钮） | 排盘主流程首屏 |
| 6 | **MOB-06**（touch targets，分域批量） | 数值多但改动机械，建议按域拆 6 个 PR |
| 7 | **MOB-07 / MOB-11 / MOB-13 / MOB-14** | 打磨项 |

### 4.2 可回归检查脚本

探针 `scripts/audit/ui-probe.mjs` 可用，但有两个**必须知道的使用陷阱**（本次审计踩到）：
1. 输出 JSON 后**进程不退出**（CDP WebSocket 未释放）。批量调用必须重定向到文件 + 超时后 kill，否则 PowerShell 管道会一直阻塞。
2. `mobile:true`（默认）会触发 Chrome 的 shrink-to-fit，把布局视口撑到内容宽度（实测 390 视口被撑成 462×1000），**`scrollWidthDelta` 会假性归零**，且 `position:fixed` 底栏坐标按 1000 高计算。做溢出/媒体查询审计请用 `mobile:false`。

本次使用的批量化封装（已放在证据目录，可直接复用）：

```powershell
# 1) 30 job：10 路由 × 3 手机视口，输出量测 + 截图
node .artifacts/audit-2026-10-18/batch-probe.mjs `
     --jobs .artifacts/audit-2026-10-18/jobs-final.json `
     --out  .artifacts/audit-2026-10-18/report-final.json

# 2) 打印缺陷摘要（不可达元素 = 右越界 且 不在横滑容器 且 非装饰层）
& .artifacts/audit-2026-10-18/final-report.ps1

# 3) 单条深挖（dock 遮挡 / 顶栏裁切 / 弹窗几何 / 横滑容器）
node .artifacts/audit-2026-10-18/batch-probe.mjs `
     --jobs .artifacts/audit-2026-10-18/jobs-deep.json `
     --out  .artifacts/audit-2026-10-18/report-deep.json
& .artifacts/audit-2026-10-18/deep-report.ps1
```

**建议纳入 CI 的 6 条断言**（在 360/390/430 三视口各跑一次，全部为 CSS px）：

| # | 断言 | 覆盖缺陷 |
|---|---|---|
| A1 | `document.documentElement.scrollWidth <= clientWidth + 1` | 页面级溢出 |
| A2 | 不存在满足 `rect.right > vw && !closest('[style*=overflow], .*scroller') && position!=='fixed'` 的元素（排除 `.liquid-glass-orb*`） | **MOB-01**（关键：A1 被 `overflow-x:clip` 掩盖，必须靠 A2） |
| A3 | `aside.sidebar` 内每个 `.nav-btn-text` 的 `scrollWidth <= clientWidth` | MOB-05 |
| A4 | `document.querySelectorAll('button,a,input,select,summary,[role=button]')` 中 `w<32||h<32` 的可见元素数 ≤ 5 | MOB-06 |
| A5 | 滚到 `scrollHeight` 后，`main *` 中与 `aside.sidebar` 矩形重叠 >4px 的文本元素数 == 0 | MOB-11 |
| A6 | `/viewport-fit=cover/.test(metaContent)` 且 `getComputedStyle(aside).bottom` 解析值 ≥ 14 | MOB-04 |

### 4.3 证据清单

| 文件 | 内容 |
|---|---|
| `.artifacts/audit-2026-10-18/report-final.json` | 10 路由 × 3 视口最终量测（20:00 后，权威） |
| `.artifacts/audit-2026-10-18/report-routes.json` | 首轮 36 job（含 768/1440），保留修复前基线 |
| `.artifacts/audit-2026-10-18/report-deep.json` + `deep-report.ps1` | dock 遮挡 / 顶栏裁切 / 横滑容器 / 弹窗几何 |
| `.artifacts/audit-2026-10-18/report-chain.json` | 祖先链（`.ai-chat-stage` 489 vs 父 346 的根因证据） |
| `.artifacts/audit-2026-10-18/report-aistage.json` | AI 页根因取证（`align-items:start` + 命中规则列表） |
| `.artifacts/audit-2026-10-18/report-workbench.json` / `report-wb2.json` | 工作台二级顶栏 / 门户→工作台路径 |
| `.artifacts/audit-2026-10-18/routes/*.png`（36 张） | 全路由三视口首屏截图（修复前） |
| `.artifacts/audit-2026-10-18/final/*.png`（30 张） | 最终态首屏截图 |
| `.artifacts/audit-2026-10-18/tech/*.png` | 技法库 / 工作台 / 技法卡片点击态 |
| `.artifacts/audit-2026-10-18/modals/*.png` | 三个弹窗 360×800 截图 |
| `.artifacts/audit-2026-10-18/ai/aistage-390.png` | AI 页 390 首屏（右侧被裁的直观证据） |

---

## 附：本次审计的环境限制（非缺陷，但影响结论覆盖度）

1. **后端 500**：`/api/health`、`/api/modules` 均 500，模块目录降级为 3 项（占星星盘/四柱八字/紫微斗数）。任务要求的「6 个技法面板」只覆盖到 3 个；奇门/六爻/塔罗的卡片与结果页**在后端恢复后需补测**。
2. **并发修复**：审计窗内有另一会话在改 `portal.css` / `workspace.css` / `mobile-shell.css`（19:21–19:46 共 5 次写入）。本文已逐条标注状态；如需绝对准确的"当前仍存缺陷数"，请在源码冻结后重跑 `jobs-final.json`。
3. **safe-area 无法在 headless Chrome 中真实模拟**：MOB-04 结论来自 `index.html` 静态检查 + `env()` 使用点清单，建议真机（带手势条）复验。
4. **`user-agent` 层面的 `-webkit-text-size-adjust`**：`docEl.textSizeAdjust: auto`，iOS 横屏时正文可能被自动放大；本次未覆盖横屏（仅 844×390 一个顶栏高度变体规则 `mobile-shell.css:214-220`）。
