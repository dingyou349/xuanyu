# 参考端测试体系与最终回包验收复核

本次仅静态阅读参考端源码、测试和脚本，并核对文件与 Git 信息；没有运行测试、计算或服务。参考根目录下文记为 `R`：`C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c`。外层仓库 HEAD 为 `1f86099610876ae7a4ba6d8c36840a483d57c916`；文末列出的九个文件均被 Git 跟踪，定点 `git status` 无修改。这不是对整个工作区、运行进程或服务构建来源的证明。

## 参考端已有做法

- Python 的 `R/astropy/tests/test_test_collection_completeness.py:19` 为收集范围外的 `test_*.py` 登记其他门或带理由的排除，新增孤儿文件和失效登记会失败；`test_vendor_suites_gate.py:20` 列举六套子进程测试，补齐引擎路径、限制超时并检查退出码。这可借鉴为本项目跨 crate、Web 和集成入口的覆盖登记。该收集器只针对约定的 Python 文件名，不能证明 Java、JS 或其他命名的测试均被运行；其他门和测试文件同时缺失时它会跳过该登记。
- 子进程门的 `test_vendor_suites_gate.py:68` 还检查输出不含大写 `SKIP`，但不能将它视为可靠的全跳过门：`pytest -q` 可输出小写 `skipped`，全跳过也可能退出 0。本项目应读取机器可解析的收集、通过、失败和跳过数量，明确处理非空套件全部跳过。
- `R/astropy/tests/test_geomancy_stress.py:142` 将缺省与显式默认值逐字段比较，并在 `:263` 将效果、组合和健壮性纳入矩阵；`test_civil_calendar_shared_cases.py:1` 与前端共享同一民用历法用例表。这些确定性边界、不变量与跨层共享输入适合补强领域回归，但不能替代最终回包对照。
- UI `R/astrostudyui/package.json:13` 提供 `umi-test`、覆盖率和构建脚本，`jest.config.js:11` 把 headless 的 Node 测试排除出 Jest 并注明另有入口；Java 的 `R/astrostudysrv/pom.xml:30` 包含多模块及 JUnit 测试。仅检查这份检出和外层仓库跟踪的常见 CI 配置，未发现 `.github`、`.gitlab-ci.yml`、`Jenkinsfile` 或 `azure-pipelines.yml`；无法据此判断仓库外是否另有 CI。

## 最终链与证据边界

参考结构为客户端 → Java 服务 → Python 服务（`R/astropy/README.md:3`）。以分析接口为例，`AstroExtraController.java:155` 调用 `getBaseParams` 后进入 `AstroHelper.java:352`，后者设置缓存盐并转发；`R/astropy/websrv/webastroextrasrv.py:41` 才调用 Python 分析并序列化。直接调用 Python 或照源码重建 Java 转发参数都不能证明实际 Java HTTP 的接收、转换、缓存、错误和响应信封。

`R/astrostudyui/scripts/verifyHorosaRuntimeFull.js:97` 通过签名、加密和 HTTP 请求参考服务，解密并解析响应；`:170` 起对多个接口检查结构、非空及少量关系，`:507` 打印摘要。这是有价值的运行冒烟，但并未录制和逐字段比较这些接口的完整最终响应。脚本中的 SHA-256 用于请求签名，不能当成源码或可执行文件指纹。`R/verify_horosa_local.sh:251` 要求服务监听，再调用 JS/Python 检查；本检出中其必需的 `astrostudyui/.tmp_horosa_verify.js` 和兄弟 `workspace/scripts/check_horosa_full_integration.py` 均不存在，浏览器检查还允许缺少 Playwright 时跳过（`:310`）。因此该脚本在这份布局下不能直接作为完整验收证明。

`R/astrostudyui/scripts/write-build-info.js:31` 给 UI 产物记 HEAD、源面是否脏及时间，属构建追溯；它不证明后端 Java jar、Python 模块、星历文件和实际响应来自同一源码。`R/start_horosa_local.sh:786` 还允许在 target jar、随包 jar 与 exploded 之间选择。录制时必须单独辨认实际运行产物，不能把检出路径中的源码散列或目录名当成运行 jar 的构建证明。

`R/astropy/tests/win_float_golden.py:17` 的全局 `abs_tol=1e-4`、`rel_tol=1e-9` 和 `:38` 对任意列表的无序配对用于部分跨平台领域金标，`test_india_extra_tables.py:283` 是实际使用例。它可能遮蔽最终响应的行序和较小的真实变化，不宜整体用于最终回包；保留原比较器和容差，只有针对特定字段的观测及原因足够时才定义例外。

## 对本项目的具体建议

1. 按现有 `docs/agents/testing.md` 和来源清单，先为各实际产品入口确定 Java BFF 最终响应对应的请求、可观察字段及 Rust HTTP/Tauri 对应入口；逐类覆盖默认、选项、日期和经纬度边界、缺省/null/非法输入。可用已有领域测试定位差异，但不要把单独 Python 回包、静态映射或文件存在标成最终链已验证。
2. 在可控、可辨认的参考 Java 和 Python 服务上，记录同一输入的实际 HTTP 状态、完整解密后响应信封及完整 JSON、请求和必要头部。为记录保存源代码、Java 实际 jar 或 exploded 产物、Python 解释器/已加载模块、依赖及星历数据的哈希和版本、运行配置、录制脚本与时间；确认运行产物与预期源码的对应关系，不能确认时明确标注。保留原夹具，重新录制生成独立资料并审阅差异。
3. 保持对象键、类型、缺省/null、数组次序及文本严格；只对已解释的动态字段做窄范围归一化，对浮点按字段及实际观测选择有依据的容差。对照应覆盖 Rust 的公开入口和最终信封，必要时再检查前端可见转换；失败保留差异路径、输入与退出状态。
4. 统一登记测试所有者、实际命令、收集/通过/失败/跳过数、环境和证据散列，明确子进程或可选环境不可用时的状态，避免把全跳过、只跑领域层或历史结果描述成最终链通过。当前 `scripts/audit/record-pc-analysis-current-source.py:3` 已明确其九组是直接 Python 和重建转发后的 Python 录制，并非 Java/BFF 响应；该边界应继续保留，不能升级成最终链证据。

## 本次核对文件的 SHA-256

| `R` 下路径 | SHA-256 |
| --- | --- |
| `astropy/tests/test_test_collection_completeness.py` | `cd76b67cf141b78b65561be382ec1fd6c39c87960a7733c39d310a59ed2cc69f` |
| `astropy/tests/test_vendor_suites_gate.py` | `d00c4f9fff5d8b42698135cacfb66f8188d878d5e892512f102897c6f74c1dce` |
| `astropy/tests/win_float_golden.py` | `dfe319a3871db60b408778c92311d298c34478ff9b4eaacda2db4c2587e67d7f` |
| `astrostudyui/scripts/verifyHorosaRuntimeFull.js` | `1c4603f61d61bf78c3fcc764c85d739241e3aaa1270e3de1b78d4d54a6758b12` |
| `astrostudyui/scripts/write-build-info.js` | `184f6db817395e961b3d583328341aecb59caf959dacf8f6a4a21727707ee037` |
| `astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/AstroExtraController.java` | `eb04f231d654098be13a3a3b16af45e3c364f5970a8b4bfdeaa412252b939149` |
| `astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/AstroHelper.java` | `55d866176401bbb673b850aa4eb5e495b4c8c82a5c3c03fb94b50b06623dc2b6` |
| `astropy/websrv/webastroextrasrv.py` | `ab6cb197de539aee0a4380e7d1dd671bc8fe02f2c8f8c06ab16a160789192a6b` |
| `verify_horosa_local.sh` | `f3fcd2c2541468bd556dfe05b9f7c8f0da162d8ed601f97fcbbb205937ab14cc` |
