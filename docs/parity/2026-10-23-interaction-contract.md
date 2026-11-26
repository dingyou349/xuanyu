# 交互契约回归（E11 / task-87）

范围：30 菜单 × 59 子页签的深链/刷新恢复、逐档点击、星运 28 推运法、页签条键盘、弹层 Escape、
390 折叠态首屏入口与 390/768/1024/1440 四断点。只修暴露的真缺陷，不改视觉设计、不加依赖。

## 一、口径与产物

| 套件 | 例数 | 覆盖 |
| --- | --- | --- |
| `web/tests/interaction-contract-deeplink.test.tsx`（164 行） | 13 | 59 档深链、非法 subtab/menu、深链优先于记忆、序列化往返 |
| `web/tests/interaction-contract-clicks.test.tsx`（124 行） | 9 | 59 档逐档点击、星运 28 推运法逐个切换 |
| `web/tests/interaction-contract-keyboard-responsive.test.tsx`（288 行） | 11 | roving tabIndex/方向键/Home/End、Tab 不劫持、Dialog 与选择器 Escape、390 折叠入口、四断点 shell |

- 矩阵程序化生成：8 个含子页签的菜单与 59 档全部从 `TECHNIQUE_MENU` 派生，没有手写清单
  （`web/tests/interaction-contract-deeplink.test.tsx:23-24`、:69-81；档数 [direction 2, auxchart 12,
  relativechart 6, shusuan 9, mingother 3, cnyibu 14, cntradition 3, zeri 10] = 59）。
- 计算请求保持 pending（`/calculate` 返回不 resolve 的 Promise），避免重型结果面板干扰点击契约。
- 结果面板内部渲染不属外壳契约且 `web/src/renderers` 正在被并行改造，三个套件对 `../src/ResultPanel`
  打桩为占位（`vi.mock` 工厂，见各文件 import 之后），renderer 内部由 renderers 专项测试覆盖。

## 二、覆盖矩阵

| 契约 | 断言要点 | 证据 |
| --- | --- | --- |
| 深链直达 59 档 | 页签条档数=菜单全部子页签、激活态唯一、选中文本=该档 label、`readRoute()` 的 menu/subtab 一致、主区文本 >60 字 | deeplink:84-116 |
| 星运深链 | `#chart/result/direction/direction` 必须还原 `mode="direction"` 且渲染 `[data-mode="direction"]` 板；`natal` 档保持 natal | deeplink:105-108 |
| 非法 subtab | 回落该菜单首档（`auxchart` + `not-a-tab` → 首档），不抛错、不白屏、保留菜单 | deeplink:119-127 |
| 非法 menu | 地址归一化为 `#chart/result`，无页签条、主区非空、`readRoute().menu` 为空 | deeplink:129-135 |
| 深链 vs 记忆 | 带 subtab 的深链覆盖 sessionStorage 记忆；无 subtab 时用记忆；记忆非法回落首档 | deeplink:137-156 |
| 序列化往返 | `readRoute()` → `routeHash()` 与地址栏一致 | deeplink:158-163 |
| 59 档逐档点击 | 每次点击后页签条完整、激活态唯一且=被点档、主区非空；每档都被激活过；重复点当前档幂等 | clicks:66-100 |
| 星运 28 | 28 个 `.sidebar-tab-item` 逐个点击：`.active` 唯一、文本跟随、星运板容器仍在 | clicks:102-123 |
| roving tabIndex | 仅激活档 `tabIndex=0`；ArrowRight/Left 环绕、Home/End 移动选中并转移焦点；Tab/Enter/Space/Escape 不拦截 | kb:99-149 |
| App 内方向键 | ArrowRight/End/Home 切换选中页签，激活态始终唯一 | kb:150-166 |
| Dialog Escape | Escape 触发 onClose、`aria-modal`、打开时 `body.overflow=hidden`、卸载后恢复 | kb:168-185 |
| Ctrl+K Escape | 选择器列出 30 项，Escape 关闭 | kb:187-199 |
| 横向滚动契约 | `.xy-tabs` 含 `overflow-x:auto`+`scrollbar-width:none`，`.xy-subtabs .xy-tabs button` 含 `white-space:nowrap` | kb:201-213 |
| 390 折叠态 | 分组条在、目录 hidden；点「命」展开；切「全部」后 30 张卡片 30 个可点按钮；点「八字」进入 `#chart` | kb:216-249 |
| 390 长页签条 | cnyibu 14 档全部渲染、选中「金口诀」 | kb:251-258 |
| 四断点 | 390/768 无侧栏、有底栏+移动顶栏；1024/1440 有侧栏、无底栏/移动顶栏；主区非空 | kb:260-288 |

## 三、缺陷清单（本轮唯一真缺陷：D1）

- 现象：深链 `#chart/result/direction/direction`（或 `#chart/input/direction/direction`）刷新后，页内页签条把
  「星运」标为选中，正文却仍是本命占星内容；星运板只在 `mode==="direction"` 时注入。
- 根因：`web/src/routes/appRoute.ts` 的 `readRoute()` 只把 `#direction` 与 `#chart/direction` 解析成
  `mode:"direction"`，带 menu/subtab 的 chart 深链只还原 menu/subtab、不还原 mode。
- 修法（`web/src/routes/appRoute.ts`，+21/-5 行）：
  - :51-53 新增 `chartModeFor(menu, subtab)`：`direction`+`direction` → `"direction"`，其余 undefined（附注释说明星运是子页签不是独立页面）。
  - :63 与 :90 两处 legacy 分支补 `menu:"direction", subtab:"direction"`，让老地址也能被页签条识别。
  - :96-105 `input|result` 分支抽出 `subtab` 变量并展开 `...(chartModeFor(menu, subtab) ? { mode: "direction" } : {})`。
  - :107-115 `#chart/<menu>[/<subtab>]` 分支同样处理。
- 修复前实测：页签「星运」selected=true，但板不存在、无 `data-mode`；修复后：`data-mode="direction"`、
  board 存在、地址归一化 `#chart/direction`、`#xy-main` 文本 1618 字（含「HOROSA CELESTIAL DIRECTIONS / 星运 · 专业天体推运工作台」）。
- 回归锚点：deeplink:105-108（负例见 §五）。

## 四、未覆盖项 / 不覆盖理由

- 结果面板内部渲染（星盘 svg、各技法结果块）：套件对 `ResultPanel` 打桩；风险由 renderers 专项测试承接，且本轮
  renderers 正在并行改造，内联真实面板会让外壳契约随渲染器语法错误一起红。
- 单 kind 菜单结果页 hash 被规范化为 `#chart/result`、刷新不还原技法：属既有设计（结果页只在多子页宿主保留
  menu），E8 已登记为遗留，本轮不改。
- 真机横向滚动/触控手势：jsdom 无布局，只能断言 CSS 契约 + 14 档全渲染（kb:201-213、kb:251-258）。
- 像素级视觉与 token 数值：E6 已有 `ui-tokens`/`responsive-tiers` 套件覆盖，本套件不重复。
- `Session` 记忆跨标签页/跨设备：只覆盖 sessionStorage 同会话语义。

## 五、验证实测

- `cd web && npx vitest run tests/interaction-contract-{deeplink,clicks,keyboard-responsive}.test.tsx`
  → `Test Files 3 passed (3)` / `Tests 33 passed (33)`，duration 约 47s（transform ~12s、collect ~40s）。
  单文件：deeplink 13/13、clicks 9/9、keyboard-responsive 11/11。
- 负例真红：把 deeplink:105 的 `expect(route.mode).toBe("direction")` 临时改成 `"natal"`，只跑星运深链一例
  → `Tests 1 failed | 12 skipped (13)`，报 `expected 'direction' to be 'natal'`；已还原（恢复后该断言再次出现）。
- `cd web && npx tsc --noEmit`：本轮改动（`web/src/routes/appRoute.ts` + 3 个新测试）无类型错误；整仓 exit 0
  需等并行的 `web/src/renderers` 改造收尾后复跑（其间 tsc 报的是他人在飞的
  `web/src/renderers/mundane/WangJiBoard.tsx(73,9) TS17002` 与 `web/src/ResultPanel.tsx(412,22) TS1005`）。

## 六、风险与遗留

- `vi.mock("../src/ResultPanel")` 依赖其导出名与 `ResultPanel` 组件名；若结果面板改名/改导出形态，三个套件需同步。
- matchMedia 打桩依赖两处断点字面量：`DESKTOP_QUERY="(min-width: 1024px)"`（`web/src/shell/useDesktopLayout.ts`）与
  `COMPACT_VIEWPORT_QUERY="(max-width: 1023px)"`（`web/src/pages/home/useCompactViewport.ts`）；断点调整会让四断点例变红（正向保护）。
- 深链矩阵按 `TECHNIQUE_MENU` 派生：新增子页签会自动进入矩阵，不会漏测；但菜单整体改名会同时改断言标题。
- 点击矩阵不校验计算结果正确性（`/calculate` 挂起），只校验外壳响应与激活态；数据正确性由后端/引擎契约测试承接。
- 每个 App 挂载约 140ms 且静态 import 渲染器树，套件整体 ~47s；继续加大矩阵时建议把 renderers 也整体 mock 以压缩 collect 时间。
