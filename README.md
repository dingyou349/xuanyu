<p align="right">
  <strong>简体中文</strong> · <a href="README.en.md">English</a>
</p>

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/hero-zh-dark.webp" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/hero-zh-light.webp" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/hero-zh-light.webp" width="100%" alt="玄语 Xuanyu — 开源跨平台离线观象排盘、传世古籍与本地 AI 问策工作台" />
  </picture>

  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-AGPL--3.0--only-B85332?style=flat-square&labelColor=242220" alt="License: AGPL-3.0-only" /></a>
    <a href="https://github.com/dingyou349/xuanyu/releases"><img src="https://img.shields.io/badge/Release-v0.3.0-266B56?style=flat-square&labelColor=242220" alt="Release v0.3.0" /></a>
    <a href="#quick-start"><img src="https://img.shields.io/badge/Platform-Windows%20%7C%20Android%20%7C%20Web%20%7C%20Docker-4A4540?style=flat-square&labelColor=242220" alt="Supported platforms: Windows, Android, Web, Docker" /></a>
    <a href="#architecture"><img src="https://img.shields.io/badge/Engine-Rust%20%2B%20WASM%20%2B%20Swiss%20Ephemeris-6E5849?style=flat-square&labelColor=242220" alt="Rust + WASM + Swiss Ephemeris core" /></a>
    <a href="#mcp-integration"><img src="https://img.shields.io/badge/MCP-19%20Tools%20%C2%B7%204%20Resources%20%C2%B7%205%20Prompts-8F482D?style=flat-square&labelColor=242220" alt="Offline MCP server with 19 tools" /></a>
  </p>

  <p>
    <a href="https://xuanyu.app/app/"><strong>在线体验</strong></a> ·
    <a href="#quick-start">下载与安装</a> ·
    <a href="#screenshots">实机细节</a> ·
    <a href="#mcp-integration">接入本地 AI (MCP)</a> ·
    <a href="#capabilities">核心能力</a> ·
    <a href="#architecture">架构与构建</a> ·
    <a href="#license-and-credits">协议与致谢</a>
  </p>
</div>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/showcase-zh-dark.webp" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/showcase-zh-light.webp" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/showcase-zh-light.webp" width="100%" alt="玄语全形态实机总览：紫微斗数四化飞星盘、西洋占星本命盘、186 部离线古籍书架、三千年中国玄学史、设置页 AI 工具 MCP 一键接入、折叠屏与移动端界面" />
  </picture>
</p>

玄语是一座 **100% 本地离线运行的跨平台观象排盘、古籍史料与 AI 问策工作台**。它由 **24 个 Rust crate** 与 **Swiss Ephemeris（瑞士星历表）** 驱动，全部星历排盘、186 部古籍、三千年中国玄学史与个人生辰档案都在你的设备本地完成，零上传、零埋点；你既可以在应用内直连自己的大模型（BYOK），也能通过内置的离线 **`xuanyu-mcp`** 一键把 19 个精准历算与古籍工具接入 **Claude Code、Claude Desktop、Codex 与 Antigravity**。

<a id="screenshots"></a>
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-01-zh-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-01-zh-light.svg" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-01-zh-light.svg" width="100%" alt="01 界面实机细节：桌面双主题、东西方专业研盘、典籍与玄学史、折叠屏与移动端" />
  </picture>
</p>

### 桌面端 · 亮暗双主题与液态玻璃

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/desktop-home-light.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/desktop-home-light.webp" alt="玄语桌面端浅色液态玻璃工作台与灵枢问策" /></a><br />
      <sub><strong>浅色模式</strong> — 悬浮磨砂侧栏、暖陶赤主题色与灵枢问策中枢</sub>
    </td>
    <td width="50%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/desktop-home-dark.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/desktop-home-dark.webp" alt="玄语桌面端深色暗房模式工作台" /></a><br />
      <sub><strong>深色模式</strong> — 暖黑暗房材质与可调背景毛玻璃强度</sub>
    </td>
  </tr>
</table>

### 东西方专业研盘

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/desktop-chart-ziwei.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/desktop-chart-ziwei.webp" alt="紫微斗数十二宫四化盘、三方四正飞星连线与大限流年联动" /></a><br />
      <sub><strong>紫微斗数</strong> — 十二宫三方四正飞星四化与五层运限联动</sub>
    </td>
    <td width="50%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/desktop-chart-astrology.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/desktop-chart-astrology.webp" alt="西洋占星本命盘、相位连线、古典尊贵格局与实时时间游标" /></a><br />
      <sub><strong>西洋占星</strong> — 本命盘相位隔离、古典尊贵格局与实时时间游标</sub>
    </td>
  </tr>
</table>

### 离线古籍书房与三千年玄学史

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/desktop-dianji.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/desktop-dianji.webp" alt="术数典籍馆 186 部古籍线装书架与底本对照" /></a><br />
      <sub><strong>典籍馆</strong> — 186 部传世原典、简繁/底本切换与 FTS5 全文检索</sub>
    </td>
    <td width="50%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/desktop-xuanshi.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/desktop-xuanshi.webp" alt="中国玄学史总览、三千年朝代时间轴与先贤列传" /></a><br />
      <sub><strong>中国玄学史</strong> — 7,921 条实录、27,196 条天象与一键载入历史排盘</sub>
    </td>
  </tr>
</table>

<details>
<summary><strong>展开查看折叠屏展开态与移动端实机截图</strong></summary>

<table>
  <tr>
    <td width="46%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/foldable-dianji.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/foldable-dianji.webp" alt="折叠屏展开态自适应导航轨与多栏典籍书架" /></a><br />
      <sub><strong>折叠屏展开态</strong><br />双折 / 阔折 / 三折屏自适应多栏</sub>
    </td>
    <td width="27%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/mobile-home-light.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/mobile-home-light.webp" alt="移动端浅色问策首页" /></a><br />
      <sub><strong>移动端 · 浅色</strong><br />极简顶栏与悬浮问策输入舱</sub>
    </td>
    <td width="27%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/mobile-xuanshi-dark.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/mobile-xuanshi-dark.webp" alt="移动端深色玄学史与悬浮液态玻璃底栏" /></a><br />
      <sub><strong>移动端 · 深色</strong><br />悬浮液态玻璃底栏与卡片阅读</sub>
    </td>
  </tr>
</table>

</details>

<a id="quick-start"></a>
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-02-zh-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-02-zh-light.svg" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-02-zh-light.svg" width="100%" alt="02 三十秒离线上手：Windows 与 Android 全离线安装包、在线体验与 Docker 一键自托管" />
  </picture>
</p>

### 1. 直接下载全离线安装包（推荐）

前往 **[GitHub Releases](https://github.com/dingyou349/xuanyu/releases)** 下载对应安装包。桌面端与 Android 安装包均已内置瑞士星历、186 部典籍、中国玄学史与名人星盘库，安装即用且全部典藏皮肤免费开放：

| 发布产物 | 适用平台 | 包含内容 |
| --- | --- | --- |
| `玄语_<version>_x64-setup.exe` | Windows 10 / 11 (x64) | 完整离线桌面端（Tauri 2），内置 `xuanyu-mcp.exe` 与签名差量自动更新 |
| `玄语_<version>_android.apk` | Android 8.0+ | 纯离线手机/折叠屏客户端，内置全部资料库与签名差量自动更新 |
| `玄语_MCP_<version>_windows-x64.zip` | Windows 独立 MCP | 离线 MCP 服务器、通用 `SKILL.md` 及中文一键接入/卸载脚本 |
| `SHA256SUMS.txt` | 校验清单 | 本次发布全部产物的 SHA-256 完整性校验值 |

> 已安装旧版可在客户端 **设置 → 通用 → 检查更新** 中自动拉取经 **Minisign Ed25519** 验签的 **Zstandard 差量补丁**（通常仅数 MB）并本地校验合成升级。

### 2. 浏览器零安装体验

直接打开 **[https://xuanyu.app/app/](https://xuanyu.app/app/)**。全部计算在浏览器 WebAssembly Worker 本地完成，首次加载后断网即可排盘与查阅已缓存古籍。

### 3. Docker 一键自托管

无需配置外部数据库或后端服务，一条命令在任意主机启动完整离线工作台与介绍页：

```bash
git clone https://github.com/dingyou349/xuanyu.git
cd xuanyu
docker compose up --build -d
```

启动后访问 `http://localhost:8080/app/`（工作台）与 `http://localhost:8080/`（介绍页）；可用 `XUANYU_PORT=3000 docker compose up --build -d` 自定义端口。

> **自带 AI 模型（BYOK）**：进入 **设置 → 模型与推演** 即可配置 OpenAI、Anthropic、Gemini、DeepSeek、OpenRouter 或本机 Ollama。密钥仅保存在你的本机并直连目标服务；不配模型也可使用全部排盘、典籍、玄学史与「无模型实算速览」。

<a id="mcp-integration"></a>
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-03-zh-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-03-zh-light.svg" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-03-zh-light.svg" width="100%" alt="03 直连本地 AI 客户端（MCP）：让 Claude Code、Claude Desktop、Codex 与 Antigravity 调用真实星历与原典" />
  </picture>
</p>

大语言模型直接心算干支、真太阳时、行星黄经与四化飞星极易出错。玄语内置独立离线 **`xuanyu-mcp`**（兼容 Stdio MCP `2025-11-25` / `2025-06-18` / `2025-03-26` / `2024-11-05`），让你的本地 AI 直接调用与客户端同源的 Rust + Swiss Ephemeris 内核、186 部古籍全文检索与本机 SQLite 档案库。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/mcp-flow-zh-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/mcp-flow-zh-light.svg" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/mcp-flow-zh-light.svg" width="100%" alt="本地 AI 客户端与 xuanyu-mcp 离线拓扑：Claude Code、Claude Desktop、Codex、Antigravity 经本地 Stdio 连接 19 个工具、4 项资源与 5 套 Prompts" />
  </picture>
</p>

### 桌面客户端内一键配置（最省心）

打开玄语 Windows 客户端 → **设置 → AI 工具接入**，支持一键安装、同步更新、配置体检与精准卸载（写入前自动 `.bak` 备份，支持 `--read-only` 只读保护与 Cursor / Windsurf / Cline / Cherry Studio 配置片段一键复制）：

<p align="center">
  <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/desktop-settings-mcp.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/desktop-settings-mcp.webp" width="88%" alt="玄语桌面端设置页 AI 工具接入面板，支持一键配置 Claude Code、Claude Desktop、Codex 与 Antigravity" /></a>
</p>

### 命令行一键接入与体检

使用独立包 `玄语_MCP_<version>_windows-x64.zip` 或从源码编译后（完整说明见 [`rust/xuanyu-mcp/README.md`](rust/xuanyu-mcp/README.md)）：

```powershell
# 一键接入 Claude Code / Claude Desktop / Codex / Antigravity（含 Agent Skill；加 --read-only 可锁定档案只读）
xuanyu-mcp install --target all

# 校验星历、典籍、玄学史、名人库、档案库与四端接入状态
xuanyu-mcp doctor

# 直接在终端实算八字命盘
xuanyu-mcp call chart_calculate --json '{"kind":"bazi","date":"1990-01-01","time":"12:00:00","gender":"male"}' --pretty

# 精准卸载注册项（保留你的本地档案数据）
xuanyu-mcp uninstall --target all
```

<details>
<summary><strong>展开查看全部 19 个 MCP 工具、4 项只读资源与 5 套预设 Prompts</strong></summary>

#### 19 个 MCP 工具（18 只读 + 1 受控写入）

| 领域 | 工具名 | 权限 | 说明 |
| --- | --- | --- | --- |
| **排盘与推演** | `chart_list_techniques` | 只读 | 列出全部 40 种核心契约排盘技法、`options` 参数与扩展原生端点 |
| | `chart_calculate` | 只读 | 离线高精度单盘实算（八字、紫微、西洋占星、奇门、太乙、大六壬、金口诀、印占、七政、合盘、推运、神数等 40 种） |
| | `chart_calculate_batch` | 只读 | 对同一生辰并行计算 2～4 种技法（如 `bazi` + `ziwei` + `astrology` 东西方合参） |
| | `chart_predict_native` | 只读 | 调用六爻、塔罗、玄空风水、占星地图、四柱反推等扩展原生推演端点 |
| **历法与节气** | `calendar_query` | 只读 | 查询农历、干支四柱、二十八宿、建除十二神、宜忌与实时天象 |
| | `calendar_jieqi` | 只读 | 计算任意年份精确二十四节气交节时刻（精确至秒） |
| **术数典籍馆** | `dianji_catalog` | 只读 | 按门类、朝代或关键词筛选 186 部古籍总目 |
| | `dianji_search` | 只读 | 对 662 万字古籍执行离线 FTS5 全文检索（简繁互通） |
| | `dianji_book` | 只读 | 读取单部古籍元信息、来源底本许可与卷目列表 |
| | `dianji_chapter` | 只读 | 按书 ID 与卷章读取完整正文与句读/底本内容 |
| **中国玄学史** | `xuanshi_summary` | 只读 | 获取玄学史各库统计概览与检索维度 |
| | `xuanshi_search` | 只读 | 跨正史、野载、古代天象、历史人物与故事专题统一检索 |
| | `xuanshi_query` | 只读 | 按朝代、史书、门类或地理坐标精确查询史料条目 |
| **名人星盘库** | `celebrity_search` | 只读 | 离线检索 59,199 份 Astro-Databank 档案（支持 Rodden Rating 过滤） |
| | `celebrity_get` | 只读 | 获取名人完整出生时空、评级与生平事件以便联动排盘 |
| **本机档案库** | `archive_list` | 只读 | 检索与分页列出本机 SQLite 档案库中的命盘与案例 |
| | `archive_get` | 只读 | 按 UUID 读取完整排盘参数、批注与实算结果 |
| | `archive_save` | **写入** | 实算并新增保存命盘至本机档案库（不删改旧档案；`--read-only` 自动禁用） |
| | `profile_list` | 只读 | 读取常用生辰资料（如「我的命盘」），无需反复输入生辰 |

#### 4 项只读 Resources 与 5 套内置 Prompts

- **Resources**：`xuanyu://techniques`（40 种契约技法目录）· `xuanyu://dianji/catalog`（186 部古籍总目）· `xuanyu://xuanshi/summary`（玄学史总览）· `xuanyu://archives/recent`（最近 20 条本机档案摘要）
- **Prompts**：`bazi_reading`（八字详批）· `ziwei_reading`（紫微十二宫与四化大限）· `qimen_divination`（奇门实时起局）· `east_west_synthesis`（八字+紫微+西洋占星三盘合参）· `classical_verification`（古籍与二十四史交叉考证）

</details>

<a id="capabilities"></a>
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-04-zh-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-04-zh-light.svg" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-04-zh-light.svg" width="100%" alt="04 五大核心能力全景：29 门中西体系、186 部离线古籍、三千年玄学史、名人库与灵枢 AI" />
  </picture>
</p>

| 领域 | 你可以直接完成什么 |
| --- | --- |
| **西洋占星与推运合盘** | 本命星盘、古典尊贵格局与相位隔离、实时时间游标；次限/返照/太阳弧/行星弧/小限/法达/黄道释放；双人比较/组合/时空中点；占星地图、卜卦、世俗、调波盘、龙盘、重置盘、汉堡中点与 3D 星盘 |
| **东方命理与星宗** | 四柱八字（真太阳时、干支合冲刑害破联动、十神神煞、大运流年）、紫微斗数（十二宫三方四正、飞星四化、五层运限联动）、七政四余（果老星宗 / Moira 轮盘）、印度吠陀占星（Vedic / Lahiri） |
| **三式、卜筮与数算** | 奇门遁甲（置闰/拆补）、大六壬式盘（三传四课与神将）、太乙神数、周易六爻、塔罗全牌系、金口诀、小六壬、灵棋经、风水玄空罗盘、邵子/铁板/河洛/皇极经世/演禽/一掌经等 |
| **典籍、玄学史与历典** | 186 部古籍离线精读（简繁/底本切换 + 后台静默缓存）、中国玄学史（正史/野载/天象大典/先贤列传/史话专题/关系图谱与时间轴）、实算黄历择日、59,199 份名人库、Three.js 3D 天文馆 |
| **灵枢 AI 与统计验证** | 多技法实算挂载问策、发送前上下文透明预览、离线 PDF / DOCX / 命书长图导出、语音问策、基于名人样本与个人事盘回访的预注册精确统计命题验证 |

<details>
<summary><strong>展开查看 29 门体系（66 项细分视角）与离线资料库精确规模</strong></summary>

- **西洋星学体系**：本命盘、行运（Transit）、太阳/月亮返照、次限推运、太阳弧、行星弧、小限法、法达星限、黄道释放、比较盘、组合盘、时空中点盘（Davison）、调波盘、龙盘、重置盘、汉堡学派中点、占星地图（AstroCartoGraphy）、卜卦、世俗分至盘、3D 立体星盘、星盘量化分析。
- **东方命理与古星宗**：四柱八字（多流派节气与晚子时口径）、紫微斗数（中州/三合/飞星四化盘）、七政四余（果老星宗 / Moira 视图）、印度吠陀占星（含分盘与 Dasha 大运）。
- **三式、占卜与数算**：奇门遁甲（阴盘/阳盘/时家/日家/置闰/拆补）、大六壬、太乙神数、周易六爻、金口诀、小六壬、塔罗全牌系、灵棋经、风水玄空罗盘、邵子神数、铁板神数、河洛理数、神数正传、皇极经世、太玄筮法、五兆、演禽、一掌经、九星命数、测字与地占（Geomancy）。
- **离线资料库实测规模**：
  - **典籍馆**：**186 部**、**1,694 卷**、**662 万字**、**22 门类**（Kanripo 77 种 + 中文维基文库 59 种 + 维基共享资源 50 种原书影印本）；
  - **中国玄学史**：**7,921 条**实录（正史 1,666 + 野载 6,255）、**27,196 条**历代天象、**3,469 位**先贤人物、**50 篇**专题故事、**12 大**术数词条百科、**22 个**朝代流变节点；
  - **名人星盘库**：**59,199 份** Astro-Databank 案例（保留 Rodden Rating，仅作非商业学术研究与统计验证）。

</details>

<a id="architecture"></a>
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-05-zh-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-05-zh-light.svg" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-05-zh-light.svg" width="100%" alt="05 全端离线架构与源码构建：24 个 Rust Crates 统一内核、离线资源拉取、发版链路与开源致谢" />
  </picture>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/architecture-zh-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/architecture-zh-light.svg" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/architecture-zh-light.svg" width="100%" alt="玄语全端本地优先离线架构图：Web、Windows 桌面端、Android 客户端与独立 MCP 共享 24 个 Rust Crate 与本地 SQLite 资料库" />
  </picture>
</p>

### 从源码运行

环境要求：Node.js 见 [`.nvmrc`](.nvmrc)（当前 `26.15.1`）、`corepack enable`（pnpm `12.18.0`），修改引擎或编译原生/MCP 客户端时另需 Rust Stable `1.94+`。

```bash
pnpm install                                  # 安装前端依赖
node scripts/oss/fetch-offline-assets.mjs     # 拉取离线 SQLite 大文件（约 146 MB，SHA-256 校验）
pnpm dev:web                                  # 启动 Web 开发服务（http://localhost:5173）
pnpm tauri:dev                                # 可选：启动 Tauri 2 桌面端开发
cargo build --release -p xuanyu-mcp           # 可选：单独编译离线 MCP 二进制
```

> 离线资产托管、开源发版流水线与签名增量更新细节见 [`docs/guides/OSS_RELEASE_AND_UPDATER.md`](docs/guides/OSS_RELEASE_AND_UPDATER.md)；设计规范见 [`DESIGN.md`](DESIGN.md)；贡献与开发规范见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

### 路线图

- [x] **统一 Rust + Swiss Ephemeris 内核**：24 个 crate 覆盖 29 门中西体系与 66 项细分视角，原生与 WASM 同源计算
- [x] **全离线文化资料库**：186 部典籍后台自动离线缓存、三千年中国玄学史与 59,199 份名人星盘离线检索
- [x] **iOS 27 液态玻璃与多形态折叠屏**：悬浮毛玻璃材质、可打断弹簧动效、多主题色及双折/阔折/三折屏适配
- [x] **本地 AI 生态（`xuanyu-mcp`）**：19 工具 / 4 资源 / 5 Prompts + 桌面端一键配置 Claude / Codex / Antigravity
- [x] **全免费离线客户端与增量更新**：Windows NSIS 与 Android APK 纯离线交付，内置 Minisign + Zstd 差量更新
- [ ] **更多桌面平台自动化发版**：补齐 macOS（Universal DMG）与 Linux（AppImage / Deb）开源构建
- [ ] **MCP 深化与双语完善**：扩展古籍交叉考证 Prompt 模板与完整双语术语对照

### 常见问题

<details>
<summary><strong>1. 断网能正常使用吗？我的生辰与档案会被上传吗？</strong></summary>

可以。排盘引擎、瑞士星历、186 部古籍、中国玄学史与名人星盘库均运行在你的设备本地；你的生辰资料、批注与历史对话只存储在本地 IndexedDB / SQLite 中，零遥测、零上传。仅当你主动向自配 AI 模型发问或检查更新时，才会发起对应出站请求。
</details>

<details>
<summary><strong>2. 没有 AI API Key 能用吗？怎么接自己的大模型？</strong></summary>

不配任何模型即可使用全部排盘、典籍、中国玄学史、历典、天文馆与「无模型实算速览」。如需 AI 解读，在 **设置 → 模型与推演** 填入 OpenAI / Anthropic / Gemini / DeepSeek / OpenRouter / 本地 Ollama 接口与密钥即可；或直接在本地 Claude Code / Claude Desktop / Codex / Antigravity 中通过 `xuanyu-mcp` 驱动玄语引擎。
</details>

<details>
<summary><strong>3. 为什么采用 AGPL-3.0-only 开源协议？</strong></summary>

底层高精度天文星历核心依赖 **Swiss Ephemeris**，且核心架构与多技法对照标准源自上游开源项目 **星阙（XingQue / Horosa）**，二者均为 `AGPL-3.0-only`。玄语严格履行开源协议义务，整仓以 `AGPL-3.0-only` 发布。
</details>

<details>
<summary><strong>4. 客户端自动增量更新如何保证安全？</strong></summary>

每次发版均由离线 Minisign（Ed25519）私钥对更新清单与安装包签名，客户端仅内置公钥用于本地验真。升级时仅拉取与当前版本间的 Zstandard 差量补丁（数 MB），本地合成后二次校验 SHA-256 与签名，任一校验失败即中止安装。
</details>

<details>
<summary><strong>5. 克隆源码后为什么需要单独拉取玄学史与名人库数据？</strong></summary>

玄学史（约 98 MB）与名人库（约 48 MB）为只读二进制 SQLite 数据集，不直接提交进 Git 历史以保持代码库轻量。执行 `node scripts/oss/fetch-offline-assets.mjs` 即可从 GitHub Releases `assets-data` 自动下载并校验 SHA-256。
</details>

---

<a id="license-and-credits"></a>
## 开源协议、源流致谢与免责声明

本项目以 **GNU Affero General Public License v3.0（`AGPL-3.0-only`）** 发布，详见 [`LICENSE`](LICENSE) 与 [`OPEN_SOURCE_NOTICES.md`](OPEN_SOURCE_NOTICES.md)。

- **星阙（XingQue / Horosa）**（[Horace-Maxwell/Horosa-Windows](https://github.com/Horace-Maxwell/Horosa-Windows)，`AGPL-3.0-only`）：核心架构、多技法对照标准、中国玄学史与名人库体系源流。谨向原始创建者 **郑大哥**、辅助设计 **荀爽-Herakleios**、Windows 工作站改良维护者 **Horace-Maxwell** 及传统术数算法贡献者 **kentang2017** 致以诚挚谢意。
- **核心天文、算法、字体与典籍来源**：[Swiss Ephemeris](https://www.astro.com/swisseph/)（`AGPL-3.0-only`）、[霞鹜文楷 LXGW WenKai Screen](https://github.com/lxgw/LxgwWenKai-Screen)（`OFL-1.1`）、[Jigmo](https://kamichikoichi.github.io/jigmo/)（`CC0-1.0`）、`d3-celestial`（`BSD-3-Clause`）、`BSC5`（`MIT`）、`OpenCC`（`Apache-2.0`）、[漢籍リポジトリ Kanripo](https://www.kanripo.org/) 与 [中文维基文库](https://zh.wikisource.org/)（`CC BY-SA 4.0`）、[Wikimedia Commons](https://commons.wikimedia.org/)（Public Domain）、[Astro-Databank](https://www.astro.com/astro-databank)（非商业学术研究）。
- **免责声明**：本软件所提供的天文星历计算、传统术数排盘、历史文献检索、统计验证与 AI 解读内容仅供传统文化研习、文史考据与个人兴趣交流参考，不构成任何医学、心理、法律、投资或人生重大决策建议。完整法律与隐私文档见 [`docs/legal/README.md`](docs/legal/README.md)。
