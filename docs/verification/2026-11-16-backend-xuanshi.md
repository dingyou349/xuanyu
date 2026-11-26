# 玄学史 Rust 查询与资源接入

本批以参考 Python 的 26 个 action 为来源迁移真实查询，使用原版只读 public/editorial SQLite、地理数据和 OpenCC 字典。资料来源、长度和 SHA-256 见 `rust/horosa-core/resources/xuanshi/source-manifest.json`；用户 `.data` 不作资源目录，不修改参考数据库。

## 实际验证

主代理在同一工作区串行执行，均退出 0：

- `cargo test --offline -p horosa-core -- --test-threads=1`：29 个单元测试、16 个天象、13 个核心、50 个编辑层及 28 个事件测试；编辑层另覆盖 8 组合成边界。包含真实参考回包、简繁检索、分页/排序、时段/王朝/人物关联、SQLite 缺失/损坏/缺列、NULL、活动 WAL 和检索复杂度边界。
- `cargo test --offline -p horosa-service --lib xuanshi_http_tests -- --test-threads=1 --nocapture`：6 项通过，29.53 秒。全部 26 个 action 的实际 Axum 请求与参考结果对照，并验证 JSON 对象、查询与 body 合并、64 KiB 上限、准入/取消恢复。
- 后续共享请求入口专项：17 项通过，58.03 秒；未完成请求体在 15 秒后返回 408，释放玄学史/参考技法许可。通用网关和直接参考接口共用容量；超时只限制读入阶段，计算的许可由 blocking worker 持有。
- Web 四套入口回归 149 项通过，15.15 秒；包含 Rust HTTP 驱动、Tauri 分派、缓存隔离、错误原样传递和真实摘要健康探测。详见同日 `backend-web-bridge` 报告。

本机测试运行时设置 `CARGO_INCREMENTAL=0`，复用根 `target/`。测试使用的独立输入与来源脚本保留在 `rust/horosa-core/tests/` 和 `scripts/generate-backend-xuanshi-*-oracle.py`。

## 可达接口与部署

- HTTP：`POST /api/v1/xuanshi/{action}` 返回原始 JSON，保留合法的 JSON null；未知 action、无效参数和真实数据库故障分别明确失败。
- Tauri：`xuanshi_rpc` 与通用 `xuanshi/*` 走同一 core 查询，运行于有界 blocking worker；安装资源校验失败不会回退到开发机源码目录冒充成功。
- `scripts/start-rust-service.ps1` 尊重显式 `HOROSA_XUANSHI_DATA_DIR`，缺省指向工作区的只读资源。发布脚本、资源/许可证清单和操作说明见 `scripts/package-rust-service.py` 与 `docs/deployment/native-service-resources.md`。

Web 默认仍为 `local-fast`。本批新增可选 `rust-service` 驱动和原生 Rust 实现，不把默认浏览器运行模式称为 Rust 后端运行。

Android 候选资源安装和原生 IPC 加固的专项结果另见 `backend-xuanshi-native-runtime` 报告。尚未做 Android 交叉编译或设备验收；现有星历初始化对 Android asset URI 的处理仍会阻塞应用 setup。不能据桌面单元测试宣称 Android 可运行。最终服务二进制更新及真实 TCP 联调在总验收中另记。
