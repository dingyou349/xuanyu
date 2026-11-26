# 本地全技法功能对齐：神数正传·大定神数首阶段 Rust 真实移植（2026-10-11）

## 用户最新范围

用户明确：**当前不实施 AI 挂载、跨模块 AI 快照、不做 Android/iOS 移动端真机测试或相关打包部署**。只推进本地全部技法真实的后端算法、所有原版参数、流派分支、条文数据及原有页面交互。每完成一个可证明的独立阶段，生成中文说明并提交推送 `master`。上述三项未来工作不得再占用阶段资源。

## 全数算九技法盘点（按源端定义，不把同名算法混用）

目标九项：邵子神数、铁板神数、鬼谷分定经、北极神数、南极神数、蠢子数、邵子参评数、河洛理数、神数正传。星阙原版入口为 `.data/pc-build-spike/src/components/kinastro/KinAstroMain.js`，其中前六项多依赖原版 Python 服务，而非仅包含在网页 React 中的文字示例；不能拿正传邵子本命冒充独立“邵子神数”服务，也不能以近似/预设 JSON 伪装服务输出。

- 河洛理数：已经具备 Rust 独立出生、先后天卦、十二大限、流年月日、节气化工、命运判断、纳音及完整命运篇源对验；未被原版证实的真实日期→拟制流日自动映射仍禁止虚构。
- 邵子参评数：工作区已有并发开发者的真实 Rust canping 源算法及测试，尚未作为本阶段拥有权和提交对象，不随本阶段混入。
- 神数正传：已实现原版邵子本命子链（五基础+六亲装卦+本命性情/祖业/财运/职业），**仍不等于正传所有流派**；本阶段新增原版大定神数确定性数算核心。六亲、铁板、心易、自动起运、完整条文/各派排盘仍需逐项单独验收。
- 其它独立服务技法：后续需读取星阙原 Python 原始服务计算实现后移植，不应套用静态可视化示例，也不能由另一技法的结果冒名顶替。

## 本阶段代码的真实范围

直接使用独立原版源 `.data/pc-build-spike/src/utils/zhengchuanDadingLocal.js`，它**真实导入** `tiebanFrameworkLocal.taixuanPeishu` 和 `canpingLocal.nayinElement`，并有以下确定性算法：

1. `dadingCe`：六十甲子的太玄干数+太玄支数+纳音五行本数，完整保留 `ce,gan,zhi,nayin,ben` 每一项。
2. `dadingPairChain`：生辰与候选二柱，阴阳辰乘7/8，45除取余、三因、12除余，以及逐步 `steps` 原版文本与标识。
3. `dadingDeathYear`：七位=出生四柱+大运+小运+岁君，逐步原版策值与虚岁×17、虚加13012、减天数55，45除余、尽期分支、三因、12除余；产出完整中间计算值。
4. `dadingDeathMonth`：五虎遁年干依次取12个月候选干支并逐月扫描，若原版 `exhausted` 即返回命中，否则完整扫描末尾返回 null。
5. `dadingDeathHour`：五鼠遁日干取12时支，再按原版阴阳辰和二柱链扫描。
6. 独立 `monthGzOf`、`hourGzOf`：可通过原生参数调用，所有原版十二个月/十二时辰值均验收。

新原生 Rust 算法 `web/src-tauri/src/shusuan_zhengchuan_dading.rs`，入口 `chart_rpc("shusuan/zhengchuan-dading",{params:{operation:...}})`，返回 `Result.value` 和学校类型；`fullZhengchuanAvailable:false`、`completeShusuanReportAvailable:false` **明确不是全部正传流派已完成**。非法干支、非法虚岁、未传七位、不支持的操作失败关闭，不返回默认盘。

### 独立真实来源验收

源预言机生成器 `scripts/import-shusuan-zhengchuan-dading-source.cjs`，直接通过 esbuild bundling 加载**未篡改的原版 `zhengchuanDadingLocal.js`及它真实导入的依赖函数**，实际执行产生 `web/src-tauri/test-data/shusuan-zhengchuan-dading-source-oracle.json`（Git LFS）；Rust 专项测试按每一条的计算输出整个 JSON 结构逐字段对比，而不只对终值。

原版样本共 **5,220** 例：
- 六十甲子基础策数 60 例；
- 60×60 所有合法二柱组合 **3,600** 例，包含阴阳辰、12余数为0以及全部混合五行；
- 七位完整死年链120例，包括不同年龄及整除分支；
- 60个出生支×10个候选年干的逐月扫描 **600** 例；
- 60个出生支×10个候选日干的逐时扫描 **600** 例；
- 全部五虎遁10×12=120、五鼠遁10×12=120例。

专项 Rust 包含：完整样本对拍、非法输入 fail-closed、真实 `chart_rpc` 可达和非完整法派标识。此法属于传统数算文本的计算规则复刻，不能当作已被医学/科学证实的寿命推断。

## 仍未实现部分（下一阶段优先）

源端 `deriveDadingYearPillars(bazi,year)` 会从**同一张真实八字源排出的** `smallDirection` 和 `mainDirection` 取得目标流年的虚岁、小运、岁君、大运。下一阶段需要直接与 Rust 八字运程数据整链对齐，不能把自动推运与调用方任意手填虚岁混成一个事实；并应在数算原有“神数正传”页面完成这些后端功能的完整参数入口与展示。之后继续源端的铁板、六亲、心易，再处理依赖原 Python 服务的其余技术。

本阶段不涉及 UI 工作台重写、AI 挂载、移动端真机；当前仅验证独立 Rust 大定原生服务，**尚不能宣布用户界面的“神数正传”完整可用**。所有并行修改（`lib.rs`、数算主 UI、参评数、塔罗等）需要原样保留，只从 `lib.rs` 自己的新增模块和路由生成暂存增量。

## 最终验证与中文 Git 提交

以本阶段真实运行日志填写，不提前宣称所有技法或主客户端已完全对齐。

## 本阶段实际执行的最终验收结果

- 真正星阙未改的 `zhengchuanDadingLocal.js` 原始源代码运行所生成独立预言机：**5,220/5,220** 条 Rust 计算结果完整 JSON 逐字段一致，涵盖 60 干支策数、60×60=3,600 二柱组合、120 年七位链、600 月扫描、600 时扫描，以及 120 五虎遁月柱和 120 五鼠遁时柱。
- 源金标二次重生 SHA-256 **85667D3507821368FF1DBDB50594131FF5CBFD41F39FEB947B9EBC21FF292673**，存于 Git LFS 的 `web/src-tauri/test-data/shusuan-zhengchuan-dading-source-oracle.json`，总字节数 7,069,219。其原始依赖真实编译自 `tiebanFrameworkLocal.js` 与 `canpingLocal.js`，没有模拟。
- Rust 大定专项 **3/3 通过**，包含合法输入全链源对验、非法输入失败关闭与正式 `shusuan/zhengchuan-dading` 本地 RPC 输出，不宣称完整九项数算可用。
- Rust 全库 `cargo test --lib -- --test-threads=4` **251/251 通过，0 失败**，实际耗时约 301 秒。其他已实现技法的回归也在此测试集中全部通过。
- TypeScript `tsc --noEmit` **通过**；Vite 正式生产构建 **通过**，仍有原有大 chunk/混合动态与静态导入告警，非本阶段错误。
- 只选择性暂存本阶段 `.gitattributes`、中文文档、独立原始源导入脚本、Rust 算法模块、原版 5,220 金标，以及 `lib.rs` 的**两个独立新增点**；在 Git index 中从 HEAD 单独构造本阶段修改，其他开发会话在 `lib.rs` 当前工作区中修改的参评数及其它路由并未暂存、覆盖或丢失。
- 本阶段按用户最新要求没有进行 AI 挂载、报告联动、Android/iOS 真机测试，也没有将上述项目继续列为短期下一阶段工作的阻断项。
