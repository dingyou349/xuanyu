# 黄道星释十二星座 AI 选择对照（2026-11-02）

对照安装版 3.13 构建 `7d09acb4`，本命固定为 1990-01-01 12:00、东八区、30°N 120°E，当前时间固定为 2026-10-29。逐一选择十二个星座作为起点，以浏览器在两端实际切换输出模式和下拉选项，逐次比较完整的 AI 快照文本。下表列出三个输出模式的选择数；每个单元格的实际次数与参考树预期次数相同，无遗漏、额外项或重复。

| 起点 | L1 内 L2 | L2 内 L3 | L3 内 L4 |
| --- | ---: | ---: | ---: |
| 白羊 | 6 | 76 | 921 |
| 金牛 | 7 | 81 | 992 |
| 双子 | 6 | 75 | 923 |
| 巨蟹 | 7 | 88 | 1085 |
| 狮子 | 7 | 93 | 1125 |
| 处女 | 6 | 80 | 962 |
| 天秤 | 6 | 75 | 892 |
| 天蝎 | 6 | 80 | 950 |
| 射手 | 6 | 76 | 890 |
| 摩羯 | 6 | 82 | 957 |
| 水瓶 | 6 | 80 | 945 |
| 双鱼 | 7 | 86 | 1025 |
| 合计 | 76 | 972 | 11667 |

覆盖检查从参考服务 `/predict/zr` 获取对应星座的完整树，核对所有层级索引，并要求完成后的 `browser-ai.json` 与逐项 `ai-progress.json` 一致。删除浏览器报告中一条选择后，检查按预期拒绝该报告；旧的福点报告也能通过检查。各星座的报告位于 `G:/CodexTemp/horosa-zr-all-signs-v313/<sign>/`，双子使用 `Gemini-production` 目录。双子在从提交内容独立构建的生产网页上完成，其余星座在工作区生产网页上完成。

独立生产网页另复核全部 23 个基点的树和 AI 默认输出、福点树四级展开与高亮、四种 AI 输出模式，以及 320、390、768 像素浏览器视口下的树和触摸交互，记录在 `G:/CodexTemp/horosa-zr-geometry-v313/full-points-production/browser-report.json`。

示例重跑命令（需先启动同一安装版参考页面、参考服务、本端生产网页及原生服务）：

```powershell
$env:HOROSA_ZR_REF_WEB='http://127.0.0.1:8004'
$env:HOROSA_ZR_WEB='http://127.0.0.1:5323'
$env:HOROSA_ZR_OUT='G:/CodexTemp/horosa-zr-all-signs-v313/Gemini-production'
$env:ZR_AI_POINT='Gemini'
$env:ZR_SKIP_POINTS='1'
$env:ZR_EXHAUSTIVE_AI='1'
$env:ZR_ALL_AI='1'
node scripts/audit/direction-zr-v313-browser.mjs
node scripts/audit/direction-zr-coverage-v313.mjs
```

这组结果仅证明上述固定命盘、冻结时间和所列选项在浏览器中的对照；选择以 DOM 事件操作。它不证明其他命盘、真实手机、Tauri 壳、盘面所有图形细节或整个星运模块已对齐。
