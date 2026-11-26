# 印度占星·KP 问事 CSL／Significator／判事层对齐验收

日期：2026-10-11。基线：最新 `master` 提交 `8775c85`，基于此前已通过的 KP 问数 Placidus 几何层继续移植。

## 本轮实现

- 将原版 `astropy/astrostudy/india/prashna.py::assemble_kp_horary` 的 **CSL、行星显著宫、交点代理与事项判事子链** 移植至 `web/src-tauri/src/india_prashna_rules.rs`，直接组合原生 `IndiaChartKernel` 问时九曜、真实 Swiss Placidus 宫始和已验收 `kp_system` 函数。
- 原先返回前端的宫始保留六位显示；新增 `cuspalSubLords` **先在未舍入的浮点宫始上运算**，防止位于 KP 宿主／子主星分界附近的误判。逐宫返回 `house/cuspLon/nakIndex/starLord/subLord/chain`，与原版源字段一致。
- 新增 `segment`、`invariantCslMatchesSegment`，仅在 `asc_driven_placidus` 生效时比较第一宫 CSL 与 1–249 问数子主星，时间直算模式依源语义为 null。
- `question_time_significators` 以问时九曜本身的真实黄经和宫位，计算 A（宿主）、B（落宫）、C（主宫）、D（由该星掌宿的其他星）四层及去重优先级 `ranked`；**不得用本命出生 D1 或展示分盘 D9 替代**。
- `nodeProxy` 按原版依次选择「同座行星 ＞ 星座主星 ＞ 月宿主星」，取第一个非空宫位集合；原输出含来源与宫集合。
- `question_time_judgement` 将「所选主判宫的 CSL 对应九曜 ranked 宫集合」交给原生 `judge_matter`，并依源增加 CSL 判链、`cslSigTiers`、`hitByTier`、按 A/B/C/D 的命中来源。涵盖通用、婚姻、财务、子女、事业、疾病、外出七种事项及默认主判宫。
- 移动端 VedicStudio 既有 KP 问事面板新增事项与主判宫控件、CSL 真值表、九曜四层 Significator、节点代理与原版判链，全部消费 `india/prashna/kp-cusps` 原生响应；缺失九曜或 CSL 时拒绝显示，不构造示例。

## 独立黄金样例与对验范围

- 独立来源是已执行 Windows 星阙 **原版** `webindiasrv.py::_prashna_kp_block` 与 `prashna.py::assemble_kp_horary` 的测试 oracle：`web/src-tauri/test-data/india-prashna-oracle.json`；该文件含原版源文件 SHA-256 与冻结问时时间。运行时不调用原版 Python，也不读取 fixture。
- 本轮对照 **全部 249 个原版问数样例 + 23 组事项／宫制／纬经度／边界／本命缺失样例，总计 272 个问事样例**。源语义字段以 JSON 深层相等检验：segment、CSL 宿主／子主星与完整 chain、九曜各层显著宫、nodeProxy、judgement、首宫 CSL 不变量；瑞士分宫高精度浮点经度允许绝对误差不超过 0.00002°。未声称数值逐字节零误差。
- 本轮复用已存在的实际原版执行 oracle，未重新运行 Python 生成器；不把 Rust 自己的输出当独立黄金样例。
- 应检验接口保持 `completePrashnaAvailable:false`：本轮**没有**实现完整问事中的 Sunrise Vara／七项 Ruling Planets／Vimshottari 应期装配，以及完整 Parashari、Tajika 问时盘。上述字段不出现即不应臆造。

## 验证命令

- `cargo test --manifest-path web/src-tauri/Cargo.toml original_frozen_kp_question_placidus_cusps_source_golden --lib`
- `cargo test --manifest-path web/src-tauri/Cargo.toml india_prashna_rules --lib`
- `cargo test --manifest-path web/src-tauri/Cargo.toml --lib`
- `pnpm --dir web typecheck`
- `pnpm --dir web exec vitest run tests/vedic-kp-horary-native.test.tsx tests/native-india-routing.test.ts tests/vedic-studio.test.tsx tests/native-vedic-varga.test.tsx`
- `pnpm --dir web build`

## 变更保护

本次仅提交 `india_prashna_rules.rs`、移动端 KP 原生消费者、对应前端测试及此中文版验收文档。其他会话尚未提交的神数正传脚本与 golden、Android 星历资源和 gradlew 行尾变更继续保留本地，不加入本次提交。
