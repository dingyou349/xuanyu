# AstroExtra 参考夹具映射

| 用途 | 文件 | 来源与覆盖 |
| --- | --- | --- |
| 原始录制，保留历史版本与字节 | `astroextra-original-source-oracle.json` | 旧单文件 `astroextra.py` SHA-256 `be1390bb70b4132a3c1b24496b6002e96c2de70aeeb263e8be140b232fef377b`；182 analysis、8 ephemeris；文件 SHA-256 `68958773409ad9489487fb255cb5256525bfc291515528e98c539bed486a3a49` |
| 当前原生测试期望 | `astroextra-current-source-oracle.json.gz` | 同一组 182 analysis 与 8 ephemeris 输入，运行当前参考 Python 完整 `analyze_chart` / `build_ephemeris`；保留完整回包和录制时来源、运行时及星历摘要 |
| Web UI 历史 mock 输入 | `../../tests/fixtures/astroextra-original-source-oracle.json` | 与旧原生夹具字节一致；本次不修改其 UI 测试或生成脚本，后续按各消费者需要核对 |

当前 gzip 解压后的字节与实际参考录制输出完全一致，SHA-256 为 `b16c1933aa87bb58d0a6a5acc5f47940bafff79e520f7a8c5098eb3a5de0283c`；gzip 文件 SHA-256 为 `21d702b0b9f937c2f42f5fe49c26dab55118d8a545c7427c445c2af6034d29cd`。`astroextra_goldens.rs` 检查两份解压前/后的摘要、旧引擎标识、当前关键源码摘要，以及两组完整输入与变体顺序一致；所有现有块与全字段比较继续使用当前录制结果。当前录制的 Python 可执行文件、Swiss 模块、星历文件和参考源码的实际路径及摘要均保留在 gzip 内的记录中；它们是录制环境证据，不表示该文件在其他机器仍处于同一路径。

录制工具 `scripts/record-astroextra-current-source-samples.py --all` 只导入参考源码并读取旧 fixture 作为输入清单，不加载 Rust 实现；要求提供参考根和不存在的输出文件，并验证关键源码与旧夹具在录制前后未变。产物随后以 gzip（level 9、mtime 0）压缩，未对解压后的录制字节做任何改写。录制含时间及环境路径，重新录制产生的文件摘要不要求逐字节一致；更新时应重新核对来源、所有用例和字段差异，而不是仅重置摘要。

完整旧/当前逐叶比较与变更依据见 [AstroExtra 金标审计](../../../docs/verification/2026-11-16-backend-astroextra-goldens-audit.md)。两者均保留是为了区分来源版本及 Web 历史 mock；旧 fixture 不能再作为当前原生算法全部输出的金标。
