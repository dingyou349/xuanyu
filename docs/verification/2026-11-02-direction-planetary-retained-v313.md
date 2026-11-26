# 行星弧切页及在途结果对照（2026-11-02）

- 行星弧首次进入后保留面板和在途计算。切离再返回时保留已计算盘与未提交选项，不额外请求；切离后换本命时，旧盘结果不能重新启用快照，返回后采用新本命和时区重算。隔离基线下新增三项回归分别复现了重复请求、在途结果丢失和弧源草稿丢失，应用修正后三项通过。
- 使用安装版 3.13 构建 `7d09acb4`，固定 1990 年杭州本命，在独立候选生产页分别检查容许度 2.5° 草稿切页、目标时区改为西五区后切页，以及隐藏期间换为 1985 年纽约本命并保留 4° 草稿。双方切页均无额外行星弧请求，12 个盘面行星保留；三种状态的完整实际后端响应逐字段一致。两端出生日期请求分别为连字符和斜杠形式，记录保留原始请求。脚本 `scripts/audit/direction-planetary-retained-v313.mjs`；结果 `G:/CodexTemp/horosa-progressions-verify/planetary-retained-candidate-20261102-desktop-final/report.json`。
- 320／360／390 像素 Chromium 触摸模拟切换行星弧与主限法，确认 12 个点、2.5° 草稿及单次请求保留，页面无横向溢出。每次切换还核验非活动面板的计算样式为 `display:none` 且宽度为零；选择框变更通过 DOM 事件模拟。脚本 `scripts/audit/direction-planetary-retained-mobile-v313.mjs`；结果和截图 `G:/CodexTemp/horosa-progressions-verify/planetary-retained-candidate-20261102-mobile/`。
- 隔离候选三个前端测试文件 34 项和 TypeScript 检查通过。直接 Vite 构建因 Windows 拒绝删除 esbuild 临时文件而失败；使用现有标准输入回退后生产构建通过并提示大型资源包，日志 `G:/CodexTemp/horosa-progressions-verify/planetary-retained-candidate-20261102{,-fallback}-build.log`。这些证据限于所列命盘及浏览器模拟，未验证手机原生选择菜单、真实设备或 Tauri 壳。
