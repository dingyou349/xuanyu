# 玄语云端账号与模型服务

部署使用 `api.xuanyu.app`。Cloudflare Tunnel 将 HTTPS 请求转发到服务器回环地址上的公开网关，再由网关转发给账号 API。API 使用独立 PostgreSQL，模型请求通过本机 TLS 代理访问既有 AxonHub。`compose.yaml` 中的服务使用独立端口。

排盘在本机计算。用户登录后可主动保存命盘到云端、从云端复制到本机，或同时保存在两个位置。档案的读取、修改与删除使用账号隔离，登录本身只建立会话。云对话每账号最多 50 条、合计 5 MiB，每条最多 512 KiB。云档案每账号最多 100 条、合计 32 MiB。数据库达到约 2 GiB 时会限制新增数据。生产网关限制单次请求体为 3 MiB。云档案新增和修改也由客户端和 Node 服务按 3 MiB 校验整个 UTF-8 JSON 请求（包括档案元数据）。选择「同时保存」时，超出云端限额的档案仍可按本机存档容量保存。

服务端模型默认为 `gemini-3.8-flash-high`，限制每账号每天 10 次、全站每天 200 次，按北京时间零点换日。发往上游后失败或取消也会计次。这些是调用次数，不是金额上限；应在 AxonHub 为专用密钥另行核实模型范围和费用上限。邮箱验证码需要单独启用。

## 检查运行状态

公开 API 响应禁止客户端和中间缓存存储，预检和错误回复也带基础隐私响应头。网关对代理和自身生成的响应继续加 `Cache-Control: no-store`。应用的访问记录只使用路由模板、方法、状态和耗时。网关的拒绝、限流和故障日志使用固定路由分类、状态码和耗时，应用和公开网关均配置了日志轮转。OAuth 回调保留独立的页面 CSP 和验证码保密规则。

更新公开网关或 API 后，从具有正常公网 HTTPS 连通性的环境运行 `node deploy/public-web/verify-api-boundary.mjs`。该检查通过只读请求核对配置、各客户端的登录预检、网页 OAuth 的凭据许可、匿名隐私资源及内部路由的边界。账号间权限、锁定和限额使用专用测试数据库验证。

在服务器执行以下各条独立命令：

```sh
docker compose -f /opt/horosa/compose.yaml ps
curl -fsS https://api.xuanyu.app/api/v1/health
systemctl status horosa-cloud-backup.timer
journalctl -u horosa-cloud-backup.service --since '1 day ago'
df -h /opt/horosa
```

数据库备份、加密副本和恢复演练见 [BACKUP.md](BACKUP.md)。加密副本由备份服务读取部署配置后启用。需为生产环境配置异地存放位置、保留期和告警接收端，并检查备份任务、剩余空间和恢复结果。服务器内存较小，增加其他服务或调整容器限制前应核对余量。

网关汇总可接入现有告警服务。下面示例在 Bash 中读取当前容器过去 15 分钟仍保留的记录，出现 3 条 5xx 时返回 `1`。`--rejected`、`--rate-limited` 可分别配置拒绝和限流的告警阈值。日志格式异常或达到读取上限时返回 `2`。监控端需单独检查公网可用性，并在容器刚重建或停机时将窗口视为不完整。历史格式计入 `other`，汇总仅输出计数、状态和固定分类。[Docker Compose 日志命令](https://docs.docker.com/reference/cli/docker/compose/logs/)

```sh
set -o pipefail
started=$(docker inspect -f '{{if .State.Running}}{{.State.StartedAt}}{{end}}' horosa-cloud-public-gateway-1) || exit 2
test -n "$started" && test "$(date -d "$started" +%s)" -le "$(date -d '15 minutes ago' +%s)" || exit 2
if docker compose -f /opt/horosa/compose.yaml logs --no-color --no-log-prefix --since 15m --tail 10001 public-gateway |
  python3 -B /opt/horosa/gateway-health.py --server-errors 3; then
  exit 0
else
  result=("${PIPESTATUS[@]}")
  test "${result[0]}" -eq 0 || exit 2
  exit "${result[1]}"
fi
```

构建机使用 `HOROSA_TEST_PUBLIC_GATEWAY=1 python3 -B -m unittest scripts.tests.test_public_gateway_health`。隔离回归以 Compose 锁定的 Nginx 镜像运行，检查 401、404、429、503 的汇总和隐私响应头。

### 单独更新公开网关

通过现有容器的 Compose 标签确认项目名和完整配置列表，并先验证新网关配置的 Nginx 语法。保存当前 `public-gateway.conf`、对应的 Compose 配置和已可用的镜像摘要。检查合并后的 Compose，仅应用网关的变更。使用原项目名和文件列表执行 `up -d --no-deps --pull never --force-recreate public-gateway`。重建后核对宿主回环监听、三个隐私与缓存响应头、日志轮转、其余云服务的进程起始时间，以及公网 API 只读检查。网关轮转当前保留最多三个 10 MiB 日志文件。[Docker Compose 更新命令](https://docs.docker.com/reference/cli/docker/compose/up/) · [Docker 日志轮转](https://docs.docker.com/engine/logging/drivers/json-file/)

如回环健康检查或公网边界检查失败，恢复保存的网关配置和本次涉及的 Compose 文件，用同样命令重新创建网关，再核对健康接口。2026-11-25 的网关切换保存了一份上一版本的配置，位置为服务器 `/opt/horosa/gateway-rollout-previous`。

## 密钥与证书

机密保存在服务器 `/opt/horosa/secrets/`，不要提交到仓库、放入聊天或写入命令行。AxonHub 专用密钥通过 `python3 /opt/horosa/enter-axonhub-key.py` 隐藏输入保存；原子替换后需重建本项目 API 容器以加载新文件。Cloudflare Tunnel 令牌通过 `/opt/horosa/enter-cloudflare-token.py` 隐藏输入保存；更新后需重建本项目隧道容器。操作前确认新凭据有效，操作后检查相应容器和公网健康接口。

内部 TLS 证书用于 API 到本机代理的认证，不是 Cloudflare 公网证书。当前内部叶证书于 **2027-12-12 08:22:21 UTC** 到期，须在到期前更新证书和对应信任链，并验证新连接；不要关闭证书校验。证书、数据库和密钥目录均不应公开。

## 管理台邮箱二次验证

先通过管理迁移安装 `console/009_console_email_mfa.sql` 和 `console/010_console_password_recovery.sql`。用 Resend 的部署将 `compose.admin-email-resend.yaml` 加入现有 Compose 文件列表，复用只读的发信凭据和验证码签名密钥。新管理服务就绪后，在管理台「设置 → 邮箱二次验证」用当前密码和收件验证码绑定邮箱。绑定完成时已有管理会话会失效，之后登录按顺序校验密码和邮箱验证码。绑定后应一直保留发信配置，回滚管理服务时也需保留二次验证能力。

管理员可以在登录页通过「忘记密码」向已验证邮箱请求重置验证码。管理员尚未验证邮箱时，获授权的运营人员可在可信服务端使用管理 CLI 的 `authorize-password-recovery --id ACCOUNT_ID --recovery-email EMAIL --operator NAME --reason TEXT`，为已有的活动管理员开放两小时的一次性恢复。管理员验证收件码并设置新密码后，系统在同一事务中绑定该邮箱、撤销该账号的已有会话，随后要求使用新密码和新登录验证码。恢复授权的审核记录不保存密码、验证码或收件地址。

## 后台发布服务端模型

在「平台模型 → 管理提供方」添加或编辑渠道。每个渠道显示一套可编辑的连接。可选择供应商预设、从 OpenAI 兼容的 cURL 示例填入配置，或直接填写 HTTP 或 HTTPS 地址和 API Key。保存连接后自动读取上游目录。导入的模型出现在上游目录中且可用于对话时，可作为新增渠道的默认项。选好允许模型和默认模型后，可预览并确认发布。请求超时、输出上限和采样设置可在高级选项中调整。

点击模型旁的「测试流式」，由实际 AI 服务向已保存的上游连接发送一条固定的短提示，并返回耗时和结果。上游可能计费。测试可以在发布前执行，返回内容仅包括诊断状态，不含上游回复或密钥。此功能随管理服务和实际 AI 服务一起更新，无需数据库迁移。

使用 Magpie 网关预设时，填写 AI 服务能够访问的 OpenAI 兼容网关地址和对应的网关 Key。Magpie 在网关侧管理它的订阅、密钥和路由组。回环地址指向 AI 服务所在的机器或容器。 [Magpie 网关说明](https://github.com/yetone/magpie/blob/6346f3835092400206f330ddf4a4fe1eaef1dc73/docs/reference.md#providers-and-the-gateway)

编辑同一基地址时沿用已保存的 API Key。主动更换密钥或修改基地址时填写新 Key。确认发布后，新请求会使用更新后的配置，已接收的流和排队作业继续使用原配置。已打开的问策可在模型选择器中点击「刷新服务端模型」。API Key 由服务端加密保存，提供方及模型操作由系统记录审计摘要。删除提供方前须移除其当前模型配置和渠道引用。

公网 HTTP 上游可直接填写，API Key 和请求内容在 AI 服务到上游这一段以明文传输。要连接回环或内网 HTTP 上游，在实际 AI 服务配置 `HOROSA_AI_ALLOWED_HTTP_BASE_URL`，例如 `http://10.2.3.4:8080/v1`。重启 AI 服务后，在管理台填入同一基地址。此配置精确匹配 IP 字面量、端口和路径前缀。

模型目录扩展信息由管理服务和实际 AI 服务共同支持。两端都更新后可读取扩展字段，已有服务仍可返回模型 ID 列表。AxonHub 的扩展字段取决于上游 ModelCard 配置。 [AxonHub 模型接口](https://github.com/looplj/axonhub/blob/unstable/docs/en/api-reference/openai-api.md#models-api)

全新环境先完成管理迁移，为账号 API 和管理服务配置同一份 `HOROSA_AI_PROVIDER_KEYRING_FILE`，并配置回环内部通道及其共享认证密钥。确认所有 AI 实例都支持提供方注册表后，为管理服务设置 `HOROSA_AI_ALLOW_INITIAL_PROVIDER=1`。该开关只允许从未初始化的注册表发布第一套经过验证的模型。已有环境配置仍需执行原有接管，已接管的注册表可以直接切换提供方。发布成功后可从管理服务的环境配置中去掉该开关。

## 更新原则

从同一发行提交编译云端程序并准备锁表对应的生产依赖后，运行 `python -B deploy/cloud-account/package_release.py`。发布包包含两处 Node 启动入口、生产依赖、共享契约、数据库迁移、网关配置及免登录试用所需的覆盖配置和维护工具。打包读取同一份文件计划逐项复核正文、权限和链接，再交付固定路径的 tar 文件和 SHA-256。已有发布包受覆盖保护。

构建机可用 `python -B deploy/cloud-account/package_release.py --verify .runtime/horosa-cloud-release.tar` 与同批构建目录核对。传输后在服务器用 `sha256sum` 与构建机登记的摘要比对，再解包。更新前先验证备份及恢复。已有数据库的结构升级需显式执行对应迁移。上线后只重建本项目中需要更新的容器，并复核账号、对话、限额和流式响应。生产测试会消耗真实模型调用额度，应使用可识别的合成账号并只清理确认属于测试的记录。

## 启用云档案

新数据库会在初始化时建立云档案表。已有数据库在备份并验证恢复后，从新发布包应用增量迁移，再更新账号 API 与客户端。

```sh
docker compose -f /opt/horosa/compose.yaml exec -T database \
  psql -X -p 18093 -v ON_ERROR_STOP=1 --single-transaction -U horosa -d horosa \
  < /opt/horosa/release/repo/backend/cloud-node/migrations/archives/001_cloud_archives.sql
```

迁移可重复运行并保留已有记录。API 启动时校验档案表和幂等约束。旧数据库仍可提供账号和对话服务，档案操作会显示暂不可用，直到迁移完成并重启 API。生产客户端可用 `VITE_CLOUD_ARCHIVES_ENABLED=false` 隐藏云档案入口。AI 对话云同步由 `VITE_CLOUD_CONVERSATION_SYNC_ENABLED` 单独控制，生产客户端默认关闭。

## 启用 GitHub 登录

在项目所有者的 [GitHub 开发者设置](https://github.com/settings/developers) 创建 OAuth App。应用名使用「玄语」，主页填 `https://xuanyu.app/app/`，回调填 `https://api.xuanyu.app/api/v1/auth/oauth/github/callback`。使用登录所需的身份和邮箱权限，开发联调使用独立的 OAuth App。

发布包的 `repo/deploy/cloud-account/` 包含这次部署用的配置和工具。将 `enter-github-oauth.py` 与 `compose.oauth.yaml` 安装到 `/opt/horosa/`，并将 `public-gateway.conf` 中回调专用的日志规则同步到现用网关配置。校验并重载网关后再启用回调。

1. 在服务器上运行 `python3 /opt/horosa/enter-github-oauth.py CLIENT_ID`，然后在隐藏输入提示中粘贴 GitHub 生成的 Client Secret。脚本将凭据分别存入 `/opt/horosa/secrets/github-client-id` 和 `/opt/horosa/secrets/github-client-secret`，权限为 `0400`，容器以 UID/GID `1000:1000` 只读访问。
2. 用新发布包更新服务文件。存量 PostgreSQL 在备份并验证恢复后，用以下命令应用新增身份绑定表和授权请求表，再按下文执行 `003_google_oauth.sql`。新数据库首次启动时会执行两项迁移。

   ```sh
   docker compose -f /opt/horosa/compose.yaml exec -T database \
     psql -X -p 18093 -v ON_ERROR_STOP=1 --single-transaction -U horosa -d horosa \
     < /opt/horosa/release/repo/backend/cloud-node/migrations/auth/001_oauth.sql
   ```

3. 在现有 Compose 文件列表后加入 `-f /opt/horosa/compose.oauth.yaml`，执行 `up -d --no-deps --force-recreate api`。继续带上部署现用的试用与管理台配置。轮换密钥后也需要重建 API 容器，使它读取原子替换后的文件。访问 `/api/v1/auth/oauth/providers` 确认返回 `github`，再用测试账号完成授权、重新登录和旧账号绑定，核对旧档案和邮箱密码登录。更新网页版和原生客户端后即可看到入口。

GitHub 已验证的主邮箱可用于首次创建玄语账号。邮箱已有账号时，先登录玄语再在「我的」中绑定。绑定使用原玄语账号 ID。暂时停用时从现有 Compose 文件列表移除 OAuth 配置后重建 API，之后恢复同一 OAuth App 即可重新使用原绑定记录。

## 启用 Google 登录

1. 在 [Google Auth Platform](https://console.cloud.google.com/auth/clients) 为玄语配置授权应用。主页使用 `https://xuanyu.app/`，隐私政策和服务条款分别使用 `https://xuanyu.app/legal/#privacy` 与 `https://xuanyu.app/legal/#terms`。确认已验证域名、支持邮箱和目标对象，再创建 **Web 应用** OAuth 客户端。授权回调使用 `https://api.xuanyu.app/api/v1/auth/oauth/google/callback`。服务端接收 Google 回调并交换凭据。应用只申请 `openid email profile`。 [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)
2. 在服务器上安装新发布包中的 `enter-github-oauth.py` 与 `compose.oauth-google.yaml`。运行 `python3 /opt/horosa/enter-github-oauth.py --provider google`，按隐藏提示粘贴 Client ID 和 Client Secret。将 `public-gateway.conf` 的回调日志规则同步到现用网关，校验后重载。
3. 备份并验证恢复后，在升级 API 前依次应用尚未执行的 `001_oauth.sql` 与 `003_google_oauth.sql`。同一迁移扩展现有 GitHub 身份表，保留原绑定和等待中的请求。

   ```sh
   docker compose -f /opt/horosa/compose.yaml exec -T database \
     psql -X -p 18093 -v ON_ERROR_STOP=1 --single-transaction -U horosa -d horosa \
     < /opt/horosa/release/repo/backend/cloud-node/migrations/auth/003_google_oauth.sql
   ```

4. 在现有 Compose 文件列表后加入 `-f /opt/horosa/compose.oauth-google.yaml`，执行 `up -d --no-deps --force-recreate api`。核对 `/api/v1/auth/oauth/providers`，使用测试账号完成 Google 登录和绑定，并复核现用的 GitHub 与邮箱验证码。切回原 OAuth 配置即可暂停 Google 入口。

`HOROSA_OAUTH_WEB_ORIGIN` 为第三方网页自动登录指定 HTTPS 来源，需同时加入 CORS 白名单。旧部署可以沿用 `HOROSA_GOOGLE_OAUTH_WEB_ORIGIN`。同一浏览器完成授权后，原窗口会自动登录。更新后的 Tauri 桌面端通过临时回环端口接收一次性授权结果，仍在系统浏览器完成第三方授权。旧客户端、跨设备授权和账号绑定仍支持确认码。

新账号接受 Google 直接验证的 Gmail 或 Workspace 邮箱。使用其他邮箱的 Google 用户可先用邮箱验证码注册玄语，然后在「我的」通过当前账号密码绑定。已绑定账号以 Google 的稳定账号标识登录。

## 启用 Discord 登录

1. 在 [Discord Developer Portal](https://discord.com/developers/applications) 创建玄语应用，登记回调地址 `https://api.xuanyu.app/api/v1/auth/oauth/discord/callback`。玄语发起授权时申请 `identify` 与 `email`，使用 S256 PKCE，并校验回调中的 `iss=https://discord.com`。 [Discord OAuth2 文档](https://docs.discord.com/developers/topics/oauth2)
2. 在服务器安装新发布包中的 `enter-github-oauth.py` 和 `compose.oauth-discord.yaml`，同步 `public-gateway.conf` 的回调日志保护规则，校验后重载网关。
3. 备份并验证恢复后，在存量 PostgreSQL 上按顺序补齐尚未执行的 `001_oauth.sql`、`003_google_oauth.sql`、`004_account_avatars.sql` 和 `005_discord_oauth.sql`。新数据库首次启动时执行这些迁移。
4. 运行 `python3 /opt/horosa/enter-github-oauth.py --provider discord`，按隐藏提示输入 Client ID 和 Client Secret。将 `-f /opt/horosa/compose.oauth-discord.yaml` 加到现用 Compose 文件列表，执行 `up -d --no-deps --force-recreate api`。继续带上部署现用的配置。
5. 核对 `/api/v1/auth/oauth/providers` 返回 `discord`，更新客户端后使用测试账号验证首次登录、已有账号绑定、再次登录和头像同步。

Discord 已验证的邮箱可用于首次创建玄语账号。邮箱已有账号时，先登录玄语，然后在「我的」中绑定。授权完成页的确认码用于把浏览器授权结果交给发起登录或绑定的玄语窗口。

## 启用 QQ 登录

1. 在 [QQ 互联管理中心](https://connect.qq.com/manage.html#/) 创建玄语网站应用，登记 `https://xuanyu.app` 与完整回调 `https://api.xuanyu.app/api/v1/auth/oauth/qq/callback`。按 QQ 互联规范填写网站及回调地址的备案信息。如果后台要求走国际域名审核流程，使用官方申请表。 [网站应用审核规范](https://wiki.connect.qq.com/网站审核规范/) · [国际域名申请](https://wiki.connect.qq.com/开发者反馈/)
2. 安装新发布包，校验并重载网关配置。存量数据库备份后，按顺序执行尚未应用的账号迁移，至少升级到 `006_qq_oauth.sql`。如已应用 `007_linuxdo_oauth.sql`，它已包含 QQ 所需的约束。确认玄语邮箱验证码发信可用。
3. 运行 `python3 /opt/horosa/enter-github-oauth.py --provider qq`，按隐藏提示输入 App ID 和 App Key。将 `-f /opt/horosa/compose.oauth-qq.yaml` 加入现用 Compose 文件列表，再执行 `up -d --no-deps --force-recreate api`。
4. 确认 `/api/v1/auth/oauth/providers` 有 `qq`。使用该应用下的测试账号验证首次邮箱注册、再次登录、已有账号绑定和头像同步。网站入口使用 [QQ 互联的原版登录图标](https://wiki.connect.qq.com/网站审核规范/)。

QQ 互联按应用返回 OpenID、昵称和头像。首次使用 QQ 创建玄语账号时，通过邮箱验证码完成注册。已有账号可在「我的」绑定 QQ，之后授权时会直接登录。

## 启用 LINUX DO 登录

1. 在 [LINUX DO Connect](https://connect.linux.do/) 的「我的应用接入」为玄语申请新应用，填写完整回调地址 `https://api.xuanyu.app/api/v1/auth/oauth/linuxdo/callback`。 [接入说明](https://wiki.linux.do/Community/LinuxDoConnect)
2. 安装新发布包，校验并重载网关配置。备份账号库后，按顺序补齐尚未应用的迁移至 `007_linuxdo_oauth.sql`，确认玄语邮箱验证码发信可用。
3. 运行 `python3 /opt/horosa/enter-github-oauth.py --provider linuxdo`，在隐藏提示中输入 Client ID 和 Client Secret。将 `-f /opt/horosa/compose.oauth-linuxdo.yaml` 加入现用 Compose 文件列表，再执行 `up -d --no-deps --force-recreate api`。
4. 核对 `/api/v1/auth/oauth/providers` 返回 `linuxdo`，用测试账号验证首次邮箱注册、再次登录、已有账号绑定和头像同步。

玄语使用 LINUX DO 的论坛账号 ID 建立绑定。首次创建玄语账号时验证用户填写的邮箱，昵称与头像来自授权资料。

## 启用账号头像

新库会初始化 `004_account_avatars.sql`。已有部署在备份后将该迁移应用到现用账号库。复用当前 Compose 项目，升级时重建 API 服务即可。

```sh
docker compose -f /opt/horosa/compose.yaml exec -T database \
  psql -X -p 18093 -v ON_ERROR_STOP=1 --single-transaction -U horosa -d horosa \
  < /opt/horosa/release/repo/backend/cloud-node/migrations/auth/004_account_avatars.sql
```

应用迁移后，用测试账号复核登录、头像上传、恢复默认和重新登录时的头像同步。第三方登录或绑定成功时会同步可用的平台头像。

## 启用邮箱验证码

从 Resend 和 Cloudflare Email Sending 中选择一个服务。两个部署配置都从 `verification@auth.xuanyu.app` 发信。设置工具将同一个验证码签名密钥保存在 `/opt/horosa/secrets/email-otp-hmac`，在切换服务商和轮换 API 密钥时复用。密钥文件权限为 `0400`，容器以 UID/GID `1000:1000` 只读访问。

### Resend Free

Resend Free 的账号额度为每个 UTC 日 100 封、每月 3,000 封，收信和发信共用额度。玄语每个 UTC 日最多尝试向 Resend 投递 90 封验证码，包括服务商返回失败的尝试。Resend Free 会保留邮件内容和元数据 30 天。 [Resend 账号额度和保留期限](https://resend.com/docs/knowledge-base/account-quotas-and-limits)

1. 在 Resend 添加 `auth.xuanyu.app`，按提示添加发信 DNS 记录并确认域状态为 Verified。发件域的打开跟踪和点击跟踪采用默认关闭设置。 [Resend 验证发件域](https://resend.com/docs/dashboard/domains/introduction) · [跟踪设置](https://resend.com/blog/introducing-custom-tracking-domain)
2. 为该发件域创建 Sending access API Key。从发布包的 `repo/deploy/cloud-account/` 将 `enter-email-sending.py` 和 `compose.email-resend.yaml` 安装到 `/opt/horosa/`。在服务器交互终端以 root 运行 `python3 /opt/horosa/enter-email-sending.py --resend`，按隐藏提示输入 API Key。脚本将其保存到 `/opt/horosa/secrets/email-resend-token`。 [Resend API Key 权限](https://resend.com/docs/api-reference/api-keys/create-api-key)

### Cloudflare Email Sending

在目标 Cloudflare 账号启用 `auth.xuanyu.app` 的 Email Sending。向任意用户邮箱发信需要 Workers Paid，每账号每月包含 3,000 封，超出部分按每 1,000 封 0.35 美元计费。发给账号中已验证的收件地址免费。 [Cloudflare 配置指南](https://developers.cloudflare.com/email-service/get-started/send-emails/) · [Cloudflare 价格说明](https://developers.cloudflare.com/email-service/platform/pricing/)

1. 为目标 Cloudflare 账号创建最小权限的 API Token，权限为 `Email Sending Write`。在发件域设置中关闭 Email preview，避免在 Cloudflare Activity log 保留验证码正文。 [Email Sending API 权限](https://developers.cloudflare.com/api/resources/email_sending/methods/send/) · [发件域设置](https://developers.cloudflare.com/email-service/configuration/domains/)
2. 从发布包的 `repo/deploy/cloud-account/` 将 `enter-email-sending.py` 和 `compose.email.yaml` 安装到 `/opt/horosa/`。在服务器交互终端以 root 运行 `python3 /opt/horosa/enter-email-sending.py ACCOUNT_ID`，按隐藏提示输入 API Token。脚本将 Cloudflare 凭据保存为 `/opt/horosa/secrets/` 下的 `cloudflare-email-account` 和 `cloudflare-email-token`。

### 更新 API

1. 在备份并验证恢复后，从新发布包应用迁移。新数据库由更新后的 `compose.yaml` 在初始化时执行同一迁移。

   ```sh
   docker compose -f /opt/horosa/compose.yaml exec -T database \
     psql -X -p 18093 -v ON_ERROR_STOP=1 --single-transaction -U horosa -d horosa \
     < /opt/horosa/release/repo/backend/cloud-node/migrations/auth/002_email_verification.sql
   ```

2. 更新 API 服务文件，在现有 Compose 文件列表后加入所选服务商的配置，再执行 `up -d --no-deps --force-recreate api`。轮换 API 密钥后同样重建 API，以加载替换后的密钥文件。
3. 用受控收件地址完成一次应用内验证码流程，检查实际收件和验证码兑换。服务商受理发信后，邮件仍可能在排队投递。暂停功能时移除邮箱 Compose 配置后重建 API。

直接运行 Node 服务时，设置 `HOROSA_EMAIL_OTP_ENABLED=1` 和 `HOROSA_EMAIL_PROVIDER`（`resend` 或 `cloudflare`）。省略服务商时使用 Cloudflare。两种服务都需要 `HOROSA_EMAIL_SENDER` 和 `HOROSA_EMAIL_OTP_SECRET`。Resend 使用 `HOROSA_EMAIL_RESEND_TOKEN`，Cloudflare 使用 `HOROSA_EMAIL_CLOUDFLARE_ACCOUNT_ID` 和 `HOROSA_EMAIL_CLOUDFLARE_TOKEN`。

## 启用直接登录与账号合并

备份并验证账号库可恢复后，更新管理后台读取无邮箱账号的代码，补齐账号迁移到 `008_account_merge.sql`，再更新 API 和网页版。新库从 Compose 的初始化脚本应用该迁移。运行时在邮箱验证、云档案和账号合并表同时就绪后开放功能。

验证时用隔离库和测试账号。首次授权后选「直接登录」，再从「我的」验证原邮箱账号并预览合并。确认后用原邮箱和第三方入口分别登录，核对同一账号及双方档案。涉及订单或权益的来源账号由支持人员另行处理。
