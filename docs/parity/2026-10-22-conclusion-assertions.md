# 2026-10-22 结论级断言底表（40 kinds）

> 只读可复跑工具（已入库）：生成器 scripts/conclusion-assertions/build.mjs；机读件 .artifacts/conclusion-assertions.json（gitignored，可再生）；自查 node scripts/conclusion-assertions/verify.mjs（回读金标复算 + 比对本文与 JSON）。字段路径全部由脚本在金标中定位，非人工书写。本文 260 行（wc -l 计，文件末尾含换行符；按换行符切分得到 261 项）。
> 口径：每 kind 取金标首例 cases[0]（对应 id 见主表首列），值原样取自 cases[0].response.result；不含 calculatedAt / coreVersion 等非确定字段。

## 0. 结论摘要

- 覆盖：39 个 kind 有金标（rust/server-rs/tests/goldens/<kind>.json.gz，合计 779 例），lingqijing 无金标、用 oracle 单列 → 共 40 kinds 全覆盖。
- 主表 182 条断言（39 kind，每 kind 4-5 条）；其中 20 条在全部用例中取值恒定（附录 A，只证结构/口径，不证算法随输入变化），162 条随输入变化。
- 5 个 kind 结论字段缺失或稀薄，只能结构相等 + 少量语义字段：liureng-gods、profection、solararc、synastry、zodiacalrelease（见第 3 节）；另有 lingqijing 无金标（第 4 节）。
- 语义结论密度最高：bazi（四柱/日主/起运）、qimen（值符值使/局/旬空）、taiyi（太乙宫/主客算）、ziwei（命宫/五行局）、geomancy（判官/证人/调和者）、india（nakshatra/大运/瑜伽数）。

## 1. 方法与断言口径

1. 解压金标：node:zlib.gunzipSync + JSON.parse；外层 {kind, coreFingerprint, generatedAt, deterministic, cases[]}，每例 {id, request, status, response{kind,name,params,result}}。
2. 路径定位：以 result 为根，按 a.b[0].c 逐段解析（数组下标固定、不做模糊匹配）；解析失败即构建报错，杜绝凭记忆编路径。
3. 断言方式按值类型自动分派：整数/字符串/布尔严格相等；浮点 1e-6 容差（与 bff_goldens 允许 -0.0==0.0 的口径一致）；数组按长度+序列；对象按键集合+值。
4. 离散度：同 kind 全部用例重放同一路径，统计 distinct；distinct=1 且 cases>=8 记为常量（附录 A）。
5. 中文键（qimen/taiyi/wangji/liureng 等）原样保留，路径直接写 值符值使.值符星宮 这类键名。

## 2. 主表：39 kinds × 182 条结论断言

| kind | 字段路径 | 首例实测值（cases[0]） | 断言方式 |
| --- | --- | --- | --- |
| analysis（19例，b01） | result.patterns[0].type | stellium_sign | 字符串严格相等；19 例中 3 种取值 |
|  | result.almutem.winner | Saturn | 字符串严格相等；19 例中 4 种取值 |
|  | result.extraLots[0].sign | Aquarius | 字符串严格相等；19 例中 10 种取值 |
|  | result.fixedStarHits[0].star | Antares | 字符串严格相等；19 例中 9 种取值 |
|  | result.fixedStarHits[0].orb | 0.144559 | 浮点容差 1e-6；19 例中 13 种取值 |
| astrology（19例，b01） | result.chart.objects[0].id | LifeMasterDeg74 | 字符串严格相等；19 例中 11 种取值 |
|  | result.chart.objects[0].lon | 0.710034 | 浮点容差 1e-6；19 例中 14 种取值 |
|  | result.chart.objects[0].sign | Aries | 字符串严格相等；19 例中 2 种取值 |
|  | result.chart.isDiurnal | true | 布尔相等；19 例中 2 种取值 |
|  | result.lots[0].sign | Aquarius | 字符串严格相等；19 例中 10 种取值 |
| bazi（8例，b01） | result.bazi.fourColumns.year.ganzi | 己巳 | 字符串严格相等；8 例中 8 种取值 |
|  | result.bazi.fourColumns.day.ganzi | 丙寅 | 字符串严格相等；8 例中 8 种取值 |
|  | result.bazi.fourColumns.time.ganzi | 甲午 | 字符串严格相等；8 例中 8 种取值 |
|  | result.bazi.nongli.dayGanZi | 丙寅 | 字符串严格相等；8 例中 8 种取值 |
|  | result.bazi.directAge | 8.33826 | 浮点容差 1e-6；8 例中 8 种取值 |
| beiji（12例，b01） | result.beiji.yearStem | 己 | 字符串严格相等；12 例中 7 种取值 |
|  | result.beiji.keValue | 5 | 整数严格相等；12 例中 6 种取值 |
|  | result.beiji.queries[0].palaceName | 干 | 字符串严格相等；12 例中 1 种取值，常量 |
|  | result.beiji.queries[0].verse | 运交甲木喜临门，应兆妻房产麒麟，今日高登添笑乐，他年门庭又一新。 | 字符串严格相等；12 例中 10 种取值 |
|  | result.beiji.verseCount | 2281 | 整数严格相等；12 例中 1 种取值，常量 |
| calendar（12例，b01） | result.days[0].dayGanZi | 丙寅 | 字符串严格相等；12 例中 10 种取值 |
|  | result.days[0].monthGanZi | 丙子 | 字符串严格相等；12 例中 12 种取值 |
|  | result.days[0].yearNaying | 大林木 | 字符串严格相等；12 例中 11 种取值 |
|  | result.days[4].jieqi | 小寒 | 字符串严格相等；12 例中 4 种取值 |
|  | result.days[0].jdn | 2447892.654329 | 浮点容差 1e-6；12 例中 12 种取值 |
| chart3d（24例，b01） | result.jd | 2447892.666667 | 浮点容差 1e-6；24 例中 12 种取值 |
|  | result.bodies[0].id | Sun | 字符串严格相等；24 例中 3 种取值 |
|  | result.bodies[0].lon | 280.474432 | 浮点容差 1e-6；24 例中 14 种取值 |
|  | result.aspects[0].aspect | 0 | 整数严格相等；24 例中 5 种取值 |
|  | result.aspects[0].orb | 1.551037 | 浮点容差 1e-6；24 例中 14 种取值 |
| chunzi（12例，b01） | result.chunzi.bazi | 己巳 丙子 丙寅 甲午 | 字符串严格相等；12 例中 12 种取值 |
|  | result.chunzi.keValue | 1 | 整数严格相等；12 例中 5 种取值 |
|  | result.chunzi.verses[0].code | 井阴11巳 | 字符串严格相等；12 例中 7 种取值 |
|  | result.chunzi.verses[0].verse | 午时生人最清高，合主手艺是为奇。衣禄无亏处处有，终日营求度生机。 | 字符串严格相等；12 例中 7 种取值 |
|  | result.chunzi.verseCount | 4553 | 整数严格相等；12 例中 1 种取值，常量 |
| composite（12例，b01） | result.chart.objects[0].lon | 17.038099 | 浮点容差 1e-6；12 例中 12 种取值 |
|  | result.chart.objects[0].sign | Aries | 字符串严格相等；12 例中 2 种取值 |
|  | result.chart.houses[0].sign | Aries | 字符串严格相等；12 例中 1 种取值，常量 |
|  | result.lots[0].sign | Aquarius | 字符串严格相等；12 例中 10 种取值 |
| draconic（19例，b01） | result.nodeLon | 318.452636 | 浮点容差 1e-6；19 例中 14 种取值 |
|  | result.positions[0].lon | 322.021796 | 浮点容差 1e-6；19 例中 14 种取值 |
|  | result.positions[0].sign | Aquarius | 字符串严格相等；19 例中 9 种取值 |
|  | result.conjunctions[0].orb | 0.616707 | 浮点容差 1e-6；19 例中 8 种取值 |
| fendjing（12例，b01） | result.fendjing.twoGanKey | 己甲 | 字符串严格相等；12 例中 11 种取值 |
|  | result.fendjing.judgment | 此命逆行反照，为人自是不拘，作事有始无终，不容情，少通融，夫妻难和，子息宜迟，只手自相扶，六… | 字符串严格相等；12 例中 11 种取值 |
|  | result.fendjing.minggeName | 池长双莲格 | 字符串严格相等；12 例中 11 种取值 |
|  | result.pillars[0].ganzhi | 己巳 | 字符串严格相等；12 例中 12 种取值 |
| geomancy（18例，b01） | result.reading.ascendantFigure.nameZh | 大吉 | 字符串严格相等；18 例中 6 种取值 |
|  | result.reading.judge.nameZh | 大吉 | 字符串严格相等；18 例中 4 种取值 |
|  | result.reading.reconciler.nameZh | 民众 | 字符串严格相等；18 例中 5 种取值 |
|  | result.reading.rightWitness.nameZh | 获得 | 字符串严格相等；18 例中 5 种取值 |
|  | result.figures[0].nameZh | 道路 | 字符串严格相等；18 例中 1 种取值，常量 |
| germany（19例，b01） | result.midpoints[0].lon | 0.580695 | 浮点容差 1e-6；19 例中 14 种取值 |
|  | result.midpoints[0].sign | Aries | 字符串严格相等；19 例中 1 种取值，常量 |
|  | result.houseFrames.asc | 11.823857 | 浮点容差 1e-6；19 例中 14 种取值 |
|  | result.tnp[0].lon | 230.238395 | 浮点容差 1e-6；19 例中 12 种取值 |
| harmonic（24例，b01） | result.harmonic | 9 | 整数严格相等；24 例中 6 种取值 |
|  | result.positions[0].lon | 4.269889 | 浮点容差 1e-6；24 例中 19 种取值 |
|  | result.positions[0].sign | Aries | 字符串严格相等；24 例中 10 种取值 |
|  | result.positions[0].harmonic | 9 | 整数严格相等；24 例中 6 种取值 |
| india（8例，b01） | result.params.varga.name | Rashi | 字符串严格相等；8 例中 1 种取值，常量 |
|  | result.jyotish.panchanga.nakshatra.name | Dhanishta | 字符串严格相等；8 例中 8 种取值 |
|  | result.jyotish.dasha.vimshottari.firstLord.label | 火星 | 字符串严格相等；8 例中 6 种取值 |
|  | result.jyotish.yogas.summary.total | 16 | 整数严格相等；8 例中 5 种取值 |
|  | result.chart.houses[0].sign | Aries | 字符串严格相等；8 例中 1 种取值，常量 |
| jingjue（17例，b01） | result.jingjue.method | 三十算分三 | 字符串严格相等；17 例中 1 种取值，常量 |
|  | result.jingjue.key | 424 | 字符串严格相等；17 例中 4 种取值 |
|  | result.jingjue.divider | 14 | 整数严格相等；17 例中 4 种取值 |
|  | result.jingjue.groups[0].label | 上分：4算，余四 | 字符串严格相等；17 例中 4 种取值 |
|  | result.jingjue.gua | {"name":"丁","text":"善哉善哉，百事順成。得天之時，弗召自來。翩翩飛鳥，止… | 对象结构相等（键集合+值）；17 例中 4 种取值 |
| jinkou（27例，b01） | result.difen | 子 | 字符串严格相等；27 例中 12 种取值 |
|  | result.yuejiang | 丑 | 字符串严格相等；27 例中 8 种取值 |
|  | result.zhanshi | 午 | 字符串严格相等；27 例中 8 种取值 |
|  | result.yongYao.label | 将神 | 字符串严格相等；27 例中 2 种取值 |
|  | result.rows[0].content | 戊 | 字符串严格相等；27 例中 10 种取值 |
| liureng-gods（12例，b01） | result.liureng.nongli.dayGanZi | 丙寅 | 字符串严格相等；12 例中 10 种取值 |
|  | result.liureng.xun.旬首 | 甲子 | 字符串严格相等；12 例中 4 种取值 |
|  | result.liureng.xun.旬空 | 戌亥 | 字符串严格相等；12 例中 4 种取值 |
|  | result.liureng.gods.禄勋 | ["巳"] | 数组相等（1 项）；12 例中 6 种取值 |
|  | result.liureng.fourColumns.day.ganzi | 丙寅 | 字符串严格相等；12 例中 10 种取值 |
| lunarreturn（16例，b01） | result.date | 2026-10-21 18:16:11 | 字符串严格相等；16 例中 15 种取值 |
|  | result.chart.objects[0].lon | 2.324054 | 浮点容差 1e-6；16 例中 15 种取值 |
|  | result.chart.objects[0].sign | Aries | 字符串严格相等；16 例中 2 种取值 |
|  | result.lots[0].sign | Virgo | 字符串严格相等；16 例中 10 种取值 |
| nanji（12例，b01） | result.nanji.mode | solar | 字符串严格相等；12 例中 1 种取值，常量 |
|  | result.nanji.palaceSection | 巳部 | 字符串严格相等；12 例中 7 种取值 |
|  | result.nanji.palaceEntries[0].verse | 丁运五年犯枭神，满天无星月不明， 若要平安走好运，交到卯运方太平。 | 字符串严格相等；12 例中 7 种取值 |
|  | result.nanji.verseCount | 246 | 整数严格相等；12 例中 1 种取值，常量 |
| nongli（12例，b01） | result.dayGanZi | 丙寅 | 字符串严格相等；12 例中 10 种取值 |
|  | result.yearJieqi | 己巳 | 字符串严格相等；12 例中 12 种取值 |
|  | result.yearNaying | 大林木 | 字符串严格相等；12 例中 11 种取值 |
|  | result.chef | 癸水用事 | 字符串严格相等；12 例中 7 种取值 |
|  | result.direct.directAge | 8.33826 | 浮点容差 1e-6；12 例中 12 种取值 |
| planetaryarc（22例，b01） | result.arcSource | Moon | 字符串严格相等；22 例中 7 种取值 |
|  | result.chart.objects[0].lon | 0.17821 | 浮点容差 1e-6；22 例中 21 种取值 |
|  | result.natalChart.chart.objects[0].lon | 1.484711 | 浮点容差 1e-6；22 例中 12 种取值 |
|  | result.lots[0].sign | Cancer | 字符串严格相等；22 例中 9 种取值 |
| profection（16例，b01） | result.date | 2026-10-02 12:00:00 | 字符串严格相等；16 例中 3 种取值 |
|  | result.chart.objects[0].lon | 24.011527 | 浮点容差 1e-6；16 例中 15 种取值 |
|  | result.chart.objects[0].sign | Aries | 字符串严格相等；16 例中 2 种取值 |
|  | result.lots[0].sign | Pisces | 字符串严格相等；16 例中 7 种取值 |
| qimen（132例，b01） | result.selected.排盤方式 | 置閏 | 字符串严格相等；132 例中 4 种取值 |
|  | result.selected.旬首 | 戊 | 字符串严格相等；132 例中 4 种取值 |
|  | result.selected.值符值使.值符星宮 | ["禽","中"] | 数组相等（2 项）；132 例中 15 种取值 |
|  | result.selected.值符值使.值使門宮 | ["死","中"] | 数组相等（2 项）；132 例中 18 种取值 |
|  | result.selected.節氣 | 小寒 | 字符串严格相等；132 例中 11 种取值 |
| qizhengkin（12例，b01） | result.qizheng.bazi.year_pillar | 庚午 | 字符串严格相等；12 例中 11 种取值 |
|  | result.qizheng.chart.ascendant | 11.823857 | 浮点容差 1e-6；12 例中 12 种取值 |
|  | result.qizheng.planets[0].longitude | 280.474432 | 浮点容差 1e-6；12 例中 12 种取值 |
|  | result.qizheng.planets[0].signChinese | 丑宫(星纪) | 字符串严格相等；12 例中 8 种取值 |
|  | result.qizheng.planets[0].mansionName | 斗 | 字符串严格相等；12 例中 10 种取值 |
| relocation（14例，b01） | result.chart.chart.objects[0].lon | 1.484711 | 浮点容差 1e-6；14 例中 12 种取值 |
|  | result.chart.chart.objects[0].sign | Aries | 字符串严格相等；14 例中 2 种取值 |
|  | result.chart.chart.houses[0].sign | Aries | 字符串严格相等；14 例中 1 种取值，常量 |
|  | result.relocLat | 31n12 | 字符串严格相等；14 例中 3 种取值 |
|  | result.natalLat | 39n54 | 字符串严格相等；14 例中 9 种取值 |
| secondary（16例，b01） | result.ageDays | 13423 | 整数严格相等；16 例中 14 种取值 |
|  | result.methods[0].progressedDate.datetime | 1990-02-07 06:01:20 | 字符串严格相等；16 例中 14 种取值 |
|  | result.methods[0].positions[0].lon | 317.862586 | 浮点容差 1e-6；16 例中 14 种取值 |
|  | result.methods[0].positions[0].sign | Aquarius | 字符串严格相等；16 例中 8 种取值 |
|  | result.methods[0].aspectsToNatal[0].aspect | 90 | 整数严格相等；16 例中 5 种取值 |
| shaozi（12例，b01） | result.basic.year_gz | 己巳 | 字符串严格相等；12 例中 12 种取值 |
|  | result.basic.day_gz | 丙寅 | 字符串严格相等；12 例中 10 种取值 |
|  | result.basic.gua_name | 大畜 | 字符串严格相等；12 例中 11 种取值 |
|  | result.basic.tiaowen_text | 命宮代破在其身 夫主屬牛難久存 今世因緣前世定 無破必是兩姓人 | 字符串严格相等；12 例中 12 种取值 |
|  | result.shaozi.tiaowenId | 2771 | 字符串严格相等；12 例中 12 种取值 |
| shenyishu（12例，b01） | result.shenyishu.total | 199 | 整数严格相等；12 例中 12 种取值 |
|  | result.shenyishu.totalFormula | 年柱 己巳=70 + 月柱 丙子=28 + 日柱 丙寅=10 + 时柱 甲午=91 | 字符串严格相等；12 例中 12 种取值 |
|  | result.shenyishu.lianshan | 乾 | 字符串严格相等；12 例中 6 种取值 |
|  | result.shenyishu.guicang | 山 | 字符串严格相等；12 例中 6 种取值 |
|  | result.shenyishu.jixiong | {"level":"平","score":0,"detail":"吉凶参半，谨慎行事","r… | 对象结构相等（键集合+值）；12 例中 10 种取值 |
| solararc（16例，b01） | result.date | 2026-10-02 12:00:00 | 字符串严格相等；16 例中 3 种取值 |
|  | result.chart.objects[0].lon | 6.176815 | 浮点容差 1e-6；16 例中 15 种取值 |
|  | result.chart.objects[0].sign | Aries | 字符串严格相等；16 例中 2 种取值 |
|  | result.natalChart.chart.objects[0].lon | 1.484711 | 浮点容差 1e-6；16 例中 12 种取值 |
|  | result.lots[0].sign | Aries | 字符串严格相等；16 例中 10 种取值 |
| solarreturn（16例，b01） | result.date | 2027-01-01 11:37:32 | 字符串严格相等；16 例中 15 种取值 |
|  | result.chart.objects[0].lon | 1.719826 | 浮点容差 1e-6；16 例中 15 种取值 |
|  | result.chart.objects[0].sign | Aries | 字符串严格相等；16 例中 2 种取值 |
|  | result.lots[0].sign | Gemini | 字符串严格相等；16 例中 9 种取值 |
| synastry（12例，b01） | result.inner.chart.objects[0].id | MoonSun | 字符串严格相等；12 例中 11 种取值 |
|  | result.outer.chart.objects[0].id | Pallas | 字符串严格相等；12 例中 11 种取值 |
|  | result.outer.chart.objects[0].lon | 1.484711 | 浮点容差 1e-6；12 例中 12 种取值 |
|  | result.outer.chart.objects[0].sign | Aries | 字符串严格相等；12 例中 2 种取值 |
| taixuan（17例，b01） | result.taixuan.guaNumber | 3121 | 整数严格相等；17 例中 5 种取值 |
|  | result.taixuan.gua.text | 陰來逆變，陽往順化，物退降集。 | 字符串严格相等；17 例中 5 种取值 |
|  | result.taixuan.xuanHead.judgment | 始中休终咎 | 字符串严格相等；17 例中 4 种取值 |
|  | result.taixuan.starLodge.text | 軫十度 | 字符串严格相等；17 例中 5 种取值 |
|  | result.ganzhi.year | 己巳 | 字符串严格相等；17 例中 12 种取值 |
| taiyi（60例，b01） | result.raw.太乙 | 艮 | 字符串严格相等；60 例中 8 种取值 |
|  | result.raw.太乙落宮 | 3 | 整数严格相等；60 例中 7 种取值 |
|  | result.raw.主算[0] | 33 | 整数严格相等；60 例中 17 种取值 |
|  | result.raw.客算[0] | 10 | 整数严格相等；60 例中 19 种取值 |
|  | result.taiyiPalace | 艮 | 字符串严格相等；60 例中 8 种取值 |
| tieban（12例，b01） | result.tieban.raw.ming_palace | 午 | 字符串严格相等；12 例中 9 种取值 |
|  | result.tieban.raw.verse | 一願惟知匡社稷，無如年來古稀時 | 字符串严格相等；12 例中 12 种取值 |
|  | result.tieban.raw.verse_data.number | 2087 | 字符串严格相等；12 例中 11 种取值 |
|  | result.tieban.dayun[0].age | 0 | 整数严格相等；12 例中 1 种取值，常量 |
| wangji（12例，b01） | result.raw.干支 | ["戊辰","甲子","辛酉","甲午","甲子"] | 数组相等（5 项）；12 例中 12 种取值 |
|  | result.raw.正卦 | 大過 | 字符串严格相等；12 例中 1 种取值，常量 |
|  | result.raw.運卦 | 姤 | 字符串严格相等；12 例中 1 种取值，常量 |
|  | result.raw.世卦 | 巽 | 字符串严格相等；12 例中 3 种取值 |
|  | result.raw.會 | 7 | 整数严格相等；12 例中 1 种取值，常量 |
| wuzhao（32例，b01） | result.number | 0 | 整数严格相等；32 例中 10 种取值 |
|  | result.solarTerm | 冬至 | 字符串严格相等；32 例中 10 种取值 |
|  | result.positions[0].palace | 巽 | 字符串严格相等；32 例中 1 种取值，常量 |
|  | result.positions[0].beast | 玄武 | 字符串严格相等；32 例中 5 种取值 |
|  | result.classic.positions[0].role | 本兆 | 字符串严格相等；32 例中 1 种取值，常量 |
| xianqin（12例，b01） | result.lunar.year | 1989 | 整数严格相等；12 例中 12 种取值 |
|  | result.xianqin.basic_info.san_yuan | 上元 | 字符串严格相等；12 例中 3 种取值 |
|  | result.xianqin.palaces.ming_gong.branch | 戌 | 字符串严格相等；12 例中 9 种取值 |
|  | result.palaceCards[0].name | 命宮 | 字符串严格相等；12 例中 1 种取值，常量 |
|  | result.palette[0].host | 角 | 字符串严格相等；12 例中 1 种取值，常量 |
| ziwei（12例，b01） | result.chart.lifeHouseIndex | 7 | 整数严格相等；12 例中 8 种取值 |
|  | result.chart.bodyHouseIndex | 7 | 整数严格相等；12 例中 9 种取值 |
|  | result.chart.wuxingJuText | 土五局 | 字符串严格相等；12 例中 4 种取值 |
|  | result.chart.lifeMaster | 武曲 | 字符串严格相等；12 例中 6 种取值 |
|  | result.patterns[0].name | 铃贪格 | 字符串严格相等；12 例中 6 种取值 |
| zodiacalrelease（28例，b01） | result.zr[0].sign | Aries | 字符串严格相等；28 例中 12 种取值 |
|  | result.zr[0].days | 5400 | 整数严格相等；28 例中 8 种取值 |
|  | result.zr[0].sublevel[0].sign | Aries | 字符串严格相等；28 例中 12 种取值 |
|  | result.zr[0].sublevel[0].days | 450 | 整数严格相等；28 例中 8 种取值 |

## 3. 结论字段缺失 / 稀薄清单（只能结构相等或需反推）

| kind | 证据（响应键与实测） | 影响 |
| --- | --- | --- |
| liureng-gods | keCuang=null：响应里没有三传 / 四课（六壬断法主体），只有四柱、旬空、神煞、十二宫神。 | 本表只能断言存在字段；业务结论需另建 oracle/金标 |
| profection | 无年主星 / profection 落宫显式字段：result 键仅 date/chart/lots，年主与年宫须前端自行推算。 | 本表只能断言存在字段；业务结论需另建 oracle/金标 |
| solararc | 无弧值(arc)字段：result 键仅 date/chart/natalChart/lots，弧数须由 chart 与 natalChart 位置差反推。 | 本表只能断言存在字段；业务结论需另建 oracle/金标 |
| synastry | 结果只有 inner/outer 两张本命盘（result 键仅 inner, outer），无跨盘相位 / 合盘评分字段；结论只能落在两张盘各自的对象上。 | 本表只能断言存在字段；业务结论需另建 oracle/金标 |
| zodiacalrelease | 仅三级 period 时间线（zr[].sign/level/date/days + sublevel），无星曜、无断语。 | 本表只能断言存在字段；业务结论需另建 oracle/金标 |
| lingqijing | 无 rust/server-rs/tests/goldens/lingqijing.json.gz；契约分支 rust/horosa-contract/src/lib.rs:802 → horosa_qimen::lingqi_engine::compute_lingqi（has_legacy 白名单 :775-786） | 不在 779 例金标内，回归无门禁 |

## 4. lingqijing（无金标，oracle 单列）

oracle：web/src-tauri/test-data/lingqi-original-oracle.json（seeded 126 / structural 125 / time 6 / wu 6 / verse 165 例）。

| kind | 字段路径 | 实测值 | 断言方式 |
| --- | --- | --- | --- |
| lingqijing | oracle.seededCases[0].expected.counts | [2,1,1] | 数组相等（3 项）；oracle 单例 |
| lingqijing | oracle.structuralCases[0].counts | [1,1,1] | 数组相等（3 项）；oracle 单例 |
| lingqijing | oracle.structuralCases[0].expectedGuaName | 大通 | 字符串严格相等；oracle 单例 |
| lingqijing | oracle.structuralCases[0].expectedGuaYao | 從小至大無有顛沛自下升髙遂至富豪宜出逺行不利伏韜 | 字符串严格相等；oracle 单例 |
| lingqijing | oracle.structuralCases[0].expected.layers[0].xing | 少陽 | 字符串严格相等；oracle 单例 |
| lingqijing | oracle.timeCases[0].expectedSeed | t-460617882 | 字符串严格相等；oracle 单例 |

## 5. 附录 A：常量字段（20 条，跨例恒同，仅证口径）

- beiji · result.beiji.queries[0].palaceName = 干（12/12 例同）
- beiji · result.beiji.verseCount = 2281（12/12 例同）
- chunzi · result.chunzi.verseCount = 4553（12/12 例同）
- composite · result.chart.houses[0].sign = Aries（12/12 例同）
- geomancy · result.figures[0].nameZh = 道路（18/18 例同）
- germany · result.midpoints[0].sign = Aries（19/19 例同）
- india · result.params.varga.name = Rashi（8/8 例同）
- india · result.chart.houses[0].sign = Aries（8/8 例同）
- jingjue · result.jingjue.method = 三十算分三（17/17 例同）
- nanji · result.nanji.mode = solar（12/12 例同）
- nanji · result.nanji.verseCount = 246（12/12 例同）
- relocation · result.chart.chart.houses[0].sign = Aries（14/14 例同）
- tieban · result.tieban.dayun[0].age = 0（12/12 例同）
- wangji · result.raw.正卦 = 大過（12/12 例同）
- wangji · result.raw.運卦 = 姤（12/12 例同）
- wangji · result.raw.會 = 7（12/12 例同）
- wuzhao · result.positions[0].palace = 巽（32/32 例同）
- wuzhao · result.classic.positions[0].role = 本兆（32/32 例同）
- xianqin · result.palaceCards[0].name = 命宮（12/12 例同）
- xianqin · result.palette[0].host = 角（12/12 例同）

## 6. 附录 B：落地建议

- 本表用于结论级抽样断言与文档化：可在 rust/server-rs/tests/bff_goldens.rs 之外加一层 conclusion_assertions 测试，按 .artifacts/conclusion-assertions.json 的 path/value 从 response.result 取值比较，失败信息带 kind+path（生成/自查脚本 scripts/conclusion-assertions/）。
- 常量行（附录 A）不适合做回归探针：只证明字段存在与序列化口径；回归灵敏度靠主表中随输入变化的 162 条。
- 第 3 节的 5 个 kind 建议补金标/契约字段后再纳入结论断言：六壬三传四课、返照年主、太阳弧弧值、合盘交叉相位、黄道释放断语。
- lingqijing 建议按 zip 内 oracle 结构生成 lingqijing.json.gz（同 40 kind 口径）后再进 bff_goldens。
