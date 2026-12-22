/**
 * Web 全局样式入口。逐文件导入让 Vite 跟踪各个样式文件的热更新。
 * 导入顺序决定现有选择器的层叠顺序。tailwind.css 负责工具类与主题映射。
 *
 * 性能优化：霞鹜文楷、Noto Sans SC、JetBrains Mono 改由 startApplication 在首帧后通过
 * `./styles/asyncFonts` 异步非阻塞加载；Noto Serif SC 仅在典籍与海报导出时通过 `./styles/serifFont` 按需加载。
 */
import "./tailwind.css";
import "../../../shared/design/motion-tokens.css";

import "./base/fonts.css";
import "./base/variables.css";
import "./base/transitions.css";
import "./base/native-controls.css";

import "./v2/tokens.css";
import "./v2/accent-tokens.css";
import "./v2/cosmetic-tokens.css";
import "./v2/wuxing-tokens.css";
import "./v2/domain-palette-tokens.css";
import "./v2/ui-contract.css";
import "./v2/base.css";

/* 兼容过渡样式置于现代共享壳层与组件之前，同处 @layer components 内按源码顺序自然让位。 */
import "./v2/pages.css";
import "./v2/legacy-panel.css";
import "./v2/legacy-controls-compat.css";

import "./horology/observatory-system.css";
import "./v2/components.css";
import "./v2/shell.css";

/* Domain layout and chart geometry stylesheets are co-loaded by their lazy studio/page chunks
 * (Astro, BaZi, ZiWei, QiZheng, Vedic, Direction, Metaphysics, AI, XuanShi, Astrodata, Profile, Result). */

/* Shared material comes last so it can refine both v2 and retained surfaces. */
import "./v2/glass.css";
import "./v2/ios27-glass.css";
import "./v2/technique-navigation.css";
import "./v2/tabs.css";
import "./v2/data-tables.css";
import "./v2/help-prose.css";
import "./v2/content.css";
import "./modules/studio-shared.css";
import "./v2/dropdown.css";
import "./v2/motion.css";
import "./v2/ios27-motion.css";
import "./v2/ios27-overlays.css";
import "./v2/ios27-technique-modals.css";
import "./v2/ios27-workbench.css";
import "./v2/ios27-workbench-spaces.css";
import "./v2/ios27-foldables-shell.css";
import "./v2/ios27-foldables-spaces.css";
import "./v2/ios27-scroll-edge.css";
import "./v2/ios27-viewport-polish.css";
import "./v2/mobile-native.css";
import "./v2/english-layout.css";
