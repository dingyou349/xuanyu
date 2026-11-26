# 玄学史只读原生内核

26 个参考 Python action 已迁移到 `horosa-core::xuanshi`，从原版两个 SQLite、地理文件与四份 OpenCC 字典计算。`source-manifest.json` 固定原始数据字节与来源；数据库通过 Git LFS 保存，不写入用户 `.data`，不存在 Python 代理或示例数据回退。

本次主代理已串行验证全部领域套件，退出码均为 0：29 个单元测试、16 个天象、13 个核心、50 个编辑层和 28 个事件测试。测试包含独立录制的真实参考输出与 8 组合成编辑边界，覆盖检索排序/分页、简繁转换、王朝/人物/天象关联、NULL、缺失/损坏/缺列以及活动 WAL。

提交前再次执行 `cargo test --offline -p horosa-core --lib -- --test-threads=1 --nocapture`：29 项通过，8.07 秒。构建设置 `CARGO_INCREMENTAL=0`，复用工作区 `target/`。领域完整对照本轮已通过且源码未变化；HTTP、Tauri 和 Web 桥验证在后续接线批次记录，不能以核心通过替代应用端验收。

资源许可、来源及独立服务打包见资源 README、`OPEN_SOURCE_NOTICES.md` 与 `docs/deployment/native-service-resources.md`。资源包不含用户档案；已有、损坏或可疑目的目录不会被打包脚本覆盖。实际约 103 MB 资源包尚未独立部署验收。
