/**
 * Single Source of Truth for Xuanyu (Horosa) Open-Source Attribution & Third-Party Notices.
 * Consumed by the web/desktop client (`AboutModal`, `ProfileAttribution`),
 * the official site (`site/src/content/{zh,en}.ts`), and attribution integrity tests.
 *
 * Notice: Listing a project here acknowledges its contribution or design inspiration
 * without altering the legal effect of any upstream license or claiming rights over
 * works that lack an explicit upstream license file.
 */

export type AttributionCategoryId =
  | "origin-divination"
  | "astronomy-data"
  | "math-native"
  | "ui-rendering-fonts";

export type LicenseKind =
  | "osi"
  | "academic"
  | "no-explicit-license"
  | "inspiration";

export type BundledLicenseId =
  | "liquid-glass-oss"
  | "glassy-ui"
  | "shadcn-ui"
  | "solid-glass"
  | "reui"
  | "primer-octicons"
  | "motion"
  | "geomagnetism"
  | "lobe-icons"
  | "amd-win-libm"
  | "bsc5"
  | "kinwangji"
  | "mxparser"
  | "arm-math"
  | "opencc"
  | "cc-by-sa-4.0";

export interface AttributionCategorySpec {
  id: AttributionCategoryId;
  index: string;
  labelZh: string;
  labelEn: string;
  descZh: string;
  descEn: string;
}

export interface OpenSourceCreditEntry {
  id: string;
  name: string;
  category: AttributionCategoryId;
  license: string;
  licenseKind: LicenseKind;
  copyright?: string;
  url?: string;
  summaryZh: string;
  summaryEn: string;
  /** Optional disclosure of local modifications/patches or scope boundaries. */
  noteZh?: string;
  noteEn?: string;
  /** Bundled license viewer key when full license text is available in-app. */
  bundledLicenseId?: BundledLicenseId;
  /** Repository-relative path where the upstream license text is preserved. */
  licenseRepoPath?: string;
  /** Include in the curated official website `/about/#credits` overview list. */
  featuredOnSite?: boolean;
}

export const OPEN_SOURCE_META = {
  projectNameZh: "玄语",
  projectNameEn: "Xuanyu",
  projectLicense: "AGPL-3.0-only",
  projectLicenseFullZh: "GNU Affero 通用公共许可证第 3 版（AGPL-3.0-only）",
  projectLicenseFullEn: "GNU Affero General Public License v3.0 (AGPL-3.0-only)",
  lastUpdated: "2026-12-16",
  xuanyuRepoLabel: "dingyou349/xuanyu",
  xuanyuRepoUrl: "https://github.com/dingyou349/xuanyu",
  xingqueName: "星阙 (XingQue / Horosa)",
  xingqueRepoLabel: "Horace-Maxwell/Horosa-Windows",
  xingqueRepoUrl: "https://github.com/Horace-Maxwell/Horosa-Windows",
  xingqueLegalUrl: "https://github.com/Horace-Maxwell/Horosa-Windows/tree/main/docs/legal",
  repositoryPositioningZh:
    "玄语为独立的跨平台工程，其开源社区仓库位于 github.com/dingyou349/xuanyu；文中同时指向的上游「星阙」GitHub 仓库（Horace-Maxwell/Horosa-Windows）用于源流致敬与算法对照。",
  repositoryPositioningEn:
    "Xuanyu is an independent cross-platform project whose open-source community repository lives at github.com/dingyou349/xuanyu; upstream links to Horace-Maxwell/Horosa-Windows are included for XingQue attribution and reference.",
} as const;

export const XINGQUE_LINEAGE = [
  {
    roleZh: "原始创建者",
    roleEn: "Original Founders",
    detailZh: "最早的星阙由「郑大哥」一手创建，「荀爽-Herakleios（爽哥）」参与辅助设计并无私公开发布源码，奠定了现代多技法一体化排盘工作台的基石。",
    detailEn: "Created by Zheng Dage with design assistance from Xunshuang-Herakleios, whose public release laid the foundation for modern multi-technique workstations.",
  },
  {
    roleZh: "Windows 工作站改良与维护",
    roleEn: "Windows Workstation Maintainer",
    detailZh: "由「Horace-Maxwell」在原星阙体系上深度完成 Windows 桌面交付、离线运行打包、26 门主技法与 60+ 子流派扩充及 AI 接入改良。",
    detailEn: "Maintained and expanded by Horace-Maxwell into a comprehensive Windows desktop workstation covering 26+ main techniques, 60+ sub-schools, and AI workflows.",
  },
  {
    roleZh: "传统术数算法基石",
    roleEn: "Traditional Divination Algorithms",
    detailZh: "特别致谢「kentang2017」长期公开开源的传统术数 Python 算法家族（奇门、太乙、金口诀、皇极经世、五兆、坚占星数算等），为华夏数理推演提供扎实算法基础。",
    detailEn: "Special thanks to kentang2017 for long-running public traditional Chinese divination engines powering Qi Men, Taiyi, Jin Kou Jue, Huangji Jingshi, Wu Zhao, and ShuSuan.",
  },
] as const;

export const XINGQUE_PORTED_PILLARS = [
  {
    id: "xuanshi",
    titleZh: "中国玄学史 (XuanShi) 完整移植",
    titleEn: "Chinese Metaphysics History (XuanShi)",
    detailZh:
      "全量移植并重构星阙端「中国玄学史」体系，涵盖 7,921 条重大玄学事件（二十四史与诸子野载）、27,196 条历代天象记录、3,469 位先贤宗师列传、50 篇经典公案秘录、12 大核心术数源流百科与 22 朝代编年图谱，支持 100% 离线脱机加载与一键排盘联动。",
    detailEn:
      "Offline-ready port of XuanShi covering 7,921 historical events, 27,196 astronomical records, 3,469 master biographies, 50 thematic essays, 12 technique encyclopedias, and 22 dynastic timelines.",
  },
  {
    id: "astrodata",
    titleZh: "名人星盘数据库 (Astrodata)",
    titleEn: "Celebrity Chart Database (Astrodata)",
    detailZh:
      "借鉴星阙（XingQue）将 Astro-Databank 与离线本地数据库融合的设计，收录并本地化 59,199 份权威名人星盘档案（完整保留 Rodden Rating 评级），支持离线多维检索与一键载入排盘。",
    detailEn:
      "Offline-searchable local archive of 59,199 Astro-Databank celebrity charts with full Rodden Ratings preserved and one-click workbench loading.",
  },
  {
    id: "dianji",
    titleZh: "典籍古籍书库与命题验证 (DianJi & Verify)",
    titleEn: "Classical Divination Library & Claim Verification",
    detailZh:
      "同步星阙（XingQue）只读典籍书库（186 种、1,694 卷、662 万字、22 门类）与高精度精确统计命题验证引擎，保留 Kanripo / 维基文库 CC BY-SA 4.0 与维基共享资源公有领域逐书署名。",
    detailEn:
      "Ports XingQue's 186-book (6.62M-char, 22-category) read-only classical library and high-precision exact statistical claim verification engine with per-book CC BY-SA 4.0 and public-domain attribution.",
  },
  {
    id: "models",
    titleZh: "多技法排盘与数理模型借鉴",
    titleEn: "Multi-Technique Calculation Models",
    detailZh:
      "继承并对照星阙端 Swiss Ephemeris 高精度星历、子平八字神煞大运流年流月流日、紫微斗数三方四正、印度吠陀占星、七政四余（果老星宗）天盘、大六壬与奇门遁甲置闰拆补等经典数理模型，以 Rust 本地引擎重构验证。",
    detailEn:
      "Re-implemented and parity-verified in Rust against XingQue's Swiss Ephemeris, BaZi, Zi Wei Dou Shu, Vedic Jyotish, Seven Luminaries, Da Liu Ren, and Qi Men Dun Jia models.",
  },
] as const;

export const ATTRIBUTION_CATEGORIES: readonly AttributionCategorySpec[] = [
  {
    id: "origin-divination",
    index: "01",
    labelZh: "项目源流与术数引擎",
    labelEn: "Origin & Divination Engines",
    descZh: "星阙上游体系、传统华夏术数与古典占星推演算法库，以及历法校验对照参考。",
    descEn: "Upstream XingQue workstation, traditional Chinese divination libraries, classical astrology engines, and calendar benchmarks.",
  },
  {
    id: "astronomy-data",
    index: "02",
    labelZh: "天文历算、星表与文史数据",
    labelEn: "Ephemeris, Star Catalogs & Historical Data",
    descZh: "行星摄动星历、星座星官边界、亮星星表、地磁模型与公开文史研究资料。",
    descEn: "Planetary ephemerides, constellation boundaries, bright star catalogs, geomagnetic models, and open scholarly datasets.",
  },
  {
    id: "math-native",
    index: "03",
    labelZh: "数学求解、本地化与跨端运行时",
    labelEn: "Numerics, Localization & Native Runtime",
    descZh: "公式求解、高精度数学函数、简繁词典转换、时区索引与桌面/移动原生宿主。",
    descEn: "Formula evaluation, double-precision math routines, Simplified/Traditional Chinese conversion, timezone lookup, and cross-platform hosts.",
  },
  {
    id: "ui-rendering-fonts",
    index: "04",
    labelZh: "前端框架、界面组件、字体与导出",
    labelEn: "UI Frameworks, Components, Fonts & Export",
    descZh: "界面原语、可视化渲染引擎、图标体系、随包开源字体与本地文档导出库。",
    descEn: "UI primitives, 2D/3D rendering engines, icon sets, bundled open fonts, and offline document export libraries.",
  },
] as const;

export const OPEN_SOURCE_CREDITS: readonly OpenSourceCreditEntry[] = [
  // =========================================================================
  // 01. 项目源流与术数引擎
  // =========================================================================
  {
    id: "xingque-horosa",
    name: "星阙 Horosa (XingQue)",
    category: "origin-divination",
    license: "AGPL-3.0-only",
    licenseKind: "osi",
    copyright: "郑大哥、荀爽-Herakleios、Horace-Maxwell 及贡献者",
    url: OPEN_SOURCE_META.xingqueRepoUrl,
    summaryZh:
      "核心架构、数理模型、多技法对照标准、中国玄学史与名人库体系源流；原始创建者郑大哥，荀爽-Herakleios 参与辅助设计，Horace-Maxwell 完成 Windows 工作站改良。",
    summaryEn:
      "Direct upstream source for architecture, mathematical models, multi-technique parity, and historical archives. Created by Zheng Dage, assisted by Xunshuang-Herakleios, and expanded for Windows by Horace-Maxwell.",
    featuredOnSite: true,
  },
  {
    id: "kentang-mit-suite",
    name: "kentang2017 术数算法家族（MIT 6 仓）",
    category: "origin-divination",
    license: "MIT License",
    licenseKind: "osi",
    copyright: "Copyright (c) 2023–2026 kentang2017 and contributors",
    url: "https://github.com/kentang2017",
    summaryZh:
      "涵盖 kintaiyi（太乙神数）、kinjinkou（金口诀）、kinwangji（皇极经世）、kinwuzhao（五兆卜法）、kinastro（坚占星：邵子/铁板/鬼谷/北极/南极/蠢子/演禽/策天/七政）与 kinqimen（奇门遁甲）六大开源计算库。",
    summaryEn:
      "Six MIT-licensed Chinese divination engines: kintaiyi (Taiyi), kinjinkou (Jin Kou Jue), kinwangji (Huangji Jingshi), kinwuzhao (Wu Zhao), kinastro (ShuSuan & Seven Luminaries), and kinqimen (Qi Men Dun Jia).",
    bundledLicenseId: "kinwangji",
    featuredOnSite: true,
  },
  {
    id: "kentang-unlicensed-trio",
    name: "taixuanshifa / jingjue / shenyishu",
    category: "origin-divination",
    license: "上游未声明显式开源许可",
    licenseKind: "no-explicit-license",
    copyright: "Ken Tang (kentang2017) and contributors",
    url: "https://github.com/kentang2017",
    summaryZh:
      "星阙参考端集成的太玄筮法、荆诀与神易数兵占算法源流（其中 shenyishu 上游 README 声明用于学术研究与文化传承）。",
    summaryEn:
      "Taixuanshifa, Jingjue, and Shenyishu divination engines referenced via upstream XingQue; intentionally not labeled MIT/GPL/BSD because no explicit upstream license file was found.",
    noteZh: "因上游快照未附带显式许可证文件，本声明严格不将其误标为 MIT / GPL / BSD 等协议。",
    noteEn: "Intentionally not labeled as MIT/Apache/GPL/BSD due to absence of an explicit upstream license file.",
  },
  {
    id: "flatlib",
    name: "flatlib（古典占星改写版）",
    category: "origin-divination",
    license: "MIT License",
    licenseKind: "osi",
    copyright: "Copyright (c) João Ventura and contributors",
    url: "https://github.com/flatangle/flatlib",
    summaryZh: "古典与希腊占星黄道坐标、尊贵度与相位推演逻辑参考。",
    summaryEn: "Classical and Hellenistic astrology calculations, zodiac coordinates, and dignities.",
    featuredOnSite: true,
  },
  {
    id: "lunar-javascript",
    name: "lunar-javascript",
    category: "origin-divination",
    license: "MIT License",
    licenseKind: "osi",
    copyright: "6tail (lunar-javascript contributors)",
    url: "https://github.com/6tail/lunar-javascript",
    summaryZh: "中国农历、二十四节气精确交节时刻、七十二候、干支历与通书黄历计算。",
    summaryEn: "Chinese lunar calendar, exact 24 solar term transitions, 72 pentads, stem-branch cycles, and almanac logic.",
    featuredOnSite: true,
  },
  {
    id: "qimen-calendar-benchmarks",
    name: "taobi / qimenpaipan / qfdk/qimen（奇门历法对照标尺）",
    category: "origin-divination",
    license: "MPL-2.0 / MIT（仅算法对照参考）",
    licenseKind: "inspiration",
    url: "https://github.com/Taogram/taobi",
    summaryZh: "星阙在研究与校验超神接气置闰/拆补节气边界时用作独立对照标尺，未拷贝任何源文件。",
    summaryEn: "Referenced solely as independent calendar-boundary verification benchmarks during Qi Men solar-term parity auditing; zero source files copied.",
    noteZh: "超神接气与拆补规则属古典公有历法规则，本项目以 Rust 独立实现并与参考端逐项核验。",
    noteEn: "Classical public-domain Qi Men rules independently implemented in Rust and verified against reference outputs.",
  },

  // =========================================================================
  // 02. 天文历算、星表与文史数据
  // =========================================================================
  {
    id: "swiss-ephemeris",
    name: "Swiss Ephemeris (pyswisseph)",
    category: "astronomy-data",
    license: "AGPL-3.0-only",
    licenseKind: "osi",
    copyright: "Copyright (c) Astrodienst AG, Zürich",
    url: "https://www.astro.com/swisseph/",
    summaryZh: "行星、月球、小行星、虚星与恒星高精度天体摄动星历引擎；亦是本项目采用 AGPL-3.0-only 的核心法务原因。",
    summaryEn: "High-precision planetary, lunar, asteroid, and fixed-star ephemeris; primary basis for Xuanyu's AGPL-3.0-only licensing.",
    featuredOnSite: true,
  },
  {
    id: "astronomy-engine",
    name: "astronomy-engine",
    category: "astronomy-data",
    license: "MIT License",
    licenseKind: "osi",
    copyright: "Copyright (c) Don Cross",
    url: "https://github.com/cosinekitty/astronomy",
    summaryZh: "浏览器端轻量天文历算引擎，用于本地实时星象与黄道天体位置辅助推算。",
    summaryEn: "Client-side astronomical calculation library supporting real-time celestial positions and lunar phases.",
  },
  {
    id: "d3-celestial",
    name: "d3-celestial（天球坐标参考数据）",
    category: "astronomy-data",
    license: "BSD 3-Clause License",
    licenseKind: "osi",
    copyright: "Copyright (c) 2015, Olaf Frohn",
    url: "https://github.com/ofrohn/d3-celestial",
    summaryZh: "全天 88 星座连线、IAU 星座边界与华夏三垣星官天区 J2000 坐标参考数据。",
    summaryEn: "J2000 celestial polylines for 88 Western constellations, IAU boundaries, and Chinese Three Enclosures asterisms.",
    featuredOnSite: true,
  },
  {
    id: "bsc5",
    name: "BSC5 亮星星表 (Yale Bright Star Catalog)",
    category: "astronomy-data",
    license: "MIT License",
    licenseKind: "osi",
    copyright: "Copyright (c) 2016 Bretton Wade",
    url: "https://github.com/brettonw/YaleBrightStarCatalog",
    summaryZh: "3D 天文馆实时星空穹顶所使用的恒星赤经、赤纬与星等基础星表。",
    summaryEn: "Bright star catalog coordinates and magnitudes powering the 3D planetarium sky dome.",
    bundledLicenseId: "bsc5",
  },
  {
    id: "geomagnetism",
    name: "geomagnetism & NOAA/BGS WMM 地磁模型",
    category: "astronomy-data",
    license: "Apache License 2.0",
    licenseKind: "osi",
    copyright: "Copyright 2015–2024 Natural Atlas, Inc. and contributors",
    url: "https://github.com/naturalatlas/geomagnetism",
    summaryZh: "罗盘与天星择日磁偏角计算；采用 NOAA/BGS 发布的 WMM2005 / WMM2010 系数以严格对齐参考端历史模型。",
    summaryEn: "Geomagnetic declination calculation using NOAA/BGS WMM2005 and WMM2010 coefficients for reference parity.",
    noteZh: "WMM2005 / WMM2010 实际有效期为 2005–2015 年，超限年份按兼容口径估算。",
    noteEn: "WMM2005/WMM2010 cover 2005–2015; out-of-range years are estimated using compatible reference rules.",
    bundledLicenseId: "geomagnetism",
  },
  {
    id: "astro-databank",
    name: "Astro-Databank / Astrodienst AG",
    category: "astronomy-data",
    license: "学术 / 非商业研究用途",
    licenseKind: "academic",
    copyright: "Astrodienst AG",
    url: "https://www.astro.com/astro-databank",
    summaryZh: "59,199 份名人出生时间与生平案例数据，仅供非商业占星学术研究使用，完整保留 Rodden Rating 信用评级。",
    summaryEn: "59,199 celebrity birth and biography records with Rodden Ratings retained; for non-commercial astrological research.",
    featuredOnSite: true,
  },
  {
    id: "wikipedia",
    name: "Wikipedia (维基百科)",
    category: "astronomy-data",
    license: "CC BY-SA 4.0",
    licenseKind: "academic",
    copyright: "Wikimedia Foundation & Wikipedia Contributors",
    url: "https://www.wikipedia.org/",
    summaryZh: "玄学史人物传记、历史都城考据与文献引述依据 CC BY-SA 4.0 协议引用并附来源标注。",
    summaryEn: "Historical biography summaries, ancient capital references, and citations attributed under CC BY-SA 4.0.",
  },
  {
    id: "kanripo-dianji",
    name: "漢籍リポジトリ (Kanripo) · 典籍数字文本",
    category: "astronomy-data",
    license: "CC BY-SA 4.0",
    licenseKind: "academic",
    copyright: "Kanseki Repository (Kanripo) Contributors",
    url: "https://www.kanripo.org/",
    summaryZh: "「典籍」书库中 77 种术数古籍（四库全书及珍本电子转录）的数字文本来源，按 CC BY-SA 4.0 署名并以相同方式共享。",
    summaryEn: "Digital text provider for 77 classical divination titles in the DianJi library, redistributed under CC BY-SA 4.0 with per-book attribution.",
    noteZh: "古籍原作属公版；CC BY-SA 4.0 仅约束数字文本转录与衍生文本，不改变玄语软件本体的 AGPL-3.0-only 许可。完整校验清单随源码提供。",
    noteEn: "Original classical works are public domain; CC BY-SA 4.0 governs the digital transcriptions and derivatives without altering Xuanyu's AGPL-3.0-only software license.",
    bundledLicenseId: "cc-by-sa-4.0",
    featuredOnSite: true,
  },
  {
    id: "zh-wikisource-dianji",
    name: "中文维基文库 (Wikisource) · 典籍数字文本",
    category: "astronomy-data",
    license: "CC BY-SA 4.0",
    licenseKind: "academic",
    copyright: "Wikimedia Foundation & Chinese Wikisource Contributors",
    url: "https://zh.wikisource.org/",
    summaryZh: "「典籍」书库中 59 种术数古籍的数字文本来源，逐书保留原条目链接、采集日期与 CC BY-SA 4.0 署名。",
    summaryEn: "Digital text provider for 59 classical divination titles in the DianJi library with preserved per-book URLs, retrieval dates, and CC BY-SA 4.0 attribution.",
    noteZh: "阅读层在底本基础上整理版式与句读，未经逐字人工校对，学术引用时请对照底本层并注明维基文库来源与 CC BY-SA 4.0。",
    noteEn: "Reading-layer layout and initial punctuation are preserved alongside the verbatim base layer; cite Wikisource and CC BY-SA 4.0 when redistributing.",
    bundledLicenseId: "cc-by-sa-4.0",
    featuredOnSite: true,
  },
  {
    id: "wikimedia-commons-dianji",
    name: "维基共享资源 (Wikimedia Commons) · 古籍原书影印本",
    category: "astronomy-data",
    license: "公有领域 (Public Domain)",
    licenseKind: "academic",
    copyright: "Wikimedia Commons / Public Domain Scans",
    url: "https://commons.wikimedia.org/",
    summaryZh: "「典籍」书库中 50 种珍稀术数古籍的原书扫描影印本来源（按页按需联网拉取并缓存在本机，不随包预打包图片）。",
    summaryEn: "On-demand public-domain page scans for 50 rare classical titles in the DianJi library, fetched per page and cached locally.",
    noteZh: "仅对书库白名单内登记的影印文件按页代理拉取，用户亦可直接前往 Wikimedia Commons 查阅完整原档。",
    noteEn: "Scan proxy strictly enforces the catalog whitelist; users can also open original Wikimedia Commons files directly.",
  },
  {
    id: "xuanshi-snapshot-boundary",
    name: "玄学史只读数据快照（来源边界声明）",
    category: "astronomy-data",
    license: "按原参考快照保留（不另授公有声明）",
    licenseKind: "no-explicit-license",
    summaryZh:
      "本机玄学史离线本地数据库与地理数据源自星阙（XingQue）参考版本，完整来源与校验清单随源码提供。",
    summaryEn:
      "Read-only XuanShi offline local database and geographic data preserved from the upstream XingQue reference version.",
    noteZh: "参考快照未逐条附带独立版权状态，本项目不将其中古籍整理、译文或编辑内容统称为公有领域或重新授权。",
    noteEn: "Individual entries do not carry per-record rights declarations and are not re-licensed or declared public domain.",
  },
  {
    id: "stellarium-inspiration",
    name: "Stellarium（天文馆交互灵感致谢）",
    category: "astronomy-data",
    license: "GPL-2.0（仅交互灵感，零源码引入）",
    licenseKind: "inspiration",
    copyright: "Stellarium contributors",
    url: "https://github.com/Stellarium/stellarium",
    summaryZh: "3D 天文馆的点选跟踪、拖拽释放与实时推演交互习惯受 Stellarium 启发，渲染器与控制代码完全独立自研。",
    summaryEn: "Planetarium click-to-track and time-playback UX conventions inspired by Stellarium; renderer and camera controls are independently written with zero GPL code included.",
    noteZh: "未引入任何 Stellarium 源码、资产或数据，仅作交互范式致谢。",
    noteEn: "Zero GPL-licensed source, assets, or data from Stellarium are incorporated.",
  },

  // =========================================================================
  // 03. 数学求解、本地化与跨端运行时
  // =========================================================================
  {
    id: "mxparser",
    name: "mXparser 4.4.2",
    category: "math-native",
    license: "Simplified BSD License",
    licenseKind: "osi",
    copyright: "Copyright (c) 2010–2020 Mariusz Gromada",
    url: "https://github.com/mariuszgromada/MathParser.org-mXparser/tree/v.4.4.2",
    summaryZh: "公式计算器帮助条目、常量/单位表、特殊角数值及 Gamma / Beta / 误差函数 / Lambert W 等特殊函数算法与校验参考。",
    summaryEn: "Formula catalog entries, constants, special-angle tables, and special-function algorithms (Gamma, Beta, erf, Lambert W).",
    bundledLicenseId: "mxparser",
  },
  {
    id: "arm-musl-math",
    name: "Arm Limited Math Routines (Emscripten 3.1.64 / musl)",
    category: "math-native",
    license: "MIT License",
    licenseKind: "osi",
    copyright: "Copyright (c) Arm Limited",
    url: "https://github.com/emscripten-core/emscripten/tree/3.1.64/system/lib/libc/musl/src/math",
    summaryZh: "公式引擎内置数学计算所采用的双精度 exp / log / pow 数学实现。",
    summaryEn: "Double-precision exp, log, and pow implementations used in the formula engine.",
    bundledLicenseId: "arm-math",
  },
  {
    id: "amd-win-libm",
    name: "AMD win-libm",
    category: "math-native",
    license: "MIT License",
    licenseKind: "osi",
    copyright: "Copyright (c) 2002–2019 Advanced Micro Devices, Inc.",
    url: "https://github.com/amd/win-libm",
    summaryZh: "Windows 数值计算对齐参考的开源数学库实现，许可原文随 Web 构建发布。",
    summaryEn: "Open-source math library reference for Windows numerical parity; license text shipped with web builds.",
    bundledLicenseId: "amd-win-libm",
  },
  {
    id: "opencc",
    name: "OpenCC / opencc-js（简繁转换与词典）",
    category: "math-native",
    license: "Apache License 2.0 / MIT",
    licenseKind: "osi",
    copyright: "BYVoid (OpenCC) & opencc-js / opencc-python-reimplemented contributors",
    url: "https://github.com/BYVoid/OpenCC",
    summaryZh: "前端繁简模式实时切换（opencc-js）及本机玄学史检索所嵌入的四份 OpenCC 0.1.7 简繁词典。",
    summaryEn: "Real-time Simplified/Traditional UI conversion (opencc-js) and four OpenCC 0.1.7 dictionaries embedded in native XuanShi search.",
    bundledLicenseId: "opencc",
    featuredOnSite: true,
  },
  {
    id: "pinyin4j",
    name: "pinyin4j 2.5.1（档案排序兼容数据）",
    category: "math-native",
    license: "GPL-2.0（仅输出排序对照表）",
    licenseKind: "inspiration",
    url: "https://pinyin4j.sourceforge.net/",
    summaryZh: "档案 XLSX 导出姓名排序表由星阙运行包内 pinyin4j 2.5.1 实测输出生成，确保首音排序兼容。",
    summaryEn: "Archive XLSX surname sort table generated from XingQue's bundled pinyin4j 2.5.1 outputs for sort-order parity.",
  },
  {
    id: "tauri-rust-tz",
    name: "Tauri 2 / Rust / tz-lookup",
    category: "math-native",
    license: "MIT / Apache-2.0 / CC0-1.0",
    licenseKind: "osi",
    url: "https://v2.tauri.app/",
    summaryZh: "桌面与移动端原生宿主框架（Tauri 2）、本地高性能计算引擎（Rust）以及离线经纬度时区查表（tz-lookup）。",
    summaryEn: "Cross-platform native shell (Tauri 2), local calculation core (Rust), and offline coordinate timezone lookup (tz-lookup).",
    featuredOnSite: true,
  },

  // =========================================================================
  // 04. 前端框架、界面组件、字体与导出
  // =========================================================================
  {
    id: "react-vite-tailwind",
    name: "React 19 / TypeScript / Vite / Tailwind CSS 4",
    category: "ui-rendering-fonts",
    license: "MIT / Apache-2.0",
    licenseKind: "osi",
    url: "https://react.dev/",
    summaryZh: "现代响应式前端框架、强类型系统、极速构建工具链与样式原语底座。",
    summaryEn: "Core UI rendering framework, static type system, build toolchain, and CSS utility foundation.",
    featuredOnSite: true,
  },
  {
    id: "base-ui-shadcn-reui",
    name: "Base UI / shadcn/ui / ReUI",
    category: "ui-rendering-fonts",
    license: "MIT License",
    licenseKind: "osi",
    copyright: "Copyright (c) MUI (Base UI) / 2023 shadcn / 2025 Keenthemes Inc (ReUI)",
    url: "https://base-ui.com/",
    summaryZh: "无障碍交互原语（Dialog / Tabs / Select / Popover / RadioGroup）、共享组件架构与 NumberField 适配源。",
    summaryEn: "Accessible UI primitives (Dialog, Tabs, Select, Popover, RadioGroup), shared component patterns, and ReUI NumberField adaptation.",
    bundledLicenseId: "shadcn-ui",
  },
  {
    id: "reui-number-field",
    name: "ReUI Number Field（组件适配来源）",
    category: "ui-rendering-fonts",
    license: "MIT License",
    licenseKind: "osi",
    copyright: "Copyright (c) 2025 Keenthemes Inc",
    url: "https://github.com/keenthemes/reui",
    summaryZh: "数值输入组件改编自 ReUI Base UI Number Field，并针对尺寸、主题与校验做了本地化适配。",
    summaryEn: "Number-field component adapted from ReUI Base UI with local sizing, theming, and validation.",
    bundledLicenseId: "reui",
  },
  {
    id: "ncdai-wheel-picker",
    name: "@ncdai/react-wheel-picker 1.2.3（含本地补丁）",
    category: "ui-rendering-fonts",
    license: "MIT License",
    licenseKind: "osi",
    copyright: "ncdai / react-wheel-picker contributors",
    url: "https://github.com/ncdai/react-wheel-picker",
    summaryZh: "移动端与紧凑态滚轮日期时间选择器的底层交互引擎。",
    summaryEn: "Wheel-picker interaction engine for touch date/time selectors.",
    noteZh: "针对交互流畅度、资源清理与无障碍减弱动效体验做了本地适配优化。",
    noteEn: "Locally adapted for scroll-state stability, resource cleanup, frame timing, and reduced-motion accessibility.",
  },
  {
    id: "motion",
    name: "Motion (Framer Motion)",
    category: "ui-rendering-fonts",
    license: "MIT License",
    licenseKind: "osi",
    copyright: "Motion / Framer Motion contributors",
    url: "https://github.com/motiondivision/motion",
    summaryZh: "页面转场与阻尼动效辅助，MIT 许可原文随 Web 构建发布。",
    summaryEn: "Transition and damping animation engine; MIT license text shipped with web builds.",
    bundledLicenseId: "motion",
  },
  {
    id: "three-d3-echarts",
    name: "Three.js / D3 / ECharts",
    category: "ui-rendering-fonts",
    license: "MIT / ISC / Apache-2.0",
    licenseKind: "osi",
    url: "https://threejs.org/",
    summaryZh: "3D 天文馆与三维星盘（Three.js）、星盘矢量几何与历史地图（D3）、玄学史统计图谱（ECharts）。",
    summaryEn: "3D planetarium & star charts (Three.js), SVG geometry & maps (D3), and historical analytics charts (ECharts).",
    featuredOnSite: true,
  },
  {
    id: "icons-suite",
    name: "Lucide Icons / Lobe Icons / Primer Octicons",
    category: "ui-rendering-fonts",
    license: "ISC / MIT License",
    licenseKind: "osi",
    copyright: "Lucide Contributors / 2023 LobeHub / 2026 GitHub Inc.",
    url: "https://lucide.dev/",
    summaryZh: "全站极简线稿图标（Lucide）、AI 问策模型供应商标识（@lobehub/icons-static-svg 1.106.0）与 GitHub 登录图标（Primer Octicons）。",
    summaryEn: "UI line icons (Lucide), AI provider marks (Lobe Icons 1.106.0), and GitHub OAuth icon (Primer Octicons).",
    noteZh: "各模型商及第三方平台商标与品牌标识归各自权利人所有，仅作供应商识别用途。",
    noteEn: "Provider brand names and logos remain property of their respective trademark holders, used solely for identification.",
    bundledLicenseId: "lobe-icons",
  },
  {
    id: "primer-octicons",
    name: "Primer Octicons (mark-github-16)",
    category: "ui-rendering-fonts",
    license: "MIT License",
    licenseKind: "osi",
    copyright: "Copyright (c) 2026 GitHub Inc.",
    url: "https://github.com/primer/octicons",
    summaryZh: "登录授权面板中的 GitHub 标识图标。",
    summaryEn: "GitHub brand mark icon used in OAuth sign-in controls.",
    bundledLicenseId: "primer-octicons",
  },
  {
    id: "surface-optical-libs",
    name: "Solid Glass / Liquid Glass OSS / Glassy UI",
    category: "ui-rendering-fonts",
    license: "MIT License",
    licenseKind: "osi",
    copyright: "Copyright (c) 2026 DeepLethe / Liquid Glass OSS / Glassy UI contributors",
    url: "https://github.com/shadcn-ui/ui",
    summaryZh: "移动端悬浮光学底栏与早期玻璃材质适配层参考许可，完整 MIT 许可原文保留于客户端包内。",
    summaryEn: "Optical surface & glass refraction adapters retained with full upstream MIT license texts.",
    bundledLicenseId: "liquid-glass-oss",
  },
  {
    id: "lxgw-wenkai-screen",
    name: "LXGW WenKai Screen（霞鹜文楷 · 屏幕阅读版）",
    category: "ui-rendering-fonts",
    license: "SIL Open Font License 1.1 (OFL-1.1)",
    licenseKind: "osi",
    copyright: "2021–2026 LXGW / 2020 The Klee Project Authors (Fontworks Inc.)",
    url: "https://github.com/lxgw/LxgwWenKai-Screen",
    summaryZh: "玄语全站主阅读与界面字体（通过按需 unicode-range WOFF2 分片自托管分发），兼顾屏幕清晰度、简繁古籍字库覆盖与温润人文笔意。",
    summaryEn: "Primary UI and reading typeface across Xuanyu web & site (self-hosted via unicode-range WOFF2 chunks), combining screen legibility with warm CJK humanist strokes.",
    featuredOnSite: true,
  },
  {
    id: "fonts-ofl",
    name: "Noto Serif SC / Noto Sans SC / JetBrains Mono",
    category: "ui-rendering-fonts",
    license: "SIL Open Font License 1.1 (OFL-1.1)",
    licenseKind: "osi",
    copyright: "Adobe / Google LLC (Noto CJK) & JetBrains s.r.o.",
    url: "https://github.com/notofonts/noto-cjk",
    summaryZh: "思源宋体与思源黑体（通过 Fontsource 随包分发及 PDF 导出子集嵌入）以及天文遥测等宽字体 JetBrains Mono。",
    summaryEn: "Bundled Noto Serif SC / Noto Sans SC (including PDF export CJK subset) and JetBrains Mono telemetry typography.",
    featuredOnSite: true,
  },
  {
    id: "jigmo-rare-cjk",
    name: "Jigmo（罕见字扩展子集字体 HorosaRareCJK）",
    category: "ui-rendering-fonts",
    license: "CC0 1.0 Universal (Public Domain)",
    licenseKind: "osi",
    copyright: "Jigmo / GlyphWiki (CC0 1.0)",
    url: "https://kamichikoichi.github.io/jigmo/",
    summaryZh: "面向 CJK 扩展 B 及以后码位（U+20000–U+3FFFF）的罕见字子集字体（源自 GlyphWiki，以 CC0 1.0 公有领域献出），随包以 WOFF2 网页字体及矢量 PDF 导出 TTF 子集形式分发。",
    summaryEn: "CC0 1.0 subset font derived from Jigmo / GlyphWiki covering rare CJK Extension B+ code points (U+20000–U+3FFFF) in classical texts and star catalogs, bundled as both WOFF2 webfont and vector PDF TTF subset.",
    noteZh: "字体族更名为 HorosaRareCJK 并限定 unicode-range，仅加载典籍与星表实际出现的罕见字，不与本机已装 Jigmo 冲突。",
    noteEn: "Renamed to HorosaRareCJK and scoped via unicode-range to load only rare glyphs actually used in bundled texts and catalogs without colliding with a local Jigmo install.",
    featuredOnSite: true,
  },
  {
    id: "pdf-docx-markdown",
    name: "pdf-lib / pdfjs-dist / docx / mammoth / marked",
    category: "ui-rendering-fonts",
    license: "MIT / Apache-2.0",
    licenseKind: "osi",
    copyright: "Andrew Dillon (pdf-lib), Mozilla (pdf.js) & contributors",
    url: "https://github.com/Hopding/pdf-lib",
    summaryZh: "纯本地离线 PDF / DOCX 命盘与 AI 研判报告导出、文档解析及 Markdown 排版渲染。",
    summaryEn: "Fully offline local PDF/DOCX chart & reading report export, document parsing, and Markdown rendering.",
  },
] as const;

export function getSiteCredits(locale: "zh" | "en") {
  return OPEN_SOURCE_CREDITS.filter((item) => item.featuredOnSite).map((item) => ({
    name: item.name,
    text: locale === "zh" ? item.summaryZh : item.summaryEn,
    license: item.license,
    url: item.url,
  }));
}
