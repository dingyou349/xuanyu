# 刻家奇门（金函 allRaw）Rust 移植规格（按 kinqimen 源码逐行）

参考：`.artifacts/env/kinqimen-minute-fns.txt`、`kinqimen-pan-minute.txt`（vendored kinqimen）。

## 1. 值符值使 `zhifu_n_zhishi_ke`
- `chour = 六甲旬(gz[4])`（分干）
- `qimen_ke = qimen_ju_name_ke(...)` 形如 `陽遁二局上元`（取 `[0]`=阳/阴，`[2]`=上中下元）
- `zftg = {甲子:戊, 甲戌:己, 甲申:庚, 甲午:辛, 甲辰:壬, 甲寅:癸}[chour]`
- 星表 `stars`（6 行，按 局数 排序）、门表 `doors`（6 行，"门宫"成对）
- 以 `kook = "陽一陽四陽七陰九陰六陰三"` 与 `liujia` 索引取 `stars_zhifu`、`shi_door`（门）与 `shi_door_head`（宫）
- `door_order = 阳:8卦从 shi_door_head 顺转；阴:反转后从 shi_door_head`
- `fu = pan_earth_min_r(...)[时干]`，为空时退回 `zftg`
- 返回：`值符天干=zftg`、`值符星宮=[stars_zhifu, fu]`、`值使門宮=[门, door_order(gz[4])]`

## 2. 八门 `pan_door_minute`
- `starting_door/starting_gong = 值使門宮`
- `rotate = 阳:clockwise_eightgua(坎艮震巽離坤兌乾)；阴:反转`
- `gong_reorder = rotate 从 starting_gong（"中"→"坤"）起`
- `yydict = 阳:door_r(休生傷杜景死驚開) 从 starting_door；阴:反转`
- `dict(zip(gong_reorder, yydict))`

## 3. 九星 `pan_star_minute`
- `star_r = 蓬任沖輔英禽柱心`
- `starting_star = 值符星宮[0].replace(芮→禽)`，`starting_gong = 值符星宮[1]`
- 阳:star_r 从 starting_star；阴:反转后从 starting_star
- `gong_reorder` 同八门（中→坤）
- 返回 `(星→宫, 宫→星)`

## 4. 八神 `pan_god_minute`
- `starting_gong = 值符星宮[1]`（中→坤）
- `gong_reorder` 同上
- 阳:`符蛇陰合勾雀地天`；阴:`符蛇陰合虎玄地天`

## 5. 旬空 `hourkong_minutekong`
- 孤虚表按 日旬/时旬 取"孤"：甲子→戌亥、甲戌→申酉、甲申→午未、甲午→辰巳、甲辰→寅卯、甲寅→子丑
- 返回 `{日空, 時空}`

## 6. 排局名 `qimen_ju_name_ke`
- 阳/阴遁 由时支定（子丑寅卯辰巳=阳，午未申酉戌亥=阴）
- 局数表：阳/阴 + 冬至后12节气/夏至后12节气 → `一七四`/`九三六`，按 `上/中/下元` 取位
- 输出 `"{阳/阴}{局数}局{上中下}元"`

## 验收
- 复跑 `python scripts/verify_qimen_contract.py`，目标 `TOTAL_DIFFS 0`（当前 24）；
- 重点断言：`allRaw.刻家奇門.門/星/神` 23 项全等，且无缺键。
