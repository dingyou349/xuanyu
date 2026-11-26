# 河洛理数下一阶段：命运判断、命格十吉、逐段理数原版 Rust 精确对齐

日期：2026-10-11。接续上一阶段 `b875ebf` 完成的河洛理数起命/大限/流年/流月/流日原生子链。

## 这次新增的真算法与参数

- 新增 `web/src-tauri/src/shusuan_heluo_judgement.rs`，Rust 动态计算星阙 `heluoLocal.js` 中的 `judge`、`chartExtras`、`classifyErShu`、`zhongZong`、`shunFanShu`、`seasonFit`、`mingGe`、`shiJi`、`jiNian`、`wangShuai`、`periodEnergies`、`periodLiShu` 和 `guaRelations`。
- 元气 / 反元气、化工 / 反化工、得势 / 得时 / 得体、葉与不葉、天数地数吉凶、元堂当位有应及合令判断，全由 Rust 真正计算。
- 四季五行的旺相休囚死、十吉/十二吉凶命格、众宗众疾、顺反数、黄帝纪年+三元九运（含黄帝纪元 offset=0）、先后天卦综互错、值月消息卦、爻辞与逐段理数纳入原始形状输出。
- `hgOverride` 可由源节气化工算法传入准确的 `hg/fh` 列表；不传则**遵循原版** `MONTH_HG/MONTH_FH` 月支近似回退。空列表是明确关闭化工，不应回退。额外参数 `judgementOptions.season/nayin/sanhou`、`jiNianOptions.huangdiOffset` 参与真计算。
- 为防假成功，RPC 通过上一阶段 Rust 的 `calculate_with_dynamics` 重新按四柱和参数起盘；**不接受外部传来的计算结果作为真实后端盘**。默认按前述起运结果选取先天第 1、第 4 段和后天第 1 段做逐段数理判读（这不是用户可选全部岁运段的交互实现）。

## 原始可重复验证的星阙计算资产

生成脚本：`scripts/import-shusuan-heluo-judgement-source.cjs`。

脚本将原版 `.data/pc-build-spike/src/utils/heluoLocal.js` 作为输入，通过 esbuild *直接执行原版* `calculate`、`judge`、`chartExtras`、`mingGe`、`shiJi`、`periodEnergies`、`periodLiShu` 等函数，生成
`web/src-tauri/test-data/shusuan-heluo-judgement-original-oracle.json` 的 **480 组完整源判读样本（每组含三个真实起运分段）**。

为了避免在 Rust 手抄常量造成配卦不一致，生成器对原版模块文本追加单独的 **export 静态配对常量** 后构建，以原版实际 `GAN_YUAN`、`ZHI_FAN`、`MONTH_HG`、`NAJIA`、`GUA_WUXING`、`WANGSHUAI_TABLE` 等 16 份源常量生成小型
`web/src-tauri/test-data/shusuan-heluo-judgement-source-tables.json`，**不是从 480 组样本提取的查结果表**。

各组覆盖男女性别、古今不同三元年份、多个地支、四种化工来源（含明确空列表）、六季气、纳音属性与三候标签、黄帝纪元偏移取 0、正负与默认值，以及实际六爻变化。

**已确认原版的一个重要细节**：原 `judge` 中 `deSheng` 使用基本上下卦字段 `chart.xian.up/low` 加 `chart.hou.up/low`；但原版 `calculate` 返回的后天对象并不带 up/low，因此不得擅自从后天六爻反推后天上下卦来扩大得势条件。按原版属性缺失结构忠实移植后，480/480 样本逐字段一致。

## 正式 RPC 和能力边界

`chart_rpc("shusuan/heluo-judgement",{params:{fourPillars:{...},gender,hourZhi,birthYear,monthZhi,opts,hgOverride,judgementOptions,jiNianOptions}})`。

其中 `opts` 仍保留起命的地支取数、寄宫、三至尊、纯卦变体、流年/流月口径等参数；`hgOverride`、`judgementOptions`、`jiNianOptions` 是本阶段新判读模块的扩展参数。返回 `Result.judgement`（真实星阙结果）以及 `completeShusuanReportAvailable:false`。

**暂未标记河洛/数算九技法整体完成**：真实节气判别和 `solarTermHuagong` 日期/时区/土用选项尚未完成 Rust 全链，尚未覆盖所有原版流年段和 UI 自由选择日月；数算原有 UI 有其他并行未提交修改，故本次不混入；未做真实 Android/iOS 仪器化验收。原版更多独立数算技法也尚未完成。

## 验收

- 源黄金真值：480/480 组原版 `judge/extras/mingGe/shiJi/period` 的全部字段通过 Rust。
- 专属 RPC：实际重新起盘、逐项选取源对比、错误参数拒绝与完整能力标记测试。
- 显式覆盖参数 `hgOverride:{hg:[],fh:[]}` 与非法六爻数据失败关闭。
- 所有验证状态以该阶段的最终工具执行结果为准。

本次只提交上述源验收脚本、真正的 Rust 判断模块、必要的上阶段卦名查找纯函数、专项 RPC 和中文文档；`lib.rs` 中参评数等其他会话的未提交代码必须原样保留、不进入本次提交。
## 终版执行记录
- 原版星阙 `heluoLocal.js` **480/480 组完整判断字段一致**；每组 3 个真实起运分段，共 **1,440 个分段比较**。
- 本阶段 Rust 专项测试 **3/3 通过**（原版完整源输出、后端重算 RPC、参数空列表和非法六爻边界）。
- Rust 全库 `cargo test --lib -- --test-threads=4` **230/230 通过，零失败**。
- TypeScript `tsc --noEmit`：通过。
- Vite 生产构建：通过，保留原有混合导入与大文件 chunk 告警；本阶段没有修改现有数算 UI。
- 实际原版源脚本再次生成验收文件 SHA-256 一致，源 golden 为 `F502DA3B0CF0EFAB38840B451AA6E521E798F7B2AA8B0CB164897AC08E3F6DA7`。
