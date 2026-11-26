# 参考最终回包覆盖的来源生命周期

2026-11-17 在主工作区调整 `reference-final` 必需覆盖的来源登记。此改动不删除样本、旧夹具或 PC 协议支持，也不单凭录制或登记宣称全量验收通过。

## 依据与范围

[旧服务清理记录](2026-11-13-service-retirement-and-dev-feedback.md)记载用户确认旧移动端兼容不再是保留条件，旧 Spring 服务及 PC 前端专用脚本已退役。旧 `rust/server-rs/tests/endpoints/pc-operations.json.gz` 的九个分析输入仍可追溯，但其中五条曾以直接 Python 结果替换，不能将这份混合资料视为九条完整的旧 BFF 最终 HTTP 回包。

核对的参考源码中，`astrostudyui/src/components/astro/AstroAnalysisLab.js:91-106` 和 `AstroEgypt.js:141-144` 均向 `${Constants.ServerRoot}/astroextra/analysis` 发请求。[最终回包录制记录](2026-11-17-reference-final-recording.md)保存了九个旧 PC 分析 `params` 直发运行中的参考 Java `/astroextra/analysis` 后的完整请求与响应；这九条套件为 `pc-analysis-original-params-to-java`、来源为 `java-direct`。录制 SHA-256 为 `2c4beb72aaf8eefe87434f1ca1b66164aa0855a56e76ea3081e3f8fd04661701`。已记录源码与候选运行包摘要，但尚未证明运行进程加载的字节由该源码构建。

`manifest.json` 仍要求 61 个不同身份：JDN 13、现占星 25、历史占星 14、分析 9。前 52 个身份不变；九个分析 ID 保留，来源和套件修正为实际录制的 `java-direct` 与 `pc-analysis-original-params-to-java`，并与 `pc-java-analysis.json` 的九项映射相对应。全量门仍要求每项实际通过；缺任何一项或以 `pc-bff` 身份替代均不能满足此要求。这些样本并非全部技法的覆盖证明。

本项目的 `/api/v1/pc/operations` 继续支持 `astro.analysis`。`pc-operation-v1` 可以把九个原始请求参数嵌入该入口，比较本机 PC 信封和其中完整 Java 结果；独立 HTTP 与原生命令协议回归仍保留。参考录制的来源始终是 Java 直连，既不视作旧 BFF 回包，也不证明真实 WebView IPC 已运行。

## 回归记录

在 `scripts/tests/reference-workflow-run.test.mjs` 追加读取实际 manifest、映射及经过散列校验的录制的测试，检查 61 项分组、九个分析身份、每个缺例及每个错误 BFF 来源。原有合成 `pc-bff` 来源鉴别回归继续保留。

修改登记前，主代理串行运行 `node --test scripts/tests/reference-workflow-run.test.mjs`：5 项通过、1 项失败，新增测试在分析 Java 来源计数 `0 !== 9` 处失败，进程退出 1；日志 `.scratch/backend-technique-completion/reference-coverage-lifecycle-red.log`。修改后串行运行 `node --test scripts/tests/reference-workflow-run.test.mjs scripts/tests/reference-workflow-reference.test.mjs`，21 项通过，进程退出 0；日志 `.scratch/backend-technique-completion/reference-coverage-lifecycle-green.log`。这是测试流程与来源身份的专项结果，本次尚未完成 61 条真实 HTTP 对照或全门验收。
