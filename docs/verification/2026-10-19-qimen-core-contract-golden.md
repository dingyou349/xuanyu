# 奇门 BFF 契约金标验证（2026-10-19）

## 结论

Rust 后端 `calculate_contract("qimen", …)` 已从原生引擎重算出旧 Python 固定核心
`websrv/webqimensrv.py` 的完整返回，且与冻结金标
`web/tests/fixtures/qimen-core-golden.json` **逐字段（含对象键序）相等**。

- 测试：`cargo test --test qimen_core_golden` → **2 passed**
- HTTP：`POST /api/v1/charts/calculate {kind:"qimen", options:{qimenMode:"golden"}}`
  → 200，`result.selected / result.allRaw / result.sections` 与夹具全等
- 全程未启动 Java / Python；金标是仓库内冻结回包，不是在线对拍。

## 固定输入

```json
{
  "kind": "qimen",
  "name": "golden",
  "params": {
    "date": "1990-01-01",
    "time": "12:00:00",
    "zone": "+08:00",
    "latitude": 0,
    "longitude": 0,
    "options": {"qimenMode": "golden", "qijuMethod": "zhirun"}
  }
}
```

四柱：己巳年 丙子月 丙寅日 甲午時；金函：陽遁丙寅日；年家：陰七局；
刻家：陰遁九局上元（庚午分）。

## 覆盖字段

| 字段 | 结果 |
|---|---|
| `mode` / `modeLabel` / `dateStr` / `timeStr` / `realSunTime` / `jiedelta` | 全等 |
| `qijuMethod` / `option` / `school` | 全等（zhirun / 2 / 转盘） |
| `selected` | 金函 局/鶴神(16)/星/門/神 + 年家，全等 |
| `raw` | 与 selected 相同，全等 |
| `allRaw.金函玉鏡(日家奇門)` | 全等 |
| `allRaw.時家奇門` | 17 字段全等（干支/旬首/旬空/局日/排局/節氣/值符值使/天乙/天盤/地盤/門/星/神/馬星/長生運…） |
| `allRaw.刻家奇門` | 17 字段全等（含值符值使/天盤/地盤/門/星/神/暗干/飛干） |
| `allRaw.年家奇門` | 全等（陰七局） |
| `sections` | 5 段逐字符串全等（起盘/九宫/金函玉镜/刻家奇门/年家） |
| `capabilities` | 全等 |

模式覆盖测试另验证：

- `hour` / `overall` 的 `selected` = 時家家族；
- `minute` 的 `selected` = 刻家家族；
- `year` 的 `selected` = `{"年家": "陰七局"}`；
- 五种模式的 `allRaw` 完全一致（旧核心每次都算全部家族）。

## 实现位置

| 内容 | 文件 |
|---|---|
| 契约归一 + 金函 `gpan()` + 刻家 `pan_minute()` | `web/src-tauri/src/qimen_core_contract.rs` |
| 時家/年家/日家原生九宫 | `web/src-tauri/src/qimen_native_pan.rs`、`qimen_native_birth.rs`、`qimen_native_planes.rs` |
| 金函原生盘 | `web/src-tauri/src/qimen_jinhan_native.rs` |
| 暗干/飞干、刻家天盘源表 | `web/src-tauri/test-data/qimen-python-kinqimen-source-tables.json` |
| 源表抽取（只解析字面量，不执行旧核心） | `scripts/extract_kinqimen_source_tables.py` |
| BFF 路由 | `rust/server-rs/src/main.rs` → `horosa_engine::calculate_contract` |
| 金标测试 | `rust/horosa-engine/tests/qimen_core_golden.rs` |

## 移植中修正的口径

1. **鶴神是数组**：原版 `["天"]*16` → JSON 数组，不是拼接字符串。
2. **刻家八门/九星/八神用 8 宫表**：`clockwise_eightgua`（坎艮震巽離坤兌乾），
   不是含中宫的 9 宫表；否则整体错一宫并多出「中」键。
3. **時家四盘按键序输出**：原版 `pan_earth` / `pan_sky` / `pan_door` / `pan_star` /
   `pan_god` 的 dict 插入顺序参与 JSON 深比较，必须按 `new_list` 旋转后的宫序写入。
4. **暗干方向**：原版是 `{干支: 宫}`（`dict(zip(Angan[:-1], eight_gua))`），
   不是 `{宫: 干支}`。
5. **刻家排局/分柱**：`ganzhi(...)[4]` 用五鼠遁子时柱起五马遁，按 `hour*6 + minute/10`
   取 60 甲子；`qimen_ju_name_ke` 的元由**时柱**（不是分柱）决定。
6. **真太阳时**：旧 Python 核心直接使用请求的钟表时间；契约层强制 `timeAlg=1`
   调用原生盘，避免把经纬度校正偷偷带进核心口径。

## 诚实来源标记

返回保留 `source = "kinqimen"`（算法血统），`engine = "rust-kinqimen-port"`
（实际实现）。前端 provenance 会显示后者，不会把 Rust 结果标成 Python 核心或反之。

## 仍缺（后续金标）

- `school = 飞盘`：旧核心 `pan()` 会用 `pan_feipan` 覆盖天/门/星/神；
  当前契约的飞盘内容尚未有独立金标，暂不宣称逐字段通过。
- 月家/日家（`paiPanType=1/2`）在旧核心契约中本就不存在（前端走本地引擎）。
- 其余技法（八字/紫微/占星/印占…）尚未做 BFF 契约层，仍返回原生结果或 501。
