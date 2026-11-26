# 小限、太阳弧和行星弧参数协议对照

当前 Python `PredictSrv` 的 `profection`、`solararc`、`planetaryarc` 分别使用 `predictive_reference_api::calculate`。Java `PredictiveController` 暴露小限和太阳弧，使用 `calculate_java` 和与 PD、ZR 共用的 Java 参数投影。原有工作台兼容入口保持独立；HTTP、Tauri 和 Web 的路由验证不由本记录代替。

`scripts/backend-predictive-python-record-oracle.py` 独立调用当前 Python 服务与星历，记录 19 例完整响应，覆盖三个方法的按目标日期和年度数组、闰日、历史日期、交点与 GPS 错误。`scripts/backend-predictive-python-boundaries-record-oracle.py` 另录 27 例，覆盖三种方法的 AD 布尔、数值、小数字符串、空值以及恒星黄道的数值和文本。原有夹具未被替换。

`scripts/backend-predictive-java-record-oracle.mjs` 与 `scripts/backend-predictive-java-zone-record-oracle.mjs` 分别向已运行的 Java 参考服务录制 25 例和 8 例完整响应。参考服务的运行 JAR、Python 引擎与源码工作树是否属于同一构建尚未证实，夹具记录 `sourceBuildVerified=false`，并保存源码和 JAR 摘要。上述来源录制覆盖缺失、空值和空字符串的日期、仅日期、完整日期、参数转换、无效 GPS、纪元、恒星制和目标时区。其有限样本不代表全部选项或所有历史日期。

这组 Java 服务实测中，缺失、null 或空 `datetime` 的六个请求均返回错误；底层 Python 的年度数组无法作为 Java helper 所期望的对象解码。直接 Python 路由保留年度数组。8 例目标时区实测显示，小限将 `0` 或 `false` 视为 UTC，而太阳弧对这两个值回退出生时区。原版 Python 的 AD 和黄道转换也独立保留，不能统一按 Java 字符串转换。

主代理执行 `cargo test --offline -p horosa-contract --test predictive_reference_api --test calendar_reference_api --test cetian_reference_api --test modern_relative_api --no-fail-fast -- --test-threads=1 --nocapture` 的四个目标均退出成功；其中小限／弧协议 **7 项通过**，涵盖上述 19、27、25、8 例及完整数值和响应结构比较，耗时 22.91 秒。该结果验证契约层；服务的 PD／TD／ZR 扩展协议测试及实际部署仍需独立核对。
