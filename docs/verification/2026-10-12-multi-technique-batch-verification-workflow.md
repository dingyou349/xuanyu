# 玄语多技法批量移植及 Rust 分级验收约定

日期：2026-10-12。工作基线：最新 `master/origin/master` `902a32d`。本轮是**开发与验证流程优化**，不等于新增加了占星技法，也没有修改金标准文件或任何占星结果。

## 为什么优化

此前几轮在每一个小阶段完成后反复执行 `cargo test --lib`、独立 `pnpm --dir web typecheck` 和 `pnpm --dir web build`。截至本阶段，Rust 全库已有 282 项测试，最近一轮完整运行实测约 **232 秒**。另一方面 `web/package.json` 已明确规定 `build = tsc --noEmit && vite build`：正式构建前单独重复 `typecheck` 没有增加覆盖率，反而多一次 TypeScript 遍历。

> 更新（2026-10-22）：本节「没有通用 `.cargo/config.toml`」已过时——仓库现已入库 `.cargo/config.toml`（`RUST_TEST_THREADS=8` 与可选 sccache 说明）；其中无条件 `rustc-wrapper = "sccache"` 已按 2026-10-22 修正为注释，因为本机并未安装 sccache、会让每条 cargo 命令直接失败。

本项目没有通用 `.cargo/config.toml` 或独立 Rust toolchain 配置；`Cargo.toml` 只显式定义 **release** 编译优化：`opt-level=3, lto=true, codegen-units=1`。这些与日常 `cargo test --lib` 所用 debug/test profile 无关，**不应为了加速测试而破坏正式 release 构建质量**。当前工作机 16 个逻辑处理器，未发现全局可用的 `sccache` 和 `cargo-nextest` 命令。先利用 Cargo 自身 fingerprint + incremental target 缓存，不强制引入工具、切换 target-dir 或执行 cargo clean。

## 新增真实脚本

`scripts/verify-technique-batch.ps1`，兼容 Windows PowerShell 5.1（UTF-8 BOM）、包含失败即停止、自动 cargo.exe 查找、每步耗时统计和可选 JSON 报告。`-PlanOnly` 只打印阶段执行计划；`-Stage fast/batch` 必须显式指定受影响测试，防止意外跑整个全库；`final` 必须指定前端测试范围或 `-FullFrontend`。

建议在一次 **3～6 个有共享基础计算内核的技法缺口**整理完毕后再跑 batch 及 final，而不是每移植一个纯算法都完整重新验证：

1. **收集独立源真值（不用编译 Rust）**：一次检查最新 master 和星阙 Windows 源 JS/Python/后端，针对本次技法组实际运行原版生成独立 golden。标记每个技法的字段、参数、容差、未知输入和当前未完成范围；冻结原版源 SHA。允许先完成三到六个可实现缺口，但不得拿 Rust 结果生成真值。
2. **集中编写 Rust 和必要已有 UI**：合并实现同一个技法组的参数与算法；先用普通静态审查/独立源脚本进行纠错。**在完成本次 Rust 修改之后**用同一个 debug/test target 缓存只构建一次编译后的测试程序。若修代码仍要增量重编，Cargo 会自动重用不变依赖。
3. **fast 局部循环**：先对本次受影响模块运行 1～3 个有代表性的 Rust 测试，或只测试对应前端文件；不会全库检查/不会 build。多个 Rust test filter 同时给出，脚本逐个筛选，同一份测试二进制和 Cargo 增量缓存可复用。
4. **batch 组装验收**：同一批 3～6 个技法均有真实原版 golden 后，一次执行所有相关 Rust 测试筛选、一次 TypeScript 检查、一次相关 Vitest 文件分组。仍不运行全库及生产构建。
5. **final 阶段结束**：**一次** `cargo test --lib` 全库、**一次**受影响前端 Vitest 组、**一次** `pnpm --dir web build`（内部自带完整 `tsc --noEmit`）。所有检查通过才中文提交并推送 master。需全前端测试时使用 `-FullFrontend`；它的既有不稳定项不因 scoped suite 通过而被宣称通过。

### Windows 用法示例

先仅查看计划（不运行实际测试）：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-technique-batch.ps1 -Stage final -FrontendTests "tests/vedic-studio.test.tsx" -PlanOnly
```

快速验证本批两项 Rust 变动：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-technique-batch.ps1 -Stage fast -RustFilters "india_prashna::tests,india_rectification_scan::tests"
```

批量完成印度问事＋校时后的专项及前端验证：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-technique-batch.ps1 -Stage batch -RustFilters "india_prashna::tests,india_rectification_scan::tests" -FrontendTests "tests/vedic-prashna-unified-native.test.tsx,tests/vedic-rectification-scan-native.test.tsx"
```

整个批次只做一次完整终验，输出带耗时的机器可读报告：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-technique-batch.ps1 -Stage final -FrontendTests "tests/vedic-prashna-unified-native.test.tsx,tests/vedic-rectification-scan-native.test.tsx" -ReportPath ".artifacts/validation.json"
```

`-RustFilters` 与 `-FrontendTests` 用逗号分隔，允许单项，自动去重。`-ReportPath` 可使用仓库相对路径或绝对路径；不要把生成的耗时报告加入正式提交，除非特意需要固定里程碑证据。脚本不会调用独立原版真值生成器、修改任何 golden，也不会静默吞掉测试错误。

## 安全与速度边界

- 只在**批次末尾**执行 Rust 全库和 Vite build，能避免原先“一次技法移植一次大回归”的重复开销，但**不能保证单次全库本身的 232 秒就变短**。Rust 编译时间还取决于增量缓存是否热、源改动范围、I/O 和环境并行进程。所有性能收益要以脚本实测 durationSeconds 为准。
- 不将 `cargo test --release`、`cargo clean`、随意改变 `RUSTFLAGS` 或不同 `CARGO_TARGET_DIR` 用作开发加速。保持已有 dependencies/build cache。
- 源级 golden 对照和失败边界仍全部保留。局部测试只是开发快速反馈，**不是正式验收**；final 完整测试仍是强制门槛。
- `-Stage final` 默认跑与本批技法对应的前端回归，而**不是整个前端仓库的所有 Vitest 测试**。需要前端全库才用 `-FullFrontend`，对原有失败必须如实登记。
- 同一工作区可能有多个会话：只暂存本轮新文件。不得覆盖、删除其他会话的 Android 星历资源、gradlew 改动、神数导入脚本或其 oracle。

## 本轮验证结论及后续

本轮仅修改脚本、本文中文执行约定，不修改任何 Rust 算法和移动端计算逻辑。已对 Windows PowerShell 5.1 实际兼容性、`batch`／`final` 执行计划展开、Cargo 多筛选执行、Vitest 和 TypeScript 进行真实测试；`final -PlanOnly` **不等于执行了全库**。

本机实际脚本验收记录：

- `fast`：两个不同 Rust 源真值/动态 RPC 专项，**2/2 通过，共 11.46 秒**；第一项含源测试计算 10.66 秒，复用缓存的第二项 **0.75 秒**。
- `batch`：事先列出 Rust 282 项测试并核实两个过滤器都命中；Rust **2/2 通过**，前端 **6/6 通过**，TypeScript **通过**，整批 **42.83 秒**（其中 TypeScript 26.24 秒、Vitest 4.29 秒）。报告输出至工作机临时目录，不纳入 Git。
- **零测试过滤器防护**：传入不存在的 Rust test filter，脚本在 0.80 秒内明确以退出码 1 拒绝执行，既不会显示“0 项通过”，也不会进入后续阶段。
- `batch`／`final` 的 PowerShell 5.1 `-PlanOnly` 解析通过，计划模式明确标记未执行。脚本源文件使用 UTF-8 BOM，避免 Windows PowerShell 5.1 在中文文本中误解字符串界定符。
- 不重新运行一遍耗时数分钟的 Rust 全库，因为本轮仅变更脚本与文档，Rust 算法和测试没有改变；**不能将先前的 282/282 全库结果冒充本轮执行结果**。

对速度数据的正确解释：Fast 的 11.46 秒、Batch 的 42.83 秒与此前 Rust 全库约 232 秒，**测试范围不相同，不应据此声称 Rust 全库加速若干倍**。实际节省来自每组 3～6 个技法仅执行一次最后的完整测试、避免重复 TypeScript 检查和重复生产构建。

之后用户发出“继续推进”，默认按同一批多技法的工作流推进，先提供完整独立原版证据，再一批提交，减少重复的重量级测试调用。
