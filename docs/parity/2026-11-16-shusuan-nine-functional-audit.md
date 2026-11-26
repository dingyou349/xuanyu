# 数算九技法功能对齐审计（2026-11-16）

**结论：尚未与当前星阙参考端一一对齐，不能标记“全部功能完整”。** 两端均有九个主技法，神数正传均有五派；本次发现的主要缺口在主技法接线、铁板选项、长表可读性、河洛生命周期及页面导出。底层算法的多数已测分支可用，不等于使用这些算法的页面已经完整。

审计对象为主工作区 master、产品 HEAD `0d21b3c3`。本轮没有修改产品、断言、金标或用户档案；新增审计报告与复跑脚本。参考来自本机当前源码和现有 8004/8899 服务，36 个所用参考源码 SHA-256 已独立回读核对，无漂移。完整字段清单见 [参考端功能清单](2026-11-16-shusuan-reference-inventory.md)。

## 九项逐一结论

| 技法 | 本次结论 | 已核范围与主要差异 |
| --- | --- | --- |
| 邵子神数 | **未对齐，入口错接** | 参考主邵子按生辰出四位起数、64 钥匙与条文；本地挂载正传本命面板，额外要求父母年龄。左栏起盘后仍无 shaozi.pan；概览/四柱/起数/条文快捷键未接对应结果页；参考有四柱覆写而本地主邵子无对应入口、建盘契约也拒绝这四个键。 |
| 铁板神数 | **部分接入，明显不完整** | 单独点击“计算铁板主盘”可得真实扣入法结果（合成例号码 0865、条文 1865），但参考支持的算盘打数在本地直接拒绝。起运年龄、大运步数、兄弟/婚姻/子女资料未开放；主盘仅核心/宫位两页。框架被正传长表占据，刻数/双胞胎/过房存在失效或未回显，见 F02。 |
| 鬼谷分定经 | **已核核心功能对齐** | 自动/手动年干时干、五个结果页及六段断语有实现；相同直接请求及手动选干的判读快照匹配。时区文本格式有差异，未作为计算错误。未穷举全部天干组合与界面状态。 |
| 北极神数 | **核心功能齐，输出术语不一致** | 自动/手动刻、代码/关键词检索、家亲/财官/八步大运均有实现；实际回包代码和条文相同，但“乾宫”被转成“干宫”。仅有效查询显示“检索”是参考行为。 |
| 南极神数 | **查询与计算可用，手动初值未对齐** | 宫部/建除/宿/密码/星图/宫/度与手动日干支均已接；显式相同选项的判读快照匹配。但切手动古法时本地历年/节月/时支取固定后备，而参考以当前生辰锚定，详见 F05。 |
| 蠢子数 | **已核主要功能对齐** | 三种刻法、三种月日模式、宿/时支/数量、单码/批量/关键词/多标签均有实现和专项；同输入实时判读快照匹配，默认候选一致。部分查询归在同一“检索”页，仍可查看，不计功能缺失。刻数仅标注、不改变候选是参考契约。 |
| 邵子参评数 | **计算对齐，长表和导出有缺口** | 明/古法及三种大运法有实现；基础数、本命/大运和 1–120 岁流年有数据。桌面实际大运表容器仅 7px；下载 TXT 只有本命/大运，缺 120 年流年段。 |
| 河洛理数 | **存在功能阻断和内容缺项** | 九项常用设置及先后天、大限/流年/月/日底层已实现；原生数算能力测试和实服务挂载支持这条算法链。但切入成功回包后可能仍停加载，刷新才显示；长表容器可被压到 0px。行内爻辞、立春/交节标注及部分判断信息未完整呈现，页面 TXT 缺命运篇/起卦详情。 |
| 神数正传 | **五派主要推算对齐，状态保留有差异** | 铁板、邵子、大定、六亲、铁算心易的基准输出和页面分目已核；铁板 108 年可完整读取；当前心易“兄弟”项目实际 TXT 含当前 2040 号。切换流派/选项后未点起盘即刷新，会回默认铁板，未保留参考白名单中的流派偏好；保存参数同步也应复核。 |

“已核范围对齐”只描述本次证据，不能解读为所有日期、选项组合、异常和平台都已穷举通过。

## 已确认缺口与复现

### F01 / P1：主邵子与正传邵子混成一条入口

- 两端生辰置为 1990-01-01 12:00:00、男、UTC+08。参考主邵子立即显示条文 2771、大畜、四位 2/7/7/1、64 钥匙“震 泰爻”。本地同入口标题却为“神数正传 · 邵子神数本命”，父龄/母龄空使另一计算按钮禁用，左栏起盘也仍显示“本次盘面结果没有 shaozi.pan 段”。快捷“条文”不切换到参考结果页。
- 本地 [ShuSuanBoard.tsx:590](../../web/src/renderers/ShuSuanBoard.tsx#L590) 把主 shaozi 交 ShaoziNativePanel；该组件 [15 行起](../../web/src/renderers/shusuan/ShaoziNativePanel.tsx#L15) 声明消费正传 natal/foundations RPC。
- [nativeCapabilities.ts:113](../../web/src/platform/nativeCapabilities.ts#L113) 与 [clientPanels.ts:29](../../web/src/platform/clientPanels.ts#L29) 将 shaozi 作为空壳面板，原有生辰 /shaozi/pan 结果不会产生；真正的正传邵子已另有 ShaoziZhengchuanWorkbench。
- 参考支持的 yearGz/monthGz/dayGz/hourGz 覆写发到本机建盘返回 HTTP 400；[SHAOZI_FIELDS](../../rust/horosa-contract/src/lib.rs#L255) 无这些字段。不能用正传面板里的四柱输入代替主邵子的另一条算法链。
- 证据：.artifacts/shusuan-parity-audit/shaozi-{local,reference}.txt/.jpg 与实时报告 shaozi-four-pillars。

### F02 / P1：铁板主盘与框架选项未完整接通

- 下拉能选择“算盘打数”，点击“计算铁板主盘”直接提示“主盘目前只提供扣入法”；[TiebanNativePanel.tsx:64](../../web/src/renderers/shusuan/TiebanNativePanel.tsx#L64) 明确拒绝。参考同生辰实际支持算盘法，本机通用计算接口的 suanpan 判读快照对照也匹配，属于页面接线缺口。
- 主盘输入仅父母四年；缺 startAge/dayunSteps、siblingsInfo/maritalStatus/childrenInfo。结果页只筛 core/palaces，未按参考完整开放条文/大运等组。源：[TiebanNativePanel.tsx:9](../../web/src/renderers/shusuan/TiebanNativePanel.tsx#L9)、[21](../../web/src/renderers/shusuan/TiebanNativePanel.tsx#L21)、[81](../../web/src/renderers/shusuan/TiebanNativePanel.tsx#L81)。
- 刻数选“二刻”，框架仍为“午时初刻＝全日第49刻”；[ShuSuanBoard.tsx:639](../../web/src/renderers/ShuSuanBoard.tsx#L639) 对中文刻名做 Number(ke) || 1，所有中文名均回落 1。斗宫也没有第 9–12 刻可选。
- 双胞胎上/中/下分和过房状态仅保存到 React state，未传框架/请求/标记；参考只要求框架头标记，不能据此承诺改变秘传数法。源：[选项](../../web/src/renderers/shusuan/ShuSuanOptionsPanel.tsx#L380)、[框架 props](../../web/src/renderers/ShuSuanBoard.tsx#L634)。
- 主算法还额外列“太玄数”“八卦滚”，流派多列“中原洛阳”“清代秘本”，参考没有这些同级主算法/派别选择；当前选它们不能得到独立主盘。不能把多出来的可选名称计作已支持能力。
- 框架面板还将正传完整本命与 108 年加入主铁板并写入 tieban 快照，和参考“主盘＋独立框架”的分工不同，修复时应一并核对，不能仅把标题改名。
- 证据：tieban-suanpan-rejected.txt、tieban-ke-twin-adopted.txt、tieban-kunji-native.txt。

### F03 / P1：河洛与参评长表数据存在但被布局压缩

- 实际河洛大限表有 12 行、展开流年有 6 行，但 data-slot=table-container 的 clientHeight 为 0、scrollHeight 为 460；先后天卡也被裁去部分六爻/正文。通过 DOM 可读到数据不代表用户能操作。
- 参评实际 9 行大运的表容器 clientHeight 为 7、scrollHeight 为 328；120 行流年容器约 436px，后者可滚动。只说“有两张表”会漏掉前者。
- 相关组合为工作台固定高度内的纵向 flex、共享 Card 的 flex-shrink/overflow-hidden，以及表容器；定位：[HeluoWorkbench.css:1](../../web/src/renderers/shusuan/HeluoWorkbench.css#L1)、[CanpingWorkbench.tsx:95](../../web/src/renderers/shusuan/CanpingWorkbench.tsx#L95)、[HeluoReferenceView.tsx:122](../../web/src/renderers/shusuan/HeluoReferenceView.tsx#L122)。本次只定位链路，没有更改 CSS。
- 证据：heluo-clipped-geometry.json、heluo-table-clipped.jpg、canping-longtable.jpg。

### F04 / P1：河洛成功回包后可停在加载

- 经技法轨道切入河洛时，当前浏览器请求 shusuan/heluo-from-birth 返回 HTTP 200、ResultCode=0，包含水地比/雷水解、birth/reading/daYun/selected/texts/judgement；相同页面仍“正在计算河洛命盘…”，高级区按钮也一直 disabled。
- 刷新同一页后可恢复为真结果，说明不是生辰不完整或服务不支持；曾出现手动计算可恢复，但后续切入再次复现，不能把重试当作修复。
- [HeluoNativePeriodPanel.tsx:175](../../web/src/renderers/shusuan/HeluoNativePeriodPanel.tsx#L175) 的来源重置 effects 与 [请求序列守卫](../../web/src/renderers/shusuan/HeluoNativePeriodPanel.tsx#L239) 应联合调查；没有进一步把根因断言成已验证实现结论。
- 证据：heluo-network-entry.json、heluo-network-body.json、heluo-entry-stuck.jpg。不以初次切入的瞬时空态认定错误，而是在成功响应并经过后续观察后记录。

### F05 / P2：南极手动古法默认锚点不跟随出生时刻

- 同 1990-01-01 12:00 生辰，切手动古法：参考历年 1989、节月 11、时支午；本地为 1990、1、子。直接按本地默认起盘会进入不同输入。
- [readNanjiSettings](../../web/src/renderers/shusuan/NanjiOptions.tsx#L36) 只取公历年份并把节月/时支回退 1/子；没有参考 kinAstroFieldsSync 的农历年/节月/时支锚定。显式给相同参数的原生判读快照可匹配，不应误判整个南极算法缺失。
- 对照脚本必须按参考 UI 把立春传 "0"/"1"，本机契约传 boolean；首次把 JSON false 直接发参考导致差异，已校正，**该脚本错误不列为产品问题**。
- 证据：nanji-manual-{local,reference}.txt。

### F06 / P2：页面快照与参考完整正文仍有断层

- 参评页面已显示 120 年流年，实际下载 TXT 959 字符却仅 [起盘]/[本命]/[大运·歲運]。原因链：[ShuSuanBoard.tsx:367](../../web/src/renderers/ShuSuanBoard.tsx#L367) 调用 canpingSnapshotFromNative 未带 liunianRows，[CanpingWorkbench](../../web/src/renderers/shusuan/CanpingWorkbench.tsx#L53) 取得流年后没有更新正文；builder 仅拿到 rows 才出全流年。
- 河洛实际 TXT 3561 字符包含大限和流年，但缺 [命运篇]、[起卦详情]；[断验] 标题存在不表示判断内容完整。[HeluoNativePeriodPanel.tsx:263](../../web/src/renderers/shusuan/HeluoNativePeriodPanel.tsx#L263) 写旧适配快照，[adapters-b.ts:88](../../web/src/ai/original/shusuan/adapters-b.ts#L88) 丢弃已返回的 judgement/solarTerm/fullSnapshot，仅取 jiGuo/season 等旧字段。
- AI 无头高级河洛挂载另有正确复算路径，两项真实服务测试通过；这不能替页面导出作保证。
- 心易“兄弟”项目 TXT 实测正确，未把所有正传导出一概认定有错。
- 证据：canping-page-export.txt、heluo-page-export.txt、zhengchuan-xinyi-before-execute.txt。

### F07 / P2：正传偏好与当前参数未持续保留

- 从默认铁板切心易、改查询项目为兄弟，不点起盘即可真算并成功导出当前结果；刷新后流派却回铁板。参考白名单包含 zhengchuanSchool，应跨刷新保留。
- 本地 [useState/default](../../web/src/renderers/ShuSuanBoard.tsx#L279) 只读 chart.params.options；[切流派](../../web/src/renderers/ShuSuanBoard.tsx#L567) 只改局部 state，只有起盘会合入父级参数。[App.updateSanshiOptions](../../web/src/App.tsx#L1443) 的接收名单也没有 zhengchuan。未实写用户档案，因此“保存后重开具体丢哪些临时字段”仍为源码线索，**没有声称已执行完整存档回环**。
- 参考本身也只持久化 schema 白名单，查询文本/逐次手订通常不保存；不得把这些参考原本不保存的临时字段算作缺陷。
- 证据：zhengchuan-school-after-reload.txt 与参考清单的保存章节。

### F08 / P2：乾卦/乾宫被简化转换误成“干”

- 21 组同参服务对照中 5 组只差这类术语：邵子“时位 1（乾）”、铁板“得乾初爻”、北极家亲“乾宫”。编号和条文未因此改变，但术语不与当前参考一致。
- 转换路径：[display_text](../../rust/horosa-contract/src/shusuan_kinastro.rs#L227) 与字典中的乾→干映射，应按领域词保护，不能全局反向替换普通“干”。未修改来源金标。

### F09 / P2：河洛细节交互与信息显示仍少于参考

- 参考点大限行会插入爻辞（13 行变 14），箭头独立打开流年。本地同样点行后还是 13 行，只有箭头操作，缺每层独立行内爻辞。
- 参考流年显示公历年及“立春 02-04 04:27”，流月显示“立春/交节”；本地只显示年份干支/月支，无交节时间。部分命盘判断项（如众宗、顺逆细分、元堂判格）也未完整映射。
- 实现：[HeluoReferenceView.tsx:124](../../web/src/renderers/shusuan/HeluoReferenceView.tsx#L124) 的 tr 无点行事件；[135 行起](../../web/src/renderers/shusuan/HeluoReferenceView.tsx#L135) 只有日期按钮。实际流月入口又受 F03 遮挡，不应宣称已完成四层浏览器贯通。

## 测试与对照结果

| 执行范围 | 结果与证据 |
| --- | --- |
| 数算前端 51 文件 | 368 通过、3 失败、2 跳过（373）；退出 1。run-1794803038780-ea6d15dd-da04-4adf-bd4a-99c82b82b22f。 |
| 另启用河洛实服务挂载 | 设置 HOROSA_MOUNT_TEST_URL=http://127.0.0.1:8092，2/2 通过，退出 0。run-1794803704819-abfd5577-1d7b-47f1-b696-535ad90653cd；补执行了上行原跳过两项，不累计为新增独立用例。 |
| Rust horosa-shusuan --lib | 50/50 通过，0 ignored，退出 0；含实际参考金标的邵子/参评/河洛/大定/六亲等。 |
| Rust 两个工作台契约套件 | shusuan_workbench_v3132 5/5、tieban_native_v3132 2/2，退出 0。 |
| 当前参考与本机 HTTP 完整快照 | 21 组，15 匹配、6 不匹配，退出 1；5 个术语差异、1 个覆写被拒绝。统一日界并明确每技法性别；仅规范整小时 UTC 文本与删除本机额外日界说明，未把乾/干差异归一。 |
| 参考源指纹复核 | 清单 36/36 与当前字节一致。 |

HTTP 以完整判读快照为比较边界，没有逐字段比较整个 JSON 的所有 raw 附加值。

前端三项失败分别为：大定与六亲用旧“起盘日期”label 找控件、心易用旧“女 (坤造)”radio 名。它们在执行后续断言前失败；当前已变为“数算时间”弹层和“女命”，本次未修改测试，也没有据此把全部后续行为判定为通过。主邵子“错误入口”的已有测试还在验证正传本命 RPC，说明测试通过可与模块分工错误同时存在，应补当前参考驱动的入口回归。

主要命令：

~~~powershell
node scripts/test-maintenance/cli.mjs run --suite web --workers 4 -- <.scratch/shusuan-parity-audit/test-files.json 中的51条路径>
cargo test -p horosa-shusuan --lib --offline
cargo test -p horosa-contract --test shusuan_workbench_v3132 --test tieban_native_v3132 --offline
node scripts/audit/shusuan-nine-functional-parity.mjs
~~~

Rust 命令均设置 CARGO_INCREMENTAL=0，复用 target。HTTP 脚本可通过 SHUSUAN_REFERENCE_BASE / SHUSUAN_NATIVE_BASE 指向既有服务，默认 8899/8090；结果在 .artifacts/shusuan-parity-audit/live-service-parity.json。所有初步脚本的输入类型误差已另存，不作为正式缺陷数量；正式复跑脚本位于 scripts/audit。

## 浏览器覆盖和边界

- 打开全部九主技法与正传五派；桌面实际比较基础结果、主算法、刻位、南极手动初值、河洛成功响应/刷新/表格和行操作，以及实际 TXT 内容。390×844 下核对数算参数/判读抽屉、九技法入口及 108 岁全表，结束已恢复视口。未验证真实触摸。
- 浏览器统一了日期/时间/性别/时区；保留两端既有地点（参考 119e19/26n04，本地 120/30），所以不以浏览器基准盘替代所有数值的严格同参证明。数值严格对照以 HTTP 脚本的相同坐标为准。
- 用户档案未增删；没有执行真实 AI 模型或改数据库；存档 UI 之外的完整保存重开回环未执行。未再次跑全 Web/云端/桌面打包，此轮产品只读，无需用构建成功冒充本次功能对齐。
- 已恢复本地原铁板、1990-01-01 12:00、男、墨夜及原选项；参考回到占星、原 2026-11-16 03:36:04 与原地点/流派。没有启动新服务，既有端口保留。审计下载的三个 TXT 为合成资料，副本保存在审计制品目录。

## 后续批次

优先修 F01/F02 两个主入口，再修 F03/F04 结果可读与请求生命周期；随后补 F05–F09 的锚点、快照、偏好、术语和细节，同时原位维护测试选择器。每一批都需保留当前证据并复跑，不能因算法金标通过而将九项统一标完成。任务拆分位于 .scratch/shusuan-parity-audit/issues/。

## 修复后复验

F01–F09 已在后续功能批次修复，原审计证据与本报告修复前结论保留。修复范围、独立复核、真实HTTP/浏览器/保存回环、全量失败及定向复跑见 [补全验收报告](../verification/2026-11-16-shusuan-parity-completion.md)。这不是对全仓全部测试通过的声明。
