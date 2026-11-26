# 0.3.0 匿名排盘、本地档案与云端副本验证

验证时间：2026-10-03，本机 `codex/modules-ai`。0.3.0 已完成本批实现、自动检查、生产网页及 Android / 鸿蒙模拟器验证，Task 6 与最终整分支审查仍由控制器执行。可审查摘要在 [结构化结果](anonymous-local-cloud.json)，资源逐文件校验在 [原生资源清单](native-assets-0.3.0.json)。本批是档案与平台基础能力，桌面全部功能迁移仍未完成，也未部署或发布到商店。

## 行为与范围

已接入的计算无需登录；结果在明确保存前是临时状态。用户可保存到此设备，保留完整参数、结果、核心版本、计算时间、命盘/案例类型、备注和 JSON 设置；本地档案支持回看、搜索、备注编辑、删除、备份及导入。登录、退出和切换账号不会删除本地档案。登录也不会自动上传，云端副本由用户明确保存，结果与本地保存分别报告。

云端 CRUD 继续要求登录并绑定账号。保存操作 UUID 相同、完整内容相同的重试返回原记录；内容不同返回 `SAVE_CONFLICT`。备注修改携带期望 revision，过期 revision 返回 `CHART_CONFLICT`，不会覆盖新内容。AI 账号任务、购买与管理权限保留原有边界。

生产浏览器缓存仅限同源静态应用壳和构建资源，允许已保存本地档案离线重开。API、登录、支付、AI、非 GET 请求不缓存；查询参数和非应用资源不扩大缓存范围。开发网页和原生随包 WebView 不注册该 service worker。离线回看不代表离线计算；计算和云端仍需要网络。

PC 来源矩阵含 47,059 个静态锚点，当前 verified 为 0，全部保持 pending。锚点数不代表独立功能数。来源、参数、输出与操作、恢复语义、对照样例及三平台证据都齐备后，才能逐项改为 verified。见 [PC 对照说明](../parity/README.md)。

## 自动检查与真实交互

| 检查 | 结果 | 本地原始证据 |
| --- | --- | --- |
| 后台隔离构建 JUnit | 251 / 251，0 failures/errors/skips | `.data/verification/task-6/backend-full.log` |
| Web Vitest | 23 文件，253 / 253 | `web-full-latest.log`，使用 `--maxWorkers=2` |
| Web typecheck / production build | 通过 | `web-typecheck-latest.log` / `web-build-packaging.log` |
| 启动、同步等 Python 检查 | 68 / 68；后续变更另有对应配置回归 | `scripts-full.log` 及 focused RED/GREEN 日志 |
| Android JUnit | 18 / 18；最终 assembleDebug 成功 | `android-publication-green.log` / `android-build-packaging.log` |
| Harmony Hvigor | 最终 debug 构建成功，96.760 秒 | `harmony-build-packaging.log` |
| 真实 API | 13 项通过 | `api-integration.json` |
| 360px 生产浏览器 | 11 项通过，另有返回关闭保存弹窗检查通过 | `browser-integration.json` / `browser-final-back.json` |
| 两端原生取消/返回键 | 各 6 项通过 | `android-native-smoke.json` / `harmony-native-smoke.json` |
| 两端原生重启/账户切换/云端 | 各 9 项通过 | `android-native-cloud.json` / `harmony-native-cloud.json` |

API 检查使用真实固定核心匿名计算，并验证未登录云端读写拒绝、metadata、重试、409 冲突、其他身份不可读、乐观修改、过期修改不覆盖以及本批云记录删除。

浏览器检查使用实际生产 dist 和同源 API 代理。360px 下完成明确保存、备注搜索、断网重载后打开完整结果、备份重复导入、登录保留待保存结果、登录不上传、明确云保存、账号隔离、本地保留和无整页横向溢出；浏览器没有页面错误。额外返回检查验证保存弹窗关闭且本地记录不变。截图：

![360px 生产浏览器断网重开本地结果](images/0.3.0/browser-offline-result-360.png)

## 原生系统文件往返

Android 为现有 `Pixel_2_API_30` / `emulator-5556`，WebView Chrome 83.0.4103.106；鸿蒙为现有 Pura 90 / `127.0.0.1:5555`，系统 OpenHarmony-6.1.1.125、ArkWeb Chrome 132。使用 ADB / HDC 的实际系统选择器界面，没有清空应用数据、增加文件权限或改用任意路径桥接。调试检查只用于本机受控模拟器，鸿蒙设置绑定 `BuildProfile.DEBUG`，release 为 false。

两端分别通过真实匿名排盘并明确本地保存，保存小盘 JSON 备份 240,298 bytes。随后仅删除本批自建的小盘，通过系统选择器重导入，完整本地记录与原始对象一致；实际导入字节与实际导出文件一致。这里的完整对象包括 params、result、coreVersion、calculatedAt、notes、settings 和本地元数据。

| 平台 | 小盘备份 SHA256 |
| --- | --- |
| Android | `80c61ccf3a24e4bd1928184dde46554acc39058bda97804ff2d9ac7e44a3497d` |
| Harmony | `83b7d100770344f855321510f3931f592a0e8de67c186e6dde7016c239971a4f` |

近上限样例是明确登记所有权的 UTF-8 JSON 备份，52,428,799 bytes，即 50 MiB 减 1 byte。它含同一真实小盘和一个专用 legacy throughput 案例，带中文/emoji 首尾标记及可独立验证的填充内容。两端真实系统保存、选择并导入，实际 UI 显示导出成功及导入 1 条/跳过 1 条/冲突 0；原始预期元数据、填充模式、完整 raw 内容和实际恢复的记录均一致。导入前只删已登记的大案例，保留小盘及其完整内容。

| 平台/操作 | 字节 | 计时（含本次选择器交互与观察开销） | 验证 |
| --- | ---: | ---: | --- |
| Android 最终导出 | 52,428,799 | 124.817 秒 | 2,134 个实际 archiveWrite 数据块；实际 provider 文件 hash 等于生产者字节 |
| Android 导入 | 52,428,799 | 110.864 秒 | 2,134 数据块；原 provider 文件完整读回、完整案例恢复 |
| Harmony 导出 | 52,428,799 | 183.592 秒 | 2,134 个生产者数据块；实际 native saved 响应，后续 provider 完整读回验证 |
| Harmony 导入 | 52,428,799 | 87.807 秒 | 2,134 数据块加 1 空 EOF 消息；完整读回和案例恢复 |

所有最终操作低于 15 分钟。Android 导入来源文件 SHA256 为 `e56558b04cd4d2d35bcd2765e6ec638602ab7e042a85bf522519ef42fd3624a1`，最终重新导出为 `d9bc7f9068a9f32fb6297209ff69d8da3396edfe3ea7c3fc1c98197ae5c0bd60`；备份 `exportedAt` 不同，完整 records 仍相同。Harmony 双向 SHA256 均为 `e1104366a7884cb65b7cc2a4b9094fa460a706c028011d22f032fcb3c19104c9`。两端案例 raw 均为 52,188,147 bytes，SHA256 `c5001c5b22c588c59afd8490c36f0557b1cdc86bc8e7aab3a75302ee5e46f7fc`。

Android 导出观察保留原桥接对象及回调，仅记录真实 archiveWrite；导入观察保留 TextDecoder 的原始参数，分块传到宿主比对。Harmony JSProxy 方法不能可靠覆写，因此导出观察采用实际生产者的 UTF-8 编码字节与 native saved 响应，再用实际选择器导入的 archiveRead 全字节及 hash 证明 provider 内容。没有把模拟桥接或编译成功当作实际文件往返证据。

协议仍限制一个活动传输、24 KiB 原始块、50 MiB 文件、120 秒选择器、60 秒空闲和 15 分钟总时限。原生导出关闭资源后才成功；严格 UTF-8/完整备份验证后才启动本地导入事务。实际验证了导入选择器取消且数据库不变；其他故障、超时及晚回调边界有自动回归，未逐一声称全部 document provider 上的真实故障注入。

## 重启、离线、返回与账户

两端实际系统返回先关闭登录弹窗，再关闭保存弹窗，随后才退回档案页面；每一步本地完整记录都不变。断网模拟后重新加载随包页面、打开本地档案与完整命盘结果成功，Android 412 CSS px、Harmony 378 CSS px 下无整页横向溢出。

真实 UI 登录 A 保留待保存结果且云列表不自动增加；明确保存后 A 能回看自己的云结果。退出后登录 B，B 云列表为空，本地原始完整档案保留；最终两端退出登录。所有本批云记录通过所属账号删除、测试会话撤销。

最终 0.3.0 产物再以 `install -r` 安装并重启，两端 getPlatform 与包管理信息均为 0.3.0 / code 3，加载最终 `index-Cne0i8U7.js`，固定 origin 未改变，原始小盘仍完整，均已退出登录；两端请求主 API 返回 `UP` / `coreConfigured: true`。当前 Harmony 模拟器 `navigator.onLine` 报 false，即使实际 API 返回 200，因此该环境的网络提示不能独自证明 API 断开；离线验证使用明确网络禁用及页面重载。

![Android 最终安装后的本地档案](images/0.3.0/android-final-history.png)

![Harmony 最终安装后的本地档案](images/0.3.0/harmony-final-history.png)

## 集成发现与修复

本批每项修复都有具体原始失败、对应聚焦回归及重新验证，来源提交均早于最终产物。

| 提交 | 发现与修复 |
| --- | --- |
| `57eb673` | 0.3.0 版本一致化；启动器显式选择受限独立后台 JAR；生产 preview 显式配置 API 代理，保留 canonical JAR |
| `271651b` | 使用现有 BuildProfile.DEBUG 开启本机 ArkWeb 检查；release 设置 false |
| `eb4d0ef` | 实际生产浏览器 hash route 离线重载失败；只规范化 fragment，保留 query/API/non-GET 限制 |
| `719a83f` | ArkWeb 日志报 host 权限映射缺失；补齐必需的 port 字段，保留 scheme/host/path 及独立 -1/443 校验 |
| `e9805c2` | Chrome 83 拒绝最终 decode(undefined, options)；以无参数 decode() 做最终严格 flush |
| `e3bd264` | Chrome 83 缺少 Object.hasOwn 导致实际导入失败；改用原型 own-key call，保留去重/冲突与继承键语义 |
| `65173ff` | Harmony SDK 对空 Uint8Array 编码报 401；EOF 在实际关闭后返回规范空 base64 |
| `629cc2e` | Android worker 在结束 IO lease 前发成功回复，合法立即开始下一 IO 可触发 guard；在 finally 结束 lease 后才发布 |

Harmony 权限字段依据 [OpenHarmony 官方桥接说明](https://github.com/openharmony/docs/blob/master/en/application-dev/web/web-in-page-app-function-invoking.md)，并与本机 SDK 声明核对。临时原生诊断已移除，没有新增权限、域名、原生 action 或编码容错。

Android 首次大文件导入在 44,974,080 bytes 处收到 catch 失败，数据库未提交；没有取得该次完整异常栈，因此不能声称它被唯一归因于 IO 竞态。独立确定性 probe 保留生产成功发布代码及实际 drain，强制合法立即回调，在 chunk 和 picker-open 两条路径均复现 guard 异常；对应修复的 JUnit 与 clean APK 实际大文件重新验证通过。早先大样例准备器重复分配 50 MiB 缓冲导致 renderer 内存不足，以及观察器/选择器输入失误，均属于验证工具问题，未计为产品通过证据。

## 产物与来源

源码提交：`629cc2e67f48c1b1857a2d1bca991190b41772be`。产物/文档随后单独提交，所以 sourceCommit 有意早于产物提交。清单记录完整来源、源文件 hash、构建命令、证据日志 hash、核心与 PC 清单状态： [0.3.0 manifest](../../artifacts/0.3.0/build-manifest.json)。

| 产物 | bytes | SHA256 |
| --- | ---: | --- |
| [Android debug APK](../../artifacts/0.3.0/horosa-android-0.3.0-debug.apk) | 1,835,999 | `67895e6327c19bd30abac7f05ad0a6b98951a01a625e66922bd93992858133e8` |
| [Harmony unsigned HAP](../../artifacts/0.3.0/horosa-harmony-0.3.0-unsigned.hap) | 435,520 | `928d133b6861bea097f11d0bdf5dfa700f5f94ffa116a4c3b1ab61b998e41a31` |
| [Backend JAR](../../artifacts/0.3.0/horosa-backend-0.3.0.jar) | 102,958,174 | `cc5c58491057030815146659f5f21fe576eac7ee4753206a4139f86cd8142d35` |
| [Web ZIP](../../artifacts/0.3.0/horosa-web-0.3.0.zip) | 118,876 | `917fe4a4830d8f558a1abdc92b02ec9705c6b4e2af52000386035a3443633496` |

网页 dist 四文件与 ZIP 逐字节相等。Android / Harmony 各六资源与对应打包 ZIP 逐字节相等；相对 dist 仅有声明的 native config/build metadata 和 index 注入脚本/文本换行处理，其余 JS/CSS/service worker 字节相等。包版本由实际 package 元数据读取，同步版本来自 web package。

原 0.2.0 六文件和 canonical JAR 的全部 byte hash 保持原样。PC UI 2,604 文件加 license/notices 各 1 文件，共 2,606 逐文件 hash/size 与清单一致；原 PC HEAD `daab60ce05c8f0e78cc51b5e7974120f81aed79c` tracked clean。固定独立快照和原安装运行时各 14,942 文件完整对照一致，指纹 `90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30`，原 runtimeId `728c297ea833e233dd9940945cba07001f1cb9e1`。

## 留存、运行状态与限制

主 API 已恢复到原 `.data` 数据库和最新隔离 JAR；核心、生产网页与两台模拟器保留运行。四项服务全部按 PID、启动时间、可执行路径和本工程标记核对归属成功。主数据与核心 mongo 未清空。

仅本批两个原生大案例被删除，其他行完整指纹未变；Android 两个自建大文件删除，Harmony 三个自建大文件通过实际文件管理器删除，未删除原有用户文件。Harmony 文件管理器默认回收站留存 30 天，不能把界面删除称为物理擦除。两端真实小盘、浏览器本地小盘和小盘备份保留，供继续操作。

六个隔离测试账号的云库已审计为空，测试会话撤销。自动批准审查两次拒绝清理本批 `.data/verification/task-6/fixture-db`：一次为已核验绝对路径的递归目录删除，一次为单个自有数据库文件及空目录删除。工具只给出 `blocked by policy`，未提供更具体理由；没有执行删除，也未尝试其他删除方式。该 1,523,712-byte H2 fixture 文件离线保留，包含六个测试账号；主 API 已恢复主数据库。账号和 Token 仅存在忽略的私有本地证据，未提交。

调试 APK、模拟器接受的未签名 HAP、原生/provider 测试不代表真机签名、所有设备/provider 或商店发布验证。真实云端 AI、微信/支付宝交易、生产域名/托管、正式数据库迁移和上线仍未验证。控制器还需执行本批和整分支最终审查；桌面完整迁移继续按已批准计划推进。
