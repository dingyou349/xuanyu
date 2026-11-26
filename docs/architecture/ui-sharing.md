# UI 共享层与迁移边界

2026-11-16 首轮实施并继续完成剩余项报告的九类适用入口。沿用宣纸、墨夜和 Solid Glass；布局及业务状态继续由领域工作台负责。初始盘点在 `.scratch/ui-sharing-unification/`，完成清单及逐项保留依据在 `.scratch/ui-sharing-completion/`；本文件记录已经落地的公共契约。

| 能力 | 当前所有者 | 调用方负责 |
| --- | --- | --- |
| 主题色 | `shared/design/tokens.ts`；普通兼容别名由 `shared/design/theme-aliases.json` 生成并在运行时引用 | 星曜、五行等领域语义色 |
| 字段尺寸、动效、层级 | `shared/design/ui-contract.json` → `styles/v2/ui-contract.css` | 有理由的专用尺寸与图形几何 |
| 字段标签、提示、错误、密度 | `components/shared/FieldLayout.tsx` | 控件 id、描述关联、校验与提交时机 |
| 参数栏按钮 | `ui/button.tsx` 的 `size="field"` | 动作和布局。轮换显示使用 `aria-pressed`，复选语义使用 `aria-checked` |
| 工作台参数栏 | `components/workbench/workbench-settings.css`、`WorkbenchLayout`、`ResponsiveWorkbench` | 在现有参数容器声明 `data-workbench-settings`，保留字段与计算状态 |
| 数值草稿 | `ui/number-field.tsx` 的 `NumberDraftInput` | 即时 `onValueChange` 或确认 `onCommit`；整数和业务校验 |
| 带步进的数值输入 | 同文件的 Base UI NumberField | 坐标无效草稿与显式确认适配，不能机械归一化 |
| 卡片与标题 | `ui/card.tsx`、`shared/SectionHeader.tsx` | 内容、动作和领域布局；卡片可声明 section/article |
| 键值与反馈 | `shared/KeyValueRow.tsx`、`shared/ResultFeedback.tsx` | 空值表达、请求、旧结果、取消、重试、来源状态 |
| 普通数据表 | `ui/table.tsx`、`shared/ResultTable.tsx`、`styles/v2/data-tables.css` | 列定义、远端分页、排序、缓存、计算与图形矩阵 |
| 任务弹层 | OverlayShell、Dialog、Drawer、ResponsiveDialog | 标题、关闭策略、最终焦点与正文；Portal 可传 container，默认继承最近的 Base UI Portal，顶层回退 body |
| 释义浮层 | `shared/floatingPosition.ts` | 触发、固定、延迟关闭、内容和交互语义；公共层处理 HTML/SVG/坐标锚点、视口及软键盘边界 |
| 响应式 | `shared/design/breakpoints.json`、`hooks/useMediaQuery.ts` | 选择用途；不能把不同阈值合并成一个 |
| 打开期间的呈现 | `hooks/useOpeningPresentation.ts` | 在关闭后按新断点选择下一次呈现，保留打开中的字段 |
| 帮助排版 | `styles/v2/help-prose.css` | 正文、章节、来源与 `__helpPure`；紧凑标题和手册标题保留不同角色 |

标准 Button 为 40px、文本字段 42px、字段圆角 12px；触屏/手机字段保持 44px、16px 字号。FieldRow 可显式使用 compact 密度。材质仍由 `solid-glass-adapter.css` 持有，数字字段只给外框上材质，嵌套卡片不重复抬升。

菜单角色暂时保持原有 99999 层级，覆盖兼容中的高层弹窗与嵌套菜单；先保住嵌套菜单可达性。已迁移普通模态为 1000，桌面抽屉遮罩与正文使用同一角色并由 DOM 顺序保证正文在上。不能在旧弹层仍使用更高层级时，先把 保留所属 Portal 的菜单降到它们下面。

`renderers/liuyao/LiuYaoTimePlace.tsx` 与 `renderers/shared/NativeResultTable.tsx` 保留兼容导出，真实展示实现已移到 `components/time` 与 `components/shared`。日期、历法、坐标转换和领域状态没有随展示层搬移。XQInputNumber 仍是受测试保护的公开兼容 API。

本轮迁移了全局设置与轨策数值字段、风水/六壬/世俗/巴比伦资料卡、同类术数信息卡和键值行、印度/巴比伦新表、占星细节与择日普通表、三类星曜浮层及主要响应式入口。宫格、卦线、卡牌正面、图形坐标和来源受控的专用展示保留原结构。存量候选继续登记在增量基线中，基线不是“全部已经迁移”的声明。

## 本地检查

```powershell
node scripts/audit/gen-tokens.mjs --check
pnpm check:sharing
pnpm check:sharing --staged
```

增量检查记录 unstyled、JSX 通用外观字面量、全局裸控件规则、独立 Portal/定位、数字层级、未登记断点和共享模块反向依赖。新增候选返回非零状态。位移坐标、表格内部层级、领域色、合法 render 承载及兼容接口可在核对视觉、行为与来源后登记。

暂存模式读取 Git 索引里的相关源码、断点配置和基线。已有测试维护钩子自动运行这一模式。`pnpm verify --only=ui-sharing` 和 `scripts/ci/m0.sh` 运行全量检查。新增共享入口或例外时，核对调用方和实际页面，按 [共享层开发约定](../agents/shared-development.md) 记录归属及理由。使用 `node scripts/audit/check-ui-sharing.mjs --write-baseline` 后复核基线差异，仅提交本次已审阅的变更。

观象个人档案卡由共享 `Card` 提供材质入口，沿用 `xy-technique-card` 的全息材质，并由 `home-responsive.css` 管理档案布局，因此显式关闭 `Card` 的通用布局。观象「我的常用」的技法图标使用 `currentColor` 继承 `xy-technique-card-icon` 的主题色。这两处存量声明均登记在增量基线中。

名人星盘数据库的独立文档使用 `astrodata-frame.css` 编译全局主题令牌、Tailwind 语义类、Solid Glass 和动效。`AstrodataControls.tsx` 组合共享按钮、输入框、下拉框、卡片、对话框、空态和提示。数据库内页负责检索分栏、分页区间、移动端筛选折叠、星盘几何、离线查询和来源署名。主题消息更新同一个文档，保持当前查询和详情状态。Vite 开发时加载共享源码，生产构建输出独立 HTML 和以内容哈希命名的控件 CSS、JS，一起纳入发布清单。

共享展示夹具：`web/tests/fixtures/solid-glass-components.html`。测试按 [测试管理与维护](../agents/testing.md) 沿用能力套件；本轮证据与任务前文件对比保存在 `.scratch/ui-sharing-unification/`。浏览器已核对两主题、320/390/768/1024、草稿/分页、模态内菜单、逐层 Escape、跨断点保留字段及无障碍降级。内置浏览器拒绝 `Input.dispatchTouchEvent`，因此不作触摸手势通过的声明；200% 字体和真实设备软键盘仍未验证。

## 工作台侧栏

桌面栏宽和参数间距由共享样式管理。`ResponsiveWorkbench` 的手机参数抽屉自动接入。需要成对排布的字段使用 `xy-workbench-settings-grid`，长字段在其直接子项声明 `data-settings-span="full"`。独立工作台可以给现有参数容器添加同一个属性，并复用 `--xy-workbench-settings-width`。盘面和结果区继续使用各自的布局。

需要把桌面三栏限制在结果外框内时，使用 `desktopColumns="standard"` 配合 `desktopFill`，把参数、盘面和判读作为三个直接子项。桌面（从 1024px 起）由共享工作台分配快捷栏以下的可用高度，各栏内容超高时独立滚动。已有固定标题的面板可继续由内层正文滚动。横向表格里的纵向滚动继续交给所在栏的滚动容器。

圆盘使用 `WorkbenchCanvas fit="square"`，在有界桌面工作台内按可用宽高等比缩放。地图和长图表使用默认画布，并由技法管理缩放与滚动。窄栏中的短表可用 `Table fitToPane` 固定列布局并允许换行。

参数栏与手机工作台抽屉外层由 `workbench-settings.css` 使用 `--xy-surface`。自定义布局和独立的技法设置抽屉可以在实际参数容器上使用 `xy-workbench-side`。

参数分组使用 `XQSideSection` 或 `xy-workbench-section`，让容器的底色透出，靠边框和标题区分内容。滚动区域的吸顶工具栏使用面板同色的实底。

判读栏与手机判读抽屉由 `workbench-inspector.css` 统一面板、卡片、标题底、表头和行分隔。普通 `ResponsiveWorkbench` 判读槽自动接入。自定义布局、组件与 Portal 在原有判读容器使用 `data-workbench-inspector="pane"`，沿用现有网格与滚动节点。资料分组可用已有 `Card` 和 `SectionHeader`，或给现有节点声明 `data-inspector-section` 与 `data-inspector-heading`。页签超出可见区域时，`InspectorTabStrip` 提供共享的更多菜单，调用方继续管理页签与内容的关联。表格继续使用共享横向滚动容器，盘面图形和领域状态色由各技法定义。

带标签、提示或校验的选择器由 `XQSelect` 接入 `FieldRow`，普通选择和搜索选择共享可见标签与描述关联。`XQCheckbox` 和 `XQSwitch` 的文字标签使用共享 `Label`。与参数字段并排的操作使用 `Button size="field"`，继承同一字段高度及触控尺寸。占星、七政和印度占星的网格、折叠分组和条件字段由各工作台组织。

## Tailwind CSS

Web 和官网使用 Tailwind v4。`scripts/audit/gen-tokens.mjs` 从主题源生成 `shared/design/tailwind-colors.css`，两个入口都引用它。`bg-xy-surface`、`text-xy-text` 等工具类在控件实际所在的主题作用域读取令牌。尺寸使用 `h-(--xy-field-height)`、`min-h-(--xy-touch)` 等现有令牌引用。官网保留自己的基础重置与排版。

组件的基础布局和间距优先写在 JSX。选择框、组合框和表单状态复用 `web/src/components/ui/control-classes.ts` 中的工具类。依赖技法子选择器和既有层叠顺序的组合可在原样式表用 `@reference` 和 `@apply` 表达。盘面几何、动态网格、原生选择菜单及兼容降级继续由对应 CSS 维护。

Web 的 `web/src/styles/entry.ts` 是全局样式加载顺序的实际入口。全局样式逐文件导入，Vite 可以跟踪热更新。主题映射由两端各自的 `tailwind.css` 载入。

## 技法时间与地点

- `CivilTimeControls` 负责时间组、时间步进、地点摘要及触控尺寸。`DivinationTimeField` 支持弹层和直接分项两种呈现，按入口可选年、月、日期、分钟或秒。起止区间和出生时刻的分钟表单可用 `IsoDateTimeField`。
- `TimePlaceControls` 组合日期、时区、步进和选址。普通面板使用四分钟默认及五档步长，保留已存档的有效自定义步长。只用年份、只用年/月及天文观测年份范围由宿主传入。
- 选址暂存到确认。通用民用时刻按所选日期推算城市时区并保留表上时间。返照、地平坐标、扫描条件等专用入口按各自的时区与提交口径配置。
- 工作台负责区分编辑、快输、步进、此刻、地点和确认，并决定提交时点、是否重起和是否保留已冻结结果。独立的出生、流年、返照、观测和扫描时刻由各自参数保存。

参考功能逐项核对见 [技法时间与地点逐项核对](../verification/2026-11-18-time-place-parity.md)。

## 剩余项共享化契约（2026-11-16）

- `FieldRow` 支持富标签/提示、紧凑密度及 `wrapControl` 隐式 label。已知直接 Input、NativeSelect、Textarea 与原生对应控件会合并提示/错误 `aria-describedby`，保留调用方已有描述；不透明组合控件仍需显式 id 和描述关联。共享展示不改变原生名称、值、事件、ref 或 FormData。
- `Table` 的 `containerProps` 接收原来的滚动容器属性、ref、事件与 aria 名称；一个滚动区域只保留一个所有者，附加说明置于滚动区域外。整卡同时滚动设置与表格的明确场景保留外层滚动，内层 overflow 声明 visible。密度支持 default、compact、dense；dense 用于原有窄列参考表，不由领域 CSS 再定义普通单元格的通用边框/内边距。行高亮和领域颜色可继续由行/格负责。
- `ResultFeedback` 只拥有展示与状态语义；missing/unsolved、loading、error、empty 和已有结果仍由调用方区分。动作可以是失败重试，也可以是领域始终可用的重算。
- `useBoundedFloating` 支持右侧锚定与容器局部坐标，测量实际浮层尺寸，在视口与容器可见交集中夹取；领域仍拥有触发、固定、内容与关闭。帮助和 AI 外壳组合 `OverlayShell`，遮罩/正文一起采用层级角色，保留最近的 Portal 容器。
- `useMediaQuery` 的无 matchMedia 宽度回退为显式选择，默认 SSR/test 静态回退不变。用途相同的订阅读共享注册表；连续图形尺寸测量、非 React 生命周期及用户主动折叠偏好仍属领域。印占判读当前页签由工作台持有，移入手机对话框时保留，切换流派仍按流派默认重置。

剩余报告中的 248 处原生表格声明已经逐项核对：229 处接入共享 Table；19 处为盘面/矩阵/编辑器/隐藏无障碍图形等结构，保留原因在 `table-decisions.json`。这不是给所有 unstyled、inline style 或图形几何判定完成；增量门禁仍保留原基线并按新增候选复核。

本轮执行及验证详见 [最终验收](../verification/2026-11-16-ui-sharing-completion.md)，原始证据保存在 `.scratch/ui-sharing-completion/`。默认前端全量的失败和跳过如实保留，不以候选基线下降代替通过。


## 参考夜色与遗漏外壳补全（2026-11-16）

59 个普通颜色别名以引用连接当前 `--xy-*` 角色；首帧、主题运行时和宣纸色调切换共享同一清单，材质层不再持有另一组普通别名。ACG、天文馆七图层、世俗、塔罗原生解读、铁板框架和分析盘补入 Card / SectionHeader 等公共展示；SectionHeader 保留 h5 标题语义。领域色、原生 disclosure 与图形几何仍由调用方负责。

共享快捷栏独立占行，结构化结果区的全高规则只作用于其余工作台；不能把快捷栏一起拉满，遮住 ACG 等内容。详细结果、原始失败与实际浏览器范围见 [参考夜色验证](../verification/2026-11-16-night-theme-global.md)。
