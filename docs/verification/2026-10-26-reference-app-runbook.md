# 参考端本地启动 runbook（2026-10-26 实测跑通）

参考项目：`C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows`
用途：把参考端跑起来，与重构端（`horosa-mobile`）逐技法比对。本文记录**实测可用的完整启动方法**，
包括三个必须绕过的坑。

## 1. 拓扑与端口

参考端由三部分组成，缺一不可：

| 端口 | 角色 | 说明 |
| --- | --- | --- |
| 8000 | 前端静态服务 | 预构建的 `astrostudyui/dist-file`，Umi 3.5 + React 17 |
| 19099 | Java 业务核心 | 参考端前端所有 `/chart`、`/bazi/direct`、`/qimen/pan` 等走这里 |
| 19089 | Python 排盘服务 | CherryPy + Swiss Ephemeris + flatlib + kentang 引擎 |

**19089 是新旧两端共用的**：重构端 vite 把 `/predict` 也代理到它。

核心快照（无需重新构建）：
`horosa-mobile/.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/`
内含 `java/horosa-core.jar`（337 MB）与便携 `python/`。

## 2. 三个必须绕过的坑

### 2.1 MongoDB 缺失 → 必须带降级参数

Java 核心默认连 `127.0.0.1:27017`，本机没有 MongoDB。不带参数会等 30 秒后
`MongoTimeoutException` 硬失败。**必须照抄启动器的降级配置**：

- `-Dhorosa.mongo.serverSelectionTimeoutMS=800`
- `-Dhorosa.mongo.connectTimeoutMS=800`
- `-Dhorosa.mongo.readTimeoutMS=1000`
- 环境变量 `HOROSA_DESKTOP_MONGO_OPTIONAL=1`、`HOROSA_DESKTOP_MONGO_SKIP_PING=1`、
  `HOROSA_MONGO_FALLBACK_DIR=<目录>`

### 2.2 应用签名 → 请求必须带 ClientApp 头

`RequestHeaderInterceptor.checkSignature` 从 classpath 的 `data/rsakey.json` 读注册表
（不是 MongoDB）。注册的 app id：`1,2,3,4,5,6,100,horosa,spacex_esp,spacex_home`，
且 `checksig: true`。参考端前端发的是 `ClientChannel: 1`、`ClientApp: 1`、`ClientVer: 1.0`，
签名算法见 `astrostudyui/src/utils/request.js:236`：
`sha256(token + SignatureKey + ClientChannel+ClientApp+ClientVer + body)`，
`SignatureKey = 'FE45AB6E29EF'`（`constants.js:208`）。

手工 curl 必须带这三个头，否则报 `no.register.app.in.sys.forapp:`（冒号后为空）。

### 2.3 **BouncyCastle 签名认证失败（最隐蔽的一个）**

报错：`EncryptException: java.lang.SecurityException: JCE cannot authenticate the provider BC`。

原因：`horosa-core.jar` 是 fat jar，`org.bouncycastle` 被 shade 进去，**jar 签名被破坏**，
JCE 拒绝认证该 provider。而参考端请求体默认 RSA 加密（`rsakey.json` 的 `defaultRSA: true`），
所以核心连解密都做不到，所有业务端点 500。

**修法**：把一份**带签名的** `bcprov-jdk15on` jar 前置到 classpath，让
`org.bouncycastle.*` 从签名 jar 加载。

- 应用依赖版本：`bcprov-jdk15on` **1.70**（`astrostudysrv/boundless/pom.xml:291-294`）
- 本机可用：`C:\Users\mi\.m2\repository\org\bouncycastle\bcprov-jdk15on\1.70\bcprov-jdk15on-1.70.jar`
  （含 `META-INF/BC1024KE.SF/.DSA`、`BC2048KE.SF/.DSA` 签名块）
- 关键：**前置**，即 `-cp "<bcprov.jar>;<horosa-core.jar>"`

## 3. 完整启动命令

### 3.1 Python 排盘服务（19089）

```bash
S="<repo>/.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30"
"$S/python/python.exe" -X utf8 scripts/core-runner.py \
  --snapshot "$S" --workspace "<repo>" --port 19089
```

就绪标志（日志末行）：`kentang module prewarm ready`。健康检查 `GET /healthz` 返回
`{"ok":true,"service":"chart","warm":true}`。

### 3.2 Java 业务核心（19099）

用 **JDK 17**（`C:\Program Files\Java\jdk-17`）。注意 PATH 上的 `java` 是 9.0.1，太旧。

```bash
"/c/Program Files/Java/jdk-17/bin/java" \
  -XX:+UseSerialGC -Xms128m -Xmx512m \
  -Dspring.backgroundpreinitializer.ignore=true -Dlog4j2.disable.jmx=true \
  "-Dhorosa.log.basedir=<logs>" \
  -Dhorosa.mongo.serverSelectionTimeoutMS=800 \
  -Dhorosa.mongo.connectTimeoutMS=800 \
  -Dhorosa.mongo.readTimeoutMS=1000 \
  -Dhorosa.trustedRuntime=true -Dhorosa.desktop.fastPath=true \
  -Dhorosa.cache.lazyinit=true -Dhorosa.runtime.owner=horosa-local-windows \
  -cp "<bcprov-1.70.jar>;$S/java/horosa-core.jar" \
  spacex.astrostudyboot.AstroStudyProgram \
  --server.port=19099 --server.address=127.0.0.1 \
  --astrosrv=http://127.0.0.1:19089 \
  --mongodb.ip=127.0.0.1 --mongodb.host=127.0.0.1 \
  --redis.ip=127.0.0.1 --redis.pool.timeout=1000 \
  --cachehelper.needcache=false --cachehelper.expireinsecond=120 \
  --paramhash.cache.enable=false --astrohelper.disable.request.cache=true \
  --needtranslog=false --mongo.statement.log=false
```

就绪标志：`GET /horosaIdentity` 返回 `{"app":"horosa-backend","proto":2,...}`。

### 3.3 前端静态服务（8000）

```bash
"$S/python/python.exe" -m http.server 8000 --bind 127.0.0.1 \
  --directory "<repo>/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/dist-file"
```

**必须带 query 参数**（否则前端会按 `页面端口+1999` 猜后端，猜不到 19099）：

```
http://127.0.0.1:8000/index.html?srv=http%3A%2F%2F127.0.0.1%3A19099&chartSrv=http%3A%2F%2F127.0.0.1%3A19089&kentangSrv=http%3A%2F%2F127.0.0.1%3A19089
```

## 4. 重构端启动（对照用）

```bash
# Rust 核心（8090）—— 需要星历
HOROSA_EPHE_PATH="<repo>/web/src-tauri/resources/ephe" ./target/debug/horosa-service.exe

# 前端 vite（5173）—— /api → 8090，/predict → 19089
cd web && pnpm dev
```

`target/debug/horosa-service.exe` 已构建；`web/dist` 已构建；`node_modules` 已就绪。

## 5. 验证是否真的跑通

- 参考端：打开上面的 URL，占星页应渲染出完整星盘轮，右侧「基本信息」有出生时间/时区/宫位制，
  「格局速览」有命主星、互容、接纳。**若所有请求 500，先查 §2.1 和 §2.3。**
- 重构端：`http://127.0.0.1:5173/` 首页「今日」面板应显示真实干支与宜忌。

## 6. 排查入口

- Java 异常：`-Dhorosa.log.basedir` 指向的目录下 `error/error.log`（log4j 按日期分目录）
- Python 日志：stdout（`kentang prewarm`、`HOROSA_READY chart_port=`）
- 浏览器侧：参考端前端把每个失败请求打到 console，形如
  `访问 http://127.0.0.1:19099/common/time 错误。statusCode: 500`
