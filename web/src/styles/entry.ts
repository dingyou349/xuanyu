/**
 * Web 全局样式入口。逐文件导入让 Vite 跟踪各个样式文件的热更新。
 * 导入顺序决定现有选择器的层叠顺序。tailwind.css 负责工具类与主题映射。
 */
import "./tailwind.css";
import "../../../shared/design/motion-tokens.css";

import "./base/fonts.css";
import "./base/variables.css";
import "./base/transitions.css";
import "./base/native-controls.css";

import "./v2/tokens.css";
import "./v2/ui-contract.css";
import "./v2/base.css";
import "./v2/components.css";
import "./v2/shell.css";
import "./v2/pages.css";
import "./v2/legacy-panel.css";
import "./v2/legacy-bridge.css";

/* Domain layout and chart geometry; shared control appearance belongs to ui/. */
import "./modules/astro/wheel.css";
import "./modules/bazi/bazi.css";
import "./modules/metaphysics/metaphysics.css";
import "./modules/metaphysics/shusuan.css";
import "./modules/ai/ai.css";
import "./modules/direction/direction.css";
import "./modules/ziwei/ziwei.css";
import "./modules/result/result.css";
import "./modules/astro/settings-drawer.css";
import "./modules/qizheng/qizheng.css";
import "./modules/profile/profile.css";
import "./modules/result/cosmic-essence.css";
import "./modules/astro/studio-technique-rail.css";
import "./modules/astrodata/astrodata.css";
import "./modules/vedic/vedic.css";
import "./modules/xuanshi/xuanshi.css";

/* Legacy shared components still used by the panels. */
import "./components/pickers.css";
import "./components/modals.css";
import "./components/forms.css";
import "./components/buttons.css";
import "./components/cards.css";
import "./components/feedback.css";

/* Shared material comes last so it can refine both v2 and retained surfaces. */
import "./v2/glass.css";
import "./v2/technique-navigation.css";
import "./v2/tabs.css";
import "./v2/data-tables.css";
import "./v2/help-prose.css";
import "./v2/content.css";
/* Scoped adaptation of the installed Solid Glass material. */
import "./v2/solid-glass-adapter.css";
import "./v2/dropdown.css";
import "../components/workbench/workbench-settings.css";
import "./v2/motion.css";
