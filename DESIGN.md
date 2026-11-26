---
version: alpha
name: Horosa Mobile
description: 以星阙工作台为布局参考、以观象为视觉基调的宣纸与墨夜排盘界面。
colors:
  paper-canvas: "#F1E8DA"
  paper-canvas-deep: "#E0D3BF"
  paper-surface: "#FBF8F1"
  paper-raised: "#FFFCF6"
  paper-border: "#CDBB9D"
  paper-border-strong: "#9A8157"
  paper-text: "#172A26"
  paper-text-secondary: "#3F5149"
  paper-text-muted: "#4D5B53"
  primary: "#175B4D"
  primary-fill: "#12463D"
  primary-soft: "#D2E0D6"
  paper-hero: "#0D3029"
  paper-foil: "#DEC28A"
  seal: "#9A3A2F"
  paper-gold: "#74501E"
  paper-success: "#2B5F43"
  paper-warning: "#764A1C"
  paper-danger: "#963A2F"
  ink-canvas: "#050607"
  ink-canvas-deep: "#030405"
  ink-surface: "#090B0E"
  ink-raised: "#0D1014"
  ink-text: "#EFE4D2"
  ink-text-secondary: "#D6C7B0"
  ink-text-muted: "#928B82"
  ink-accent: "#E7BD75"
  ink-accent-fill: "#D8AD63"
  on-primary: "#FFF8EB"
  ink-gold: "#E7BD75"
  ink-success: "#7FB79A"
  ink-warning: "#D0A85C"
  ink-danger: "#D97757"
typography:
  headline:
    fontFamily: "Songti SC, Noto Serif SC, Source Han Serif SC, STSong, SimSun, Georgia, serif"
    fontSize: "44px"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "0.04em"
  title:
    fontFamily: "Songti SC, Noto Serif SC, Source Han Serif SC, STSong, SimSun, Georgia, serif"
    fontSize: "20px"
    fontWeight: 500
    lineHeight: 1.3
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, PingFang SC, Hiragino Sans GB, Noto Sans SC, Microsoft YaHei, Segoe UI, sans-serif"
    fontSize: "15px"
    lineHeight: 1.65
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, PingFang SC, Hiragino Sans GB, Noto Sans SC, Microsoft YaHei, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 600
  mono:
    fontFamily: "ui-monospace, SFMono-Regular, SF Mono, Menlo, Consolas, monospace"
rounded:
  sm: "6px"
  md: "8px"
  lg: "14px"
  xl: "20px"
  full: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "8": "32px"
  "10": "40px"
  "14": "56px"
components:
  button-primary:
    backgroundColor: "{colors.primary-fill}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
    height: "40px"
  button-secondary:
    backgroundColor: "{colors.paper-surface}"
    textColor: "{colors.paper-text}"
    rounded: "{rounded.md}"
    height: "40px"
  card:
    backgroundColor: "{colors.paper-surface}"
    textColor: "{colors.paper-text}"
    rounded: "{rounded.lg}"
    padding: "{spacing.5}"
    border: "1px solid {colors.paper-border}"
  field:
    backgroundColor: "{colors.paper-canvas-deep}"
    textColor: "{colors.paper-text}"
    rounded: "{rounded.md}"
    height: "42px"
  seal:
    backgroundColor: "{colors.seal}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.sm}"
    size: "34px"
  hero:
    backgroundColor: "{colors.paper-hero}"
    textColor: "#FFF8E8"
    rounded: "{rounded.lg}"
---

# Design System: Horosa Mobile

## Overview

**设计方向：清晰的纸上工作台。** 排盘是长时间、信息密集的操作：保留星阙参考端的分栏、技法导航和关键选项位置，视觉基调对齐「观象 · 东方术数工作台」—— 宣纸底、玄青主色、朱砂点睛，用细线与留白建立 Horosa 自身的辨识度。盘面、结果和设置优先；东方质感来自文字、比例与克制的细节。

本文件是项目级设计参考；前端补充约束见 [web/DESIGN.md](web/DESIGN.md)，产品背景见 [web/PRODUCT.md](web/PRODUCT.md)。它描述目标和已存在的设计令牌，并不表示所有页面都已完成对齐。通用语义色以 `shared/design/tokens.ts` 为源，Web 其他样式变量和主题切换见 `web/src/styles/v2/tokens.css` 与 `web/src/shell/appearance.ts`；`.impeccable/design.json` 中的渐阶仅用于预览，不是新增应用色值。

## Colors

宣纸用暖纸色（`#F2EDE3`）、象牙白卡面（`#FCF9F3`）和浅色浮层（`#FFFEFA`）分开画布、内容和弹出层。主要操作用玄青底（`#214D43`）配浅色字，选中项用浅青底（`#D7E5DB`）。朱砂（`#9B3E2E`）标出印章和章节，浅金衬出卷首和玻璃边缘。墨夜以近黑底（`#050607`）、米白文字（`#EFE4D2`）与暖金（`#E7BD75`）形成层次，暖金用于主要操作、选中与焦点。成功、警告和错误沿用各自的语义色，并配合文字或图标表达状态。

组件使用 `--xy-*` 语义变量，shadcn 语义色通过 `web/src/styles/tailwind.css` 映射到同一套变量。前言中的组件色值以宣纸主题为样本，实际组件须跟随当前主题。亮色的“素白”是运行时可选色调，不应被文档中的宣纸样本覆盖。星体、五行和盘面符号使用其业务语义色，不为了装饰统一染色。


参考端夜色的普通工作台角色为：底面 `#050607`、面板 `#090B0E`、抬升面 `#0D1014`、强调 `#E7BD75`、正文 `#EFE4D2`、次要正文 `#D6C7B0`、提示 `#928B82`。兼容的 `--horosa-*` 与 `--xq-*` 普通颜色以 `shared/design/theme-aliases.json` 为单一清单，首帧 CSS 与运行时都引用 `--xy-*`；局部面板不得再覆盖成独立的旧色。色调切换继续沿引用生效。图表、语义徽章和深底 hero 保留各自前景与背景的配对。

## Typography

界面正文与控件使用系统无衬线字体，保证中文、数字和密集表格可读；标题使用现有中文衬线字体，一级标题随视口在 28px 至 44px 间缩放。经纬度、时间、度分秒和表格数值优先保持对齐。盘面专用占星符号继续使用项目已有字体或图形资源，不能用视觉相似的字符替代其含义。

## Layout

桌面工作台按参考页面保留设置、盘面、信息或技法导航的层次，允许内容根据模块需要分栏；不要为了统一模板改变操作顺序。移动端调整为可读的纵向顺序或明确的局部滚动，保留全部关键设置和结果，考虑安全区与底部导航。触控目标按项目的 `--xy-touch`（44px）设计。

一级根页面为五栏 `观象 | 万象 | ✦ 问策 | 历典 | 我的`，二级沉浸页（`#chart/*`、`#planetarium`）隐藏根底栏并由沉浸顶栏接管；两档场域由 `data-surface-mood="seasonal|studio"` 区分，根页面保留节气宣彩渐晕，排盘台与天文馆回到纯净画布。`<1024px` 下每页只允许一条顶部条。

间距、页面边距与断点沿用现有令牌；排盘网格和长表格可使用更紧凑的领域布局，但不可遮挡文字或造成整个页面的意外横向溢出。

## Elevation & Depth

主要通过底面、表面和细边框区分层级；卡片采用 Solid Glass 的边缘高光与克制投影，弹窗可使用更高的现有层次。卡片和内容保持不透明、清晰，不添加背景模糊或炫光；卡片保留 1px 实线边框与原布局，嵌套卡片只保留边缘。万象的节气卷首以两枚同心描边圆点缀，宣纸用深玉青，素白用冰川灰，墨夜用暖黑。动效只用于解释状态变化，遵守减少动态效果的系统偏好。

## Shapes

按钮、输入与常规面板沿用现有圆角和细边框。观象式三处标志性形态：印章（34px 方章、内描边双阴影）、章节标题前的 15px 短横、底部导航选中项的 4px 圆点；宣纸使用朱砂，墨夜使用暖金。盘面网格、轮盘、线条和符号服从图表语义与参考端结构，不把所有内容改成装饰性卡片。

## Components

- **控件：** 优先复用 `web/src/components/ui/` 中的 shadcn/Base UI 组件；按钮直接使用共享 `Button`，已移除按钮兼容包装；其余既有控件按需从 `web/src/components/xq-ui/` 迁移。按钮和 Tab 使用圆润轮廓、克制的边缘高光与清晰的选中和按下状态。主操作保留主题强调色，输入和内容表面保持可读。单选下拉共用主题样式，NativeSelect 保留真实表单字段并在支持的浏览器里定制原生菜单。按钮、输入、选择器和对话框须保留标签、禁用、错误、可见焦点及键盘行为。节气刻线只保留在时令卷首与历典的器物骨架（`--xy-term-*`、`.xy-song-frame`）里，不作为按钮或 Tab 的常规装饰。
- **材质**沿用 Solid Glass 的上游样式及 MIT 许可。项目通过 `web/src/styles/v2/solid-glass-adapter.css` 适配边缘和阴影，并沿用当前主题色。共享 Card 默认使用 `solid-glass`，嵌套内容保留内缘。导航栏与覆盖动态画布的少量工具条或读数可用轻微模糊。图表主体、字段和弹窗内容使用清晰的实底。减少透明度、高对比度或强制颜色时使用不透明表面。
- **导航：** 清楚标示当前模块与子技法，保持状态和返回路径。长名称可截断，但应在可用位置保留完整名称。
- **全局材质覆盖：** 共享表单、分段选择、滑块与滚轮、列表和表格外框、空态与骨架屏、通知、导航、设置面板及业务弹层统一接入 Solid Glass。边缘、控件、卡片和浮层分级管理；定位容器、遮罩与盘面图形保持原结构，数值输入只处理外框，嵌套内容不叠加抬升。高对比度、减少透明度和强制颜色使用统一降级。
- **盘面与结果：** 优先显示真实计算和真实存档状态；加载、空结果和错误应明确，不以演示数据替代实际结果。
- **弹层：** 控制焦点和返回焦点；嵌套菜单在弹层中仍须可见、可点选，并能逐层用 Escape 关闭。

## Do's and Don'ts

### Do

- 对照星阙参考端核查每个模块的布局、名称和选项，再做适配。
- 复用主题变量、既有组件和真实业务数据；在宣纸、墨夜与窄屏下验证。
- 为长文本、加载、空状态、错误和键盘操作保留清楚的反馈。

### Don't

- 不在卡片、盘面和正文叠加背景模糊或无业务意义的装饰。
- 不套用外部品牌的标识、专有字体、配色或营销页结构来替代本项目的工作台设计。
- 不因视觉改造而改变计算、存档、状态恢复或输入语义。

本文件采用 [awesome-design-md](https://github.com/VoltAgent/awesome-design-md) 的项目根目录 `DESIGN.md` 用法，并参考其文档组织方式；上游 Claude 示例和 MIT 许可留存在 [docs/design-references/awesome-design-md](docs/design-references/awesome-design-md/)。该示例仅供查阅，本文件和用户的当前要求才用于本项目设计。

2026-11-16 的共享化实施保留本设计方向。通用字段、信息卡、键值、反馈、普通表格、浮层定位和响应式机制按 [UI 共享层契约](docs/architecture/ui-sharing.md) 归属；颜色以 shared tokens 为源，尺寸/层级与断点另有受控清单。领域保留计算、状态、来源与几何，存量候选有迁移基线，不把基线视为全站迁移完成。
