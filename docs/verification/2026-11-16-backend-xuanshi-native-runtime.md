# 玄学史 Tauri 运行时验证

## 范围与设计

- 本机异步查询复用 `horosa_core::xuanshi::handle_xuanshi_rpc`，并由 Tauri 的 blocking worker 执行；最多同时运行四个查询，满载立即返回错误。调用方取消后，名额由 worker 持有直至实际结束。
- 桌面端读取资源目录中的 `xuanshi/`，校验两个 SQLite、地理数据和来源清单的长度与 SHA-256。SQLite 的只读打开与 URI 编码由核心层负责。
- Android 的 `resource_dir` 是 asset URI，不能直接作为 SQLite 路径。仅 Android 编译嵌入四个资源；安装前校验，再写入应用私有目录的 `ownedassetcache/` 下独立的内容版本候选目录。所有文件写入、同步和校验完成后，通过独占创建完成标记原子发布；下次只复用标记存在且再次验证完整的候选，先前版本的完整固定目录也可复用。中断、损坏或包含符号链接的候选保留原物，并另建完整候选；私有目录或缓存根目录是符号链接时则直接拒绝。不会覆盖或清理旧目录。首次并发安装或失败重试可能留下未发布的候选，后续正常复用完整版本，不会后台不断生成副本。
- 调用方负责保留明确设置的 `HOROSA_XUANSHI_DATA_DIR`；资源函数不修改环境变量，不访问 `.data/` 和用户数据库。
- 通用原生入口另使用四个 blocking worker 名额，满载直接返回错误；取消调用后正在运行的 worker 仍保有名额至退出。Tauri IPC 参数解析区分省略 `payload`（使用 `{}`）与显式 `null`（交给核心校验）。

## 测试

测试使用微型字节夹具，覆盖空格和中文路径、原文件复用、内容变更隔离、损坏保留、不可用目录、符号链接、并发上限、取消后名额保持及运行线程；桌面路径还检验仓库的真实资源。Windows 未开启符号链接权限时，对应测试会输出提示并返回，不能把它当作实际符号链接验证。

2026-11-16 主代理在写入返回“未接入”的桩后运行：

```powershell
& .scratch/backend-technique-completion/cargo-task.ps1 test --offline -p horosa --lib xuanshi_runtime::tests '--' --test-threads=1 --nocapture
```

RED 退出码 1；7 项中 3 项通过、4 项按预期失败：资源安装未接入、真实查询未接入、worker 未启动。生产实现后增加了实际资源、版本变化及文件符号链接测试；主代理复跑退出码 0，10/10 通过，测试运行 2.75 秒。其后注册的两个 native wrapper 真实分发与非对象错误测试退出码 0，1/1 通过。

追加并发、安装恢复及 IPC 缺参测试后，主代理分别运行 `native_commands::tests` 和 `xuanshi_runtime::tests`：前者 RED 退出码 1，1 项通过、4 项按预期失败，涉及 IPC 桩、满载未拒绝和 worker 未启动；后者 RED 退出码 1，8 项通过、4 项按预期失败，涉及并发读取未完成文件、损坏或缺失资源及符号链接无法安全重试。修复后增加了模拟发布失败的测试，并于 2026-11-16 串行运行：

```powershell
& .scratch/backend-technique-completion/cargo-task.ps1 test --offline -p horosa --lib native_commands::tests '--' --test-threads=1 --nocapture
& .scratch/backend-technique-completion/cargo-task.ps1 test --offline -p horosa --lib xuanshi_runtime::tests '--' --test-threads=1 --nocapture
```

两条命令退出码均为 0：原生命令 5/5 通过，测试运行 0.01 秒；资源运行时 13/13 通过，测试运行 3.19 秒。前者覆盖注册 wrapper 的满载、恢复、取消后名额保持，以及 IPC 边界对缺省和显式 `null` 的区分；后者覆盖并发安装、发布失败、中断、损坏、符号链接及真实桌面资源摘要。完整 native 套件另由主代理执行，本记录不据此宣称全套通过。

随后在 `native_commands::tests` 中补充通用异步入口的参考结果和 `chart3d` 兼容分支。2026-11-16 主代理使用上述原生命令专项运行：修复前退出码 1，8 项中 7 项通过，平铺 `chart3d` 回包实际有 3 个顶层键而 Java 参考信封应为 2 个；按请求中 `options` 是否为对象选择移动端或 Java 分支后，复跑退出码 0，**8/8 通过，测试运行 0.23 秒**。

新增测试逐字段对照六壬行年、主限和 Python 三维星盘各一组完整参考回包；还对 `chart3d` 与 `chart3d/state` 比较 Java 的 `java-aspects-json` 和 `java-normalized-helio` 两组完整回包，数字容差为 `1e-8`，键集和数组长度严格相等。Java 夹具来自实际参考服务，录制时 jar 与所列源码是否对应尚未验证，来源和限制见[三维星盘参考协议核对](2026-11-16-backend-chart3d.md)。移动端 `options` 用例另验证 `completeModuleAvailable=false`、北斗七星、真交点及两者关闭开关。以上是选取的入口样本，完整 native 套件结果待主代理另行确认。

## 未验证范围

本次运行时专项未执行 TypeScript 检查。尚未进行 Android 交叉编译、模拟器或真机安装、启动和实际 SQLite 查询。现有 setup 在准备玄学史资源前，以 Android asset URI 初始化星历路径；星历代码要求该路径是包含真实文件的目录，因此这是既有的 Android 启动阻塞，当前不能声称设备可运行。小夹具只能验证公共安装逻辑，不能证明 APK 打包、Android 路径或设备上的性能；桌面源码资源测试也不能替代最终发行包安装验证。两库和地理数据合计约 103 MB；Android 原生库会嵌入它们，如果 APK 也包含同一组 Tauri 资源，可能出现重复打包。首次安装的校验和写入耗时、设备空间消耗及实际包体积尚未测量。
