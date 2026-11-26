import type { SiteCopy } from "./types";

export const zh: SiteCopy = {
  meta: {
    siteName: "玄语 Horosa",
    brandSub: "观星识己",
    tagline: "把星图与术数，收进一个安静的工作台。",
    defaultDescription:
      "玄语 Horosa 是一个本地优先的星图与传统术数工作台，覆盖占星、八字、紫微、六壬、奇门、六爻、太乙、风水与塔罗等技法。",
    localeLabel: "中文",
    htmlLang: "zh-CN",
  },
  nav: {
    features: "功能",
    guide: "指南",
    download: "下载",
    changelog: "更新日志",
    about: "关于",
    online: "在线使用",
    github: "GitHub",
    menu: "菜单",
    close: "关闭",
    primaryNavLabel: "主导航",
    footerNavLabel: "页脚导航",
    skipToContent: "跳到主要内容",
  },
  actions: {
    download: "下载客户端",
    downloadShort: "下载",
    online: "在线使用",
    theme: "主题",
    themeSystem: "跟随系统",
    themeSystemShort: "系统",
    themeInk: "墨夜",
    themePaper: "宣纸",
    language: "语言",
    switchLanguage: "切换到英文",
    github: "GitHub 上游开源仓库",
    external: "在新标签页打开",
    openMenu: "打开导航菜单",
    closeMenu: "关闭导航菜单",
  },
  common: {
    comingSoon: "即将上线",
    screenshotPending: "截图待补",
    screenshotPendingNote: "新客户端截图将在视觉验收后补入；此处不使用旧项目截图。",
    status: "状态",
    learnMore: "查看功能",
    backHome: "返回首页",
    notFoundTitle: "这一页没有星图",
    notFoundText: "地址可能已变更，或这一页尚未建立。可以回到首页，或从功能与指南继续。",
    all: "全部",
  },
  status: {
    ready: "已可用",
    partial: "部分可用",
    "needs-backend": "需后端",
    upcoming: "即将上线",
  },
  statusDescription: {
    ready: "主入口与所列能力已在当前客户端接入。",
    partial: "核心入口可用，但仍有子页签或结果字段在补齐。",
    "needs-backend": "需要尚未随包的服务端能力或外部计算服务，未配置时不会生成假结果。",
    upcoming: "入口或外壳存在，但尚未达到可用状态。",
  },
  groups: {
    命: { name: "命", tagline: "以出生时刻为起点的本命与推运。", index: "壹" },
    卜: { name: "卜", tagline: "以当下时刻与所问之事为起点的起局与占断。", index: "贰" },
    工具: { name: "工具", tagline: "历法、星图、资料与日常工具。", index: "叁" },
  },
  home: {
    heroEyebrow: "HOROSA · 观星识己",
    heroTitle: ["把星图与术数，", "收进一个安静的", "工作台。"],
    heroLead:
      "玄语是一套把西方占星、中国传统术数与文史资料放在同一处的工作台。界面克制，计算有据，本机优先。",
    heroBadges: ["本地优先", "无需注册", "离线档案"],
    primaryCta: "下载客户端",
    secondaryCta: "在线使用",
    platformLine: "Windows · Android · HarmonyOS",
    heroArtLabel: "装饰用细线星盘，非界面截图",
    heroArtVertical: "星历 · 术数 · 文史",
    heroScreenshotTitle: "工作台界面",
    heroScreenshotCaption: "新客户端工作台截图待补。当前版本正在完成视觉与功能验收。",
    commitmentsEyebrow: "四个承诺",
    commitmentsTitle: "先把基础做对，再谈风格。",
    commitmentsLead: "所有盘面来自真实计算；没有结果时，界面会明确说没有。",
    commitments: [
      {
        title: "本地优先",
        text: "客户端内已接入的核心计算在本机完成。在线版与需要服务端的子页签会单独标注。",
      },
      {
        title: "真实计算",
        text: "盘面来自星历、随包引擎或已配置的本机服务，不以示例数据冒充结果。",
      },
      {
        title: "一屏工作台",
        text: "命、卜、工具与资料在同一套导航中切换，不必在多个窗口之间搬运输入。",
      },
      {
        title: "数据属于你",
        text: "档案默认留在设备；可导出 JSON、导入备份，登录不会自动上传。",
      },
    ],
    capabilityEyebrow: "三组能力",
    capabilityTitle: "一套反复使用的工作台，而不是一次性的演示。",
    capabilityLead:
      "菜单结构与客户端同源。每一项都标注当前真实状态：已可用、部分可用、需后端或即将上线。",
    capabilityViewAll: "查看全部功能",
    capabilityCountTemplate: "{menus} 个主菜单 · {subtabs} 个子页签",
    galleryEyebrow: "工作台",
    galleryTitle: "真实界面，等验收完成后再出现。",
    galleryLead: "以下版式为新客户端预留的截图位。我们不会用旧星阙截图或合成界面代替。",
    galleryNote: "截图待补。发布前将换成新客户端真实截图，并补尺寸与图注。",
    gallery: [
      { title: "占星工作台", caption: "本命盘、宫位与古典侧栏" },
      { title: "八字长卷", caption: "四柱、大运与流时" },
      { title: "奇门九宫", caption: "五盘信息与神煞" },
      { title: "三维星盘", caption: "天球、星体与轨道" },
    ],
    localEyebrow: "本地优先",
    localTitle: "安静地计算，明确地保存。",
    localLead:
      "玄语不把「登录」当作使用前提，也不把「上云」当作默认动作。需要离开设备的能力，必须在界面里被说清楚。",
    localPoints: [
      { title: "离线核心", text: "已接入的本机引擎无需网络；在线版依赖计算服务时会明确提示。" },
      { title: "显式保存", text: "结果先以临时状态存在，只有你选择保存时才写入设备或云端。" },
      { title: "可带走的备份", text: "本地档案支持 JSON 导出与导入；移动端通过系统文件选择器完成往返。" },
      { title: "AI 之前先预览", text: "只有你确认事实与问题后，所选摘要才会发送给已配置的服务商。" },
    ],
    localOnlineTitle: "在线版与客户端",
    localOnlineText:
      "在线版使用同一套界面与 API 契约，不需要注册即可使用已接入能力。登录只解锁云档案等能力，不会自动上传本地记录。",
    localOnlineCta: "打开在线版",
    downloadEyebrow: "获取玄语",
    downloadTitle: "安装包尚未发布。",
    downloadLead:
      "当前仓库仍是开发版本，Windows、Android 与 HarmonyOS 构建产物均未列入下载站。没有真实文件时，我们不显示大小、哈希或下载按钮。",
    downloadStatus: "构建产物准备中",
    downloadPageCta: "查看平台状态",
    downloadOnlineCta: "先在线使用",
    faqEyebrow: "常见问题",
    faqTitle: "你需要知道的边界。",
    faq: [
      {
        question: "需要注册吗？",
        answer:
          "不需要。已接入的计算能力可在未登录时使用。账号用于云档案等明确需要跨设备的能力，登录不会自动上传本机记录。",
      },
      {
        question: "真的能离线使用吗？",
        answer:
          "客户端内已接入的本机计算可以在无网络时使用，本地档案也支持离线回看。在线版需要网络和服务端；部分子页签还依赖本机原生服务或尚未移植的后端，功能页会逐项标注。",
      },
      {
        question: "数据存在哪里？",
        answer:
          "默认存在当前设备或浏览器的本地存储。只有你明确保存云端副本，或在 AI 面板确认发送事实后，数据才会离开设备。移动端可用系统文件选择器导出 JSON 备份。",
      },
      {
        question: "和星阙原项目是什么关系？",
        answer:
          "玄语是独立的跨平台工程，架构、数理模型与部分数据来自开源项目「星阙」。屏幕上的品牌是玄语；星阙只作为来源与致谢出现。",
      },
      {
        question: "为什么现在没有安装包？",
        answer:
          "当前版本仍在本机验收，生产签名、正式域名与发布流程都未完成。下载页只会在真实产物、校验值和发布记录齐备后显示按钮。",
      },
      {
        question: "在线版和客户端有什么区别？",
        answer:
          "两者共用同一套界面与 API 契约，不维护第二套排盘逻辑。客户端侧重本机计算与离线档案；在线版直接打开工作台，计算依赖站点的服务端配置。",
      },
    ],
    closingEyebrow: "现在开始",
    closingTitle: "先看看它能做什么，再决定是否安装。",
    closingText: "功能清单会如实标注完成度；在线版可以直接打开，不需要先注册。",
  },
  features: {
    eyebrow: "功能总览",
    title: "功能与边界，清楚标注。",
    lead:
      "按技法和状态浏览客户端功能；部分功能需要计算服务，具体可用范围以客户端实际结果为准。",
    noteTitle: "关于这份清单",
    noteText:
      "功能参考星阙原项目，说明根据当前客户端整理；部分项目已复核，状态会随功能进展更新。",
    sourceNote:
      "功能目录与客户端菜单同步，状态说明包含人工维护的使用边界。",
    searchLabel: "搜索功能",
    searchPlaceholder: "搜索技法、子页签或能力…",
    clearSearch: "清除搜索",
    filterLabel: "按分组筛选",
    noResultsTitle: "没有匹配的功能",
    noResultsText: "换一个关键词，或把筛选切回「全部」。",
    subtabsLabel: "子页签",
    capabilitiesLabel: "已接入的代表能力",
    statusNoteLabel: "状态说明",
    countTemplate: "共 {menus} 个主菜单 · {subtabs} 个子页签",
    reviewedLabel: "部分功能说明校核于",
    countsLabel: "状态分布",
    statusLegendTitle: "状态说明",
    itemBackendNote: "这个入口仍依赖未随包的后端，当前不会被描述为已可用。",
    filterStatusLabel: "按状态筛选",
  },
  download: {
    eyebrow: "下载",
    title: "下载玄语。",
    lead:
      "这里只列出真实存在的发布产物。当前没有公开安装包，因此页面不会给出下载按钮、文件大小或 SHA256。",
    statusBannerTitle: "构建产物准备中",
    statusBannerText:
      "Windows、Android 与 HarmonyOS 都尚未发布。开发构建不等于公开版本；签名、版本说明与校验文件齐备后才会开放。",
    currentVersionLabel: "仓库版本",
    unpublishedLabel: "尚未公开发布",
    publishedLabel: "已发布",
    releaseDateLabel: "发布日期",
    requirementsLabel: "系统要求",
    installLabel: "安装说明",
    notesLabel: "发布说明",
    fileLabel: "文件名",
    sizeLabel: "文件大小",
    shaLabel: "SHA256",
    downloadButton: "下载安装包",
    mirrorButton: "镜像下载",
    pendingButton: "构建产物准备中",
    pendingNote: "没有真实文件时，此按钮保持禁用。",
    noArtifact: "尚未登记构建产物。",
    onlineEyebrow: "不想安装？",
    onlineTitle: "直接在浏览器打开工作台。",
    onlineText:
      "在线版匿名可用，使用同一套界面与 API 契约。计算依赖当前站点的服务端配置；未就绪时会明确提示。",
    onlineCta: "打开在线版",
    verifyTitle: "校验与发布原则",
    verifyText:
      "发布条目必须包含真实文件、大小、SHA256 与至少一个 HTTPS 下载地址。未发布平台不显示任何占位链接。",
    verifyBullets: [
      "优先使用 GitHub Releases，站点镜像仅作为备用。",
      "页面显示的 SHA256 应为发布文件的完整小写值。",
      "已发布状态才会启用下载按钮；构建时校验字段，缺项即拒绝。",
      "当前没有任何可用产物，因此没有可校验的哈希。",
    ],
    historyTitle: "历史版本",
    historyEmpty: "暂无已发布的历史版本。",
    historyUnsafeNote: "旧版本只会作为回退选项展示，并明确标注「不推荐」。",
    notesTitle: "发布说明",
  },
  guide: {
    eyebrow: "使用指南",
    title: "从第一次排盘，到日常回看。",
    lead:
      "这页只描述当前客户端真实存在的路径。遇到需要后端或尚未接入的能力，界面会明确提示，而不是给出模拟结果。",
    tocLabel: "本页目录",
    tocMobile: "展开目录",
    screenshotLabel: "截图待补",
    sections: [
      {
        id: "first-use",
        title: "第一次使用",
        paragraphs: [
          "玄语把「输入、计算、保存」分成三步。未登录也可以完成已接入的排盘；结果在明确保存前只是临时状态。",
        ],
        steps: [
          "打开客户端，或进入在线版。",
          "录入出生日期、时间与出生地；需要时手动核对经纬度。",
          "从命、卜或工具分组选择技法，并确认输入预览。",
          "执行计算，阅读盘面与信息区；缺数据的地方会明确标为未取数。",
          "需要留存的记录，选择「保存到此设备」；也可以稍后再保存。",
        ],
        note: "如果某个技法显示「需后端」，说明当前环境缺少对应服务，不会自动降级为估算盘。",
        screenshot: "首次输入与技法选择界面待补。",
      },
      {
        id: "profiles",
        title: "生辰档案",
        paragraphs: [
          "生辰档案保存的是计算所需的输入，而不是平台账号。你可以建立多个档案，在排盘页快速切换，并分别编辑或删除。",
          "删除档案前请确认是否有需要导出的内容。移动端和桌面端都支持本地档案；具体存储位置由宿主环境决定。",
        ],
        bullets: [
          "新建：填写称呼、日期、时间与地点，核对时区与经纬度。",
          "切换：在工作台输入区选择已有档案，避免重复录入。",
          "编辑：修改后会按新输入重新计算，旧结果不会自动改写。",
          "删除：从档案管理移除；如需保留，请先导出备份。",
        ],
      },
      {
        id: "technique",
        title: "选择技法",
        paragraphs: [
          "主菜单分为命、卜和工具。带二级页签的技法会在工作台顶部显示子页签，例如合盘模式或择日分册。",
          "功能页的状态说明与客户端同源。已可用表示主入口已接入；部分可用表示仍有字段或子页签在补齐；需后端表示当前环境缺少服务。",
        ],
        bullets: [
          "命：占星、八字、紫微、七政、印占、合盘与数算等。",
          "卜：三式、六壬、奇门、六爻、太乙、风水与塔罗等。",
          "工具：黄历、天文馆、3D 星盘、数据库与择日等。",
        ],
      },
      {
        id: "workbench",
        title: "读懂工作台",
        paragraphs: [
          "工作台通常由输入区、盘面、信息卡与设置组成。在手机上，输入与结果可能分步显示；在桌面上，它们会并排展开。",
          "盘面中的空白、横线或「未取数」都是有意义的状态。它们表示对应字段没有真实结果，而不是页面加载失败。",
        ],
        bullets: [
          "输入区：档案、时间、地点与该技法的专属参数。",
          "盘面：星曜、宫位、卦爻或九宫等结构性结果。",
          "信息卡：从盘面派生的文字、表格与解读入口。",
          "帮助与设置：查看该技法的操作说明，或调整显示选项。",
        ],
        screenshot: "工作台输入区与结果区截图待补。",
      },
      {
        id: "save",
        title: "保存与回看",
        paragraphs: [
          "保存时会保留输入、完整结果、核心版本、计算时间、技法类型与备注。之后可以在本机档案中搜索、筛选与回看。",
          "JSON 备份包含本地记录与设置。导入前请确认文件来源；移动端使用系统文件选择器，文件大小和路径仍受系统与浏览器约束。",
        ],
        bullets: [
          "本地档案：离线可打开，按技法、时间或关键词查找。",
          "回收站：删除后的记录按客户端提供的恢复能力处理。",
          "备注与标签：用于整理长期记录，不影响原始计算结果。",
          "备份与导入：建议在重大更新或更换设备前导出一份。",
        ],
      },
      {
        id: "ai",
        title: "AI 分析",
        paragraphs: [
          "AI 分析是可选能力，需要服务端配置真实服务商。未配置时界面会明确显示不可用，不会生成模拟回答或假历史。",
          "发送前，玄语会展示将要发送的事实摘要与问题。请先检查是否包含你不想离开设备的信息，再决定是否确认。",
        ],
        bullets: [
          "选择来源：使用当前盘面或已保存档案。",
          "核对事实：检查盘面摘要、问题与所选技法。",
          "确认发送：只有确认后才会向已配置的服务商提交。",
          "任务与追问：可在历史中查看、追问或取消进行中的任务。",
        ],
        note: "AI 输出可能包含错误或幻觉，仅供传统文化研习与文本参考，不构成专业建议。",
      },
      {
        id: "offline",
        title: "离线与在线",
        paragraphs: [
          "客户端内已接入的本机计算不依赖网络；本地档案可以离线回看。在线版则直接使用站点的服务端计算，因此需要网络与可用的后端。",
          "同一技法在两种环境下的可用性可能不同。功能页与工作台都会显示当前状态；请以实际界面提示为准。",
        ],
        bullets: [
          "客户端：优先本机引擎；部分页签调用本机原生服务。",
          "在线版：匿名可用，计算经站点服务端完成。",
          "登录：只在需要云档案等能力时使用，不会自动上传本地记录。",
          "服务未就绪：明确提示「计算服务未就绪」，不伪造结果。",
        ],
      },
      {
        id: "privacy",
        title: "数据与隐私",
        paragraphs: [
          "玄语默认不设遥测、广告 SDK 或第三方行为统计。生辰、地点、档案与备注留在本地，除非你主动保存云端副本或确认发送 AI 请求。",
          "你可以随时删除本地档案、清理浏览器存储，或使用导出功能保存自己的备份。删除后的数据能否恢复，取决于宿主存储和回收站设置。",
        ],
        bullets: [
          "查看：在档案页确认当前保存位置与记录来源。",
          "导出：使用 JSON 备份保存可迁移的数据。",
          "删除：从档案管理移除，必要时再清空回收站。",
          "AI：先在事实预览中确认发送范围与接收方。",
        ],
      },
      {
        id: "faq",
        title: "常见问题",
        paragraphs: [
          "安装包尚未公开发布。下载页只会展示真实发布记录，因此当前没有文件、大小或校验值。",
          "如果桌面端被安全软件提示，请先确认文件来源和发布页的 SHA256；本项目目前没有可对外分发的签名安装包。",
        ],
        bullets: [
          "看不到某个子页签：该入口可能尚未完成，或需要当前环境没有的服务。",
          "结果中有「未取数」：表示对应字段没有真实数据，不是显示错误。",
          "更换设备：先导出 JSON 备份，再在新设备导入。",
          "更新：遵循实际发布说明；本页不承诺自动更新或固定版本号。",
        ],
      },
      {
        id: "shortcuts",
        title: "快捷键与移动操作",
        paragraphs: [
          "桌面端使用标准键盘焦点与 Tab 导航；弹层可用 Esc 关闭。具体技法可能有自己的快捷键，请以工作台帮助面板为准。",
          "手机端使用底部导航、顶部返回与可折叠抽屉。常用操作会遵循系统安全区，并尽量保持 44px 以上的触控区域。",
        ],
        bullets: [
          "键盘：Tab 移动焦点，Enter 或 Space 激活控件。",
          "弹层：优先使用关闭按钮，Esc 是否可用取决于宿主环境。",
          "手机：从底部导航切换命、卜、工具与我的。",
          "长列表：使用页面滚动，不横向拖动盘面，以免误触。",
        ],
      },
    ],
  },
  changelog: {
    eyebrow: "更新日志",
    title: "按批次交付，不按宣传节奏。",
    lead:
      "版本记录只列出已实际完成并通过本机验证的内容。当前没有任何版本公开发布，日期表示验收阶段，而不是商店上线时间。",
    currentLabel: "当前开发版",
    unpublishedLabel: "尚未公开发布",
    publishedLabel: "已发布",
    knownIssuesTitle: "已知问题",
    releaseNoteTitle: "发布状态",
    releaseNoteText:
      "本页不是下载记录。只有真实产物、签名状态和校验值都齐备，下载页才会出现按钮。",
    backToTop: "回到顶部",
  },
  about: {
    eyebrow: "关于",
    title: "一个独立延续，而不是一次改名。",
    lead:
      "玄语承接星阙开源项目积累的算法与资料，以移动端、现代网页和桌面交付为目标重新搭建。品牌与工程独立，来源清楚致谢。",
    intro: [
      "玄语 Horosa 是一个本地优先的多技法工作台。它把西方占星、中国传统术数、历法与文史资料放进同一套界面，同时保留每条计算路径的来源与边界。",
      "项目已从最初的三类核心对照，扩展到结构化模块、匿名本地档案、离线回看与多端交付。我们优先修复「看起来有、其实算不出」的问题，再补新的入口。",
      "当前版本仍是开发阶段。没有公开安装包，也不把未完成的后端能力写成已上线。",
    ],
    quote: "没有结果时，界面应当说没有。",
    quoteSource: "玄语设计与验收原则",
    principlesEyebrow: "设计原则",
    principlesTitle: "克制、可核对、可带走。",
    principles: [
      {
        title: "真实先于完整",
        text: "缺字段就显示未取数，缺服务就显示需后端。不用示例盘、随机结果或前端估算填满界面。",
      },
      {
        title: "本地先于云端",
        text: "计算与档案默认留在设备；云功能必须由用户明确触发，登录不等于自动同步。",
      },
      {
        title: "阅读先于装饰",
        text: "细线、留白与宋体服务于长时间阅读。官网沿用客户端的墨夜与宣纸，而不是另造一套营销视觉。",
      },
    ],
    stackEyebrow: "技术构成",
    stackTitle: "同一套契约，跨多个宿主。",
    stackText:
      "核心、界面与数据层分开演进。官网是独立静态站，不复制客户端排盘逻辑；在线版仍由客户端构建承接。",
    stack: [
      { label: "核心", value: "Rust 星历与术数引擎、独立固定核心服务" },
      { label: "界面", value: "React 19 + TypeScript，Tauri、Android 与 HarmonyOS 宿主" },
      { label: "资料", value: "随包玄学史、名人星盘与历法数据，离线读取" },
      { label: "官网", value: "Vite 静态预渲染，仅复用设计令牌，不引用客户端代码" },
    ],
    creditsEyebrow: "开源致谢",
    creditsTitle: "站在公开成果之上。",
    creditsText:
      "星阙开源项目及其上游算法、数据和维护者是本工程的重要基础。以下致谢不改变各上游许可证的效力。",
    credits: [
      {
        name: "星阙 Horosa",
        text: "架构、数理模型、部分源码与文史数据来源。原始创建者郑大哥，荀爽-Herakleios 参与辅助设计，Horace-Maxwell 完成 Windows 工作站改良。",
        license: "AGPL-3.0-only",
      },
      {
        name: "kentang2017",
        text: "长期公开的传统术数 Python 算法库，为大六壬、奇门、紫微等推演提供基础。",
        license: "按上游项目声明",
      },
      {
        name: "Swiss Ephemeris",
        text: "高精度行星、月球、虚星与恒星位置计算，是本项目星历能力的底层基础。",
        license: "AGPL-3.0-only",
      },
      {
        name: "d3-celestial / flatlib",
        text: "天球坐标、星座边界与古典占星工具思路；按各自许可证保留声明。",
        license: "BSD-3-Clause / MIT",
      },
      {
        name: "Astro-Databank",
        text: "名人出生数据与 Rodden 评级等来源字段，仅用于非商业占星学术研究。",
        license: "学术 / 非商业使用",
      },
    ],
    statusEyebrow: "当前状态",
    statusTitle: "开发中，未公开发布。",
    statusText:
      "0.3.0 已完成匿名排盘、本地档案与 Android / HarmonyOS 模拟器路径的本机验证。生产签名、公开下载、正式域名与完整桌面迁移仍在进行。",
    upstreamNote:
      "本站导航中的 GitHub 指向星阙上游开源仓库，因为玄语当前尚未建立独立公开仓库。上游仓库不是玄语官方下载页。",
  },
  legal: {
    eyebrow: "法律与隐私",
    title: "把边界写在明处。",
    lead:
      "以下是面向玄语官网、在线版与客户端的简明说明，不替代完整许可证或针对你所在地区的法律意见。上线前仍应由项目维护者复核。",
    updatedLabel: "最后更新",
    tocLabel: "本页目录",
    tocMobile: "展开目录",
    sections: [
      {
        id: "terms",
        title: "许可与使用",
        paragraphs: [
          "玄语软件以 GNU Affero 通用公共许可证第 3 版（AGPL-3.0-only）授权。你可以在该许可证范围内运行、研究、修改与再分发源码，并须保留上游版权、许可与第三方声明。",
          "网站文案、图形与商标标识不因软件开源而自动获得商业使用授权。未经许可，不得以「玄语」或可能造成混淆的标识进行收费背书、假冒发布或误导性宣传。",
          "本项目当前未公开发布安装包。任何第三方提供的所谓「破解版」「会员版」或「代充值」渠道均非本工程授权渠道。",
        ],
        bullets: [
          "核心排盘与传统文化内容仅供研习、文献考据与娱乐交流。",
          "所有盘面与 AI 文本不构成医疗、心理、法律、投资或人生决策建议。",
          "上游组件仍受各自许可证约束；如有冲突，以相应许可证为准。",
        ],
      },
      {
        id: "privacy",
        title: "隐私政策",
        paragraphs: [
          "玄语采用本地优先原则。出生资料、地点、档案、备注与设置默认保存在当前设备或浏览器的本地存储中，不设默认上传、行为画像或广告追踪。",
          "只有在你明确选择云端保存、登录并使用云档案，或确认 AI 发送时，相关数据才会离开设备。登录本身不会自动上传本地记录。",
          "选择 GitHub、Google 或 Discord 登录或绑定时，玄语账号服务会用平台账号标识、已验证的邮箱和名称建立或识别账号。服务端保存账号绑定关系和平台提供的头像地址，授权令牌只在当次身份校验中使用。客户端显示平台头像时，会从对应平台加载图片。绑定状态和头像设置可在「我的」查看。",
          "选择 QQ 登录或绑定时，玄语使用 QQ 为本应用提供的 OpenID、昵称和头像地址。使用 LINUX DO 时，玄语使用论坛账号标识、昵称和头像地址。首次授权后可以直接登录，选择通过邮箱注册时，玄语会向你填写的邮箱发送验证码。授权令牌仅用于当次身份校验。",
          "关联已有邮箱账号时，玄语会验证两个账号并展示合并预览。经你确认后，当前账号的第三方登录方式和云档案会迁入原邮箱账号。",
          "本站仅使用浏览器 localStorage 记住主题与语言偏好，不设置统计 Cookie，也不加载第三方分析、广告或字体脚本。",
          "AI 分析可能把所选盘面摘要与问题发送给服务端或你配置的模型服务商。发送前会展示事实预览；接收方和数据范围应在确认前核对。",
        ],
      },
      {
        id: "data-flow",
        title: "网络与数据传输",
        paragraphs: [
          "静态官网只请求本站的 HTML、CSS、JavaScript、图标与 OG 图；不访问第三方 CDN，也不内嵌第三方脚本。",
          "在线版会通过同源 API 请求计算服务。客户端在已接入的本机路径上不依赖公网；需要本机原生服务或后端的页签会在界面中明确标注。",
          "对外链接（如 GitHub、上游项目主页）会在你点击后打开；这些站点受其自身隐私政策约束。所有新窗口外链均使用 rel=\"noopener noreferrer\"。",
          "浏览器和宿主系统可能记录常规网络请求。生产部署应使用 HTTPS，并按部署说明限制 API 与管理端点的访问。",
        ],
        bullets: [
          "计算服务：同源 API 或本机回环服务，具体以当前运行环境为准。",
          "AI：仅在用户确认后发送所预览的事实与问题。",
          "下载文件：发布后应提供 SHA256 与真实来源；当前无公开文件。",
          "安全报告：通过上游 GitHub 仓库的 Security Advisories 渠道提交。",
        ],
      },
      {
        id: "security",
        title: "安全说明",
        paragraphs: [
          "本站是静态站点，不收集账号凭据，也不执行用户上传的代码。主题偏好只写入 localStorage，且不用于识别个人。",
          "在线版与客户端的生产部署应使用 HTTPS、严格的跨域来源和最小权限配置。本仓库提供 Caddy 路由示例；当前环境未部署公网网关。",
          "没有公开产物时，我们不会提供「离线安装」的替代链接。发布后，请只从下载页列出的真实来源获取文件，并核对 SHA256。",
        ],
        bullets: [
          "不要在公共设备保存包含出生信息的 JSON 备份。",
          "不要把服务商密钥写入浏览器、站点源码或公开配置。",
          "发现漏洞时，请先私下报告，不要在公开 Issue 中粘贴敏感数据。",
        ],
      },
      {
        id: "open-source",
        title: "开源与第三方声明",
        paragraphs: [
          "玄语深度借鉴并移植星阙开源项目的架构、数理模型与部分数据。完整致谢与上游信息见「关于」页面与仓库中的 OPEN_SOURCE_NOTICES.md。",
          "Swiss Ephemeris 以 AGPL-3.0 授权，是本项目采用同一许可证的重要原因。d3-celestial、flatlib、Astro-Databank 及其他数据或组件仍遵循各自许可与使用范围。",
          "React、Three.js 等前端组件按 MIT 等许可证使用；本站仅使用 React 与 Vite 构建，不打包客户端图表或三维依赖。",
        ],
      },
      {
        id: "changes",
        title: "变更与联系",
        paragraphs: [
          "本页最后更新于 2026-10-21。条款、数据流或产品边界发生实质变化时，我们会在站点与仓库中同步更新。",
          "当前没有独立的玄语公开仓库或客服邮箱。安全披露与上游项目问题请通过星阙 GitHub 仓库的 Security Advisories 或项目 Issue 渠道；不要发送真实生辰、密钥或账号凭据。",
          "如果本页与完整许可证文本存在冲突，以 AGPL-3.0 许可证和相应第三方许可证为准。",
        ],
      },
    ],
    upstreamTitle: "上游许可与完整声明",
    upstreamText:
      "完整的星阙来源说明、AGPL 边界与第三方清单保存在仓库的 OPEN_SOURCE_NOTICES.md 与 docs/legal/ 中。以下链接指向星阙上游仓库，不代表玄语已有独立公开仓库。",
    upstreamLinkLabel: "查看星阙上游仓库",
  },
  footer: {
    blurb: "本地优先的星图与传统术数工作台。真实计算，明确边界，数据可带走。",
    productTitle: "产品",
    resourcesTitle: "资源",
    legalTitle: "法律与隐私",
    productLinks: [
      { label: "功能总览", href: "/features/" },
      { label: "使用指南", href: "/guide/" },
      { label: "下载", href: "/download/" },
      { label: "更新日志", href: "/changelog/" },
    ],
    resourceLinks: [
      { label: "在线使用", href: "/app/" },
      { label: "关于与开源致谢", href: "/about/" },
      { label: "GitHub 上游仓库", href: "https://github.com/Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows", external: true },
      { label: "安全说明", href: "/legal/#security" },
    ],
    legalLinks: [
      { label: "服务条款", href: "/legal/#terms" },
      { label: "隐私政策", href: "/legal/#privacy" },
      { label: "网络与数据传输", href: "/legal/#data-flow" },
      { label: "开源与第三方声明", href: "/legal/#open-source" },
    ],
    versionState: "开发版 · 未公开发布",
    rights: "© 2026 玄语 Horosa",
    disclaimer: "传统文化研习与娱乐用途，不构成任何专业建议。",
    languageLabel: "语言",
    themeLabel: "主题",
  },
};
