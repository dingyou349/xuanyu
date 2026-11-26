# 黄道星释 AI 输出选择区（2026-11-02）

安装版 3.13 的 AI 输出选择区只在选择框内显示当前值，桌面四级模式中各选择框间距为 68px。本端在选择框下重复显示选中内容，导致后续控件逐级下移，选择框的文字、配色与边框亦不同。桌面样式现使用参考端字体、颜色、边框和间距；设置栏滚动时保持参考宽度。手机继续显示可换行的完整选中内容，选择框高度不少于 44px。

固定本命 1990-01-01 12:00、东八区、30°N 120°E，参考安装版构建 `7d09acb4`。脚本等待本端四级数据加载完成后，比较深浅两种主题、1024／1100／1200／1440／1920px、四种输出范围，共 40 组。逐个比较选择框数量、选中值、位置与尺寸、字体及前景／背景／边框；横向和尺寸容差为 2px，纵向为 3px，其余样式精确比较。修改前 40 组均有差异；开发页面修正后全部通过，最大坐标差 0.797px、宽度差 0.016px。

本端在 320／390／700px、深浅主题共 6 组下，选择 L1-2、L2-3、L3-4，核查完整选中内容、页面和标签不溢出、选择框高度及 AI 快照级联值；全部通过。上述检查使用 Chromium 模拟视口，不等于真实手机验证。结果记录在 `C:/Users/mi/.codex/worktrees/horosa-zr-ai-control-v313/font-final-dev/select-report.json`。一次中途运行因本地深层数据未就绪超时，脚本现先等待完整数据并在失败时报告页面状态。

隔离工作树中四个关联测试文件共 59 项通过，TypeScript 检查通过。对 20 组基点窄栏布局及换行标签点击重新比较，均通过。综合冒烟脚本原先使用旧版固定 28px 基点行高与居中盘面断言，现按已验证的窄栏 53px 换行及参考盘面上移 10px 修正；本端桌面、手机选择和十年大运检查通过。

最终隔离 Vite 生产构建通过，使用本机 esbuild 临时文件回退，仍提示大资源包。该产物重跑 40 组桌面及 6 组手机选择区对照、综合冒烟检查均通过；记录在 `C:/Users/mi/.codex/worktrees/horosa-zr-ai-control-v313/production-verified/` 和隔离工作树 `.artifacts/direction-zr-decennials-build/`。TypeScript 检查使用从主工作区逐份复制并校验哈希的四份 Git 忽略测试夹具。

将本次样式与主工作区既有未提交修改组合后，开发页面的 40 组桌面及 6 组手机检查再次通过，记录在 `C:/Users/mi/.codex/worktrees/horosa-zr-ai-control-v313/main-merged/`。

```powershell
$env:HOROSA_ZR_REF_WEB='http://127.0.0.1:8004'
$env:HOROSA_ZR_WEB='http://127.0.0.1:5335'
$env:HOROSA_ZR_SELECT_OUT='C:/Users/mi/.codex/worktrees/horosa-zr-ai-control-v313/font-final-dev'
node scripts/audit/direction-zr-select-visual-v313.mjs
```

需先启动参考页面、参考服务、本端网页及原生服务。以上仅覆盖固定命盘、列出的视口与选择区，不证明所有命盘或整个星运模块完成。
