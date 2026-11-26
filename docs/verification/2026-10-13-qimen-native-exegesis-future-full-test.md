# 奇门遁甲一级模块：本阶段待编译终验记录

日期：2026-10-13；本地 docs 文档不加入 Git。

## 本轮真正实现

新增 web/src-tauri/src/qimen_native_exegesis.rs，依未修改 Windows 源实现五家月令旺相休囚死、值符值使 64 卦演卦、法奇门完整后半段全文（六害、化解、八门化气、用神、财富、事业、姻缘、孤辰寡宿）。法奇门数算数据复用已有原版独立金标验证的 Rust P1/P3 源函数。不是读取原版 Golden 作为实时结果。

新增五公开家 1650 个独立 Windows 盘中的三大新原文区块逐字精确测试，但因用户要求 Rust 全量编译在全部移植完成后一次性执行，本轮新增 Rust 测试尚未运行。仅在 debug 版本显式传入 _qimenNativeTextPreview=true 时才返回 snapshotNativePendingValidation / snapshotPendingGoldenVerification；正式常规生产盘不执行或暴露待验解释，原先三段已验证 snapshotNativeSections 不变。另新增 Rust 待运行防泄漏回归断言。

历史案例扩充了重命名、使用当前真实九宫更新、原有 ID 保持、重新打开后按原始选项主路由重算、拒绝没有九宫的覆盖。存盘恢复仅声明已发起重算而非先宣称成功。

## 本轮非 Rust 编译验收

- 64 卦名称与未修改 Windows 规则静态逐项匹配：64/64，0 差异。
- 原版五家独立完整盘 1650 份均具备待验 [旺相休囚死]、[六害总览]、[奇门演卦] 等源章节。
- rustfmt 解析通过（不是 Rust 编译）。
- TypeScript 及3份奇门前端专项：16/16，零失败。
- 原版覆盖审查通过。
- 未运行 cargo test/cargo build，不能声称新增 Rust 规则已经运行成功。

## 下一集中工作，等全部模块完毕再编译

1. 原版全局速览：九遁、三奇得使、吉凶格全条件/六害、值符值使，Rust 严格对原版。
2. 原版八宫详解/八宫克应、十干八门/神门格局与逐宫演卦完整判读 Rust。
3. 全部待验新原文区块通过真正独立金标后合并为纯 Rust 完整 snapshotText，并关闭 JS 全文代格式化。
4. Windows 旧盘全格式互通及交互组合核销；最终再统一运行 Rust 全库、JS/TS/UI/Vite 与源真值对验。
5. docs和测试生成 JSON 不提交；跨端实机不做；保留其他项目未提交文件。
