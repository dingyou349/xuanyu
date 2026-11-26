# 开源项目引用与致谢 (Open-Source Attribution & Credits)

本项目（**玄语 · Horosa**）在多技法天象推演、古典文献考据与现代算法工程化落地过程中，深度借鉴、引用并移植了 **「星阙 (XingQue)」** 开源项目的架构设计、数理模型与核心技术成果。

我们在此谨向星阙开源项目的开创者、维护者以及全体上游算法贡献者致以崇高的敬意与由衷的感谢！

---

## 一、 星阙 (XingQue) 开源项目源流与引用说明

- **开源项目名称**：星阙 Horosa (Horosa Desktop & Web Workstation)
- **开源代码仓库**：[Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows](https://github.com/Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows)
- **开源许可协议**：GNU Affero General Public License v3.0 (AGPL-3.0-only)
- **项目定位**：十项全能专业级多技法天文与华夏传统术数桌面工作站

### 1. 项目奠基人与核心贡献者致敬

星阙的源流与精神值得每一位研习者与后来者铭记：
- **原始创建者**：最早的星阙 Horosa 由 **郑大哥** 一手创建，**荀爽-Herakleios（爽哥）** 参与辅助设计，并无私将相关 App 与 Web 源码公开发布，奠定了现代多技法一体化排盘的基石。
- **Windows 工作站改良版作者**：**Horace-Maxwell** 在原星阙体系、术数工作流与公开分享精神之上，深度完成了 Windows 交付、离线运行时打包、26 门主技法与 60+ 子技法流派扩充、多模型 AI 接入以及全方位体验改良。
- **传统术数计算引擎贡献者**：特别致谢 **kentang2017** 长期公开开源的传统术数 Python 算法项目，为星阙的中国传统数理推演（六壬、奇门、紫微等）提供了扎实的底层算法基础。

### 2. 本项目移植与衍生内容详单

本项目基于星阙开源成果，结合移动端触控操作与现代 Web 交互进行了原生级重构与移动化适配（Derived / Ported Work）：

#### (1) 中国玄学史 (XuanShi) 完整移植
全量移植并重构了星阙端的「中国玄学史」体系，在手机端与 Web 端实现了 100% 离线脱机极速秒开与原生 Apple HIG 空间拟态交互：
- **玄学万象大观**：7,921 条重大玄学事件（涵盖《史记》《汉书》《晋书》《宋书》《新唐书》《宋史》《明史》等二十四史正史天官志、五行志、方技传，以及《搜神记》《太平广记》等野载志怪神异）。
- **星象大典实录**：27,196 条历代天象记录（日食、月食、客星超新星如公元1054年天关客星、彗孛哈雷彗星、荧惑守心、太白昼见、五星逆行与凌犯列宿），并与现代天文学公历日精准对齐。
- **先贤宗师列传**：3,469 位历代名家人物名册，精选 120+ 位宗师（鬼谷子、严君平、管辂、郭璞、陶弘景、袁天罡、李淳风、僧一行、邵雍、陈抟、徐子平、刘伯温等）完整生平、列传与师承脉络。
- **秘录公案故事**：50 部经典玄学公案与史话专篇。
- **词条大典与朝代流变**：12 大核心术数源流百科（六壬、奇门、太乙、紫微、子平、七政四余、易占、堪舆、相术等）、14 项天象名词词条、22 朝代流变特征。
- **一键排盘联动**：实现了将历史宗师、朝代都城坐标与天象时刻一键载入命盘推演的无缝联动机制。

#### (2) 名人星盘数据库 (Astrodata)
借鉴星阙将 Astro-Databank 与客户端 SQLite WASM 架构融合的高性能设计，收录并本地化了 59,199 份权威名人案例库，支持纯离线多维搜索与一键导入多技法排盘工作台。

#### (3) 多技法排盘与数理模型借鉴
- **天体星历与基础数学模型**：基于 Swiss Ephemeris（瑞士星历表）高精度行星和月球摄动位置推算。
- **华夏经典数理体系**：
  - 子平八字四柱干支、神煞、大运流年流月流日细盘。
  - 紫微斗数排盘星曜布列与三方四正。
  - 印度吠陀占星（Vedic / Lahiri 星宿）。
  - 果老星宗七政四余天盘与 Moira 轮盘。
  - 太乙神数、大六壬式盘与奇门遁甲（超神接气、置闰拆补定局算法）。

---

## 二、 上游学术与开源数据许可致谢

本项目遵从开源行业最高合规标准，尊重所有上游知识产权与开源许可证协议：

1. **Astro-Databank / Astrodienst AG**
   - 官方主页：https://www.astro.com/astro-databank
   - 许可说明：出生数据与生平事件记录仅供非商业占星学术研究使用，Rodden Rating 信用评级数据随案例完整保留。

2. **Swiss Ephemeris (pyswisseph)**
   - 官方主页：https://www.astro.com/swisseph/
   - 许可协议：GNU AGPL-3.0-only
   - 用于行星、小行星、虚星与恒星高精度天体摄动位置推算。

3. **d3-celestial (天球坐标参考数据)**
   - 官方主页：https://github.com/ofrohn/d3-celestial
   - 许可协议：BSD 3-Clause License
   - 用于全天 88 星座折线与华夏三垣星官边界推算。

4. **flatlib (改写版)**
   - 传统占星与黄道坐标古典推运工具库，遵循开源许可保留原始作者声明。

5. **English & Chinese Wikipedia (维基百科)**
   - 历史人物生平、都城考据与文献引述依据 CC BY-SA 4.0 许可协议引用并附来源链接。

6. **[Motion](https://github.com/motiondivision/motion)**
   - 用于页面切换与页签指示器动画。Motion 与 Framer Motion 的 MIT 许可原文随 Web 构建发布，见 [motion.txt](web/public/licenses/motion.txt)。

7. **[geomagnetism](https://github.com/naturalatlas/geomagnetism)**
   - Copyright 2015–2024 Natural Atlas, Inc. and contributors，Apache License 2.0，许可原文随 Web 构建发布，见 [geomagnetism.txt](web/public/licenses/geomagnetism.txt)。
   - 天星择日采用 NOAA/BGS 发表的 WMM2005、WMM2010 系数，以复现参考端的历史模型和年限处理。模型的实际有效期分别为 2005–2010、2010–2015；参考端的额外年份为外推或夹断值。

---

## 三、 开源精神与致意

本项目致力于让古老深邃的中华传统智慧与现代严谨的天文历算在移动互联与空间交互时代焕发新生。

星阙开源项目及其创建者郑大哥、荀爽-Herakleios、改良者 Horace-Maxwell 以及算法贡献者 kentang2017 所奠定的坚实基础与开源共享精神，为中华传统文化数字化保护与学术普及做出了卓越贡献。我们恪守开源准则，传承学术薪火，向全体开源先驱致以最诚挚的感谢！

---

## 四、 法律合规与隐私保护文档体系

本项目深度遵循上游星阙项目的法律与合规准则，建立了针对多端环境的完整法律与隐私文档体系，全部文本详见 [docs/legal/README.md](docs/legal/README.md)：

1. **[最终用户许可协议与服务条款](docs/legal/最终用户许可协议与服务条款.md)**：GNU AGPL-3.0 协议边界、文化研学与娱乐性质重大免责声明、绝对非专业建议警示、AI 幻觉免责。
2. **[隐私政策](docs/legal/隐私政策.md)**：本地优先原则（Local-First）、敏感生辰信息保护、零埋点/零追踪/零广告 SDK 承诺、自备 AI 密钥隔离、数据擦除权。
3. **[安全架构与防护说明](docs/legal/安全说明.md)**：客户端沙箱、127.0.0.1 回环通信隔离、代码混淆、动态反调试安全护盾、负责任漏洞披露。
4. **[网络与数据传输说明](docs/legal/网络与数据传输说明.md)**：100% 离线脱机运行清单（玄学史与名人库纯本地秒开）、透明出站请求清册。
5. **[开源与第三方组件声明](docs/legal/开源与第三方组件声明.md)**：AGPL-3.0 传染性 Copyleft 说明、星阙源流致敬、Swiss Ephemeris 等第三方授权清册。

## 本机玄学史和天文馆资源（2026-11-16）

- OpenCC 检索词典：`opencc-python-reimplemented` 0.1.7 / BYVoid OpenCC，Apache License 2.0。四份原始词典编入本机计算库，完整许可及来源位于 `rust/horosa-core/src/xuanshi/opencc/`；本机安装包及独立服务包携带 `licenses/OpenCC-APACHE-2.0.txt` 与 `licenses/OpenCC-SOURCE.md`。
- BSC5 星表：保留 Copyright (c) 2016 Bretton Wade 及 MIT License，原文在 `web/public/data/planetarium/bsc5-LICENSE.txt`，本机包携带 `licenses/BSC5-MIT.txt`。
- 玄学史数据：`rust/horosa-core/resources/xuanshi/` 的两个 SQLite 快照和地理文件来自固定星阙参考树；来源、原字节哈希与数据使用边界见该目录 README 和 source-manifest。参考快照没有逐库、逐条内容的独立权利声明，本记录不将古籍整理、译文、编辑或地理数据统称为公有领域或重新授予许可。

分发本机服务时使用 `scripts/package-rust-service.py`，将以上许可、来源和完整只读数据与可执行文件一并复制；不要仅分发裸二进制。
