# 国老宿度底盘现版源码核对

原能力测试 `guolao_full_chart_uses_source_mansion_coordinates_and_sunrise` 保留 `guolao-chart-input-v3132.json` 的 36 个请求，涵盖上海和悉尼两个出生时刻、九种宿度制及两种日出口径。旧资料来自 v3.13.2（`af88b0de95796e3b3024ca9f7709bd5312a96f7e`），SHA-256 为 `87991b84e481ed5c7e322f6dee1f8df756dd401b104ec07abc014c87d4b61fa9`。旧资料仍保留，不覆盖或重新生成。

主代理串行执行 `python -B -X utf8 scripts/audit/record-guolao-chart-current-source.py --output rust/horosa-contract/test-data/backend-guolao-chart-current-source.json.gz`，退出码 0；日志 `.scratch/backend-technique-completion/guolao-current-source.log` 显示 36/36 源计算成功。录制器从旧资料读取原始请求，按旧生成器同一顺序调用 `astroextra.base_params`、`PerChart`、`getChartObj` 和日出方法，保存完整现版 Python 盘面及旧测试使用的字段投影。源文件 SHA-256 为 `768f9723b9fa00f4a31552aae3383637642c360f591d96664a3357ab663f9f3c`；来源 Git HEAD `1f86099610876ae7a4ba6d8c36840a483d57c916`，参考目录被 Git 跟踪的文件无本地修改，Swiss Ephemeris 为 2.10.03。录制器还记录了源码、星历文件和运行环境哈希。本证据是 Python `PerChart`，不代表 Java 控制器和 BFF 回包。

36 个原始请求、标识及投影与完整源盘逐项核对一致。旧资料与现版相比，22 个盘面共 44 个对象入宿不同，涉及上升、天底、天顶、下降、紫气及福点；模式 4 的四个盘面太阳赤经变化最大约 0.004326°。显示仪制、日出、太阳黄经、28 宿坐标和斗柄环没有变化。首例 `2024/06/21-0-center` 的现版上升赤经为 88.7583616922°、入参宿；旧资料为毕宿。参考 `sweHouses` 在两版本之间改用本日真黄赤交角转换四轴赤经，模式 0 按赤经与星界择宿；这是差异的源码依据。

现有测试通过 `tests/support/guolao_current_source.rs` 对旧资料做受控适配：验证新旧文件 SHA-256、源码版本、每个原始请求和对象身份，逐项核对明确列出的旧值与现版源值，仅替换已证实变化。所有原有比较方式与容差保留；模式 4 的对象入宿仍遵循原测试范围，不据 Python 结果扩展为 Java 控制器断言。离线回放核对了 36 组请求、22 类对象变化各两例、4 个太阳赤经变化及其余不变字段；该回放不是 Rust 测试。

主代理此前完整运行中该测试文件为 **3 通过、1 失败**，失败发生在现版适配之前。适配后实际运行 `cargo test --offline -p horosa-contract --test guolao_v3132 --test geomancy_real_v3132 --no-fail-fast -- --nocapture --test-threads=1`，退出 0；`guolao_v3132` **4/4 通过**，耗时 42.12 秒。日志为 `.scratch/backend-technique-completion/guolao-geomancy-current-green.log`。此结果覆盖该能力套件，不替代全契约或实际 HTTP 验收。

## Fast 1 来源矩阵与精确算式复核

新增 `backend-guolao-chart-fast-source.json.gz`（SHA-256 `1610a4555135cce9aed6db46a6950b3fb552d1b505573321f30037c540be40a8`），由相同录制器用 `--fastpath 1` 独立执行原 36 条请求；36/36 成功，源码、已导入模块、157 份星历资源与 Swiss 模块哈希均与上述来源一致。该来源仍为直接 Python，不冒充 Java 最终回包。

现有能力套件新增精确比较四个完整子树 fixedStarSu28、su28Virtual、beidou、beiji。真实 RED 依次揭示模式 6 先乘后除与源先算比例的差异、模式 7 预先舍入累计宿度与源逐项累加的差异，以及模式 8 偏移取模顺序。产品现遵循源运算步骤。原四项测试及容差未改，新完整来源矩阵覆盖九种模式各四条。最后 `guolao_v3132` 5/5 通过，退出 0，日志 `.scratch/backend-technique-completion/guolao-mode8-final-focused.log`；中途失败日志按原样保留。源码算式的局部纯计算另核对模式 7 全 28 个边界与来源实录精确相等。
