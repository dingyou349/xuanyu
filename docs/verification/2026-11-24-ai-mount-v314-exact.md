# 星阙 v3.14 AI 挂载逐字验收

参考前端使用星阙 v3.14.0 标签指向的 `b22bf2d0310a779ed9d4d3b5c55071dc0130c43f` 源码编译，直接调用原版挂载、排盘和存盘函数。后端使用同一发布包中的 Java 和 Python，静态资源随该包提供。静态目录的 `build-info.json` 单独标记 `18832889c37bb80eda9211a2b617a3839ae29012`，正文来自上述固定源码的无界面构建。所有输入均为合成数据。[星阙 v3.14.0 发布记录](https://github.com/Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows/releases/tag/v3.14.0)

## 覆盖和证据

- 目录包含 65 个命盘入口、25 个事盘入口，按键去重后为 88 项。
- 正文录制包含 90 个目录基准、90 个来源或参数变体和 18 个历史差异复核用例。每个目录入口都有一条基准和至少一条正文不同的有效变体。
- 命盘变体涉及第二档案、黄道和宫制、档案角色互换和八重合男方选择。事盘覆盖晚子时、人工输入、完成找局后保存、打开结果后挂载、缺少已存原局。三式等仅按占时起课的变体同时核对日界和时支。
- 用例要求完整正文，逐字核对所有行、空行、标点及行序。校验参考正文 SHA-256 后运行候选，并断言候选选中了同一个档案、存盘或起盘条件。切换来源时检验前一个结果不会进入新来源层。
- 用正式发送构建器生成 `messages`，在流式客户端发出 HTTP 请求时拦截并逐字比较消息数组。两组派生盘汇总和一组合盘超过发送预算，单独验证裁剪标记及保留的逐字前缀。三组的完整挂载正文也已比较。模型调用在本地拦截。
- 参考请求记录保存在本机固定目录 `target/reference-ai-mount/http.json.gz`。提交中的可运行正文夹具为 `web/tests/fixtures/ai-mount-bodies-v314.json.gz`，其中的 `provenance.httpArchiveSha256` 指向完整请求和回包记录。

本次录制的来源摘要可用于核对夹具。

| 项目 | 值 |
| --- | --- |
| 参考提交 | `b22bf2d0310a779ed9d4d3b5c55071dc0130c43f` |
| Windows 发布包 SHA-256 | `7834eab029a6a02e44b01dbb835024de19c5b254c760a50be8ffe48885a84c3f` |
| 前端验收构建 SHA-256 | `a373653d72e7dfec16e4bda2b4c6d95bc0cfca8ed8c7d3f41027eab7d4401ee3` |
| 参考 Java 类包 SHA-256 | `a3a3ccbdf0a969b02387b1fa3eff3d77c9b61626af49280777c8bb5032cdaefe` |
| 246 个参考 Python 源文件归一化树 SHA-256 | `7310e0ae909b8cc965cb4263d82c35902ed386b901e84d1fe58e01f4736731c1` |
| 正文录制压缩文件 SHA-256 | `e878e43866339e8558c48e96cdeba81043d390d86a17065911e178d9966a448b` |
| 完整请求记录压缩文件 SHA-256 | `ced6520345ca46a2a47c1dc4d396b25b79382ad5ef896542c7b64ba69aded7cb` |
| 本次候选 `target/release/horosa-service.exe` SHA-256 | `2a386627cbabc41984fdad7ccf97610bccd3f58831a3f9ed5e41c839cae68d2e` |

完整回包记录包含每次请求的明文参数、传输摘要、状态、原始响应及可用的解码响应。重录时进程标识及加密载荷随运行而变，以录制记录中的逐项正文摘要复核确定性。全程使用参考端生成的内容。

## 一键回归

本地 Rust 服务和网关就绪后，从仓库根目录运行以下命令。默认读取已提交的参考录制并连接 `http://127.0.0.1:8092`。

```powershell
pnpm test:ai-mount
```

门禁要求 198 项全部通过，失败、跳过、待办和取消均为 0。运行报告和逐项结果写入固定的 `target/reference-ai-mount/`。

重新采集时，在星阙参考仓库准备 `v3.14.0` 标签的前端代码和该版本锁文件对应的依赖。默认使用与本项目同级的 `Horosa-Web-App-comprehensively-improved-Windows`，也可设置 `HOROSA_REFERENCE_REPO`。从 `Horosa-Setup-3.14.0.exe` 中取出 `app-64.7z`，只解压其 `resources/rt/` 到 `target/reference-ai-mount/runtime-v314/`。可用 `HOROSA_REFERENCE_RUNTIME` 指定其他已解压路径。发布包文件名和摘要见[星阙 v3.14.0 发布附件](https://github.com/Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows/releases/expanded_assets/v3.14.0)。

在三个不同终端分别运行 `./scripts/audit/start-ai-mount-reference.ps1 assets`、`./scripts/audit/start-ai-mount-reference.ps1 python` 和 `./scripts/audit/start-ai-mount-reference.ps1 java`，先启动 Python 再启动 Java。就绪后重新录制并验收。

```powershell
pnpm test:ai-mount --record
```

录制器检查参考源码树、Python 源文件树、Java 类包、监听进程及业务回包。参考 Java 使用对应 Python 服务和专用缓存目录，禁用跨运行计算结果缓存。三个服务由 `scripts/run-owned.py` 管理，完成后在各终端结束任务并确认 `18004`、`18899`、`19999` 已释放。

## 既有历史套件

历史实时套件复跑为 39 项通过、19 项失败、0 项跳过，详细结果保存在 `target/reference-ai-mount/historical-v3132.json`。下表对应旧检查点和现行版本的复核。旧夹具继续保存原始数值和行序，现行逐字回归使用新录制。

| 历史套件 | 失败数 | 对照 v3.14 |
| --- | ---: | --- |
| 本命占星 | 1 | 使用同一北京生辰与原存档度分坐标重录，核对平行星体、气候带、盘面细节及全段顺序 |
| 主限法盘与外行星回归 | 2 | 使用同一生辰重录默认主限法盘和外行星回归，核对行序和时区 |
| 量化盘 | 4 | 同一来源重录默认、赤经、赤纬和宇宙生物学四档 |
| 法达、行星年龄、星历、回归轴 | 5 | 四项分别重录同一输入的现行正文。旧套件仍保留本命对象结构和四项共用计算的断言 |
| 年龄推进点与界推运 | 4 | 同一来源分别重录默认、等速合相和月亮精确界推运，测试真实发送路径 |
| 主限法盘原始载荷 | 3 | 同一出生和目标时刻复核 Ptolemy 顺向、Placidus 逆向及自定钥匙率逆向。弧算法与日期年长按星阙存档字段传入，宫制、时间、钥匙率及方向从挂载设置传入。旧直接计算保留 `oobDelta` 原始精度断言 |

Web 单元测试另有结果外壳和帮助控件登记的 4 项已知失败。
