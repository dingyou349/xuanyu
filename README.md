<div align="center">
  <img src="web/public/icon-192.png" alt="玄语图标" width="92" />
  <h1>玄语 · Xuanyu</h1>
  <p><strong>本地优先的跨平台观象排盘、古籍历典与 AI 问策工作台</strong><br />
  <em>A local-first, privacy-respecting workspace for astronomical charts, 29 traditional techniques, classical texts, and AI synthesis.</em></p>
  <p>
    <strong>简体中文</strong> · <a href="README.en.md">English</a>
  </p>
  <p>
    <a href="https://xuanyu.app/app/">在线体验</a> ·
    <a href="#二一键自托管docker">Docker 一键自托管</a> ·
    <a href="#三本地开发与构建">本地开发</a> ·
    <a href="DESIGN.md">设计规范</a> ·
    <a href="CONTRIBUTING.md">参与贡献</a> ·
    <a href="OPEN_SOURCE_NOTICES.md">开源合规声明</a>
  </p>
</div>

---

## 一、核心特性

玄语面向普通人与研习者打造安静、无压迫感的纸墨阅读空间，将 **29 门中西传统术数（66 项细分视角）**、**186 部离线古籍**、**实时天文浑天仪与 3D 天文馆** 以及 **AI「问策 · 灵枢」** 融为一体，并严格遵循 **本地优先（Local-First）** 与 **AGPL-3.0 开源协议**：

- **静水书房 × 素笺精读阅读体系**：默认采用温润 **宣纸（宋刻暖笺）**，支持 **宣纸 / 素白 / 松墨（暗房大漆）** 三态纸色瞬切，自托管霞鹜文楷 `LXGW WenKai Screen` 排印；默认白话先讲清，专业原盘按需展开。
- **对标 Claude / ChatGPT 的原生级移动端体验**：
  - 彻底取消臃肿底部标签栏，采用 **极简三段顶栏 + 左滑统一侧栏抽屉**（收纳全局检索、主空间入口、按时间分组的最近对话、命盘与纸色切换）；
  - **单胶囊 `+` 悬浮输入舱**（自适应增高 + `16px` 防缩放 + 紧贴虚拟键盘零跳动）；
  - **Claude Artifact 可拖拽原盘抽屉**（对话中点击「实算原盘」卡片或顶栏「原盘」角标，半屏白话速览 → 上拉全屏专业盘面，不抢占聊天空间）；
  - **全屏呼吸光轮语音问策**（免动手语音提问、实时字幕与轻触打断）。
- **100% 离线本地算盘 + 自带模型密钥（BYOK）**：
  - 全部星历与术数计算通过 **Rust + Swiss Ephemeris 编译的浏览器 WebAssembly Worker** 在本机完成，生辰档案仅存本地，零追踪、零埋点；
  - 开源版无需官方后端即可直接配置任意 **OpenAI / Anthropic / Gemini / DeepSeek / OpenRouter / 本地 Ollama** 兼容接口，无模型时也可运行「无模型实算速览」。

### 实屏预览

<table>
  <tr>
    <td width="50%" align="center">
      <a href="docs/assets/readme/xuan-home.png"><img src="docs/assets/readme/xuan-home.png" alt="桌面端 宣纸静水书房" /></a><br />
      <sub><strong>桌面端 · 宣纸（默认）</strong> — 可收起轻侧栏 × 静水书房问策</sub>
    </td>
    <td width="50%" align="center">
      <a href="docs/assets/readme/songmo-home.png"><img src="docs/assets/readme/songmo-home.png" alt="桌面端 松墨暗房大漆" /></a><br />
      <sub><strong>桌面端 · 松墨</strong> — 暖黑大漆夜间阅读模式</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="33%" align="center">
      <a href="docs/assets/readme/mobile-xuan-home.png"><img src="docs/assets/readme/mobile-xuan-home.png" alt="移动端 宣纸首页单胶囊输入舱" /></a><br />
      <sub><strong>移动端 · 宣纸首页</strong><br />三段顶栏 + 单胶囊输入舱</sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/assets/readme/mobile-songmo-drawer.png"><img src="docs/assets/readme/mobile-songmo-drawer.png" alt="移动端 左滑统一抽屉" /></a><br />
      <sub><strong>移动端 · 左滑统一抽屉</strong><br />检索、空间、历史对话与纸色</sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/assets/readme/mobile-songmo-voice.png"><img src="docs/assets/readme/mobile-songmo-voice.png" alt="移动端 全屏声波球语音问策" /></a><br />
      <sub><strong>移动端 · 全屏语音问策</strong><br />呼吸光轮、实时字幕与随时打断</sub>
    </td>
  </tr>
</table>

---

## 二、一键自托管（Docker）

开源社区版无需数据库或第三方后端，一条命令即可在任意 Linux / macOS / Windows 主机上启动完整的离线排盘与 BYOK AI 问策服务：

```bash
git clone https://github.com/dingyou349/xuanyu.git
cd xuanyu
docker compose up --build -d
```

启动后访问：
- 应用工作台：`http://localhost:8080/app/`
- 静态品牌页：`http://localhost:8080/`

可通过环境变量自定义监听端口：

```bash
XUANYU_PORT=3000 docker compose up --build -d
```

> **连接你自己的 AI 模型（BYOK）**：进入应用后点击输入框模型配置，即可填写 OpenAI、Anthropic、Gemini、DeepSeek、OpenRouter 或本机 Ollama 地址与密钥（密钥仅存于你的浏览器本地，直连你配置的模型服务）。

---

## 三、本地开发与构建

### 环境要求
- **Node.js**：见 [`.nvmrc`](.nvmrc)
- **pnpm**：启用 Corepack（`corepack enable`）自动对齐 `package.json` 中的版本
- **Rust**（可选，仅修改计算引擎或构建 Tauri 桌面/移动壳时需要）：Stable 工具链

### 常用命令（macOS / Linux / Windows 通用）

```bash
# 1. 安装依赖
pnpm install

# 2. 启动前端开发服务（http://localhost:5173）
pnpm dev:web

# 3. 启动官网本地开发
pnpm dev:site

# 4. 启动 Tauri 2 桌面端开发（需已安装 Rust）
pnpm tauri:dev

# 5. 类型检查、样式检查与生产构建
pnpm typecheck
pnpm lint:css
node scripts/audit/gen-tokens.mjs --check
pnpm build && pnpm build:site
```

---

## 四、技术架构与功能版图

```mermaid
flowchart LR
  Web["Web / PWA / Tauri 2 客户端<br/>web/ (React 19 + TypeScript + Vite 8)"]
  Wasm["浏览器 WASM Worker<br/>离线排盘 + IndexedDB 本地档案"]
  Rust["Rust 24 Crates 计算核心<br/>rust/ (Swiss Ephemeris + 29 门术数)"]
  AI["自配 AI 模型接口 (BYOK)<br/>OpenAI / Anthropic / Gemini / Ollama"]
  Site["静态预渲染官网<br/>site/ (共享 shared/design/tokens.ts)"]

  Web --> Wasm
  Wasm -.编译自.-> Rust
  Web -.本机直连可选.-> AI
  Site -.共享令牌.-> Web
```

| 板块 | 包含能力 |
| --- | --- |
| **西洋占星 & 推运合盘** | 本命星盘、相位隔离与时间游标；次限/返照/太阳弧/小限/法达/黄道释放；双人比较/组合/时空中点；占星地图/卜卦/世俗 |
| **东方命理与星宗** | 四柱八字（干支合冲刑害破联动与大运流年）、紫微斗数（十二宫三方四正与飞星四化）、七政四余（果老星宗）、吠陀印占 |
| **三式、卜筮与数算** | 奇门遁甲、大六壬、太乙神数、周易六爻、塔罗全牌系抽牌仪式、灵棋经、小六壬、风水罗盘、邵子/河洛/铁板/人类图等 |
| **历典与 3D 天文馆** | 二十四节气黄历通书、186 部离线古籍（繁简互通）、名人星盘库、中国玄学史、Babylon 3D 天文馆 |
| **AI 问策 · 灵枢** | 多技法实算挂载、结构化依据引用芯片、典藏命书长图 2× PNG 本地导出、全屏语音问策 |

---

## 五、开源协议与源流致谢

本项目以 **GNU Affero General Public License v3.0（`AGPL-3.0-only`）** 发布，详见 [`LICENSE`](LICENSE) 与 [`OPEN_SOURCE_NOTICES.md`](OPEN_SOURCE_NOTICES.md)。

- **星阙（XingQue / Horosa）**（[Horace-Maxwell/Horosa-Windows](https://github.com/Horace-Maxwell/Horosa-Windows)，`AGPL-3.0-only`）：核心架构、多技法对照标准、中国玄学史与名人库体系源流。谨向原始创建者 **郑大哥**、辅助设计 **荀爽-Herakleios**、Windows 工作站改良维护者 **Horace-Maxwell** 及传统术数算法贡献者 **kentang2017** 致谢。
- **核心天文、字体与基础库**：[Swiss Ephemeris](https://www.astro.com/swisseph/)（`AGPL-3.0-only`）、[霞鹜文楷 LXGW WenKai](https://github.com/lxgw/LxgwWenKai)（`OFL-1.1`）、[Jigmo](https://kamichikoichi.github.io/jigmo/)（`CC0-1.0`）、`d3-celestial`（`BSD-3-Clause`）、`BSC5`（`MIT`）、`OpenCC`（`Apache-2.0`）等。
- **免责声明**：本软件所提供的天文星历、传统术数排盘与 AI 解读内容仅供传统文化研习、历史文献考据与休闲交流参考，不构成任何医学、心理、法律、投资或人生决策建议。详见 [`docs/legal/README.md`](docs/legal/README.md)。
