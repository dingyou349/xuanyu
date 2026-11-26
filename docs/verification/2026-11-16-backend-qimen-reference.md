# 奇门平面接口对照

`horosa_contract::qimen_reference_api::calculate` 接收 Python `/qimen/pan` 的平面请求，返回参考 `Result` 内容；异常返回 `qimen calculation failed`，由入口包装为 HTTP 200、`ResultCode: -1`。年月日时分分别默认 0、1、1、0、0，年份 0 和不存在的民用日期会失败。计算使用平面时钟字段，`date / time / realSunTime / jiedelta` 只作为显示数据原样回传，位置和嵌套 `options` 不参与此参考接口。模式、定局和飞盘字段按 `webqimensrv.py` 处理，`after23NewDay` 与 `lateZiHourUseNextDay` 独立默认开启。适配调用现有 `horosa_qimen::qimen_core_contract::calculate`，直用钟表时间；其内层日历即使在此模式也要求经纬度，因此固定传入东经 120 度、纬度 0 度以满足内部接口，这些值不参与时间修正也不出现在结果中。不把仅有部分功能的 `dunjia` 盘冒充完整回包。

`scripts/backend-qimen-reference-record.py` 对已运行的参考 Python 服务发送 44 组合成只读请求，将完整原始 JSON 响应记录到 `rust/horosa-contract/test-data/backend-qimen-reference-original.json.gz`。来源为参考工作区 `Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c` 的 `astropy/websrv/webqimensrv.py`、`horosa_engine_common.py`、`astrostudy/civil_calendar.py` 和 `vendor/kinqimen/{kinqimen,jieqi,config}.py`；源及运行时文件 SHA-256 记录在金标中。此次参考运行时的上述六个文件与工作区按 CRLF/LF 归一后相同。可通过 `HOROSA_REFERENCE_ROOT`、`HOROSA_REFERENCE_PYTHON` 和 `HOROSA_REFERENCE_RUNTIME_ROOT` 指定另一参考版本及其运行源。

44 组覆盖 5 种模式、转盘/飞盘、4 种定局、晚子两个开关组合及非零值、交节分钟、儒略闰日、公元前日期、平面显示字段和忽略的嵌套选项，以及缺年份、非法日期、改历缺口、时分越界、非法定局；其中 35 个成功、9 个参考错误。测试递归比较成功回包的全部字段、类型、数组顺序和字符串；JSON 对象的键序不作语义要求。错误完整比较参考文本。

主代理在实现前运行 `cargo test --offline -p horosa-contract --test qimen_reference_api -- --nocapture`，两项按预期因未实现失败。实现后主代理串行运行 `cargo test --offline -p horosa-contract --test qimen_reference_api -- --test-threads=1 --nocapture`，退出码 0，9/9 测试通过，44 组完整参考回包及错误对照全部通过，耗时 8.55 秒。参考录制实际退出码 0，适配文件 `rustfmt` 解析通过，录制脚本 Python 语法检查通过。HTTP、RPC、Tauri 入口验证由主代理继续执行；未覆盖所有历史年代、极端类型或工作区全量测试。

## 2026-11-22 奇门工作台复核

- Python `/qimen/pan` 新增 7 组原始回包，覆盖全角日期、时分、局法编号、两项日界开关、混合数字字符，以及不合法的上标数字和下划线。Rust 契约通过全部 51 组。用同一次构建的服务在回环端口 `18196` 启动实测，`/api/v1/qimen/pan`、`/api/v1/reference/python/qimen/pan`、`/api/v1/predict/native` 均完整匹配，共 153 个真实 HTTP 响应。
- 星阙 `DunJiaMain.js` 在调用 `calcDunJia` 或 `/qimen/pan` 之前都读取 `/nongli/time`。玄语复用本地历法接口。纽约样例 `1988-12-03 20:15:00 -05:00` 在参考端和本地历法服务均得到真太阳时 `20:28:49`，东八区样例 `2003-11-28 16:30:00`、东经 `121.25°` 得到 `16:47:12`。直接时间模式分别按 `20:15:00` 和 `16:30:00` 起局。离线回退复用现有时区与均时差计算。
- 九宫和八宫克应、吉凶格、用神专题读取同一份排盘结果。共享判读卡用于奇门和六爻，移动端的参数与判读沿用 `ResponsiveWorkbench`。宫位方位、盘面字号和标注语义由奇门维护。
- 内置浏览器逐一切换年、月、日、时、刻、金函六种盘家，并复核飞盘、报数 `1234` 对应坎一宫、八宫跳转和关闭后的焦点。桌面 `1440×900` 和手机 `390×844` 检查宣纸、素白、墨夜，另用 `320px` 窗口检查盘内放大滚动。测试覆盖奇门原版快照与导出、六爻复用组件、共享工作台和 Chromium 抽屉。本次验证覆盖 Web 和 Rust 路由。
