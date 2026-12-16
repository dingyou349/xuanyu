<div align="center">
  <img src="web/public/icon-192.png" alt="Xuanyu Logo" width="92" />
  <h1>Xuanyu · 玄语</h1>
  <p><strong>A local-first, cross-platform workspace for astronomical charts, 29 traditional calculation systems, classical texts, and AI synthesis.</strong></p>
  <p>
    <a href="README.md">简体中文</a> · <strong>English</strong>
  </p>
  <p>
    <a href="https://xuanyu.app/app/">Live Demo</a> ·
    <a href="#one-command-self-hosting-docker">Self-Host with Docker</a> ·
    <a href="#local-development">Local Development</a> ·
    <a href="CONTRIBUTING.md">Contributing</a> ·
    <a href="OPEN_SOURCE_NOTICES.md">Open-Source Notices</a>
  </p>
</div>

---

## Highlights

Xuanyu brings together **29 Western and East Asian calculation systems (66 specialized views)**, **186 offline classical texts**, a **real-time armillary dial & 3D planetarium**, and **AI synthesis** inside a calm, distraction-free reading studio — built **Local-First** and licensed under **`AGPL-3.0-only`**:

- **Quiet Paper Reading System**: Defaults to warm **Xuan Paper (宣纸)** with instant switching across **Xuan Paper / Snow White / Pine-Soot Ink (松墨)**, powered by self-hosted `LXGW WenKai Screen` editorial typography. Plain-language summaries appear first while full technical charts unfold on demand.
- **Native-Grade Mobile UX (Benchmarked to Claude & ChatGPT Mobile)**:
  - **Zero bottom tab bar**: Minimal 3-slot top chrome + edge-swipeable unified left navigation drawer (search, spaces, time-grouped recent chats, birth profile, and theme switcher);
  - **Single-capsule `+` floating composer** with `field-sizing: content` auto-grow, `16px` iOS anti-zoom protection, and zero-jump virtual keyboard docking;
  - **Draggable Artifact Bottom Sheet**: Inline computed chart cards and a top-right chart pill expand smoothly from half-sheet plain overview to full-height technical chart without hijacking horizontal gestures;
  - **Full-Screen Voice Conversation Mode**: Breathing celestial orb with hands-free dictation, live captions toggle, auto read-aloud, and tap-to-interrupt.
- **100% Offline Core + Bring Your Own Model (BYOK)**:
  - All ephemeris and chart calculations run locally via a **Rust + Swiss Ephemeris WebAssembly Worker**, storing profiles locally in IndexedDB with zero telemetry or tracking.
  - Connect any **OpenAI / Anthropic / Gemini / DeepSeek / OpenRouter / local Ollama** compatible endpoint directly from settings, or explore charts in zero-model local calculation preview mode.

### Screenshots

<table>
  <tr>
    <td width="50%" align="center">
      <a href="docs/assets/readme/xuan-home.png"><img src="docs/assets/readme/xuan-home.png" alt="Desktop Xuan Paper" /></a><br />
      <sub><strong>Desktop · Xuan Paper (Default)</strong> — Collapsible quiet sidebar & centered reading canvas</sub>
    </td>
    <td width="50%" align="center">
      <a href="docs/assets/readme/songmo-home.png"><img src="docs/assets/readme/songmo-home.png" alt="Desktop Pine-Soot Ink" /></a><br />
      <sub><strong>Desktop · Pine-Soot Ink</strong> — Warm obsidian night reading mode</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="33%" align="center">
      <a href="docs/assets/readme/mobile-xuan-home.png"><img src="docs/assets/readme/mobile-xuan-home.png" alt="Mobile Xuan Paper Home" /></a><br />
      <sub><strong>Mobile · Opening View</strong><br />3-slot chrome & single-capsule composer</sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/assets/readme/mobile-songmo-drawer.png"><img src="docs/assets/readme/mobile-songmo-drawer.png" alt="Mobile Navigation Drawer" /></a><br />
      <sub><strong>Mobile · Slide-Out Drawer</strong><br />Search, spaces, recent chats & themes</sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/assets/readme/mobile-songmo-voice.png"><img src="docs/assets/readme/mobile-songmo-voice.png" alt="Mobile Voice Orb Mode" /></a><br />
      <sub><strong>Mobile · Voice Orb Mode</strong><br />Hands-free voice Q&A with captions</sub>
    </td>
  </tr>
</table>

---

## One-Command Self-Hosting (Docker)

No external database or cloud backend is required. Spin up the complete offline WebAssembly workspace with one command:

```bash
git clone https://github.com/dingyou349/xuanyu.git
cd xuanyu
docker compose up --build -d
```

Then open:
- **App Workspace**: `http://localhost:8080/app/`
- **Landing Site**: `http://localhost:8080/`

Customize the exposed port with `XUANYU_PORT=3000 docker compose up --build -d`.

---

## Local Development

### Prerequisites
- **Node.js**: see [`.nvmrc`](.nvmrc)
- **pnpm**: run `corepack enable` to match `packageManager` in `package.json`
- **Rust** *(optional — only needed for editing `rust/` crates or building Tauri desktop/mobile apps)*

```bash
# Install dependencies
pnpm install

# Start Web dev server (http://localhost:5173)
pnpm dev:web

# Start static site dev server
pnpm dev:site

# Start Tauri 2 desktop app (requires Rust)
pnpm tauri:dev

# Run verification checks & production builds
pnpm typecheck
pnpm lint:css
node scripts/audit/gen-tokens.mjs --check
pnpm build && pnpm build:site
```

---

## Architecture Overview

| Layer | Stack | Directory |
| --- | --- | --- |
| Design Tokens | TypeScript, CSS Variables, Tailwind CSS v4 | `shared/` — Single source of truth synced to `web/` & `site/` |
| Web / PWA / Tauri Client | React 19, TypeScript, Vite 8, Base UI, Tauri 2 | `web/` — Unified desktop/mobile shell, 29 techniques, AI hub, voice mode |
| Static Brand Site | React, Vite SSR | `site/` — Pre-rendered landing and documentation pages |
| Calculation Core | Rust (24 workspace crates), Swiss Ephemeris, WASM | `rust/` — Ephemeris & traditional algorithms compiled to WebAssembly and native |

---

## License & Upstream Attribution

Xuanyu is released under the **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)**. See [`LICENSE`](LICENSE) and [`OPEN_SOURCE_NOTICES.md`](OPEN_SOURCE_NOTICES.md) for complete third-party notices.

- **XingQue / Horosa** ([Horace-Maxwell/Horosa-Windows](https://github.com/Horace-Maxwell/Horosa-Windows), `AGPL-3.0-only`): Upstream reference for calculation parity, classical history, and historical chart datasets. Deep gratitude to **Zheng Dage**, **Xunshuang-Herakleios**, **Horace-Maxwell**, and **kentang2017**.
- **Core Libraries & Fonts**: [Swiss Ephemeris](https://www.astro.com/swisseph/) (`AGPL-3.0-only`), [LXGW WenKai](https://github.com/lxgw/LxgwWenKai) (`OFL-1.1`), [Jigmo](https://kamichikoichi.github.io/jigmo/) (`CC0-1.0`), `d3-celestial` (`BSD-3-Clause`), `BSC5` (`MIT`), and `OpenCC` (`Apache-2.0`).
- **Disclaimer**: Calculations and AI commentary are provided strictly for cultural research, historical reference, and personal reflection — not medical, psychological, legal, or financial advice.
