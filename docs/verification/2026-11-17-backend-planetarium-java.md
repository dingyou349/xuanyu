# 天文馆 Java 控制器协议对照

Java `PlanetariumController.state` 与 Python `PlanetariumSrv.state` 并非同一个请求协议：前者要求 `date`、`time`、`zone`、`lat`、`lon` 非空，按 `TransData` 接受大小写别名，使用 `ConvertUtility` 转换和补齐数值、布尔值，在公元前纪年时给未带负号的日期加前缀，再只转发控制器列出的参数。特别是 `includeTrails` 可转发，而 Python 的 `trailDays`、`trailStep`、`trails`、`riseSet`、`objlists` 等不在 Java 白名单。Java 默认轨迹覆盖前后各 45 天；直接 Python 调用仍可自定窗口和对象列表。`compute_java` 实施该投影并调用现有 `compute`；后者保留 Python 入口的语义。

`includeOverlays`、`includeTraditions` 和 `southchart` 使用 Java 布尔转换及其各自默认值；`includeRiseSet`、`includeTrails`、`hsys`、`starLimit` 和 `ad` 使用 Java 整数转换。南半球样本验证 `southchart=true` 改变返回盘，字符串 `ON` 和未知值分别遵循转换及默认行为；`includeRiseSet="1.9"` 经过整数截断会启用，`"true"` 则回退到 0。补充样本还覆盖十六进制、低 32 位截断、大小写别名、`null` 与错误默认值。

## 独立参考资料

两个录制器均通过参考前端的公开签名协议，连接当时已经运行的 `127.0.0.1:9999`，不启动或更改服务；输出使用独占创建，保留完整输入、原始成功结果或错误回包，以及源码和运行时文件摘要。运行 Java 来自桌面版 bundle，源代码与已加载类的构建对应关系尚未证实，夹具保持 `sourceBuildVerified=false`。

- `backend-planetarium-state-java-candidate.json`：13 个完整成功状态与 6 个必填项错误，默认样本保留全部 8,404 颗星。首批元数据记录的是同 bundle 内的 `astrostudy-1.0.0.jar`，它不是控制器所在 jar；该摘要只能标识运行时依赖，不能当作控制器类指纹。
- `backend-planetarium-state-java-extra-candidate.json`：10 个额外完整状态，控制器类所在的 `astrostudycn-1.0.0.jar` 摘要为 `412902d0a20cbe57da4916845b4c78c8c2dc9c888447a1905f73959cf0e8b986`。录制时 9999 监听进程的 Java classpath 包含两个 jar；这仍不证明 jar 来自所列源码。

两次录制均实际退出 0，日志分别为 `.scratch/backend-technique-completion/planetarium-java-source.log` 和 `planetarium-java-extra-source.log`。需在运行中的参考服务及各自指定 jar 下复现：

```powershell
$env:HOROSA_PLANETARIUM_REFERENCE_JAR = '<运行中的 astrostudy-1.0.0.jar>'
node scripts/backend-planetarium-state-java-record-oracle.mjs
$env:HOROSA_PLANETARIUM_REFERENCE_JAR = '<运行中的 astrostudycn-1.0.0.jar>'
node scripts/backend-planetarium-state-java-extra-record-oracle.mjs
```

若目标文件已存在，需指定新的 `HOROSA_PLANETARIUM_REFERENCE_OUTPUT` / `HOROSA_PLANETARIUM_EXTRA_OUTPUT`，录制器不会覆盖现有证据。缺参时参考 Java 返回 HTTP 500，`ResultCode` 为 100001 至 100005；内核 `Result` 测试核对拒绝行为，服务或本机通道的具体错误信封应由入口测试另行验证。

## 验证记录

已在原 `planetarium_state_oracle` 能力套件中增加两项 Java 完整回包比较，数组、字段、顺序、值及数值均比较，容差 `2e-7`；只对非负运行耗时放宽具体数值。修复前，主代理实际执行 Western 两个专项，退出码 1：天文馆 4 项中 Python 2 项通过、Java 2 项失败；初次差异包括公元前日期前缀、未列入白名单的对象与轨迹参数、星表和布尔转换。另一个坐标专项 1 项失败属于并行处理的独立改动。

修复后主代理重新执行下列命令，退出码 0：天文馆 **4/4 通过**（5.66 秒），覆盖 29 组 Java 请求和原有 Python 样本；坐标专项 **5/5 通过**（0.02 秒）。日志 `.scratch/backend-technique-completion/western-raw-protocol-green.log` 包含编译器的 3 条未使用函数警告。

```powershell
& .scratch/backend-technique-completion/cargo-task.ps1 test --offline -p horosa-western --test calc_coordinates --test planetarium_state_oracle --no-fail-fast '--' --test-threads=1 --nocapture
```

该样本不是全部可能输入或全部星历域的证明，也不证明 HTTP/Tauri 路由、发布资源和浏览器展示。大小写不同但同时重复且冲突的键、极端错误输入与运行时 jar 的源码构建身份尚未穷尽。
