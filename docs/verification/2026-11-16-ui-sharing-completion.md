# UI 剩余共享化最终验收

2026-11-16。范围是 `.scratch/ui-sharing-unification/remaining-audit.md` 所列九类；使用主工作区 master，保留既有脏改与用户数据，未新建工作树、未自动提交。

| 类别 | 已完成 | 保留边界/证据 |
| --- | --- | --- |
| 按钮 | MobileHome、TechniqueInput 使用共享 Button | 报告范围内原生按钮声明 0 |
| AI 公共卡片 | AiCard/AiWorkspaceCard/Section、标题、动作区组合共享 Card/SectionHeader | 领域包装 API 保留 |
| 印占信息卡 | 五支、星曜、KP、择时、八分、大运等普通卡片共享外壳 | 矩阵和盘面独立 |
| 普通表格 | LabTable/ArtsTable/SmallTable 与普通声明接入 Table | 248 处：229 迁移，19 有据保留 |
| 择日与数算 | ZeriSection/ZeriKV、策天、一掌经、河洛等组合共享卡片/键值 | 保留算法与内容 |
| 字段与数值 | 局部 Field/Row、占星侧栏及 57 个 AI 字段接入 FieldRow | 193 个数值声明保留原 value/change/blur/key 协议 |
| 状态反馈 | LabNotice/ArtsRetry/Vedic Unavailable 及 116 处普通状态接入 ResultFeedback | 请求、旧结果、取消和重试仍由领域持有 |
| 浮层与层级 | 主限、玄史、轮盘使用共享测量定位；帮助及 AI 弹层组合 OverlayShell | 保留所属 Portal、菜单与模态层级、焦点 |
| 响应式 | ModuleResults、六爻、推运、技法选择、塔罗、七政、主限等复用注册断点 | 图形连续测量、非 React 生命周期保留；印占页签跨断点保持 |

## 验证结果

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| 最终 TypeScript | 通过 | `.scratch/ui-sharing-completion/09-typecheck-final.log` |
| Web 生产构建 | 通过，Vite 33.58 秒，复用 web/dist | `.scratch/ui-sharing-completion/09-production-build.log` |
| 主题/契约令牌 | 通过 | gen-tokens --check |
| 共享化增量 | 通过：0 新候选、5240 存量候选 | check-ui-sharing；未更新基线 |
| 默认 Web 全量 | **未通过**；1435 文件，11264 项：10878 通过、17 失败、369 跳过 | `.scratch/ui-sharing-completion/full-health-final.json` / `.scratch/ui-sharing-completion/full-web-final.log` |
| 全量后的能力与来源专项 | 6 文件 /31 项全部通过 | `.scratch/ui-sharing-completion/09-post-full-capabilities.log` |
| 跨断点印占页签 | 4 文件 /29 项全部通过 | `.scratch/ui-sharing-completion/09-vedic-breakpoint-green.log` |
| 数值事件协议 | 193 个声明 /95 文件，无漂移 | `numeric-protocol-verification.json` |
| 独立只读复核 | 原3项已修复；最终补查未发现新确定问题 | `review-final.md` |

完整运行采用 threads /8 workers，Vitest Duration1053.66秒。此前中断的全量只保留进度，不作成功依据。

全量结束后维护了4个既有能力文件：3个古典卡片测试改为查询共享 h4 标题，印占缺数据测试区分列标题与 tbody 数据行并继续断言缺失状态；卡片顺序、星体选择、来源值和零虚构数据要求均保留。由此产生的5条全量失败在6文件31项专项中实际通过。没有改产品源码或数值金标来消除失败；原始全量17失败报告未改写，也没有把专项结果冒称为第二次全量通过。最后测试查询类型选项校正后，最终2文件5项定向复测全部通过（09-final-heading-capabilities.log）。

仍有12条与目标开始前报告同名的失败，见下表与 `final-failure-resolution.json`。名称相同只说明存在历史记录，不证明它们无害、已退役或不需要处理。369项跳过包括显式真实服务联调等条件范围，不等于通过。

| 文件 | 保留的失败用例 |
| --- | --- |
| `eastasia-zhufang-source-v314.test.ts` | 3.14 pure calendar provenance preserves all pre-existing Bazi bytes after removing the exact facts layer |
| `astro-note-archive-link.test.tsx` | 命盘笔记 · 占星结果区接线 占星结果页原位渲染笔记块；底部快捷坞「笔记」改为页内定位（不再跳 #history） |
| `bazi-desktop-studio.test.tsx` | PC 星阙端 3 栏八字工作台 (BaZi Desktop Studio Suite) handles time stepping with 4-minute intervals ('四分钟') correctly |
| `current-moment-zone-v3132.test.tsx` | 3.13.2 此刻按命盘时区取民用时间 印占将面板时区的当前时刻传给宿主 |
| `current-moment-zone-v3132.test.tsx` | 3.13.2 此刻按命盘时区取民用时间 数算从实际命盘接收时区，确定时提交相同时间 |
| `current-moment-zone-v3132.test.tsx` | 3.13.2 此刻按命盘时区取民用时间 印占和数算遇到无效时区时保留原时刻 |
| `current-moment-zone-v3132.test.tsx` | 3.13.2 此刻按命盘时区取民用时间 旧盘没有时区时按参考端默认东八区计算 |
| `shusuan-zhengchuan-dading-v3132.test.tsx` | 神数正传 · 大定 清空当前出生日期时停用旧盘 |
| `shusuan-zhengchuan-liuqin-v3132.test.tsx` | 神数正传 · 六亲 演算时辰与天象联动，不影响出生时支；清空日期后停用旧盘 |
| `shusuan-zhengchuan-xinyi-v3132.test.tsx` | 神数正传 · 铁算心易 按参考查询表展示八刻、项目和性情，选择项与所得同步 |
| `tarot-current-reference-parity.test.tsx` | 塔罗与当前参考端的输入行为 时间步长 年 按参考端调整并提交当地时间 |
| `tarot-current-reference-parity.test.tsx` | 塔罗与当前参考端的输入行为 时间步长 月 按参考端调整并提交当地时间 |

## 行为与来源

领域计算与历史数值金标未改。来源受控的 AstroExtraCommon 与 AcgLayerData 仅声明精确可逆 UI 适配；还原后原始摘要保持一致。适配记录为 `web/tests/fixtures/ui-sharing-source-adaptations.json`，相关来源套件已运行。193 个原生/可空/自定义数值声明的事件协议逐项记录在 `numeric-protocol-review.json`；没有把所有输入强制转成统一解析器。

任务前文件字节与本任务文件清单位于 `.scratch/ui-sharing-completion/before/` 和 `changed-files.json`，供精确审查。

## 浏览器

实际页面核对了宣纸/墨夜、桌面及 320/390 宽度、表格键盘横向滚动、嵌套菜单命中、逐层 Escape 与返回焦点、主限空数值草稿和焦点跨断点保持、AI 长正文滚动与字段描述，以及印占判读页签双向跨断点保持。详细观察及截图位于 `browser-verification.json` 与 `evidence/`。未发送 AI 请求或创建任务；复用了既有服务，恢复墨夜与推运星历页，清除了两页的临时设备尺寸和浏览器覆盖。

真实触摸手势、软键盘、200% 字号、全部技法逐页流程，以及依赖不可用测试库 55434 的账号/AI 端到端链路，未由本轮证明。

独立只读复核发现的 AI 滚动、表格滚动容器和字段描述问题均已修复并复核；最终标题、密度、内距和页签状态补查未发现新的确定问题。

## 适用项与例外

最终静态主入口图的本报告范围：原生按钮声明0、指定普通卡片原生容器0；19处原生表格与逐项保留表的文件/数量完全吻合。共享化门禁仍有5240个存量候选，包含领域几何、兼容 render/unstyled、行高亮等；数字不是缺陷数，也不表示这些候选全部可以删除。

| 保留位置 | 数量 | 依据 |
| --- | --- | --- |
| `renderers/astroClassical/TermsEditor.tsx` 声明1 | 1 | Editable terms grid: native table layout, cell validation and input navigation; shared fields own controls, domain CSS owns grid. |
| `renderers/astroEgypt/AstroEgyptDecanPanel.tsx` 声明5 | 1 | 36-decan by 12-night-hour star clock matrix; orientation, cell markers and column widths encode domain meaning. |
| `renderers/astroEgypt/AstroEgyptDecanPanel.tsx` 声明6 | 1 | Transposed reference star-clock matrix; paired with declaration 5. |
| `renderers/JieQiOriginalFourColumnsPanel.tsx` 声明1 | 1 | Four pillars are the primary chart, with pillar grouping and domain colors. |
| `renderers/jinkou/JinKouPan.tsx` 声明2 | 1 | Four-position primary chart; row geometry and text order are the chart. |
| `renderers/liuyao/LiuYaoNativeBoard.tsx` 声明1 | 1 | Six-line primary chart with yao geometry, line movement and domain color; not a plain results list. |
| `renderers/mantic/GeoMancyHouseData.tsx` 声明1 | 1 | Visually hidden accessible chart equivalent; a visible scroll wrapper would expose hidden content. |
| `renderers/mantic/GeoMancyPlanetaryWheel.tsx` 声明1 | 1 | Visually hidden accessible chart equivalent; retain the accessibility-only layout. |
| `renderers/TongSheFaPanel.tsx` 声明1 | 1 | Four trigrams form a spatial chart; yin/yang layout and line geometry are meaningful. |
| `renderers/vedic/VedicAshtakavargaPanel.tsx` 声明1 | 1 | BAV sign by planet matrix, domain totals and color scale. |
| `renderers/vedic/VedicAshtakavargaPanel.tsx` 声明2 | 1 | Planet by sign bindu matrix, paired sign axis. |
| `renderers/vedic/VedicAshtakavargaPanel.tsx` 声明4 | 1 | Kakshya sign by lord matrix; cell values and colors encode domain meaning. |
| `renderers/vedic/VedicExtraPanels.tsx` 声明15 | 1 | Graha Drishti planet aspect matrix; preserve row/column axes and strength cells. |
| `renderers/vedic/VedicExtraPanels.tsx` 声明16 | 1 | Rasi Drishti sign aspect matrix; preserve sign axes and cell marks. |
| `renderers/vedic/VedicKpTimingPanel.tsx` 声明4 | 1 | Planet by house significator matrix with domain marks. |
| `renderers/vedic/VedicPlanetDetailPanel.tsx` 声明3 | 1 | Planet friendship matrix with symmetric axes and relationship colors. |
| `renderers/XiaoChengTuPanel.tsx` 声明1 | 1 | Nine-palace primary chart; fixed 3 by 3 geometry. |
| `renderers/XiaoChengTuPanel.tsx` 声明2 | 1 | 64-hexagram upper/lower-trigram lookup matrix; preserve both axes and cell actions. |
| `xuanshi/XuanShiCelestial.tsx` 声明1 | 1 | Dynasty by omen heatmap: cell color intensity encodes event count and buttons drill down along either axis. Retain matrix styles and outer scroll. |

保留原生表单协议的数值字段仍使用共享 Input/XQInput 外观；可空、受控/非受控、即时与确认提交按原所有者执行。几何、矩阵轴、数据颜色、隐藏无障碍文本与细粒度输入导航不属于普通 Table 的数据列表皮肤。

## 交付范围

九类报告的适用入口已经统一，浏览器验证中的实质回归已修复，必须的类型、构建、专项与完整默认前端范围均已执行。全套依然未通过，历史同名失败及未验证的设备/服务范围保留。没有新建工作树或提交，工作区原有修改和 .data 均保留。
