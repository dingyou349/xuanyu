# 双人关系盘参考接口验证

## 来源与范围

对照参考工程 `Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c` 的 `astropy/websrv/webmodernsrv.py::ModernAstroSrv.relative`。请求包含双方出生日期、时间、时区与经纬度，根参数选择宫制、黄道、古典口径、相位容许度及 `relative`。原端 `relative` 缺省和非 1–4 时计算比较盘；1 为组合盘，2 为影响盘，3 为时空中点盘，4 为马克斯盘。源处理错误返回 `{"err":"param error"}`，本机内核以错误结果向共用传输层报告；HTTP/Tauri 的信封和状态码应在入口测试中另行核对。

`scripts/backend-modern-relative-record-oracle.py` 设计为直接调用未修改的参考 handler，保留真实 `jsonpickle.encode(..., unpicklable=False)`、`PerChart`、五种关系盘、民用历和星历；仅替代进程内 CherryPy 请求与响应，不启动服务或写参考工程。输出的 gzip 记录原请求、完整回包、参考源文件和主要星历文件的 SHA-256、Swiss 及 jsonpickle 版本；脚本拒绝覆盖已有资料。全部输入是合成样本。

`rust/horosa-contract/tests/modern_relative_api.rs` 对源成功的请求递归比较完整 JSON 对象键、数组顺序、文本与数值；一般数值容差 `0.0003`，Julian 日 `1e-7`，`time.value` 和 `utcoffset.value` 为 `2e-8`。对源错误的请求，只断言内核返回 `Err`，并不逐字比较错误消息或 HTTP 信封。样本覆盖五种模式、默认值及类型、顶层设置传播、相位容许度、双方交换、经度跨 180°、带小数的经纬及偏移、负零附近方向、分钟舍入、历史纪年、1582 历法改革和无效请求。样本边界只代表实际录制的输入，不证明任意输入完全等价。

## 状态

2026-11-17 主代理串行运行 `python -B -X utf8 scripts/backend-modern-relative-record-oracle.py`，退出码 0，得到 34 组完整源回包：27 组成功、7 组返回源错误；跨公元纪年、历法改革、反子午线、双方交换和负零附近坐标的所列样本均由源实际成功计算。压缩资料 `rust/horosa-contract/test-data/backend-modern-relative-original.json.gz` 的 SHA-256 为 `dbb554fa072918cc2eb9a7b7857047fec14f40ce78e93e62168c5e7bcee4b426`，Swiss 为 2.10.03、jsonpickle 为 4.1.1。参考 `webmodernsrv.py` 的 SHA-256 为 `5c72cc2c92973e958fcc3577956326e06570c4b2ac79bcd456dd90cdf602f2e9`，`astrostudy/helper.py` 为 `51f291631bd92b0952f2dc5e362fb581bb7780b5a4e738bac92edb044814d620`；录制器列出的其他源码与星历哈希包含在压缩资料中。录制脚本默认禁止覆盖已有文件，再次录制须显式指定工作区内的新输出路径。

主代理对初始未实现桩串行运行 `cargo test --offline -p horosa-contract --test modern_relative_api -- --nocapture`：2 项中无效请求检查通过，完整结果检查按预期失败，27 个源成功案例均报告未实现，测试耗时 1.70 秒。实现五种盘型后，首次对照仍有 7 个成功样本的首个差异：3 个恒星盘虚宿赤纬、3 个时主星，以及 1 个显式关闭强接纳的接纳结果。原始结果保存在 `.scratch/backend-technique-completion/contract-resume-second.log`。

针对这些差异的修复遵循参考源：`PerChart` 默认启用 `strongRecption`，但保留双方显式值；Python 接口的负数经纬转换成保留小数精度的南/西方向串，避免行星时解析把它当成北/东；固定星赤道坐标清除 SIDEREAL 标志；数字时区不能被源行星时表解析时，按源逻辑回落太阳时，并使用盘面实际 UTC 偏移计算回落与日出日落。分别对应参考 `perchart.py` 的默认和显式覆盖、`flatlib/ephem/swe.py::equatorialFlags` 和 `sweFixedStarSu28`、`perchart_parts/timing.py::getTimerStar` 与 `astroextra_parts/common.py::zone_value`。录制后对参考树只读核验时，这四个文件无 Git 修改；其中 `swe.py` 的 SHA-256 为 `fd00311f1ba5ce282422d441ec87baedddc33ba4abfe5e4c4e30e62bf201c1b5`，`timing.py` 为 `1844e793ab12d676177a69b9787b2893854adb1f03f3b1afbe42f15b9d383144`，`common.py` 为 `337eddea1a765da8e83bf04f4e10ed077f3fd813e92dcc3c538f5369444662fa`。后两项是录制后的源码核验，不是录制文件内的哈希。

2026-11-17 主代理串行执行下列组合命令，退出码 0，日志为 `.scratch/backend-technique-completion/contract-resume-green-2.log`：

```powershell
& .scratch/backend-technique-completion/cargo-task.ps1 test --offline -p horosa-contract --test backend_contract_base_reference --test backend_contract_metadata_explicit --test backend_solar_return_reference --test modern_relative_api --test liureng_gods_reference_api --no-fail-fast '--' --test-threads=1 --nocapture *> .scratch/backend-technique-completion/contract-resume-green-2.log
```

其中 `modern_relative_api` 两项通过，耗时 11.30 秒：27 个源成功回包在上述容差下完整比较通过，7 个源错误请求均被内核拒绝。这个结果仅覆盖该内核接口和录制样本；共享虚宿及日出计时相关的独立回归尚待运行，HTTP/Tauri 的错误信封和实际入口也须另行验证。

## 2026-11-17：Java 入口、请求作用域及补充边界

在原有 Python 34 例之外，新增并保留独立参考资料：17 例 Python 请求级古典参数、6 例 Python 历史纪年、17 例 Python 月亮空亡模式、31 例已安装 Java 控制器及其 Python 后端请求、7 例已安装 Java 控制器边界请求。上述样本的源成功/错误数依次为 17/0、4/2、17/0、15/16、6/1；均为合成输入。Python 历史样本的 6 个原始源码回包与运行中 Python 后端回包逐树一致；其中混合年代的源错误有真实 `KeyError: 'Chiron'` 栈，不能以指定日期或星名硬编码替代一般的缺失对象处理。补充文件 SHA-256：

| 资料（均在 `rust/horosa-contract/test-data/`） | SHA-256 |
| --- | --- |
| `backend-modern-relative-scoped-python-original.json.gz` | `842e4864ff5acd875bea09187ed776106dc91c14c00913784908fefce7e6b55f` |
| `backend-modern-relative-era-python-original.json.gz` | `ef80205d8ae91e9090df8e4085b45f6c3d34a6f945f4dc819eba1ee3dc62eb71` |
| `backend-modern-relative-voc-python-original.json.gz` | `e5e124754db7bbd96321a131eb2fe82bd0d45e8118cb461dc6bf098836838e79` |
| `backend-modern-relative-java-original.json.gz` | `eaa69061938552228263be8dc464fa9865ee66638a289e19ec014a15bdbf5d2b` |
| `backend-modern-relative-java-boundaries-original.json.gz` | `b3630429d8fa8e3c16974f58e0ed60718673ffcbfae48dd0edae0595fb894a81` |

Java 资料来自已安装的 Java `/modern/relative` 与其配置的 Python 后端，运行时 `astrostudy-1.0.0.jar` SHA-256 为 `bd9ae8650543a2d683e0e9f0af9922d41b7612688d74c71f9b76211c9573e6d8`。该 JAR 和参考源码的构建关系尚未证明；不能把它说成已从该源码构建的结果。Java 请求支持顶层键的忽略大小写查找和 `ConvertUtility` 整数转换，数值格式的处理复用共用 Java 转换器；成功的回包在相同容差下比较完整树，源拒绝请求只断言本机错误，不证明原始 HTTP 信封或错误消息逐字一致。

请求级古典作用域与双方 `params` 回显分开处理；宫头提前度、重定位后野逸相位、源列表中的对象缺失、虚宿计算使用的历史年都依据参考实现计算。月亮空亡依 `chartdynamics.py` 采用 lilly、exempt4、by_orb、by_sign_orb、by_sign_perfect、kenodromia 及历史别名；lilly 使用全部参考点及当前阿拉伯点，其余模式选择七政及可选外行星，几何模式按前向弧计算。该补充来源中 `flatlib/tools/chartdynamics.py` SHA-256 为 `26358d7f6f130a71f381f702eb18bd8bca75829298addba1dbe21ffd7334d638`，`flatlib/aspects.py` 为 `da903f396b14ce298d589d5baac16bd83a9ab06d33516cbdbb180c00ce4c76bb`，`perchart_parts/planets.py` 为 `f773b8061fa9d1b6ec483a70759d2ee65f63e5ccdcb20fbd4ac0d683025ef53d`。

主代理串行运行以下联合命令，进程退出码 **1**，完整日志为 `.scratch/backend-technique-completion/contract-protocol-fixes-and-final-red.log`：

```powershell
& .scratch/backend-technique-completion/cargo-task.ps1 test --offline -p horosa-contract --test calendar_reference_api --test modern_relative_api --test predictive_reference_api --test cetian_reference_api --no-fail-fast '--' --test-threads=1 --nocapture
```

其中 `modern_relative_api` **7/7 通过**，耗时 **33.41 秒**；`cetian_reference_api` 1/1 通过。联合命令整体失败是因 `calendar_reference_api` 13 通过、2 失败和 `predictive_reference_api` 6 通过、1 失败；这不应记成整条命令通过。现代接口的两项新增空亡几何与外行星单元测试、共享 `kinperchart` 盘面和西方日出/派生回归，以及 HTTP/Tauri 的实际入口验证尚待主代理串行执行；七项接口用例的通过也不证明未录输入（例如 Python `ad` 的所有类型组合）全部等价。
