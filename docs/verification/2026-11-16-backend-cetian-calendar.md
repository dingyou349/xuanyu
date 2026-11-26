# 策天农历与历史日期对照

## 来源

参考工程为 `Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c`。录制脚本执行未修改的 `astrostudy/cetian_ziwei.py::compute_cetian_ziwei_chart` 和 `websrv/webcetiansrv.py::CeTianSrv.pan`；仅将 CherryPy、jsonpickle 传输和 Streamlit 缓存换成进程内桩。金标保存参考文件、Swiss、sxtwl 和转换字典摘要。参考计算每次设置空星历路径，在本机实测日月选中 Moshier；源码正文及复录用例如下：

- `scripts/backend-cetian-classic-record-oracle.py`：44 组公历完整盘面、正文与选项，包括 2006、2020、2023 闰月、新月跨分、春节 UTC 年界、时区、晚子、顺逆布及原版忽略的 `timeAlg`。
- `scripts/backend-cetian-classic-historical-record-oracle.py`：31 组历史日期盘面及原版错误，包括公元前、公元 1 年、儒略闰日、1582 年改革和 Moshier 范围外。
- `scripts/backend-cetian-sxtwl-historical-record-oracle.py`：45 组修正农历完整盘面及原版错误；成功例还逐项对照同一次输入的原版 sxtwl getter，包括书法移语与流年、原法、两种排列、历史日期及无效月号边界。

经典旧法按源春节表和朔望月逐月计数，故意保留旧法的闰月偏移，而不是将修正历法回显为 classic。例如 2023-04-05，源旧法是三月十五，源 sxtwl 是闰二月十五。策天原版不消费 `timeAlg`，没有因经度自行调整出生钟表时间。

## 修正农历数据与边界

正年 1–3003 的源 sxtwl 数据由 `scripts/backend-cetian-sxtwl-record-domain.py` 录制，输出记录在 `rust/horosa-cnyibu/resources/backend-cetian-sxtwl-positive-domain.{bin,json}`。脚本检查每个有效民用日期的 `fromSolar` 与逐日游标一致，1,096,824 天压缩为 37,153 条连续月段；另在独立 Python 进程将各段逐日解码并与源 getter 再对拍，全部一致。二进制 SHA-256 为 `2ad2bd57fa211e6a5a3f4275e5adface5e7dd88a4108f0633c41da81875924b5`。1900–2050 的既有公历输入继续使用已对拍的 lunar-javascript 移植，其他正年使用源检查点。

只读重验该资源可运行：

```powershell
python -X utf8 scripts/backend-cetian-sxtwl-record-domain.py --verify-only --output rust/horosa-cnyibu/resources/backend-cetian-sxtwl-positive-domain.bin
```

公元前复用 `horosa-bazi` 既有的 sxtwl 原始天文年检查点。对天文年 -2999..-721 和 -100..0 共 869,295 天逐日复核，对 -720..-101 按独立进程抽查 164 个月、4,984 天；前者发现天文年 -722-12-28..31 的原表月中跨年记录与源 getter 不一致，四天在独立进程重验，策天专用查询按源值处理。天文年 0 表示历史纪年公元前 1 年；年干支使用天文年，显示使用历史年。旧 kin 查询接口维持原有契约。

原版 sxtwl 对公元 0023-12-02..30 及 0239-12-13..0240-01-11 共 59 天返回月号 136；参考 `pan` 随后因索引错误失败。本端在这些日子返回未取数，不构造成功盘。参考日期规则还禁止公元 0 年与 1582-10-05..14，允许儒略历闰日。太阳与旧法新月仍受原版 Moshier 的可计算区间约束，星历不可用时服务入口拒绝生成正文。

## 验证状态

2026-11-16 主代理在主工作区串行运行离线 Cargo，以下目标均返回 exit 0：

- `horosa-cnyibu --lib`：31 项通过，包含既有 568 组完整盘、273 组公历盘和无效输入回归。
- `horosa-cnyibu` 的 `backend_cetian_classic`、`backend_cetian_classic_historical`、`backend_cetian_sxtwl_historical`：依次为 1、1、2 项通过，分别对照 44、31、45 组来源结果；修正历法还检查天文年 0、四日源边界与旧 kin 接口行为。
- `horosa-cnyibu` 的 `backend_cetian_texts` 和 `cetian_ai_reference`：依次为 1 和 2 项通过。
- `horosa-contract` 的三个对应 `backend_cetian_*` 入口测试各 1 项通过，逐项比对参考盘及正文；`cetian_mount_reference` 3 项通过。

修正历法历史测试在实现前按预期因 1900–2050 年域限制失败。原版资料重验命令见上文；`git diff --check` 本批通过。共享历表的其他调用方回归由主代理继续执行，HTTP、Tauri 和全工作区门禁由主代理统一验证；不能把上述专项结果当作这些范围的通过。

## Tauri 正文旧样本的时区格式

工作区库测试中，`xianqin_v3132_routing_tests::cetian_mount_routes_reference_body_and_rejects_missing_birth` 以 1988-04-30 10:15、东八区、女、书法、流年 2026 的旧 v3132 样本比较完整正文失败。解码实际与旧期望后两者均为 510 行，唯一差异是时区行由 `UTC+8.0` 变为 `UTC+08:00`。失败发生在正文断言，因此那次运行中的后续缺少出生信息拒绝断言未执行。

对同一请求，直接运行参考工程未修改的 `CeTianSrv.pan`，仅替换 CherryPy/jsonpickle 传输及 Streamlit 缓存，所得 13,882 字符正文与该次 Tauri 实际输出逐字符相同；当前参考 `webcetiansrv.py:313` 调用 `horosa_engine_common.py:503` 的 `format_timezone_label`，以 `UTC±HH:MM` 显示。参考提交为 `55c75c5b088252fbd718afeffa6d5bcb59254a0c`；两个文件的 SHA-256 分别为 `980e209c201cd5ecf15134f872fcc3de671323cdee5a60d039b1c3a532918e2f` 和 `7544bd18e7915dc2535c57f078c895bd585e040f472f9fc8021d3237178acc3f`，与本批来源金标记录一致。此独立参考运行与当时的工作区库测试时间重叠；其结果是两份输出的精确比对，不表示工作区全量测试通过。

Tauri 路由测试保留原始 v3132 fixture，明确校验待适配的旧时区行仅出现一次，然后只替换该行并继续比较完整正文；缺少出生信息仍要求报错。该测试修改后的专项结果由主代理串行复测后记录，尚不能以旧失败或上述独立参考运行代替通过结论。

同一工作区库测试的服务内嵌路由套件中，直接分发和 HTTP 网关两项也读取该 fixture 第 0 例并在旧时区行断言失败；两处已采用相同的单行适配、继续比较完整正文，直接分发和 HTTP 均保留或增加缺少出生信息时的拒绝断言。修正后的服务专项仍由主代理串行复测，当前不能将其计为通过。
