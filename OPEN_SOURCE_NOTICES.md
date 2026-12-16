# 开源项目引用与致谢 (Open-Source Attribution & Credits)

> **本项目许可协议**：GNU Affero General Public License v3.0（**`AGPL-3.0-only`**），完整条款见根目录 [LICENSE](LICENSE)。  
> **单一事实来源（Single Source of Truth）**：客户端「关于」弹窗、个人中心致谢卡片、官网 `/about/#credits` 与自动化合规测试共同读取 [`shared/legal/openSourceNotices.ts`](shared/legal/openSourceNotices.ts)。  
> **最后更新**：2026-12-16

本项目（**玄语**）在多技法天象推演、古典文献考据与现代算法工程化落地过程中，深度借鉴、引用并移植了 **「星阙 (XingQue)」** 开源项目的架构设计、数理模型与核心技术成果。

我们在此谨向星阙开源项目的开创者、维护者以及全体上游学术机构、算法与组件贡献者致以崇高的敬意与由衷的感谢！

> **仓库归属说明**：玄语开源社区仓库位于 [dingyou349/xuanyu](https://github.com/dingyou349/xuanyu)；本文与客户端中列出的 [Horace-Maxwell/Horosa-Windows](https://github.com/Horace-Maxwell/Horosa-Windows) 为上游「星阙」开源项目主页，用于源流致敬。列举致谢不改变任何上游许可证的法律效力，亦不对上游未附显式许可证文件的数据或代码作出再授权声明。

---

## 一、 星阙 (XingQue) 开源项目源流与引用说明

- **开源项目名称**：星阙 Horosa (Horosa Desktop & Web Workstation)
- **开源代码仓库**：[Horace-Maxwell/Horosa-Windows](https://github.com/Horace-Maxwell/Horosa-Windows)
- **开源许可协议**：GNU Affero General Public License v3.0 (`AGPL-3.0-only`)
- **项目定位**：十项全能专业级多技法天文与华夏传统术数桌面工作站

### 1. 项目奠基人与核心贡献者致敬

星阙的源流与精神值得每一位研习者与后来者铭记：

- **原始创建者**：最早的星阙 Horosa 由 **郑大哥** 一手创建，**荀爽-Herakleios（爽哥）** 参与辅助设计，并无私将相关 App 与 Web 源码公开发布，奠定了现代多技法一体化排盘的基石。
- **Windows 工作站改良版作者**：**Horace-Maxwell** 在原星阙体系、术数工作流与公开分享精神之上，深度完成了 Windows 交付、离线运行时打包、26 门主技法与 60+ 子技法流派扩充、多模型 AI 接入以及全方位体验改良。
- **传统术数计算引擎贡献者**：特别致谢 **kentang2017** 长期公开开源的传统术数 Python 算法家族（奇门、太乙、金口诀、皇极经世、五兆、坚占星数算等），为中国传统数理推演提供了扎实的底层算法基础。

### 2. 本项目移植与衍生内容详单

本项目基于星阙开源成果，结合桌面、Web 与移动端交互进行了 Rust 本地计算引擎重构与跨端界面适配（Derived / Ported Work）：

#### (1) 中国玄学史 (XuanShi) 完整移植
全量移植并重构了星阙端的「中国玄学史」体系，支持 100% 离线脱机检索与排盘联动：
- **玄学万象大观**：7,921 条重大玄学事件（涵盖《史记》《汉书》《晋书》《宋书》《新唐书》《宋史》《明史》等二十四史正史天官志、五行志、方技传，以及《搜神记》《太平广记》等野载志怪神异）。
- **星象大典实录**：27,196 条历代天象记录（日食、月食、客星超新星如公元 1054 年天关客星、彗孛、荧惑守心、太白昼见、五星逆行与凌犯列宿），并与现代天文学公历日对齐。
- **先贤宗师列传**：3,469 位历代名家人物名册，涵盖鬼谷子、严君平、管辂、郭璞、陶弘景、袁天罡、李淳风、僧一行、邵雍、陈抟、徐子平、刘伯温等宗师生平与师承脉络。
- **秘录公案故事**：50 部经典玄学公案与史话专篇。
- **词条大典与朝代流变**：12 大核心术数源流百科（六壬、奇门、太乙、紫微、子平、七政四余、易占、堪舆、相术等）、14 项天象名词词条、22 朝代流变特征。
- **一键排盘联动**：支持将历史宗师、朝代都城坐标与天象时刻一键载入命盘推演工作台。

#### (2) 名人星盘数据库 (Astrodata)
借鉴星阙将 Astro-Databank 与本地 SQLite 架构融合的高性能设计，收录并本地化了 59,199 份权威名人案例库（完整保留 Rodden Rating 评级），支持纯离线多维检索与一键导入多技法排盘工作台。

#### (3) 多技法排盘与数理模型借鉴
- **天体星历与基础数学模型**：基于 Swiss Ephemeris（瑞士星历表）高精度行星、月球、虚星与恒星摄动位置推算。
- **华夏经典数理体系**：子平八字四柱神煞大运流年、紫微斗数十二宫与三方四正、印度吠陀占星（Vedic / Lahiri）、果老星宗七政四余与 Moira 轮盘、太乙神数、大六壬式盘、奇门遁甲（超神接气、置闰拆补定局）、数算诸家与风水理气。

---

## 二、 四大分区上游学术、开源组件与数据许可清册

本项目按功能边界将全部第三方开源组件、学术数据、本地补丁与设计灵感划分为四大分区，严格区分 OSI 开源许可、非商业学术数据、**上游未声明许可文件项**与**零源码引入的设计灵感**。

### 01 · 项目源流与术数引擎

| 项目 / 组件 | 许可协议 / 法律状态 | 版权与来源 | 在本项目中的用途与边界说明 |
| --- | --- | --- | --- |
| **[星阙 Horosa (XingQue)](https://github.com/Horace-Maxwell/Horosa-Windows)** | `AGPL-3.0-only` | 郑大哥、荀爽-Herakleios、Horace-Maxwell 及贡献者 | 核心架构、多技法对照唯一参考标准、玄学史与名人库体系源流 |
| **[kentang2017 术数算法家族（MIT 6 仓）](https://github.com/kentang2017)** | `MIT License` | Copyright (c) 2023–2026 kentang2017 and contributors | 涵盖 `kintaiyi`（太乙）、`kinjinkou`（金口诀）、`kinwangji`（皇极经世）、`kinwuzhao`（五兆）、`kinastro`（坚占星数算/七政）与 `kinqimen`（奇门）；随仓保留原文见 [wangji/LICENSE](rust/xuanyu-contract/src/data/reference-catalogues/wangji/LICENSE) |
| **`taixuanshifa` / `jingjue` / `shenyishu`** | **上游未声明显式开源许可** | Ken Tang (`kentang2017`) and contributors | 星阙参考端集成的太玄筮法、荆诀与神易数算法源流（`shenyishu` 上游 README 声明用于学术研究与文化传承）。因上游快照未附许可证文件，**本声明严格不将其误标为 MIT / GPL / BSD** |
| **[flatlib（古典占星改写版）](https://github.com/flatangle/flatlib)** | `MIT License` | Copyright (c) João Ventura and contributors | 古典与希腊占星黄道坐标、尊贵度与相位推演参考 |
| **[lunar-javascript](https://github.com/6tail/lunar-javascript)** | `MIT License` | 6tail & contributors | 中国农历、二十四节气精确交节时刻、七十二候、干支历与通书黄历计算 |
| **[taobi](https://github.com/Taogram/taobi) / `qimenpaipan` / `qfdk/qimen`** | `MPL-2.0` / `MIT`（**仅算法对照标尺**） | 各项目作者 | 星阙在校验超神接气置闰/拆补节气边界时用作独立对照标尺，**未拷贝任何源文件**；本项目规则以 Rust 独立实现 |

### 02 · 天文历算、星表与文史数据

| 项目 / 组件 | 许可协议 / 法律状态 | 版权与来源 | 在本项目中的用途与边界说明 |
| --- | --- | --- | --- |
| **[Swiss Ephemeris (pyswisseph)](https://www.astro.com/swisseph/)** | `AGPL-3.0-only` | Astrodienst AG, Zürich | 行星、月球、小行星、虚星与恒星高精度摄动计算；本项目采用 `AGPL-3.0-only` 的核心法务原因 |
| **[astronomy-engine](https://github.com/cosinekitty/astronomy)** | `MIT License` | Copyright (c) Don Cross | 浏览器端轻量天文历算与实时星象辅助推算 |
| **[d3-celestial](https://github.com/ofrohn/d3-celestial)** | `BSD 3-Clause License` | Copyright (c) 2015, Olaf Frohn | 全天 88 星座连线、IAU 边界与华夏三垣星官 J2000 坐标参考数据 |
| **[BSC5 亮星星表 (Yale Bright Star Catalog)](https://github.com/brettonw/YaleBrightStarCatalog)** | `MIT License` | Copyright (c) 2016 Bretton Wade | 3D 天文馆恒星赤经、赤纬与星等星表；原文见 [bsc5-LICENSE.txt](web/public/data/planetarium/bsc5-LICENSE.txt)，本机分发包携带 `licenses/BSC5-MIT.txt` |
| **[geomagnetism](https://github.com/naturalatlas/geomagnetism) & NOAA/BGS WMM** | `Apache License 2.0` | Copyright 2015–2024 Natural Atlas, Inc. and contributors | 罗盘与天星择日磁偏角计算，采用 NOAA/BGS WMM2005 / WMM2010 系数以对齐参考端历史模型（模型有效期 2005–2015，超限年份按参考端口径外推或夹断）；原文见 [geomagnetism.txt](web/public/licenses/geomagnetism.txt) |
| **[Astro-Databank](https://www.astro.com/astro-databank)** | **学术 / 非商业研究用途** | Astrodienst AG | 59,199 份名人出生数据与生平案例，仅供非商业占星学术研究，完整保留 Rodden Rating 信用评级 |
| **[Wikipedia (维基百科)](https://www.wikipedia.org/)** | `CC BY-SA 4.0` | Wikimedia Foundation & contributors | 历史人物生平、古代都城考据与文献引述，依 CC BY-SA 4.0 协议引用并附来源标注 |
| **[漢籍リポジトリ (Kanripo)](https://www.kanripo.org/) · 典籍数字文本** | `CC BY-SA 4.0` | Kanseki Repository Contributors | 「典籍」书库 77 种术数古籍电子转录文本来源，依 CC BY-SA 4.0 署名并相同方式共享（仅约束文本，不改变软件本体 AGPL-3.0-only 许可）；校验清单见 [dianji/source-manifest.json](rust/xuanyu-core/resources/dianji/source-manifest.json) |
| **[中文维基文库 (Wikisource)](https://zh.wikisource.org/) · 典籍数字文本** | `CC BY-SA 4.0` | Wikimedia Foundation & Chinese Wikisource Contributors | 「典籍」书库 59 种术数古籍数字文本来源，逐书保留条目链接、采集日期与 CC BY-SA 4.0 署名；阅读层句读供阅览，逐字引述请对照底本层 |
| **[维基共享资源 (Wikimedia Commons)](https://commons.wikimedia.org/) · 古籍原书影印本** | **公有领域 (Public Domain)** | Wikimedia Commons / Public Domain Scans | 「典籍」书库 50 种原书扫描影印本来源，仅白名单登记条目按页按需联网拉取并缓存在本机 |
| **玄学史只读数据快照** | **按原参考快照保留（不另授公有声明）** | 固定星阙参考树 | `rust/xuanyu-core/resources/xuanshi/` 的两份 SQLite 快照与地理文件原字节保留，哈希清单见 `source-manifest.json`。因参考快照未逐条附带独立权利声明，本项目不将古籍整理、译文或编辑内容统称为公有领域或重新授权 |
| **[Stellarium](https://github.com/Stellarium/stellarium)** | `GPL-2.0`（**仅交互灵感，零源码引入**） | Stellarium contributors | 3D 天文馆点选跟踪、拖拽释放与实时推演交互习惯致谢；渲染器与控制代码完全独立自研，未引入任何 Stellarium 源码、资产或数据 |

### 03 · 数学求解、本地化与跨端运行时

| 项目 / 组件 | 许可协议 / 法律状态 | 版权与来源 | 在本项目中的用途与边界说明 |
| --- | --- | --- | --- |
| **[mXparser 4.4.2](https://github.com/mariuszgromada/MathParser.org-mXparser/tree/v.4.4.2)** | `Simplified BSD License` | Copyright (c) 2010–2020 Mariusz Gromada | 本地公式帮助条目、常量/单位表、特殊角数值表及 Gamma / Beta / 误差函数 / 指数积分 / Lambert W 算法与近似系数校验；原文见 [mxparser-4.4.2-LICENSE.txt](rust/xuanyu-contract/src/data/reference-catalogues/mxparser-4.4.2-LICENSE.txt) |
| **[Arm Limited Math Routines (Emscripten 3.1.64 / musl)](https://github.com/emscripten-core/emscripten/tree/3.1.64/system/lib/libc/musl/src/math)** | `MIT License` | Copyright (c) Arm Limited | 公式引擎 standalone WASM 构建的双精度 `exp`、`log`、`pow` 实现（6 个 C 源文件、3 个数据头及 1 个本地兼容头）；原文见 [arm-math/LICENSE](rust/xuanyu-contract/vendor/arm-math/LICENSE) |
| **[AMD win-libm](https://github.com/amd/win-libm)** | `MIT License` | Copyright (c) 2002–2019 Advanced Micro Devices, Inc. | Windows 数值计算对齐参考的开源数学库实现；原文随 Web 构建发布见 [amd-win-libm.txt](web/public/licenses/amd-win-libm.txt) |
| **[OpenCC](https://github.com/BYVoid/OpenCC) / `opencc-js` / `opencc-python-reimplemented` 0.1.7** | `Apache License 2.0` / `MIT` | BYVoid & contributors | 前端繁简切换（`opencc-js`）及本机玄学史检索嵌入的四份 OpenCC 0.1.7 原始简繁词典；许可及来源位于 `rust/xuanyu-core/src/xuanshi/opencc/`，本机包携带 `licenses/OpenCC-APACHE-2.0.txt` 与 `licenses/OpenCC-SOURCE.md` |
| **[pinyin4j 2.5.1](https://pinyin4j.sourceforge.net/)** | `GPL-2.0`（**仅输出排序对照表**） | [Maven Central](https://central.sonatype.com/artifact/com.belerweb/pinyin4j/2.5.1) | 档案 XLSX 姓名排序对照表由星阙运行包内 `pinyin4j 2.5.1` 实测输出生成，用于兼容该版首音顺序 |
| **[Tauri 2](https://v2.tauri.app/) / [Rust](https://www.rust-lang.org/) / `tz-lookup`** | `MIT` / `Apache-2.0` / `CC0-1.0` | Tauri Programme / Rust Foundation / tz-lookup | 桌面与移动端原生宿主壳、本地高性能计算引擎及离线经纬度时区查表 |

### 04 · 前端框架、界面组件、字体与导出

| 项目 / 组件 | 许可协议 / 法律状态 | 版权与来源 | 在本项目中的用途与边界说明 |
| --- | --- | --- | --- |
| **[React 19](https://react.dev/) / TypeScript / Vite / Tailwind CSS 4** | `MIT` / `Apache-2.0` | Meta Platforms / Microsoft / Vite / Tailwind Labs | 前端渲染框架、强类型系统、构建工具链与样式原语底座 |
| **[Base UI](https://base-ui.com/) / [shadcn/ui](https://github.com/shadcn-ui/ui) / [ReUI](https://github.com/keenthemes/reui)** | `MIT License` | MUI / 2023 shadcn / 2025 Keenthemes Inc | 无障碍交互原语（Dialog / Tabs / Select / Popover / RadioGroup）、共享组件底座及 `number-field.tsx` 适配源；完整声明见 [web/src/components/ui/THIRD-PARTY-NOTICES.md](web/src/components/ui/THIRD-PARTY-NOTICES.md) 与 [LICENSE-shadcn](web/src/vendor/glassyui/LICENSE-shadcn) |
| **[@ncdai/react-wheel-picker 1.2.3](https://github.com/ncdai/react-wheel-picker)** | `MIT License`（**含本地补丁**） | ncdai & contributors | 滚轮日期时间选择器；通过 [`patches/@ncdai__react-wheel-picker@1.2.3.patch`](patches/@ncdai__react-wheel-picker@1.2.3.patch) 增加滚动状态回调、卸载监听清理、单帧时钟与减弱动效适配 |
| **[Motion](https://github.com/motiondivision/motion)** | `MIT License` | Motion / Framer Motion contributors | 页面转场与阻尼动效辅助；MIT 原文随 Web 构建发布见 [motion.txt](web/public/licenses/motion.txt) |
| **[Three.js](https://threejs.org/) / [D3](https://d3js.org/) / [ECharts](https://echarts.apache.org/)** | `MIT` / `ISC` / `Apache-2.0` | Ricardo Cabello / Observable / Apache Software Foundation | 3D 天文馆与三维星盘（Three.js）、星盘几何与历史地图（D3）、玄学史统计图谱（ECharts） |
| **[Lucide](https://lucide.dev/) / [Lobe Icons](https://github.com/lobehub/lobe-icons/tree/c9236c6735763f2778e7ca759488f9a486450249) / [Primer Octicons](https://github.com/primer/octicons)** | `ISC` / `MIT License` | Lucide / 2023 LobeHub / 2026 GitHub Inc. | 全站极简线稿图标（Lucide）、问策供应商图标（`@lobehub/icons-static-svg 1.106.0`，原始 SVG，许可见 [lobe-icons.txt](web/public/licenses/lobe-icons.txt)）与 GitHub 登录图标（`mark-github-16`）。第三方品牌商标归各权利人所有，仅作供应商识别用途 |
| **Solid Glass / Liquid Glass OSS / Glassy UI** | `MIT License` | 2026 DeepLethe / Liquid Glass OSS / Glassy UI contributors | 移动端悬浮光学底栏与材质适配层；原文保留于 [solid-glass.LICENSE.txt](web/src/solid-glass.LICENSE.txt)、[liquid-glass-oss/LICENSE](web/src/vendor/liquid-glass-oss/LICENSE)、[glassyui/LICENSE](web/src/vendor/glassyui/LICENSE) 并在客户端「关于」弹窗内一键可查 |
| **[LXGW WenKai Screen（霞鹜文楷 · 屏幕阅读版）](https://github.com/lxgw/LxgwWenKai-Screen)** | `SIL Open Font License 1.1 (OFL-1.1)` | 2021–2026 LXGW / 2020 The Klee Project Authors (Fontworks Inc.) | 全站主界面与阅读字体，经 `lxgw-wenkai-screen-web` 按 `unicode-range` 拆分 WOFF2 随包自托管分发 |
| **[Noto Serif SC / Noto Sans SC](https://github.com/notofonts/noto-cjk) / [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono)** | `SIL Open Font License 1.1 (OFL-1.1)` | Adobe / Google LLC & JetBrains s.r.o. | 思源宋体与思源黑体（Fontsource 随包分发及离线 PDF 导出 CJK 子集嵌入）、天文遥测等宽字体 JetBrains Mono |
| **[Jigmo（罕见字扩展子集字体 HorosaRareCJK）](https://kamichikoichi.github.io/jigmo/)** | `CC0 1.0 Universal (Public Domain)` | Jigmo / [GlyphWiki](https://glyphwiki.org/) | CJK 扩展 B 及以后码位（`U+20000–U+3FFFF`）罕见字子集，随包分发为 `web/public/fonts/horosa-rare-cjk.woff2`（网页字体，`unicode-range` 隔离）及 `web/public/fonts/horosa-rare-cjk.ttf`（矢量 PDF 导出回退子集），避免与本机 Jigmo 冲突 |
| **[pdf-lib](https://github.com/Hopding/pdf-lib) / `pdfjs-dist` / `docx` / `mammoth` / `marked`** | `MIT` / `Apache-2.0` | Andrew Dillon / Mozilla & contributors | 纯本地离线 PDF / DOCX 命盘与 AI 研判报告导出、文档解析及 Markdown 排版 |

---

## 三、 本机服务与分发包随包许可要求

分发本机计算服务与桌面安装包时，须使用 `scripts/package-rust-service.py` 或正式打包流程，将上述全部许可文本、来源清单与只读数据目录（包含 `licenses/OpenCC-APACHE-2.0.txt`、`licenses/OpenCC-SOURCE.md`、`licenses/BSC5-MIT.txt`、`web/public/licenses/*.txt`、`rust/xuanyu-core/resources/xuanshi/source-manifest.json` 及 `rust/xuanyu-core/resources/dianji/source-manifest.json`）随可执行文件一并交付；**切勿仅分发剥离许可声明的裸二进制文件**。

---

## 四、 开源精神与致意

本项目致力于让古老深邃的中华传统智慧与现代严谨的天文历算在桌面、Web 与移动互联时代焕发新生。

星阙开源项目及其创建者郑大哥、荀爽-Herakleios、改良者 Horace-Maxwell 以及算法贡献者 kentang2017 所奠定的坚实基础与开源共享精神，为中华传统文化数字化保护与学术普及做出了卓越贡献。我们恪守开源准则，传承学术薪火，向全体开源先驱与上游社区致以最诚挚的感谢！

---

## 五、 法律合规与隐私保护文档体系

本项目深度遵循上游星阙项目的法律与合规准则，建立了针对多端环境的完整法律与隐私文档体系，全部文本详见 [docs/legal/README.md](docs/legal/README.md)：

1. **[最终用户许可协议与服务条款](docs/legal/最终用户许可协议与服务条款.md)**：GNU AGPL-3.0-only 协议边界、文化研学与娱乐性质重大免责声明、绝对非专业建议警示、AI 幻觉免责。
2. **[隐私政策](docs/legal/隐私政策.md)**：本地优先原则（Local-First）、敏感生辰信息保护、零埋点/零追踪/零广告 SDK 承诺、自备 AI 密钥隔离、数据擦除权。
3. **[安全架构与防护说明](docs/legal/安全说明.md)**：客户端沙箱、127.0.0.1 回环通信隔离、代码混淆、动态反调试安全护盾、负责任漏洞披露。
4. **[网络与数据传输说明](docs/legal/网络与数据传输说明.md)**：100% 离线脱机运行清单（玄学史与名人库纯本地秒开）、透明出站请求清册。
5. **[开源与第三方组件声明](docs/legal/开源与第三方组件声明.md)**：AGPL-3.0-only 传染性 Copyleft 说明、星阙源流致敬及四大分区第三方开源组件与数据许可清册。
