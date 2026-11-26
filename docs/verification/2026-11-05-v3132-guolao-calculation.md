# 星阙 3.13.2 七政命度计算核验

参考源码：`v3.13.2`，提交 `af88b0de95796e3b3024ca9f7709bd5312a96f7e`。本记录只覆盖完整占星 `/chart` 计算链，不代表独立七政页面已接通。

## 实现范围

- 按所选仪制和太阳位置计算日出安命、固定卯时安命、自定十二地支命宫；以瑞士星历按上游 23.44° 转换黄经与赤经。
- 日出安命使用实际日出时刻；出生时间依 `nongliTimeAlg` 选择真太阳时、直接时间或平太阳时。郑氏恒星模式按上游选择原始钟表时间。计算必要输入缺失时返回明确错误，上游某些缺失输入会退回默认命度，本项目不静默生成替代值。
- 完整盘按所选宿度制计算星宿、斗柄环和仪制；郑氏恒星模式支持默认历元及显式岁差选项，并在命度计算后执行上游控制器的赤经宿度复核和回显。

## 证据

- `guolao-life-v3132.json` 为实际上游 Java `BaZi` 方法生成的 40 个合成输入，包含两种仪制、十二自定地支、日出与固定卯时、换日和边界；对比生成对象各字段与排序。
- `guolao-chart-input-v3132.json` 由实际上游 Python `PerChart` 生成：两个地点、九种宿度制和两种日出口径共 36 例，核对太阳、28 宿、显示仪制、日出与斗柄星座环；其中非模式 4 的 32 例还逐星核对入宿。模式 4 的最终宿界和代表性星曜/命度入宿以 Java 控制器结果为准。
- `guolao-full-life-v3132.json` 将实际 Python 底盘输入上游 Java `OnlyFourColumns` 真实构造函数、`BaZi` 命度方法及 `ChartController` 的郑氏后处理；13 例涵盖上海日出边界、悉尼换日、三种时间基准、固定卯时、自定命宫、郑氏跨宿和显式 Lahiri。另有一例仅使用真实 Java 控制器核验公元前日期、宿界和回绕；不将其称为完整公元前 Java 排盘。生成器校验上游源码版本，并独立核对本地 cotrans 辅助服务与 Swiss Ephemeris。
- `cargo test -p horosa-contract --lib guolao_`：4 项通过，包括 40 个 Java 合成案例、缺失输入和公元前控制器。
- `cargo test -p horosa-contract --test guolao_v3132`：4 项通过，包括上述 36 个底盘及 13 个完整 Java/Python 案例、模式类型转换与日出/时间算法边界。
- `cargo test -p horosa-service --lib pc_chart_preserves_life_mode_and_zheng_mansion_settings`：网页 HTTP 路由的 2 个代表性请求通过。常规集成测试构建时，运行中的服务进程占用 `target/debug/horosa-service.exe`；库内测试通过同一个 Axum 路由验证，未停止服务。
- `cargo test -p horosa --lib pc_guolao_life_v3132_passes_selected_settings_to_full_chart`：Tauri 命令的 2 个代表性请求通过；这是命令级测试，不是窗口交互测试。
- `cargo test -p kinperchart --test chart_obj_keys`：15 项通过，1 项原有精度案例忽略；其中两项南半球测试属于工作区已有未提交改动，未收入本批。
- 既有 `release_v312_bce_astrology`、`release_v312_western_civil` 各 1 项通过，覆盖默认历史占星路径。运行环境为主工作区，包含既有未提交改动；并非干净检出的独立构建。

## 尚未完成

独立 `qizhengkin` 页面仍使用另一套本命契约，不能将此完整占星计算层的通过结果视为页面命度、十二宫、限运或 AI 快照已经同步。真实 Tauri/GPU 交互也不在上述数据级验证范围。
