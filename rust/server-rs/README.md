# xuanyu-server 兼容入口

本 crate 保留旧的启动入口和兼容测试，当前实现由 [xuanyu-service](../xuanyu-service/) 提供。日常启动、打包与接口入口见[后端说明](../../backend/README.md)。

> **历史记录。** 下文描述早期 Rust BFF 阶段。

后端全栈 Rust 化的入口（见 `docs/architecture/2026-10-19-rust-fullstack-migration.md`）。

## 现状（阶段 A/B）

- `axum` HTTP 服务，监听 `XUANYU_RUST_ADDR`（默认 `127.0.0.1:8090`）；
  完整读取 Content-Length/chunked 请求体，8MiB 上限（对齐 Spring `Limits.JSON_BYTES`）→ 413，
  坏 JSON → 400 `BAD_REQUEST`；CORS 显式来源白名单（`XUANYU_CORS_ORIGINS`，默认
  `http://127.0.0.1:5173`、`http://localhost:5173`、`https://appassets.androidplatform.net`、
  `https://xuanyu.local`，永不允许 `*`/`null`；methods GET/POST/PATCH/DELETE/OPTIONS，
  headers Authorization/Content-Type，max-age 600，无 credentials）；
- 已实现：
  - `GET /api/v1/health` → `{"status":"UP","apiVersion":"v1","coreVersion":"rust-engine","coreConfigured":true}`
  - `GET /api/v1/modules` → 46 项技法目录（与前端单一真值源
    `web/src/components/moduleForm/completeModuleDirectory.ts` 一致，
    构建期用 `web/scripts/dump-modules.ts` 生成到 `rust/xuanyu-service/data/modules.json`；运行时零 Node/Java/Python）
  - `POST /api/v1/charts/calculate`：
    - `kind=qimen` → 旧 `webqimensrv` 的完整契约
      `{source,engine,mode,modeLabel,dateStr,timeStr,realSunTime,jiedelta,
      qijuMethod,option,school,selected,raw,allRaw,sections,capabilities}`；
    - 其余已迁移 kind → 原生结果（各自契约待逐批移植）；
    - 未迁移 kind → **501 NOT_MIGRATED**（不回落 Java/Python）
- 待做：其余技法的 BFF 契约（八字/紫微/占星/印占…）与 `/predict/*` 端点。

## SQLite 本地档案（M3）

- `xuanyu-service` 启动时打开 `<data>/xuanyu.db`（默认 Windows
  `%APPDATA%\Xuanyu`，可用 `XUANYU_DATA_DIR` 覆盖），WAL + 迁移 +
  `quick_check`；失败拒绝启动。
- 端点：`/api/v1/archives`（CRUD/回收站/版本/导入）、`/api/v1/backups/export|import`、
  `/api/v1/profiles`（GET/PUT）、`/api/v1/tags`。`/api/v1/health` 会返回
  `storage.ready=true`。
- Web 端探测到该 health 后自动把档案与生辰档案写入 SQLite；未启动服务时仍用
  IndexedDB/localStorage。首次连接会把浏览器现有档案一次性导入空数据库。
- web dev 接 Rust：

```bash
cargo run -p xuanyu-service
npm --prefix web run dev
```

Vite 的 `/api` 默认代理 Rust 的 `127.0.0.1:8090`；前端也会直连探测该端口做
SQLite 档案读写。需要旧 Java BFF 时设置 `XUANYU_API_TARGET=http://127.0.0.1:8088`。

详见 `docs/architecture/2026-10-21-m3-storage.md`。

## 构建 / 运行

```powershell
cd rust/server-rs
cargo build
$env:XUANYU_RUST_ADDR="127.0.0.1:8090"
cargo run
```

前端 dev / preview 默认走 Rust BFF（`web/vite.config.ts` 读取
`XUANYU_API_TARGET`，缺省 `http://127.0.0.1:8090`）；切回旧 Java BFF：

```bash
XUANYU_API_TARGET=http://127.0.0.1:8088 npm --prefix web run dev
```

技法目录在前端源变更后重新生成（仅构建期，需要 Node）：

```bash
cd web
./node_modules/.bin/vite-node scripts/dump-modules.ts
```

## 验收（本轮实测）

- `GET /api/v1/health` → 200 且 `status=UP`
- `GET /api/v1/modules` → 200，46 项目录（kind/label/group/coverage/optionFields）
- `POST /api/v1/charts/calculate {kind:"qimen", options:{qimenMode:"golden"}}` → 200，
  `result` 与 `web/tests/fixtures/qimen-core-golden.json` 的 14 个契约字段
  （含对象键序）逐字段相等；
- 未迁移技法 → 501 `NOT_MIGRATED`（fail-closed，无任何 Java/Python 进程参与）。

## qimen 模式覆盖（2026-10-19 实测）

| qimenMode | Rust 引擎 | selected |
|---|---|---|
| year | 200 | `{"年家": ypan}` |
| hour | 200 | 時家 `pan()` |
| minute | 200 | 刻家 `pan_minute()` |
| golden | 200 | 金函 `gpan()` + 年家 |
| overall | 200 | 時家 `pan()`（与旧核心 `_mode_result` 一致） |

## 第一组金标对拍（PASS）

夹具：`web/tests/fixtures/qimen-core-golden.json`（1990-01-01 12:00 +08:00，金函玉镜），
由固定核心 Python kinqimen 真实回包冻结。

- `selected`：局/鶴神（16 项数组）/星/門/神/年家 全等；
- `allRaw`：金函玉鏡(日家奇門)/時家奇門/刻家奇門/年家奇門 四家族全等，
  含時家 17 字段、刻家 17 字段（值符值使/八门/九星/八神/暗干/飞干/马星）；
- `sections`：5 段（起盘/九宫/金函玉镜/刻家奇门/年家）逐字符串全等；
- `capabilities`、`modeLabel`、`qijuMethod`、`option`、`school` 全等。

复跑：

```bash
cd rust/xuanyu-engine
cargo test --test qimen_core_golden
```

源码证据：
- 金函 `gpan()`：`web/src-tauri/src/qimen_core_contract.rs`（`gpan`）；
- 刻家 `pan_minute()`：同文件 `minute_pan` / `minute_zhi_fu`；
- 暗干/飞干、刻家天盘原始字面表：
  `web/src-tauri/test-data/qimen-python-kinqimen-source-tables.json`
  （由 `scripts/extract_kinqimen_source_tables.py` 解析源码，**未运行旧核心**）。

