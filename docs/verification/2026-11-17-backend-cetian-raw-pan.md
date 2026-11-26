# 策天原始 pan 接口对照

## 范围和来源

参考实现为 `astropy/websrv/webcetiansrv.py::CeTianSrv.pan`。原接口返回完整盘面，包括盘、移语、规则、典籍、能力说明、展示段落及快照；原有 `cetian_mount::compute` 是面向 AI 正文的独立契约。新增 `cetian_reference_api::calculate` 保留后者的行为，复用其排盘和正文结果，并按原入口的日期、时区、坐标、性别、选项和默认值构造原始回包。它只输出参考 `CetianChart` 数据类字段，不把原生内部完整性标记混入源盘。

`scripts/backend-cetian-pan-record-oracle.py` 使用真实参考 Python 计算，仅替换 CherryPy/jsonpickle 传输及 Streamlit 缓存；不覆盖已有夹具。源 `webcetiansrv.py` SHA-256 为 `980e209c201cd5ecf15134f872fcc3de671323cdee5a60d039b1c3a532918e2f`，农历及其它来源文件和依赖的哈希保存在夹具元数据中。20 组独立合成请求的完整响应保存于 `rust/horosa-contract/test-data/backend-cetian-pan-original.json.gz`，SHA-256 为 `262987d0db26979b6aa0dfc0374592f24c2d6fb23d8556dcf6ac7a73ed834f11`；录制进程退出码为 0。

样例覆盖原法与书法、两种农历口径、顺逆安星、书法流派和显示开关、坐标别名、零坐标、缺省坐标/性别、分字段时间、儒略历和公元前、改历缺口及无效日期。参考结果为 15 个成功和 5 个错误。零经纬度在参考入口有效；原生盘适配层以字符串传递零值，AI 挂载的严格检查未改变。

## 验证与边界

在 2026-11-17 的合同层组合运行中，`cetian_reference_api` 测试 **1/1 通过**（0.50 秒）：逐字段核对 15 个完整成功盘的键、嵌套结构、数组顺序及数值，并确认 5 个原版失败请求也返回错误。儒略日允许小于 `1e-7` 日的数值差；错误文本本身不作等值断言。运行命令为 `cargo test --offline -p horosa-contract --test calendar_reference_api --test modern_relative_api --test predictive_reference_api --test cetian_reference_api --no-fail-fast -- --test-threads=1 --nocapture`。该组合运行的其他日历和预测用例失败，不能将整条命令记为通过。

这 20 例不能证明全部日期和请求形态。适配层仍受原生内核的时区、历年和星历可用范围限制；对非有限数值返回错误。书法缺失或无效流年时按运行主机本地年份处理，当前金标都明确给出流年，该默认路径尚未由独立参考录制覆盖。服务、Tauri 和 Web 入口的接线与端到端验证另行进行。
