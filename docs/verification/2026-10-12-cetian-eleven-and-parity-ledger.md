# 2026-10-12 一批集中11项策天飞星移语计算＋全技法覆盖矩阵（中文验收）

## 来源与边界

起点 master=origin/master=0ddacbe6cee03e1a50044c1bef9ccf12ec4d910e。原版 Windows 项目 Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c，直接对照 astropy/astrostudy/cetian_yiyu.py 和 cetian_yiyu_data.py，并提取 cetian_ziwei.py 的 CETIAN_STAR_LORE 十九星志。

这轮集中实施 11 个**原版独立源计算函数**，属于同一个策天飞星移语技法家族，不是 11 个不同一级流派。算法对齐不能自动代表原版界面、全参数、宿度星历、保存与跨设备已全功能完成。对策天完整性始终返回 completeCetianAvailable=false。

## 十一项原版计算与真值

| 源函数 | 核心输出 | 真正运行原版样例 |
| --- | --- | ---: |
| compute_zayao | 杂曜安星、原书天罗与中天太极双法、驿马与原文注 | 75 |
| compute_liunian | 十二主序流年星、七煞生时与岁数双法、飞哭、小哭、三台八座、红鸾天喜、原书飞星 | 75 |
| compute_shensha | 岁前、岁后、本生年干、流年干与月煞四类全表 | 75 |
| compute_huizhao | 四正、三合、对照、逐宫会照原文 | 75 |
| compute_yunxian | 十二大限与五行步位、童限15岁、凶限歌、忌限、顺逆 | 87 |
| compute_bianyao | 本命与流年十干变曜、官星变曜及原文 | 75 |
| match_duanjue | 太元赋、所临星论、宫坐星断、金镜图、诸星格、关煞、身宫吉凶七组真实条件判诀 | 87 |
| compute_yinyang_gong | 原版十九星阴阳志与宫阴阳相得判辞 | 75 |
| compute_nayin | 六十甲子纳音，含奇偶非法干支边界 | 135 |
| collect_xingge_verses | 依实际命盘星曜挑选星解、运限歌，重复去除并保持原书宫序 | 75 |
| ruyuan_month_row | 入垣图龙池凤阁逐月取表 | 87 |
| **合计** | **11 个原版纯函数** | **921** |

真值生成器 scripts/generate-rust-cetian-yiyu-original-oracle.py 对原版函数进行原样 AST 提取、编译及运行，数据层使用 runpy 实际执行原始文件，十九星志直接从原版常量 AST 提取。真值文件 web/src-tauri/test-data/cetian-yiyu-original-source-oracle.json；Rust 运行时所需原版固定表单独保存于 web/src-tauri/resources/cetian-yiyu-original-source-tables.json，不得把运行时算法替换成查 golden。

原版 SHA256：
- cetian_yiyu.py = 90c562febe703f1ad48e5d1b866e4b99ae63fac1f0ad112bb767f5c0d65be470
- cetian_yiyu_data.py = 320c92b45358ec74edd23814a9af0861e0beb14177d1ddb245eaf81bd202023a
- cetian_ziwei.py = 253895b547e7e023b2939703b749813dd210b3b34569dac90205dde14b2e58c5

Rust web/src-tauri/src/cetian_yiyu.rs 实装全部十一函数，RPC mingother/cetian/yiyu 可逐方法接收业务参数，返回原版字段与中文原文。严格保证范围外参数拒绝；原始 921 例逐字段原生 Rust 对验。

## 接入真实可用 UI

CLIENT_STANDALONE_MODULES 注册「策天飞星·移语本」，标记 partial-core 而非完整；domainRegistry 与 ModuleResults 加入可达页面。web/src/renderers/CetianYiYuPanel.tsx 允许选择 11 个方法，输入真实农历、年干支、命身宫、目标流年与出生时支，天罗双法、七煞双法和顺逆均参与 Rust 参数；原生结果直接渲染源字段 JSON。

**拒绝虚构十二宫**：对运限、断诀、阴阳宫与星解，必须自行提供原版完整真实十二宫星曜 JSON，且验证12支互异、星曜字段类型。阴阳宫默认选用从星阙原版十九星志直接冻结的真实数据；手工覆盖为可选项。浏览器没有原生 Rust、缺参数、错误 JSON、数据不全时拒绝以演示样例补值。界面明确说明此阶段产出的查询结果尚不能作为完整命盘保存恢复。

## 可持续覆盖矩阵

生成器 scripts/audit-technique-parity-coverage.py 可运行与 --check 比对：
- docs/parity/2026-10-12-technique-coverage.json
- docs/parity/2026-10-12-technique-coverage.md

直接分析原版 src/pages/index.js 的 navigationPages：**27 个一级入口**，无单个一级模块达到「原版所有方法、全部可选参数、完整交互、存档恢复及 Web/Android/Harmony 原版真值闭环」的完整验收证据，故完整验收状态 0/27。
进一步把原版 47,059 个 AST 静态源锚点中的 **693 个导航、页签及菜单锚点**列入机器可读详细矩阵，含精确原版文件与行号；这些包括帮助、嵌套界面、系统设置与技术选择，均不能直接视为独立技法个数。
保留 2026-10-05 历史审计的 36 个具体缺口名，但这不是当前仍缺 36 项的证明：随后已有多轮实现，逐个仍需要按当前真实源验收状态更新。
11 个新源函数在算法层标为 original-source-golden-covered，页面层/全部原版选项/原生跨平台仍标 not-verified，不能因专项计算对了就把策天整个流派升为 full-verified。

## 阶段尚未对齐及验收限制

1. 策天星盘基础 CetianChart 与十二宫星曜动态起盘、本命太阳躔宿、三日宫、完整十七飞星与外盘联动、运限参数联动以及更多历史规则尚未整体移植；本阶段只包含源 11 个纯函数，不包含需 Swiss 天文计算的 compute_xiu。
2. 真实十二宫宫星仍由用户输入，暂未自动从出生时间与原版盘面推导，且本轮 UI 实算结果尚未进入源盘存档与恢复。
3. 27 一级入口的内部完整子技法总数尚未建立可以逐项核销的严格分母：693 导航锚点不是 693 技法，历史 36 也不是今日真实剩余数量。
4. 原版全参数、PC 图形交互、保存恢复、Web/Android/Harmony 独立实际运行和真机性能验证仍须单独开展。不能把 Rust 全库测试通过宣称为整体项目完整移植。

## 验证证据

- 原版 Python 真实运行 921 例、11 函数，原生 Rust 全字段比对：通过。
- Rust 专项 3/3，通过原版数值/中文文本/十九星志默认语义与 11 个实际 RPC 路由、非法输入拒绝。
- 前端新增实交互测试 5 项，包括真实参数转发、缺输入、无宫表拒绝、断开原生引擎拒绝和双法切换。
- **实际一次完整 Rust 全库：304 / 304 通过、0 失败**；Rust 阶段 186.22 秒，其中测试运行 184.59 秒。没有因 11 个新函数而重复执行 11 次完整 Rust 回归。
- **本轮受影响前端五文件：32 / 32 通过**，包含新增策天 UI 5 项、模块参数/校验 11 项、七政现有 UI 16 项。
- **TypeScript tsc --noEmit + Vite 正式生产构建通过**，Vite 自身 build 46.11 秒；仅有混合静动态 import 与大资源包非阻断警告。
- **扩展的旧模块展示回归仍存在 9 项失败**：tests/modules.test.tsx 独立执行 60 项中 51 项通过、9 项失败，范围为北极神数、蠢子数、鬼谷分定经、南极神数、邵子神数、铁板神数六项旧结果区块断言，印度占星两项以及七政一项旧通用结果区域/标题断言。实际旧分支使用专用工作台，不提供旧测试要求的通用区域；这些不是策天 5 项新测试失败。本轮未通过伪造结构化容器或修改断言来掩盖，故**包含 modules.test.tsx 的统一前端扩展套件没有全绿，绝不能宣称全前端 92 / 92**。
- 官方脚本完整 Rust + 六文件前端共执行两个阶段，前端 92 项 83 通过/9 失败后故意停止生产构建，报告 .artifacts/cetian-eleven-matrix-final-validation.json 如实为失败；随后单独运行受影响的 32 项前端验证及正式 pnpm --dir web build（两者成功）。这不是全部前端测试通过，旧九项需要独立核查/更新真实 UI 规格。
- 源覆盖生成器 python scripts/audit-technique-parity-coverage.py --check 通过；27 一级与 693 原版导航锚点保留待验收状态。测试报告和其他会话未提交产物均不加入本轮提交。
