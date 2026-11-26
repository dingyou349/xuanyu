# 测试管理与维护

测试与被测行为一起维护：修改功能、接口、文案或数据结构时，由该改动的开发者核对并更新对应测试；评审时同时检查行为依据和测试覆盖。测试文件的存在、通过或跳过都不单独证明功能仍适用。此流程是项目约定，不代表仓库已经配置了远程自动门禁。

共享 UI 改动同时运行 `node scripts/audit/gen-tokens.mjs --check` 与 `node scripts/audit/check-ui-sharing.mjs`；增量基线、合理例外和浏览器夹具见 [共享层契约](../architecture/ui-sharing.md)。新增候选先核对所有者和行为，不能用重生成基线替代复核。

## 当前版本与旧测试的生命周期

活动测试目录只维护当前支持的行为，每次功能变更在同一改动中同步更新对应能力套件。优先沿用稳定的能力文件名；版本号记录在参考资料、来源记录或必要的用例说明中，不因每次升级再复制一套测试。已有文件名中的旧版本号只说明产生背景，须核对断言后判断去留。

| 核对结果 | 处理方式 |
| --- | --- |
| 行为仍受支持，或用于防止旧缺陷复发 | 在当前套件继续维护；兼容旧档案、协议和数据的测试也属于当前覆盖 |
| 行为有意变更，原断言已失效 | 依需求或现行契约原位更新，保留仍有效的边界；记录变更依据 |
| 已被其他用例完整覆盖 | 核对触发条件、断言、环境及实际运行结果后删除重复项；文件合并沿用 `suite-migrations.json` 记录 |
| 功能或验证入口已废弃 | 从活动目录移除；无独立追溯价值时删除，有价值时按下述规则归档 |
| 是否过时仍不明确，或只是运行失败 | 保留待核对，按账本复跑和归因；失败、跳过或旧文件名不作为退役依据 |

删除的已提交内容可由 Git 历史追溯。未提交的独有测试资料先核对是否仍需保留；需要追溯时归档，不丢弃其唯一副本。归档统一放在 `docs/testing/archive/<能力>/`，源码以 `.txt` 保存，附 README 记录原路径、退役依据、当前接替测试（无接替时说明行为为何不再支持）及原始 SHA-256。归档保留原字节和相对路径语境，不修成可运行测试，也不放回活动测试或夹具目录；入口见[测试归档](../testing/archive/README.md)。

改动结束前，逐项核对受影响的行为：现行断言已更新、有效回归仍覆盖、移除项有覆盖或退役依据、活动引用没有指向归档，并运行相应专项。真实产品缺陷应修复产品；断言的更新依据是需求与契约，不能仅把当前输出写成期望。测试消失或归档不会自动关闭历史失败，仍需在账本中附依据复核。

这是随开发执行的维护要求。现有监听、选择器和提交钩子负责发现与执行，不能自行判断需求或改写断言；“始终最新”需要每次改动按上述流程完成核对。

## 参考端最终结果验收

迁移或核对参考端技法时，先确认真实消费者入口、上层输入 schema 和完整调用链。以同一输入经参考端实际运行后得到的最终结果作为验收依据；Java controller 的参数过滤、默认值与 Python 内核的结果分别用于定位原因。直接 Python 回包、源码投影、另一层的单元测试不能标成 Java/BFF 最终回包。PC 合同与直接参考端点的输入规则分别验证。

录制必须保留请求、端点、状态、完整原始及解码回包、运行包和源码摘要；凭据与签名留在内存，不写入夹具。区分已运行二进制与其源码身份，未验证构建来源时明确记录。旧夹具保留原字节，新增来源经过输入、对象身份、旧值和全树复核后才维护当前能力套件。

验证顺序是参考端录制、观察当前实现失败、最小产品修复、领域与协议回归、实际 HTTP 对照。Tauri 命令包装器测试与真实 WebView IPC 分开记录。除事先说明的易变字段外，继续比较全部字段、数组长度、身份及顺序；数值容差按字段和原能力契约确定，不全局放宽，也不对所有列表任意重排。

借鉴参考端的收集完整性检查和独立子进程隔离时，仍须核对本项目的环境及动态参数化用例。读取机器可解析的 collected/passed/skipped 数量、进程退出码和完成状态；非空套件全部跳过、输出不完整或执行失败都不能记为通过。测试文件存在或旧报告通过仅是待复核线索。

### 分层验证入口

```powershell
pnpm test:reference -- collect
pnpm test:reference -- run --profile base
pnpm test:reference -- run --profile full --gate web-unit-ui
pnpm verify:reference
```

`collect` 核对 Git 跟踪及非忽略新测试文件的归属、重复和失效登记；它不执行测试。`base` 运行登记的基础门，其他门列为 `not_run`。`--gate` 是诊断范围，不能称为全量验收；`verify:reference` 的 `full` 档要求各必需门通过，缺资源、未执行、超时、结果不完整或全跳过时退出非零。已通过的其他门仍单独保留。Web 的 `web/src/**/*.test.ts(x)` 与 `web/tests` 测试都参与现有 unit/ui 分类，监听型浏览器测试单列；云端 PostgreSQL 集成测试也单列。

Android 单元门要求现有 Java、SDK、同步的 Web 资源及该 wrapper 分发 URL 对应的完整本地 Gradle 缓存。启动前核对精确缓存键、完成标记和解压目录；缺失时报告 `blocked`，不让 wrapper 首次下载。运行再使用 `--offline`，复用既有构建目录和依赖缓存；它不证明已解压分发和依赖的每个字节与其原始来源一致。

Windows 的 `webview-ipc` 通过 `--desktop-webview-sha256` 指定当前隐藏诊断包。门禁先核对 `web/dist` 的完整产物和版本，再通过 WebView2 执行回放。构建和调用方式见[安装端验收](../../deploy/public-web/README.md#安装端验收)。

Windows 使用 `target/workspace-test-artifacts/`，其他系统使用 `.artifacts/`。结果位于相应位置的 `reference-test-workflow/runs/<运行标识>/summary.json` 和各门目录，保留框架原始结果与子进程日志。`--json <新文件路径>` 可额外导出摘要。计数来自实际运行报告，静态检查门没有测试计数。输入指纹以 Git HEAD 和活动目录中有改动、未忽略文件的字节为依据，不涵盖被忽略的依赖、构建产物、用户数据、外部服务或参考源码。运行中输入变化时整次结果不完整。

真实最终回包重放接受 `.jsonl` 和 `.jsonl.gz`，分别校验文件及解压内容 SHA-256，用经审阅的映射发送完整请求，严格比较状态及解码 JSON。单份录制须同时提供 `--reference-file`、`--file-sha256`、`--content-sha256`、`--mapping`、`--candidate-origin`、`--candidate-identity`。候选身份 JSON 包含数值 `pid`、数值 `port`、UTC 启动时间的 `.Ticks.ToString()` 字符串 `startTicks`、可执行文件绝对路径 `executablePath` 和该文件的小写 SHA-256 `sha256`；运行前后都要核对进程及监听端口。引用的哈希、进程身份和参考录制须由实际进程与源文件取得，不能从本项目输出构造参考期望。

`pc-operation-v1` 映射用于把 Java `/chart` 和 `/astroextra/analysis` 的原始请求字节嵌入本机 `/api/v1/pc/operations` 的 `params`，分别调用 `astro.chart` 和 `astro.analysis`。单录制须额外提供 `--mapping-sha256`，多录制计划须对每项提供 `mappingSha256`；内容与映射对象或散列不符时不发送请求。只对 Java HTTP 200、`ResultCode: 0` 的录制启用此包装：PC 错误信封与 Java 错误协议不同，无法比较时列为 `blocked`。逐例保存完整请求与响应及其哈希，严格核对 PC 外层六键、版本、操作、原始输入、核心版本和有效 UTC 时间，再将完整 `response` 子树与 Java 最终信封逐字段比较。参考来源仍为 `java-direct`，不能计入真实 PC BFF 覆盖；本机目标处理的是 PC 操作入口。`scripts/reference-test-workflow/mappings/pc-java-*.json` 分别列出 25 个现占星、14 个历史占星和 9 个分析样本，原 JDN 映射保持独立。

需要多份录制或多个候选运行进程时，使用 `--reference-plan <计划.json>`，不得与单录制选项混用。计划中的路径相对计划文件所在目录，`selectedCases` 可明确选出已完整校验的混合录制中的一部分；省略时比较整份录制。每份录制都独立验证两种哈希、映射与运行进程，并保存逐例响应和身份检查日志。例如，下面的占位值需要替换成实际文件、哈希与 PID 身份：

```json
{
  "version": 1,
  "recordings": [{
    "file": "reference.jsonl.gz",
    "fileSha256": "<64位文件散列>",
    "contentSha256": "<64位解压内容散列>",
    "mapping": "mapping.json",
    "mappingSha256": "<64位映射文件散列>",
    "origin": "http://127.0.0.1:9998",
    "identity": "candidate-identity.json",
    "selectedCases": [{"suite": "jdn", "id": "D1"}]
  }]
}
```

`reference-final` 门的 `full` 必须覆盖登记的 61 条已知样本：Java JDN 13 条、现占星 25 条、历史占星 14 条和分析 9 条；全部使用相应的 `java-direct` 来源、套件和用例身份，且须实际通过。分析样本取旧 PC 输入的 `params` 直发参考端 `/astroextra/analysis`，不冒充 PC BFF 回包。本机 PC operation 协议仍可用上述映射与这九条 Java 结果逐例对照，并由独立协议测试覆盖；Java 直连不能计入真实 PC BFF 来源。旧 Spring PC 宿主已按用户确认退役，旧九条夹具中五条曾由直接 Python 结果替换，不能视为九份完整 BFF 回包。依据和范围见[覆盖来源生命周期记录](../verification/2026-11-17-reference-coverage-lifecycle.md)。这 61 条不等同全部技法或 258 个来源锚点。`--gate reference-final` 可以诊断已选录制或案例，但不表示 full 全部入口通过。参考运行包与源码构建关联未证实时，结果继续保留该限制。

另一个 full 必需门 `reference-techniques` 按 `docs/verification/reference-technique-coverage.json` 逐来源核对真实最终 HTTP。使用 `--technique-plan <JSON>` 提供 `version: 1`、工作区相对 `coverage`/`inventory` 路径及其 `coverageSha256`/`inventorySha256`、回环 `origin` 和上述格式的候选 `identity`。未配置时 blocked，来源遗漏时 incomplete，不能用原 61 条替代全部技法覆盖。录制和重放分别使用 `scripts/audit/record-technique-http.mjs --plan <参考计划> --output <新.json.gz>` 与 `scripts/audit/replay-technique-http.mjs --plan <候选计划> --output <新目录>`；前者只调用参考端，后者实际调用候选 HTTP，并保存逐例请求/响应。完整原始与解码响应、源码/进程/输入散列必须可核对；参考运行包与源码的构建关联未证实会单列限制。数值、缺失/null 和数组顺序按已审阅完整比较规则处理，不以本机输出生成期望。当前接入与未完成范围见[逐技法验收记录](../verification/2026-11-17-reference-technique-validation.md)。

PostgreSQL 门默认 `blocked`，不会连接数据库。只有专用临时容器已准备好并能被验证时，才同时提供 `--allow-postgres-reset --postgres-config <配置.json>`。配置版本为 1，包含容器完整 `containerId`、`createdAt`、`imageId`（`sha256:...`）、随机十六进制 `fixtureToken` 及按每个登记文件给出的 `files` 环境变量对象；该 token 必须等于容器标签 `org.horosa.reference-test-fixture`。数据库目录必须由 tmpfs 提供且无覆盖的持久挂载，所有端口必须仅绑定 `127.0.0.1`；每文件运行前后分别核对容器身份，并比较容器内和回环连接的 PostgreSQL 集群 ID。普通文件配置的 URL 必须指向允许的回环端口、`horosa_test` 用户和 `horosa_test_` 命名库；多个 URL 的文件须提供全部地址。既有 quota/trial 四个文件使用固定 15432/15433 合成凭据，只在源码哈希与已审阅版本一致、相应容器端口及数据库集群已核对时启用，对应 `files` 对象分别为 `{"HOROSA_TEST_QUOTA_DB":"1"}` 或 `{"HOROSA_TEST_TRIAL_DB":"1"}`。须事先按各用例准备专用数据库及不同迁移状态；一处未确认或运行失败即不能记为通过。不要将开发或用户库用于这些测试。

真实 WebView IPC 仍为环境门。准备可复核证据时应记录目标进程 PID、启动时间、程序路径及哈希、启动和结束状态；逐例保存输入、实际调用的 IPC 命令、原始响应、对应参考录制与散列、全树比较及失败或跳过；记录运行环境和证据文件的 SHA-256。命令包装器单元测试不能代替真实 WebView 调用，当前门尚不自动消费这份证据，保持 `blocked`。其他缺环境的门同样说明原因，不能靠脚本存在或历史报告通过。原有 `pnpm test`、`test:maintain` 和其历史账本保持独立；`pnpm verify` 的旧总览允许 SKIP，不能替代严格 `full` 结果。

## 按能力组织测试

测试文件按业务能力、验证层次和运行环境组织，避免每次版本升级或修一个问题就新建文件。同一能力的回归优先追加到已有套件的 `describe`，名称说明行为和触发条件；参考版本留在分段、资料和来源记录中。

- 模型与协议：纯计算、序列化、参数和状态机；优先使用 Node 环境。
- 界面行为：实际渲染、可访问名称、键盘与用户交互；使用界面环境及相应 setup。
- 来源契约：原版哈希、参考回包、金标和资源边界；保留来源、种子、精度和失败诊断，不能用静态检查替代行为验证。
- 集成验证：原生服务、浏览器监听、PostgreSQL 和端到端流程；按现有隔离入口显式运行，默认范围不替它们作保证。

只有环境、mock、模块或全局状态的生命周期需要隔离，或已有套件过大且职责可以清楚拆分时，才新建文件。400–800 行是复核套件规模的提示，不是删用例的门槛；运行很慢的金标分片可保留独立文件以分摊耗时。带文件级类型指令、模块 mock 或全局偏好写入的文件，合并前必须验证这些边界。

测试目录入口：

```powershell
pnpm test:maintain -- catalog
pnpm test:maintain -- catalog --domain ai
pnpm test:maintain -- catalog --report .scratch/cards-test-system/after-merge.json --json
```

`catalog` 复用 Vitest 的环境分类，按领域、层次和环境统计文件；可选读取 Vitest JSON 展示实际用例、跳过状态和耗时。静态声明数不等于参数化展开后的用例数；合并线索仍须人工核对。报告的文件观察时段不能相加为总耗时，单次对比只代表该次机器、缓存与负载。

2026-11-15 的合并记录位于 `scripts/test-maintenance/suite-migrations.json`：每个原文件对应新套件及独立分段，并保存当时源码与测试主体的摘要。摘要是迁移时的证据，后续合法修改测试时应保留来源关系，不能把旧摘要当作永久冻结断言。`test:maintain run` 接受这些旧文件路径并定位新套件，`recheck` 按目标去重复跑；`test:tech` 的业务及 focus 选择也识别旧名。直接给 Vitest 传已删除路径不会自动跳转。账本继续保留原问题，改名和套件通过不会自动退役历史问题。历史文件可在新套件对应分段完整通过、输入指纹可信且未变化时，用 `review --category verified` 明确核对；复核事件保存来源、目标和分段依据。

合并验收必须对比：测试主体、实际展开的用例名与状态、环境和局部 hooks、来源资料、专项与全量结果。移除旧文件前保存准确对应表；不得通过改后缀、排除配置、批量 skip 或更新金标来减少数量。后续优先按目录中同能力的文件补回归；复核 skip/todo 的业务原因，并使用实际报告检查慢项。

## 测试维护账本

`pnpm test:maintain` 将发现、执行、归因线索、复跑和人工复核连接起来。盘点覆盖 Git 管理及非忽略的新文件，按路径识别 Web、云端、脚本与 Rust 测试；其他疑似测试标为 `manual-scope`，需要按项目实际入口单独执行。Rust 文件按测试位置和内联标记统计，不代表静态扫描识别了全部宏生成的用例。`skip`、`todo`、`only` 只作文本线索，可能命中注释或字符串。

```powershell
pnpm test:maintain -- scan                         # 盘点、显示排除项和工作区变更计划
pnpm test:maintain -- changed                      # 按 HEAD 与工作区选择并实际运行
pnpm test:maintain -- run --suite web --full --workers 4
pnpm test:maintain -- run --suite all --full        # Rust 与其余门禁并行运行
pnpm test:maintain -- run --suite all --full --serial # 资源吃紧时串行执行同一范围
pnpm test:maintain -- progress                    # 最近一轮的实时文件进度
pnpm test:maintain -- progress --run 运行标识 --json
pnpm test:maintain -- run --suite cloud --workers 2 -- backend/cloud-node/test/health.test.ts
pnpm test:maintain -- recheck --limit 5 --workers 1 # 按最近观察时间轮转旧问题
pnpm test:maintain -- report                       # 待解决与待重验项；--all 或 --json 查看更多
pnpm test:maintain -- review --id 问题ID --category outdated --evidence '需求变更的依据'
```

`run --suite all --full` 依次执行 Web、云端默认测试及类型检查、工具 Node/Python 测试和离线 Rust workspace 测试，各门分别采集运行前后的输入指纹。Python 工具门禁只对子进程启用 UTF-8 模式，避免 Windows 系统编码误读仓库与子进程输出。单独 `run --suite tools --full` 不包含 PowerShell/Pester；`run --suite rust --full` 需要本地已有 Cargo 依赖，未联网下载，测试失败后继续执行其他目标并返回失败。浏览器监听测试、PostgreSQL 集成测试、其他 `manual-scope` 和未映射改动不在自动范围内。`changed` 对未知改动、没有选中可运行测试、未完成的限量复跑使用非零退出码；关联测试也可能漏掉动态导入或数据依赖，不能替代全量和专项测试。

每次运行将独立事件写入 `.artifacts/test-maintenance/events/`，不会覆盖已有事件；`report` 汇总失败、跳过、文件加载失败和进程错误，错误分类是线索，需要结合原始堆栈与业务依据判断。命令输出保留完整堆栈；账本保存简短首行、复跑范围及文件/用例耗时。输入指纹覆盖 Git HEAD、工作区状态与被修改/未跟踪文件、Web 测试资料、Node 版本及平台；它**不证明**忽略的依赖目录、环境变量、外部服务或数据库状态没有变化。事件被删除、损坏或丢失时不再具有完整历史，请备份事件目录并注意其中可能含测试错误摘要。

Web 默认使用保留逐文件隔离的原生线程池，worker 按可用 CPU 的 75% 和内存预算选择，最多 12 个，至少保留两个逻辑 CPU 的余量（单核或双核环境执行一个 worker）。`test:tech` 和 `test:full` 可用 `--workers N` 覆盖。`test`、`test:maintain`、`test:health` 和 `test:timing` 在 `.artifacts/test-maintenance/runs/run-*/` 保留逐文件进度与 JSON。`progress` 只读展示计划、已完成文件、未收到结束的文件和慢项；`complete` 表示计划文件已经结束，只有 `ok` 且原命令退出成功才可称为通过。中断或输出尚未产生时显示部分结果或准备状态，不能关闭旧问题；下一次完整运行仍执行全部默认文件。记录可能包含失败堆栈和测试内容，按本地测试制品管理。

全工作区运行先启动 Rust，再执行 Web、云端和工具门禁，等两个分支都结束才汇总退出码。Rust 输出保存在启动时显示的 `cargo.log` 路径。并行时 Rust 默认使用两个编译任务、四个测试线程，可通过 `CARGO_BUILD_JOBS` 和 `RUST_TEST_THREADS` 覆盖。Windows 测试使用 `target/workspace-test-artifacts/`，并共享 `target/` 的编译缓存，避免覆盖正在运行的本地服务程序。

同一用例或明确的文件加载错误在当前运行中实际通过、进程成功且前后输入指纹一致时，历史问题才会自动标为已复测；工作区之后变化会重新标为待重验。局部复跑、测试消失、同名用例有歧义、外部报告、输入变化或进程异常都不会自动关闭问题。手工 `review` 可记录 `outdated`、`product`、`environment`、`uncertain` 或有明确依据的 `retired`；复核只追加记录，不改断言或删除文件。历史清单以文件级待复核导入，不伪造单个用例结果，也不会覆盖之后的复测：

```powershell
pnpm test:maintain -- import-files --suite web --manifest docs/verification/2026-11-13-web-legacy-failure-files.json
```

上述清单对应 2026-11-13 的 214 个失败文件和 445 个失败用例，其中有两份文件加载失败；部分文件随后已经修改或复跑，数量不是当前失败总数。清单是旧 Vitest 缓存导出的线索，需在当前输入上重新验证；相同清单重复导入会被忽略。文件级历史信息不足以证明原来失败的用例仍在，即使文件复跑通过，也必须对照原始清单及当前测试确认覆盖，再用 `review --id 问题ID --category verified --evidence '核对依据'` 记录；该确认要求当前工作区指纹与可靠复跑一致。其他 Vitest JSON 报告可通过 `import --suite web|cloud --report 文件 --exit-code 原进程退出码` 导入，但外部报告没有可信的运行前后输入信息，不能用于自动关闭问题。

## 自动触发

本工作区可用 `pnpm test:maintain -- install-hook` 安装 Git `pre-commit`。普通提交读取 Git 索引，显示暂存范围并执行 `check:sharing --staged`，检查异常由钩子提示。已安装的钩子直接调用仓库脚本，更新代码即可使用。具备自定义钩子的工作区按现有配置整合。

使用 `pnpm test:maintain -- scan` 做全库盘点，使用 `pnpm test:maintain -- recheck` 复跑历史问题并记录输入指纹。需要复现先前的限时提示时，执行 `pnpm test:maintain -- hook --history`，它会在暂存检查后对当前工作区限时复跑一个旧文件。关闭历史问题仍依据可信复跑和人工复核。

仓库远端为 Codeup；尚未确认存在已启用的云效流水线。接入时可在 Flow 选择该代码源，开启[代码源触发](https://help.aliyun.com/zh/yunxiao/user-guide/code-source-trigger)和[定时触发](https://help.aliyun.com/zh/yunxiao/user-guide/timing-trigger-pipeline/)，在具备项目 Node、pnpm、Python 和 Rust 工具链的构建环境依次运行 `pnpm test:maintain -- scan` 和 `pnpm test:maintain -- run --suite all --full --workers 4`。失败仍须保留非零结果；配置失败后仍发布 `.artifacts/test-maintenance/events/` 为制品或持久缓存。运行前恢复历史、运行后保存；应限制同一账本的流水线并发或可靠合并事件，避免缓存最后写入者丢失其他运行记录。无历史时是首次观察，不代表历史问题已解决。不要把指南误当作已经配置或验证的远程自动化。

## 范围

| 范围 | 主要位置与检查 | 边界 |
| --- | --- | --- |
| Web 单元与界面 | `web/tests/`；`pnpm typecheck`；`pnpm test:health`；`pnpm test:changed` | 默认前端测试排除自行监听端口的浏览器测试；变更筛选可能漏掉动态依赖、资源、文本扫描和后端影响 |
| 云端 Node | `backend/cloud-node/test/`；`pnpm typecheck:cloud`；`pnpm cloud:test` | 默认不执行 PostgreSQL 集成测试；云端测试可能使用临时回环监听或子进程 |
| Rust 计算与服务 | 各 crate 的测试与金标；`pnpm verify:slow` 包含部分慢检查 | 按所改 crate、数据和协议单独选择，不由前端健康报告覆盖 |
| 契约与工具 | `scripts/tests/`；`pnpm check:contract`；`pnpm verify` | 契约与静态检查不代替运行时测试；`verify` 的 SKIP 不等于通过 |

数据库集成测试可能重置其目标数据库。先按具体测试要求准备专用隔离数据库，再显式设置 `HOROSA_RUN_PG_TESTS=1` 和对应的测试连接；绝不能指向开发或用户数据库。`pnpm typecheck:cloud:all` 还检查集成测试的类型，不需要因此运行或重置数据库。

## 日常流程

1. 修改前确认共享入口、行为依据和对应回归。布局调整可引用同版本、同入口的参考证据。行为或结果有变化时，从受影响的入口重新用同一输入对照，并更新仍适用的断言。
2. 迭代时直接跑相关测试文件。连续编辑可用 `pnpm test:tech bazi --focus offline-nongli --watch` 按技法监听，或用 `pnpm --dir web test:watch tests/astrodata-dev.test.ts` 指定文件。技法监听复用同一 Vitest 进程，在终端显示结果，新增测试文件后重启监听以重新选择范围。复用已运行的 Vite 预览和后端。改动稳定后，在内置浏览器集中复核受影响的主流程、边界和视口，按需覆盖主题、键盘、触摸与减少动态效果。只有需要比对或留证的状态才截图。
3. 提交前选定当批的回归范围并执行一次。已知能力用 `pnpm test:tech <能力>`，例如 `pnpm test:tech xuanshi`。跨模块时用 `node scripts/test-technique.mjs --changed --plan` 查看选择，再运行 `pnpm test:changed`。它只扫描 Web 和相关共享输入，单改测试文件时直接执行；源码或测试辅助模块变化时反查 import 关系。可用 `--related` 显式补查测试依赖。删除源码、共享配置和资源变化仍回退全量，动态入口、文本扫描和后端影响按对应门禁验证。工作区还有其他批次时，根据当批路径显式选择受影响的测试。全量测试、构建和 Rust 编译按本机资源安排，避免在同一机器上同时运行多个重任务。[快速测试与耗时记录](../verification/2026-11-13-fast-test-feedback.md)
4. Web 改动执行 `pnpm typecheck`。确认动态导入、分包和资源引用时，运行 `pnpm build:check`，以生产模式处理入口和 CSS，并在内存核对 HTML、入口 JS、CSS 与 Service Worker。涉及压缩、离线资源生成、发布配置或交付时，运行完整的 `pnpm build`，验证离线控件、压缩和生产产物写入。共享 UI 和主题沿用本文开头的令牌及全量共享检查和提交时的暂存检查。涉及协议、计算和数据库时，执行对应契约、参考回放、Rust 和集成套件。
5. 集成前、较大改动后及定期运行前端完整默认套件。分片时核对所有分片的退出码；全工作区或参考端验收沿用对应的完整入口。下列健康检查用于记录实际范围、通过与失败，便于接着排查。

```powershell
# Vitest 文件过滤条件；可传多个文件条件。
pnpm test:health -- -- tests/astrodata-dev.test.ts

# 前端默认全套；可按机器负载限制 worker。
pnpm test:health -- --full --workers 4

# 保存完整汇总到不存在的文件；父目录必须存在。
pnpm test:health -- --save ./test-health-summary.json -- tests/astrodata-dev.test.ts

# 检查已有 Vitest JSON 报告；退出码必须来自生成该报告的同一次执行。
pnpm test:health -- --report web/.vitest/json/output.json --exit-code 0
```

`test:health` 自行运行时禁用监听端口浏览器测试、快照更新和 `test.only`，使用 Vitest JSON 与进程退出状态汇总通过、失败、跳过和待办，并列出未执行或未完成的用例。分类只按错误文本给出排查线索，不判断测试是否过时或代码是否有 bug；文件加载失败也会列出。空结果、全跳过、存在未完成用例、报告异常、测试或进程失败均返回非零。外部报告没有原进程退出码时也返回非零，因为报告自身未必包含未处理异常；不要猜测或补填退出码。`--save` 只创建新文件，不覆盖已有文件；保存完整的分类与用例清单，但不包含原始错误堆栈，请保留命令输出或重跑单个测试查看详情。其中 Git 状态是**生成摘要时**的信息，不证明生成原报告时或运行期间源码没有变化，外部报告尤其需要结合其来源核对。健康检查工具自身的测试纳入 `pnpm verify`，但此门禁不运行前端全套测试。

## 旧测试归因

先重跑失败文件，查看断言和当前实现，再对照行为依据，选择处理方式：

- 当前行为符合既定要求，而断言依赖已删除或已改名的入口：更新测试并保留原本需要保障的行为。
- 行为与要求不一致：修复产品代码，保留能发现问题的断言。
- 测试替身、测试环境或外部依赖不完整：补齐正确的测试条件，再复测。
- 业务依据不明确或需要隔离资源：记录待确认项；不要删除测试、批量跳过、更新快照或按现有输出直接改期望来制造通过。

2026-11-13/14 的失败清单是历史线索；11-15 已完成后续修复与全量复跑，不能继续把旧数量作为当前失败状态。当前改动的测试范围、用例守恒、耗时和限制记在[卡片与测试整合验证](../verification/2026-11-15-cards-test-consolidation.md)，此前接口与界面修复见[测试修复记录](../verification/2026-11-15-test-repair.md)。每次结论应带生成时间、命令、退出码和实际范围；工作区继续变化后按账本指纹重新判断。
