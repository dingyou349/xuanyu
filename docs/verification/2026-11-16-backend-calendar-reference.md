# 历法接口参考对照

## 参考范围

- Python `JieQiSrv.year`、`birth`、`nongli`：直接导入指定参考源码中的三个类，调用 `compute()`，用服务相同的 `jsonpickle.encode(..., unpicklable=False)` 序列化。复录脚本记录源码 SHA-256 和 Swiss Ephemeris 版本，不启动服务、不写入参考目录：

  ```powershell
  & 'C:/Users/mi/AppData/Local/Programs/Python/Python311/python.exe' -X utf8 scripts/backend-calendar-reference-record.py
  ```

  输出 `rust/horosa-contract/test-data/calendar-reference-original.json`。19 例覆盖种子、筛选及完整星盘、恒星黄道、出生节气窗、地方卯时、南纬、格里历切换、公元前、2033 闰十一月。
- Java `JieQiController.year`、`NongliController.execute`、`CalendarController.execute`：另从已运行的桌面参考服务录制 10 例，保存运行时 jar SHA-256 和源码 SHA-256。`calendar-java-reference-candidate.json` 明确标记 `sourceBuildVerified=false`：已核对年表种子回包与当前 Python 源一致、控制器字节码包含 `jieqi_year_bazi_v9` 和 `calcBasis`，但尚未证明全部运行字节码由指定源码构建。不得把该候选材料当作完整源码构建证明。

  另直接从指定 Python 源计算 1582 和公元前两个月的全年节气，逐日对照 Java 录制的 88 日 `jieqi/jieqiTime/jieqiJdn`，无差异。可复跑：

  ```powershell
  & 'C:/Users/mi/AppData/Local/Programs/Python/Python311/python.exe' -X utf8 scripts/backend-calendar-reference-record.py --audit-java rust/horosa-contract/test-data/calendar-java-reference-candidate.json
  ```

## 已确认的协议差别

- Python `/jieqi/nongli` 返回冬至前后整年月表，包含新月的原始 `tm`、干支年及 `leap`；Java `/nongli/time` 返回单日农历、四柱和方向。
- Python `year` 在 `seedOnly` 时只产生节气和空 `charts`；非 seed 且选择了节气时生成选中节气的完整星盘。Java 非 seed 年表还为每条节气添加完整四柱。
- Python 南纬农历先交换节气名，再按显示名查冬至；这会产生实际存在的 `name:null` 朔月，不能用北纬月表替代。2033 年闰十一月位于请求 `year=2034` 的月表。
- Java `/nongli/time` 的 2 档归一为直接时间、3 档为平太阳时，两个子时开关独立；`/calendar/month` 使用 `after23NewDay=false`。
- 现有 `traditional_solar_terms::compute_solar_terms` 用更高精度的根求解，不能直接声称与 Python 的原始 `jdn`、`tm` 逐字段一致；本批使用原版初值、收敛条件与 JD 往返的源求解器。

## 代码和验证状态

`rust/horosa-contract/src/calendar_reference_api.rs` 提供独立 `compute(method, params)`；Python 三个方法与 Java 三个方法已装配。源内核辅助方法位于 `horosa_bazi::java_lunar`。服务、Tauri 和既有 kind 的接线由主代理统一处理。

主代理已确认初始 Python 三项与 Java 三项的 RED。2026-11-16 第二轮实际运行 8 项、6 项通过；Java 月历在 1582 年漏掉中气，Java 南纬选盘将农历节气名误作南向。两处按参考源码修正后，主代理串行运行以下专项，退出码 0，**8/8 项通过，用时 7.02 秒**：

```powershell
$env:CARGO_INCREMENTAL='0'
cargo test --offline -p horosa-contract --test calendar_reference_api -- --nocapture
```

该专项包括 19 组直接执行 Python 参考源码的完整回包，以及明确标识为候选的 10 组 Java 运行时回包。它验证这些样例的完整字段、数组、字符串和数值容差，不证明 Java 运行时由指定源码构建，也不覆盖所有时区、星历边界或全部可能的出生输入。调用层、HTTP 和 Tauri 路由，以及受影响的现有能力套件仍由主代理统一验证。

## 2026-11-17 Java 参数转换回归

`scripts/backend-calendar-java-coercions-record.mjs` 另外从既有 Java 服务录制 35 组带签名的请求及完整回包：9 组 `seedOnly`、9 组所选星盘的 `doubingSu28`，以及 17 组 `timeAlg` 和两个子时开关。请求原文保留 `3.0`、`0.0` 等数字写法，以便参考服务收到 Double，而不是整数。夹具为 `rust/horosa-contract/test-data/calendar-java-coercions-candidate.json.gz`，压缩文件 SHA-256 `370343786df9613fb321f086f5d99f31aee58e75a8e6d1dc7778a7fc3f31df8f`，解压后 SHA-256 `c078ba4684df5c3765723ce389a81c3e2c00ff7f5a717ab45e81e550837bc57d`；当次执行的录制脚本 SHA-256 `f392b140636be985844c05fd21d3ecb77453ea7b69a22337ecd99cf6a7d036a3`，原脚本保存于 `.scratch/backend-technique-completion/calendar-java-coercions-original-recorder.mjs`。录制成功的日志为 `.scratch/backend-technique-completion/calendar-java-coercions-source.log`，每个请求均返回 HTTP 200、ResultCode 0。现行录制脚本增加独立 `--extended` 选项用于后续边界验证，不覆盖这份夹具。

源控制器对 `seedOnly` 和 `doubingSu28` 使用 `ConvertUtility.isBool`；整数选项使用 `BigDecimal.intValue`，先截去小数再保留低 32 位。原实现误将 Java 年表参数直接交给 Python 真值规则，也未处理小数字符串、Double、十六进制和大整数的 Java 转换。修复将规范化放在 Java 入口：Double 按实际二进制值取整数位，十进制字符串按原始数字计算；Python 入口的规则不变。

来源录制后，修改前的 Java 定向运行中新增三组均失败：35 例中整数转换 15 例、`seedOnly` 4 例、`doubingSu28` 8 例出现差异；原有三组通过，进程退出码 101，详见 `.scratch/backend-technique-completion/calendar-java-coercions-red.log`。修复后联合运行的 `calendar_reference_api` 测试目标 **11/11 通过，0 跳过，用时 15.75 秒**，包括三个新增组、19 组 Python 来源用例和此前 10 组 Java 候选用例；完整字段和原有数值容差不变。该联合命令还运行了 `modern_relative_api`，其中两项失败，故**整个命令退出码为 101，不能称联合运行通过**；完整日志见 `.scratch/backend-technique-completion/calendar-modern-coercions-green.log`。其余 contract、native、HTTP 与 Tauri 回归仍需单独验证。

```powershell
& .scratch/backend-technique-completion/cargo-task.ps1 test --offline -p horosa-contract --test calendar_reference_api --test modern_relative_api --no-fail-fast '--' --test-threads=1 --nocapture
```

夹具记录了 `astrostudycn`、`astrostudy`、`boundless` 三个运行时 JAR 和关联参考源码的摘要；未证明运行字节码由这些源码构建，`sourceBuildVerified=false`。35 例仅证明实际录制输入的行为，不能扩展为所有数字写法、参数组合或日期均已验证。

独立复核后，以 `node scripts/backend-calendar-java-coercions-record.mjs --extended` 另录制 17 例：8 例超过 `u64` 的正负整数字面量、相邻边界、Double/指数对照与两个子时开关，9 例 Java 年表整数选项，包含宫制的小数、文本及名称，以及时间算法、五行、纪元、两个开关。17 例均返回 HTTP 200、ResultCode 0；夹具 `rust/horosa-contract/test-data/calendar-java-coercions-extra-candidate.json.gz` 的压缩 SHA-256 `6ac3db02c1aa79159420d602ece50b164d3b9b299fbfab472250459029f68293`，解压 SHA-256 `277ea1436414c5b4cf494eba7a0e518007a168b17a26b0ea7a212c273cd50106`；当次录制脚本 SHA-256 `142b2de2922a8a1f17e82aee7ae8d0b7e18bf8bae536499af2e20e3e05d903e6`。完整来源日志为 `.scratch/backend-technique-completion/calendar-java-extra-source.log`。

追加测试修改前，8 个已安装 Java 测试中 6 项通过、2 项失败，退出码 101，用时 26.11 秒；5 个超大整数或开关输入和 5 个宫制输入与来源不符，日志为 `.scratch/backend-technique-completion/calendar-java-extra-red.log`。本项目 `serde_json/arbitrary_precision` 保存大整数字面量原文，此前 Java 转换却先转 `f64` 而丢失低位；现按原文提取整数低位，带小数点或指数的数值仍使用 Double 的实际值。Java 年表的 `hsys` 也在传入计算前按来源的 `getValueAsInt(...,0)` 归一。`zodiacal` 在参考控制器中直接转发，并不套用此整数转换。

为供其他 Java 入口复用，整数与布尔转换已从历法入口提取到 `horosa_ephe::java_parameters`；历法仍使用布尔默认值 `false`。提取后的联合运行中，`calendar_reference_api` 目标 **13/13 通过，0 跳过，用时 22.10 秒**；同次其他三个目标失败，整个联合命令退出码为 101，不能称整次运行通过。日志为 `.scratch/backend-technique-completion/contract-protocol-boundaries-red.log`。共享函数及其他调用方需另行验证，提取本身不证明其他接口已具备来源等价性。

非 ASCII 数字字符串另录制 8 例：全角和阿拉伯数字、混合写法、指数、两个子时开关与年表宫制，均返回 HTTP 200、ResultCode 0。夹具 `rust/horosa-contract/test-data/calendar-java-coercions-unicode-candidate.json.gz` 压缩 SHA-256 `f5b2cc93cc2726fdc2b92ba8d54424729644ce8701f1d6bd688e628e363f4c2c`，解压 SHA-256 `919eb6fb2221c769f04e7a58dd163d008900321d47a095a404c5f371236b2252`；录制脚本当次 SHA-256 `f4a0041db92861e767a58cf4062b184b9ca1e113e1b1781e667da460d461fe73`，日志 `.scratch/backend-technique-completion/calendar-java-unicode-source.log`。录制后联合运行的历法目标 **13 项通过、2 项失败**，8 个 Unicode 来源例均存在差异，用时 24.47 秒；整个命令退出码为 1，日志 `.scratch/backend-technique-completion/contract-protocol-fixes-and-final-red.log`。共享十进制解析现先按仓内已有 BMP 数字块归一这些字符，再执行原解析。

修复后使用以下联合命令复跑，退出码 0：历法目标 **15/15 通过、0 跳过，用时 21.10 秒**；同次 Cetian 1/1、关系盘 7/7、预测 7/7 通过，合计 30 项。完整日志为 `.scratch/backend-technique-completion/contract-protocol-current-green.log`。`horosa-ephe` 共享 helper 单元及更广调用层仍需独立验证：

```powershell
& .scratch/backend-technique-completion/cargo-task.ps1 test --offline -p horosa-contract --test calendar_reference_api --test modern_relative_api --test predictive_reference_api --test cetian_reference_api --no-fail-fast '--' --test-threads=1 --nocapture
```

独立复核指出，沿用的数字块表未包含 Sinhala Lith 数字 U+0DE6–U+0DEF；该类请求尚无安装版来源录制和行为测试，不能声称完整 BMP 数字覆盖。

主代理随后运行 `cargo test --offline -p horosa-service --lib --no-fail-fast -- --test-threads=1 --nocapture`，退出码 0，**109/109 通过、0 跳过，用时 146.97 秒**；其中包含历法参考结果、Python 别名和无效请求的服务路由测试。完整日志为 `.scratch/backend-technique-completion/service-full-current-2.log`。此结果不代替 `horosa-ephe` 全库测试，也不单独证明 Tauri 客户端或实际设备上的所有调用路径。
