# 天文馆原生状态接口对照记录

`horosa_western::planetarium_state::compute(&Value) -> Result<Value, String>` 实现参考 Python 的 `/planetarium/state` 状态计算。返回 `observer`、`bodies`、`stars`、`overlays`、`traditions`、`sky` 和 `meta`；升落中天与轨迹只在请求开启时追加 `events`、`trails` 和 `trailMeta`。Java `PlanetariumController.state` 要求 `date`、`time`、`zone`、`lat`、`lon`，并把这些输入转交参考 Python；服务和 Tauri 的入口接线由主代理负责。

计算复用 Rust 的 Swiss 星历、原版盘面、二十八宿和传统恒星模块。恒星目录直接嵌入现有 `web/public/data/planetarium/bsc5-horosa.json`，该文件与参考 BSC5 完全相同，SHA-256 为 `48cedb70da6520d585b51e4d32d007c8abf810dbb40a66899ea52f2cea7a7f4f`；参考筛选后包含 8,404 条。数据来源许可随仓库保存于 `web/public/data/planetarium/bsc5-LICENSE.txt`，独立服务和桌面安装包均需携带该版权及许可文本。参考与本仓的 `fixstars.cat` 在统一换行后逐字一致，另使用现有 Swiss `sefstars.txt` 和 `.se1` 星历资源。

默认星表坐标保留 J2000，先按当日岁差换算，再以 Swiss 计算地平坐标；二十八宿距星和北斗按请求时刻真实计算，胃宿和鬼宿附带对应的 BSC5 真实星点。接口按参考服务强制回归黄道、真实距星宿界；不继承输入的恒星黄道或其他宿度制。星体按黄经排序，七政四余是同一结果的子集；太阳视高度决定天色与可见性，月相按日月黄经计算。

默认保留星表、叠加层和传统层；`starLimit=0` 关闭目录，`includeOverlays=false` 和 `includeTraditions=false` 分别关闭对应层。`includeRiseSet`/`riseSet` 与 `includeTrails`/`trails` 默认关闭，开启后计算日月及八颗行星，不给数学交点伪造升落。轨迹窗口和步长按参考端限制，极区不可升落时对应事件为 `null`。天体的升落事件也会进入七政子集；Java 控制器只转发其参数白名单，Python 直连接口的额外轨迹参数不应误认为已经由 Java 控制器转发。

## 参考来源与复现

`scripts/backend-planetarium-state-record-oracle.py` 使用 Python 3.11 与真实 pyswisseph 2.10.03，直接执行未修改的参考 `webplanetariumsrv.PlanetariumSrv.state`；只替换 CherryPy 请求、装饰器和跨域框架。参考方法、PerChart、民用历、完整 BSC5、固定星表以及现代/公元前 Swiss 数据的 SHA-256 均保存在 `rust/horosa-western/test-data/backend-planetarium-state-original-oracle.json`。录制命令：

```powershell
py -3.11 scripts/backend-planetarium-state-record-oracle.py --reference-root <参考工程根目录>
cargo test -p horosa-western --test planetarium_state_oracle -- --test-threads=1
```

金标保留完整返回内容，默认请求包含全部 8,404 颗目录星与 67 颗传统恒星，不以浏览器资源截断作为服务端证据。逐字段对照忽略运行时间的实际数值但校验其非负；浮点绝对误差上限为 `2e-7`，其余结构、字段、顺序、字符串、布尔值及空值均需一致。

## 结果和范围

主代理实际运行的首轮绿色验证为 `cargo test -p horosa-western --test planetarium_state_oracle -- --test-threads=1`，退出码 0、2 项测试通过，11 组完整参考状态逐字段匹配，测试耗时 2.33 秒。覆盖默认全目录、轻量层、升落与轨迹门控、极昼极夜、公元前、回归黄道与真实距星强制规则、真交点、南盘、对象子集和不同宫制。

随后静态复审发现字符串及非法类型的 `objlists`、非法 `ad` 等输入边界，补录至 12 组完整状态和 3 组错误回包。主代理实际执行扩展测试的 RED（退出码 1）：字符串列表错返 12 个星体，非法列表及纪年错返成功；现已调整实现，最终绿色复测尚待执行。扩展金标 SHA-256 为 `0e9e7fed95062fffdf33e50750eaa34cee094e3b200d74b4b07b74d9eef42c7d`。该模块测试本身不证明 HTTP/Tauri 可达性、安装包资源许可或浏览器渲染；这些属于共享入口和交付验证。`meta.timingMs.total` 为实际运行耗时，不是固定参考值。
