# PC astro.chart 参考真值规格（金标 pc-operations 对拍用）
> 2026-10-23 · 只读调研 · 金标 rust/server-rs/tests/endpoints/pc-operations.json.gz（39 例中 28 例为 astro.chart）
> 参考工程 REF = C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c（本仓 .runtime/core/90269b7e…/project 为同一套 Python 副本，Java 只在参考工程 astrostudysrv/）
> 金标样例 case id=actual-factory-default：objects 32 项 / houses 12 / params 24 键；下列行号均可直接 grep 复核。

## 一、objects 完整构造顺序（32 项）
- Python 31 项 = 24 常规点（REF/flatlib-ctrad2/flatlib/const.py:473-478 LIST_OBJECTS）+ 3 复合中点（const.py:507-509；仅当 SATURN/MARS/JUPITER/VENUS 全在盘上才追加，REF/astropy/astrostudy/perchart.py:1149-1150）+ 4 四角（const.py:516-518）。
- 输出顺序：perchart.py:2095-2105 —— 先 objects（按 objlists 插入序）再追加 angles，然后 stable sort by 黄经（takeLon perchart.py:332-333）。等经度时 objects 在前、angles 在后；同 lon 的多点保持 objlists 序（LIST_OBJECTS 顺序：SUN,MOON,MERCURY,VENUS,MARS,JUPITER,SATURN,URANUS,NEPTUNE,PLUTO,CHIRON,North Node,South Node,Syzygy,Pars Fortuna,Dark Moon,Purple Clouds,Pholus,Ceres,Pallas,Juno,Vesta,Intp_Apog,Intp_Perg）。
- 复合中点：calcMiddle REF/flatlib-ctrad2/flatlib/ephem/ephem.py:114-132 —— lon=(lon1+lon2)/2，若 |lon-lon1|>90 则 lon=(lon+180)%360，lat 取平均，ra/decl=eqCoords(lon,lat)，az/alt=swisseph.azalt；type='Middle'。MoonSun=月+日（ephem.py:157-162）、SaturnMars=土+火（:166-172）、JupiterVenus=木+金（:176-182）。
- LifeMasterDeg74（第 32 项，Java 层追加，仅 /chart）：REF/astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/ChartController.java:101-109 在 Python 结果上调用 bz.genLifeMasterDeg(chart,guolaoLifeMode,guolaoSunRiseTime,zhengSidereal)；分派 REF/astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/BaZi.java:406-438（yumao→:411-415 / gumao→:417-421 / 地支→:423-427 / asc→:428-432 / cotrans→:433-436 / 默认→:437）。
- 金标 guolaoLifeMode='asc' 走 REF/astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/BaZi.java:614-639 genAscLifeMasterDeg：master 是 HashMap（:629-630），master.putAll(Asc 全部字段)，再 id='LifeMasterDeg74'、type='GenericCN'、lon=normalizeLon(asc.lon)、signlon=lon%30、house=Asc 的 house，fillLifeMasterSu(chart,master,lon,master.ra)（REF/astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/BaZi.java:728-753：su28 取 fixedStarSu28 中最后一颗 ra<=suDegree 的 name，su=int(lon/13.3333333) 夹 0..27 取 Su27）。
- 插入位置 REF/astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/BaZi.java:755-765 insertLifeMaster：pos = 从头累计 objlon<=lon 的对象数，objects.add(pos,master) → 等经度插在已有对象之后。金标 Asc(lon=24.7688) 在前、LifeMasterDeg74(lon=24.7688) 紧随其后 = index1/index2。
- 金标 32 项逐项（index:id/type）：0 SaturnMars/Middle、1 Asc/Generic、2 LifeMasterDeg74/GenericCN、3 Jupiter、4 Saturn、5 Syzygy、6 Intp_Perg、7 IC/Generic、8 North Node、9 Pallas、10 Ceres、11 Purple Clouds、12 Desc/Generic、13 Pholus、14 Moon、15 Venus、16 Vesta、17 MoonSun/Middle、18 Pluto、19 Chiron、20 Intp_Apog、21 Dark Moon、22 Mercury、23 Juno、24 Sun、25 MC/Generic、26 Neptune、27 South Node、28 JupiterVenus/Middle、29 Uranus、30 Pars Fortuna、31 Mars（除标注 Middle/Generic/GenericCN 外均 Planet）。
- 字段集差异（金标实测键数）：Planet 52 键（Moon 54 = 少 phasisElong/phase/phasisEvent、多 isViaCombust/oobMode/lightTrend/isVOC/moonPhase）；Middle 31 键（无 raspeed/declspeed、无庙旺族，但有 lonspeed/latspeed/meanSpeed/hayyiz/degreeGender 等）；四角 Generic 17 键 = id,type,lon,lat,ra,decl,sign,signlon,azimuth,altitudeTrue,altitudeAppa,su,antisciaPoint,cantisciaPoint,house,mansion,su28（**无** degreeGender/degreeQuality/specialDegree/monomoiria/ninthPart/darijan/movedir/速度/庙旺）；LifeMasterDeg74（GenericCN）同样 17 键（putAll Asc 结果，键序为 Java HashMap 序，不可依赖）。Moon 额外 isViaCombust/oobMode/lightTrend/isVOC/moonPhase；Mercury/Sun 等按条件带 isViaCombust/isViaRepression。
- 位移结论：金标 32 项而我们 31 项且金标[2]=LifeMasterDeg74、我们[2]=Jupiter ⇒ 缺的正是 LifeMasterDeg74；index>=2 全体后移一位，导致按 index 比对的 lon/lat/ra/decl/signlon/su/mansion/type 全部记为“值差”（Lead 统计的 661/728/428/249 次大体由此级联）。修法：在 lon 排序后按上述规则插入，而不是只在末尾追加。

## 二、派生字段算法与查表来源
- su（28 宿按黄经三段表，≠月站 mansion）：REF/astropy/astrostudy/guostarsect/guotables.py:38 TERM_SU27 按星座给三段 (宿名,起,止)（Aries：娄 0–13°20′ / 胃 13°20′–26°40′ / 昴 26°40′–30，:40-44）；perchart.py:1886-1893 对 objlists+LIST_ANGLES 求 signlon 命中区间赋 planet.su。
- mansion（28 月站）：表 REF/astropy/astrostudy/classical_tables.py:12-41，宽 360/28（:42），mansion_index=int(lon%360/宽)%28（:45-51），mansion_of 返回 {idx: 1 基, name, cn, nature, use, startDeg: round(idx*12.857142857,4)}（:54-63）；行星 perchart.py:1951、四角 :1911。
- degreeGender：classical_tables.py:68-81 MASCULINE_DEGREES + :84-96 degree_gender(sign,signlon)（deg=int(signlon)+1，命中区间 masculine，否则 feminine）→ perchart.py:1950。
- degreeQuality：classical_tables.py:146-159 每座 run-length 表 + :163-178 累加定位，返回 B/D/E/S（明/暗/空/烟，:160）→ perchart.py:1953。
- specialDegree：PITTED/AZEMENE/FORTUNE 三分表 classical_tables.py:182-200 + :203-217 special_degree（deg 夹 1..30，返回 {pitted?/azemene?/fortune?} 或 null）→ perchart.py:1954；金标 Jupiter 为 null、Syzygy {"fortune":true}。
- monomoiria：classical_tables.py:103 CHALDEAN_ORDER + :112-117 CHALDEAN_ORDER[int(lon)%7] → perchart.py:1956。
- ninthPart：classical_tables.py:120-126 SIGNS_ORDER[int(lon/(10/3))%12] → perchart.py:1957。
- darijan：classical_tables.py:105-109 SIGN_RULERS + :129-139 darijan_ruler(sign,signlon)：decan=int(signlon/10) 夹 0..2，取 SIGNS_ORDER[(signIdx+decan*4)%12] 的庙主 → perchart.py:1958。
- antisciaPoint/cantisciaPoint：REF/flatlib-ctrad2/flatlib/object.py:95-100 antiscia=relocate(360-lon+180)、:102-107 cantiscia=relocate(360-lon)（copy，type=Generic）；perchart.py:1975-1986 打包 {sign,signlon,lon}；四角 :1895-1908。
- outOfBounds/oobDelta：perchart.py:1371-1388 —— ε=本盘真黄赤交角（:1921-1923 round(swisseph.calc_ut(jd,ECL_NUT)[0][0],4)），outOfBounds=|decl|>ε，oobDelta=round(|decl|-ε,3)（未出界为负，金标 Jupiter -14.849）；Moon 另判 oobMode going/returning（±1h 赤纬，:1382-1388）。
- phase/phasisElong/phasisEvent：perchart.py:1390-1426，arcus 表 :341-343（Mercury 10.0/Venus 5.0/Mars 11.5/Jupiter 10.0/Saturn 11.0），ae=|lon-sun.lon|，phase：≤16′ cazimi / <8.5° combust / <arcus underBeams / else free；|ae-arcus|≤5 时按 heliacal_ut 判 morningRising/eveningSetting。
- wholeSignHouse/joy/joyHouse：perchart.py:1475-1488，wsh=((planet 星座索引 - asc 星座索引)%12)+1，JOY 表 Mercury1/Moon3/Venus5/Mars6/Sun9/Jupiter11/Saturn12。
- ofSect：perchart.py:1490-1498（日/木/土=isDiurnal；月/金/火=!isDiurnal；水星按 oriental 同昼向）。feral：perchart.py:1450-1473（与其余七政双向 0/60/90/120/180 无相位即 true，容许度用 dynchart moiety :1430-1448）。
- meanSpeed/hayyiz/aboveHorizon：perchart.py:1997-1999 仅 obj∈meanMotion 时写 meanSpeed 并调 hayyiz；hayyiz 定义 :3089-3119（初值字符串 'None'，仅七政判 Hayyiz/InWrongPos/DemiHayyiz）；aboveHorizon=isAboveHorizon :3080-3087；meanMotion 表 REF/flatlib-ctrad2/flatlib/props.py:184-212（Sun .9833/Moon 13.1833/Mercury .9833/Venus .9833/Mars .5166/Jupiter .0833/Saturn .0333/Uranus .001/Neptune .0001/Pluto & Chiron & Pholus & Ceres/Pallas/Juno/Vesta/Intp_* & 三中点 .00001/Purple Clouds .0357/Syzygy 0）。
- stationState：perchart.py:1552-1596（stationMarking 默认 'off' → null；absSpeed |lonspeed|<1/60='S'；relSpeed <3% 均速；exactWindow/distance 求根 :1520-1550）。
- apogeeDir/numberTrend/lightTrend：perchart.py:1964-1974 —— swisseph distspeed>0 → apogeeDir 'rising'+numberTrend 'decreasing'，<0 → 'falling'+'increasing'；月亮 lightTrend = elong<180 ? waxing : waning。
- movedir：perchart.py:1959 planet.movement()（Direct/Retrograde/Stationary）。
- 庙旺族：perchart.py:2004-2019 从 asc 星座起 12 座循环——exalt==obj→exaltHouse+house.exalt；ruler==obj→ruleHouses.append+house.ruler；本宫即当前宫→house.planets.append；perchart.py:2023-2062 setupDignities：dignities=essential.getInfo 返回 9 子键 {ruler,exalt,dayTrip,nightTrip,partTrip,term,face,exile,fall}、score=essential.score（本盘宫主/旺/界/面加权，金标 Jupiter score=3）、selfDignity=takePlanetDignity（顺序 ruler/exalt/dayTrip/nightTrip/partTrip/term/face/fall/exile，:2064-2085）、isPeregrining=essential.isPeregrine、governSign=LIST_SIGNS[(signIdx-3)%12]、governPlanets=该 sign 上全部 planets。
- su28：doubingSu28=0 → SU28_MODE_REAL（荀爽赤道距星法，按 RA；perchart.py:808-825、:1059），getFixedStarSu28 分派 :3358-3395，fillPlanetSu28 :3299-3306 对 LIST_ALL_POINTS（含四角）逐点，setPlanetSu28 :3435-3448 取“最后一颗 star 值 ≤ planet 值（byLon?lon:ra）”的 name，无则末位；金标 Asc su28='奎'。
- 注意：四角不写 degreeGender/degreeQuality/specialDegree/monomoiria/ninthPart/darijan/movedir（金标 Asc 无这些键；perchart.py:1895-1913 只写 su/antiscia/cantiscia/house/mansion），Rust 侧不要给四角补这些字段。

## 三、28 宿（月站）全表（classical_tables.py:12-41；startDeg=round(idx×12.857142857,4)，idx 为输出值 1 基）
| idx | 阿拉伯名 | 中文名 | nature | use | startDeg |
| 1 | Al-Sharatain | 初星 | 吉 | 出行·开端 | 0 |
| 2 | Al-Butain | 腹星 | 凶 | 不宜动土 | 12.8571 |
| 3 | Al-Thurayya | 昴聚 | 参半 | 炼金·种植 | 25.7143 |
| 4 | Al-Dabaran | 随星 | 凶 | 破败·冲突 | 38.5714 |
| 5 | Al-Haqah | 冠星 | 吉 | 建造·和合 | 51.4286 |
| 6 | Al-Hanah | 印星 | 吉 | 狩猎·围攻 | 64.2857 |
| 7 | Al-Dhira | 臂星 | 吉 | 增益·收获 | 77.1429 |
| 8 | Al-Nathrah | 气星 | 吉 | 远行·释囚 | 90 |
| 9 | Al-Tarf | 目星 | 凶 | 损耗·疾病 | 102.8571 |
| 10 | Al-Jabhah | 额星 | 吉 | 建造·恩宠 | 115.7143 |
| 11 | Al-Zubrah | 鬃星 | 吉 | 荣升·丰收 | 128.5714 |
| 12 | Al-Sarfah | 转星 | 凶 | 宜破·不宜立 | 141.4286 |
| 13 | Al-Awwa | 吠星 | 吉 | 婚姻·旅行 | 154.2857 |
| 14 | Al-Simak | 独星 | 参半 | 掘井·和睦/亦主分离 | 167.1429 |
| 15 | Al-Ghafr | 覆星 | 凶 | 掘井·亦主败 | 180 |
| 16 | Al-Zubana | 螯星 | 凶 | 赎金·离散 | 192.8571 |
| 17 | Al-Iklil | 冕星 | 吉 | 婚姻·修好 | 205.7143 |
| 18 | Al-Qalb | 心星 | 参半 | 攻伐·复仇 | 218.5714 |
| 19 | Al-Shaulah | 尾星 | 凶 | 围攻·毒害 | 231.4286 |
| 20 | Al-Naaim | 鸵星 | 凶 | 驯兽·亦主险 | 244.2857 |
| 21 | Al-Baldah | 荒星 | 平 | 耕作·建造 | 257.1429 |
| 22 | Sad al-Dhabih | 屠者吉 | 吉 | 医疗·脱困 | 270 |
| 23 | Sad Bula | 吞者吉 | 凶 | 和解·亦主散 | 282.8571 |
| 24 | Sad al-Suud | 至吉 | 吉 | 婚姻·商旅 | 295.7143 |
| 25 | Sad al-Akhbiyah | 帐吉 | 凶 | 围攻·囚禁 | 308.5714 |
| 26 | Al-Fargh al-Muqaddam | 前泻 | 凶 | 不宜立约 | 321.1429 |
| 27 | Al-Fargh al-Muakhkhar | 后泻 | 吉 | 增益·得利 | 334.2857 |
| 28 | Batn al-Hut | 鱼腹 | 吉 | 行船·商贸·和合 | 347.1429 |
- 值差归因：金标中文名是「腹星/随星/目星/臂星/冠星/鬃星/转星/额星」这套（= 上表），不是「奎宿/娄宿/毕宿…」28 宿体系；mansion 与 su28 是两套互不相干的表（mansion 按回归黄道 0° 白羊起、su28 按赤经距星法），不可混用。

## 四、houses[i].planets 成员判据（含 hsys 影响）
- 成员判据：perchart.py:2001-2002 —— 只有 obj ∈ planets 集合（LIST_SEVEN_PLANETS，非传统盘再加 URANUS/NEPTUNE/PLUTO；:1873-1877）才参与；四角/交点/福点/暗月/紫炁/凯龙/小行星/三中点一律**不**写入 house.planets。
- 落宫：perchart.py:1987-1988 planet.house = houses.getHouseByLon(planet.lon).id；perchart.py:1914-1917 先把 12 宫 planets=[]、exalt=null；:2018-2019 在 12 座循环里若 planethouse.id==houseid 则 append —— 因此列表序 = objlists 序（LIST_OBJECTS 序），**不是**黄经序（金标 House9 ["Sun","Mercury"]、Sun 黄经 280 > Mercury 271 可证）。
- 宫属性：house.ruler = 该宫星座的庙主、house.exalt = 该宫星座的旺星（perchart.py:2008-2017），与 asc 无关；金标 House1 ruler=Mars/exalt=Sun（Aries）、House3 ruler=Mercury/exalt=null（Gemini 无旺星）。
- hsys 影响：请求 hsys 整数经 perchart.py:227-253 表 + :310-317 getHSys 映射（0→'Whole Sign'、1→'Alcabitus'（const.py:193 拼写如此，非 Alcabitius）、2→'Regiomontanus'、3→'Placidus'、4→'Koch'、6→Polich/Page、9→'Porphyrius' …共 25 项；越界/非数字回落 WholeSign），house.hsys 与四角/宫内成员的字符串直接用该标签（金标 hsys:'Alcabitus'）；hsys 决定宫头与 size：REF/flatlib-ctrad2/flatlib/ephem/swe.py:374-410（宫头=swisseph.houses 数组、size=到下一宫头的角距、ra/decl=cotrans(lon,0)、四角 :419-425 且 Asc.decl 取**地理纬度**这个参考怪癖，金标 Asc lat=16.415/decl=26.0667）；落宫边界对象 object.py:247-254 inHouse：WholeSign 用 distance(lon, x)<size，其余制用 distance(lon-5°, x)<size（_OFFSET=-5 传统 5° 律）。宫位自身输出 {id,type,lon,lat(0),ra,decl,sign,signlon,azimuth(0),altitudeTrue(0),altitudeAppa(0),size,hsys,planets,exalt,ruler} —— 宫位没有真方位角（azalt 只对四角算，ephem.py:191-207），别给 house 补 az/alt 真值。

## 五、params 回显口径
- 金标实际 24 键（逐字）：birth "2000-01-01 12:34:56"、ad 1、lat "26n04"、lon "119e19"、hsys 1、zone "+08:00"、tradition false、zodiacal "Tropical"、siderealAyanamsa ""、doubingSu28 0、termsVariant 0、showPdBounds 1、pdtype 0、pdMethod "core_alchabitius"、pdTimeKey "Ptolemy"、pdDirect 1、pdConverse 1、pdAntiscia 0、pdTerms 0、pdSyncRev "pd_method_sync_v15"、guolaoLifeMode "asc"、_guolaoLifeRev "life_cotrans_v5_gumao_custom"、gpsLat 26.076417371316914、gpsLon 119.31516153077507（共 24 项，含末尾两 GPS；house 元素 16 键）。
- 原样回字符串（不解析、不重排）：lat/lon 直接回请求串 "26n04"/"119e19"（REF/astropy/astrostudy/helper.py:202-203），zone、siderealAyanamsa 同理；birth 是格式化后的值——helper 侧 perchart.py:3076-3078 getBirthStr() = `{Y}-{M}-{D} {time}`：请求 "2000/01/01"+"12:34:56" → "2000-01-01 12:34:56"（日期斜杠改正、零填充、时间原串）；ad=1（非公元前）。zodiacal 回字符串 "Tropical"（不是数字）、doubingSu28 回数字 0。
- Python 基础键：helper.py:199-215（birth/ad/lat/lon/hsys/zone/tradition/zodiacal/siderealAyanamsa/doubingSu28/showPdBounds=data.get(...,1)/pdtype/pdMethod/pdTimeKey/pdSyncRev=PD_SYNC_REV="pd_method_sync_v15"）。
- 条件回显：helper.py:236-237 name 仅 data 含 name 时（金标请求 name=null 而响应无 name ⇒ null 不输出）；helper.py:244-261 白名单 22+ 键（termsVariant/leoBoundFirst/…/orbs/orbScale）仅 data.get(_vk) is not None 才回显 —— 金标 termsVariant:0 即请求带 0。我们的响应多出 strongRecption/simpleAsp/virtualPointReceiveAsp 属**多键**（金标无），应删。
- 金标里 pdDirect/pdConverse/pdAntiscia/pdTerms 与 termsVariant 都存在、但录制的 case.request.params **没有**这 5 个键 ⇒ 金标采集侧请求带了前端默认值（金标 case.request 只是我们 Rust 的请求）。要字节对齐金标须补默认：termsVariant 0、pdDirect 1、pdConverse 1、pdAntiscia 0、pdTerms 0（默认值出处 perchart.py:906-910）。
- Java 层补充（参考源码口径，仅作来源）：guolaoLifeMode+_guolaoLifeRev（REF/astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/ChartController.java:455-458，GUOLAO_LIFE_REV="life_cotrans_v5_gumao_custom"）、gpsLat/gpsLon=TransData 值（setupGps :181-187）、pdSyncRev/showPdBounds/pdtype/pdMethod/pdTimeKey 及 pd* 进阶键（syncPredictiveMetaAndRows :308-365，pd* 仅请求携带才回显 :520-531）、siderealAyanamsa/zodiacal 透传（:532-541）；该文件为 REF/astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/ChartController.java。参考源码 :459-470 是无条件写 strongRecption/simpleAsp/virtualPointReceiveAsp/predictive/southchart 的，而金标 params 无这些键 ⇒ 金标采集用的参考版本/链路与当前源码不完全一致，**以金标键集合为准**，/chart 的 params 只需上面 24 项。
- gpsLat/gpsLon 是浮点原值（26.076417371316914 / 119.31516153077507），由 Java 从 TransData 回填到 res.params；Rust 侧若请求已带 gpsLat/gpsLon 则原样回显（金标请求带同值）。
