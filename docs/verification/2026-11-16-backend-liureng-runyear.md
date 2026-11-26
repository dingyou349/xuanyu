# 六壬行年后端对照

`horosa_cnyibu::liureng_runyear::compute` 按原版控制器生成出生及占测年柱，并复刻 `LiuRengHelper.runYear` 的行年与年龄。出生或占测日期在立春前时，年龄以与年柱干支最接近的 60 年周期定位；周期距离相同时取较早年份。两端公历年份有效、干支是合法甲子且相减非负时使用绝对年龄，否则保留原版的 60 年周期年龄。

控制器要求 `date`、`time`、`zone`、`lat`、`lon`；占测年干支接受前后文字，并按原版取第一个相邻的天干地支，包括不属于六十甲子的组合。缺少有效占测年干支时可由占测日期计算；公元前日期、占测纪元、时间算法和晚子选项均按参考控制器处理。响应为 `age`、`ageCycle` 和 `year`。

## 参考来源

`scripts/backend-liureng-runyear-record-oracle.mjs` 向已运行的 Java `/liureng/runyear` 发送 47 组合成请求，保存完整解码回包至 `rust/horosa-cnyibu/test-data/backend-liureng-runyear-original.json`。覆盖立春前后、60 年与 120 年以上、公元前与跨纪元、干支前后文字及非法组合、参数缺失、性别、出生和占测时区及时间开关。夹具记录参考源码的 SHA-256 和运行中的 `astrostudycn-1.0.0.jar` SHA-256：`412902d0a20cbe57da4916845b4c78c8c2dc9c888447a1905f73959cf0e8b986`。该 jar 与源码来自同一参考环境，但本轮未独立证明其构建产物与源码逐文件对应。

复录须先准备参考 Java 服务，设置可选的 `HOROSA_REFERENCE_ROOT`、`HOROSA_REFERENCE_JAVA` 和 `HOROSA_REFERENCE_JAVA_ARTIFACT`，再执行：

```powershell
node scripts/backend-liureng-runyear-record-oracle.mjs
```

## 验证

- RED：主代理修改前执行 `cargo test -p horosa-cnyibu --test backend_liureng_runyear -- --nocapture`，退出码 1；47 个参考案例中记录到 23 个输出或错误差异，包括带文干支、立春年龄、公元前及缺失必填项。
- GREEN：主代理在修复后执行相同专项，退出码 0，1 项测试通过，完整比较 47 组参考回包，耗时 0.60 秒。
- 主代理另执行 `cargo test -p horosa-cnyibu --lib`，退出码 0，31 项单元测试通过，耗时 17.29 秒；其中包含最近周期等距和首个干支组合的边界。
- 以上样本不穷举所有历法与输入。服务 HTTP、Tauri 入口及现有服务测试的必填参数更新由主代理处理，尚不包含在本专项验证中。
