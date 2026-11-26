# 德国中点盘：恒星黄道虚星对照

当前参考源码 `astropy/astrostudy/germany/chart_objects.py` 让虚星取数使用本盘的黄道标志及岁差模式。旧实现无条件以回归黄道取虚星，导致恒星盘中的虚星与本盘行星处于不同零点，进而影响虚星中点和相位。赤经、赤纬取数不带恒星黄道标志：参考 `flatlib/ephem/swe.py::equatorialFlags` 明确使用真实赤道坐标。

## 独立来源和范围

`scripts/backend-germany-sidereal-record-oracle.py` 直接执行参考工程的 `GermanyAstroSrv.midpoint`、`PerChart`、Germany 中点和 flatlib/Swiss 计算，仅用进程内替身处理 CherryPy 传输及 JSON 编码；不启动监听、不修改参考代码或用户数据。脚本写新夹具 `rust/horosa-contract/test-data/backend-germany-sidereal-original.json`，拒绝覆盖已有文件，并保存参考源码、Swiss 模块及三份历史输入夹具的 SHA-256。

样本包括同一时空的回归黄道、Lahiri、Raman 和自定义岁差四种盘，各保留八颗虚星完整数值；回归与自定义两组同时保留全部中点和相位。另按旧金标全部 28 个原请求录制当前完整响应；旧坐标四盘保留完整中点和接触，并用 `sidereal_decl` 同输入另录赤经；旧选项四盘保留当前完整响应。

历史 `rust/server-rs/tests/goldens/germany.json.gz`、`germany-coordinates-v313.json` 和 `germany-options-v313.json` 均未修改。41 组当前来源夹具录制成功，SHA-256 `ec3f036004b4024800ff02fe4746b0521b54b9120a5a62e4adebe476f12b8290`。同输入比较显示：旧 28 盘的赤纬结果全部变化；中点、相位、虚星和宫框结果恰好仅两张恒星盘变化。四个旧坐标盘均有变化，赤纬中点由 276 项变为 275 项，参考端排除了南北交对点。三个启用赤纬的旧选项盘触点也已变化，其中 `cosmo_wide_ra` 的接触数从 116 变为 104。下一步保留 26 张回归盘这些未变字段的旧金标断言，并用同输入当前来源验证完整结果；不以本地输出覆盖历史夹具。

实现使用本盘选定岁差创建 Swiss 会话，虚星黄经使用恒星黄道标志，赤经和赤纬保持真实赤道口径。坐标中点优先读取各点已计算的赤经和赤纬，缺少时才用真黄赤交角换算；赤纬中点排除参考端的三个对点组合。本项未改变六大宫框的起宫算法。戴维森盘的恒星制口径需另行核查，不能由本报告推断其已完成。

## 验证状态

- 来源录制：主代理执行录制器，退出码 0，41 组完成；完整夹具及源码哈希已保存。
- 修复前 RED：`cargo test --offline -p horosa-contract --lib germany_current_reference -- --test-threads=1 --nocapture`，退出码 1，5 项失败、0 项通过。具体包括恒星虚星仍使用回归黄经、恒星中点偏移、赤道接触错误及赤纬中点数 276 对 275。
- 修复后：主代理已排队运行完整 Germany 专项；尚未得到结果，不能据此报告修复已经通过。
