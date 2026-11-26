# 黄道星释桌面标题（2026-11-02）

安装版 3.13 的运期、基点与 AI 选择标题使用带两侧细线的 16px 标题，并随深浅主题变化颜色。本端为无分隔线的 14px 加粗文字，标题及后续区域位置存在偏差。桌面现按参考的字体、颜色、分隔线与间距呈现；手机标题保持原有样式。

固定本命 1990-01-01 12:00、东八区、30°N 120°E，参考安装版构建 `7d09acb4`。对深浅主题与 1024／1100／1200／1440／1920px 的三处标题共 10 组，比较标题与文字边界、字体、颜色及两侧线条。横向、尺寸及线宽长度容差 2px，纵向容差 3px，其余样式精确比较。修改前 10 组均失败，修改后的开发页面与隔离生产产物均通过；开发页面最大纵向差 1.297px、横向差 0.016px。

开发页面重跑 20 组基点窄栏布局与换行标签点击、40 组 AI 选择区及 6 组手机选择区检查，均通过；四个相关测试文件 59 项通过。Vite 生产构建通过，使用本机 esbuild 临时文件回退，提示大资源包；构建产物的 10 组标题、40 组 AI 选择区、6 组手机选择区及星释／十年大运冒烟检查均通过。结果记录在 `C:/Users/mi/.codex/worktrees/horosa-zr-header-v313/` 的 `green`、`point-after`、`select-after`、`production` 和 `production-select`。

与主工作区既有未提交内容组合后，开发页面 10 组标题比较再次通过，记录在同目录的 `main-merged`。

```powershell
$env:HOROSA_ZR_REF_WEB='http://127.0.0.1:8004'
$env:HOROSA_ZR_WEB='http://127.0.0.1:5339'
$env:HOROSA_ZR_HEADER_OUT='C:/Users/mi/.codex/worktrees/horosa-zr-header-v313/green'
node scripts/audit/direction-zr-header-visual-v313.mjs
```

需先启动参考页面、参考服务、本端网页与原生服务。比较仅覆盖该命盘和列出的视口，不证明真实手机或整个星运模块已对齐。
