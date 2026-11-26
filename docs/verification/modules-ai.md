# 0.2.0 扩展排盘、AI 和原生交付验证

日期：2026-10-02。本批已生成本地交付文件；Task 1、2、3、4 的独立修复复核和最终全分支审查已完成。最终审查发现的日历前置日期顺序问题已修复并限定复核通过。记录的测试来自明确列出的各次运行，不把历史完整套件、当前定向套件或重复用例相加。真实云端服务商、商户、生产数据库和公开发行未配置。

## 来源与固定边界

权威契约为 [本批设计](../superpowers/specs/2026-10-02-modules-ai-design.md)。原 Windows 仓库只读检查仍为 `daab60ce05c8f0e78cc51b5e7974120f81aed79c`，`git status --short` 为空。核心来自已安装 runtime `728c297ea833e233dd9940945cba07001f1cb9e1`，不能据此声称它由该 Git 提交构建。独立快照 fingerprint 为 `90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30`；控制器完成的逐文件复核为 `verified=true`、14,942 文件，日志 SHA256 为 `9d2086bc41f38e65fab154d5b9e0fa60ac6d70a6570aa23b6a9099343175f792`。Task 4 重用该未变化的证据，没有修改原源码、已安装 runtime 或快照。

本批目录有 39 项，38 项为 `complete-core`，六壬神将基础为 `partial-core`。这些标记只描述目录所列核心接入，完整菜单分支仍见 [迁移覆盖表](../migration-coverage.md)。六壬四课三传、六爻、梅花、塔罗、数字/骰子/小六壬、择日扫描、主限等推运分支、地图、导出分享、桌面数据库和其他列出的能力仍待迁移。

## 逐任务审查结论和测试归属

| 范围 | 实际结论 | 测试与证据归属 |
| --- | --- | --- |
| Task 1：目录、参数、固定路由、摘要存档 | 初审 3 个 Important：地占零种子不稳定、五兆非规范数值、地占错误分类。修复 `a6b861b` 后限定复核全部关闭，无新问题。预期 JVM CDS 警告与负向 CORS 启动失败属于测试诊断，保留原日志。 | 初版完整 170 项通过，包含原 48 项；修复当前覆盖 99 项通过。复核检查 RED 48 项 / 9 个预期失败和真实核心 10 次参数探测；没有将 170 作为修复后的完整套件。 |
| Task 2：私密事实、兼容接口、持久化任务 | 初审 1 个 Important：单数及复合 instruction 键未过滤。修复 `4458405` 后限定复核关闭，无新 Critical/Important/Minor。 | 修复前完整 220 项通过，当前修复覆盖 `AiFactsTest,AiIntegrationTest` 为 48 项通过（10+38）；不是新的完整 220。RED 为 9 项 / 9 个预期失败。独立复核比对 51 个应用 class、2 份 YAML；只有 AiFacts.class 相比上个包变化。 |
| Task 3：模块布局、档案摘要、AI 确认和会话 | 初审 2 个 Important：重新查看同一运行任务停止轮询、皇极经典缺少独立可展开展示。修复 `b91ed996b06266efad3f3fe41889afdf090cd130` 后限定复核全部关闭，无新问题。 | 修复前完整 126 项 / 15 文件通过。当前覆盖 85 项 / 4 文件通过（5+12+60+8），新增 3 项使套件库存为 129，但未声称完整 129 已跑。TypeScript 与生产构建通过，纠正后 JS/CSS/index 字节在下表。 |
| Task 4 控制器准备：配置、子进程、隔离打包与对照器 | 准备期间保持文件未提交，Task 4 接管全部根目录改动并自行检查。配置优先级、缺失/部分配置、安全错误、秘密仅给 API、父环境恢复与失败恢复有实际 PowerShell/子进程测试。 | 配置 RED 7 方法 / 18 失败，子进程 RED 2 方法 / 1 失败；对应 GREEN 7+2。可选默认标志 RED/GREEN 1 项；输出参数 RED 3 项 / 2 失败后配置 GREEN 11。隔离打包 RED 3 方法 / 9 失败后 GREEN 3。历史完整 46 早于新对照器测试。 |
| Task 4 修复前完整脚本、原生构建 | 新资源版本断言先因 0.1.0 失败，更新后 2 项通过。修复前完整脚本 55 项通过，0 失败/错误/跳过，58.137 秒。Android JUnit 7 项通过，0 失败/错误/跳过，APK 构建成功。Hvigor 实际生成未签名 HAP。 | Task 4 初次交付运行，日志见下文。Gradle 45 秒、42 个任务（19 执行/23 up-to-date）；Hvigor 57.769 秒。Android onBackPressed 与 ArkTS getContext/异常处理提示保留，HAP 无 signingConfig 如实披露。 |
| Task 4 I-1：直接准备/构建子进程的 AI 环境隔离 | 初审 0 Critical、1 Important、3 Minor。I-1 指出 Python/Maven/npm 直接调用继承六个 ambient AI 字段；外层 try/finally 修复全部非 API 调用，保留验证后的 API 显式注入及调用者值/缺失状态；限定复核关闭。三项 Minor 留给最终审查。 | 新启动行为 RED 7 方法 / 8 个预期失败；最终启动 GREEN 8 项，14.406 秒。扩展 helper GREEN 2 项，4.076 秒；配置捕获 GREEN 12 项，28.011 秒。三份当前定向套件均 0 失败/错误/跳过，覆盖 22 个不同测试；未声称修复后完整脚本已跑。 |

Task 3 的 Minor M-1（原 fixture provenance 未写清 calendar 保留 38 days/6 prevDays、chart3d 保留 10 bodies/每轨道 12 样本的选取例外）留待最终全分支审查。Task 4 未修改网页源码。控制器另记录用户界面奇门说明包含原始选项码及 `option3/4` 的产品文案疑问；现规格要求说明算法索引，最终审查需协调这项说明与产品文案要求。以上两项尚未标为解决。

最终全分支审查报告为 [final-review.md](final-review.md)：0 Critical、1 Important、4 组 Minor。日历 Important 已在 `6bb0353` 修复，限定复核报告为 [final-rereview.md](final-rereview.md)，修复证据为 [final-calendar-fix.md](final-calendar-fix.md)，聚焦测试 60/60、完整网页回归 129/129、TypeScript 和生产构建均通过。修复取降序 `prevDays` 的前置部分并反转为日期升序；其它 Minor 按最终审查记录保留。

## I-1 启动环境隔离修复

修复基于初次交付 `e16d2011012c90f78bb5e3f0c9aaef7c05f56a49`。启动器先保存六个 `HOROSA_AI_*` 字段的原值，由原 loader 生成经验证的 API 配置，再从进程环境移除全部六字段；所有直接 Python 准备工具和 Maven/npm 构建调用均位于该保护范围内。API 仍通过已有 helper 接收显式 hashtable；core/web 仅继承清理后的环境。外层 finally 在正常完成、准备/构建失败、早期 guard、配置失败、`-SkipBuild` 与 `-CoreOnly` 路径恢复每个原值，原本缺失的字段用 `Remove-Item Env:` 恢复缺失状态。

真实 `start-local.ps1` 在临时工作区执行，Python 观察器与 CMD 构建替代程序实际启动并仅记录存在性/匹配布尔值；服务边界复用真实 `Start-HorosaOwnedProcess`，只替换可执行程序和参数。新测试同时确认六字段仅在 API 子进程存在、API 收到验证值、无关环境保留、调用者值与缺失状态精确恢复。未启动项目核心/API/网站、未调用 provider、未操作模拟器或重建产物。

```powershell
python -X utf8 -m unittest discover -s scripts/tests -p test_startup_environment.py -v
python -X utf8 -m unittest discover -s scripts/tests -p test_child_environment.py -v
python -X utf8 -m unittest discover -s scripts/tests -p test_ai_configuration.py -v
```

全部原始尝试保留：名为 `startup-green` 的第一次修复验证实际为 7 项 / 2 失败；新增配置失败覆盖后的 `startup-absent-value-failed` 为 8 项 / 3 失败。它们发现 Windows 上的 .NET 环境恢复把 null 变为空字符串，故不能当作成功证据。改用显式删除缺失字段后的 `startup-final-green` 才是 8 项全部通过；helper/config 的最终 2/12 项通过对应未再改动的 helper/loader 与当前测试。三份成功日志均晚于各自覆盖源文件的最后修改，之后仅补充报告和文档。修复不改变已验证的 JAR、网页资源、原生产物或主运行实例。

## 真实核心比较与当前服务

控制器在接受 Task 2 后只激活归属核验通过的 API。实际命令：

```powershell
python -X utf8 scripts/verify-modules.py --api http://127.0.0.1:8088
python -X utf8 scripts/verify-core.py --api http://127.0.0.1:8088
python -X utf8 scripts/verify-user-boundaries.py --api http://127.0.0.1:8088
```

[39 项公开摘要](module-comparison.json) 中，固定独立路由、显式参数和随机模块固定种子的全部直接核心 / API 完整标准化 JSON hash、核心版本、保存后 GET 完整结果、params/kind/name 均相等。117 份完整响应只留在忽略目录 `.data/verification/modules`；公开文件不带凭据。原 3 类核心对照和 28 项用户/管理员/订单/CORS 边界也在新 API 上通过，见 [原三类](core-comparison.json)、[安全边界](user-boundaries.json)。Task 4 没有重复未变化的成功运行。

初次 39 项对照已经全部结果 hash 一致，但 36 项总体标记失败，原因是验证器把 Java 纳秒 Instant 与 H2 TIMESTAMP(6) 文本精度差异混入输入相等。初次失败日志/报告保留；当前对照器单独用精确纳秒差允许最多 500 ns 的时间元数据舍入，记录 savedTimeDeltaNanos，不放宽任何结果或输入。实际最大值 500 ns；定向一秒错误、option、结果和版本变化都拒绝成功。对照器 RED 6 失败后 GREEN 6；时间回归 RED 2 项（1 失败/1 缺标记错误）后当前 GREEN 9 项。

Task 4 最终重新核验 PID、启动时间、可执行路径、工作区标记和监听者：[现场记录](primary-runtime-0.2.0.json)。主 API PID 30496 / 8088、Python PID 20764 / 19089、Java PID 31876 / 19099、网站 PID 35480 / 5173 均保持原记录与归属，健康 UP，固定核心版本正确。活动 canonical JAR SHA256 仍为 `68d9d82763b68ab9b7b689281e74f11931eb45eb06a5a940e3fa40499b1b728b`。Task 4 没有对它运行 Maven package 或重启主服务。

最终只读核验脚本 `.data/verify-final-runtime.ps1` 在 2026-10-02 再次确认四个主进程的归属、监听端口、API 健康和 39 项目录（38 complete-core、1 partial-core），fixture 记录为空且 18088/42297 无监听；原 Windows 仓库仍为 `daab60ce05c8f0e78cc51b5e7974120f81aed79c` 且洁净。模拟器 `emulator-5556` / `Pixel_2_API_30` 在线可见，安装 versionCode 2/versionName 0.2.0，显示已恢复 Physical 1080x1920 / density 420。现场 JSON hash 为 `693f786f5c5fb295ad9e903b58c3aa117fb36aa02f0c7a3631e44cd4b4b2c668`（忽略目录 `.data/verification/final-runtime-0.2.0.json`）。

主 API 的未配置 AI 现场检查由控制器完成：本人真实占星盘预览包含 `{inputs,result}`，facts 为可解析 JSON 字符串，5,988 字符且 truncated=true；status 为 `{configured:false}`，有效确认提交返回 `503 AI_NOT_CONFIGURED`，历史条目数仍为 0。Task 4 的已安装安卓界面再次观察同一未配置状态，未调用真实云服务。

## 接受过审查的真实 JAR 与本地 AI 样例

[样例公开证据](ai-fixture.json) 使用接受的独立 JAR，102,949,524 字节，SHA256 `68d9d82763b68ab9b7b689281e74f11931eb45eb06a5a940e3fa40499b1b728b`。它复制到忽略目录 `.data/task-4-ai-fixture/workspace/backend/horosa-mobile-backend.jar`，API 仅监听 127.0.0.1:18088；数据库是该工作区 `.data/database/horosa.mv.db`。兼容 HTTP 服务仅监听 127.0.0.1:42297，模型、标签和密钥都是临时 synthetic 值，没有真实服务商配置。启动使用同一根目录私密 loader 与 owned-process helper；独立状态记录核验后仅停止/重启样例 API（50072 → 58080）。

17 项检查全部通过：真实奇门核心计算与保存，真实大占星结果截断，确定预览、预览与请求事实字符串完全相同、私密字段过滤、明确同意与 stale hash 拒绝、跨账号来源/任务/DELETE 隔离、来源删除后历史快照、成功输出、追问、取消后迟到响应不能覆盖、成功/追问/取消跨文件 H2 重启持久化、QUEUED/RUNNING 重启标记 AI_INTERRUPTED、无自动 provider 重放。另在隔离库中保存明确标注的 synthetic 隐私装饰树，实际过滤姓名/邮箱/displayName/aiPrompt/SVG/HTML 哨兵；真实核心结果本身未改写。

实际收到了 5 次 POST；请求为指定模型、messages、stream=false 和唯一 max_completion_tokens=2048，没有 max_tokens，没有把密钥放正文。三份事实 UTF-16 长度为 3,987 / 3,987 / 5,988。两次正常输出由本地样例固定产生，输出 hash 为 `52138b2652d99aab3713ef202f4ca9c5cbf5dfb313a13aa43d335ddc5e9255e9`；这只证明兼容传输和任务闭环，不证明真实模型推理质量、TLS 或计费。

停止后用 JAR 内 H2 2.3.232 的 JDBC Shell 独立读取文件库，实际数据库为 SUCCEEDED 2（有输出 2）、CANCELLED 1、FAILED/AI_INTERRUPTED 3，saved_charts 5。最后独立核验 fixture owned-processes 数组为空，18088/42297 无监听，私密 ai-provider.json 已删除；原始请求正文只在忽略目录且不记录 Authorization。主服务和模拟器仍在运行。

样例验证器的首个预检错误使用了 Windows PowerShell 5，UTF-8 无 BOM 脚本无法解析；README 指定 PowerShell 7，切换为 pwsh 后继续。随后 capture_output 管道等待 Java 后代关闭，按归属停止该测试 harness/API 并改用日志文件；该次日志为空，不作为通过证据。第一次 JDBC 只错写表名 saved_chart，已保留错误记录并用 saved_charts 重新查询。以上是验证工具的失败尝试，不是 backend 成功检查。

## 原生、390 像素与全部包内资源

实际构建/安装命令：

```powershell
python -X utf8 scripts/sync-web-assets.py --api-base http://10.0.2.2:8088
# apps/android 目录；JAVA_HOME 指向本机 JDK 17
./gradlew.bat testDebugUnitTest assembleDebug --no-daemon
# 仓库根目录
./apps/harmony/build.ps1
./scripts/debug-android.ps1
```

调试脚本输出 `Reusing emulator-5556 (Pixel_2_API_30)`、安装 Success、启动 MainActivity。已安装 Android dumpsys 为 versionCode=2/versionName=0.2.0；HAP module.json 同样为 code 2 / 0.2.0。

为了实际检查 390 dp 宽，ADB 临时将模拟器设为 780×1386 / density 320（780÷2=390）。普通 ADB 点击/输入/滚动完成 synthetic 账号登录、搜索 qimen、选择茅山、计算、读取九宫/局法结构、保存和 AI 未配置提示；服务器摘要 GET 独立确认保存的 qimen options 为 hour/maoshan/转盘，固定版本正确。还观察到本人来源列表和真实事实预览指纹。没有使用 CDP、另一浏览器或其他接口绕过被阻止的浏览器 URL。

原设置为 physical 1080×1920 / density 420，没有 override；完成后 `wm size reset` 与 `wm density reset` 再读回相同设置。emulator-5556 仍 device 且可见运行。界面截图：[奇门九宫与选中/原始局法](images/0.2.0/android-qimen-390.png)、[保存成功](images/0.2.0/android-saved-390.png)、[AI 未配置和本人来源](images/0.2.0/android-ai-unconfigured-390.png)。这证明代表模块的安卓实际显示与操作；没有把它泛化为 39 项全部视觉验收、独立浏览器实测或鸿蒙真机验证。

[逐资源字节报告](native-assets-0.2.0.json) 对 Android APK 和 Harmony HAP 各 5 个网页文件检查了完整文件集合与全部字节。两个 JS/CSS 均等于纠正后的 Task 3 dist；index 唯一内容变化是插入 native-config.js，另按同步器的 Python 文本读取/Windows 换行规则产生 CRLF；native-build/native-config 记录版本和调试 API。首次独立验证器未处理 source HTML 的单独 CR 换行而失败，改为与明确的同步文本变换一致后通过，没有放宽 JS/CSS 或 package/source 字节相等断言。网页 ZIP 内所有 3 个文件与 dist 字节相等；0.1.0 原 4 个产物的 SHA256 均保持原清单值。

| 网站资源 | 字节 | SHA256 |
| --- | ---: | --- |
| index.html | 635 | `11a1d15a38f44c0625c31bc909977388715efdcb8f8d761224fb1ccf8b4ee653` |
| assets/index-iQDsYML5.js | 307,492 | `e7fcc8a5a6cf733bc9612e77ff641b8e4af75cb24973f73f76dbdac4ae52ae6e` |
| assets/index-C7i5MrFO.css | 14,155 | `2b4d79a44ce31ed286bc7adf08aa553594769f24889093453563445e8004d123` |

`artifacts/0.2.0/build-manifest.json` 当前记录 sourceCommit `6bb03531714ef04ebd236629dbfcdff1fc312b9f`，`rootIntegrationCommitPending=false`，并标记 Task1/Task2/Task3/Task4/final review accepted。网页修复后重新同步并构建 Android/Harmony，新的包 hash 见清单与 [native-assets-0.2.0.json](native-assets-0.2.0.json)。

| 交付文件 | 字节 | SHA256 |
| --- | ---: | --- |
| horosa-android-0.2.0-debug.apk | 1,669,834 | `df89429ecfab2b4273917a90cd11165316e7f187d65a2e733a21adea7c752afa` |
| horosa-harmony-0.2.0-unsigned.hap | 355,196 | `939d071eac87b89944dcbbe0af7ff27b25da2dc92837d9f9948cef0cf32c9924` |
| horosa-backend-0.2.0.jar | 102,949,524 | `68d9d82763b68ab9b7b689281e74f11931eb45eb06a5a940e3fa40499b1b728b` |
| horosa-web-0.2.0.zip | 104,465 | `3852803503e1503efc449c788d07c1998e3520b69aec7d9df5169238cdea935e` |

Android 只有调试签名；Harmony HAP 未签名，缺真实设备，当前调试资源 API 10.0.2.2 是安卓模拟器地址，Harmony 设备需重配 LAN/HTTPS 后重建。真实云服务、商户支付、PostgreSQL/迁移、备份恢复、Caddy、公网/商店发布、生产多实例任务队列均未验收。

## 控制器裁决：全部 13 项

1. **继续开发与兼容云选择即现有授权。** 沿用已经批准的架构，不重复技能中的开始确认仪式；无公网操作。若授权理解错误，代价是可逆的本地返工。
2. **39 模块是全桌面迁移的一批增量。** 原产品仍有前端算法与菜单分支未迁移，必须标注 partial/pending。若将其误作完整迁移，会遗漏功能，仍需后续批次。
3. **复用已隔离的新仓库和 codex 分支。** 用户已选择独立仓库，不再额外复制约 1 GB 工作树；同一 checkout 严格按代理文件归属操作。若归属判断错误，会发生并发修改冲突与返工。
4. **保留奇门原始标签并另存用户选择；太乙语义按固定源码。** maoshan/wurun 在核心根标签仍为 chaibu，算法按 option3/4；不改写核心字节或事实。太乙 style 5 为 life、styleForPan=3/tnForPan=0，tn 0–3 对应四个 METHOD_SOURCES。若误读，界面/AI 会解释错误方法，需要本地参数和说明返工。
5. **控制器在后台代理工作时准备不相交的私密启动配置。** 接口固定，后台审查前不启动，准备文件保持未提交并交 Task 4 全部接管；RED/GREEN 必须进入审查。若契约不一致，代价是本地启动配置返工。
6. **新增本人最新 100 份存档元信息投影。** 档案/AI 来源列表无需加载多份每份约 2.7 MB 结果，数据库查询不选 result；旧完整 DTO 兼容保留。若投影不正确，会浪费手机网络/内存；新增查询与测试成本用于提前避免该负担。
7. **活动 API 期间所有后续打包使用独立输出。** Windows JVM 锁住 canonical JAR，Boot 重命名失败前打包阶段可能已经覆盖。隔离 POM 工具阻止再发生；新激活等待审查，旧包曾按接受字节恢复。若错误打包，会损坏本地活动产物并需恢复，不产生推送/部署或 DB 迁移。
8. **五兆 0–9/default 0，地占固定 manual/custom。** 固定源码会归约更大五兆数，地占随机分支会丢弃零种子；manual 保留零且完整 hash 可复现。规范先于修复更新，不改变核心。若解释错误，需本地参数返工。
9. **服务端可选唯一输出字段 max_tokens 或 max_completion_tokens。** 官方兼容接口文档确认旧字段弃用/o 系列不兼容，第三方兼容性不能推测；默认 max_tokens，每次只发所选一个字段 2048。无自动换参数重试/真实计费。若选错，代价是安全失败和小范围配置/测试调整；未获取或发明真实 key/model。
10. **facts DTO 是确定的紧凑 JSON 文本字符串。** 通过数据树裁剪保持有效 JSON，严格 UTF-16 预算，预览/实际请求一致；Task 3 按 string 消费。若类型或截断错误，会造成同意内容歧义，代价是少量串行化和预算修正。
11. **事实包含独立 sanitized saved inputs 与 literal bounded result。** 防止奇门原始局法标签误导，也保留推运目标/第二人上下文；不覆盖核心原始字段，私密字段仍过滤。若合并或覆盖，解读上下文会错误；额外预算和回归成本很小。
12. **控制器扩展不相交准备到脚本化 39 模块比较。** 与 Task 3 的网页归属分开，核心/API 契约固定，Task 2 接受前不激活；Task 4 仍负责最后联调/原生/交付。若比较契约错误，需本地返工，不能通过放宽结果 hash 掩盖。
13. **结果/输入/版本必须精确，存储时间精度单独记录。** H2 TIMESTAMP(6) 将 Java 纳秒舍入到微秒，真实奇门曾差 400 ns；最多允许 500 ns，公开差值，无结果/参数容差。若时间判断错误，定向一秒错误用例会拒绝；本地 H2 精度边界仍明确保留。

## 原始证据 hash

原始日志在忽略目录，以下 hash 防止仅凭总结误认测试归属。Task 1/2/3 的独立复核已逐项检查各自 RED/GREEN、XML 与产物字节；本记录保留结论和关键原始证据，未重跑其未变更套件。

| 日志 | SHA256 |
| --- | --- |
| .data/logs/modules-live-comparison-final.log | `98f28dfdbe08627f3e2dc795e5645c2cdb4f5241be92d436e04047bd42187185` |
| .data/logs/modules-retained-core-three.log | `0afbd96021f1aef96e3499ccd81099c6c5aaaa88258b105aa28cf48e9b64620e` |
| .data/logs/modules-retained-user-boundaries.log | `8e5ad00511eacc80fc2e68466ef1765944c8a176f351ecb9df150f105cf6a541` |
| .data/logs/task-4-assets-version-red.log | `3e3f6f7acdec73d88db3825956e95c8dd55a1140aba430019ac30d532f12bf6d` |
| .data/logs/task-4-assets-version-green.log | `b636bdddda66f901fe67f7150c1f351177f8cce86cd3ed5a319cb17a1414ad20` |
| .data/logs/task-4-scripts-full.log | `91fb3134a1b8f73f60a84bf7ccc64518c7622a8b0cb5fa64746b372599ed87a9` |
| .data/logs/task-4-android-build.log | `7dd9f2f78373fd52bc0a88a960bbf1e8028ed49ea1b6b8c50dff7733d1be0173` |
| .data/logs/task-4-harmony-build.log | `012c6602ea1461f05520c4646c822af6230bc2ae310d098cb373b69f68df3f2d` |
| .data/logs/task-4-android-install.log | `466a15446d2661a3f02404c860bccc703b5ea2acdb42effd9c3eb0b9bc08a3d6` |
| .data/logs/task-4-ai-fixture.log | `11d34a5f4cd7ce6a9c3c82c20287603d02ed6d62c3f92f0b0b75b11320cbb3e4` |
| .data/logs/task-4-ai-database.log | `464d1506ae4c20297193f58e0e5354e0ac88b97d67b282f3548f9eda8caf765f` |
| .data/logs/task-4-package-verification.log | `932b471a5c5e9b9f4639c55dd0d0ffa5db077b2f8ccbab7adcfb37412cce2d20` |
| .data/logs/task-4-fix1-startup-red.log | `6b816fbd1b7e92385761de772cbd6a13c0444f2812ab5e99a1ba20132169918a` |
| .data/logs/task-4-fix1-startup-green.log | `1e8e8d35c3779678c8c5f56ffcf092e9e8aad9e033353bb7db1fe005713449c5` |
| .data/logs/task-4-fix1-startup-absent-value-failed.log | `e8be0fae38caa87bd1550b6e4a25c97ff7e9f0637501306e92f3c5c243518d55` |
| .data/logs/task-4-fix1-startup-final-green.log | `4fa74f3d3d3c972c4a8eeee9c71bd4eadcff44710826670f645c3d75f84ae342` |
| .data/logs/task-4-fix1-child-green.log | `1735c4cee8ea936b065d6c21293b4777e273ca5cefbec0a594a09c2c81795236` |
| .data/logs/task-4-fix1-config-green.log | `a1522495cfbee66ec6244d1143dda33d65f7021908f47de5104c780243948e75` |
| backend/target/task-2-r1-green.log | `049698f0ec13336f4894f2f493bbcdf3118e4095818f29688fd9282d598a6ca7` |
| web/test-logs/fix1-covering.log | `7b3f8e17a0ab3c3a63f5d824e241f1af22f1fc751ef71983c85765be1ab11d86` |

最终 Task 4 和全分支审查已按当前代码/清单验收；仍未配置真实云端服务商，也未声称完整桌面迁移、Harmony 真机签名或公开发布。
