<p align="right">
  <a href="README.md">简体中文</a> · <strong>English</strong>
</p>

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/hero-en-dark.webp" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/hero-en-light.webp" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/hero-en-light.webp" width="100%" alt="Xuanyu — Open-Source Offline Astrology, Classical Codex & Local AI Workstation" />
  </picture>

  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-AGPL--3.0--only-B85332?style=flat-square&labelColor=242220" alt="License: AGPL-3.0-only" /></a>
    <a href="https://github.com/dingyou349/xuanyu/releases"><img src="https://img.shields.io/badge/Release-v0.3.0-266B56?style=flat-square&labelColor=242220" alt="Release v0.3.0" /></a>
    <a href="#quick-start"><img src="https://img.shields.io/badge/Platform-Windows%20%7C%20Android%20%7C%20Web%20%7C%20Docker-4A4540?style=flat-square&labelColor=242220" alt="Supported platforms: Windows, Android, Web, Docker" /></a>
    <a href="#architecture"><img src="https://img.shields.io/badge/Engine-Rust%20%2B%20WASM%20%2B%20Swiss%20Ephemeris-6E5849?style=flat-square&labelColor=242220" alt="Rust + WASM + Swiss Ephemeris core" /></a>
    <a href="#mcp-integration"><img src="https://img.shields.io/badge/MCP-19%20Tools%20%C2%B7%204%20Resources%20%C2%B7%205%20Prompts-8F482D?style=flat-square&labelColor=242220" alt="Offline MCP server with 19 tools" /></a>
  </p>

  <p>
    <a href="https://xuanyu.app/app/"><strong>Live Demo</strong></a> ·
    <a href="#quick-start">Download &amp; Install</a> ·
    <a href="#screenshots">Screenshots</a> ·
    <a href="#mcp-integration">Local AI (MCP)</a> ·
    <a href="#capabilities">Capabilities</a> ·
    <a href="#architecture">Architecture &amp; Build</a> ·
    <a href="#license-and-credits">License &amp; Credits</a>
  </p>
</div>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/showcase-en-dark.webp" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/showcase-en-light.webp" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/showcase-en-light.webp" width="100%" alt="Xuanyu multi-form real UI showcase: Zi Wei Dou Shu 12-palace SiHua chart, Western natal astrology chart, 186 offline classical texts, 3,000-year Chinese metaphysics history, in-app 1-click MCP setup, foldable and mobile layouts" />
  </picture>
</p>

Xuanyu is a **100% local-first, offline cross-platform workstation for astronomical charting, classical scholarship, and local AI synthesis**. Powered by **24 Rust crates** and **Swiss Ephemeris**, every calculation, 186 classical works, 3,000 years of Chinese metaphysics history, and all personal birth archives stay strictly on your device with zero telemetry. Bring your own AI endpoint (BYOK) inside the app, or connect the bundled offline **`xuanyu-mcp`** server to **Claude Code, Claude Desktop, Codex, and Antigravity** in one click.

<a id="screenshots"></a>
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-01-en-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-01-en-light.svg" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-01-en-light.svg" width="100%" alt="01 Interface & Live Captures: Desktop Light/Dark, Eastern & Western Charts, Library, Foldables & Mobile" />
  </picture>
</p>

### Desktop Studio · Light & Dark Liquid Glass

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/desktop-home-light.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/desktop-home-light.webp" alt="Desktop Light Mode Liquid Glass Workspace" /></a><br />
      <sub><strong>Light Mode</strong> — Floating translucent sidebar, terracotta accent &amp; AI hub</sub>
    </td>
    <td width="50%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/desktop-home-dark.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/desktop-home-dark.webp" alt="Desktop Dark Mode Studio Workspace" /></a><br />
      <sub><strong>Dark Mode</strong> — Warm obsidian canvas with adjustable glass frost</sub>
    </td>
  </tr>
</table>

### East–West Professional Charting

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/desktop-chart-ziwei.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/desktop-chart-ziwei.webp" alt="Zi Wei Dou Shu 12-Palace SiHua Chart" /></a><br />
      <sub><strong>Zi Wei Dou Shu</strong> — 12 palaces, flying SiHua aspect lines &amp; 5-layer transits</sub>
    </td>
    <td width="50%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/desktop-chart-astrology.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/desktop-chart-astrology.webp" alt="Western Natal Astrology Chart & Classical Dignities" /></a><br />
      <sub><strong>Western Astrology</strong> — Natal wheel, classical dignities &amp; live time scrubber</sub>
    </td>
  </tr>
</table>

### Offline Classical Library & Chinese Metaphysics History

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/desktop-dianji.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/desktop-dianji.webp" alt="Classical Library with 186 Offline Texts" /></a><br />
      <sub><strong>Classical Library</strong> — 186 offline works, edition comparison &amp; FTS5 search</sub>
    </td>
    <td width="50%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/desktop-xuanshi.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/desktop-xuanshi.webp" alt="Chinese Metaphysics History Overview & Dynastic Timeline" /></a><br />
      <sub><strong>Metaphysics History</strong> — 7,921 records, 27,196 celestial logs &amp; 1-click cast</sub>
    </td>
  </tr>
</table>

<details>
<summary><strong>Expand Foldable &amp; Mobile Real Device Captures</strong></summary>

<table>
  <tr>
    <td width="46%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/foldable-dianji.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/foldable-dianji.webp" alt="Foldable Expanded Layout" /></a><br />
      <sub><strong>Foldable Expanded</strong><br />Dual / wide / tri-fold adaptive layout</sub>
    </td>
    <td width="27%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/mobile-home-light.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/mobile-home-light.webp" alt="Mobile Light Home View" /></a><br />
      <sub><strong>Mobile · Light</strong><br />Minimal top chrome &amp; floating composer</sub>
    </td>
    <td width="27%" align="center">
      <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/mobile-xuanshi-dark.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/mobile-xuanshi-dark.webp" alt="Mobile Dark Liquid Glass Dock" /></a><br />
      <sub><strong>Mobile · Dark</strong><br />Floating Liquid Glass dock &amp; reader</sub>
    </td>
  </tr>
</table>

</details>

<a id="quick-start"></a>
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-02-en-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-02-en-light.svg" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-02-en-light.svg" width="100%" alt="02 Quick Start in 30 Seconds: Offline Windows & Android Installers, Instant Web Demo & Docker Self-Hosting" />
  </picture>
</p>

### 1. Download Offline Installers (Recommended)

Grab pre-built packages from **[GitHub Releases](https://github.com/dingyou349/xuanyu/releases)**. Desktop and Android installers bundle Swiss Ephemeris, all 186 classical texts, Chinese Metaphysics History, and Astro-Databank out of the box with every theme unlocked for free:

| Release Artifact | Platform | Included |
| --- | --- | --- |
| `玄语_<version>_x64-setup.exe` | Windows 10 / 11 (x64) | Full offline Tauri 2 desktop app with bundled `xuanyu-mcp.exe` &amp; signed delta updater |
| `玄语_<version>_android.apk` | Android 8.0+ | Pure offline phone/foldable APK with bundled datasets &amp; signed delta updater |
| `玄语_MCP_<version>_windows-x64.zip` | Windows Standalone MCP | Offline MCP server, universal `SKILL.md` &amp; one-click setup/uninstall scripts |
| `SHA256SUMS.txt` | Checksums | SHA-256 verification digest for all release artifacts |

> Existing installations update automatically via **Settings → General → Check for Updates** using compact **Minisign Ed25519** signed **Zstandard delta** patches (typically only a few megabytes).

### 2. Instant Web Demo

Open **[https://xuanyu.app/app/](https://xuanyu.app/app/)**. Calculations run locally in a browser WebAssembly Worker and keep working offline once loaded.

### 3. One-Command Docker Self-Hosting

No external database or cloud backend required. Launch the full offline Web workspace and landing site anywhere:

```bash
git clone https://github.com/dingyou349/xuanyu.git
cd xuanyu
docker compose up --build -d
```

Open `http://localhost:8080/app/` (workspace) or `http://localhost:8080/` (site). Customize the port with `XUANYU_PORT=3000 docker compose up --build -d`.

> **Bring Your Own Model (BYOK)**: Add any OpenAI, Anthropic, Gemini, DeepSeek, OpenRouter, or local Ollama endpoint under **Settings → AI Models**. API keys stay strictly on your device. Every chart, library, history, and zero-model preview feature works with no API key.

<a id="mcp-integration"></a>
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-03-en-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-03-en-light.svg" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-03-en-light.svg" width="100%" alt="03 Connect Local AI Clients (MCP): Empower Claude Code, Claude Desktop, Codex & Antigravity with Verified Ephemeris" />
  </picture>
</p>

LLMs routinely hallucinate planetary longitudes, solar terms, Four Pillars stems, and Zi Wei flying stars when computing mentally. **`xuanyu-mcp`** exposes Xuanyu's exact **Rust + Swiss Ephemeris core**, **186 classical texts**, **history archives**, and **local SQLite charts** over standard Stdio MCP (`2025-11-25` / `2025-06-18` / `2025-03-26` / `2024-11-05`).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/mcp-flow-en-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/mcp-flow-en-light.svg" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/mcp-flow-en-light.svg" width="100%" alt="Local AI Clients to xuanyu-mcp offline topology: Claude Code, Claude Desktop, Codex, Antigravity connected over local stdio to 19 tools, 4 resources and 5 prompts" />
  </picture>
</p>

### One-Click Setup Inside the Desktop App

Open Xuanyu on Windows → **Settings → AI Tools** to install, sync, health-check, or cleanly uninstall integrations with automatic `.bak` config backups, optional `--read-only` archive protection, and one-click JSON/TOML snippets for Cursor, Windsurf, Cline, and Cherry Studio:

<p align="center">
  <a href="https://github.com/dingyou349/xuanyu/blob/main/docs/assets/readme/desktop-settings-mcp.webp"><img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/desktop-settings-mcp.webp" width="88%" alt="Desktop Settings AI Tools panel with one-click MCP setup for Claude Code, Claude Desktop, Codex and Antigravity" /></a>
</p>

### CLI Install & Diagnostics

Using the standalone `玄语_MCP_<version>_windows-x64.zip` package or a source build (full guide in [`rust/xuanyu-mcp/README.md`](rust/xuanyu-mcp/README.md)):

```powershell
# Configure Claude Code, Claude Desktop, Codex & Antigravity (+ Agent Skill; add --read-only to lock archives)
xuanyu-mcp install --target all

# Verify ephemeris, classical library, history DB, archives, and client wiring
xuanyu-mcp doctor

# Run a direct CLI chart calculation
xuanyu-mcp call chart_calculate --json '{"kind":"bazi","date":"1990-01-01","time":"12:00:00","gender":"male"}' --pretty

# Clean uninstall (preserves your local archive database)
xuanyu-mcp uninstall --target all
```

<details>
<summary><strong>Expand full catalog: 19 MCP Tools, 4 Resources, and 5 Prompts</strong></summary>

#### 19 MCP Tools (18 Read-Only + 1 Guarded Write)

| Domain | Tool Name | Access | Description |
| --- | --- | --- | --- |
| **Charting & Prediction** | `chart_list_techniques` | RO | Lists all 40 core contract chart kinds, `options` schemas, and extended native endpoints |
| | `chart_calculate` | RO | Offline high-precision single chart across 40 core kinds (`bazi`, `ziwei`, `astrology`, `qimen`, `taiyi`, `liureng-gods`, `jinkou`, `india`, `qizhengkin`, synastry, returns, progressions, etc.) |
| | `chart_calculate_batch` | RO | Computes 2–4 related systems in parallel for one birth epoch (e.g. `bazi` + `ziwei` + `astrology`) |
| | `chart_predict_native` | RO | Extended native endpoints: Six Lines (LiuYao), Tarot, Flying Star Feng Shui, AstroCartoGraphy, reverse pillar lookup |
| **Calendar & Terms** | `calendar_query` | RO | Lunar date, Four Pillars, 28 lunar mansions, daily duties, and real-time astronomical data |
| | `calendar_jieqi` | RO | Second-accurate timestamps for all 24 solar terms of any year |
| **Classical Library** | `dianji_catalog` | RO | Filters the 186-work catalog by category, dynasty, or keyword |
| | `dianji_search` | RO | Offline FTS5 full-text search across 6.62M characters (Simplified/Traditional cross-match) |
| | `dianji_book` | RO | Retrieves book metadata, source attribution, and chapter index |
| | `dianji_chapter` | RO | Reads full chapter text and edition variants by book and chapter ID |
| **Metaphysics History** | `xuanshi_summary` | RO | Returns summary counts and query dimensions across the history databases |
| | `xuanshi_search` | RO | Unified search across official histories, miscellanies, celestial logs, biographies, and monographs |
| | `xuanshi_query` | RO | Structured query by dynasty, chronicle, category, or geographic coordinates |
| **Astro-Databank** | `celebrity_search` | RO | Searches 59,199 offline Astro-Databank records with Rodden Rating filters |
| | `celebrity_get` | RO | Fetches full birth metadata, rating, and biography for direct chart casting |
| **Local Archives** | `archive_list` | RO | Searches and paginates charts stored in your local SQLite database |
| | `archive_get` | RO | Reads full parameters, notes, and computed payloads by archive UUID |
| | `archive_save` | **RW** | Computes and appends a new chart record (never mutates/deletes existing rows; disabled under `--read-only`) |
| | `profile_list` | RO | Lists saved personal/family birth profiles for casting by name |

#### 4 Read-Only Resources & 5 Built-In Prompts

- **Resources**: `xuanyu://techniques` (40 chart kinds) · `xuanyu://dianji/catalog` (186 classics) · `xuanyu://xuanshi/summary` (history overview) · `xuanyu://archives/recent` (20 recent local charts)
- **Prompts**: `bazi_reading` · `ziwei_reading` · `qimen_divination` · `east_west_synthesis` · `classical_verification`

</details>

<a id="capabilities"></a>
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-04-en-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-04-en-light.svg" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-04-en-light.svg" width="100%" alt="04 Five Core Capabilities: 29 Systems, 186 Offline Classics, 3,000-Year History, Astro-Databank & AI Hub" />
  </picture>
</p>

| Pillar | What You Can Do |
| --- | --- |
| **Western Astrology & Timing** | Natal charts, classical dignities &amp; aspect isolation, live time scrubber; Secondary Progressions, Solar/Lunar Returns, Solar &amp; Planetary Arcs, Profections, Firdaria, Zodiacal Releasing; Synastry, Composite &amp; Davison; AstroCartoGraphy, Horary, Harmonic, Draconic, Relocation, Uranian Midpoints &amp; 3D Chart |
| **East Asian Natal & Star Systems** | Four Pillars (BaZi with true solar time, stem/branch interactions, luck pillars), Zi Wei Dou Shu (12 palaces, flying SiHua, 5-layer timing), Seven Luminaries (Qi Zheng Si Yu / Moira wheel), Vedic Astrology (Lahiri / Dashas) |
| **Three Styles, Divination & Numerology** | Qi Men Dun Jia, Da Liu Ren, Tai Yi Shen Shu, I Ching Six Lines (LiuYao), full Tarot deck, Jin Kou Jue, Xiao Liu Ren, Ling Qi Jing, Feng Shui LuoPan, Shaozi / Tieban / Heluo / Huangji Jingshi / Yanqin / Yizhangjing |
| **Classical Codex, History & Planetarium** | 186 offline classical texts (cross-script + background caching), Chinese Metaphysics History (chronicles, sky logs, biographies, maps &amp; timeline), real-ephemeris almanac, 59,199 Astro-Databank records, Three.js 3D Planetarium |
| **LingShu AI & Statistical Verification** | Chart-grounded BYOK AI Q&amp;A, pre-send context preview, local PDF/DOCX/image folio export, voice mode, and pre-registered exact statistical hypothesis testing |

<details>
<summary><strong>Expand exact dataset metrics &amp; 29-system (66-view) breakdown</strong></summary>

- **Western Systems**: Natal, Transit, Solar/Lunar Return, Secondary Progressions, Solar &amp; Planetary Arc, Annual Profections, Firdaria, Zodiacal Releasing, Synastry, Composite, Davison, Harmonic, Draconic, Relocation, Uranian Midpoints, AstroCartoGraphy, Horary, Equinox/Solstice Ingress, 3D Chart, Quantitative Analysis.
- **Eastern Natal & Sidereal Systems**: Four Pillars (BaZi), Zi Wei Dou Shu (Sanhe &amp; Flying Star SiHua), Seven Luminaries (Qi Zheng Si Yu / Moira), Vedic Astrology (Divisional charts &amp; Dashas).
- **Divination, Three Styles & Numerology**: Qi Men Dun Jia, Da Liu Ren, Tai Yi Shen Shu, Six Lines (LiuYao), Jin Kou Jue, Xiao Liu Ren, Tarot, Ling Qi Jing, Xuan Kong Feng Shui Compass, Shaozi, Tieban, Heluo Lishu, Huangji Jingshi, Tai Xuan, Wu Zhao, Yanqin, Yizhangjing, Nine-Star Ki, Geomancy, Character Divination.
- **Verified Offline Datasets**:
  - **Classical Library**: **186 works**, **1,694 volumes**, **6.62M characters**, **22 categories** (77 Kanripo + 59 Chinese Wikisource + 50 Wikimedia Commons scans).
  - **Chinese Metaphysics History**: **7,921 records** (1,666 official + 6,255 unofficial), **27,196 celestial logs**, **3,469 biographies**, **50 monographs**, **12 encyclopedias**, **22 dynastic eras**.
  - **Astro-Databank**: **59,199 cases** preserving Rodden Ratings (strictly for non-commercial academic research and statistical validation).

</details>

<a id="architecture"></a>
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-05-en-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-05-en-light.svg" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/section-05-en-light.svg" width="100%" alt="05 Architecture, Build & Credits: 24 Unified Rust Crates, Offline Dataset Fetch, Signed Delta Updates & Licensing" />
  </picture>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/architecture-en-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/architecture-en-light.svg" />
    <img src="https://rawcdn.githack.com/dingyou349/xuanyu/v0.3.0/docs/assets/readme/svg/architecture-en-light.svg" width="100%" alt="Xuanyu local-first cross-platform architecture: Web, Windows Desktop, Android Client, and Standalone MCP sharing 24 Rust crates and offline SQLite stores" />
  </picture>
</p>

### Build from Source

Prerequisites: Node.js per [`.nvmrc`](.nvmrc) (`26.15.1`), `corepack enable` (`pnpm@12.18.0`), and optionally Rust Stable `1.94+` for native/Tauri/MCP builds.

```bash
pnpm install                                  # Install frontend dependencies
node scripts/oss/fetch-offline-assets.mjs     # Fetch ~146 MB offline SQLite datasets (SHA-256 verified)
pnpm dev:web                                  # Start Web dev server (http://localhost:5173)
pnpm tauri:dev                                # Optional: start Tauri 2 desktop dev shell
cargo build --release -p xuanyu-mcp           # Optional: build standalone offline MCP binary
```

> Release automation, offline asset hosting, and Minisign + Zstd delta packaging are documented in [`docs/guides/OSS_RELEASE_AND_UPDATER.md`](docs/guides/OSS_RELEASE_AND_UPDATER.md). See [`DESIGN.md`](DESIGN.md) and [`CONTRIBUTING.md`](CONTRIBUTING.md) for design tokens and contribution guidelines.

### Roadmap

- [x] **Unified Rust + Swiss Ephemeris Core**: 24 workspace crates powering 29 systems / 66 views identically on native and WASM
- [x] **Full Offline Cultural Libraries**: 186 classical texts with background caching, 3,000-year history, and 59,199 Astro-Databank cases
- [x] **iOS 27 Liquid Glass & Foldable Support**: Floating translucent shells, interruptible springs, multi-accent themes, and dual/wide/tri-fold layouts
- [x] **Local AI MCP Ecosystem (`xuanyu-mcp`)**: 19 tools, 4 resources, 5 prompts, and 1-click desktop setup for Claude, Codex, and Antigravity
- [x] **Free Offline Clients & Delta Auto-Updates**: Windows NSIS and Android APK offline builds with Minisign + Zstd delta patching
- [ ] **Additional Desktop Releases**: Automated CI builds for macOS (Universal DMG) and Linux (AppImage / Deb)
- [ ] **Expanded Localization & MCP Prompts**: Deeper English terminology coverage and cross-discipline research prompt packs

### FAQ

<details>
<summary><strong>1. Does Xuanyu work completely offline? Are birth charts ever uploaded?</strong></summary>

Yes. The calculation core, Swiss Ephemeris, 186 classical works, Chinese Metaphysics History, and Astro-Databank all run locally. Birth profiles, archives, and notes stay in local IndexedDB or SQLite with zero telemetry. Outbound requests occur only when you query your own BYOK AI endpoint or check for updates.
</details>

<details>
<summary><strong>2. Can I use Xuanyu without an AI API key? How does BYOK work?</strong></summary>

Every chart system, classical reader, history explorer, almanac, planetarium, and zero-model preview works with no API key. To enable in-app AI readings, add any OpenAI, Anthropic, Gemini, DeepSeek, OpenRouter, or local Ollama endpoint under **Settings → AI Models**, or connect `xuanyu-mcp` to Claude Code, Claude Desktop, Codex, or Antigravity.
</details>

<details>
<summary><strong>3. Why is Xuanyu licensed under AGPL-3.0-only?</strong></summary>

Xuanyu builds on **Swiss Ephemeris** and draws its upstream calculation parity and open-source lineage from **XingQue / Horosa**, both licensed under `AGPL-3.0-only`. Releasing Xuanyu under `AGPL-3.0-only` honors all upstream copyleft obligations.
</details>

<details>
<summary><strong>4. How are incremental client updates verified?</strong></summary>

Each release manifest and installer is signed offline with a Minisign (Ed25519) keypair while clients embed only the public key. Clients fetch a compact Zstandard `--patch-from` delta, reconstruct the installer locally, and verify both SHA-256 and Ed25519 signatures before installing.
</details>

<details>
<summary><strong>5. Why are the large history and celebrity SQLite files fetched separately from Git?</strong></summary>

Keeping ~146 MB of read-only SQLite datasets outside Git history keeps cloning fast. Run `node scripts/oss/fetch-offline-assets.mjs` after cloning to download and SHA-256 verify them automatically from the `assets-data` GitHub Release.
</details>

---

<a id="license-and-credits"></a>
## License, Upstream Credits & Disclaimer

Xuanyu is released under the **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)**. Complete third-party component and dataset notices are documented in [`LICENSE`](LICENSE) and [`OPEN_SOURCE_NOTICES.md`](OPEN_SOURCE_NOTICES.md).

- **XingQue / Horosa** ([Horace-Maxwell/Horosa-Windows](https://github.com/Horace-Maxwell/Horosa-Windows), `AGPL-3.0-only`): Upstream reference for calculation parity, classical history architecture, and historical datasets. Deep gratitude to **Zheng Dage**, **Xunshuang-Herakleios**, **Horace-Maxwell**, and **kentang2017**.
- **Core Libraries, Fonts & Text Corpora**: [Swiss Ephemeris](https://www.astro.com/swisseph/) (`AGPL-3.0-only`), [LXGW WenKai Screen](https://github.com/lxgw/LxgwWenKai-Screen) (`OFL-1.1`), [Jigmo](https://kamichikoichi.github.io/jigmo/) (`CC0-1.0`), `d3-celestial` (`BSD-3-Clause`), `BSC5` (`MIT`), `OpenCC` (`Apache-2.0`), [Kanripo](https://www.kanripo.org/) &amp; [Chinese Wikisource](https://zh.wikisource.org/) (`CC BY-SA 4.0`), [Wikimedia Commons](https://commons.wikimedia.org/) (Public Domain), and [Astro-Databank](https://www.astro.com/astro-databank) (non-commercial academic research).
- **Disclaimer**: Astronomical calculations, traditional charts, classical texts, statistical tools, and AI commentary are provided strictly for cultural study, historical scholarship, and personal reflection — never as medical, psychological, legal, financial, or life-decision advice. Full legal and privacy documentation is available in [`docs/legal/README.md`](docs/legal/README.md).
