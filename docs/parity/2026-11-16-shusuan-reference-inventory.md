# 数算参考端功能清单（静态源码）

参考根：C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c。下文路径相对此根；行号为本次读取的源码版本，SHA-256 见文末。此文件只盘点参考端源码可证实的行为，不代表本项目已对齐或已实测。空白、缺格、条件性页签均为参考端契约的一部分。

## 总体入口、计算和状态

- 数算初始选中邵子神数；轨道共九项，依次为邵子神数、铁板神数、鬼谷分定经、北极神数、南极神数、蠢子数、邵子参评数、河洛理数、神数正传。神数正传内部**恰好五派**，详见下表。来源：astrostudyui/src/components/shusuan/ShuSuanMain.js:5；astrostudyui/src/components/kinastro/KinAstroMain.js:85、3850；astrostudyui/src/components/shusuan/zhengchuanSchools.js:9。
- 共用左栏有出生日期时间编辑、时间步进、性别男/女和“起盘”；数算各项隐藏地点控件，但 fields 中时区/经纬度仍被计算路径使用。性别初始取当前命例字段（未知或缺失归男）；日期及性别在载入命例后同步，南极的农历年、节月、时支和蠢子的农历月日按日期/时间重新锚定。选项更改、时间变化、切技法会刷新；本地直算项由子组件随属性计算。来源：KinAstroMain.js:1292、1320、1426、1570、1891；astrostudyui/src/components/comp/SpaceTimePanel.js:41；astrostudyui/src/utils/kinAstroFieldsSync.js:51、93。
- 前六项通过 JSON POST /shaozi/pan、/tieban/pan、/fendjing/pan、/beiji/pan、/nanji/pan、/chunzi/pan，返回 ResultCode/Result；常规本地根为 chart 服务 8899，可被查询参数或服务地址覆盖。所有六项共用载荷包括 year、month、day、hour、minute、second、date、time、zone、lat、lon、gender、pos、after23NewDay、lateZiHourUseNextDay，另有下表各项键；日期不全时不请求。参评、河洛、正传调用浏览器内本地引擎，不调用同名 pan 接口；其四柱参数包含 date、time、lon、zone、gender、timeAlg、日界和晚子时，公元 1–9999 内优先本地历算，域外按代码尝试远程农历桥。来源：KinAstroMain.js:276、1588、1697；astrostudyui/src/utils/kinAstroFieldsSync.js:56；astrostudyui/src/services/kentangPost.js:10；astrostudyui/src/integrations/kentang/serviceRoot.js:64、136、187、209；CanPingMain.js:107、148；HeLuoMain.js:140、179；ZhengChuanMain.js:157、206。
- 右栏以接口 sections 按标题分组为配置页签；除了铁板“框架”有盘即显示，其他页签只在对应 section 存在时显示。无盘时仅“概览”保留；无任何对应数据不应强造空页。右栏行是 label/value，非所有列表都是固定列。来源：KinAstroMain.js:1800、3517、3561、3746。

## 九项技法核对矩阵

| 技法 | 左栏选项、缺省及请求字段 | 中栏结果、右栏页签与操作 |
|---|---|---|
| 邵子神数 shaozi | 刻数初刻至八刻，默认初刻；64 钥匙细调默认启用；四柱自动换算或手动覆写，手动时分别输入年/月/日/时柱，每格最多两字、有效干支才覆盖。键 ke、useKey、yearGz、monthGz、dayGz、hourGz。 | 中栏时间、条文号/集/卦名/基础数/钥匙/刻数、四柱、四位起数、条文、64 钥匙说明。右栏“概览／四柱／起数／条文”，起数包含四位起数、河洛纳音、完整结构、64 钥匙；条文含条文、64 钥匙、元会运世。接口 Result 中 pillars、basic、shaozi、full、sections、snapshot。来源：KinAstroMain.js:2018、2751、3561；astropy/websrv/webshaozisrv.py:49、157、211。 |
| 铁板神数 tieban | 算法扣入法 kunji（默认）/算盘打数 suanpan；起运年龄 0–120 默认 0；大运步数 1–12 默认 8；四柱覆写；父母生卒年、兄弟/婚姻/子女信息。父母四年在算盘法禁用；扣入法父母生年参与刻/分，卒年仅作佐证，不参与计算。另有框架选项南派/北派（默认南派，仅口径说明）、清八刻/明百刻/十二刻斗宫（默认清八刻）、考刻位默认 1（前两制 1–8，斗宫 1–12）、双胞胎不分/上/中/下、过房养子开关。键 method、startAge、dayunSteps、yearGz/monthGz/dayGz/hourGz、fatherBirthYear/fatherDeathYear/motherBirthYear/motherDeathYear、siblingsInfo/maritalStatus/childrenInfo；框架选项在浏览器本地处理。 | 中栏按算法显示命身刻分或算盘总数/五部/纳音、四柱、条文、大运、宫位；附考刻六亲、八刻天干、九十六局、八卦滚、三元取数与批断顺序。框架仅推卦象，精确条文号须密码表；派别说明不改变框架计算，双胞胎/过房在框架头标记。右栏“概览／四柱／核心／宫位／条文／大运／框架”；核心含六亲佐证，宫位含十二宫、十二宫条文及紫微安星。Result 包含 pillars、tieban.method/methodLabel/witness/dayun/dbInfo/raw 与 kunji 或 suanpan、sections、snapshot。来源：KinAstroMain.js:2365、2798、2869、2933、3572；astropy/websrv/webtiebansrv.py:132、250、288。 |
| 鬼谷分定经 fendjing | 两头钳自动换算（默认）/手动指定；手动时选年干、时干各十天干，初值甲。性别仅标注，不进入断法计算。键 stemOverride、yearStem、hourStem。 | 中栏四柱、两头钳/年干/时干/命格/来源/组合库、判断、命格文、基业/兄弟/行藏/婚姻/子息/收成六段。右栏“概览／四柱／两头钳／命格／断语”；Result 的 fendjing 含 twoGanKey、yearStem、hourStem、stemOverride、judgment、minggeName/Text、sections 六段、dataSize、raw。来源：KinAstroMain.js:1916、2461、2970；astropy/websrv/webfendjingsrv.py:62、117、153。 |
| 北极神数 beiji | 刻法自动（默认）/手动，手动 1–8 对应初一刻至正四刻；条文码仅数字最多 4 位；关键词至少两字。键 beijiKeMode、beijiKe、beijiLookupCode、beijiKeyword，服务亦接受 keMode/useKe 等别名。4 位才执行代码查询，关键词检索保留总数、结果最多 20 条。 | 中栏年干支/生肖/时辰/刻法/刻/条文库、手动时另显示自动刻，家亲及财官条文卡和八步大运。右栏“概览／年时／条文／检索／家亲／财官／大运”，检索 section 仅有有效查询时出现；条文含完整查询，分家亲（父母、兄弟、初妻姓、再婚妻姓、子女）和财官性情（性情、财、官、健康）。query 包含 type/label/palaceCode/palaceName/code/verse/surname/extra；大运含 index/stemBranch/direction/startAge/endAge/palace/code/verse。来源：kinastroOptions.js:5；KinAstroMain.js:2488、3032、3582；astropy/websrv/webbeijisrv.py:36、93、160。 |
| 南极神数 nanji | 起盘方式公历精算（默认）/手动古法。共同查询：宫部自出或十二部；建除默认建或十二项；二十八宿默认角或 28 宿；密码默认海异山同（13 项）；星图第 1–18 图默认 1；推演宫自出或十二支；宿度 0–30、步长 0.5、默认 1。手动时显示历年、节月 1–12、时支、立春前/后、日干与日支（均可自出）；历年、节月、时支按当前出生时间锚定。日干支阴阳不合时回退并显示说明；界面无“日”输入，虽然载荷保留 nanjiDay。键 nanjiMode、nanjiAfterLichun、nanjiLunarYear、nanjiSolarMonth、nanjiDay、nanjiHourZhi、nanjiDayGan、nanjiDayZhi、nanjiSection、nanjiJianchu、nanjiXiu、nanjiPasswordCode、nanjiChart、nanjiPalace、nanjiDegree。 | 中栏四柱、宫部、年干阴阳、条文库、查询密码/命中数、星图/宫/宿度、最多六条命中或本命宫部条文、各步大运。右栏“概览／四柱／宫部／查询／大运／密码／星图”；宫部与查询分列；密码为选中密码解义；星图含图、宫、度、密码、断语。Result 的 nanji 含 fourPillars、daYun、palaceEntries/count、query、password、divine、verseCount、raw。来源：kinastroOptions.js:15；KinAstroMain.js:2525、3095；astropy/websrv/webnanjisrv.py:149、197、288。 |
| 蠢子数 chunzi | 刻法自动（默认）/手动/不取，手动 1–10 刻默认 3；该刻只标注，原书候选诗句不随刻变化。月日匹配随当前日期（默认）/手动农历月 1–12 和日 1–30/关闭；宿名缺省室或 28 宿；时辰按本命时支或十二支；显示数量 10/20/30/50 默认 20；条文代码支持批量，关键词，多标签中英文逗号分隔。键 chunziKeMode/Ke、chunziLunarMode/LunarMonth/LunarDay、chunziLookupCode/Keyword/Tags/Mansion/HourBranch/ResultLimit。自动档转换真实农历月日，换算失败才后备。 | 中栏命造/刻法/农历/候选数/数据库、四柱、父母/妻宫/子息/事业与特记、前六候选（无命中给补查提示）。右栏“概览／四柱／代码／解析／候选／查询／检索”；查询含单码及多码，检索含关键词、多标签、宿名、时辰，依实际 section 出现。Result 的 chunzi 含 pillars、codes/hourCodes/monthDayCodes、verses、analysis、search、verseCount、raw；单条含 code/category/star/degree/branch/verse。来源：kinastroOptions.js:56；KinAstroMain.js:2619、3155；astropy/websrv/webchunzisrv.py:138、281、307。 |
| 邵子参评数 canping | 明法（月支反向，默认）/古法（八字日支）；大运排法命宫顺行·生日推起运（默认）/命宫顺行·一岁起/八字大运法（八字同源）；本地 calculate 和 liunianSeries 接受 yearGz、monthBranch、dayBranch、hourBranch、gender、method、lunarMonth/day、dayunRule、baziYun、birthYear 等。 | 中栏年纳音部/性别/取法/命宫，本命顺逆数及条文，空条标注；大运表列年龄、支、顺逆岁运；八字同源档额外公历年及干支；流年 1–120 岁全表列岁/干支/大运/顺岁运/逆岁运，缺出生年提示无法列全表。右栏单一“命盘信息”：四柱、纳音取法、起数。大运真源不可用时回退旧排序法。来源：KinAstroMain.js:2043；CanPingMain.js:107、173、220、253；astrostudyui/src/utils/canpingLocal.js:162、212。 |
| 河洛理数 heluo | 取数成对全取（默认）/每支取一；五寄中宫三元表（默认）/旧法性别；取化工土王寄坤艮（默认）/直取四方伯；纯乾坤落爻通行（默认）/抄本异；流年次步应爻法（默认）/顺行；流月起月应爻校准（默认）/现行序；三至尊卦默认开；流月列流日默认开；黄帝纪元差默认 2697，输入 0–16799。本地 calc 接受四柱、性别、时支、干支出生年、月支与上述 opts。 | 中栏起卦详情、先天/后天六爻、纳甲六亲世应、元堂、卦气、互/覆卦、理数、爻辞；经文按钮展开卦义/卦辞/总诀。大限表年龄/卦/动爻/阴阳吉凶：**点行**展开该爻辞，**点箭头**下钻流年；流年表岁/干支及公历年立春/值年卦/动爻/理数，点箭头再看流月；流月表月及交节/卦/动爻/理数/旺衰，点箭头再看 30 流日；各层点行均展开爻辞；关闭流日开关后不渲染流日。右栏单一“命盘”：四柱、起卦、卦气、得失/二数/元堂、断验。来源：KinAstroMain.js:2063、3310；HeLuoMain.js:140、254、274、340、349、382、419、460、490、536。 |
| 神数正传 zhengchuan | 默认铁板；五派各自输入与结果见下表。本地四柱及农历以出生 fields 算，心易例外不依赖生辰。正传铁板和邵子正文库异步载入：条文号先出，正文到达后补齐，加载失败后在选项变化时可重试；大定/六亲/心易无该两派正文库。 | 中栏按派有盘标题、四柱（心易可无）、推算过程与结果；右栏按该派分目，空目过滤，只有一目不显示 tab。空格、缺失、未载原样标注，不从其他条文库臆补。来源：KinAstroMain.js:2122、3331、3402；ZhengChuanMain.js:106、157、277、343、615。 |

### 神数正传五派明细

| 派别及左栏选项 | 参考中栏与右栏 |
|---|---|
| 铁板神数 tieban：求测时辰干支两字，留空取本人时柱；四柱、农历、闰月、性别参与。 | 中栏“本命推算流程”（每步输入、表、输出）及考刻、本命数、十二辟卦、辟卦基数＋序数；有流年时列天四声、后天命数、覆盖范围。右栏“本命／流年 N／说明（有说明时）”：所有本命项目对应条文、1–108 岁流年全列，古籍原缺格明示。数据越出古籍本命 181–930 范围时无对应辟卦。ZhengChuanMain.js:227、368；astrostudyui/src/utils/zhengchuanTiebanLocal.js:107、171、216。 |
| 邵子神数 shaozi：父生我时年龄默认 27、母 26（各 12–99）；元运上/中/下，默认中。 | 中栏先天命卦、天/地/人三命数、后天命卦/动爻/变卦；右栏“断本命／装卦／说明（有时）”，断性情、祖业、财运、职业及条文号/正文；装卦六爻列干支、五行、六亲、世应。ZhengChuanMain.js:236、417；KinAstroMain.js:2139。 |
| 大定神数 dading：所推流年主控（范围出生年至出生年＋120），留空未择；折叠“手订七位”内可覆写虚岁 1–120、大运/小运/岁君干支。手填优先，选年从八字推运表派生；未起运大运回月柱，未选年运回本命月/时/年柱，虚岁暂用 40。 | 中栏所推年与来源、七位策积/45 除/12 除/死月推算过程及结论；右栏“七位策数”，仅有死月命中时出现“死月扫描”，逐月列干支、乘算、余数、是否尽。ZhengChuanMain.js:252、458；KinAstroMain.js:3331。 |
| 六亲属相姓氏断 liuqin：演算时辰留空本人时支或十二支；天象随昼夜切组选项，卯–申为晴/阴/雨/雪，其他为明/晦/雨/雪，留空取该组首项；换时辰清空天象。 | 中栏十二宫/六亲宫步骤、旬遁推夫妻和父母属相、秘音断妻姓、玄机卦动爻。右栏“六亲属相／妻室姓氏／玄机卦／所缺”；阴支遁法古籍未载时该格不推，姓氏入卦谱未载故条文号不推。ZhengChuanMain.js:243、495；kinastroOptions.js:78；astrostudyui/src/utils/zhengchuanLiuqinLocal.js:194、230。 |
| 铁算心易（查询） xinyi：无需生辰；查询项目父母/兄弟/姻缘/子孙/官禄/疾病默认父母；声音 16 档默认日；刻数一至八默认一刻；八宫默认乾；性情地支默认子、余数 1–12 默认 1。 | 中栏显示八刻分命表、所选项秘数表、性情项秘数表并标中选格；右栏“八刻分命／所选项目／性情项／所缺”给卦、条文号、本格全数与存疑注。古籍未载由生辰推声音/卦气/余数的方法，也未载该支条文正文，故仅查号、不自动起数或借其他库正文。ZhengChuanMain.js:160、535；kinastroOptions.js:73；astrostudyui/src/utils/zhengchuanXinyiLocal.js:3。 |

## 保存、载入与 AI

- 此页无技法专用“存盘/载盘”按钮，使用应用共享命例 fields。直接改动 setUserOpt 只把 schema 内键作为本机跨会话偏好写入 horosa.kinastro.settings.v1；它不把任意输入全部存为逐盘参数。数算 schema 白名单为 useKey、tiebanMethod、tiebanSchool、tiebanKeSystem、tiebanDayunSteps、chunziResultLimit、canpingMethod、canpingDayun、heluoQuHuaGong、heluoZiShu、heluoJiGong、heluoZhiZun、heluoPureGanKun、heluoLiunianStep2、heluoLiuYueMode、heluoHuangdiOffset、heluoShowLiuRi、zhengchuanSchool；时间地点、父母资料、查询文本、逐次手订等不在该偏好 schema。载入命例后的 fields 性别/时间锚点同步与页设置偏好是两条路径。来源：KinAstroMain.js:983、1218、1292、1320、3427；astrostudyui/src/utils/pageSettingsStore.js:8、120、133；astrostudyui/src/utils/kinAstroFieldsSync.js:87；astrostudyui/src/utils/techniqueOnboardingContract.js:30。
- 前六项成功起盘将后端 snapshot（若无则拼 sections）写专属 kinastro-<serviceKey> 和共享 shusuan 槽，meta 带 serviceKey、technique、moduleKey、sections；铁板追加本地框架推演。参评、河洛、正传仅中心实例写 canping、heluo、zhengchuan 独立槽，响应实时刷新事件，以当前模型生成；正传正文加载后会重写快照。模块快照有 localStorage 和会话内回退，专属与 kinastro 别名映射但共享 shusuan 不参与别名展开。来源：KinAstroMain.js:292、379、412、1391、1745；CanPingMain.js:76、204；HeLuoMain.js:93、215；ZhengChuanMain.js:138、277；astrostudyui/src/utils/moduleAiSnapshot.js:9、134、205；astrostudyui/src/utils/techniqueSlotAliases.js:36。
- 九项均在 AI 命盘技法目录中，支持从已存命盘数据无头复算和技法设置；前六项走相同 pan 服务并透传对应挂载选项，正传按五派本地重算且等待正文库，参评含 1–120 岁流年。河洛快照列起命、先后天元堂爻辞、命运篇、起卦详情、大限、流年、断验，**不含页面下钻的流月/流日**，因此挂载齿轮无流月起月/流日显示项。来源：astrostudyui/src/utils/aiAnalysisContext/catalog.js:218；astrostudyui/src/utils/aiAnalysisContext/regenChart.js:495、593；astrostudyui/src/utils/aiAnalysisContext/chartParams.js:281、346、418；astrostudyui/src/utils/heluoLocal.js:745；astrostudyui/src/utils/techniqueMountSettings.js:2345、2370。
- 参考源码自身存在边界不一致：河洛纪元差输入及页面快照生成器允许 0，但 HeLuoMain 的两处纪年卡以 || 2697 取值，AI 无头 builder 亦以 parseInt(...) || 2697 回退；故 0 时页面卡/无头与页面快照可能不同。来源：KinAstroMain.js:2115、3318；HeLuoMain.js:495、578；astrostudyui/src/utils/heluoLocal.js:702、829；astrostudyui/src/utils/aiAnalysisContext/chartParams.js:430。

## 源码 SHA-256

以下指纹基于本次读取的原始文件字节。路径相对参考根。

```text
389563cd90e44cb8c2bbad98a0fc66836a275fe9e36b002651547070ce1a42b6  astrostudyui/src/components/shusuan/ShuSuanMain.js
1d272df5196c8aded734d5deeebf51073f1993c50959b2d2c2c3e80bd675c524  astrostudyui/src/components/shusuan/CanPingMain.js
1a236a6e891aa162d18045abc6b856b88db41342894c6d946be1d52d0079932b  astrostudyui/src/components/shusuan/HeLuoMain.js
d7294d6afbd0eff5a3b9ee01f80fb59e3c75bb037780147b55147bf2a468db41  astrostudyui/src/components/shusuan/ZhengChuanMain.js
47a707e890a28048759c535a3ceb18812c051721bc354eb0a339ce7822e4672a  astrostudyui/src/components/shusuan/zhengchuanSchools.js
6efae2b4f28312a4f5a1d6ae642efb059c52aab78ab08dce4d4d70d3a74b5222  astrostudyui/src/components/shusuan/shusuanShared.js
fb5c6e0e7d350166a1ee2c823aedc64b4f5875a85239e936895060c97ba8ab4c  astrostudyui/src/components/kinastro/KinAstroMain.js
ebe43c0ba238e9dd8c95559c295c0a8396304bd351df2fc65e3448ce85640e37  astrostudyui/src/components/kinastro/CetianSections.js
798db58b0da2cfd5cad0393a0391660393766a65751e04432651f39aebed5474  astrostudyui/src/components/kinastro/kinastroOptions.js
12768b6f87fafff761a8039397991deebff23b4e8c833af7b78dc6b420e3867a  astrostudyui/src/services/kentangPost.js
ab09f184904c27a3b3f14f63768ef159c784a764447d9f422ed32b8bc557198f  astrostudyui/src/integrations/kentang/serviceRoot.js
829b29d9c050198ebbd6da9c428d048509da800666633921d1f570c37dd3ec7a  astrostudyui/src/utils/kinAstroFieldsSync.js
37cf554c2461f8e9929e9a02c4b8465f1c420645668989fb70a3ec94a69c3947  astrostudyui/src/utils/pageSettingsStore.js
c75234b5e8fe2d9fce4795417e926b22ca85ab0994e411a5ad13133e90fd6ea2  astrostudyui/src/utils/moduleAiSnapshot.js
856608cf3b93be3bac6f19b3e8e3e85296719047fea451c134a44e777e62dd96  astrostudyui/src/utils/techniqueSlotAliases.js
7748ce5183b4d0af836faf2a6092bdea96d342f47ce469618e6a1dee326174d1  astrostudyui/src/utils/techniqueOnboardingContract.js
1052d469cb8f6ec5dc0f9641e358b64e930ba9d762f800ada9b896b078db554f  astrostudyui/src/utils/aiAnalysisContext/catalog.js
e06bdcd58524cb6da3a769ed60026b751f3d173da5e0a40224c0ff6543fe4e0d  astrostudyui/src/utils/aiAnalysisContext/regenChart.js
1ae8e93681c3c701b17277a12d8962406f593c8febde224de577e4a4a1b1f645  astrostudyui/src/utils/aiAnalysisContext/chartParams.js
f0d6f927058c7fea39c1b5c6c9f2f985d6da3d177b8ac6aceeefde4f731dcfd8  astrostudyui/src/utils/techniqueMountSettings.js
6608ad8473dfb4c6bd2ee97dc976cf1e7316647fc987abe9605aa62037fe4b9d  astrostudyui/src/utils/canpingLocal.js
6abed9bd50c95c7efd6dba30868155366bc97c0c8fd163a7189d748324b60c13  astrostudyui/src/utils/heluoLocal.js
79b497340fba8645173d19a89e1e787c0520340b0476728719198a8f08f27325  astrostudyui/src/utils/zhengchuanSnapshot.js
4c7ec34fb3e3b07f9f985d017f381c4c20eddf2f7da6759c338295b515fc097a  astrostudyui/src/utils/zhengchuanTiebanLocal.js
09f2cdfe303536c87acc34893e6bae3044ea48a1725b01cf1e111a7c0991fb38  astrostudyui/src/utils/zhengchuanShaoziLocal.js
b0777f204f885e05e0fbcca278fb45d93a045985858b6367abc5a23f1eee47a1  astrostudyui/src/utils/zhengchuanDadingLocal.js
c727ebc9c4f59e62c00d382ddbed2ecfe5fd6c715b4e65b3d754a96f0a279cf5  astrostudyui/src/utils/zhengchuanLiuqinLocal.js
96ea484d10dff6e2158e95085d80eb2682771576011cd676ceb5c039dc44bc73  astrostudyui/src/utils/zhengchuanXinyiLocal.js
4c01ae79cbe3d2a155b3eef394507165a86d7550bebf18700c11d7773840c4c1  astrostudyui/src/utils/tiebanFrameworkLocal.js
14a77c7e020b1ef27433c3fbd530677c0d0a159f286e62aa7938d4fbbe22fce3  astrostudyui/src/components/comp/SpaceTimePanel.js
31347f1c8494ab5c05fdb3012be161712f9320347b87ea2b1afea6c0e71c2c1e  astropy/websrv/webshaozisrv.py
3a51de423005e1ad38115ea627534e065dbe96786969e918dc84cd8fd87c87ed  astropy/websrv/webtiebansrv.py
ba24db903931e8ecb2be05fe7bd3dd11eb5734dbd510399892581c13e62f44df  astropy/websrv/webfendjingsrv.py
c18f528706bb099cc7d5af8726b6bf7893646b695cda611bc676788ede4e4d66  astropy/websrv/webbeijisrv.py
b6482ec2fa2e772c9c00709855be32839737a44ee0e0cb5d8819ce1a3cccd1a1  astropy/websrv/webnanjisrv.py
7e936c3a7a9c25fd3d0ae9c0ffe7f1393823b58d33a8b716d55280b971d03210  astropy/websrv/webchunzisrv.py
```
