# 影子对拍装置 preflight 加固（CORE_AUTH）

日期：2026-10-23
参考根：`C:/Users/mi/Desktop/Horosa/horosa-mobile`
装置：`scripts/shadow-parity/run.mjs`（本轮新增核心往返探活）；单测：`scripts/shadow-parity/preflight.test.mjs`

## 1. 背景：装置测不出密钥错误

B8-9 那轮影子对拍出现 22 条 `MISMATCH`，其中 `postChartsCalculate` 的「失败」纯粹是候选进程把
`HOROSA_CORE_SIGNATURE_KEY` 写成了占位符 `privateCore.signatureKey`：核心 19099 返回 500
`{ResultCode:9999, Result:"signature.error"}` → 候选 BFF 收敛成 502 `CORE_INVALID_RESPONSE`。

而装置的 preflight 只打 `GET /api/v1/health`（本次改动前的版本），这条响应里的
`coreVersion`/`coreConfigured` 只是**配置回声**（只读 env 字符串非空），密钥写错时依然 `true`，
于是装置把环境问题判成了语义漂移。详见 `docs/architecture/2026-10-23-b8-9-core-proxy-fix.md` §2。

## 2. 加固：一次最小核心往返

两侧 health 都 200 之后，装置再各打一次 `POST /api/v1/charts/calculate`：

| 项 | 取值 | 依据 |
| --- | --- | --- |
| 样本 | `{kind:"bazi", name:"shadow-parity-preflight", params:{date:"2000-01-01", time:"12:00:00", zone:"+08:00", latitude:39.9, longitude:116.4, gender:"male"}}` | `run.mjs` 的 `CORE_PROBE_SAMPLE`；BFF 层最小合法体（六要素带齐，必过 `ModuleInput.validate`） |
| 超时 | `min(--timeout, 15000ms)` | `CORE_PROBE_TIMEOUT_CAP_MS`；核心真实耗时约 0.1-0.3s，15s 足够区分「慢」与「坏」 |
| 判据 | 200 = OK；任一 502/503/timeout = `CORE_AUTH` | `run.mjs` `classifyCoreProbe` |
| 提示 | 失败理由带 `.data/core-private.json` 的 `signatureKey` | `CORE_PROBE_HINT` |

`/health` 探活本身**不改**（仍是配置一致性的粗检），也不给 `/health` 加真实探活——Spring 侧同样不验密钥，
保持两侧 `/health` 语义一致优先。

## 3. 分类矩阵：CORE_AUTH 与 CORE_INVALID_RESPONSE 的区别

| 分类 | 层级 | 含义 | 退出码 |
| --- | --- | --- | --- |
| `CORE_AUTH` | **装置** verdict / `summary.CORE_AUTH` | 探活证明这一轮计算类结论整体不可信（密钥错、核心不可达、未配 key） | 2 |
| `CORE_INVALID_RESPONSE` | **BFF 响应体** 的 `code` 字段 | 单次请求的上游失败（`CoreTransport.upstream()`）；出现在 502 body 里，不是装置分类 | - |
| `OK` | 探活 | 两侧核心往返 200 | 不阻断 |
| `NOT_MIGRATED` | 探活 | 该侧 `charts/calculate` 仍 501（迁移期候选正常态） | 不阻断，打 WARN |

装置级判定：candidate 允许 `NOT_MIGRATED`；**baseline 是 Spring BFF，`charts/calculate` 必须已实现**，非 OK 即失败。
任一侧 `CORE_AUTH` → 38 行全部标 `CORE_AUTH`（不写对拍结论）并 `exit 2`，绝不 exit 0。

## 4. 报告与退出码

- 报告新增 `coreProbe`：`{sample, sides:[{side,verdict,code,status,reason,response}], decision:{verdict,failed,exitCode,reasons}}`；`summary` 新增 `CORE_AUTH` 计数。
- 退出码：`0` 一致/未迁移/`--dry-run`；`1` `MISMATCH`/`ERROR`；`2` 配置或契约致命错误，**含核心探活 `CORE_AUTH`**。

## 5. 实测（桩，未起真实栈）

| 场景 | 命令 | 实测 |
| --- | --- | --- |
| 单测 16 例 | `node --test "scripts/shadow-parity/*.test.mjs"` | `# pass 16` / `# fail 0`，exit 0（fake fetch 覆盖 200/501/502/503/500 signature.error/网络失败 + 决策 + B8-9 事故回归） |
| 事故复现（桩） | 桩基线 200、桩候选 502 → `run.mjs --baseline 8098 --candidate 8099` | `core probe: baseline=OK candidate=CORE_AUTH decision=CORE_AUTH`；`summary.CORE_AUTH=38`；`ABORT 核心探活失败 CORE_AUTH：candidate：核心探活返回 502 CORE_INVALID_RESPONSE…`；**exit 2** |
| 不误报（桩） | 桩候选 `charts/calculate` 返回 501 | `decision=OK`、`WARN candidate 核心探活 NOT_MIGRATED`、exit 0（该场景本就该 0） |
| 未联网路径 | `node scripts/shadow-parity/run.mjs --dry-run` | 逐条 DRY，exit 0（dry-run 不探活） |

## 6. 使用建议

1. 起栈后**先单独跑一次全量**（装置自身已含探活），看到 `core probe: … decision=OK` 再解读矩阵；
2. 出现 `CORE_AUTH` 时按提示读 `.data/core-private.json` 的 `signatureKey` 并确认 19099/19089 在跑；探活通过但仍有计算类 `MISMATCH`，才按语义漂移排查。