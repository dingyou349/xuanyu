# 三维星盘参考协议核对

## 来源与范围

Python 参考样本直接执行指定源码的 `webchart3dsrv.py` 中日期转儒略日函数和 `astrostudy/chart3d.py` 的 `state`，不启动或修改参考服务；夹具 `rust/horosa-western/test-data/backend-chart3d-source-oracle.json` 保存四个源码 SHA-256、Swiss Ephemeris 2.10.03、29 个完整结果与 1 个预期类型错误。样本覆盖默认值、中心和月球开关归一化、容许度和相位列表、重复角度、字符串的逐字符迭代、采样数取整、数值及带符号列表时间/时区、公元前标记、儒略日历与 1582 年切换间隙；Python 忽略嵌套 `options` 也有独立样本。

```powershell
& 'C:/Users/mi/AppData/Local/Programs/Python/Python311/python.exe' -X utf8 scripts/backend-chart3d-record-oracle.py
```

Java `Chart3DController` 有 10 组已运行桌面参考服务的完整回包，覆盖默认、规范化后的日心、自定义相位、JSON 字符串相位和公元前；夹具 `rust/horosa-western/test-data/backend-chart3d-java-candidate.json` 保存 jar 与源码 SHA-256，并明确标记 `sourceBuildVerified=false`。这证明录制时的运行时回包，不证明 jar 由所列源码编译。录制时需要将 `HOROSA_CHART3D_REFERENCE_JAR` 指向运行服务使用的 jar，然后运行 `node scripts/backend-chart3d-record-oracle.mjs`；脚本不启动或修改该服务。

## 实现与验证状态

`horosa_western::chart3d_legacy::compute_python` 按 Python 顶层请求解析；`compute_java` 先执行 Java 的必填参数及相位 JSON 解码；已有 `compute` 保留应用表单的 `options` 兼容入口。三者共享同一 Swiss Ephemeris 计算。原有能力套件 `chart3d_centers_v3132.rs` 保留多中心回归，并逐字段、数组及数值容差对比源样本。

改动前实际 RED：原有两项通过，新增 Python 和 Java 完整结果比较均失败于 `"  HELIO  "` 中心归一化以及 `includeMoon="false"` 等差异。修复后主代理串行执行下面的命令，`chart3d_centers_v3132` **5/5 通过、耗时 0.88 秒**；其中完整回包对照覆盖上述 24 个 Python 与 5 个 Java 样本。该结果适用于当时的源码及夹具。

```powershell
& .scratch/backend-technique-completion/cargo-task.ps1 test --offline -p horosa-western --test chart3d_centers_v3132 --test relative_score_v3132 --test planetarium_state_oracle --test term_direction_api --test calc_coordinates --no-fail-fast '--' --test-threads=1 --nocapture
```

随后发现 Java `aspects` 为字符串 `"null"` 的源码边界，扩展录制器和现有能力测试：Python 增加 null、false、数值、对象及不可迭代错误，Java 增加 `"null"`、false、数值和对象。主代理实际复录两份扩展夹具均退出 0；专项实际 RED 为 4 项通过、1 项失败，失败定位于 `java-aspects-json-null`。现已按 Java 的 JSON 解码行为修复，并纳入下述 8 项能力套件复验。

原 Python 对角度数量没有上限；评审发现 1 MiB 请求中的大量重复角度与大容许度可以生成很大的结果。项目本机协议因此新增明确的 256 项上限，三个内核入口均在解析有效选项、Java 字符串解码后统一检查数组元素、字符串字符或对象键；超限返回错误，不截断或去重。这是有意的资源边界，并非对参考端无限输入的逐字兼容。新增测试在修复前实际 RED（首个 Python 顶层 257 项未拒绝）；修复后对三入口及嵌套选项、Java JSON、字符串和对象增加超限断言，同时验证恰好 256 个重复角度全部保留；结果见下述完整套件复验。

## 无限采样数的来源与复验

2026-11-17 使用 `scripts/backend-chart3d-record-infinite-samples.py` 直接执行未修改的 Python `Chart3DSrv.state`，只替换 CherryPy 传输与装饰器；两组请求分别传入字符串 `"Infinity"` 和 `"-Infinity"`。录制退出 0，两组均返回完整主体盘、10 个天体及对应的 10 个 `null` 轨道。独立夹具 `rust/horosa-western/test-data/backend-chart3d-infinite-samples-source.json` 的 SHA-256 为 `b68d154f59fe947312170977005593c1746130ebbfc2adb6ab37f65fab528b5b`，记录参考 HEAD `1f86099610876ae7a4ba6d8c36840a483d57c916`、源码及实际导入模块、依赖、星历和旧夹具的哈希。录制器只创建新文件，旧夹具拒绝覆写；实际拒绝覆写后核对两份旧夹具哈希未变。

Java `orbitSamples` 原值透传由控制器白名单及上文已有 Java 样本支持；新增 Java 测试将此透传与本次 Python 完整回包组合验证，**不是**新录制的 Java jar 对无限采样数的回包。旧 Java 样本的构建身份限制仍然适用。

修复前实际 RED：Python 和 Java 两项测试均失败，两种符号都提前返回 `chart3d orbitSamples out of range`（退出 101，0/2，通过筛选运行 0.01 秒）。修复后保留 NaN、非法输入的默认值及有限数的取整夹取；无限数的每个轨道单独返回 `null`，主体与相位继续计算。完整套件首次复跑中两项新测试通过，但资源边界测试将 JSON 浮点 `60.0` 当整数 `60` 比较，因而 7/8 通过、退出 101；将该断言改为 `as_f64() == Some(60.0)` 后，45×256 数量、重复项及 257 项拒绝断言均保留。

主代理最后串行运行以下能力套件，退出 0、**8/8 通过，测试运行 0.91 秒**；包括既有来源对照、资源边界及两项无限采样数测试。原始日志为 `.scratch/backend-technique-completion/chart3d-infinite-{source,red,green,green-2}.log`。

```powershell
& 'C:/Users/mi/AppData/Local/Programs/Python/Python311/python.exe' -B -X utf8 scripts/backend-chart3d-record-infinite-samples.py --output rust/horosa-western/test-data/backend-chart3d-infinite-samples-source.json
& .scratch/backend-technique-completion/cargo-task.ps1 test --offline -p horosa-western --test chart3d_centers_v3132 -- --test-threads=1 --nocapture
```

录制器拒绝覆盖已存在的输出；重复采集时应选择新的工作区文件并核对来源。

样本比较不能覆盖全部输入、全部星历域或客户端入口。调用层的路由、并发与请求大小边界由主代理单独验证。
