# E6 · UI 视觉 / 响应式 token 对表（2026-10-23）

参考工程：`C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src/{css/styles.less, global.css, layouts/app.less, pages/index.less}`。
本仓范围：`web/src/styles/**`（写域内改动）+ `web/src/shell/{TopBarActions,GlobalSettingsDialog}.tsx` 的同名变量兜底值；`web/src/renderers/**` 只读未改。
方法：两侧都用 `grep -n`/`sed -n` 逐行取数（无浏览界截图、无构建产物对比），判定三态 = 一致 / 有差异（可量化数值）/ 缺失。四档响应式 = 390（手机）/768（平板竖）/1024（笔记本）/1440（桌面宽），用 jsdom + 可控 `matchMedia` 断 CSS 规则与 DOM class，不启真实浏览器。

## 一、差异表（三态）

### 1.1 几何 / 尺寸
| 项目 | 参考（file:line = 值） | 本仓（file:line = 值） | 判定 |
| --- | --- | --- | --- |
| 中号圆角 | layouts/app.less:105 `--horosa-radius: 8px` | web/src/styles/v2/tokens.css:71 `--xy-radius-md: 8px` | 一致（E6 修） |
| 侧栏宽 | app.less:106 `--horosa-nav-width: 206px` | tokens.css:79 `--xy-sidebar-w: 206px` | 一致（E6 修） |
| 顶栏高 | app.less:107 `--horosa-toolbar-height: 72px` | tokens.css:107（≥1024 档 72px）；移动档 tokens.css:83 = 52px | 一致 + 本仓扩展移动档 |
| 底部 dock 高 | app.less:108 `--horosa-bottom-dock-height: 64px` | tokens.css:82 `--xy-tabbar-h: 64px` | 一致（E6 修） |
| 控件高 | app.less:110 `--horosa-control-height: 34px`（.ant-btn app.less:502-509） | tokens.css:80 `--xy-touch: 44px`；components.css:21 `.xy-btn{min-height:40px}`；components.css:373 `.xy-segmented button{min-height:34px}` | 有差异（按钮偏高为触控取舍；分段控件与参考同值） |
| 安全区底距 | app.less:109 `--horosa-scroll-safe-bottom: calc(dock + 18px)` | 无同名 token，footer 用 `calc(var(--xy-tabbar-h) + var(--xy-safe-bottom) + var(--xy-space-6))`（shell.css:449） | 有差异·未修 |
| gutter 阶梯 | 参考无 gutter token（散写 padding） | tokens.css:75/99/105/113/119 = 20/32/48/56/64 | 本仓扩展（参考缺失） |
| 内容最大宽 | 参考无 page-max token（内容随视口） | tokens.css:76-77 `--xy-page-max:1120px` / `--xy-page-max-wide:1440px`；≥2000 档 1680px（tokens.css:125） | 本仓扩展 |

### 1.2 动效
| 项目 | 参考 | 本仓 | 判定 |
| --- | --- | --- | --- |
| 页签时长 | app.less:126 `--horosa-tab-motion: 200ms` | tokens.css:93 `--xy-tab-motion: 200ms` | 一致（E6 新增） |
| 页签曲线 | app.less:127 `--horosa-tab-ease: cubic-bezier(0.2, 0, 0, 1)` | tokens.css:94 同值 | 一致（E6 新增） |
| 页签消费点 | 参考子 Tab token 组 app.less:112-125 | components.css:385-386（.xy-segmented）、:425-426（.xy-tabs） | 一致（E6 接线） |
| 全局节奏 | 参考无全局 ease token（用 antd 默认） | tokens.css:86-89 `--xy-fast/--xy-base/--xy-slow/--xy-ease` | 本仓扩展·不修 |

### 1.3 字体
| 项目 | 参考 | 本仓 | 判定 |
| --- | --- | --- | --- |
| UI 字族 | app.less:471-473 `.horosa-workspace-shell{font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif}` | tokens.css:50 同栈 + `"Noto Sans SC"`/`"Segoe UI"` 两级回退 | 一致（E6 补 SF Pro Text / Hiragino Sans GB） |
| 等宽 | app.less:352 `'SF Mono', Menlo, Consolas, monospace` | tokens.css:51 `ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace` | 一致（多两级回退） |
| 标题字族 | 参考无 display token | tokens.css:48 `"Songti SC", "Noto Serif SC", … serif` | 本仓扩展 |
| `--horosa-font-ui` | 参考 token 块内**从未定义**，仅在 app.less:8713/8726/18340 被使用（悬空变量） | 我们真实定义并全局消费 | 参考缺陷，不复刻 |
| 字号阶梯 | app.less 内联 px 密集：12px×312、11px×170、13px×133、10px×52、15px×47、14px×47、12.5px×43、16px×31、18px×17、20px×8、22px×5、28px×4、30px×3 | tokens.css:52-59 = 12/13/15/16/20/26/34/44 | 有差异·未修（见 §3） |
| 行高 | app.less 以 1.5/1.6/1.2 为主 | base.css 正文 1.65（:22-32），标题 1.2 | 有差异·不修 |

### 1.4 颜色（全部「有差异·不修」，运行时颜色由主题注入，见 §3.1）
| 语义 | 参考 | 本仓 |
| --- | --- | --- |
| 亮色底 | app.less:21 `#f6f2e9` | tokens.css:25 `#FAF6EC`（paper） |
| 亮色实面 | app.less:22-23 `rgba(253,251,246,.92)` / `#fdfbf6` | tokens.css:26 `#FFFCF3` |
| 亮色正文 | app.less:29 `#2b2620` | tokens.css:32 `#1C1611` |
| 亮色描边 | app.less:32-33 `rgba(107,92,66,.20)` / `rgba(154,106,37,.34)` | tokens.css:30-31 `#DDD2B9` / `#C8B99A` |
| 主色 | app.less:34 `#9a6a25`（星阙金） | tokens.css:35 `#A63D2A`（朱砂）；暗色 tokens.css:12 `#E06A52` |
| 金色 | app.less:39 `#9a6a25` | tokens.css:39 `#B48A3C` |
| 暗色底 | app.less:152 `#050607` | tokens.css:2 `#0E0E0F`（ink） |
| 暗色正文 | app.less:159 `#edf5f2` | tokens.css:9 `#EFEAE0` |
| 阴影 | app.less:103 `0 18px 46px rgba(39,59,91,.12)` | tokens.css:20/:44 `0 24px 64px rgba(...)`（另一形状） |

### 1.5 组件度量 / 滚动条
| 项目 | 参考 | 本仓 | 判定 |
| --- | --- | --- | --- |
| 页签字号 | 与 12-13px 主档同层 | components.css:412-427 `.xy-tabs button{font-size: var(--xy-text-base)=15px}` | 有差异·未修 |
| 页签横滚 | 参考用 antd Tabs 自带 | components.css:404-411 `overflow-x:auto` + `scrollbar-width:none` + button `flex:none`/`nowrap` | 本仓扩展 |
| 滚动条宽/圆角 | css/styles.less:2-21 `.scrollbar`：3×3px、track radius 10、thumb radius 10 | web/src/styles/base/variables.css:203-217：3×3px、radius 10/10 | 一致（E6 修） |
| 滚动条颜色 | styles.less:10 `var(--horosa-surface-solid)` / :19 `var(--horosa-border-strong)` | variables.css:209 `var(--xy-bg-deep)` / :213 `var(--xy-border-strong)` | 语义一致（token 名不同） |
| 滚动条作用域 | 参考是 `.scrollbar` 工具类（按需挂） | 我们 `::-webkit-scrollbar` 全局生效 | 有意不同（全局统一观感，见 §3.2） |
| 浮层 | app.less:440-457 `.horosa-floating-surface`（实面 + border-strong + small-shadow） | components.css:600+ `.xy-dialog/.xy-sheet`（surface-raised + shadow-sheet） | 近似（形状不同，未修） |

### 1.6 断点体系
| 项目 | 参考 | 本仓 | 判定 |
| --- | --- | --- | --- |
| 方向 | 桌面优先：`max-width: 900px`×6、`760px`×3、1360/1300/1280/1180/720… | 移动优先：`min-width` 768/1024/1440/1920/2000（tokens.css:97/103/111/117/123）+ `max-width` 767/1023（components.css:618/889、shell.css:443） | 有差异·未修 |
| 桌面判据 | 无单一常量（媒体查询散落） | JS 侧 `DESKTOP_QUERY = "(min-width: 1024px)"`（web/src/shell/useDesktopLayout.ts:4），CSS 同步 1024 | 本仓单源 |
| 模块层 | — | `web/src/styles/modules/**` 另有 max-900×13、max-720×6、max-480×7、max-1080×5、max-640×5、max-1024×6 等碎片断点 | 内部不一致（§3.3） |

## 二、本轮已修（改前 → 改后）

| # | 文件:行 | 改前 | 改后 | 依据 |
| --- | --- | --- | --- | --- |
| 1 | web/src/styles/v2/tokens.css:71 | `--xy-radius-md: 10px` | `8px` | app.less:105 |
| 2 | tokens.css:79 | `--xy-sidebar-w: 244px`（并在 ≥1440 档覆盖 260px） | `206px`，删除 260px 覆盖（原 min-1440 块现只剩 gutter） | app.less:106 |
| 3 | tokens.css:82 | `--xy-tabbar-h: 56px` | `64px` | app.less:108 |
| 4 | tokens.css:107 | ≥1024 档 `--xy-header-h: 64px` | `72px`（移动档 52px 不变） | app.less:107 |
| 5 | tokens.css:50 | `-apple-system, "PingFang SC", "Microsoft YaHei", sans-serif` | 补 `"SF Pro Text"`、`"Hiragino Sans GB"`、`"Noto Sans SC"`、`"Segoe UI"` 分层回退 | app.less:471-473 |
| 6 | tokens.css:93-94（新增） | 无 | `--xy-tab-motion: 200ms`、`--xy-tab-ease: cubic-bezier(0.2, 0, 0, 1)` | app.less:126-127 |
| 7 | web/src/styles/v2/components.css:385-386 | `.xy-segmented button` transition 用 `--xy-fast/--xy-ease` | `--xy-tab-motion/--xy-tab-ease` | app.less:112-127 |
| 8 | components.css:425-426 | `.xy-tabs button` 同上 | 同上 | 同上 |
| 9 | web/src/styles/base/variables.css:203-217 | `6px` 宽、track 无圆角 + 硬编码 `rgba(6,9,14,.6)`、thumb radius `999px` + 硬编码 `rgba(255,255,255,.16)`、hover 无主题色 | `3px`、track `radius 10` + `var(--xy-bg-deep)`、thumb `radius 10` + `var(--xy-border-strong)`、hover `var(--xy-accent)` | styles.less:2-21 |
| 10 | web/src/styles/v2/base.css:21-23 | `:root[data-theme="paper"]{color-scheme: light}`（只覆盖 paper 一套亮色） | `:root[data-horosa-appearance="light"]{color-scheme: light}`（覆盖 paper + moonlit） | app.less:151 同名属性 + design/theme.ts:15 写入值 |
| 11 | web/src/shell/TopBarActions.tsx:63/:88/:89/:109 | 兜底值 `16px` / `10px` / `0 16px 40px rgba(0,0,0,.22)` / `11px` | `20px` / `8px` / `0 24px 64px rgba(0,0,0,.55)` / `12px`（与 tokens.css 同值，token 失效时不跳变） | tokens.css:75/71/20/52 |
| 12 | web/src/shell/GlobalSettingsDialog.tsx:27 | `var(--xy-text-xs, 11px)` | `12px` | tokens.css:52 |

合计：6 文件（+37 / −23），另新增 2 个测试文件（未跟踪）。

字体核验（不改代码，仅记录）：
- `@font-face` 恰 3 段：web/src/styles/base/fonts.css:1-8 `ywastrochart`、:11-18 `ywastro`、:21-28 `Morinus`；每段 `woff2/woff/ttf` 三格式、`font-display: swap`；路径 `/fonts/*`。
- 资产：`web/public/fonts/` 下 9 个字形文件（morinus-webfont/ywastro/ywastrochart × woff2/woff/ttf）齐全且均 >1KB。
- 对照参考 global.css:2-27 三族同名，但参考**无 `font-display`**（我们更优，不回退改）；参考路径是 `./assets/*`。
- 实际消费点在 renderers 层：web/src/renderers/astro/AstroWheelSvg.tsx:202 `fontFamily="ywastrochart, Morinus, serif"`、web/src/renderers/acg/AcgPanel.tsx:189 `ywastro`、web/src/direction/components/AstroDoubleWheel.tsx:358、web/src/direction/AstroOriginalPrimaryEvent3DSphere.tsx:378 → 三族不可删。

## 三、未修项与理由

1. **颜色体系（整体不修）**：CSS `:root` 只是兜底，运行时 `web/src/design/theme.ts:14-15` `setAttribute("data-theme"|"data-horosa-appearance")` + `:17-73` 内联写 `--xy-*` 与旧别名，值来自 `web/src/theme/palettes/{ink,obsidian,paper,moonlit}.ts`。只改 tokens.css 颜色在运行时**看不到效果**；要换色需同步 4 套调色板并重拍全部视觉基线，超出「低风险可量化项」。本仓 accent 已定型朱砂（tokens.css:35 paper / :12 ink），与参考星阙金是产品决策差异，不是漏配。
2. **断点体系（不收敛）**：参考桌面优先 900/760，本仓移动优先 1024/768 且 JS 侧 `useDesktopLayout.ts:4` 与 CSS 共用 1024。改成参考体系需同步 1 个 TS 常量 + 9 处 v2 媒体查询 + 模块层 20 个样式表，回归面覆盖全部页面，风险远大于收益。
3. **模块层断点碎片**：`web/src/styles/modules/**` 存在 max-900/max-720/max-480/max-1080/max-640/max-1024 等与 v2 无关的断点，属各面板自管，未在 E6 动。
4. **字号阶梯 / 页签 15px**：参考正文主档 12px（312 次），本仓正文 15px（tokens.css:54）。这是「阅读型 vs 管理型」界面的定位差异，改阶梯会整体缩放全部页面；页签 15px 与 base 同档，单独改会破坏层级，故只记录。
5. **控件高 40px vs 34px**：`.xy-btn` min-height 40px（components.css:21）是触控可点性选择；分段控件已与参考同 34px（components.css:373），不再统一。
6. **滚动条作用域**：参考是 `.scrollbar` 工具类，本仓全局生效。收窄成工具类需给数十处滚动容器逐个挂类，收益小；数值已对齐。
7. **浮层 / 阴影形状**：本仓 `--xy-shadow-sheet` 分主题多档（tokens.css:17-22 / :41-46），参考单一 `--horosa-shadow`；合并会牺牲主题间的层次差。

## 四、响应式四档核验（CSS 规则 + DOM 均断言）

| 档位 | 顶栏 | 侧栏 | 页签条 | 栅格 |
| --- | --- | --- | --- | --- |
| 390 | 移动条 `.xy-mobile-bar`（shell.css:100，min-height `calc(--xy-header-h + --xy-safe-top)` = 52+safe，shell.css:108）；底部 `.xy-tabbar`（shell.css:302，height `calc(--xy-tabbar-h + safe)` = 64，shell.css:310） | 不渲染（AppShell.tsx:61-70 按布局条件渲染，非 CSS 隐藏）+ CSS 兜底 `display:none`（shell.css:443-446） | `.xy-tabs` 横向滚动 `overflow-x:auto` + 隐藏滚动条（components.css:404-411），button `flex:none`/`nowrap`；≤767 命中区 `min-height: var(--xy-touch)=44px`、字号 16px 防 iOS 缩放（components.css:889-899） | 单列，gutter 20px（tokens.css:75） |
| 768 | 仍是移动条（断点 1024 前） | 同上不渲染 | 同上（≤767 的 44px 命中区在此档失效，回到 12px padding 的常规高） | gutter 32px（tokens.css:99），页签/卡片两列（components.css:605-617） |
| 1024 | 切换桌面：移动条与底部 tabbar `display:none`（shell.css:457-461），改为 `{header}` 槽位（App.tsx 注入 TopBarActions）+ 页面头 `.xy-page-header`（shell.css:57；≤1023 档 padding-top `--xy-space-2`，shell.css:452-454；≥1024 档 `--xy-space-6`，shell.css:468-470） | `--xy-sidebar-w: 206px`（shell.css:159），可收起 76px（shell.css:278-303）；两个 min-1024 块 = shell.css:380 / :457 | 页签转文字型、200ms 动效（components.css:425-426 走 tab token） | `.xy-main` 用 `var(--xy-gutter)=48px`（tokens.css:105），`.xy-page{max-width:var(--xy-page-max)=1120px}`（base.css:153-155），宽版容器切 `--xy-page-max-wide=1440px`（base.css:139-151） |
| 1440 | 同上（顶栏 72px，tokens.css:107） | 侧栏仍 206px（**本轮删掉了 260px 放大覆盖**） | 同上 | gutter 56px（tokens.css:113）；内容居中留白，宽版上限 1440px |

DOM 侧断言（`matchMedia` 可控桩）：1023 及以下 `.xy-mobile-bar`/`.xy-tabbar` 存在且 `.xy-sidebar` 为 null；1024 及以上侧栏存在、移动导航为 null；改 `matchMedia` 后触发 `resize`，两者互换而非并存（证明 shell 按布局条件渲染，不是把两套都塞进 DOM 再 CSS 隐藏）。

## 五、回归测试清单与实测输出

新增（`cd web`）：
- `web/tests/ui-tokens.test.ts`（205 行，18 例）：token 取值集合钉死（radius-md=8px、sidebar-w 只能是 206px、tabbar-h=64px、header-h={52,72}、gutter={20,32,48,56,64}）、字族含 SF Pro Text/PingFang SC/Hiragino Sans GB、tab-motion/tab-ease 值并被 components.css 引用、@font-face 恰 3 段且 woff2 优先 + swap、public/fonts 九文件存在、滚动条 3px/radius 10 且走主题变量（禁裸 rgba 声明）、亮色 `color-scheme` 走 `data-horosa-appearance`（禁 `:root[data-theme="paper"]` 写法）、调色板 isDark 分布、shell 内联兜底值必须存在于 tokens。
- `web/tests/responsive-tiers.test.tsx`（217 行，13 例）：四档 CSS 规则断言（`mediaBlocks` 按花括号配对并拼接同名媒体查询的多段——shell.css 有 shell.css:380 与 :457 两个 min-1024 块）+ DOM 层 `controllableMedia` 布局互换断言 + `DESKTOP_QUERY` 单源校验 + 断点成对（min-768/max-767、min-1024/max-1023，差 1 无死区）。

实测输出（真实命令）：
```
cd web && npx vitest run tests/ui-tokens.test.ts tests/responsive-tiers.test.tsx tests/design-shell.test.tsx tests/design-responsive.test.tsx tests/topbar-actions.test.tsx tests/topbar-residual.test.tsx tests/design-workbench.test.tsx
 Test Files  7 passed (7)
      Tests  63 passed (63)
   Duration  55.60s
```
```
cd web && npx tsc --noEmit   → EXIT:0（无输出）
```
开发过程中修掉的测试自身 bug（留档）：woff2 正则漏引号（`url('/fonts/x.woff2')`）、滚动条旧断言写死 `rgba(6,9,14,.6)` 而它仍在 var() 兜底位、`.xy-page` 在首个 @media 之后导致取 baseBlock 失败、只取首个同名媒体查询块漏规则。

## 六、风险与技术债

1. **legacy 样式加载在后**：web/src/styles/index.css:6-43 顺序 base → v2 → modules → legacy components（:38-43），且 `web/src/styles/components/buttons.css:9-31` 有裸 `button{...}` 规则，仅靠选择器优先级不压 v2。后续调 v2 按钮度量时可能被 legacy 覆盖，验证需看真实 DOM 计算值。
2. **模块层硬编码视口偏移已与新 token 脱钩**：web/src/styles/modules/astrodata/astrodata.css:9-10 `calc(100vh/100dvh - 64px)`、:557 `calc(100dvh - 56px)`（56 是**旧 tabbar 高**，本轮已改 64）；web/src/styles/modules/qizheng/qizheng.css:22-23/:1385-1386、web/src/styles/modules/vedic/vedic.css:22-23 均为 64/54px 直写。这些面板在 390-767 档会出现 8px 的错位，属既有债，建议后续统一换 `calc(... - var(--xy-header-h) - var(--xy-tabbar-h))`。
3. **`:root` 仍写死 `color-scheme: dark`**：web/src/styles/base/variables.css:7 与 web/src/styles/v2/base.css:15 双写默认暗；亮色靠 `:root[data-horosa-appearance="light"]`（base.css:21-23）覆盖。若将来新增第三态配色（如高对比）需同步两处。
4. **rem 基准被 `:root{font-size:14px}` 锁定**（variables.css:104-111），与参考浏览器默认 16px 不同；任何用 rem 的新样式会偏小。
5. **死资源约 325KB**：`web/public/fonts/{ywastro,ywastrochart,helvetica}.json`（96409B/96409B/137572B）在 `web/src` 与 `index.html` 中**零引用**（参考侧 ywastro.json 由 `components/astro3d/Astro3D.js` 消费）。未删（不在本任务写域判定内），建议后续单独清理或接入。
6. **断点三套并存**：v2（768/1024/1440/1920/2000）、legacy modules（900/720/480/1080/640）、JS `DESKTOP_QUERY`（1024）。收敛前新增页面务必用 1024 判桌面，否则 JS 布局与 CSS 断点错位。
7. **测试护栏是文本级**：两个新测试读 CSS 源码断言，能防 regression（244/260/56 这类数值回退），但**不校验计算后样式**；真实视觉回归仍需浏览器/截图基线，本任务按要求未做。
