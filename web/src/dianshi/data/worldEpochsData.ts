/**
 * 七大东西方同步文明纪元：把中华术数演进与巴比伦、希腊化、印度、阿拉伯、欧洲及现代心理占星并置对照。
 */
import type { WorldCivilizationEpoch } from "./worldTimelineData";

export const WORLD_CIVILIZATION_EPOCHS: readonly WorldCivilizationEpoch[] = [
  {
    id: "epoch-ancient",
    periodLabel: "第一纪 · 观象肇始",
    spanYears: "约前 2000 — 前 221",
    title: "泥板黄道与甲骨星官：东西方同步仰望星空",
    theme: "两大古文明不约而同从「农时历法与国家吉凶」出发，建立起星空坐标体系。",
    eastLabel: "中华先秦 · 卜筮与星官",
    westLabel: "美索不达米亚 · 巴比伦与古埃及",
    dynastyFilter: "先秦",
    eastMilestones: [
      {
        yearLabel: "约前 1200",
        title: "殷商甲骨卜辞与《周易》成书脉络",
        summary: "以龟甲兽骨问风雨战事，逐步凝练出阴阳爻象与六十四卦符号系统。",
        dianjiBookId: "kr1a0001",
      },
      {
        yearLabel: "约前 4 世纪",
        title: "甘德、石申编成《甘石星经》",
        summary: "记录五星运行与恒星坐标，确立三垣二十八宿与九州分野基础。",
        canonId: "canon-ganshi-xingjing",
        dianjiBookId: "ws-xingjing",
      },
    ],
    westMilestones: [
      {
        yearLabel: "约前 1700–1000",
        title: "巴比伦《阿米萨杜卡金星泥板》与星占文献",
        summary: "两河流域祭司持续观测行星盈亏交食，归纳出国家气象与王室兆象。",
      },
      {
        yearLabel: "约前 5 世纪",
        title: "黄道十二等分宫位与个人生辰盘雏形",
        summary: "巴比伦将黄道均分为十二星座，并出现世界已知最早的个人出生星盘泥板（前410年）。",
      },
    ],
    convergenceNote:
      "这一时期东西方各自独立发展：巴比伦奠定「黄道十二宫」，中华奠定「二十八宿与阴阳干支」，千年后两者将在丝绸之路相遇。",
  },
  {
    id: "epoch-classical",
    periodLabel: "第二纪 · 体系定型",
    spanYears: "前 221 — 公元 220",
    title: "汉代象数天官 ⇄ 亚历山大港希腊化占星",
    theme: "欧亚两端几乎同步进入理论黄金期：汉代确立纳甲与浑天，希腊化确立本命盘全套架构。",
    eastLabel: "秦汉 · 天官书、纳甲与浑天",
    westLabel: "希腊化地中海 · 亚历山大港",
    dynastyFilter: "西汉",
    eastMilestones: [
      {
        yearLabel: "前 104–91",
        title: "司马迁《史记·天官书》与《太初历》",
        summary: "首次在正史中系统绘制全天星官图谱，确立官修星占史传统。",
        xuanshiFigureSlug: "fig-司马迁",
      },
      {
        yearLabel: "前 45",
        title: "京房创八宫纳甲与《京氏易传》",
        summary: "将干支五行装入六十四卦，成为后世六爻与干支术数的核心桥梁。",
        canonId: "canon-jingshi-yizhuan",
        dianjiBookId: "kr3g0030",
        xuanshiFigureSlug: "fig-jing-fang",
      },
      {
        yearLabel: "约 117",
        title: "张衡著《灵宪》与水运浑天仪",
        summary: "以严谨数理阐释浑天宇宙模型，实测天象与推步水平臻于汉代巅峰。",
        dianjiBookId: "ws-lingxian",
        xuanshiFigureSlug: "fig-zhang-heng",
      },
    ],
    westMilestones: [
      {
        yearLabel: "约 75",
        title: "多罗修斯《星占诗集》问世",
        summary: "奠定三分主星人生分段、择日占星与希腊化实战推运框架。",
        canonId: "canon-carmen-astrologicum",
        worldMasterId: "master-dorotheus",
      },
      {
        yearLabel: "约 145–175",
        title: "托勒密《四书》与瓦伦斯《星占选集》",
        summary: "确立回归黄道、十二宫、相位、庙旺、小限法与黄道释放，塑造两千年西占根基。",
        canonId: "canon-tetrabiblos",
        worldMasterId: "master-ptolemy",
      },
    ],
    convergenceNote:
      "丝绸之路正式贯通后，亚历山大港的希腊化星盘术先向东传入古印度（《耶婆那星占》），为下一纪的跨文明大融合埋下种子。",
  },
  {
    id: "epoch-gupta-weijin",
    periodLabel: "第三纪 · 本土分化",
    spanYears: "220 — 589",
    title: "魏晋玄学堪舆 ⇄ 古印度笈多吠陀占星成型",
    theme: "中华诞生风水堪舆与道教术数名家，印度完成希腊黄道与本土月宿的融合。",
    eastLabel: "魏晋南北朝 · 易卜、堪舆与道术",
    westLabel: "古印度笈多盛世 · 吠陀占星（Jyotish）",
    dynastyFilter: "东晋",
    eastMilestones: [
      {
        yearLabel: "约 240",
        title: "管辂神卜与《周易》象占流布",
        summary: "三国魏名家管辂以易占、风角与天文占断闻名正史。",
        xuanshiFigureSlug: "fig-guanlu",
      },
      {
        yearLabel: "约 310",
        title: "郭璞与《葬书》提出「风水」之名",
        summary: "以「藏风得水、乘生气」奠定中国环境堪舆学根基。",
        canonId: "canon-zangshu",
        dianjiBookId: "kr3g0020",
        xuanshiFigureSlug: "fig-guopu",
      },
    ],
    westMilestones: [
      {
        yearLabel: "约 269",
        title: "《耶婆那星占》梵语化完成",
        summary: "希腊黄道十二宫与星盘术正式融入印度婆罗门天文学体系。",
        canonId: "canon-yavanajataka",
      },
      {
        yearLabel: "约 550",
        title: "伐罗诃密希罗著《大占星书》",
        summary: "笈多盛世天文学与吠陀星命合一，二十七宿与恒星黄道格局大成。",
        canonId: "canon-brihat-jataka",
        worldMasterId: "master-varahamihira",
      },
    ],
    convergenceNote:
      "印度在此阶段消化了希腊黄道并结合本土月宿与九曜（含罗睺、计都），即将随佛教密宗与天竺天文学家翻越葱岭进入盛唐长安。",
  },
  {
    id: "epoch-tang-abbasid",
    periodLabel: "第四纪 · 丝路大合流",
    spanYears: "581 — 907",
    title: "长安盛唐 × 巴格达智慧宫 × 印度《BPHS》",
    theme: "欧亚大陆术数史上最壮阔的交汇时刻：三地同时出现集大成典籍，丝路把西域星学带入中国。",
    eastLabel: "隋唐长安 · 星占大典、宿曜东传与三柱禄命",
    westLabel: "巴格达与印度 · 伊斯兰黄金时代与 BPHS",
    dynastyFilter: "唐",
    eastMilestones: [
      {
        yearLabel: "645–724",
        title: "李淳风《乙巳占》与瞿昙悉达《唐开元占经》",
        summary: "印度裔太史监瞿昙悉达编成120卷《开元占经》并译出印度《九执历》，中西天学同台。",
        canonId: "canon-kaiyuan-zhanjing",
        dianjiBookId: "kr3g0018",
        worldMasterId: "master-gautama",
      },
      {
        yearLabel: "759",
        title: "不空三藏译《宿曜经》，一行修《大衍历》",
        summary: "黄道十二宫、二十七宿与七曜星期制系统传入中土，催生七政四余星命之学。",
        canonId: "canon-suyao-jing",
        xuanshiFigureSlug: "fig-yixing",
        worldMasterId: "master-amoghavajra",
      },
      {
        yearLabel: "约 800",
        title: "李虚中创三柱禄命法",
        summary: "以年月日三柱干支纳音推算个人休咎，开启中国纯干支命理独立传统。",
        canonId: "canon-li-xuzhong",
        dianjiBookId: "kr3g0033",
        xuanshiFigureSlug: "fig-li-xuzhong",
      },
    ],
    westMilestones: [
      {
        yearLabel: "约 7–8 世纪",
        title: "《帕拉沙拉小时经（BPHS）》定型",
        summary: "确立印度占星 16 分盘、六重力量与 120 年维姆肖塔里大运核心架构。",
        canonId: "canon-bphs",
        worldMasterId: "master-parashara",
      },
      {
        yearLabel: "787–886",
        title: "阿布·马沙尔著《占星大导论》与大合论",
        summary: "在巴格达融汇希腊、波斯、印度三脉星学，奠定中世纪木土大合世运与阿拉伯点体系。",
        canonId: "canon-great-introduction",
        worldMasterId: "master-abumashar",
      },
    ],
    convergenceNote:
      "丝路双向奔赴的巅峰：印度/波斯天学向西进入巴格达（孕育阿拉伯占星），向东进入长安（与中华星官融合出七政四余），而本土干支也同步生出李虚中禄命。",
  },
  {
    id: "epoch-song-medieval",
    periodLabel: "第五纪 · 范式跃迁",
    spanYears: "960 — 1368",
    title: "子平四柱与先天象数 ⇄ 欧洲拉丁大翻译运动",
    theme: "中国命理从「论年」跃迁为「论日四柱」，欧洲经托莱多翻译重获古典占星并纳入大学课程。",
    eastLabel: "宋元 · 四柱确立、象数巅峰与三式官修",
    westLabel: "中亚与中世纪欧洲 · 翻译复兴与大学天学",
    dynastyFilter: "北宋",
    eastMilestones: [
      {
        yearLabel: "约 1000–1060",
        title: "徐子平定四柱，邵雍著《皇极经世书》",
        summary: "徐子平加时柱、改以日干为主论十神；邵雍建元会运世大周期象数哲学。",
        canonId: "canon-yuanhai-ziping",
        dianjiBookId: "kr3g0005",
        xuanshiFigureSlug: "fig-shao-yong",
      },
      {
        yearLabel: "1034–1088",
        title: "《景祐三式》官修与苏颂水运仪象台",
        summary: "北宋官方系统整理太乙、遁甲、六壬，并建成世界最早的天文钟水运仪象台。",
        dianjiBookId: "kr3f0002",
      },
    ],
    westMilestones: [
      {
        yearLabel: "1029",
        title: "比鲁尼写就《星学入门全书》",
        summary: "以 530 道问答打通几何、天文仪、历法与古典占星。",
        canonId: "canon-tafhim",
        worldMasterId: "master-albiruni",
      },
      {
        yearLabel: "12–13 世纪",
        title: "拉丁大翻译运动与博洛尼亚大学占星讲席",
        summary: "《四书》与阿布·马沙尔著作译成拉丁文，占星与医学、天文学共居欧洲大学讲坛。",
      },
    ],
    convergenceNote:
      "宋元时期东西方不约而同走向「学院化与体系化」：中国由江湖口诀升格为系统子平与理学象数，欧洲则借阿拉伯文献完成古典天学回流。",
  },
  {
    id: "epoch-mingqing-renaissance",
    periodLabel: "第六纪 · 典籍大成",
    spanYears: "1368 — 1911",
    title: "明清术数黄金时代 ⇄ 欧洲文艺复兴与天学分流",
    theme: "中国四大命理与三式典籍集中定本；欧洲在莉莉与开普勒后迎来天文学与占星学的历史分道。",
    eastLabel: "明清 · 典籍大成（八字/紫微/七政/六爻/择吉）",
    westLabel: "欧洲文艺复兴与启蒙时代",
    dynastyFilter: "明",
    eastMilestones: [
      {
        yearLabel: "1550–1578",
        title: "《紫微斗数全书》《星学大成》《三命通会》",
        summary: "紫微虚星体系定型，万民英同步完成七政与八字两大百科巨著。",
        canonId: "canon-sanming-tonghui",
        dianjiBookId: "kr3g0042",
        xuanshiFigureSlug: "fig-万民英",
      },
      {
        yearLabel: "1690–1840",
        title: "《增删卜易》《协纪辨方书》《子平真诠》《穷通宝鉴》《滴天髓》",
        summary: "清代将六爻、官修择吉与八字格局/调候/气势推向理论与实证巅峰。",
        canonId: "canon-ditiansui",
        dianjiBookId: "ditian-sui-chanwei",
      },
    ],
    westMilestones: [
      {
        yearLabel: "1609–1619",
        title: "开普勒行星运动定律与新相位几何",
        summary: "现代天文学奠基人开普勒一生亦精研占星，提出五分相、七分相等次要相位。",
        worldMasterId: "master-kepler",
      },
      {
        yearLabel: "1647",
        title: "威廉·莉莉出版《基督教占星学》",
        summary: "奠定英文世界卜卦占星教科书；随后启蒙时代科学革命令占星退出欧洲大学。",
        canonId: "canon-christian-astrology",
        worldMasterId: "master-lilly",
      },
    ],
    convergenceNote:
      "明清也是耶稣会传教士把第谷/开普勒西方历算带入钦天监（《崇祯历书》）的时代，现代高精度天文星历从此反哺东亚推步。",
  },
  {
    id: "epoch-modern",
    periodLabel: "第七纪 · 心理转向与五维合参",
    spanYears: "1900 — 今日",
    title: "心理占星 × 古典复兴 × 现代星历与统计验证",
    theme: "现代人不再盲从宿命，而是融合深度心理学、古典原典重译与精确天文计算探索自我与节律。",
    eastLabel: "当代中文世界 · 古籍数字化与多维实算",
    westLabel: "欧美现代 · 心理占星与后见计划古典复兴",
    eastMilestones: [
      {
        yearLabel: "20 世纪至今",
        title: "子平、紫微与七政的现代系统整理与实算化",
        summary: "从民国徐乐吾评注诸典到当代真太阳时、瑞士星历与 186 部古籍全文检索，研习门槛空前降低。",
      },
      {
        yearLabel: "今日 · 玄语",
        title: "五维合参 × 统计实证检验",
        summary: "把西洋占星、八字、紫微、七政四余与印度占星置于同一高精度天文引擎与假设检验框架下互参。",
      },
    ],
    westMilestones: [
      {
        yearLabel: "1936–1984",
        title: "丹·鲁伊尔与丽兹·格林开创现代心理占星",
        summary: "引入荣格深度心理学，把星盘转化为觉察内在潜能、关系模式与生命节律的语言。",
        canonId: "canon-astrology-personality",
        worldMasterId: "master-rudhyar",
      },
      {
        yearLabel: "1993 至今",
        title: "「后见计划（Project Hindsight）」复兴古典原典",
        summary: "罗伯特·施密特团队系统重译希腊/拉丁/阿拉伯第一手典籍，令古典与现代占星重新对话。",
        worldMasterId: "master-schmidt",
      },
    ],
    convergenceNote:
      "今天我们第一次拥有了「两千年东西方原典全文 + 高精度现代星历 + 统计检验 + AI 深度参校」，让跨文明五维合参真正落地。",
  },
];
