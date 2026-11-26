> **历史说明：** 下文记录已退役的 Spring 服务及当时的验证结果，不再是当前 Web 的启动说明。当前服务由 `cloud-node/`、`gateway/` 与 `rust/horosa-service/` 提供，参见[前后端协作说明](../docs/architecture/2026-11-08-frontend-backend-handoff.md)。

# Horosa 商业后台 · 0.3.0

独立 Java 17 / Spring Boot 3.5.6 服务，默认 `http://127.0.0.1:8088`。原 Windows 客户端、桌面运行时和商户密钥不属于本工程。所有成功响应为 JSON DTO；错误为 `{code,message}`。用户和订单 ID 为 UUID 字符串，金额为人民币整数分。

## 本地构建与启动

在项目根目录使用 PowerShell：

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-17'
& .tools/apache-maven-3.9.9/bin/mvn.cmd -f backend/pom.xml test
python scripts/prepare-backend-build.py --name isolated-package
& .tools/apache-maven-3.9.9/bin/mvn.cmd -f backend/target/isolated-package/pom.xml package -DskipTests
$env:HOROSA_DATA_DIR = "$PWD/.data/backend"
# 从私有运行配置设置下面两个变量，不把密钥写到命令历史或 Git：
# HOROSA_CORE_SIGNATURE_KEY，HOROSA_CORE_VERSION
& "$env:JAVA_HOME/bin/java.exe" -jar backend/target/isolated-package/build/horosa-mobile-backend.jar
```

Java 核心默认固定地址 `http://127.0.0.1:19099`，没有签名键时健康接口显示 `coreConfigured:false`，Java 排盘返回 503。Python 核心独立使用 `HOROSA_CORE_PYTHON_URL`（默认 `http://127.0.0.1:19089`），不需要 Java 签名键。核心断开 / 不合法响应返回 502，超时返回 504。上游 HTTP 地址、路径和签名键不会返回给客户端。`HOROSA_CORE_VERSION` 应设为导入快照的 fingerprint；没有自动查询桌面目录。

上游完整响应、客户端 JSON 请求与保存结果均限制 8 MiB，能容纳当前约 2.74 MB 的完整八字结果；超过上限仍拒绝，不允许无限增长。

本地 H2 使用文件数据库，默认 `./data/horosa`，建议显式设置上面的 `.data/backend` 目录。不要将数据文件提交到 Git。关闭服务前不要复制正在写入的 H2 文件。账号、会话、档案、商品、订单、权益和审计均持久化；同目录重启保留记录。

## 私有环境变量

| 变量 | 用途 / 默认 |
| --- | --- |
| `HOROSA_PORT` | HTTP 端口，8088 |
| `HOROSA_BIND_ADDRESS` | 默认 `127.0.0.1`，局域网调试显式设置 `0.0.0.0` |
| `HOROSA_CORS_ALLOWED_ORIGINS` | 逗号分隔来源，默认空；原生显式设置 `https://appassets.androidplatform.net,https://horosa.local` |
| `HOROSA_DATA_DIR` | 本地 H2 数据目录，`./data` |
| `HOROSA_CORE_URL` | 固定私有核心基础地址，`http://127.0.0.1:19099` |
| `HOROSA_CORE_PYTHON_URL` | 独立 Python 核心基础地址，`http://127.0.0.1:19089` |
| `HOROSA_CORE_SIGNATURE_KEY` | 核心协议签名键，空表示未配置 |
| `HOROSA_CORE_VERSION` | 核心快照版本 / fingerprint，默认 `unconfigured` |
| `HOROSA_CORE_TIMEOUT_MS` | 核心完整响应期限，30000 毫秒 |
| `HOROSA_AI_BASE_URL` | 服务端兼容接口基础 HTTPS 地址，空表示未配置 |
| `HOROSA_AI_API_KEY` | 服务端私有 Bearer 密钥，不发送网页或核心 |
| `HOROSA_AI_MODEL` | 管理员明确选择的模型，无假造缺省值 |
| `HOROSA_AI_PROVIDER_LABEL` | 客户端可见的服务商标签 |
| `HOROSA_AI_ALLOW_LOOPBACK_HTTP` | 默认 false；开发 fixture 才显式允许回环 HTTP，prod 始终拒绝 HTTP |
| `HOROSA_AI_TOKEN_LIMIT_FIELD` | `max_tokens`（默认）或 `max_completion_tokens`，只发送选定字段，值 2048 |
| `HOROSA_ADMIN_EMAIL` / `HOROSA_ADMIN_PASSWORD` | 首次启动创建管理员；不会将已存在普通账号升级为管理员 |
| `SPRING_PROFILES_ACTIVE` | 生产设 `prod` |
| `HOROSA_DB_URL` | 生产 PostgreSQL JDBC 地址，例如 `jdbc:postgresql://db:5432/horosa` |
| `HOROSA_DB_USERNAME` / `HOROSA_DB_PASSWORD` | 生产数据库凭据 |

CORS 默认不允许跨来源。原生应用使用上面两个固定 HTTPS 来源；开发可以显式配置 `null`，但 `prod` 启动会拒绝 `null`、通配符和非 HTTPS 来源。允许 GET / POST / PATCH / DELETE / OPTIONS 及 Authorization / Content-Type，使用 Bearer Token 而非跨来源 Cookie。

管理员密码遵守至少 8 字符且 UTF-8 至多 72 字节。首次创建后移除启动用管理员密码；后续存在账号不会自动重设密码。本批次没有找回密码、邮箱验证、多因素认证和后台管理员密码修改接口。仅配置 H2 本地演示商品，商品名包含“开发演示”；`prod` 不创建演示商品。

PostgreSQL 生产配置使用 Hibernate `ddl-auto:update`，空数据库可自动建表；本批次没有 Flyway 版本迁移。正式上线前必须规划备份、迁移流程、TLS 网关、数据库权限和共享节流存储。登录节流目前是单进程每 IP + 邮箱组合 15 分钟最多 5 次失败，重启会清空节流计数。

## 账号、排盘和管理

账号路径：`POST /api/v1/auth/register|login|refresh|logout`、`GET /api/v1/me`。访问令牌 15 分钟，刷新令牌 7 天；后台只保存 SHA-256 哈希。刷新旋转整个会话，旧访问令牌和刷新令牌失效。注销撤销当前会话；管理员禁用账号时撤销该用户所有会话。保护接口使用 `Authorization: Bearer <accessToken>`。

`GET /api/v1/modules` 无需登录，返回 39 项固定模块目录：`{kind,label,group,description,coverage,optionFields}`。字段元数据为 `{key,label,type,required,default?,min?,max?,maxLength?,choices?}`，每项 choice 是 `{value,label}`。整数选项的 choice.value 保持 JSON 数值；例如太乙计类 0–5、积年法 0–3。`complete-core` 表示目录所列核心功能接入；六壬仅神将基础为 `partial-core`，四课三传尚待迁移，目录不能代表完整桌面功能覆盖。

`POST /api/v1/charts/calculate` 无需登录，接收 `{kind,name,params}`；kind 最多 40 字符且必须属于目录，params 包含 `date,time,zone,latitude,longitude,gender`，可选 `hsys`（0–12）、`zodiacal`（0–1）和 `options` 对象。示例日期时间 `1990-01-01 12:00:00`、时区 `+08:00`、纬度 `39.9`、经度 `116.4`、性别 `male`。日期范围 0001–9999，坐标有限且纬度 ±90、经度 ±180，时区 -12:00 至 +14:00。计算只返回临时结果，不创建档案；匿名入口按服务端 remote address 共享并发／频率保护，网络调用不保持数据库事务。

当前源码另提供匿名 `POST /api/v1/pc/operations {version:1,operation,params}`。同一份 owned `pc-contract/operations.v1.json` 将 `astro.chart`、`astro.analysis`、`calendar.jdn-date` 分别固定到 `/chart`、`/astroextra/analysis`、`/jdn/date`，保留原签名和完整原响应，返回 `{version,operation,input,response,coreVersion,receivedAt}`。该合同保留 PC 日期、坐标和参数表示，不套用上述规范化模块的范围或坐标换算。调用方不能选择上游地址、路由或请求头；实际 PC 绘盘与三端源界面恢复仍待后续接入。

options 至多 20 字段且序列化 UTF-8 至多 8 KiB。服务器按该模块目录严格校验类型、枚举、范围和必填字段，未知公共字段和不适用的选项返回 400。无选项模块仅接受省略 options 或空对象。目录定义的缺省值只用于构造核心参数，返回与存档保留用户原始有效输入；原三类模块计算语义不增加选项。客户端不能指定上游地址、路由、文件、请求头或模型。

次限的 `targetDate/targetTime` 必填。小限、太阳弧、返照与行星弧也同时需要这两个字段，映射旧协议 `datetime` 及 `dirZone/dirLat/dirLon`；可选 targetZone/Latitude/Longitude 默认使用公共时区和坐标。比较盘 / 组合盘要求第二人的 date/time/zone/latitude/longitude/gender，字段名为 secondDate/Time/Zone/Latitude/Longitude/Gender。重定位坐标也必须明确提供。其余固定选项及带标签的枚举可直接读取目录。

原三类旧协议仍映射为 `/chart`、`/bazi/direct`、`/ziwei/birth`；扩展模块使用服务器内部固定路由。十进制度四舍五入为整数分方向字符串（例如 `39n54`、`116e24`）。原始十进制度保留在档案中。核心本身的算法和精度保持原协议行为；结果不包含新编造的解读。Java 请求头 `ClientApp=horosa,ClientChannel=1,ClientVer=1.0`；签名是空 Token + 私有签名键 + `1horosa1.0` + 实际序列化请求体的 SHA-256。Java 响应严格要求 `application/json`；仅固定 Python JSON 路由兼容其实际 `text/html;charset=utf-8`，两者均严格验证 JSON 信封、成功码和非空结果，并共享响应体积与完整截止时间。

奇门请求的 maoshan / wurun 已按固定源码透传；现有核心返回的 qijuMethod 标签把这两种情况归为 chaibu。后台保持完整实际结果，并保留用户选择在 params.options，未修改只读核心。太乙 style=5 对应命法，核心不使用积年法计算该分支。

五兆起数 number 仅接受整数 0–9，默认 0，避免旧核心对大数静默夹限和取余。地占 seed 接受整数 0–2147483647，默认 19900101，固定使用 `castMethod=manual` 和 `questionType=custom`（自定/综合）；相同输入可复现，包括种子 0。这两个地占协议字段由服务器指定，客户端只能选择 seed 和 question。

`GET /api/v1/charts`、`POST /api/v1/charts`、`GET|PATCH|DELETE /api/v1/charts/{id}` 要求登录并仅访问自己的云端档案，其他用户 ID 返回 404。用户在前端明确选择本地、云端或同时保存后才持久化；本地 IndexedDB 不依赖账号，登录不上传或清除本地数据，本地／云端结果分别报告。保存接口校验参数、结果对象、时间和体积。可选 `clientSaveId` 是操作 UUID；相同内容重试返回原记录，不同内容返回 `SAVE_CONFLICT`。PATCH 仅接受 name／notes 与必填 expectedRevision，过期 revision 返回 `CHART_CONFLICT`。保存结果是用户提交的结构化档案，不是可用来发放权益的凭据。

无 `calculationFormat` 的旧档案保持原合同；存在 marker 时仅接受 `pc-v1`／`pc-astro-natal` 的完整 bundle。完整白名单 CloudSaveDto 交给 PcRecordInput 检查计算／来源／全部分析信封与严格编码恢复树；元数据校验由 ChartController 负责。标签 name 为 0–80 Unicode codepoint，空标签保持原样；原 params.name 和原始结果不改写。notes 至多 20000 codepoint、settings 至多 256 KiB；PC params 至多 512 KiB，完整 restore 至多 2 MiB／深度 32／100000 节点，结果和整个云请求仍限 8 MiB。数据库新增 nullable calculation_format 的开发 H2 升级已有隔离测试，正式生产迁移尚未执行。

`GET /api/v1/charts/summaries` 返回本人最新 100 项 `{id,name,kind,params,coreVersion,calculatedAt,createdAt,recordType,notes,settings,revision,updatedAt}`，仅 tagged 行附带 `calculationFormat:'pc-v1'`。数据库只投影摘要列，不加载 result／restore LOB。新端选择存档后再通过 `GET /charts/{id}` 读取完整结果；既有 `GET /charts` 保留完整列表契约。原计算时间文本、完整原响应和十进制值保持原样。

管理员接口：`GET /api/v1/admin/users|orders`、`PATCH /api/v1/admin/users/{id}`（仅 `{status:"ACTIVE|DISABLED"}`）、`POST /api/v1/admin/products`（`{name,description,amountFen,durationDays,enabled?}`）、`POST /api/v1/admin/orders/{id}/refund`。管理员不能禁用自己或通过接口授予管理员角色；用户状态、商品创建、权益和退款操作写审计表。管理 DTO 不含密码和 Token。

## 持久化 AI 分析

AI 接口均需有效 Bearer 账号。`GET /api/v1/ai/status` 返回 `{configured}`，只有完整有效配置时附带公开 `providerLabel/model`。无配置或无效配置时新分析返回 503 `AI_NOT_CONFIGURED`，不会生成伪造解读或成功记录。客户端不能提供服务商地址、密钥、模型或原始事实 JSON。服务端只读取明确配置，不读取桌面密钥；根启动器可读取被忽略的 `.data/ai-provider.json` 后将配置单独传入 API 进程。

当前 AI 事实提取在解析结果前拒绝 tagged PC 来源，返回 `AI_SOURCE_UNSUPPORTED`；现有规范化档案的 AI 行为保持。PC 来源 hash 是结构性来源元数据，不是用户数据真实性或权限凭据。

`POST /ai/preview {sourceChartIds}` 选择 1–4 个不同本人存档 UUID，返回 `{sourceSummaries,promptVersion,previewHash,truncated}`。每项为 `{chartId,kind,label,coreVersion,facts,truncated}`；facts 是可解析、确定次序的紧凑 JSON 文本，形状为 `{inputs:<清理后的存档 params>,result:<清理后的原样核心结果>}`。保留 options 等实际输入，与核心返回标签分别呈现；例如奇门茅山法的输入 maoshan 和核心根标签 chaibu 会同时保留，不改写结果语义。提取删除 name/email/displayName、HTML/SVG、核心 aiPrompt 和指令字段，优先输入选项、星体位置、四柱、宫位、sections 与预测字段；限制深度 8、节点 500、数组 32、字符串 512、每盘事实 6000 UTF-16 字符、合计 24000。裁剪移除完整 JSON 叶节点，不破坏 JSON。过滤和截断后的事实由用户预览，provider 实际使用同一文本。

`POST /ai/analyses` 输入 `{sourceChartIds,question,template,parentId?,previewHash,shareConfirmed:true}`，返回 202 任务 DTO。question 为 1–2000 字且不能全为空白；template 为 `general|focus`。缺少确认、预览 hash 变化、非法字段和非成功父任务返回 400。来源、父任务与查询任务都只能属于本人，他人的有效 UUID 返回 404。父任务须 SUCCEEDED，追问只保存上一问最多 2000 字符与上一答最多 8000 字符，再加入新选择的事实和新问题；不会复制整个会话。

`GET /ai/analyses` 返回本人最新 100 项；`GET /ai/analyses/{id}` 返回本人单项。DTO 为 `{id,status,sourceChartIds,sourceSummaries,question,template,parentId?,providerLabel,model,promptVersion,output?,errorCode?,createdAt,startedAt?,finishedAt?}`。事实快照与请求持久化，删除来源存档不会改变已保存的 AI 历史。`DELETE /ai/analyses/{id}` 将本人 QUEUED/RUNNING 任务持久化为 CANCELLED 并尽量取消 Future；终态则删除记录，返回 `{ok:true}`。锁与终态检查防止迟到响应覆盖取消。

固定 2 个工作线程、队列容量 16；每人最多 2 个未结束任务和滚动一分钟 3 次新任务，并发超限返回 429。独立持久化的分钟 admission 仅保存用户与时间，删除终态历史不会绕过节流；过期 admission 在提交和启动时清理。队列预留、入库和投递在同进程串行协调，账号行锁保护每人限额。当前面向单个 API 实例；多个 API 实例共享数据库需要独立的分布式队列与全局工作槽位规划。

网络调用不持 JPA 事务或数据库连接，开始和结束前重新检查账号；禁用账号不能开始请求或进入 SUCCEEDED。状态为 `QUEUED|RUNNING|SUCCEEDED|FAILED|CANCELLED`。正常停止和重启恢复将未结束任务改为 FAILED `AI_INTERRUPTED`；不自动重放可能计费的请求。失败只能由用户明确新提交重试，轮询不会产生 provider 请求。

传输为固定 `POST <baseUrl>/chat/completions`、Bearer 密钥、`{model,messages,stream:false}` 加唯一值 2048 的 token 上限字段；没有 SDK、工具调用或自动参数回退。拒绝 URL userInfo/query/fragment 和重定向。完整 HTTP 响应截止默认 60 秒，最多 256 KiB；要求 HTTP 200、application/json 与非空 `choices[0].message.content` 纯文本，输出最多 16000 UTF-16 字符。错误仅返回安全代码，任务不保存上游 body、URL、密钥或堆栈。测试专用 `horosa.ai.timeout-ms` 可缩短截止且不能超过默认 60000，没有暴露客户端或启动器选项。

本批使用真实 localhost 兼容 HTTP fixture 与 H2 测试成功、失败、隐私、并发、取消、禁用、重启和追问；没有提供真实 provider/key/model，未声称真实云模型联调或发生云服务计费。

## 实际支付配置

两个渠道都没有内置商户身份、真实私钥或默认支付成功逻辑。缺少配置返回 HTTP 503 `PAYMENT_NOT_CONFIGURED`。按渠道完整配置以下变量，PEM 文件仅放私有目录，私钥为 PKCS#8 `PRIVATE KEY`，验签公钥为 X.509 `PUBLIC KEY`。

| 微信变量 | 说明 |
| --- | --- |
| `HOROSA_WECHAT_APP_ID` | 开通该支付场景的 AppID |
| `HOROSA_WECHAT_MERCHANT_ID` | 商户号 |
| `HOROSA_WECHAT_PRIVATE_KEY_PATH` | 商户 RSA 私钥文件 |
| `HOROSA_WECHAT_SERIAL` | 商户证书序列号 |
| `HOROSA_WECHAT_PUBLIC_KEY_PATH` | 微信支付平台验签公钥文件 |
| `HOROSA_WECHAT_PLATFORM_SERIAL` | 对应微信支付公钥 ID / 平台证书序列号 |
| `HOROSA_WECHAT_API_V3_KEY` | 32 字节 API v3 密钥 |
| `HOROSA_WECHAT_NOTIFY_URL` | 公网 HTTPS `/api/v1/payments/wechat/notify`，也接收全额退款确认 |

微信使用严格 API v3：请求 RSA 签名，响应及通知 RSA 验签并匹配公钥序列号、5 分钟时间窗；通知 AES-256-GCM 解密后校验订单、AppID、商户号、CNY、精确金额、状态与交易号。验签公钥更换由运维同步配置，本批次没有自动拉取 / 轮换平台证书。

| 支付宝变量 | 说明 |
| --- | --- |
| `HOROSA_ALIPAY_APP_ID` | 商户应用 ID |
| `HOROSA_ALIPAY_SELLER_ID` | 签约收款 seller_id |
| `HOROSA_ALIPAY_PRIVATE_KEY_PATH` | 应用 RSA 私钥文件 |
| `HOROSA_ALIPAY_PUBLIC_KEY_PATH` | 支付宝平台公钥文件 |
| `HOROSA_ALIPAY_NOTIFY_URL` | 公网 HTTPS `/api/v1/payments/alipay/notify` |
| `HOROSA_ALIPAY_RETURN_URL` | page / h5 支付回跳 HTTPS URL |

支付宝使用官方 Java SDK `4.40.1026.ALL` 和 RSA2。应用支付返回 SDK 签名订单串，扫码返回官方二维码数据，page / h5 返回官方支付 URL；回调验签并核验 app_id、seller_id、金额、CNY 及交易状态。境内人民币接口未返回币种时使用其 CNY 契约；任何显式其他币种被拒绝。

支付流程：`GET /products` → `POST /orders {productId}` → `POST /orders/{id}/pay {provider,scene}`；金额与有效天数来自后台商品快照。微信场景 `app|h5|native`；支付宝 `app|h5|native|page`。payload 格式：微信 app 为官方字段 `appid,partnerid,prepayid,package,noncestr,timestamp,sign`，支付宝 app 为 `{orderString}`；网页支付为 `{url}` 或扫码 `{codeUrl}`。Native 扫码字符串只用来生成二维码，客户端不可把它当成任意外链打开。

`GET /orders|orders/{id}`、`POST /orders/{id}/sync` 仅操作本人的订单。SDK 客户端结果不发权益，只有已验签回调或官方验签查单确认可将订单标为 PAID。订单悲观锁与权益 order_id 唯一约束防止串行及并发重复发放；渠道交易号不可用于另一订单。

`GET /me/entitlements` 返回已真实发放且未撤销的权益记录；客户端还需按 expiresAt 判断是否有效。管理员退款是全额退款，提交渠道固定退款单号，只有官方成功结果后标为 REFUNDED 并撤销权益；PROCESSING 或无法确认时仍为 PAID。微信可通过同一通知 URL 异步确认退款。支付宝退款失败或响应丢失后的人工核对与自动退款查单恢复尚未覆盖，不能将本地申请标记当退款完成。

官方协议参考：[微信通知验签与解密](https://pay.wechatpay.cn/doc/v3/merchant/4012791861)、[微信退款通知](https://pay.wechatpay.cn/doc/v3/merchant/4012268885)、[支付宝官方 Java SDK](https://github.com/alipay/alipay-sdk-java-all)。未提供真实商户配置，尚未发生实际扣款 / 退款或公网联调。

## 验证范围

测试使用真实 Spring MVC 请求、H2、回环 HTTP 核心 fixture、临时生成 RSA 密钥及官方形态微信 AES-GCM / 支付宝 RSA2 通知。覆盖访问隔离、刷新旋转、撤销、账号禁用、BCrypt 上限、节流、非法参数、超时、未知上游结果、支付禁用、错误金额 / 身份 / 币种、重复与并发通知、退款确认及文件数据库重启。

核心 fixture 测试不能代替固定运行时的真实排盘；真实核心对照由项目 `scripts/verify-core.py` 与运行说明单独记录。PostgreSQL 实例、商户开户、原生支付 SDK / 商店发布及公网 TLS 环境均不是本地测试的完成结论。
