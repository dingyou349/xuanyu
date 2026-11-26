# 黄道星释运期树交互复核（2026-11-02）

安装版 3.13 的树控件支持方向键导航，树行和展开按钮悬停时不使用页面通用按钮的阴影、位移或颜色。本端现支持上下循环移动、右键展开或进入子期、左键收起或回到父期，并沿用原生按钮的回车／空格选择；同时调整深浅主题的树行、展开按钮和滚动条样式，保留各层及 LB 的文字和背景颜色。

- 固定 1990-01-01 12:00、东八区、30N/120E 命盘，与安装版构建 `7d09acb4` 对照。生产页面在 1440px 下完成 69 步键盘操作，包括四层展开、上下循环、左右返回、回车／空格选中和星盘高亮，活动行、选中行、展开状态及高亮均一致。参考端在连续向下时有 20 步活动行移出可视区域；本端自动滚动跟随焦点，最大滚动量 634px，为保留的操作差异。脚本 `scripts/audit/direction-zr-tree-keyboard-v313.mjs`，记录 `C:/Users/mi/.codex/worktrees/horosa-zr-interaction-evidence/keyboard-production2/keyboard-report.json`。
- 参考端收起时保留动画中的子行约 200ms；对照脚本等待动画结束后比较最终状态。未等待时的一次生产检查出现 6 项临时行数／选中差异，动画计时记录在 `C:/Users/mi/.codex/worktrees/horosa-zr-interaction-evidence/collapse-timing/collapse-timing.json`。
- 深浅主题、1024／1440px 四组生产页面逐项检查树行、文字、展开按钮、选中、悬停、滚动条和真实鼠标滚轮，0 项失败；记录 `C:/Users/mi/.codex/worktrees/horosa-zr-interaction-evidence/visual-production/interaction-report.json`，脚本 `scripts/audit/direction-zr-tree-interaction-v313.mjs`。原有树布局脚本再次比较深浅主题及五个桌面宽度，并在 320／390／768px 测量布局及模拟触摸，共 10 组桌面和 3 组移动视口，0 项失败；记录 `C:/Users/mi/.codex/worktrees/horosa-zr-interaction-evidence/tree-production/tree-visual-report.json`。
- 相关四个前端测试文件共 60 项通过，TypeScript 检查和独立生产构建通过；构建使用现有 esbuild 标准输入回退，并保留动态导入和大资源包提示。

复现前需启动参考网页、参考服务及本端网页和原生服务，并通过 `HOROSA_ZR_REF_WEB`、`HOROSA_ZR_WEB` 及各脚本的输出环境变量指定地址。验证仅覆盖上述命盘和浏览器视口；模拟触摸不代表真实手机或 Tauri 桌面壳验证，也不代表整个星运模块完成。

主工作区叠加既有未提交改动后，重新运行键盘 69 步及深浅主题四组悬停／滚轮对照，均为 0 项失败；相关 4 个测试文件 60 项再次通过。结果分别位于 `C:/Users/mi/.codex/worktrees/horosa-zr-interaction-evidence/keyboard-main/keyboard-report.json`、`visual-main/interaction-report.json`。
