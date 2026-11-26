# 奇门遁甲（qimen）选项覆盖矩阵 · 与星阙端一致性核查

日期：2026-10-20 · 结论口径：仓库内金标 + 对旧栈（127.0.0.1:8088）的**负路径实测**

## 一、结论摘要

| 问法 | 结论 | 证据 |
|---|---|---|
| 金标矩阵内是否逐字段一致 | **是**（132/132） | `bff_goldens` → `report.qimen = {pass: 132, total: 132}` |
| 旧 BFF 的**请求面**是否被完整继承 | **是**（含默认值、枚举校验、额外键拒绝） | 9 条负路径/默认值探针，新旧 BFF 行为逐项相同（见 §5） |
| 是否还存在"旧 BFF 可传、新 BFF 不支持"的选项 | **不存在** | 旧 BFF 对 `after23NewDay`/`lateZiHourUseNextDay`/`option`/`realSunTime`/`jiedelta` 及任何额外选项均返回 400 |
| 前端可达面是否被金标覆盖 | **是**（20 ⊂ 40） | 前端只把 `zhirun/chaibu` 交给后端（`BACKEND_QIJU_METHODS`） |
| 因此是否需要补录金标 | **BFF 面：不需要**；仅建议做"抽样扩容"以增强信心（见 §6） | — |

> 一句话：**奇门在金标口径与旧 BFF 契约面上都已完整一致**；剩下的差异全部位于"不经 BFF 的前端本地引擎面"（§7），属另一条需单独对拍的战线。

## 二、旧 BFF 的真实入参面（源码 + 实测双重确认）

旧 BFF（`/api/v1/charts/calculate`）→ Python `websrv/webqimensrv.py` 的 `pan()`
（`.runtime/core/90269b7e…/project/astropy/websrv/webqimensrv.py`，262 行）：

| 输入 | 行号 | 语义 |
|---|---|---|
| `qimenMode` | :219-221 | `year/hour/minute/golden/overall`，非法→`hour`（**注意：BFF 层已先 400，见 §5**） |
| `qijuMethod` | :217-218 | `chaibu/zhirun/maoshan/wurun` → `option 1/2/3/4`，缺省回退数字 `option`（默认 2） |
| `school` | :223 | `飞盘/飛盤` → 飞盘，其它 → 转盘 |
| `after23NewDay` | :195 | 默认 1（仅 hour==23 生效） |
| `lateZiHourUseNextDay` | :196 | 默认 1（仅 hour==23 生效） |
| `date/time/realSunTime/jiedelta` | :236-238 | 仅**回显**进 normalized |
| `capabilities.unsupportedByKinqimen` | :250 | `["月家完整盘"]`（旧核心自述不支持月家整盘） |

输出归一化缺陷（已如实复刻）：`:240` `qijuMethod = "zhirun" if option==2 else "chaibu"` —— 所以 `maoshan/wurun` 会被**报成 `chaibu`**，但 `option` 字段保留 3/4。

## 三、新 BFF 的契约面

`rust/horosa-engine/src/contract/mod.rs`：
- `QIMEN_FIELDS = [select(qimenMode, "hour"), select(qijuMethod, "zhirun"), select(school, "转盘")]`（:209-213）
- `validate()` 对 `params` 用 `only_fields(["date","time","zone","latitude","longitude","gender","hsys","zodiacal","options"])`，对 `options` 用 `only_fields(declared)` ⇒ **任何未声明键 → 400 INVALID_INPUT**
- `contract/qimen.rs` 追加旧核心默认 `after23NewDay=1`（:11-20），并把 `engine` 字面量对齐为 `"kinqimen"`

## 四、金标覆盖矩阵（132 例）

`rust/server-rs/tests/goldens/qimen.json.gz`：

- **12 个基础例 b01–b12**：`options` 为空（走默认），覆盖 1912–2026、4 个时区（`+08:00/+10:00/-05:00/+00:00`）、含 `hour==23` 边界（b03 23:30:00、b12 23:59:59）、闰日（b05 2000-02-29）
- **120 个选项例** = 3 个基准日期（b01/b02/b03）× **40 组合**
- 40 组合 = `qimenMode`(5) × `qijuMethod`(4) × `school`(2)

| qimenMode \ 组合数 | zhirun | chaibu | maoshan | wurun |
|---|---|---|---|---|
| year / hour / minute / golden / overall | 转+飞 | 转+飞 | 转+飞 | 转+飞 |
| 每格 3 个日期 | 6 | 6 | 6 | 6 |

合计 5×4×2×3 = 120，加 12 基础例 = **132**，`assert_kind` 严格比较（键序/键集/数组长度/浮点精确相等）**全通过**。

## 五、负路径与默认值实测（金标不覆盖的部分，本轮新增证据）

对**旧栈**（8088，`coreVersion=90269b7e…`）与**新 Rust BFF**（8090）发送同一组请求：

| 探针 | 旧 BFF | 新 Rust BFF | 一致 |
|---|---|---|---|
| baseline（hour/zhirun/转盘，1990-01-01 12:00） | 200 `mode=hour qijuMethod=zhirun option=2 school=转盘` | 200 同 | ✅ |
| `qijuMethod=maoshan` | 200 `qijuMethod=chaibu option=3`（旧缺陷复刻） | 200 同 | ✅ |
| `qimenMode=month`（非法） | 400 `INVALID_INPUT` | 400 `INVALID_INPUT` | ✅ |
| `qimenMode=BOGUS` | 400 | 400 | ✅ |
| `qijuMethod=foo` | 400 | 400 | ✅ |
| `school=foo` | 400 | 400 | ✅ |
| 额外选项 `paiPanType=6` | 400 | 400 | ✅ |
| `options` 缺失 | 200 默认（hour/zhirun/2/转盘） | 200 同 | ✅ |
| `qimenMode` 缺失 | 200 默认 | 200 同 | ✅ |
| `params.after23NewDay=0` | **400** | **400** | ✅ |
| `params.lateZiHourUseNextDay=0` | **400** | **400** | ✅ |
| `params.option=1`（legacy 数字） | **400** | **400** | ✅ |
| `params.realSunTime/jiedelta` | **400** | **400** | ✅ |
| `options.after23NewDay=0` | **400** | **400** | ✅ |

复跑脚本（PowerShell，需旧栈 8088 / 新 BFF 8090 同时在线）：

```powershell
$base = @{ date='1984-02-04'; time='23:30:00'; zone='+08:00'; latitude=39.9; longitude=116.4;
           gender='male'; hsys=0; zodiacal=0; options=@{qimenMode='hour'; qijuMethod='zhirun'; school='转盘'} }
$p = @{} + $base; $p.after23NewDay = 0
$body = @{ kind='qimen'; name='probe'; params=$p } | ConvertTo-Json -Depth 8 -Compress
try { Invoke-WebRequest -Uri 'http://127.0.0.1:8088/api/v1/charts/calculate' -Method POST -Body $body -ContentType 'application/json' }
catch { [int]$_.Exception.Response.StatusCode }   # 期望 400
```

**关键含义**：Python 端点虽然支持 `after23NewDay/lateZiHourUseNextDay/option/realSunTime/jiedelta`，但旧 BFF 的 DTO 层会把它们全部拒掉 ⇒ 这些键**从未**出现在星阙端契约面上，因此不构成移植缺口。新 BFF 的严格校验与旧 BFF 完全等价，而不是"更严格"。

## 六、待补录清单

### 6.1 BFF 契约面：**无必须补录项**

### 6.2 建议的扩容（增强信心，非缺口；需重启旧栈录制，约 30–60 例）
1. **40 组合换日期抽样**：现仅 b01/b02/b03 带选项。建议把 `hour×{zhirun,chaibu}×{转,飞}` 8 组补到 b04–b12（尤其 b12 23:59:59、b05 闰日、b08 +10:00、b09 −05:00、b10 1912 早期）。
2. **无选项 × 更多边界日期**：现有 12 例已覆盖闰日/年界/时区，可再补 1900 前后（`mTG1` 五虎遁分支 `<1900`，我们按源码移植但金标未覆盖）。
3. **金函（golden）细节**：`gpan()` 的 `jinhanMenPai` 在 Python 侧无入参（旧 srv 固定调用），金标已覆盖；若未来前端要暴露门派，需新增契约字段并单独录制。

命令（旧栈在线时）：
```powershell
python scripts/generate-bff-goldens.py --api http://127.0.0.1:8088 --kinds qimen
```

## 七、不在 BFF 面上的部分（需另行对拍，不计入本次结论）

前端 `web/src/platform/qimen/` 自带一套**本地 JS 引擎**（`DunJiaCalc.js` 1000+ 行、`qimenAdapter.ts`、`route.ts`），`route.ts` 的 `resolveQimenRoute` 决定走本地还是后端：

- `BACKEND_QIJU_METHODS = ["zhirun","chaibu"]`；`LOCAL_ONLY_QIJU_METHODS = ["maoshan","wurun","shuzi"]`（:69-72）
- `paiPanTypeToBackendMode()`：月家(1)/日家(2) → `null` ⇒ 强制本地（:108-143）
- 本地引擎 `computeQimenFull` 支持全部 7 种 `paiPanType`（route.ts 头注释 :11）

⇒ 前端可达的后端组合 = 5 modes × 2 methods × 2 schools = **20**，被金标 40 组合**严格覆盖**；
⇒ 但"茅山/无闰/数字起局、月家、日家、八宫详解、换局"等**只在前端 JS 引擎**里实现，其与星阙端是否一致，**不能**用后端金标证明，需另做前端对拍（且旧核心自述 `unsupportedByKinqimen: ["月家完整盘"]`）。

## 八、复跑命令

```powershell
# 官方验收（qimen 必须在 MIGRATED 内 100%）
cd rust\server-rs
$env:CARGO_TARGET_DIR="$env:TEMP\horosa-engine-target2"; $env:CARGO_INCREMENTAL="0"
cargo test --offline --test bff_goldens        # → ok. 2 passed
# 明细
Get-Content ..\..\.artifacts\bff-golden-report.json -Raw | ConvertFrom-Json |
  ForEach-Object { $_.qimen }                  # → @{pass=132; total=132; samples=@()}
```
