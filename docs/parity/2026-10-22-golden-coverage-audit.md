# 金标覆盖底账：40 kinds × bff goldens × 旧 BFF 端点

日期：2026-10-22

口径：只读。金标由 `scripts/generate-bff-goldens.py` 离线录制（旧 Spring BFF `/api/v1/charts/calculate`），运行时零 Java/Python；本底账只解压读取 `rust/server-rs/tests/goldens/*.json.gz`，不重录、不改金标、不编译 Rust。所有数字由 `scripts/audit/golden-coverage.mjs` 打印，可逐项复现。

## 0. 结论

- 契约 `CATALOG` 共 **40** 个 kind（`rust/horosa-contract/src/lib.rs:253-299`），但注释写「39 条」（:252）——实际 40 条，注释已漂移。
- 金标 **39** 个 kind 文件、**779** 个用例，与 `SUMMARY.json` 的 779 例一一对上；全部 `deterministic=true`；仅 1 条负例（`secondary/b01-tloc` → HTTP 400 `INVALID_INPUT`）。
- `bff_goldens::MIGRATED` 登记 **39** 个 kind（`rust/server-rs/tests/bff_goldens.rs:21-28`），与金标文件集合完全一致；差集只有一个 `lingqijing`：有契约、有 `has_legacy`、有分派，**没有金标、也不在 MIGRATED**。
- 旧 BFF 端点侧 162 条：GOLDEN 21（映射 22 个 kind）、MISSING 20、NATIVE 11、NATIVE-ALIAS 16、N/A 94（`.artifacts/endpoint-coverage.json`，generatedAt 2026-10-22T15:05:59Z）。
- 断言建议共 157 条路径，实测存在 156 条；唯一缺失项就是没有金标的 `lingqijing`。

## 1. 方法与可复现命令

- 脚本：`scripts/audit/golden-coverage.mjs`。数据源三处：`rust/horosa-contract/src/lib.rs` 的 CATALOG、`rust/server-rs/tests/goldens/{SUMMARY.json,*.json.gz}`、`.artifacts/endpoint-coverage.json`。
- 复现（只读，不写任何源码/金标）：
  ```bash
  node scripts/audit/golden-coverage.mjs            # 打印三张表
  node scripts/audit/golden-coverage.mjs --write    # 另写 .artifacts/golden-coverage.json（54KB，机读底账）
  ```
- 脚本内的断言路径清单（`ASSERTIONS`）是「结论字段」的人工挑选版，脚本对每条做存在性校验并取首例值；因此表里的「实测值」不是手抄，而是脚本回显。
- 金标文件形态（`SUMMARY.json` 与单 kind）：`{kind,coreFingerprint,generatedAt:"2026-10-19T08:12:59.912476+00:00",deterministic,cases:[{id,request,status,response}]}`；`request.name` 固定为 `golden-<kind>-<caseId>`（`scripts/generate-bff-goldens.py:243`）。
- 目录里另有一个 `modules-catalog.json.gz`，是旧 BFF `/api/v1/modules` 的目录快照（39 条，**不含 lingqijing**），不是 kind 金标，脚本按 `SKIP` 排除。

## 2. 40 kinds 总表（kind | 用例 | HTTP 状态 | deterministic | 已覆盖端点 | 建议断言字段（首例实测） | 缺口）

| kind | 用例 | HTTP | det | 已覆盖端点 | 建议断言字段 | 缺口 |
| --- | ---: | --- | --- | --- | --- | --- |
| `astrology` | 19 | 200×19 | 是 | `/chart` | `chart.zodiacal`=Tropical；`chart.hsys`=Whole Sign；`chart.objects.0.id`=LifeMasterDeg74 | P2 |
| `bazi` | 8 | 200×8 | 是 | `/bazi/direct` | `bazi.fourColumns.year.stem.cell`=己；`bazi.fourColumns.day.stem.cell`=丙；`bazi.nongli.dayGanZi`=丙寅 | P1 |
| `ziwei` | 12 | 200×12 | 是 | `/ziwei/birth` | `chart.lifeHouseIndex`=7；`chart.wuxingJuText`=土五局；`chart.lifeMaster`=武曲 | P2 |
| `qimen` | 132 | 200×132 | 是 | `POST /api/v1/charts/calculate`（kind 级） | `selected.干支`=己巳年丙子月丙寅日甲午時；`selected.排局`=陽遁二局上元；`selected.節氣`=小寒 | P1 |
| `lingqijing` | 0 | — | 否 | `predict/native` `lingqijing/pan`（无金标） |  | **P0** |
| `taiyi` | 60 | 200×60 | 是 | `POST /api/v1/charts/calculate`（kind 级） | `taiyiPalace`=艮；`taiyiNum`=3；`homeCal`=33 | P1 |
| `jinkou` | 27 | 200×27 | 是 | `POST /api/v1/charts/calculate`（kind 级） | `difen`=子；`yuejiang`=丑；`zhanshi`=午 | P1 |
| `wangji` | 12 | 200×12 | 是 | `POST /api/v1/charts/calculate`（kind 级） | `raw.正卦`=大過；`raw.運卦`=姤；`raw.世卦`=巽 | P1 |
| `wuzhao` | 32 | 200×32 | 是 | `POST /api/v1/charts/calculate`（kind 级） | `mode`=ganzhi；`upperGanzhi`=甲午；`positions.0.palace`=巽 | P1 |
| `taixuan` | 17 | 200×17 | 是 | `POST /api/v1/charts/calculate`（kind 级） | `taixuan.guaNumber`=3121；`taixuan.zhou`=3121；`taixuan.gua.name`=翕 | P1 |
| `jingjue` | 17 | 200×17 | 是 | `POST /api/v1/charts/calculate`（kind 级） | `jingjue.key`=424；`jingjue.divider`=14；`jingjue.gua.name`=丁 | P1 |
| `shenyishu` | 12 | 200×12 | 是 | `POST /api/v1/charts/calculate`（kind 级） | `shenyishu.total`=199；`shenyishu.pillars.0.code`=70；`shenyishu.digitGua.0.gua`=艮 | P1 |
| `shaozi` | 12 | 200×12 | 是 | `POST /api/v1/charts/calculate`（kind 级） | `shaozi`={18}；`dateStr`=1990-01-01；`sections.0.title`=起盘 | P1 |
| `tieban` | 12 | 200×12 | 是 | `POST /api/v1/charts/calculate`（kind 级） | `pillars.0.ganzhi`=己巳；`tieban.methodLabel`=扣入法；`startAge`=0 | P1 |
| `fendjing` | 12 | 200×12 | 是 | `POST /api/v1/charts/calculate`（kind 级） | `fendjing`={10}；`dateStr`=1990-01-01；`sections.0.title`=起盘 | P1 |
| `beiji` | 12 | 200×12 | 是 | `POST /api/v1/charts/calculate`（kind 级） | `beiji.keValue`=5；`beiji.keLabel`=正一刻；`beiji.verseCount`=2281 | P1 |
| `nanji` | 12 | 200×12 | 是 | `POST /api/v1/charts/calculate`（kind 级） | `nanji`={14}；`dateStr`=1990-01-01；`sections.0.title`=起盘 | P1 |
| `chunzi` | 12 | 200×12 | 是 | `POST /api/v1/charts/calculate`（kind 级） | `chunzi`={23}；`dateStr`=1990-01-01；`sections.0.title`=起盘 | P1 |
| `xianqin` | 12 | 200×12 | 是 | `POST /api/v1/charts/calculate`（kind 级） | `xianqin`={9}；`dateStr`=1990-01-01；`sections.0.title`=起盘 | P1 |
| `qizhengkin` | 12 | 200×12 | 是 | `POST /api/v1/charts/calculate`（kind 级） | `qizheng`={11}；`title`=七政四余；`sections.0.title`=起盘 | P1 |
| `geomancy` | 18 | 200×18 | 是 | `POST /api/v1/charts/calculate`（kind 级） | `reading.judge.nameZh`=大吉；`reading.primaryHouse`=1；`reading.ascendantSign`=Aquarius | P1 |
| `liureng-gods` | 12 | 200×12 | 是 | `/liureng/gods` | `liureng.gods.禄勋`=[1]；`liureng.gods.日德`=[1]；`liureng.xun.旬首`=甲子 | P2 |
| `india` | 8 | 200×8 | 是 | `/india/chart` | `chart.zodiacal`=Sidereal；`chart.houses.0.id`=House2；`lots.0.id`=Pars Eros | P1 |
| `germany` | 19 | 200×19 | 是 | `/germany/midpoint` | `midpoints.0.idA`=Sun；`midpoints.0.idB`=Kronos；`midpoints.0.lon`=0.5806946162185227 | P2 |
| `analysis` | 19 | 200×19 | 是 | `/astroextra/analysis` | `patterns.0.label`=Sign Stellium；`patterns.0.type`=stellium_sign；`distribution.elements`={4} | P2 |
| `harmonic` | 24 | 200×24 | 是 | `/astroextra/harmonic` | `harmonic`=9；`positions.0.lon`=4.269889407549272；`chart.params`={10} | P2 |
| `draconic` | 19 | 200×19 | 是 | `/astroextra/draconic` | `nodeLon`=318.45263614335977；`positions.0.lon`=322.0217960130346；`chart.params`={9} | P2 |
| `relocation` | 14 | 200×14 | 是 | `/astroextra/relocation` | `relocLat`=31n12；`relocLon`=121e30；`chart.params.relocation`=true | P2 |
| `secondary` | 16 | 200×15 400×1 | 是 | `/astroextra/progressions` | `target.jd`=2461315.6666666665；`ageDays`=13423；`methods.0.method`=secondary | P2 |
| `synastry` | 12 | 200×12 | 是 | `/modern/relative` | `inner.chart.objects.0.lon`=15.39824269897747；`outer.chart.objects.0.lon`=1.4847109113724781；`inner.params`={15} | P2 |
| `composite` | 12 | 200×12 | 是 | `/modern/relative` | `chart.objects.0.lon`=17.038099441900556；`params.birth`=1990-01-01 12:00:00；`params.hsys`=0 | P2 |
| `profection` | 16 | 200×16 | 是 | `/predict/profection` | `date`=2026-10-02 12:00:00；`chart.objects.0.lon`=24.011526539743954；`lots.0.id`=Pars Spirit | P2 |
| `solararc` | 16 | 200×16 | 是 | `/predict/solararc` | `date`=2026-10-02 12:00:00；`chart.objects.0.lon`=6.1768149161846395；`lots.0.id`=Pars Spirit | P2 |
| `solarreturn` | 16 | 200×16 | 是 | `/predict/solarreturn` | `date`=2027-01-01 11:37:32；`pos.lat`=39.9；`chart.objects.0.lon`=1.7198262392737182 | P2 |
| `lunarreturn` | 16 | 200×16 | 是 | `/predict/lunarreturn` | `date`=2026-10-21 18:16:11；`chart.objects.0.lon`=2.3240538687350107；`dirChart`={9} | P2 |
| `planetaryarc` | 22 | 200×22 | 是 | `/predict/planetaryarc` | `arcSource`=Moon；`date`=2026-10-02 12:00:00；`chart.objects.0.lon`=0.17820976672169309 | P2 |
| `zodiacalrelease` | 28 | 200×28 | 是 | `/predict/zr` | `zr.0.sign`=Aries；`zr.0.days`=5400；`zr.0.sublevel.0.sign`=Aries | P2 |
| `nongli` | 12 | 200×12 | 是 | `/nongli/time` | `dayGanZi`=丙寅；`monthGanZi`=丙子；`jiedelta`=大雪后第26天 | P2 |
| `calendar` | 12 | 200×12 | 是 | `/calendar/month` | `days.0.year`=己巳；`days.0.month`=腊月；`days.0.dayInt`=5 | P2 |
| `chart3d` | 24 | 200×24 | 是 | `/chart3d/state` | `bodies.0.id`=Sun；`bodies.0.lon`=280.47443215639436；`aspects.0.aspect`=0 | P2 |

缺口分级：**P0** = 无金标且契约已声明；**P1** = 有金标但端点面/样本数不足以证明「完全一致」；**P2** = 金标齐、端点有对照，仅剩样本宽度问题。

## 3. 结论字段详解（断言可直接落到测试）

**`bazi`**（8 例，{"200":8}）
  - `bazi.fourColumns.year.stem.cell` = `己`（年柱天干）
  - `bazi.fourColumns.day.stem.cell` = `丙`（日主）
  - `bazi.nongli.dayGanZi` = `丙寅`（农历日干支）
  - `bazi.direction.1.age` = `18`（大运起运年龄）
**`ziwei`**（12 例，{"200":12}）
  - `chart.lifeHouseIndex` = `7`（命宫索引）
  - `chart.wuxingJuText` = `土五局`（五行局）
  - `chart.lifeMaster` = `武曲`（命主）
  - `chart.houses.0.name` = `交友宫`（首宫名）
  - `patterns.0.name` = `铃贪格`（格局名）
**`qimen`**（132 例，{"200":132}）
  - `selected.干支` = `己巳年丙子月丙寅日甲午時`（四柱干支）
  - `selected.排局` = `陽遁二局上元`（局式）
  - `selected.節氣` = `小寒`（节气）
  - `selected.值符值使.值符星宮` = `[2]`（值符星/宫）
  - `selected.值符值使.值使門宮` = `[2]`（值使门/宫）
**`taiyi`**（60 例，{"200":60}）
  - `taiyiPalace` = `艮`（太乙落宫）
  - `taiyiNum` = `3`（太乙数）
  - `homeCal` = `33`（主算）
  - `awayCal` = `10`（客算）
  - `kingbase` = `寅`（君基）
  - `hostGuestRule` = `主將囚，不利主`（主客断语）
**`astrology`**（19 例，{"200":19}）
  - `chart.zodiacal` = `Tropical`（黄道制）
  - `chart.hsys` = `Whole Sign`（宫制）
  - `chart.objects.0.id` = `LifeMasterDeg74`（首星体）
  - `chart.objects.0.lon` = `0.7100337338994956`（首星体经度）
  - `chart.houses.0.sign` = `Aries`（首宫星座）
  - `lots.0.id` = `Pars Spirit`（首阿拉伯点）
**`chart3d`**（24 例，{"200":24}）
  - `bodies.0.id` = `Sun`（首天体）
  - `bodies.0.lon` = `280.47443215639436`（首天体经度）
  - `aspects.0.aspect` = `0`（首相位）
  - `orbits` = `{10}`（轨道表）
**`germany`**（19 例，{"200":19}）
  - `midpoints.0.idA` = `Sun`（中点A）
  - `midpoints.0.idB` = `Kronos`（中点B）
  - `midpoints.0.lon` = `0.5806946162185227`（中点经度）
  - `tnp.0.id` = `Cupido`（TNP首项）
  - `aspects` = `{39}`（中点相位表）
**`calendar`**（12 例，{"200":12}）
  - `days.0.year` = `己巳`（首日年干支）
  - `days.0.month` = `腊月`（首日农历月）
  - `days.0.dayInt` = `5`（首日初几）
  - `prevDays.0.birth` = `1989-12-31 11:42:42`（前序首日）
**`nongli`**（12 例，{"200":12}）
  - `dayGanZi` = `丙寅`（日干支）
  - `monthGanZi` = `丙子`（月干支）
  - `jiedelta` = `大雪后第26天`（节气偏移）
  - `dayOfWeek` = `1`（星期）
  - `direct.directAge` = `8.338260030864198`（童限）
**`secondary`**（16 例，{"200":15,"400":1}）
  - `target.jd` = `2461315.6666666665`（目标儒略日）
  - `ageDays` = `13423`（年龄天数）
  - `methods.0.method` = `secondary`（推运法）
  - `methods.0.progressedDate.date` = `1990-02-07`（推运日）
**`zodiacalrelease`**（28 例，{"200":28}）
  - `zr.0.sign` = `Aries`（首释放星座）
  - `zr.0.days` = `5400`（主段天数）
  - `zr.0.sublevel.0.sign` = `Aries`（首子段星座）
  - `zr.0.sublevel.10.truncated` = `true`（末段截断标记）

补充几个容易写错的形状：`germany.midpoints[0]={lon,signlon,sign,idA,idB}`（不是 `a`/`b`，首例 `lon=0.5806,idA="Sun",idB="Kronos"`）；`composite` 不是 `{inner,outer}` 结构，而是单张盘 `{params,chart,receptions,...,aspects}`（`chart.objects[0].lon=17.038`），只有 `synastry` 才是 `{inner,outer}`；`zodiacalrelease.zr[0]` 的 `sublevel` 有 11 段、末段带 `truncated:true`；`qizhengkin.result` 没有 `chart` 键（19 键，见下表 `qizheng` 对象）。

`tarot` 不在 CATALOG（`rust/horosa-contract/src/lib.rs:252-299` 无此 kind），金标也不含它，因此「结论字段」只能锚在 crate 内的原版 oracle：`rust/horosa-tarot/test-data/` 共 21 个 `*-original-oracle.json`（如 `tarot-draw-original-oracle.json` 的 `cases[0]={seed,spreadType,opts,expected:[{position,cardId,isReversed}]}`，429 例），由 `include_str!` 在单测里比对（`rust/horosa-tarot/src/tarot_draw_engine.rs:436-439,475`，全 crate 18 处）。这是「源码级金标」，不是 BFF 输出金标。

## 4. 端点侧交叉（旧 BFF 162 端点）

GOLDEN 21 条（旧 BFF 路径 → kind）：

| 旧 BFF 端点 | Controller | kind |
| --- | --- | --- |
| `/astroextra/analysis` | AstroExtra | `analysis` |
| `/astroextra/progressions` | AstroExtra | `secondary` |
| `/astroextra/harmonic` | AstroExtra | `harmonic` |
| `/astroextra/draconic` | AstroExtra | `draconic` |
| `/astroextra/relocation` | AstroExtra | `relocation` |
| `/germany/midpoint` | GermanyTech | `germany` |
| `/india/chart` | IndiaChart | `india` |
| `/modern/relative` | ModernChart | `synastry` `composite` |
| `/predict/solararc` | Predictive | `solararc` |
| `/predict/planetaryarc` | Predictive | `planetaryarc` |
| `/predict/solarreturn` | Predictive | `solarreturn` |
| `/predict/lunarreturn` | Predictive | `lunarreturn` |
| `/predict/profection` | Predictive | `profection` |
| `/predict/zr` | Predictive | `zodiacalrelease` |
| `/calendar/month` | Calendar | `calendar` |
| `/chart3d/state` | Chart3D | `chart3d` |
| `/chart` | Chart | `astrology` |
| `/liureng/gods` | LiuReng | `liureng-gods` |
| `/nongli/time` | Nongli | `nongli` |
| `/bazi/direct` | PaiBaZi | `bazi` |
| `/ziwei/birth` | ZiWei | `ziwei` |

21 条端点只映射 22 个 kind（`/modern/relative` 一条对 synastry+composite），其余 kind 只能靠 `/api/v1/charts/calculate` 的 kind 级金标证明。

MISSING 20 条（`kinds` 为空 → 无契约命中；归属为人工语义判断）：

| 旧 BFF 端点 | Controller | 归属 kind | 依据 |
| --- | --- | --- | --- |
| `/astroextra/returns` | AstroExtra | `solarreturn` / `lunarreturn` | 返照族；无独立 kind，由两个 return kind 承接 |
| `/astroextra/planetreturn` | AstroExtra | （无 kind） | 行星返照；CATALOG 无 kind |
| `/calc/azimuth` | Calc | （无 kind） | 通用坐标工具 |
| `/calc/cotrans` | Calc | （无 kind） | 通用坐标转换 |
| `/calc/formula` | Calc | （无 kind） | 通用公式求值 |
| `/calc/calculate` | Calc | （无 kind） | 通用计算入口 |
| `/common/naying` | Comm | `bazi` | 纳音；bazi.result.bazi.fourColumns.*.naying 已含 |
| `/common/pithy` | Comm | （无 kind） | 断语库查询 |
| `/predict/persianchart` | Predictive | （无 kind） | 波斯占星；CATALOG 无 kind |
| `/predict/givenyear` | Predictive | （无 kind） | 给定年推运；由 profection/solararc 承接但无同名 kind |
| `/predict/pd` | Predictive | （无 kind） | 主限法；Rust 端点已存在（horosa-service/src/lib.rs:91）但无 CATALOG kind |
| `/predict/pdchart` | Predictive | （无 kind） | 主限盘；同上 |
| `/predict/pd3d` | Predictive | （无 kind） | 主限 3D；同上 |
| `/predict/pdpoles` | Predictive | （无 kind） | 主限极点；同上 |
| `/gua/desc` | Gua | （无 kind） | 卦辞；CATALOG 无 kind |
| `/gua/meiyi` | Gua | （无 kind） | 美易；CATALOG 无 kind |
| `/jieqi/year` | JieQi | `calendar` / `nongli` | 节气年；两 kind 均含年干支/年节气 |
| `/liureng/runyear` | LiuReng | `liureng-gods` | 六壬流年；liureng-gods 同源 |
| `/planetarium/state` | Planetarium | `chart3d` | 星象厅 3D 状态；chart3d 同源 |
| `/qizheng/moira` | QizhengMoira | `qizhengkin` | 七政四余 Moira 盘；qizhengkin 同源 |

- 20 条里只有 6 条能挂到现有 kind（返照族、纳音、节气年、六壬流年、星象厅、七政 Moira），其余 14 条是「旧后端有、新契约无」：`/calc/*` 4 条（坐标/公式工具）、`/predict/pd*` 4 条（主限法）、`/predict/persianchart`、`/predict/givenyear`、`/gua/desc`、`/gua/meiyi`、`/common/pithy`、`/astroextra/planetreturn`。
- `/predict/pd` 已在 Rust 侧存在（`rust/horosa-service/src/lib.rs:91`），属「实现有、契约无、金标无」的悬空实现，最容易被误判为已对齐。
- 18 个技法 kind 的 CATALOG path（`/qimen/pan`、`/taiyi/pan`、…、`/geomancy/reading`）在旧 BFF 端点表里**一行都没有**（脚本末行输出），说明这些 kind 从未有过「端点级」对照，只有 `/charts/calculate` 的 kind 级金标。

## 5. bff_goldens 的生成口径与核心指纹

- 录制器（`scripts/generate-bff-goldens.py`）：先 `GET /api/v1/health` 且要求 `coreConfigured`（:223-226），再 `GET /api/v1/modules` 取 kind 目录（:227-229），`--kinds` 可做子集（:230-235）；逐例 `POST /api/v1/charts/calculate`，请求体 `{kind,name,params}`（:243）；每 kind 末尾重跑首例做 determinism 探测并如实记录（:247-250）；输出确定性 gzip（`mtime=0`,`compresslevel=9`,`indent=1`，:208-213），并剔除 `calculatedAt`/`coreVersion`（:198-201）。
- 用例矩阵集中在 `cases_for(kind)`（:102-162），这解释了各 kind 用例数差异：固定 12 个出生样例 b01-b12（:34-47），`HEAVY=前 8` 只给 bazi/india（:49-50）；qimen 用 `3 出生×5 模式×4 法×2 盘` 扩到 132，taiyi 用 `2×6 style×4 tn` 扩到 60，harmonic/relocation/planetaryarc/zodiacalrelease 各有专属变体。
- 指纹 `90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30`：录制时把 `health.coreVersion` 原样写进每个金标文件（:251-254）；它是**旧内核快照目录的身份哈希**（`scripts/import-core.py:166-167` 生成目录名，`:121` 校验 `identity(entries)==manifest.fingerprint`；`.data/core-private.json` 存该串，`scripts/verify-core.py:43,53,73` 用它比对 API；`scripts/start-local.ps1:38-39,117` 把它作为 `HOROSA_CORE_VERSION`）。Rust 侧 `bff_goldens.rs` 全文不读 `coreFingerprint` —— 金标与内核的绑定只是文件里的字符串，测试不断言。
- 比较器（`bff_goldens.rs:49-91`）：键集/数组长度/元素严格相等（数字经 `as_f64` fallback，`:44-47`）；`1.0==1`、`-0.0==0.0` 视为同值，`0.1` 与 `0.10000000000000002` 必须判 diff，繁简字必须判 diff（对照测试 `:172-189`）。
- 「今日」注入：回放时 `today` 取金标 `generatedAt` 的 UTC+08:00 公历日（`:131-133`，实现 `:192-225`），因为 kintaiyi 的 `year_gua`/`calculateAge` 逐字依赖录制日；这让金标跨日稳定，但也意味着「用真实今天跑会怎样」不在断言范围。
- 现状证据：`.artifacts/bff-golden-report.json`（mtime 2026-10-22T15:29Z）39 kind、**779/779 全绿**；报告由测试失败/成功时写盘（`bff_goldens.rs:160-165`）。

## 6. 补金标标准流程（替后续批次留命令）

1. 起旧 BFF（需要已导入内核快照；脚本会等 health）：
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/start-local.ps1
   ```
   `scripts/start-local.ps1:126-127` 以 `--server.port=8088` 起 `horosa-mobile-backend.jar` 并等待 `http://127.0.0.1:8088/api/v1/health`；`:38-39,117` 负责 `HOROSA_CORE_VERSION`。
2. 确认旧内核已配置（否则录制器直接 `SystemExit`）：
   ```bash
   curl -s http://127.0.0.1:8088/api/v1/health   # 必须 "coreConfigured":true
   ```
3. 录制（只录需要的 kind，默认 1.05s/请求以避开 60/min 限流，429 会自动重试）：
   ```bash
   python scripts/generate-bff-goldens.py --api http://127.0.0.1:8088 --kinds <kind1,kind2>
   ```
   产物落 `rust/server-rs/tests/goldens/`：`<kind>.json.gz` + 刷新 `SUMMARY.json`/`modules-catalog.json.gz`（:237,:260-267）。录制器**没有** dry-run，重录即覆盖旧金标（金标目录已在 git 里，回滚靠 `git restore`，本轮不执行）。
4. 验收：`cargo test -p horosa-server --test bff_goldens`（本轮禁编译，未执行；crate 名见 `rust/server-rs/Cargo.toml:2`）。红了就修 Rust 输出，不许改金标。
5. 100% 绿后把 kind 加进 `MIGRATED`（`rust/server-rs/tests/bff_goldens.rs:19-28`，注释明确要求「加一个 kind 前必须 100%」），并同步 CATALOG 注释计数（`rust/horosa-contract/src/lib.rs:252`）。
6. 刷新台账：
   ```bash
   node scripts/audit/endpoint-coverage.mjs --write
   node scripts/audit/golden-coverage.mjs --write
   ```
7. `lingqijing` 是例外：旧 BFF `/api/v1/modules` 只返回 39 条且不含它（`modules-catalog.json.gz` 实证），`--kinds lingqijing` 会因 `unknown kinds` 退出（`generate-bff-goldens.py:230-235`）。要补它，必须先让旧 BFF 暴露该 kind，或另写一个「直接从旧内核 `/lingqijing/pan` 采集」的脚本；现有流程无法产出它的金标。

## 7. 风险 / 技术债 / 明显缺口

1. **P0 · lingqijing 无任何输出金标**。契约三处都认它：CATALOG（`rust/horosa-contract/src/lib.rs:258`）、`has_legacy`（:784）、`calculate_legacy_at` 分派（:798）；但 `MIGRATED`（`rust/server-rs/tests/bff_goldens.rs:21-28`）没有，金标文件也没有。Service 只把它作为 `/predict/native` 的特判分支返回 `{ResultCode:0,Result,completeLingqiAvailable:false}`（`rust/horosa-service/src/lib.rs:516,537-545`），前端直连该 native 端点（`web/src/renderers/LingQiJingBoard.tsx:96`）。结论：灵棋经的「与参考项目完全一致」目前**零证据**。
2. **P1 · 18 个技法 kind 只有 kind 级金标，没有端点级对照**。`/qimen/pan`、`/taiyi/pan`、`/jinkou/pan`、`/lingqijing/pan`、`/wangji/pan`、`/wuzhao/pan`、`/taixuan/pan`、`/jingjue/pan`、`/shenyishu/pan`、`/shaozi/pan`、`/tieban/pan`、`/fendjing/pan`、`/beiji/pan`、`/nanji/pan`、`/chunzi/pan`、`/xianqin/pan`、`/qizhengkin/pan`、`/geomancy/reading` 在 `.artifacts/endpoint-coverage.json` 中无任何行（脚本末行实证）。旧 BFF 的真实入口是 `/charts/calculate`，但「端点级信封/错误码/参数默认值」这一层没被对照过。
3. **P1 · 核心 kind 样本最少**。`bazi`/`india` 只有 8 例（`HEAVY=前 8`，`scripts/generate-bff-goldens.py:49-50,102-162`），而 `qimen` 132、`taiyi` 60；用户最常用的八字只覆盖 8 个生日，远不足以宣称「完全一致」。
4. **P1 · 负例覆盖 1/779**。唯一非 200 用例是 `secondary/b01-tloc`（目标地点参数 → 400 `INVALID_INPUT`），其余 38 kind 的金标全是 200。参数校验、错误码、缺字段行为基本没有金标断言（`bff_goldens.rs:1-13` 明说非 200 要同 status+error code，但样本只有 1 条）。
5. **P1 · 金标与内核版本解耦**。`coreFingerprint` 只写不验（`rust/server-rs/tests/bff_goldens.rs` 全文无该字段；来源见 `scripts/import-core.py:166-167` 与 `scripts/start-local.ps1:117`）。旧内核快照换了、指纹变了，金标依然可用且测试不会提示「金标录制自另一个内核」。
6. **P1 · 回放用录制日冒充今天**。`today` 取 `generatedAt` 的 +08:00 日期（`bff_goldens.rs:131-133,192-225`），于是 kintaiyi 的 `year_gua`/`calculateAge` 永远与录制日一致；「真实今天」下的差异被结构性掩盖，这类字段（taiyi 年卦、wangji 年卦）实际只验证了录制当天。
7. **P1 · 桌面壳有第二张分派表，金标测不到**。金标只走 `horosa_server::calculate_at`（`bff_goldens.rs:138`），而桌面壳 `calculate_chart` 用另一套 `match kind`（`web/src-tauri/src/lib.rs:289-307`，含 qimen 金函玉镜特判 :295-305）。两条分派路径无共享金标，前端实际调用哪条决定了输出是否与金标同源。
8. **P2 · CATALOG 注释计数过期**：注释「39 条」（`rust/horosa-contract/src/lib.rs:252`）vs 实际 40 条 module（:254-298，逐条可数）。
9. **P2 · qizhengkin 陈旧注释**：`rust/horosa-contract/src/qizhengkin.rs:32-39` 仍写「has_legacy 为 false、HTTP 仍 501、合入时需改 MIGRATED」，而 CATALOG:273 / has_legacy:783 / MIGRATED:27 与金标文件均已就位。
10. **P2 · tarot 无 BFF 金标**：不在 CATALOG，也无旧 BFF kind；其一致性只靠 crate 内 21 个 `*-original-oracle.json` 的源码级比对（`rust/horosa-tarot/src/tarot_draw_engine.rs:436-439` 等 18 处 `include_str!`）。它证明「算法移植忠实」，不证明「HTTP 输出与参考项目同形」。

## 8. 下一步建议（按缺口等级）

1. 先补 `lingqijing` 金标（P0）：确认旧 BFF 是否有 `/lingqijing/pan` 可采，若无则扩展录制器直接从旧内核采集，再进 `MIGRATED`。
2. 对 18 个技法 kind 增加「端点级」用例（P1）：至少断言 `/charts/calculate` 的信封（`kind/name/params/result`、`ResultCode`）、错误码与缺省参数行为。
3. 把 `bazi`/`india` 从 8 例扩到 12+（含立春夜子时、闰日、南半球、西经已具备的 b01-b12 全量）（P1）。
4. 每 kind 至少加 1 条负例（非法参数/越界日期），把错误码对齐纳入金标（P1）。
5. 让 `bff_goldens` 在 `SUMMARY.json` 的 `coreFingerprint` 与当前 `.data/core-private.json` 不一致时显式 warn（P1）。
