# 技法时间与地点逐项核对

参考端为本地星阙 v3.14.0。对照入口来自 [技法菜单](../../web/src/design/techniqueMenu.ts) 的 27 个主项和 62 个子项，以及 [星运目录](../../web/src/direction/directionConstants.ts) 的 33 项。表中 ID 对应这两个目录。另记录本命结果、黄历分区、量化子页、印占过运和小工具中的时间入口。参考源文件名相对于 `astrostudyui/src`。本报告的逐项覆盖是对入口和源码的核对，实际浏览器覆盖见文末。

参考普通时间控件为 `components/comp/{SpaceTimePanel,CompactTimeField,DateTimeSelector}.js`。默认四分钟，其余档为年、月、天、小时。共享栏区分弹层编辑、快输、外层步进、此刻、地点和确认。选址时按当前日期解析目的地时区并保留当地钟面。返照地点、扫描区间、本命资料及已有手动卦按各自消费规则处理。

## 27 个主入口

| 入口 | 星阙参考入口 | 本项目核对及处理 |
| --- | --- | --- |
| 占星 `astrochart` | AstroChartMain | Natal 侧栏接入共用时间、时区和选址，默认四分钟。保留本项目可关闭的即时排盘开关，已保存的有效步长可继续用。 |
| 星运 `direction` | AstroDirectMain | 继承本命资料，按下文 33 项核对各推运目标。 |
| 八字 `bazi` | CnTraditionInput、BaZi | 分项编辑留草稿，确认、快输、外栏步进及此刻提交；保留真太阳、平太阳等八字时制。 |
| 紫微 `ziwei` | ZiWeiInput、ZiWeiMain | 统一回四分钟默认，草稿与重算分开，保留时制。 |
| 七政 `guolao` | GuoLaoInput、GuoLaoChartMain | 出生与 Moira 流年分开。流年有独立时区，百六点击取该年 7 月 1 日 12:00；改草稿时盘面保持，星阙另做静默预取。 |
| 印占 `indiachart` | IndiaChartMain | 出生时地接入共享编辑，确定及外栏动作重算。选城市按所选日期取时区。过运日期和 Tajika 年度维持各自口径。 |
| 辅盘 `auxchart` | AuxChartMain | 继承和独立事件入口见下文 14 项。 |
| 合盘 `relativechart` | AstroRelative | 合盘使用 A、B 两套资料。七个结果子页共用该对输入。 |
| 数算 `shusuan` | KinAstroMain | 九子术共用出生时间与时区，按参考及时传导。地点入口隐藏，取数法及刻制各自保留。 |
| 命·其他 `mingother` | KinAstroMain、EastAsiaMain、ZhufangMain | 五个子页的独立时地入口见下表。 |
| 三式 `sanshiunited` | SanShiUnitedMain | 先起盘，已起盘后时地变化以新值重算。保留奇门、太乙分别使用的时间基准。 |
| 六壬 `liureng` | LiuRengMain | 弹层编辑存草稿。确认、快输、外栏步进、此刻及地点直接起课。独立占者资料继续单独确认。 |
| 遁甲 `dunjia` | DunJiaMain | 已有盘时随时地更新并保留奇门时间算法。保留本项目先载入档案的入口，星阙也提供空盘入口。 |
| 六爻 `guazhan` | GuaZhanInput、GuaZhanMain | 改时地叠加或重起时间卦，手动与随机卦保留原卦。 |
| 太乙 `taiyi` | TaiYiMain | 时地变化即时更新，直接使用和真太阳时分别保留。 |
| 分至 `jieqichart` | JieQiChartsMain | 只需年份与纪元。失焦、回车提交，回今年同时回到 AD。双向跳过零年，修正星阙 BC 1 向前卡住。 |
| 风水 `fengshui` | FengShuiMain、LiqiWorkspace | 画布无时间栏，罗盘城市用于磁偏角。理气日紫白及候选日课日期差异见后文。 |
| 塔罗 `tarot` | TarotMain | 塔罗、雷诺曼共用时地编辑。出生种子随时地重算，随机、手动及既有归档按原模式保留。 |
| 卜·其他 `cnyibu` | SubTabRegistry 对应 14 子术 | 逐项处理起课时地及已冻结结果，见下表。 |
| AI分析 `aianalysis` | AI 分析入口 | 消费各技法准备的资料，无独立排盘时间地点。 |
| 天文馆 `planetarium` | PlanetariumTimeEditor、DateTimeSelector | 直接分项编辑、五档及历史年份。保留编辑后的场景预览和确认时完整请求。修复一条 Rust 观测路径的公元前纪年。 |
| 黄历 `calendar` | NongLiMain、HuangLiMain、TongshuMain、RiziMain | 农历、老黄历与通书各自单独限制精度和步长。日子馆每人可独立改出生钟面与时区。 |
| 辅助 `cntradition` | CuanGong12、GuaSym、BaziPithy | 三个查询子项，见下表。 |
| 玄学史 `xuanshi` | 玄学史时间线 | 时间线是历史资料筛选，无独立起盘时地。 |
| 3D星盘 `astrochart3D` | AstroChartMain3D | 直接分项及共用步进，选址换区保留钟面。保留原先的观测年份范围和立即出图操作。 |
| 数据库 `astrodata` | 资料库 | 管理、搜索及结果信息，无独立起盘时地。 |
| 择日 `zeri` | 各分册 Main 与 Workbench | 十册主盘、找局范围、预设和本命条件逐项见下表。 |

## 辅盘、合盘、数算及其他子项

| 分组与子项 | 星阙参考入口 | 对照结果 |
| --- | --- | --- |
| 辅盘·量化盘 `germanytech` | AstroGermany、MidpointMain、UranianDialMain | 行星中点可独立五档步进。90°中点的推运和行运目标独立，清空回命盘时区的此刻，行运可设独立坐标。图形星历及六宫框共用本命，图表范围另属浏览。 |
| 辅盘·十三分盘 `hellenastro` | AstroChart13 | 出生时地驱动。现已用选中日期对应的城市时区。 |
| 辅盘·十二分盘 `dwadasamsa` | Dwadasamsa12Main | 同属拆分本命，地点更新携带正确时区。 |
| 辅盘·占星地图 `locastro` | LocAstroMain | 继承本命位置与时刻。地图浏览坐标独立。 |
| 辅盘·重置盘 `relocation` | AstroRelocationLab | 只替换目标坐标，出生瞬间保留。 |
| 辅盘·调波盘 `harmonic` | AstroHarmonicLab | 使用本命时地并另选波数。 |
| 辅盘·龙盘 `draconic` | AstroDraconicLab | 使用本命时地。 |
| 辅盘·骰子 `otherbu` | DiceMain | 每次投掷取所选地点时区的此刻，地点独立，无人为改时入口。 |
| 辅盘·卜卦盘 `horary` | DivinationChartShell | 独立事件时地，按所选日期和地点更新时区、保留钟面，再重排。 |
| 辅盘·择日盘 `election` | ElectionMain | 独立事件时地与搜索范围。现已用所选日期对应的城市时区。 |
| 辅盘·世俗盘 `mundane` | MundaneMain | 独立事件时地和时区。周期年份及萨罗首食日期独立。 |
| 辅盘·巴比伦 `babylon` | BabylonMain | 星盘、星历、MUL.APIN、小黄道、身体分区、EAE、年鉴、日宜均继承宿主时地。 |
| 辅盘·变换盘 `transformchart` | AstroTransformLab | 人格、受孕、反转、垂直黄道、坐标类比使用宿主出生盘和各自变换参数。 |
| 辅盘·黄道制 `zodiacsystems` | Zodiac Systems | 各黄道体系使用同一个宿主时地比较。 |
| 合盘·比较盘 `Comp` | AstroCompare | A、B 两份本命时间与地点。 |
| 合盘·组合盘 `Composite` | AstroComposite | A、B 为输入，组合盘时刻由结果派生。 |
| 合盘·影响盘 `Synastry` | AstroSynastry | 使用 A、B 的出生数据。 |
| 合盘·时空中点盘 `TimeSpace` | AstroTimeSpace | 使用两份出生数据计算时空中点。 |
| 合盘·马克斯盘 `Marks` | AstroMarks | A、B 共用并可作为各自方向的输入。 |
| 合盘·关系量化 `Score` | AstroRelativeScore | 同一对出生资料，子页展示量化。 |
| 合盘·八重合 `Ashtakoota` | AstroAshtakoota | 使用两人的本命时地推导条件。 |
| 数算·邵子 `shaozi` | KinAstroMain | 共用出生时间与时区，保留邵子取数。 |
| 数算·铁板 `tieban` | KinAstroMain | 共用出生时间与时区，另保留刻制与流派。 |
| 数算·鬼谷分定经 `fendjing` | KinAstroMain | 共用出生时间与时区，保留手动干支。 |
| 数算·北极 `beiji` | KinAstroMain | 共用出生时间与时区，保留北极参数。 |
| 数算·南极 `nanji` | KinAstroMain | 共用出生时间与时区，保留南极参数。 |
| 数算·蠢子 `chunzi` | KinAstroMain | 共用出生时间与时区，保留蠢子数参数。 |
| 数算·参评 `canping` | KinAstroMain | 共用出生时间与时区，保留参评取法和大运参数。 |
| 数算·河洛 `heluo` | KinAstroMain | 共用出生时间与时区，保留河洛取数及日期结果。 |
| 数算·正传 `zhengchuan` | KinAstroMain | 共用出生时间与时区，保留铁板等正传分支。本项目菜单将旧记录的 `zhengguan` 显示为正传，旧种类仍保留自身的能力说明。 |
| 命其他·策天飞星 `cetian` | KinAstroMain | 显示地点，时地变更采用新参数重新取盘。 |
| 命其他·演禽 `xianqin` | KinAstroMain | 时间和时区即时更新，隐藏地点。 |
| 命其他·一掌经 `yizhangjing` | KinAstroMain | 时间和时区即时更新，隐藏地点。 |
| 命其他·东亚 `dongya` | EastAsiaMain | 独立时地即时传导，由请求序号防止旧结果覆盖。 |
| 命其他·诸方 `zhufang` | ZhufangMain | 独立时地即时传导，由请求序号防止旧结果覆盖。 |
| 卜其他·宿盘 `suzhan` | SuZhanInput | 普通五档，保留当地时刻，变更时取新结果。 |
| 卜其他·金口诀 `jinkou` | JinKouMain | 弹层编辑存草稿，确认和外栏动作起课。占者出生资料独立，直接用时和真太阳时各自可选。 |
| 卜其他·统摄法 `tongshefa` | TongSheFaMain | 紧凑时地只作上下文。隐藏外栏步进，保留已有结果。 |
| 卜其他·皇极经世 `huangji` | HuangJiMain | 逐次以新时地重排，保留冻结事盘。 |
| 卜其他·五兆 `wuzhao` | WuZhaoMain | 普通时地改变仅取一次新种并重排，已冻结事盘保留。 |
| 卜其他·太玄 `taixuan` | TaiXuanMain | 新时地以已有种子重排，冻结事盘保留。 |
| 卜其他·荆诀 `jingjue` | JingJueMain | 时地更改即时传导。 |
| 卜其他·神易数 `shenyishu` | ShenYiShuMain | 时地更改即时传导。 |
| 卜其他·地占 `geomancy` | GeomancyMain | 新时地按原种子重排，保留掷种。 |
| 卜其他·皇极轨策 `guice` | GuiceMain | 更新历法及上下文，显式重新起卦才改变原卦。 |
| 卜其他·小六壬 `xiaoliuren` | XiaoLiuRenMain | 新历法匹配后重起时间课，手动课保留。 |
| 卜其他·小成图 `xiaochengtu` | XiaoChengTuMain | 加入时地上下文和存档，纪元变化可恢复。保留卦象和旧存档兼容。 |
| 卜其他·飞宫小奇门 `feigong` | FeiGongMain | 有局后根据新历法重起，异步到达顺序待运行复核。 |
| 卜其他·灵棋经 `lingqi` | LingQiMain | 时地为上下文，已有棋卦保留。 |
| 辅助·八卦类象 `guasym` | GuaSym | 只查询类象。 |
| 辅助·十二串宫 `cuangong12` | CuanGong12 | 查询条件为宫位等字段，无民用时地。 |
| 辅助·八字规则 `pithy` | BaziPithy | 查断语和规则，无民用时地。 |

## 33 项星运目标

| 技法 | 星阙参考端 | 当前时地处理 |
| --- | --- | --- |
| 赤纬推运 `jaynesprog` | AstroJaynesProgressions | 本命时区今日 12:00 起，独立目标和五档。 |
| 恒星推运 `vedicprog` | AstroVedicProgressions | 桌面和手机同有独立目标及五档，继承本命时区。 |
| 推运 `progressions` | AstroProgressions | 次限目标与出生时间分开，继承本命时区。 |
| 主限法 `primarydirect` | AstroPrimaryDirection | 本命为起点，另选年份范围和事件筛选。 |
| 界推运 `distributions` | AstroDistributions | 继承本命，保留年制、跨度及年龄。 |
| 年龄推进点 `agepoint` | AstroAgePoint | 独立目标年龄、上一和下一岁。 |
| 星历 `ephemeris` | AstroEphemeris | 命盘时区起止日期，默认今日至后 90 天，可从结果跳流年。 |
| 回归轴 `returntimeline` | AstroReturnTimeline | 起始年及年数，默认当年起 12 年。 |
| 主限法盘 `primarydirchart` | AstroPrimaryDirectionChart | 有独立目标时区和五档，保留出生时刻下界。 |
| 主限天球 `primarydirsphere` | AstroPDSphere | 本命与主限参数推导天球，事件表选择与目标民用时刻分开。 |
| 波斯向运 `persiandirected` | AstroPersianDirected | 目标五档，时区随本命，隐藏独立时区与秒，另有年龄模式。 |
| 行星弧 `planetaryarc` | AstroPlanetaryArc | 目标五档，选择后按现有请求队列重算。 |
| 小限法 `profection` | AstroProfection | 独立目标五档，保留参考月末规则。 |
| 太阳弧 `solararc` | AstroSolarArc | 独立目标五档，保留参考月末规则。 |
| 太阳返照 `solarreturn` | AstroSolarReturn | 只按年步进。独立返照地点、时区和按地点重算动作。 |
| 月亮返照 `lunarreturn` | AstroLunarReturn | 只按年/月，默认月。地点和时区独立。 |
| 流年法 `givenyear` | AstroGivenYear | 五档及独立行运时地。先改地点参数，再按地点重算。 |
| 法达星限 `firdaria` | AstroFirdaria | 使用本命时地导出主限、子限，运期为结果。 |
| 十年大运 `decennials` | AstroDecennials | 由本命时间推导运期。 |
| 黄道星释 `zodialrelease` | ZodiacalRelease | 由本命及起点设置推导星释。 |
| 行星年龄 `planetaryages` | AstroPlanetaryAges | 继承本命，另选年龄与年制。 |
| 129年系统 `yearsystem129` | AstroYearSystem129 | 继承本命，另选分期。 |
| Balbillus `balbillus` | AstroBalbillus | 继承本命，另选分期。 |
| 三分主星 `triplicityrulers` | AstroTriplicity | 继承本命，另选三分法。 |
| 数字相位 `keypoints` | AstroKeypoints | 使用出生时刻。 |
| 月相推运 `lunationphase` | AstroLunationPhase | 从出生时刻按月相阶段推算。 |
| 产前朔望 `prenatalsyzygy` | AstroPrenatalSyzygy | 从出生时刻向前回溯。 |
| 多重回归 `extrareturns` | AstroExtraReturns | 继承出生时地，另选星体和第几回。 |
| 演进推运 `neroman` | AstroDirectedFigures | 目标默认本命时区今日 12:00，五档。 |
| 推运图 `bezzafigure` | AstroDirectedFigures | 默认本命时区今日 12:00，五档，保留本技法自己的目标。 |
| 周日小限 `jayprofection` | AstroDirectedFigures | 独立目标五档，逐年表另选起始年龄。 |
| 双黄道 `michon` | AstroDirectedFigures | 对同一出生时地比较黄道，无独立目标。 |
| 时主轮转 `timelords` | AstroDirectedFigures | 常规子术默认本命时区今日 12:00，五档。月日子术隐藏独立时间。 |

## 择日十册

共用 `ZeriScanWorkbench` 和分钟日期编辑器。黄历扫描仅日期。预设以今日起算。范围、经纬度和算法输入只在搜索后冻结到结果，预览沿用该次冻结条件。

| 分册 | 星阙参考入口 | 对照结果 |
| --- | --- | --- |
| 天星 `tianxing` | TianxingElectionMain、ConditionBuilderModal | 主盘继承西占。分钟起止，无通用范围预设。 |
| 奇门 `qimenzeri` | QimenZeriMain、QimenZeriWorkbench | 主盘继承奇门。分钟起止及今日、3 天、7 天、30 天。 |
| 黄历 `huanglizeri` | HuangliZeriMain、HuangliZeriWorkbench | 日期起止，无地点。四个范围为 30、91、183、365 天，均含首日。 |
| 八字 `bazizeri` | BaziZeriMain、BaziZeriWorkbench | 继承八字盘及分钟扫描。用事人时刻由本地八字引擎解析年支、日干支和喜用，独立用于本命条件。 |
| 太乙 `taiyizeri` | TaiyiZeriMain、TaiyiZeriWorkbench | 继承太乙盘，分钟扫描和常规预设。 |
| 紫微 `ziweizeri` | ZiweiZeriMain、ZiweiZeriWorkbench | 继承紫微盘及分钟扫描。用事人时刻按紫微选项独立解析命宫及命主。 |
| 六壬 `liurengzeri` | LiurengZeriMain、LiurengZeriWorkbench | 继承六壬盘。分钟扫描，本命时间用同一编辑器，解析本命与找局分别提交。 |
| 三式 `sanshizeri` | SanshiZeriMain、SanshiZeriWorkbench | 继承三式盘及分钟扫描。用事人时刻解析本命年支供六壬条件使用，行年按候选年份计算。 |
| 七政 `qizhengzeri` | QizhengZeriMain、QizhengZeriWorkbench | 主盘继承七政。分钟扫描、常规预设，沿用七政的宿度和节点选项。 |
| 印度 `indiazeri` | IndiaZeriMain、IndiaZeriWorkbench | 主盘继承印占。分钟扫描，月宿和月座是筛选条件。 |

## 主入口内部的日期与资料

| 入口 | 对照结果 |
| --- | --- |
| 本命结果 | 信息、相位、行星、古典、可能性、格局、埃及、细节及分析盘，均消费 AstroChartMain 的出生盘。本项目对应结果页、AstroInfoDeck 与 AstroAnalysisBoard。解读、笔记及批注也继承本命。 |
| 合盘资料 | AstroRelative 和当前 AstroOriginalSynastryNative 以 A、B 两盘为源，独立填写或选档。 |
| 印占过运与年度 | Gochara 的目标日期独立于本命，使用共用日期编辑器，「回今日」恢复按当天绘盘。Tajika 按年并保留盘型。分盘及判读使用出生结果。 |
| 农历、老黄历 | 日期精度，年/月步进和此刻。 |
| 通书 | 日期精度，年/月/日步进和此刻，选中日期采用该日 12:00。 |
| 日子馆 | 每位参与人独立的生日、时分秒和时区，五档及按该人时区的此刻。已有不完整档案保留修复入口。 |
| 小工具·纳音五行 | NaYing 按干支查询，无时地。 |
| 小工具·计算器 | Calculator 按表达式计算，无时地。 |
| 小工具·日期计算 | DateCalc 提供两端日期、年/月步进、此刻及确认。起点变更按天数更新目标，目标变更反推天数与方向。点击结果月历可查看所选日的公历、农历、干支和节气，保留计算目标。 |
| 小工具·地平坐标 | Azimuth 直接时地输入，独立计算动作，不设时间步进。选地点只改坐标，保留输入时区。 |
| 小工具·黄赤坐标 | CoordTrans 仅角度及方向转换。 |
| 小工具·八字反查 | InverseBazi 用干支和年份范围反查，无独立当地时钟。 |
| 小工具·八字格局 | BaziPattern 根据原局条件查格局，无独立当地时钟。 |
| 小工具·八卦类象 | 同辅助·八卦类象。 |
| 小工具·十二串宫 | 同辅助·十二串宫。 |
| 小工具·八字规则 | 同辅助·八字规则。 |
| 风水理气 | 日紫白、候选日课可启用当日、改日期或清空，使用共用日期弹层。关闭日紫白同时清空小时，原有引擎及金标校验继续生效。 |

## 验证记录

- 星阙内置浏览器抽查本命、八字和三式的时地入口。本命的四分钟进退回到原时间，八字双击 14 位快输解析出有效闰日，三式保留显式起盘动作。
- 本项目 Vite 内置浏览器实际运行本命、八字、三式。验证外栏步进、单击打开、双击快输、逐层 Escape、地点暂存及取消。抽查桌面 1435px 和手机 390px、320px，紧凑桌面操作高 32px，抽查的手机时间操作和编辑项高 44px。320px 时「此刻」「确定」另起一行。手机真机触控和所有技法的逐项浏览器运行仍待验证。
- 前端定向回归 60 个套件、637 项通过，覆盖旧回包覆盖时区、年份确定只提交一次、月历查看日期和择日范围。Chromium 的本命、八字和天文馆共 7 项通过。Rust `cargo test -p horosa-western chart3d --lib` 通过 8 项，包括 44 BCE 的带符号日期和分开传纪元两种输入。Web 构建、类型、主题令牌和共享 UI 检查通过。
- `pnpm test:changed` 枚举工作区未跟踪文件时触发 Git 输出缓冲上限（`ENOBUFS`）。本次按修改文件和受影响技法直接运行定向套件。
- 八字、紫微和三式找局的独立用事人资料已接入本地引擎。回归覆盖解析、编辑清空旧本命、冻结当次找局及方案保存和恢复。
