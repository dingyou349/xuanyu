# kinwuzhao（五兆）移植台账 — 唯一真值

金标 `rust/server-rs/tests/goldens/wuzhao.json.gz`（32 例）。入口 `webwuzhaosrv.py:pan`（`/wuzhao/pan`）。

## 参考源（.runtime/core/…/project/）

| 文件 | 行数 | 已读 | 状态 |
|---|---|---|---|
| `astropy/websrv/webwuzhaosrv.py` | 803 | ✅ 全文 | normalize/sections/classic_rows/snapshot 语义已录 |
| `astropy/websrv/wuzhao_classics.py` | 1336 | ❌ | enrich() → 断辞/君子小人/纳甲/神煞/行神/六神 层 |
| `astropy/websrv/wuzhao_leizhan.py` | 1011 | ❌ | leizhan() 类占九门 + MEN_ORDER |
| `vendor/kinwuzhao/kinwuzhao.py` | 785 | ✅ 全文 | 核心引擎（全部类/函数语义下录） |
| `vendor/kinwuzhao/config.py` | 283 | ⚠️ 签名 | gangzhi/gangzhi1/lunar_date_d/jiazi/liujiashun_dict/find_lunar_*（与 kinjinkou 同族） |
| `vendor/kinwuzhao/jieqi.py` | 375 | ⚠️ 签名 | jq(y,m,d,h,min) → 节气名（ecliptic_lon 数值法） |
| `vendor/kintaiyi/src/kintaiyi/kinliuren.py` | 2010 | ❌ | **仅 `Liuren(jq,cm,gz1,gz2).result_m(0)["地轉天盤"]`（地支→天盘地支）** |

## websrv 请求/响应（已读毕）

- 请求 data：year/month/day/hour/minute(+date,time),after23NewDay=1,lateZiHourUseNextDay=1,mode∈MODE_LABELS(ganzhi默认；day/hour/minute/tang/dunhuang/qian/zhushu),number(0-90,>9→%9),manualSplits(6数),extras{castSeed,shifaVariant(guayi/jiaolu),qianThrows,qianAuto,zhaoNums,xingshenMonth(lunar|jieqi),mingZhi,gender}
- `ganzhi = config.gangzhi(y,m,d,h,min,after23,late_zi)` → 5柱[年月日时分]（含分柱！分柱=五狗遁分钟柱）
- `solar_term = jieqi.jq(...)`；`lunar = config.lunar_date_d` → {年,農曆月,月,日}；`lunar_month=農曆月[0]`(正月→正…)
- `_calculate(mode,...)`：ganzhi→`gangzhi_paipan(ganzhi,number,jq,cm)`(gz1=时,gz2=分);day→five_zhao_paipan(num,jq,cm,月柱,日柱);hour→(日柱,时柱);minute→(时柱,分柱);tang→WuzhaoDivination(jq,cm,日柱,时柱);dunhuang/qian/zhushu→_assemble_from_nums(nums,jq,cm,日柱,时柱)
- raw={兆,木鄉,火鄉,土鄉,金鄉,水鄉} 每宫：{宮位,旺相,宮位1,數字,五行,六獸,六獸死,六獸害,六親,孤,虛,關,籥,將軍}
- positions normalize：palace=宮位1,prosperity=旺相,number,element=五行,beast=六獸,relation=六親,flags=[孤虛關籥將軍六獸死六獸害 非空]；rows=宫位/旺相/数字/五行/六兽/六亲/特殊
- normalized 全键：source,engine,mode,modeLabel,number,manual,manualSplits,dateStr,timeStr,solarTerm,lunarDate{raw,text="年+月+日"},ganzhi{year,month,day,hour,minute,raw},upperGanzhi,lowerGanzhi,positions,raw,shifaVariant,shifaVariantLabel,shifaDetail(null 旧法),qianThrows,qianAuto,zhaoNums,xingshenMonth,mingZhi,gender,capabilities{inputs,modes,shifaVariants,outputs},classic,sections,snapshot
- sections = 起盘(起盘时间/起盘方式/报数/节气/农历/年月日时分柱)+揲筮(揲筮模式/手动六数/上柱/下柱/*shifaDetail rows)+6位段(label=兆/木乡…乡土化)+特殊标记；keys=[qipan,shishi,zhao,muxiang,huoxiang,tuxiang,jinxiang,shuixiang,flags]；classic_rows 追加 断辞/君子小人/纳甲/神煞/行神/类占；snapshot=纯文本段拼接

## 引擎语义（kinwuzhao.py 已录毕）

- POSITIONS=[(巽宮,兆),(震宮,木鄉),(離宮,火鄉),(中宮,土鄉),(兌宮,金鄉),(坎宮,水鄉)]
- NUM_TO_ELEMENT{1水2火3木4金5土}；relation=六亲(尅我→官鬼,我尅→妻財,比和→兄弟,生我→父母,我生→子孫) via wuxing_relation_2
- 六獸 ORDER=[青龍,朱雀,螣蛇,勾陳,白虎,玄武]；DAY_GAN_TO_BEAST{甲乙→青龍,丙丁→朱雀,戊己→勾陳,庚辛→白虎,壬癸→玄武}；WEAKNESS{青龍:坤死兌害,朱雀:坎死巽害,螣蛇:坎死巽害,勾陳:巽死巽害,白虎:坎死離害,玄武:巽死震害}（gong_char=宮位首字）
- GUXU：日柱干支所在六甲旬+干阴阳 → 孤/虛支→ZHI2GUA宫(子坎,寅卯震,辰巳巽,午離,申酉兌,戌亥乾,丑未中)；GUXU_DATA per-旬表（旬序甲子→孤戌虛辰/亥巳 等，已录）
- GENERAL_MAP：支→{子酉午卯}循环（index%4）
- 關籥：SOLAR_TERMS_BY_SEASON 6节气组→{關,籥}支（立春-穀雨:丑/巳,立夏-芒種…夏至-大暑:辰/申,立秋-霜降:未/亥,立冬-大寒:戌/寅）→ 经 kinliuren 地轉天盤 inverse 查支→宫；將軍=GENERAL_MAP[gz2支]→同样反查
- 旺相：JIEQI_GROUPS 8组×TRIGRAMS 旋轉 → WANGXIANG 王相胎沒死囚廢休（中→坤）
- _mod5_nonzero：%5 餘0→5；gangzhi_calculation：Σ jz2num（干支→1..60)+整数 → mod5
- gangzhi_paipan parts: 兆=[y,m,d,h,mi,num],木鄉=[m,d,h,mi,num],火鄉=[d,h,mi,num],土鄉=[h,mi,num],金鄉=[mi,num],水鄉=[num]
- 随机法(tang/five_zhao/day/hour/minute)用真随机→金标必为 ganzhi 法（否则不可回放——核对所有 32 例 mode）

## 待办

1. config.py 读毕（gangzhi 5柱含分柱、lunar_date_d、liujiashun_dict、jiazi、wuxing_relation_2、Ganzhiwuxing）→ kinwuzhao crate
2. jieqi.jq：ecliptic_lon+iteration 数值节气 → 对照 xuanyu_lib 现成节气（taiyi 已用）
3. kinliuren.Liuren(jq,cm,gz1,gz2).result_m(0)["地轉天盤"] —— 2010 行，只须天盘映射（kinliuren 同 kintaiyi 包内版；读 result_m 取地轉天盤构造的最小路径）
4. wuzhao_classics.enrich + leizhan.leizhan + classic_rows/sections/snapshot —— 最大头
5. 表导出：config 内嵌表 + classics/leizhan 文本表 → data/tables.json 机械生成
6. contract/wuzhou.rs → 32/32 → MIGRATED

---

# 实现状态：完成（wuzhao 32/32）

金标 `rust/server-rs/tests/goldens/wuzhao.json.gz` **32/32 逐字段相等**（含 `classic`、`classic.leizhan`、
`classic.leizhanOrder`、`sections`、`snapshot`、`capabilities`）。验证两处：

1. 本 crate：`cargo test --offline --manifest-path rust/kinwuzhao/Cargo.toml`
   （`tests/stage_ab.rs` 分柱/节气/农历 + positions.raw；`tests/stage_c.rs` 装配层；
   `tests/stage_all.rs` 整盘全量 `got == expected`）。
2. 契约层：`rust/xuanyu-engine/src/contract/wuzhao.rs` 的 `wuzhao_goldens`
   （`goldens::assert_kind("wuzhao", legacy)`，走真实 `Validated`/`validate` 路径）。

## 源码→文件对照

| 参考源（行数为实测） | 目标 |
|---|---|
| `astropy/websrv/webwuzhaosrv.py` 803 | `src/srv.rs`（`pan`/normalize/sections/classic_rows/snapshot/capabilities/八模式） |
| `vendor/kinwuzhao/kinwuzhao.py` 785 | `src/engine.rs`（POSITIONS/六兽/六亲/孤虚/關籥/將軍/旺相/`gangzhi_paipan`/`five_zhao_paipan`） |
| `vendor/kinwuzhao/config.py` 283 | `src/config.rs`（五柱含分柱/`lunar_date_d`/`jiazi`/五虎遁·五鼠遁·五狗遁/liujiashun） |
| `vendor/kinwuzhao/jieqi.py` 375 | `src/jieqi.rs`（`jq`；交节表用 `xuanyu_lib::traditional_solar_terms`） |
| `vendor/kintaiyi/src/kintaiyi/kinliuren.py` 2010（仅 172-213） | `src/engine.rs` 的 `sky2earth` 位移实现 |
| `astropy/websrv/wuzhao_classics.py` 1172 | `src/classics.rs`（`enrich` 全层） |
| `astropy/websrv/wuzhao_duanci.py` 819 | `src/classics.rs` + `data/tables.json`（duanci 模块表） |
| `astropy/websrv/wuzhao_leizhan.py` 933 | `src/leizhan.rs`（九门 + `MEN_ORDER`） |

## 数据表

`data/tables.json`（109 KB，三模块 111/59/77 项）由 `scripts/wuzhao-tables/gen.py` 机械生成
（按文件路径加载三个 `.py`，避开 `websrv/__init__.py` 的 cherrypy 依赖；只导非可调用模块级对象；
tuple 键按 `\u0001` 连接；`sort_keys=False` 保留 Python dict 迭代顺序）。
`src/tables.rs` 用 `include_str!` + `LazyLock` 加载，查找跨模块回退（旧 `wuzhao_classics.py`
有 `from .wuzhao_duanci import *`，同一张表可能落在 `duanci`）。
**二维表有两种形状**：扁平复合键（`"木\u0001火"`，用 `flat2`）与嵌套（`{兆:{旺:色}}`，用 `d2`），
误用会静默查空。

## 保真复刻的人为缺陷（勿"修正"）

1. `gender`/`mingZhi`/`xingshenMonth` 恒为空/`lunar`：`pan()` 的 `data` 只含五兆请求体字段，
   契约层只透传 `number`（`webwuzhaosrv.py:340-352`）。
2. 六兽按**分柱天干**起（不是日干）、孤虚判分柱：`kinwuzhao.py:713`、`:726-729`。
3. `_lunar_month_num` 月名表 `['正','二',…,'十一','十二']` ⇒「腊月/冬月」→0 → 回落月建：
   `webwuzhaosrv.py:519-531`。
4. 卜六亲「行年·年立」`pending` 的运算符优先级缺陷（缺年命支时 gender 被吞）：
   `wuzhao_leizhan.py:896-897`。
5. 纳甲段空亡只取本位 `xiangKongwang+kongwang`（非旬空亡全表）：`webwuzhaosrv.py:360`；
   神煞段 `branches` 覆盖 `branch`：`:381-384`。
6. `jieqi.jq` 交节表按 `zone="+00:00"` 生成（旧核心把本地墙钟当 UT）：`jieqi.py:100-155`。

## 未回放分支（如实声明）

金标 32 例 request 里**没有** `mode` 键 ⇒ 全部 `ganzhi` 默认法，deterministic、可回放。
`tang`/`dunhuang`/`qian`/`zhushu`（`random.Random`）与 `five_zhao_paipan` 的随机分支、
`number>9 → %9`、`manual` 手动六数、`extras` 全字段等路径**无金标可证**；
`src/rng.rs` 已按 CPython MT19937 位级复刻（`init_by_array`/`getrandbits`/`_randbelow`/`randint`），
但未与 Python oracle 逐值对拍，故不计入 32/32 结论。

## 接线（由 Lead 统一做）

```toml
# rust/xuanyu-engine/Cargo.toml [dependencies]
kinwuzhao = { path = "../kinwuzhao" }
```
```rust
// rust/xuanyu-engine/src/contract/mod.rs
pub mod wuzhao;                    // 与 shusuan_kinastro 同级
```
```rust
// has_legacy() 增加 "wuzhao"；calculate_legacy_at() 增加分支：
"wuzhao" => crate::contract::wuzhao::legacy(v),
```
`wuzhao::legacy(&Validated) -> Result<Value, ContractError>` 已就绪并已用真实 `Validated`
路径跑过 32/32；接线后无需任何改动。

