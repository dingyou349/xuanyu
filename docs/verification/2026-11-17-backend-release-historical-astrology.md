# 历史占星输入的当前来源复核

## 范围与来源

`release_v312_bce_astrology` 的 12 个输入和 `release_v312_historical_shared` 的 14 个输入均保留；后者只有两条是占星请求。2026-11-17 的 contract 全量运行中两套失败，shared 套件逐案例报告的差异只出现在这两条占星输入。日志为 `.scratch/backend-technique-completion/contract-ephe-india-kin-full-current.log`，整体测试过程退出非零；这是历史运行结果，不代表本次补丁后已通过。

12 条 BCE 与两条 shared 占星输入没有与现有 270 条当前来源录制完全相同的请求，因此使用 `scripts/audit/record-release-historical-astrology-current-source.py` 对它们重新录制。脚本读取并核对原夹具哈希，只为这些固定输入重建当前 Java `ChartController.getParams` 到 Python 的请求，调用当前参考 Python `WebChartSrv.index` 并保留完整响应。14 条全部成功、0 个来源错误；成功日志 `.scratch/backend-technique-completion/release-historical-astrology-current-source-2.log`。录制文件 `rust/horosa-contract/test-data/release-historical-astrology-current-source.json.gz` SHA-256 为 `5a51c8b970dee968fccca99850c9ca6dbfa5ce0eb8e0793a8e7ea760dccc9864`，录制脚本 SHA-256 为 `8b75921b99d894e9dc07dbaae28b9ac7554bda0c19e031691d7d6f34fed0a52a`。

录制参考源码 Git HEAD 为 `1f86099610876ae7a4ba6d8c36840a483d57c916`，当时参考树已跟踪文件无改动；Python 3.11.7、Swiss Ephemeris 2.10.03，仓库星历资源使用 SWIEPH 且未启用 JPL 文件。录制包含 558 个源码文件、157 个星历文件、模块、旧夹具及生成器摘要，并核对来源、运行依赖、星历、夹具和参考树状态在录制前后未变。首轮使用内嵌 Python 计算成功但写入 `.scratch` 遇权限错误，不作为有效录制；成功录制使用 `C:\ProgramData\anaconda3\python.exe` 写入新的 test-data 文件。

本记录是 **Python 响应及静态重建的当前控制器入参**，不是当前 Java `/chart` 或 BFF 的独立回包。12 条 BCE 的原夹具保存了 `_su28Rev`，录制保留该值；shared 旧生成器的动态 `_su28Rev` 未写入夹具，录制中明确省略（直接调用无缓存）。`nongli`、`LifeMasterDeg74`、GPS、行星预测 `predict` 与 `predictives.yearsystem129` 由 Java 或 BFF 追加，仍使用旧完整回包断言，不能因 Python 录制称这些字段已与当前 Java 重新对照。两条复杂 BCE 输入保留自定义界表、恒星黄道参数、坐标和其他原始选项，脚本按当前控制器白名单重建请求。

## 对旧断言的受控维护

旧夹具原字节及测试完整比较器不变；其 SHA-256 分别为 `402a46a3ec60acf5bdda5c21a5b502e879f7d7b49e86a28c326ddfe6f964a1bd` 和 `52b8d2cb5fa3a3b0605470b40868a8a130e7bb6fd0eaa3ef5cc1236a6c99549e`。`scripts/audit/extract-release-historical-astrology-current-source.py` 逐输入检查旧记录、完整来源和 3.13.2 增补的摘要、案例顺序、对象身份与每一个变化字段，只允许已复核的赤道及地平坐标、赤纬平行、宿位、Eros 点、PD 回显、日出日落和特定恒星制紫炁相关字段等来源差异。共同不变字段沿用旧值；Java 追加字段全部保留旧值。恒星目录有两个重复 ID，逐位置和旧字段值校验，不依赖 ID 唯一性。

由来源提取的 14 条案例含 2,133 处受控字段补丁，位于 `rust/horosa-contract/test-data/release-historical-astrology-current-source-overlays.json.gz`，SHA-256 `409eb8f2d1f165c1d06c440a37d3ea1b8027745b1152f98f7c3750ccbecf2b75`；提取脚本 SHA-256 `a9c2ffdba0796a12b213b97819f0d8b2eb19c42b274f281497dd5c2f752f229f`。离线将所有补丁应用到旧预期并保留 Java 字段后，与完整 Python 响应加上述 Java 投影逐字段一致。这个比较不读取 Rust 计算输出。

BCE 的 12 组日出日落与 Eros 点同当前来源录制一致，继续执行原 3.13.2 增补中的 **两秒日出日落容差** 和完整 Eros 断言；shared 两条日出日落仍按原精确比较器处理。shared 其余 12 条非占星输入及全部断言不变。自定义恒星制样本中紫炁坐标变化带来固定星接触和映点关系变化，提取器仅允许该对象的已观察字段和关联结果，不以整份 Rust 输出替换期望。

## 验证状态

录制器输入清单、提取器运行、离线全响应回放、Rust 语法格式解析及 `git diff --check` 已通过。两套 Rust 专项以及受影响的完整 contract 套件由主代理串行复跑；在取得实际结果前，本记录只确认来源录制和测试数据维护，不宣称生产计算或完整 Java 接口已通过。
