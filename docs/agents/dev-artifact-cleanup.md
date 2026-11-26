# Windows 开发产物清理

在主工作区使用 Python 3.11 或更高版本运行。默认只列出候选，传入 `--apply` 才执行清理。

```powershell
python -B scripts/clean-dev-artifacts.py --json
python -B scripts/clean-dev-artifacts.py --apply --json
python -B scripts/clean-dev-artifacts.py --deep --json
python -B scripts/clean-dev-artifacts.py --deep --apply --json
```

| 模式 | Rust 测试程序和对应调试符号 | 独立缓存 |
| --- | --- | --- |
| 常规 | 同编译配置中超过 3 天的旧副本，以及超过 14 天未更新的测试产物 | 超过 7 天未更新 |
| 深度 | 超过 24 小时未更新的测试产物 | 超过 24 小时未更新 |

Rust 范围限于 `target/debug/deps/` 中匹配 Cargo 测试指纹的程序及对应 PDB。缓存范围以脚本中的白名单为准，包含独立 Vite 测试缓存、Node 和 Metro 编译缓存，以及站点测试浏览器配置中的缓存子目录。

程序校验 Git 忽略状态、路径归属、硬链接和相关进程。实际删除前还会检查文件状态与占用。源码、依赖、用户数据、测试报告与夹具、现有工作树、共用构建缓存及服务运行文件受工作区规则保护。

定期任务使用常规模式。JSON 中的 `planned` 是候选清单，`removed` 是实际删除计数，`skipped` 和 `errors` 记录跳过或失败的原因。以 `freeAfter - freeBefore` 查看本次实际释放的磁盘空间。
