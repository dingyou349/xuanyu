# 黄道释放原始服务接口

## 来源与可复录样本

`scripts/backend-zodiacal-release-record-oracle.py` 从参考工程 `Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c` 直接调用未修改的 Python `PredictSrv.zr`、`PerChart` 和 `zreleasing.compute`。脚本只替换 CherryPy 请求传输及 jsonpickle 的 JSON 编码，不起监听、不修改参考源码或 `.data/`。输出 `rust/horosa-contract/test-data/backend-zodiacal-release-original.json.gz`，记录参考源码和 Swiss 动态库 SHA-256。

2026-11-16 实际录制 42 个合成请求：涵盖全部十二起始星座、0–3 级终止深度、默认与空起始星座、上下越界、整数/浮点/布尔/无效类型、昼夜与南半球、恒星黄道、历史日期、公元前、半小时时区、对象筛选及缺参。默认白天样本的福点在 Gemini、夜间样本在 Leo；越界 `-1` 与 `4` 均回退到完整四级，`2.7` 原版可成功并停在第三级。自定义对象列表只保留日月时参考返回失败，不以合成结果代替。

其中一组精确坐标 `lat=39.9013, lon=-160.65445` 的原版福点为 Taurus 末度，而量化为 `39n54, 160w39` 后落 Gemini。另一个样本把恒星黄道放进嵌套 `options`：原 Python 平铺入口忽略该对象，仍使用 Gemini；将黄道设置放在顶层才使用 Taurus。因此适配器保留十进制坐标精度，不把嵌套工作台选项误当作平铺请求。

```powershell
python -B scripts/backend-zodiacal-release-record-oracle.py
```

Python 核心 `astropy/astrostudy/zreleasing.py` SHA-256 `48a77dd1238da945045d0e7641042dabca2de261bf9fcffab9939dd86bb28cfd`；参考 `PredictSrv` SHA-256 `2a6e0ed8e07b0e8d00f2111f8ce38ff9126f878a3ff217d85bb67cc0702c2ccf`；`pyswisseph` 2.10.03 动态库 SHA-256 `b2b3277b7fb4b96b2ada7207b1362becbc9a4653903ba92878999558cce23b9e`。其他相关文件哈希保留在样本 `sourceSha256`。

## 变更与验证状态

现有 `zodiacalrelease` kind 的默认值保持原有兼容语义；新的 `zodiacal_release_api::calculate` 是供原 `/predict/zr` 风格输入使用的独立适配器。测试 `rust/horosa-contract/tests/zodiacal_release_api.rs` 比较完整来源释放树的键、数组、日期、截断标记与浮点值，源失败请求应明确失败；另核对默认福点会随出生盘变化。

实现前主代理串行运行 `cargo test --offline -p horosa-contract --test zodiacal_release_api -- --test-threads=1 --nocapture`：错误输入用例通过，完整树与福点默认值两项因骨架返回 `not implemented` 失败，退出码 1。增加三组坐标与嵌套参数样本后复录并重跑，4 项中 2 项失败：角分量化把 Taurus 误判为 Gemini，嵌套选项把 Gemini 误判为 Taurus；另 2 项通过，退出码 1，用时 9.26 秒。

适配修订后，主代理以同一命令复跑：**4 项通过、退出码 0，用时 5.51 秒**，42 个请求逐字段对照通过；严格字段、数组顺序及 1e-8 浮点容差保持不变。`/api/v1/predict/zr` 和 `predict/native` 的完整来源结果包含在服务路由 21 项通过的复跑中。Tauri 通用入口已接入共享分发，相关 native wrapper 套件 8 项通过；该套件没有单独以 ZR 样本验证真实桌面窗口或安装包。录制内容覆盖上述有限样本，不保证每一个经纬度、日历边界、星历文件和用户自定义参数组合。
