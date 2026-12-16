# 玄语苹果液态动效与物理交互规范（Apple Liquid Motion Spec）

> 唯一代码真值源：[shared/design/motion.ts](../../shared/design/motion.ts) 与 [shared/design/motion-tokens.css](../../shared/design/motion-tokens.css)。  
> 方法论原则：**给参考 → 把感觉写成数字 → 说清楚不要什么 → 先抓关键帧自检 → 短反馈迭代**。

---

## 1. 精确物理弹簧参数（$m = 1,\ k = \omega^2,\ c = 2\zeta\omega$）

| 常量名 | 频率 $\omega$ | 阻尼比 $\zeta$ | `motion/react` 刚度 / 阻尼 | 用途与体感 |
| :--- | :---: | :---: | :---: | :--- |
| `PRESS_SPRING` | `16` | `0.60` | `stiffness: 256, damping: 19.2` | 按钮按压回弹、开关翻动落地、确认态融合、滑块透镜松手收拢 |
| `LIQUID_X_SPRING` | `17` | `0.42` | `stiffness: 289, damping: 14.28` | 横向快频响应；与 Y 轴错拍制造真实液体微晃感 |
| `LIQUID_Y_SPRING` | `12` | `0.34` | `stiffness: 144, damping: 8.16` | 纵向缓频轻阻尼；避免同频缩放带来的硬橡皮感 |
| `TAB_SLIDE_SPRING` | `18` | `0.72` | `stiffness: 324, damping: 25.92` | 分段选项卡滑块横移：利落到位、零边缘重影 |

> 严禁在组件中手写未经登记的 `stiffness/damping` 魔数；所有 `m.*` 组件统一包裹在 `<LazyMotion features={domAnimation}>` + `<MotionConfig reducedMotion="user">` 下，系统开启「减弱动态效果」时自动归零。

---

## 2. 几何标尺与防粘连红线

- **控件高度三档**（`shared/design/motion.ts` → `CONTROL_HEIGHTS`）：
  - `--xy-control-h-sm: 32px` — 排盘工具栏紧凑按钮、紧凑分段器与筛选片
  - `--xy-control-h-md: 40px` — 常规主操作按钮、表单输入与 `<SearchField />` 搜索胶囊
  - `--xy-control-h-lg: 48px` — 移动端触控主行动胶囊与关键大按钮（`size="xl"`）
- **最小控件间距红线**：相邻玻璃/胶囊按钮之间至少保留 **`8px`**（`--xy-control-gap-min: 8px`），严禁出现 `< 6px` 的视觉粘连拥挤。
- **三套品牌色系定位**：
  - **松墨（Ink）**：`#070808` 暗房底 + `#F5F5F7` 高反差素银主按钮（17.9:1）+ 香槟金细强调。
  - **宣纸（Paper）**：`#F7F4EC` 宣纸底 + `#083D33` 温润玄青主色 + `#A03022` 朱砂印泥。
  - **素白（Snow）**：`#F5F5F7` 画廊底 + `#FFFFFF` 纯白浮层与 `#EFEFF4` 浅灰凹槽交替留白 + `#1D1D1F` 深墨黑主按钮（16.6:1）+ `#0B5245` 青黛焦点。

---

## 3. 一组件一动词（6 大核心原语契约）

| 组件 | 唯一核心动词 | 物理表现 |
| :--- | :--- | :--- |
| `Button` | **按下去** | 桌面精细指针悬停触发极克制 X/Y 异频液态微晃（`scaleX: 1.016 / scaleY: 0.992`），按压走 `PRESS_SPRING`（`scaleX: 0.972 / scaleY: 0.958`） |
| `SegmentedControl` | **滑过去** | `LiquidTabIndicator` 使用 `TAB_SLIDE_SPRING` 驱动任意宽度/等宽切换，保证唯一视觉选中态、零边缘重影 |
| `Switch` | **翻过去** | 拨钮按压时水平液态拉伸（`scaleX: 1.18, scaleY: 0.94`），松手沿 `PRESS_SPRING` 翻滚落地 |
| `Slider` | **放大成透镜** | 按住/拖动时手柄展开为清透光学透镜胶囊（`scaleX: 1.42, scaleY: 1.24`，半透明折射底层进度轨），松手弹性收拢 |
| `SearchField` | **捏出清除按钮** | 输入非空时从胶囊右侧隔开 `8px` 弹簧捏出独立圆形 `×` 清除钮，清空后丝滑融回搜索框 |
| `ActionFeedbackButton` | **融回去** | 触发复制/保存后在固定宽幅内平滑融合为 `✓ 已复制 / ✓ 已保存`，延时自动以 `PRESS_SPRING` 融回默认态 |

---

## 4. 减法清单（「不要什么」负面红线）

交付任何新 UI 组件或动效前，必须逐条核销以下禁止项：
1. **不要**霓虹蓝/紫/绿环境光晕与暗底顶部弥散色斑；
2. **不要**装饰性背景网格线、四角十字准星与 `repeating-linear-gradient` 斜条纹光箔；
3. **不要**角落伪专业等宽技术读数、无意义英文 eyebrow 或伪编号徽章；
4. **不要**同一控件叠加两套互相打架的缩放/边框动画（避免边缘重影与伪双选高亮）；
5. **不要**未经关键帧截图肉眼核验就直接交付复杂动效。

---

## 5. 关键帧自动截帧自检流程

运行 `pnpm audit:motion`（[scripts/audit/motion-keyframe-audit.mjs](../../scripts/audit/motion-keyframe-audit.mjs)），在松墨 / 宣纸 / 素白三主题下自动采集 6 大核心原语关键动作帧截图并输出 `.artifacts/motion-audit/report.json`，逐帧核验边缘清晰度、间距 `≥ 8px`、滑块放大透镜与搜索框捏出态后再定稿。
