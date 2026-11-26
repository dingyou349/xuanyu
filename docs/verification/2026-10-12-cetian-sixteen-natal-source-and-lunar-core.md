# 2026-10-12 策天十八飞星大批量起盘核心对齐（中文验收）

## 原版与状态

基线：master/origin/master 1e52d27990ee24fcfc760bb0f632b9f435be5d0d。
Windows 星阙真实原始源码：astropy/astrostudy/cetian_ziwei.py，SHA256=253895b547e7e023b2939703b749813dd210b3b34569dac90205dde14b2e58c5。
已增加 16 个原版独立本命源算法，加上先前策天移语 11 个源函数，共同属于策天飞星一个技法家族，不能冒充 27 个不同一级技法完全对齐。

原版全部一级模块 27 个、原版静态 AST 锚点 47,059 个、其中导航候选 693 个；这三个分母不等价。完整跨参数、跨 UI、存档和 Web/Android/Harmony 端到端验收的一级模块数仍为 0，27 个尚未获得全功能验收证据，不等于 27 个都没有代码。

## 集中迁移的十六项计算

| 原版函数 | 实现内容 | 真值例数 |
|---|---|---:|
| _get_hour_branch | 午夜交界时辰地支 | 96 |
| _get_year_stem | 农历年干 | 96 |
| _get_year_branch | 农历年支 | 96 |
| _get_ming_gong_branch | 旧法命宫 | 96 |
| _get_shen_gong_branch | 旧法身宫 | 96 |
| _get_ming_gong_stem | 五虎遁宫干 | 96 |
| _get_wu_xing_ju | 纳音五行局 | 96 |
| _get_ziwei_branch | 农历日与五行局起紫微 | 246 |
| _place_cetian_main_stars | 十二正曜逆布/顺布完整宫位 | 120 |
| _place_cetian_aux_stars | 七副曜随年/月起宫 | 240 |
| _compute_cetian_sihua | 十干四化 | 96 |
| _compute_sanhe_groups | 三合宫组 | 96 |
| _compute_star_flights | 飞星线路与原文 | 108 |
| _detect_patterns | 同宫、对宫、夹命古法格局 | 108 |
| _compute_cetian_feixing | 宫干飞化 | 96 |
| _build_cetian_palaces | 策天本书与旧南派双盘、十二宫、两种大限口径、庙旺学校、四化飞星与古法格局全部返回字段 | 96 |
| 合计 | 16个实际原版源算法 | 1878 |

源真值生成器 scripts/generate-rust-cetian-natal-source-oracle.py 实际编译、执行源文件原样 AST 函数体；未修改原版函数本体；将原版13套常量及原 Python 字典插入顺序冻结于 web/src-tauri/resources/cetian-natal-original-source-tables.json，和 golden 结果文件分离。所有单函数全字段原版实际输出共1878例：web/src-tauri/test-data/cetian-natal-original-source-oracle.json。

Rust 算法：web/src-tauri/src/cetian_natal.rs；真实 RPC：mingother/cetian/natal-core；明确 completeCetianAvailable:false。不可把纯函数局部成功算作全部整盘成功。

## 额外 84 组农历输入十二宫组合真值与页面联动

原版 compute_cetian_ziwei_chart 所用本命安星和排宫函数全部独立实际执行，再根据原版调用链对84种核准农历年月日、出生时支、男女、书法/旧南派、逆布/顺布、安身取整、顺逆大限及亮度流派的结果进行组合真值冻结。组合真值源：web/src-tauri/test-data/cetian-lunar-input-source-functions-oracle.json。

**本项只验证原版函数真实输出的组合结果，而非原版原始 compute_cetian_ziwei_chart 通过完整真实 sxtwl+Swiss 天文执行的端到端 golden。**

新增 Rust RPC mingother/cetian/lunar-core，强制提供核准农历年月日、时支和真实男女，不以演示宫位或固定出生时间代替；不支持的选项和越界拒绝。返回确实计算的12宫星曜、命身宫、五行局、四化、格局、大限等和 requiresVerifiedLunarBirthInput:true / completeCetianAvailable:false。

web/src/renderers/CetianNatalPanel.tsx 已接入 web/src/renderers/CetianYiYuPanel.tsx。在页面中录入真实农历，切换策天本书/旧南派与原版可用子选项，实算后显示十二宫，并将输出自动传给移语十一法中运限、断诀、阴阳宫等函数；参数修改后清空旧宫表，杜绝时间错配。不连接原生 Rust 时关闭模拟结果。前端新增测试 web/tests/cetian-natal-original-native.test.tsx，覆盖 UI 真实参数、双法、无农历输入、离线拒绝及自动回填联动。

## 全功能对齐账本及统一审查

更新生成器 scripts/audit-technique-parity-coverage.py 与 docs/parity/2026-10-12-technique-coverage.json、.md，现登记策天本命16+移语11=27项源函数，共2,799个真正从原版 Python 函数产生的独立 golden，及84组源函数组合真值。本轮仍不将策天一级模块标记为完整。

逐项复审后仍未完成的主要内容：
- 策天原始全盘函数的 sxtwl 真农历转换、经典朔望月 Swiss 历算、动态太阳节气、太阳躔宿与三日宫、完整原版输出逐字段和原版盘面 SVG/HTML/保存恢复。
- 七政四余择日的 mode2/mode3 动态宿界、宿度主、立春化禄及93天完整扫描、原版扫段逐分钟边界真值。
- 其他一级领域的所有子页面、选项、原版全文、组合技法、真实跨端保存/Android/Harmony端运行尚需逐项关闭；不得假称所有缺口已在一轮完成。
- 旧模块展示通用结果断言存在九项未解决的历史专项失败（数算六项、印占两项、七政一项），不可为了全绿新增虚构的通用结果容器。

结论：本阶段一次批量迁入高价值16项原版独立算法并接成真实可用的农历输入本命宫链路；准确性需通过原版函数逐字段真值，整体项目所有技法完全对齐的目标仍未达成。

## 本阶段集中审查发现并修复的问题

首次全库 Rust 307 项中通过 306 项，唯一失败是旧 Kentang / 书法两模式的输入参数 method 与此次通用 RPC 方法名冲突：错误地把 _build_cetian_palaces 的 method=book/kentang 覆盖为内部函数名称。现改为对外用 sourceMethod 选择 16 种源函数，而原始参数 method 保留选择 book/kentang；同时支持无原始 method 参数的旧简式调用方式。发现后专项 1/1 已真正通过。这属于修复真实参数冲突，未修改原版源真值。终验必须再完整验证后才能宣布全绿。

## 验证记录

- 真正原版 Python AST 16函数 1,878 组与 84 组源函数组合真值，独立生成成功；与前轮移语 11 函数 921 组累积为策天 27 函数和 2,799 独立真值。验收账本 --check 通过。
- **首次 Rust 全库：306/307，通过数 306，唯一原生 RPC 双 method 字段碰撞失败**；已按照前节修复且专项 1/1 通过，不丢弃失败记录。
- **最终重新完整 Rust 全库：307/307 通过，0 失败**；Rust阶段 **183.92 秒**，测试执行 182.42 秒。两次全库是因为首次发现实际缺陷后修复必须重做验收，不是每个源函数重复跑全库。
- **最终前端回归：6个相关测试文件 37/37 通过，0 失败，阶段 8.39 秒**；包括新策天本命/移语、模块参数和七政已有交互。
- **TypeScript 正式检查及 Vite 生产构建：均通过，生产构建单次 43.83 秒，阶段 71.32 秒**；只有混合静态动态引入及 >1.5MB chunk 非阻断警告。
- 最终官方集中终验 3 阶段均通过，总 **263.68 秒**；机器报告留在本机 .artifacts/cetian-natal-sixteen-repaired-final-validation.json，未作为本轮源码提交。
- 前一轮另外扩大执行的旧 modules.test.tsx 留有9项失败，未包含在本轮37项范围中；不能宣称完整全前端已100%通过，更不能据此宣称27一级技法完全对齐。
