# 黄道星释窄栏基点选项（2026-11-02）

安装版 3.13 在基点组实际宽度小于 160px 时，让单选标签随内容换行并增加行高。本端原先始终使用 28px 不换行的选项：在 1024px 桌面视口，参考端基点组宽约 142px，23 个选项均为 53px 高，而本端为 28px。修改前的比较记录 `G:/CodexTemp/horosa-zr-point-layout-v313/red/point-layout-report.json` 包含 46 个差异（1024px 和手动设为 159px 的两组各 23 个）。

桌面基点组现以容器宽度触发窄栏样式，按参考端的字体、字间距、内边距和换行方式显示；160px 及以上沿用原有样式。样式仅用于桌面布局，手机仍使用原来的布局。

以 1990-01-01 12:00、东八区、30°N 120°E 的本命，对照安装版构建 `7d09acb4`：

- 在 1024、1080、1100、1120、1132、1200、1440、1600、1920px 视口，以及手动设置基点组为 130、135、140、145、150、155、157、158、159、160、161px 时，逐项比较 23 个基点的行位置、高度和换行；窄栏还比较实际文字片段的坐标。行位置与高度容差为 2px，文字坐标容差为 3px，20 组均通过。最大差异分别为 0.75px、1px 和 2.75px。
- 在 159px 基点组中，浏览器分别点击两端白羊标签的第二行，并确认单选项被选中。对照结果与 1024px 页面截图记录在 `G:/CodexTemp/horosa-zr-point-layout-v313/final-dev/`；截图中其他区域可能仍在加载，比较范围是基点选项。
- 本端在 320、390、768px 浏览器视口重跑树、选项、滚动宽度和触摸检查，通过；记录 `G:/CodexTemp/horosa-zr-point-layout-v313/mobile-final-dev/browser-sample.json`。

从 `1f258b6b` 将暂存的单独样式修改及对照脚本导出到隔离工作树，相关四个测试文件的 59 项测试全部通过，Vite 生产构建通过（使用 esbuild 临时文件回退，并提示大资源包）。构建产物再次通过上述 20 组桌面对照及白羊标签点击，最大偏差仍为行位置 0.75px、行高 1px、文字坐标 2.75px；320、390、768px 的浏览器树和触摸检查也通过。记录 `G:/CodexTemp/horosa-zr-point-layout-v313/production/` 和 `G:/CodexTemp/horosa-zr-point-layout-v313/mobile-production/`。

```powershell
$env:HOROSA_ZR_REF_WEB='http://127.0.0.1:8004'
$env:HOROSA_ZR_WEB='http://127.0.0.1:5330'
$env:HOROSA_ZR_POINT_OUT='G:/CodexTemp/horosa-zr-point-layout-v313/final-dev'
node scripts/audit/direction-zr-point-layout-v313.mjs
```

运行前需启动安装版参考页面、参考服务及本端网页和原生服务。上述结果限于这张命盘、列出的视口和基点选项，不证明所有盘面细节、真实手机或整个星运模块已对齐。
