# 推运首次完整盘计算优化（2026-11-02）

本次处理推运首次打开时的完整盘计算开销。修改发生在本地 Rust 的完整占星盘装配路径，桌面和手机调用同一条原生计算链时均可受益；未修改云端、星历算法、前端请求参数或缓存策略。完整本命和派生盘仍执行真实计算。

## 瓶颈与改动

首次推运需要先取得精确推运历元，再请求该时刻的完整 `astro.chart`。后一步在装配农历四柱时调用完整的 `astrostudycn::bazi::legacy`，其中会生成 91 年 `smallDirection`，但占星盘随后只读取四柱、大运及起运字段，整段小运并未进入响应。

原生分段探针中，这次完整 BaZi 装配约占 0.66–0.72 秒；其中仍有占星盘需要的数据，不能把这一整段都跳过。本次只省去最后的小运分支，实际收益以完整盘前后计时为准。

`legacy` 与新增的 `astrology_projection` 共用同一 builder。公开完整八字入口保留原有小运字段；仅占星调用省去该中间字段。第二次八字核心计算、校验、农历转换及四柱和大运装配仍按原顺序执行，`java_nongli_args` 的男性、节气和时间算法口径保持原样，没有复用参数不同的第一次计算结果。完整占星响应没有删减字段。

相位重复调用约为 0.8ms，并非本次主要瓶颈；日出复用涉及行星时分支，本次均未修改。

## 性能证据

冻结代码并结束本轮编译后，在同一台机器交替执行旧、新两个原生可执行文件，各两个进程、每进程三次完整 `astrology_flat`。每次调用都真实计算完整盘，先做分段预热，不读取前端派生盘缓存。以同一公开合成样本计时：

| 完整原生盘计算 | 优化前 | 优化后 |
| --- | ---: | ---: |
| 6 次调用的中位数 | 1250ms | 806ms |
| 本次样本范围 | 1037–1593ms | 664–972ms |

本次中位数减少约 35.5%。本机负载有明显波动，这只是有限的前后样本；原始六个数及计算结果在 `paired-summary.json`。两轮各 11 份完整结果也再次对照一致，不能把 22 次对照称作 22 个独立命盘。

这些是本机未优化的开发构建、进程内原生计算样本，不包含 HTTP 往返和浏览器渲染，不是整页首次可见时间、冷进程启动、真实手机或 P95。原始分段、完整结果与对照保存在被忽略的 `.artifacts/direction-first-open-native/`。

## 正确性验证

- 保留优化前原生可执行文件的 8 份完整盘结果，并从此前的 8095 服务取得次限、三限、小推运三个真实历元的完整盘，合计 11 份。与新路径的完整 JSON 比较，值、数组及对象键顺序均一致；另保留原始 HTTP JSON，以数字原始记法而非 JavaScript 浮点重序列化比较，三轮共 33 次严格对照均一致（仍是 11 个独立样本）。
- 新增专项回归 3 项：10 组序列化一致性样本、9 组错误对照，并确认公开八字仍返回 91 条小运。覆盖性别与顺逆、四种时间算法、晚子时、跨年/闰日/时区、公元前以及嵌套选项和顶层覆盖。
- 既有完整占星金标 25/25、非 chart 段、公元前占星和完整八字金标 18/18 均通过；服务 `pc_operations` 入口回归通过。以上共 8 个测试函数通过，不把样本数量相加作为测试项数。
- 独立审查未发现可确认的新 P0–P2 问题。新专项的两侧共用 builder；已有独立金标及本次保留的旧二进制结果用于补足独立比较，不能将这些有限样本称作所有输入的穷尽证明。

可复现的正式回归命令（仓库根目录；八字金标命令在 `rust/astrostudycn` 目录运行）：

```text
cargo test --offline -p astrostudycn --test bazi_astrology_projection
cargo test --offline -p horosa-contract --lib astrology_golden -- --test-threads=1 --nocapture
cargo test --offline -p horosa-contract --test release_v312_bce_astrology -- --test-threads=1
cargo test --offline -p astrostudycn --test goldens bazi_goldens -- --test-threads=1 --nocapture
cargo test --offline -p horosa-service --lib pc_operations_serves_chart_and_calendar_and_rejects_unknown -- --test-threads=1
```

## 构建与生效范围

服务库及真实 `pc_operations` 入口测试通过。标准 `cargo build --offline -p horosa-service` 在最后覆盖共享 target 中旧 `horosa-service.exe` 时被 Windows 拒绝（OS error 5），没有报告成功。随后通过被忽略的辅助 manifest，直接编译同一份正式 `rust/horosa-service/src/main.rs` 与同一 `horosa-service` 库，生成另名的 `horosa-service-first-open.exe`，退出码 0；没有修改正式构建脚本、依赖清单、ACL 或停止既有服务。仍有既有未使用函数警告。

浏览器仍使用此前的 `5173 → 8090` 服务，本次没有替换运行中的服务。上述新路径计时来自当前源码的独立原生可执行探针，不能据此声称当前网页已加载新后端或整页首次打开已低于一秒。
