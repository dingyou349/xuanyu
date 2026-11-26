# 端点级金标（D5a）— 2026-10-23

> 任务 task-49。动机：kind 级金标（1,168 例）只覆盖 `/api/v1/charts/calculate` 一条入口，而 BFF 还有大量「转发到 core 但路径/参数映射自成一派」的端点，任何一处映射回归都不会被现有金标发现。本文给出 17 条端点/方法的可达性探测、3 份端点金标的样本设计、体积与确定性证据，以及落地建议。
> 纪律：只读；未改 backend/ / rust/ / scripts/ 下已有文件；未 git add / git commit。产物：rust/server-rs/tests/endpoints/（新目录）+ .artifacts/d5a/。

## §0 一句话结论

17 条端点/方法全部可录：`/predict/pd`、`/predict/native`（11 个 method）、`/pc/operations`（39 个 op）共录 **115 例**，两轮逐字节一致、全体 deterministic，产物 **2.74 MiB**（单文件最大 1.27 MiB，远低于 2 MiB / 8 MiB 上限）。**过程中最重要的发现不是金标本身，而是首轮 6 条端点恒返 400 —— 根因是运行中的 API jar 落后源码 4 天**（详见 §6），这直接说明「端点金标必须连同构建新鲜度一起校验」。

## §1 端点可达性探测表（b01 = 1990-01-01 12:00:00 +08:00，39.9N/116.4E male）

| # | 端点 / method | 状态 | 响应大小 | 连跑两次 sha256 | 判定 |
|---|---|---|---|---|---|
| 1 | POST /api/v1/predict/pd（pd={}） | 200 | 50,842 B | 相同（be57cc5a…） | INCLUDED |
| 2 | /predict/native method=primary_direction | 200 | 50,842 B | 相同 | INCLUDED |
| 3 | method=solar_return | 200 | 143,282 B | 相同（f20f51b9…） | INCLUDED |
| 4 | method=lunar_return | 200 | 143,375 B | 相同（997e4390…） | INCLUDED |
| 5 | method=planetary_arc | 200 | 85,862 B | 相同（83072bfe…） | INCLUDED |
| 6 | method=profection | 200 | 42,496 B | 相同（c24f4e9d…） | INCLUDED |
| 7 | method=solar_arc | 200 | 85,950 B | 相同（642e442b…） | INCLUDED |
| 8 | method=transits（→ /predict/givenyear） | 200* | 143,750 B | 相同 | INCLUDED（需重建 jar） |
| 9 | method=planetreturn | 200* | 1,241 B | 相同 | INCLUDED（需重建 jar） |
| 10 | method=primary_directed_chart | 200* | 42,147 B | 相同 | INCLUDED（需重建 jar） |
| 11 | method=pd_sky_geometry | 200* | 96,886 B | 相同 | INCLUDED（需重建 jar） |
| 12 | method=chart3d | 502 → 200* | 28,332 B（geo+orbitSamples=24） | 相同 | INCLUDED（**必带 lat/lon**） |
| 13 | method=astroextra/ephemeris | 200 | 15,483 B | 相同（a71daf65…） | INCLUDED |
| 14 | method=astroextra/progressions | 200 | 14,228 B | 相同（41d5e843…） | INCLUDED |
| 15 | method=astro-secondary-source（→ /planetarium/state） | 200 | 12,585 B | **不同**（含 meta.timingMs） | INCLUDED（录前 prune timingMs） |
| 16 | method=solar_lunar_return（returnType=lunar/solar） | 200 | 143,375 / 143,282 B | 相同 | INCLUDED |
| 17 | POST /api/v1/pc/operations（3 个 op） | 200 | 242,430 / 15,913 / 277 B | 不同（含 receivedAt） | INCLUDED（prune 后 deterministic） |

`*` = 仅在新构建的 jar 上成立，详见 §6。**EXCLUDED 共 0 条**：唯一曾不可达的 `chart3d` 在补 `lat/lon` 后 200；`astro-secondary-source` 与 `pc/operations` 的「两次不同」是**可枚举的易变字段**（`meta.timingMs`、`receivedAt`），不属于真不确定。

`chart3d` 502 的精确证据：`.data/logs/core/2026/10/23/error/100004.log` 记 `boundless.exception.ErrorCodeException: miss.lat,miss.lat at spacex.astrostudycn.controller.Chart3DController.getParams(Chart3DController.java:43)`；即核心拒绝缺坐标的请求，BFF 原样透传成 502 `CORE_INVALID_RESPONSE`（CoreTransport.java:112-114）。

## §2 样本设计（115 例）

### 2.1 predict-pd（14 例，239,227 B）

- b01–b12 各 1 例，`pd = {}`（走默认 pdMethod/core_alchabitius），与 `scripts/generate-bff-goldens.py:34-47` 的 BIRTHS 完全同源；
- b01 再加 2 例变体：`b01-pd-alchabitius`（显式 pdMethod/pdTimeKey/pdtype/pdaspects）与 `b01-pd-placidus`（pdMethod=core_placidus + pdtype=1 + pdFrame=ecliptic）。
- 实测旁证：显式传默认值与传 `{}` 结果**完全相同**（sha 都是 be57cc5a…）⇒ 白名单默认值口径可被金标钉住。

### 2.2 predict-native（62 例，1,295,450 B）

| 段 | 覆盖 | 例数 |
|---|---|---|
| A | primary_direction / pd_sky_geometry × b01–b06 | 12 |
| B | b01 × 3 个 targetDate（2026-10-02 / 2000-01-01 / 2050-06-15）× 6 法（solar_return / lunar_return / planetary_arc / profection / solar_arc / transits） | 18 |
| C | b08（+10:00 南半球）/ b09（-05:00 西经）× 同样 6 法 | 12 |
| D | solar_lunar_return 的 returnType = lunar / solar 各 1 | 2 |
| E | planetreturn：Saturn count=3、Jupiter count=1、Moon count=3、b08 Saturn count=3 | 4 |
| F | primary_directed_chart：datetime = 2026-10-02 / 2050-06-15 | 2 |
| G | astroextra/ephemeris、astroextra/progressions × b01/b02/b05 | 6 |
| H | chart3d：b01 geo+orbitSamples24、b01 helio+96、b08 geo+24 | 3 |
| I | planetarium（astro-secondary-source）：b01 light、b01 layers（overlays+traditions）、b08 light | 3 |

设计要点：`transits` 走 `/predict/givenyear`，参数形状与其它 method 不同（需 `datetime` + `dirLat`/`dirLon`，见 REF 侧 websrv/webpredictsrv.py:156 对 `data["datetime"]`/`dirLat`/`dirLon`/`hsys` 的硬要求）；`chart3d` / `planetarium` 是**唯一两条不吃「出生盘」形状的端点**，因此各留 3 例覆盖参数分支。

### 2.3 pc-operations（39 例，1,335,572 B）

直接复用仓库既有夹具 `pc-contract/fixtures/source-requests.json` 的全部 39 条 case（28 × astro.chart + 9 × astro.analysis + 2 × calendar.jdn-date），不另造样本 —— 该夹具本身带 provenance 且已在 PC 契约测试里使用，复用可让端点金标与契约测试共享同一批输入。

## §3 体积与确定性实测

| 产物 | 例数 | gz 字节 | 说明 |
|---|---|---|---|
| rust/server-rs/tests/endpoints/predict-pd.json.gz | 14 | 239,227 | 单例均值 ~17 KB（gz） |
| .../predict-native.json.gz | 62 | 1,295,450 | 单例均值 ~21 KB（gz），**最大单文件 1.27 MiB < 2 MiB** |
| .../pc-operations.json.gz | 39 | 1,335,572 | astro.chart 原始响应 242 KB/例 |
| .../SUMMARY.json | — | 764 | coreFingerprint / totalCases / 各端点状态 |
| **合计** | **115** | **2,870,250（2.74 MiB）** | < 8 MiB 上限 |

- 两轮录制：round1 **142.1 s**、round2 **129.1 s**（pace 1.05 s/请求主导），115 例**全 200**、全部 `deterministic: true`，`coreFingerprint` 均为 90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30。
- 逐字节对比（.artifacts/d5a/compare-endpoints.py → compare.json）：`file_sets_equal=true`、`ids_same_order=true`、`mismatches=[]`、`all_req_eq / all_status_eq / all_resp_eq` 全 true（115/115）。两轮 gz 文件字节数差 ±1，仅因 `generatedAt` 数字长度影响压缩率，**内层 cases 全等**。
- 录制日：UTC 2026-10-22T19:2x = 本地 2026-10-23 03:2x，两轮同自然日。

## §4 录制器与易变字段口径（scripts/generate-endpoint-goldens.py，271 行，新建）

- 复用 `scripts/generate-bff-goldens.py` 的 HTTP 层与工具函数（`importlib` 载入为模块：`BIRTHS` / `post` / `local_base` / `write_gz` / `digest`），**未改原脚本任何语义**；`--out` 可重定向（默认 `rust/server-rs/tests/endpoints`），保证「先录到 .artifacts/ 校验、再拷进仓库」。
- 文件结构：`{endpoint, coreFingerprint, generatedAt, deterministic, volatileKeys, cases:[{id, request:{method,path,body,headers}, status, response}]}`；`SUMMARY.json` 合并写回，支持分批/断点续录。
- `VOLATILE_KEYS = (receivedAt, coreVersion, timingMs)`：`prune()` 在任意深度删除后再算 digest，**存储的 response 也是 prune 后的**，因此文件可字节复现；`volatileKeys` 字段把口径写进产物，避免后人误以为漏字段。其中 `coreVersion` 故意不算入比较（由 `coreFingerprint` 单独承载），`receivedAt` 是 PcOperationController 的 `Instant.now()`，`timingMs` 是 planetarium 的计时元数据。

## §5 后续 Rust 断言建议（未实施，本轮只交付金标）

1. 新增 `rust/server-rs/tests/endpoint_goldens.rs`，与 `bff_goldens.rs` 平行：遍历 `tests/endpoints/*.json.gz`，按 `case.request` 重放，比 `status` 与 prune 后的 `response`（复用 bff_goldens 的 `diff()` 与 `MAX_REPORTED_DIFFS`）。
2. 断言 `SUMMARY.json` 的 `coreFingerprint` 与 `.runtime/active-core.json` 一致，`totalCases == 115`，端点集合为 3 个固定名（防有人删文件蒙混）。
3. 加一条**负例**断言：`/predict/native` 传未知 `method` 必须 400 `INVALID_INPUT`（实测 body 58 B、`{"message":"请求参数不正确","code":"INVALID_INPUT"}`）。
4. 与 kind 级金标共用 `REPLAY_TODAY` 风险：若某端点响应含「当天」派生字段（india 的 `transitDate` 是前车之鉴），跨日重录会不一致；上线断言前先对 115 例做一次「today 字面量」扫描，命中的端点要么归一化、要么固定 clock。
5. 不把这套断言塞进 `cargo xtask verify-goldens` 的 779/1,168 计数（那是 kind 级口径），另开命令，避免两套口径互相污染。

## §6 运维教训：运行中的 jar 落后源码 4 天（本轮最大坑）

- 现象：首轮探测 `/predict/native` 的 6 个 method 恒返 **400 INVALID_INPUT 58 B**（transits / planetreturn / primary_directed_chart / pd_sky_geometry / chart3d / astro-secondary-source），而源码里这些路径都在白名单内。
- 根因证据：`backend/target/local-runtime/build/horosa-mobile-backend.jar` mtime **2026-10-19 23:15:52**、class zipdate (2026,10,19,6,12,2)；而 `backend/src/main/java/com/horosa/mobile/PredictiveController.java` mtime **2026-10-23 01:02:34**；对应提交 17e2cdc（2026-10-23）标题即「fix(bff): 补齐 /predict/native 转发白名单，5 条「实现有、入口没开」的端点接通」。用 zipfile 扫旧 class 常量只有 `/predict/solarreturn`、`/predict/pd`、`solar_lunar_return`、`astro_predictive_native`、`/astroextra/ephemeris`，缺 `/predict/pd3d`、`/predict/pdchart`、`/predict/givenyear`、`/astroextra/planetreturn`、`/chart3d/state`、`/planetarium/state`、`astro/secondary-source`。⇒ 400 全部由 `PredictiveController.java:172` 的 `path == null → ApiError.bad()` 产生，**不是样本写错**。
- 处置：`scripts/prepare-backend-build.py` 生成隔离 pom → `.tools/apache-maven-3.9.9/bin/mvn.cmd -f <pom> package -DskipTests -q`（JAVA_HOME=jdk-17，**17.4 s**，产物 103,029,913 B / mtime 2026-10-23T03:23:07），仅重建 build 产物，未改任何源码。重建脚本存档于 `.artifacts/d5a/rebuild.ps1` 可复用。
- 结论 / 建议：**任何端点级探测开始前先核对 jar mtime vs backend/src 最近 mtime**（或直接 `-SkipBuild:$false` 全量构建）。这条应写进排查手册：`scripts/start-local.ps1:15` 默认就用 `backend/target/local-runtime/build/horosa-mobile-backend.jar`，陈旧 jar 会静默复用，表现为 400/501 而非报错。

## §7 复跑命令与收尾证据

```powershell
# 0) 构建新鲜度自检（本文件 §6 教训）
(Get-Item backend/target/local-runtime/build/horosa-mobile-backend.jar).LastWriteTime
(Get-ChildItem backend/src -Recurse -File | Sort-Object LastWriteTime -Desc | Select-Object -First 1).LastWriteTime

# 1) 起栈
& ./scripts/start-local.ps1 -SkipBuild -SkipCoreVerification

# 2) 两轮录制（写 .artifacts/，不覆盖仓库）
python -X utf8 scripts/generate-endpoint-goldens.py --out .artifacts/d5a/round1
python -X utf8 scripts/generate-endpoint-goldens.py --out .artifacts/d5a/round2
python -X utf8 .artifacts/d5a/compare-endpoints.py .artifacts/d5a/round1 .artifacts/d5a/round2

# 3) 验收通过后拷进仓库（本轮已执行，逐文件 sha 校验 COPY_OK=3）
# 4) 停栈
& ./scripts/stop-local.ps1
```

- 仓库落地：`rust/server-rs/tests/endpoints/` = predict-pd.json.gz(239,227 B) + predict-native.json.gz(1,295,450 B) + pc-operations.json.gz(1,335,572 B) + SUMMARY.json(764 B)，与 round2 逐文件 sha256 相同；**未触碰** `rust/server-rs/tests/goldens/**`。
- 探针/证据脚本存档：`.artifacts/d5a/probe1.py`、`probe2.py`、`probe6.py`（端点 × 参数形状矩阵）、`compare-endpoints.py`、`rebuild.ps1`，原始 JSON 同目录。
- 已知限制：①每例只保留一次采样，未做跨日重录（同 bff 金标的风险）；②chart3d 只覆盖 geo/helio 两个 center × orbitSamples 24/96，未穷举 360；③planetarium 只覆盖 light / layers 两个开关组合，`starLimit` 等标量未覆盖。
