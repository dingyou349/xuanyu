# 数算·河洛理数：星阙完整命运报告 buildSnapshotText Rust 原生逐字移植（2026-10-11）

## 依据、范围与不可造假的判定

本阶段以参考仓库 `.data/pc-build-spike/src/utils/heluoLocal.js` 中真正的 `buildSnapshotText(chart,jg,dy,extra)` 为唯一快照文本原版。此前移动端只支持复制当前选中的大限/年/月/日四级卦爻节录，缺失星阙原版完整命运篇和全生涯流年，不应被称作完整报告。本阶段保持原页面布局和节录原按钮，新增独立报告正文及复制按钮。

**真实 Rust 算法**在 `web/src-tauri/src/shusuan_heluo_snapshot.rs` 中逐段构建，不调用网页 JS、不读取金标当运算输出：
- 【起命】天地数和先后天本命卦及元堂爻位；
- 【先天卦·元堂爻辞】、【后天卦·元堂爻辞】：真正原版 64 卦辞数据中的摘要、诗歌；
- 【命运篇】：元气、化工、得势/时/体、天地二数、元堂当位/应/顺气、反元气/反化工、顺逆数与众宗；
- 【起卦详情】：简断、数理、数名与轻重、时令三候、值月消息卦、先后天八卦变化、五命、元堂爻位评价、命格吉凶、先后天对体；
- 【大限·岁运】：真实 12 段大限的完整 GFM 表，爻名和阳9/阴6；
- 【流年·岁运】：在 **所有12段大限**上重用已验收 `shusuan_heluo::liunian` 原生算法，生成全生涯各虚岁、年干支、年卦、动爻的 GFM 表，而不是仅用 UI 当前选定流年；
- 【断验】：按原版黄帝纪年、三元九运、季节五行卦气旺衰和十吉逐条命中/缺失生成文本。

保持同一次出生的 Rust 年柱 `ganzhiYearBase`、节气化工、河洛起命、判断和整条报告数据一致；严禁不同口径拼凑。只有 `analysisStatus=="verified"` 且拥有真实原生节气及判断时才输出 `originalFullSnapshot:string`。超出已验收年份/非标准时区则 `null`，**不生成假完整报告**。仍设置 `completeShusuanReportAvailable:false`：这标记九项数算整体全功能尚未完成，并非当前河洛报告的源校验状态。

## 星阙原版参数和命名陷阱

原 `buildSnapshotText` 接收报告版 `extra.opts.liunianStep2`（小写字母 n），此前动态流年原生计算用 `opts.liuNianStep2`（大写字母 N）。两处不可臆断为同一键。Rust 报告严格按原版 `liunianStep2` 决定全生涯流年下一爻，原有动态选运仍按 `liuNianStep2` 决定。现有河洛同页“流年变爻法”同时把用户选项传到两个原版实际字段，保证报告与动态盘面选运遵循同一用户选择。

同一面板新增原版“黄帝纪年偏移（原版报告）”真实整数参数（默认2697），通过 `opts.huangdiOffset` 参与原版断验的纪年文字；无效输入被禁止发起伪造排盘。其他已有出生时区、真/平太阳时、立春年基准、子时换日、流月方法及取化工法均保持真实 Rust 计算路径。

## 独立金标由原始 JS 真正执行生成

新增 `scripts/import-shusuan-heluo-snapshot-source.cjs`，使用 esbuild 装载原版 `heluoLocal.js`，从此前由原八字、原版 `ganzhiYearBase.js`、原河洛算法独立获得的 96 组金标出生案例中，筛选 56 组可源验收季节化工案例，用原版 `buildSnapshotText` 运行：
1. 星阙原版默认取化工法；
2. 星阙备用 `siFangBoOnly` 化工法，重新由原版获取原生节气及 `judge`；
3. 原版 `liunianStep2=sequential` 与 `huangdiOffset=2701` 报告参数同时切换。

合计 **56×3=168 份**原版完整文本，原始 source gold 在 `web/src-tauri/test-data/shusuan-heluo-snapshot-original-oracle.json`（Git LFS），Rust 单测对每一份文本逐字全等，且对所有8个完整原版段落及完整逐岁流年表验收。前端抽样 `web/tests/fixtures/heluo-full-snapshot-original-ui.json` 与 2026 年立春前后边界 `web/tests/fixtures/heluo-full-snapshot-boundary-original-ui.json` 同样是原版直接生成，不是 Rust 反向制作数据。生成器两次执行 SHA256 必须一致。

## 原有页面真实交互

`web/src/renderers/shusuan/HeluoNativePeriodPanel.tsx` 在本命与四级选运同一页新增“河洛原版完整命运报告”区：可展开原版完整正文，复制**未删改**的 Rust `originalFullSnapshot`。保留“复制选定四级卦爻节录”作为另一按钮，不混称全文。当前真实自动出生模式有源验收快照时才展示完整报告；手工四柱与不在源验证区间的输入仍不冒充源完整快照。界面回包合同拒绝只含【起命】摘要、缺少全生涯流年、大限、断验段的伪完整报告。所有计算调用正式 Tauri RPC，未连接环境不返回模拟成功值。

## 源对齐与未完成边界

当前逐字金标的 `detail.nayin` 输入为空（原生出生返回的四柱 JSON 尚未带原版 Bazi 的 `naying` 年纳音来源），报告不会虚构纳音文字；对应原版**空纳音参数路径**是准确的，但不能据此宣称已验收年纳音字段及所有原版特殊报告分歧。也尚未集成 PC 版全局 AI 挂载管线、所有导出预设、九数算技法全量报告或 Android/iOS 真机 IPC。在下阶段应依次接通有真实原版来源的纳音、报告额外设置及共享导出通路并继续其它技法。别的并行开发的 App/塔罗/参评/Android/lib.rs dirty 文件均保持不改不提交。

## 本阶段最终实际验收输出

完整 Rust 测试、React 测试、TypeScript 和 Vite 建构及 Git commit 以最后实际执行日志为准。

## 本阶段真实最终验收记录

- 从**星阙原始 JavaScript buildSnapshotText** 直接执行生成 56 个季节判断合规真实出生案例，每例三种原版报告参数配置，**168/168 份完整原版快照逐字全等**，每份完整覆盖八大 section，包含十二大限及全部虚岁流年表。不是模拟输出，也不是单纯比较正文关键词。
- Rust 原生出生专项包括本次新增加的 `original_full_lifetime_snapshot_all_source_sections_exact`；各个真实出生案例继续使用之前已验收的年柱、立春干支年基准和相同的源四柱/节气/判断链。
- Rust 全库 `cargo test --lib -- --test-threads=4` **247/247 通过，0 失败**，涵盖其它占星、印度占星、塔罗、历法和术数模块。存在项目既有 unused/format 级别编译警告，不影响通过。
- React 河洛自动出生、动态手工四柱选运与参评数联合 **27/27 项通过，0 失败**，包含源原版全文展示、复制调用文本全等、拒绝伪造不完整回包、报告 `liunianStep2`/动态 `liuNianStep2` 双原版键参数及黄帝纪年偏移真实透传。
- TypeScript `tsc --noEmit` **通过**；Vite 生产构建 **通过**（仅现有混合模块导入及大型 chunk 告警），不将这些既有告警误称“无警告”。
- 完整独立源报告 56×3 黄金文件二次重生 SHA-256 **C0E3A4C0C5FBD76142AEB98F3523ADDACAB82AB75FFD6916397181100708487A**。
- 来源独立的主 UI 全文样本 SHA-256 **3F9D191DC1CC5C9000ECAD317F29841B98C0496821BC2176AACD37E6E14D214C**；2026立春前后一秒界面样本 SHA-256 **677641926EE69AC0154D93F58A1F81AC89DF95A8601C550AB5504F43F9C9815A**。
- 仅选择性提交本阶段12个河洛源算法、原版金标、原面板接线、测试与中文版文档文件。其它并行开发文件原样保留，没有覆盖或暂存，`completeShusuanReportAvailable:false` 继续真实反映数算九项整体的未完成状态。
