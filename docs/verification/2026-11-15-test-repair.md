# 2026-11-15 测试与功能修复记录

本轮处理失败测试及其暴露的实际缺陷，所有修改留在主工作区 master，尚未提交。已有未提交文件、用户数据和运行服务均保留。

## 实际缺陷修复

- 云端模型目录保留用户有权使用但当前停用、缺少版本或映射失效的模型，并明确返回不可用状态；计费暂停时仍能查看授权目录。前端显示不可用状态和未知能力，阻止向不可用模型预览或发送。专属临时 PostgreSQL 中复现原有两项失败后修复，另有七项 HTTP／数据库回归通过；测试容器已停止，55435 端口已释放。
- XQSelect 普通及搜索选项均使用完整标签命名；XQCheckbox 主标签作为可访问名称，副说明由 aria-describedby 关联，显式名称继续生效。字符串标签、元素标签和显式名称三项回归先红后绿。
- 平台模型不可用时，本机对话分支、恢复和旁支草稿仍可操作；普通发送及实际模型请求继续校验可用性和登录状态。离线、暂停及 commerce 三组回归保留不调用模型、原对话及分支独立保存的检查。
- 旧世俗盘档案缺少时空参数时，注册快照不再因计算周期指纹而崩溃；完整 AI 上下文仍需通过来源验证。星释同一出生资料改计算设置时保留上次盘面，换人及迟到响应的隔离继续生效。
- 八卦类象分别保存上下卦和卦型；无选择时显示真实空态，偏好经过校验并使用注册存储 API。天文馆七图层偏好纳入存储注册和备份，生成器已同步。印度并列分盘的偏好键也补入生成器，避免重生成时丢失登记；存储保护、选择顺序、主盘分析、备份分类和来源校验均复测通过。
- 荆诀恢复后端给出的起算方式、除数及分组说明；神易数旧档案可在缺四柱列表时显示已有总数和判词，并恢复原有总数公式；金口诀补充数据未取得时仍显示已保存的用神及理由。
- 灵棋起卦失败通过结果壳显示可见错误；首次计算状态避免重复播报。八字择日的冻结预览和找局控件具有不同可访问名称；旧方案缺失天医口径时恢复历史默认，普通状态更新继续保留当前选择。
- 数算空结果深链接保持导航可达，并恢复既有导航顺序。浏览器请求保留 fetch 所需的 window 接收者。旧派生盘的重置盘快照补齐参数指纹，并明确标为部分结果。
- 主限缓存版本由 33 升至 34，避免原生几何修正后复用旧结果；相关生成脚本与旧缓存重算断言同步。

## Windows 原生程序写入失败

根因是 target 目录及其生成的可执行文件继承了 Low 强制完整性标签。父 PowerShell 为 Medium，但新启动的 Rust 程序实际令牌为 Low（S-1-16-4096），因此即使 DACL 允许写入，也不能向普通 Medium 目录写文件。

最小 Rust 程序在工作区 .artifacts 和系统临时目录均复现了 txt／JSON 写入及建目录失败，而 Python 正常。单独将诊断程序调整为 Medium 后，同一个程序令牌变为 Medium（S-1-16-8192），所有写入、建目录及清理成功。确认 target 是本工作区内的真实目录后，使用 icacls 将其继承标签设为 (OI)(CI)M。未调整 DACL 授权或 Defender 设置。

修正标签后，原始 Rust std::fs 文件回归成功执行实际 I/O，先准确暴露报告覆盖断言失败；修复报告路径后该回归通过。诊断用的 exe 和 pdb 已核对路径、确认未运行并删除，复现源码保留在 .scratch/v314-update/fs-write-probe.rs。

机制参见 [Microsoft Mandatory Integrity Control](https://learn.microsoft.com/en-us/windows/win32/secauthz/mandatory-integrity-control) 和 [icacls](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/icacls)。

## 金标报告隔离

- 完整回放继续写 .artifacts/bff-golden-report.json；筛选回放改写独立的 bff-golden-report.filtered.json，xtask 按范围读取对应文件，写入失败显式报错。
- 完整 xtask 入口清除外层遗留的 HOROSA_GOLDEN_KINDS，保持 GOLDEN_TOTAL=1168。实测在外层故意设置 qimen 后，仍完整回放 39 类、1168 例。
- 完整结果为 802／1168，通过 24 类，15 类有差异（366 例）；这是数值／结构差异，不是 Windows 文件错误。部分差异与此前 3.14 历史基线审计一致：当日真黄赤交角、虚点坐标、TNP 赤纬和交点配对等。其余仍须逐字段核对，不按原生输出刷新期望，也不降低门槛。既有审计见 [3.14 派生盘参考核对](2026-11-15-v314-ai-derived-reference.md)。
- 完整回放之后，qimen 筛选回放 148／148、五项测试全部通过。完整报告在筛选前后 SHA-256 均为 19382019b67c04a36a233f09387b219acec986d793d92ec1405cabd0aebd24e2；保留 39 类／1168 例。证据在 .artifacts/test-repair-bff-report-isolation.json。
- 计分卡已从实际完整报告重建，显示 802／1168 WARN，并通过 --check；跨平台 ABI 原有 stale 标记保留。

## 测试维护与来源保护

- 更新自定义选择器、设置弹层、历史抽屉、响应式分栏及异步计算的实际操作路径；保留预览与实发一致、注入开关、跨账号与跨命盘隔离、存储失败保留输入、迟到响应防护等断言。
- 离线目录保留并检查全部 64 个入口；导航交互继续逐项验证顺序和选中状态。更正合成服务桩的端点及印度盘响应类型，保留缺参数不请求及缺数据不伪造结果的检查。
- 档案测试遵循退役 PC 本命宿主的当前行为，继续核对原记录保存。返照显示使用实际控件；星释换档后清空选择与展开路径，同时保留基点和范围。
- 历史源码哈希与数值金标保持不变。品牌及装饰符号修改由固定 Git 提交中 125 个文件、305 处字节操作逆向恢复；原始 Git 校验通过。
- Liqi 混合控件迁移另登记九项固定历史整行操作；历法民用日期适配另登记三段固定历史修改。均严格逆向还原后检查原有哈希，未知漂移仍失败，未以当前文件重新制作来源金标。
- 印度分盘登记继续使用 c4066fdd 中原有两个整文件指纹：精确撤销后来两条设置登记，将生成器中的分盘行移回历史锚点和原换行，再校验添加前后两个旧指纹。印度参考 fixture 未修改，古典生成清单的十个原始源码指纹均保持不变。

## 验证记录

各批次存在重叠，数量不相加作为全量结果。JSON 报告的 testResults 对应实际文件；嵌套 suite 数不能当作文件数。

| 范围 | 结果 | 原始报告 |
| --- | --- | --- |
| 云端默认测试 | 62 文件，729 通过、1 todo | .artifacts/test-repair-cloud-current.json |
| Web unit 项目最终复核 | 80 文件，1342 通过，8.74 秒 | .artifacts/test-repair-unit-final-current.json |
| UI 修复前完整基线 | 1438 文件，163 文件失败；9196 通过、288 失败、369 pending | .artifacts/test-repair-ui-full-current.json |
| 首轮修复后受影响范围 | 168 文件；1191 通过、16 失败、2 pending | .artifacts/test-repair-ui-repaired-current.json |
| 次轮修复后范围 | 17 文件；141 通过、1 失败，末项来源门随后单独修复 | .artifacts/test-repair-ui-round2-current.json |
| 最终来源门 | 2 文件，36 通过 | .artifacts/test-repair-source-gates-current.json |
| UI 完整并行复核 | 1438 文件；9480 通过、8 失败、369 跳过；1070.47 秒 | .artifacts/test-repair-ui-final-current.json |
| 并行复核暴露问题修复后 | 两份失败文件及相关存储／来源范围共 5 文件、31 通过 | .artifacts/test-repair-ui-postparallel-current.json |
| 完整 Web 源码及测试类型检查 | 最终 pnpm typecheck 退出 0 | .artifacts/test-repair-verification-summary.json；前次日志 test-repair-typecheck-current.log |
| BFF 完整回放 | 39 类、802／1168；四项辅助测试通过，一项回放测试失败 | .artifacts/test-repair-bff-full-current.log |
| BFF 筛选回放及报告隔离 | qimen 148／148；五项测试通过；完整报告指纹不变 | .artifacts/test-repair-bff-filtered-current.log、test-repair-bff-report-isolation.json |
| 显示适配记录校验 | 125 文件、305 操作，通过 | python scripts/audit/record-project-display-source-adaptations.py --check |
| 古典源码生成器校验 | 10 文件，无差异 | python scripts/audit/sync-classical-v314.py |
| 对齐计分卡 | 与当前产物一致 | node scripts/audit/alignment-scorecard.mjs --check |
| 差异格式检查 | 识别既有 CRLF，普通空白检查全部通过 | git -c core.whitespace=blank-at-eol,blank-at-eof,space-before-tab,cr-at-eol diff --check |

## 仍在核对

- 应用户加速要求，移除临时执行器强制单 worker 的限制，统一入口新增 --workers 参数，四项入口回归通过。相同 48 文件／517 项比较中，8／12／16 workers 分别为 82.64／69.28／76.62 秒，均通过；采用 12 workers 后完整 1438 文件耗时约 17.8 分钟，平均占用 11.00 个逻辑 CPU、峰值内存 6.27 GiB。文件集合和原有跳过项逐项一致。前后整轮同时包含失败修复及未受控缓存的影响，不把全部提速归因于并发；详细记录见 [测试效率记录](2026-11-13-fast-test-feedback.md)。
- 完整并行回归中的 8 项失败现已修复并通过 31 项相关复测；没有再次运行完整 1438 文件，因此原始整轮报告仍忠实保留 8 项失败。覆盖与后续结果分列在 .artifacts/test-repair-verification-summary.json。
- BFF 历史数值／结构差异的 15 类、366 例仍未逐字段完成新旧参考核对。旧 3.14 功能任务保持暂停，本轮未因此修改算法或重录金标。
- 本轮未进行新的真实浏览器、Tauri 或移动设备验收，不将单元／UI 模拟测试描述为这些运行时的实际验收。
