# kintieban 移植说明（铁板神数 · 扣入法典）

本 crate 是 **kinastro 铁板神数（tieban）** 的 Rust 金标移植。契约装配层在
`rust/xuanyu-engine/src/contract/tieban.rs`；本 crate 只负责**数据表 + 算法**，
不负责 sections / snapshot / capabilities 等展示层结构。

## 唯一真源（逐行对照）

参考树根：

```
.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/project/
```

| 旧源码 | 行号 | 本 crate 对应 |
| --- | --- | --- |
| `astropy/websrv/webtiebansrv.py` | 全文件（端点 `pan`、`_build_sections`） | 由 `contract/tieban.rs` 承接 |
| `astropy/websrv/kentang/kinastro_common.py` | `clean_text` / `display_text` / `row` / `build_snapshot` / `gender_cn` / `authoritative_pillars` | 复用 `contract/shusuan_kinastro.rs` 的同名 helper（`pub(crate)`） |
| `vendor/kinastro/astro/tieban/tieban_calculator.py` | `Ganzhi` 87-118、`TieBanBirthData` 121-167、`TieBanResult` 170-230、`Mapping` 237-401、`StarPlacement` 402-534、`KeFenEngine` 541-731、`SecretCodeTable` 733-1147、`VerseDatabase` 1149-1413、`TiaowenDatabase` 1416-1568、`TieBanShenShu.calculate` 1634-1811、`TieBanShenShu.get_tiaowen` 1978-2002 | `src/lib.rs` 全体 |
| `vendor/kinastro/astro/tieban/kunji_full_structure.py` | `KUNJI_TIANGAN_CODE` 30-38、`kou_ru_fa` 41-64、`BAKE_96_KE` 173-325、`SIX_QIN_KE_FEN` 328-480 | `data/kunji_tables.json` + `kou_ru_fa()` |
| `vendor/kinastro/astro/tieban/tieban_diviner.py` | `TieBanDiviner.calculate` / `get_dayun` / `get_kunji_db_info` | `calculate()` / `dayun()` / `db_info()` |

## 数据表（机械导出，禁止手抄）

```
python scripts/kin-contract-tables/gen-tieban-tables.py          # 生成
python scripts/kin-contract-tables/gen-tieban-tables.py --check  # 复验
```

生成器做两件事，两个阶段都有 sha256 双验：

1. **逐字节复制**（`shutil.copyfile`）三份旧 JSON 到 `data/`：
   - `verses.json` 795659B —— 6208 条主条文，键 `"0001"`…`"6208"`，值 `{verse, category, tags, line_num}`
   - `tiaowen_full_12000.json` 1309643B —— 12000 条足本条文，键 `"1001"`…`"13000"`，值 `{text, note, is_blank}`
   - `liang_number_table.json` 16599B —— 120 键 `{宮}_{干}` → 12 个连号（`子_甲`…`亥_癸`）
2. **从旧 Python 对象序列化**（`json.dump(ensure_ascii=False, indent=1)`）出 `kunji_tables.json` 13092B：
   `bake_96_ke` / `six_qin_ke_fen` / `kunji_tiangan_code` / `kunji_tiangan_code_reverse` /
   `ke_labels` / `mapping{stem_to_gua, branch_to_gua, day_master_gua, he_luo_pairs, branch_num, nayin, nayin_to_ju}`

`data/SHA256SUMS` 记录四份表的摘要；`--check` 用「重新生成到临时文件再比 sha256」的方式验证。

## 旧缺陷保真（勿"修"）

这些行为看起来像 bug，但金标就是这样的，改动会让 12 例全红：

1. **`secret_code` 恒落 default**：`SecretCodeTable.lookup(f"{日干}{日支}")` 的 `codes` 表键是
   「甲己子午」这种四字组合，两字键必然查不到 → 恒返回 `"查密碼表後續條文"`（繁体，
   展示层再经 `display_text` 转简体）。
2. **`verse_data` 是「父母宮」那条**：`calculate` 第 11 步的 12 宫循环里 `verse_data` 变量
   被逐个覆盖，`TieBanResult.verse_data` 拿到的是循环最后写入的值（命宮起手，父母宮收尾）。
3. **十二宫条文的 `meta` 不做繁简转换**，且 `tags` 走 Python `str(list)`：
   兄弟宫那行是 `"兄弟、['十人']"`，不是 `"兄弟、十人"`。
4. **`gender` 恒为 default**：Spring `ModuleArguments.map` 把 `params.gender` 转成 JSON bool，
   Python `clean_text(True)` 得 `"True"`，不在 `gender_cn` 识别表里 → 恒落 `"男"`。
   与 `shusuan_kinastro.rs` 中 8 个同族 kind 共用 `gender_cn_java()`。

## Python 语义复刻点

- `//` 与 `%`：`minutes_in_branch` 可能为负（时柱地支来自权威四柱，可与钟表时不同支），
  Python 的向下取整除法/正模由 `py_div`(`div_euclid`) / `py_mod`(`rem_euclid`) 复刻。
- `ke = min(ke, 7)` 只有上夹、`fen = min(fen, 14)` 只有上夹（负值不夹）。
- `str(number).zfill(4)` → `format!("{:04}")`；`kou_ru_fa` 用 `format!("{:05}")`。
- `kou_ru_fa` 越界抛 `ValueError("鐵板神數條文編號範圍：1001~13000")` → 本 crate 返回 `Err(String)`。

## 未覆盖范围

`method == "suanpan"`（算盘打数）未移植：`TieBanDiviner(method="suanpan")` 走的是
`suanpan_full_structure.py` 的另一条 5 部/加数链路，金标 12 例全部是 `kunji`。
契约层遇到 `suanpan` 会**显式报错**而不是静默返回扣入法结果。

## 测试

```
cargo test --offline --manifest-path rust/kintieban/Cargo.toml
```

三个内联单测：`kou_ru_fa(1865)` 天干序列、b01 的 `(ke, fen)` + `get_number_from_code`
（`0865`）+ `ke_to_label`（`正四刻`）、以及 b01 全量 `calculate()` 的 21 键关键值。
端到端验收是 `rust/server-rs/tests/goldens/tieban.json.gz`（12 例逐字段相等，
由 `cargo test --manifest-path rust/server-rs/Cargo.toml --test bff_goldens` 执行）。
