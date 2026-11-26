# 节气时刻 ±1 秒差异的确切根因与逐字移植规格（2026-10-23）

> 结论先行：金标里的 `jieqiTime` **不存在「同一端点两种取整口径」**。1984 与 2024 两例都由同一条规则产生
> `cnTimeRounded` = `Datetime.fromJD(jd + 0.5/86400, tz).toCNString()`。±1 秒差异来自两处**数值细节**，
> 不是取整策略：①我们 `solve_term` 的收敛判据与 legacy `BirthJieQi.approach` 不同，jd 差 0.06–0.38 秒；
> ②时间串必须走 flatlib 的 `fromJD` 往返 + `swe_jdut1_to_utc` 的秒截断，而不是纯算术换算。
> 两处都修到位后，时间串应逐字节相等，**不需要任何白名单或比较器放宽**。

## 1. 直接证据（用固定核心自带的嵌入式 Python 实跑）

运行体：`.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/python.exe`
（Python 3.11.9），源码：`project/astropy/astrostudy/jieqi/BirthJieQi.py`、`project/flatlib-ctrad2/flatlib/datetime.py`。

### 1.1 用 legacy 自己的 approach() 复算两例（与金标 request 同参）

| 样例 | jd | getLocalGregoDate 的秒（float） | raw `toCNString` | `cnTimeRounded`（金标采用） |
| --- | --- | --- | --- | --- |
| bazi b03 1984-02-04 23:30 +08:00 | 2445735.1380165927 | 23:18:**44.29993** | 23:18:44 | **23:18:44** |
| bazi b13 2024-02-04 16:26 +08:00 | 2460344.8521724883 | 16:27:**07.61011** | 16:27:07 | **16:27:08** |

关键：`+0.5/86400` 之后秒值分别变成 44.79995 / 08.11013，**截断**得 44 / 08 —— 与金标完全一致。
所以「1984 用截断、2024 用四舍五入」是伪命题：两例都走同一条 `+0.5 秒后截断`，差异只在秒的小数部分。

### 1.2 flatlib 的换算为什么不是纯算术

`flatlib/datetime.py`：

- `fromJD(jd, utcoffset)`：`localJD = jd + utcoffset/24` → `date = Date(round(localJD))` →
  `time = Time((localJD + 0.5 - date.jdn) * 24)` → 新 Datetime 的 `self.jd = date.jdn + time/24 - utcoffset/24 - 0.5`
  （**jd 经过一次量化往返**，legacy 的迭代每步都用这个往返后的 jd）。
- `toCNString()` → `getLocalGregoDate()` → `sweJdnDate(self.jd, utcoffset)` =
  `swisseph.jdut1_to_utc(self.jd + utcoffset/24, geoflag)`，`geoflag = 1 if jdn >= (1582-10-15 的 jd) else 0`；
  秒以 float 返回，最后 `sec = '%02d' % list[5]` 即**截断**（不是四舍五入）。

实跑对照（同 jd，三个偏移）：

| jd 偏移 | 1984 秒 float → 串 | 2024 秒 float → 串 |
| --- | --- | --- |
| 0 | 44.29993 → 23:18:44 | 07.61011 → 16:27:07 |
| +0.5/86400 | 44.79995 → 23:18:44 | 08.11013 → 16:27:08 |
| -0.5/86400 | 43.79991 → 23:18:43 | 07.11009 → 16:27:07 |

（注意：`swe_jdut1_to_utc` 给出的秒与我们「(frac+0.5)*86400」的朴素算法相差 −0.33 ~ +0.66 秒且随日期变化，
这就是不能自己算、必须调同一个 C 函数的原因。）

### 1.3 更正：先前「calendar 8 例异常」是我方探针的错，不是参考的第二条规则

早前用 δ 拟合时标出的 8 条 calendar 异常（b07 `.days[6]/[22]/[37]`、b09 `[21]`、b10 `[4]`、b11 `[7]/[22]/[37]`）
经复核**全部是我探针的两处 bug**：①把时区写死成 +08:00（实际 b08 是 +10:00、b09 是 −05:00、b10 是 +00:00）；
②用朴素算术代替 `swe_jdut1_to_utc`。改用「每例自己的 zone」+ 规则 `floor(秒 + 0.5)` 复核后逐条符合，
例如 2008-08-07 立秋 `jieqiJdn=2454685.6362328893` → 秒 10.52 → +0.5 = 11.02 → **11**，与金标 `11:16:11` 一致。
⇒ 不要为 calendar 写任何特殊取整分支。

## 2. 我们要改的三处（Rust）

1. `rust/horosa-bazi/src/bazi_calendar.rs:329 solve_term`：**逐字复刻** `BirthJieQi.approach`
   （`project/astropy/astrostudy/jieqi/BirthJieQi.py:78-96`）：
   - seed = 节气起始日（`JieQiLon[*]['start']` 的月/日）**本地 0 点**的 jd；
   - 循环体：`sun = swe_calc_ut(jd, SUN, SEDEFAULT_FLAG)`；`delta = distance(target_lon, sun.lon)`；
     `jd = jd + delta / sun.lonspeed`；立刻做 `jd = fromJD_roundtrip(jd, tz).jd`；
     用**刚算出的 delta** 判断 `abs(delta) > 0.0003` 决定是否继续；
   - 返回最后一次 `fromJD_roundtrip` 的 jd。
   我们当前实现是「jd += delta/speed 后就用旧 delta 判退」，且不做 fromJD 往返 —— 与 legacy 差 0.06–0.38 秒，
   正好落在 0.0003°（≈26 秒）的判据带里，足以把整秒推到另一侧。
2. 新增 `fromJD_roundtrip`（等价 flatlib `Datetime.fromJD`）与 `civil_from_jd_local`（等价
   `toCNString`）：后者直接调用已有的绑定 `rust/horosa-ephe/src/lib.rs:116 swe_jdut1_to_utc`
   （既有调用点 `lib.rs:567`），秒按截断取整；`advance = 0.5/86400` **只用于 time 串，不回写 jd**。
3. **所有 kind 用同一条渲染规则**（`nongli/bazi/ziwei/liureng-gods/astrology/calendar/...`）：
   `jieqiTime` = `cnTimeRounded` 语义（见 1.2）。`BirthJieQi.approach` 与 `YearJieQi.approach`
   的 fast 路径**逐字相同**（已比对 `project/astropy/astrostudy/jieqi/BirthJieQi.py:78-96` 与
   `YearJieQi.py:111-140`，连注释都一样，求解目标就是节气黄经本身、没有 `+1/7200` 偏移），
   所以 calendar **不需要任何特殊分支**，只是它的 jd 来自 `/jieqi/year` 那条链。
   时区必须取**每个样本自己的** `params.zone`（b08=+10:00 悉尼、b09=-05:00、b10=+00:00，写死 +08:00 会差整小时）。

## 3. 验收口径

- 复算真值用固定核心自带的 Python（**只读**，别改快照）：
  `.artifacts/jieqi-ref-probe3.py` + `.runtime/core/90269b7e14.../python/python.exe`（工作目录必须是快照根，
  `sys.path` 加 `project`、`project/flatlib-ctrad2`、`project/astropy`）。
- Rust 侧对同一批 jd 必须给出**逐字符相同**的时间串；随后 `cargo xtask verify-goldens --type A`
  5 个 kind 全 PASS，且全量 1,168 例只剩 B/C 类差异。
- 若某例仍差 1 秒，先比对 jd 的 `%.17g`（Rust 与 legacy 各打印一次），**不允许**用取整开关去凑。

## 4. 星历数据一致性（已核实）

legacy 的 .se1 在 `project/flatlib-ctrad2/flatlib/resources/swefiles`（157 个文件，含 `fixstars.cat`、`seas_*.se1`）；
本仓打包目录 `web/src-tauri/resources/ephe` 是同名同集合。两边都走 `swe_set_ephe_path` 指针，flag 都是
`SEFLG_SWIEPH | SEFLG_SPEED`（`flatlib/ephem/swe.py:65 SEDEFAULT_FLAG`、`sweObject` 走 `calc_ut`）⇒ 位置可逐位对齐。
