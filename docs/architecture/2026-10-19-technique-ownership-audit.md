# 技法原始归属盘点：前端 vs 后端（round 131）

## 六爻 = 原版纯前端算法（重要）

`web/src/platform/liuyao/compute.ts` 文件头原文：

> 与星阙 Windows 端一致：**六爻是纯前端算法**（原版在浏览器内直接计算），因此本模块由逐字移植的原版引擎在本地真实计算，不使用任何近似或示例数据。
> 时间口径：使用用户输入的本地钟表时间构造农历（lunar-javascript 1.7.7，与原版同库同版）。

→ 结论：六爻**不需要 Rust 后端实现**即可与星阙端一致；前端 `liuyao/compute.ts + adapter.ts` 已是原版移植。
`liuyao-original-source-oracle.json` 用于前端对拍，而非后端端点。

## 对目标的影响

「后端全栈 Rust 化」应只覆盖**原版由后端提供的技法**（Python `astropy` / Java `horosa-core.jar`），例如：
- 奇门、八字、紫微、七政四余、印度占星、六壬、太乙、数算族、择日/黄历/天文馆等；
- 六爻这类原版前端算法，保持前端 TS 实现即可（无需后端路由，也不应在 `server-rs` 里伪造 501 之外的实现）。

## 下一步
1. 逐技法确认「原版归属」（前端 / Python / Java），形成归属表；
2. 仅对原版后端技法排期 Rust 移植（六壬/太乙优先，因其有 Java/Python 参考与金标）；
3. bazi 命/身专项继续独立推进。
