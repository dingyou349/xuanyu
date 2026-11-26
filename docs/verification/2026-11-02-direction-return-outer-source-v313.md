# 返照和流年双盘的内外圈星位（2026-11-02）

- 太阳返照、月亮返照、第二次月返照及流年法的对比盘：推运盘在内圈时使用完整 `dirChart`，在外圈时使用同次响应的 `chart` 星位；手机位置清单随内外圈一起切换。响应缺少外圈星位时继续回退到完整盘。切换数据后关闭旧星体解释，避免沿用过期说明。
- 新增回归在隔离基线上先复现四个入口的盘面及手机清单取错外圈星位，修复后四项和太阳返照外圈缺失时的回退均通过。隔离候选和主工作区分别运行六个相关前端测试文件，各 137 项通过；两处 TypeScript 检查均通过。
- 固定 1990-01-01 12:00、东八区、30N/120E、分宫制 1，将隔离生产页面与安装版 3.13 网页构建 `7d09acb4` 比较太阳返照、月亮第一次和第二次返照及流年对比盘：两种内外圈顺序各测六种显示设置，共 48 个状态。比较星座、宫头、星体文字及相位符号的位置和样式，0 项失败，最大位置差约 0.000101 像素；参考图按本端绘图区大小缩放，流年时刻先同步到同一秒。脚本 `scripts/audit/direction-return-double-wheel-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/return-outer-candidate-20261102-desktop/report.json`。
- 320／390 像素 Chromium 触摸模拟核对上述四个视图的两个圈序，共 16 个状态，盘面与手机清单均使用对应的实际原生服务响应，切换不产生额外请求。太阳返照样本内圈上升为 7°13′，外圈为 7°14′；检查控件尺寸和页面范围。脚本 `scripts/audit/direction-return-double-mobile-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/return-outer-candidate-20261102-mobile/report.json`；圈序下拉选择由 DOM 事件模拟。
- 隔离生产构建通过，使用 esbuild 临时文件受拒时的标准输入回退，并提示大型资源包，日志 `G:/CodexTemp/horosa-progressions-verify/return-outer-candidate-20261102-build.log`。以上仅覆盖所列命盘、设置及浏览器视口；不代表全部命盘、移动真机、Tauri 壳或整个星运模块已完成。
