# 七政天星择日盘面、食相与方位搜索

## 来源与范围

对照参考端 `astropy/websrv/webqizhengelectionsrv.py` 的 `pan`、`eclipses`、`azimuthsearch`；该文件 SHA-256 为 `04ee00798c443dbe39b1f0b86cc6282fb9bc66cd07b0739e9167e52c0df4b9e6`。实际界面请求见参考端 `astrostudyui/src/components/guolao/GuoLaoChartMain.js` 与 `GuoLaoElectionTable.js`。

`horosa-qizheng/src/qizheng_election_state.rs` 提供 `pan(&Value)`、`eclipses(&Value)`、`azimuth_search(&Value)`，均返回原版 `Result` 内容；HTTP 和 Tauri 外层负责信封与路由。星历使用 `horosa-ephe` 的真实 Swiss 会话；宫位与均时差使用原 Swiss 接口并保持同一会话锁。参考端的七政、罗计与月孛共十个本体按原顺序返回，紫炁及天海冥由界面以 `extraBodies` 传入；错误附加星体的索引记录在 `skippedExtraBodies`。十一套宫制、静盘、四种立命、极区出没回退、28 宿距星、真太阳时、时区及恒星制回加均有对应实现。核心日期和坐标等无效时返回错误；负搜索范围拒绝，避免将无效请求当成有效空结果。

食相搜索按原版最多 24 条，方位搜索按原版五分钟扫描、二分及最多 20 条。原版方位差在 ±180° 跳变也可能被计入命中，例如目标 0° 会返回约 180° 的结果；本次保持这一已录制的兼容行为，调用方应依据返回 `azimuth` 判断。

## 参考记录与测试

`scripts/generate-backend-qizheng-state-oracle.py` 从未修改的参考 Python AST 执行实际方法，仅替换 HTTP 请求、响应编码与装饰器；使用 pyswisseph 2.10.03 和仓库打包星历。金标 `rust/horosa-qizheng/test-data/backend-qizheng-state-original-oracle.json` 内记录参考文件、flatlib 和星历/恒星目录的哈希。Python 只用于参考录制，运行时没有 Python 代理。

`rust/horosa-qizheng/tests/backend-qizheng-state.rs` 对照盘面、日月食、方位搜索、ping 与无效输入。49 组原版记录涵盖中西时区、真交点与真月孛、静盘、自定义立命、附加星体、极区、公元前、日月食、20 条及 24 条上限；赤道春分前后专门区分 30 天上限与 20 条结果上限。新增时间类型覆盖数值小时、布尔值、空值、带符号列表、溢出时分和无效对象；其中 4 组记录参考服务错误。数值对照对时间使用 1e-7 日、其他数值 2e-5 的容差，日期、时刻与响应结构精确对照。

```powershell
$env:CARGO_INCREMENTAL='0'
cargo test -p horosa-qizheng --test backend-qizheng-state -- --nocapture
```

主代理在 49 组测试上先执行 RED：盘面数值 6.5 小时被错算为正午，方位搜索也从错误时间开始，5 项中 2 项失败。修正时间解析后，主代理执行 `cargo test --offline -p horosa-qizheng`，退出码 0；49 组参考记录所在的 5 项测试全部通过，用时 0.75 秒，crate 的 44 项单元测试也全部通过。

## 待集成与边界

主代理负责在 `horosa-qizheng/src/lib.rs` 导出模块，并在 HTTP 与 Tauri 注册三个入口，再运行入口级验证。此报告仅覆盖指定的盘面与搜索内核；分钟扫描、全部其他技法及其服务测试不在本模块范围。日期/时区与 Swiss 数据缺失的所有异常组合尚未穷举。

## 最终原生复跑

模块已经导出；HTTP/Tauri 接入另批验证。
