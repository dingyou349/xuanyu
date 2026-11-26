# 波斯向运切页与换本命：3.13 对照

波斯向运首次进入时等待真实本命后再按本命时区初始化。访问过的面板在切换技法后保持挂载，保留目标时刻、步长、选项、滚动位置、展开状态和在途结果；本命在隐藏期间变化时，面板暂不接收新盘并使旧快照不可用，返回时以保留的输入和新本命重算。新盘加载期间隐藏旧面板，旧请求迟到不能覆盖新盘或新快照。

## 验证

- 隔离基线中，本命加载前即初始化及切页重置目标时间的两项回归失败；保留表单但重新挂载的方案又暴露面板重建和重复请求。最终实现通过加载、切页、在途结果、两个技法互切、换本命和迟到结果的回归。新增测试 `web/tests/direction-persian-session-v313.test.tsx` 使用延迟返回检验快照来源和竞态。
- 安装版构建 `7d09acb4b75bd1312a312fbee168497a3f59d70a` 与隔离生产页面对照：1990 年东八区本命换为 1985 年西五区本命后，三种速率、两种方向、五档年限共 30 组，及五种步长、切页和换盘，共 38 个结果状态；比较所选参数、请求、完整后端结果、两张应期表和刷新快照，全部一致。额外 31 次切页对照中，两端均保留同一面板实例且无新增请求。请求中的出生日期连字符与斜杠按等价民用日期比较，报告保留原值。脚本 `scripts/audit/direction-persian-revisit-v313.mjs`；结果 `G:/CodexTemp/horosa-progressions-verify/persian-retained-2595669b-live/report.json`。
- 320、360、390 像素 Chromium 模拟视口中，触摸技法切换、步进按钮和展开区域；检查重返后的盘、输入、展开和滚动状态、请求次数、隐藏面板布局及横向溢出，三种尺寸通过。速率和步长使用 DOM 事件选择；非手机系统原生选择菜单或真机。脚本 `scripts/audit/direction-persian-retained-mobile-v313.mjs`，记录和截图 `G:/CodexTemp/horosa-progressions-verify/persian-retained-2595669b-mobile/`。
- 为防新面板容器影响相邻页面，行星弧的 320／360／390 像素切页、输入和盘面保留检查亦通过；脚本 `scripts/audit/direction-planetary-retained-mobile-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/planetary-after-persian-retained-2595669b-mobile/report.json`。
- 隔离候选相关 8 个测试文件 67 项通过，随后补充跨技法场景后该测试文件 7 项通过；合并后的主工作区相关 9 个测试文件 87 项通过。TypeScript 检查及隔离生产构建通过；构建提示既有大型资源包。真实参考对照仅覆盖所列命盘及组合，不代表其他星运技法、所有命盘或真实手机/Tauri 已完成。
