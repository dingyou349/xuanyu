# 验证记录索引

这里保存可公开的有限验证摘要和审查记录。各记录描述运行时的版本、样本、结果及限制；
单项通过不代表整个功能或星运模块已完成。星运源码职责见
[星运目录说明](../../web/src/direction/README.md)，复现脚本见
[审计工具说明](../../scripts/audit/README.md)。

## 星运与黄道星释

- [推运双盘阅读空间](2026-11-02-direction-wheel-readability.md)：环带文字与密集标签避让、真实位置引线，以及桌面/模拟手机大图阅读验证。

- [界推运坐标与农历首算优化](2026-11-02-direction-latitude-and-lunar-reuse.md)：统一原生计算实际坐标，保留严格来源校验，并在单次历法请求内复用同年数据。

- [推运首次完整盘计算优化](2026-11-02-direction-first-open-performance.md)：省去未被占星响应使用的八字小运中间计算，并对照完整结果与首算原生耗时。

- [推运重复切换性能](2026-11-02-direction-technique-performance.md)：当前本命代次内的完整盘复用、桌面与模拟手机视口的有限前后计时及首算限制。

- [星运模块拆分记录](2026-10-27-astro-direction-module-split.md)：模块入口及当时的拆分范围。
- [星运对照汇总](2026-10-29-direction-full-parity.md)：各技法的阶段性记录和未覆盖范围。
- [星释 AI 选择覆盖](2026-11-02-zodiacal-release-coverage.md)：福点及已列出的浏览器、盘面检查。
- [十二星座 AI 选择对照](2026-11-02-zodiacal-release-all-signs.md)：固定命盘下十二个起点的选择覆盖。
- [运期树](2026-11-02-zodiacal-release-tree.md)与[树交互复核](2026-11-02-zodiacal-release-tree-interaction.md)：布局、选中、键盘与滚动。
- [星释切页会话](2026-11-02-zodiacal-release-session.md)：状态保留、换盘与快照回归，以及浏览器验证限制。
- [星运当前来源与界面](2026-11-02-direction-current-source.md)：本地离线范围、全局顶栏、档案与快照来源、AI 会话保留及有限运行记录；最终联合回归 68 文件 689 项、类型检查和环境适配后的构建结果。
- [整宫盘分区与高亮](2026-11-02-zodiacal-release-shapes.md)：图形和所列显示状态。
- [AI 输出选择区](2026-11-02-zodiacal-release-ai-select.md)、[桌面标题](2026-11-02-zodiacal-release-headings.md)、[窄栏基点选项](2026-11-02-zodiacal-release-narrow-points.md)、[基点单选控件](2026-11-02-zodiacal-release-radio-visual.md)：各自列出的界面范围。

以上记录主要对照指定安装版、固定命盘和浏览器视口；具体容差与未验证内容以各报告为准。
模拟触摸不能代替真实设备或桌面壳验证。

## 文件归属

- 可复现脚本和有限验证摘要保留在 Git；新生成的原始对拍数据、截图与量测报告放在根目录 `.artifacts/`。
- 历史记录可能引用 `.data/`、其他工作树或本机绝对路径；这些本地数据不保证随仓库提供，原记录应保留。
- `.artifacts/` 和 `artifacts/` 虽被忽略，仍有历史文件已被 Git 跟踪；`artifacts/` 还包含已有发布包及清单。忽略规则不会自动移除这些文件。
- `images/` 与 `audit-2026-10-05/` 中已有材料被验证记录引用，应与记录一起保留。
