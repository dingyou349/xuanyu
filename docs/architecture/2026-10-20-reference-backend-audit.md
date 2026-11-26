# 星阙参考后端审计（B1 设计输入）

- 日期：2026-10-20
- 范围：`C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c`
- 用途：为本地离线 Rust 后端（`horosa-core` + `horosa-service`）提供现状、边界与迁移清单
- 结论：参考实现是“桌面壳 + Java 业务网关 + Python 排盘引擎”的三段式系统；技法归属由历史演进形成，不是清晰分层。B1 要消除的是双后端、双协议、双缓存、双历法，而不是重写算法。

## 1. 规模

- Python：366 个 `.py`；`astrostudy` 约 4.8 万行，`websrv` 约 1.8 万行，测试约 3 万行。
- Java：811 个 `.java`、55 个 Controller、211 处 `@RequestMapping`。
- Python Web：35 个服务模块、约 116 个公开路由方法。

## 2. Python 核心

### 2.1 入口

| 入口 | 路径 | 作用 |
|---|---|---|
| CherryPy 主进程 | `astropy/websrv/webchartsrv.py` | 唯一 Python HTTP 进程，默认 `127.0.0.1:8899` |
| 根服务 | `WebChartSrv` | `/` 本命盘、`/chart13`、`/chart12`、`/healthz`、`/horosaIdentity` |
| 核心挂载表 | `CORE_SERVICE_SPECS` | 16 个核心挂载：predict/india/modern/germany/jieqi/chart3d/jdn/calc/qizhengelection/location/cetian/astroextra/planetarium/electionscan/qizhengelectionscan/indiaelectionscan |
| 卜类/数算挂载表 | `astropy/websrv/kentang/registry.py` | 18 个 kentang/kinastro 挂载 |
| 本命盘核心 | `astropy/astrostudy/perchart.py` | flatlib + swisseph；行星、宫位、四轴、尊贵、接纳、相位、映点、恒星、阿拉伯点、宗派、月相、围攻等 |
| 推运核心 | `astropy/astrostudy/perpredict.py` | 返照、年主、太阳弧、行星弧、波斯向运、主限法、法达、129 年、黄道释放、年龄点、骰子盘 |
| 历法 | `astropy/astrostudy/jieqi/*` | 农历、二十四节气、出生节气窗、真太阳时 |
| 七政 | `astropy/astrostudy/guostarsect/*` | 果老星宗/七政四余 |

### 2.2 技术模块

- 古典/传统西占：`perchart.py`、`helper.py`、`classical_tables.py`
- 西占推运：`perpredict.py`、`firdaria.py`、`agepoint.py`、`solararc.py`、`symbolicdir.py`、`termdirection.py`、`yearsystem129.py`、`zreleasing.py`、`signasctime.py`、`thirteenthchart.py`
- 主限法：`pd_engine.py`、`pd_release.py`
- 3D 星盘：`chart3d.py`
- 七政四余：`guostarsect/*`
- 现代/德国/ACG：`modern/*`、`germany/*`、`acg/ACGraph.py`
- 印度占星：`india/*`（32 模块，Jyotish 全栈）
- 历法：`jieqi/*`
- 地占：`geomancy/*`（16 模块）
- 策天：`cetian_ziwei.py`、`cetian_yiyu*`
- 玄学史：`xuanshi/*`（8 模块 + 2 个 SQLite）
- 择日扫描：`election_scan*.py`、`qizheng_election_scan.py`、`india_election_scan.py`
- 扩展：`astroextra.py`

边界：Python 里没有主流八字/紫微/六壬；这些在 Java `astrostudycn`。奇门/太乙/金口诀/皇极/五兆/太玄/荆诀/神易数/数算在 `vendor/` + Python 适配层。

### 2.3 核心挂载

| 挂载 | 技法 |
|---|---|
| `/predict` | 西占推运全家桶（返照/年主/太阳弧/行星弧/波斯/主限/PD 盘/3D/极点/法达/129/ZR/骰子） |
| `/india` | 印度占星排盘/生时校正 |
| `/modern` | 合盘/组合盘/时空中点 |
| `/germany` | 汉堡学派中点 |
| `/jieqi` | 节气/农历 |
| `/chart3d` | 3D 多中心盘 |
| `/jdn` | 儒略日 |
| `/calc` | 方位角/坐标转换 |
| `/qizhengelection` | 七政择日动盘/日月食/方位搜索 |
| `/location` | 占星地图 ACG |
| `/cetian` | 策天飞星/移语 |
| `/astroextra` | 扩展盘/天象/世俗盘 |
| `/planetarium` | 天文馆星表/升落/轨迹 |
| `/electionscan` | 天星择日征象搜索 |
| `/qizhengelectionscan` | 七政择日搜索 |
| `/indiaelectionscan` | 印度择日搜索 |

### 2.4 kentang/kinastro 18 挂载

`taiyi`、`jinkou`、`qimen`、`wangji`、`wuzhao`、`taixuan`、`jingjue`、`shenyishu`、`geomancy`、`shaozi`、`tieban`、`fendjing`、`beiji`、`nanji`、`chunzi`、`xianqin`、`qizhengkin`、`xuanshi`。

## 3. Java 服务端

### 3.1 入口

- Spring Boot 主类：`astrostudysrv/astrostudyboot/.../AstroStudyProgram.java`
- `server.port=9999`、`server.address=127.0.0.1`
- 组件扫描：`spacex.basecomm.controller`、`spacex.astrostudy.*`、`spacex.astrostudycn.*`、`spacex.astroreader.*`、`spacex.astroesp.*`、`spacex.astrodeeplearn.*`
- 拦截链：Monitor → RequestHeader（签名/RSA）→ TransCodeAppAuth → UserToken → Permission

### 3.2 模块

| 模块 | 规模 | 职责 |
|---|---|---|
| `astrostudyboot` | 3 Java | 启动、Tomcat、CORS、RSA Filter、预热 |
| `astrostudy` | 94 Java | 西占/印占/现代/德国/ACG/择日代理；用户/账号/命盘库/AI/统计/备份/Token/验证码 |
| `astrostudycn` | 51 Java | 八字/紫微/六壬/农历/节气/卦/七政 moira |
| `astroreader` | 8 Java | 书籍上传/分章/进度/导出/TTS/直播 |
| `astrodeeplearn` | 3 Java | 深度学习样本/训练 |
| `astroesp` | 1 Java | MQTT 门锁 |
| `media` | 3 Java | 讯飞 TTS/IAT、JAVE 转码 |
| `image` | 18 Java | 二维码/图片处理 |
| `iot` | 28 Java | 工业/IoT 协议 |
| `basecomm` | 41 Java | 公共常量、时间、RTMP、IM、MQTT、通知、WebSocket |
| `boundless` | 547 Java | 自研基础设施（Spring/Mongo/Redis/存储/加密/日志/Netty） |
| `astroswisseph`、`medialib` | 空 | 只有 POM |
| `astrostudytest` | 14 main | 手工联调，混在业务 reactor |

### 3.3 端点组

| 前缀 | 代表 | 实现 |
|---|---|---|
| `/chart`、`/chart13`、`/chart12` | 本命/十三宫/十二宫 | 转发 Python，Java 补农历四柱/推运 |
| `/predict/*` | 15 个推运 | 转发 Python |
| `/india/*` | chart、rectify | 转发 Python |
| `/modern/*`、`/germany/*` | relative、midpoint | 转发 Python |
| `/astroextra/*` | 15 个扩展盘 | 转发 Python |
| `/location/*` | ACG | 转发 Python |
| `/calc/*` | azimuth/cotrans/formula | 混合 |
| `/jdn/*` | date/num | Java 本地，与 Python 重复 |
| `/jieqi/year` | 节气+四柱 | 转发 Python + Java BaZi |
| `/chart3d/state`、`/planetarium/state` | 3D/天文馆 | 转发 Python |
| `/bazi/*`、`/ziwei/*`、`/liureng/*` | 本地计算 | Java |
| `/nongli/time`、`/calendar/month` | 农历/月历 | Java |
| `/gua/*`、`/qizheng/moira` | 卦/七政规则 | Java |
| `/user/*`、`/usermgmt/*`、`/allowedcharts` | 账号/管理 | Java + Mongo/Redis |
| `/clientapp/*`、`/statis/*`、`/bak/*` | 客户端/统计/备份 | Java |
| `/aianalysis/*` | 多提供商/SSE/文档抽取/向量 | Java 代理 |
| `/astroreader/*`、`/live/*`、`/astromedia/*` | 阅读/直播/媒体 | Java |
| `/deeplearn/*`、`/door/*`、`/xunfei/*` | 深度学习/门锁/讯飞 | Java |

支付：没有独立支付模块；只有 `ClientChannel` 枚举中的微信/支付宝渠道值。

### 3.4 存储

- MongoDB：10+ DB（astrochart/astrouser/astropredictive/astrolog/astrobooks/cores/bazidb/astrodeeplearn/adminuser）
- Redis：`comm`、`rtmp`
- MySQL：配置存在但未启用（遗留）
- 本地磁盘缓存：`ParamHashCacheHelper`（默认 512MB）
- Mongo 本地降级：`~/.horosa-cache/mongo-fallback`
- 对象存储：BOS/FastDFS
- MQTT、RTMP/HTTP-FLV

### 3.5 协议与安全

- 客户端 → Java：`Token`、`Signature`、`ClientChannel`、`ClientApp`、`ClientVer`、`LocalIp`；`SHA256(token + signKey + channel + app + ver + body)`。
- 请求体可 RSA/GCM 加密；响应 `{ResultCode, Result}`。
- Java → Python：普通 JSON POST，无签名、无 RSA，仅回环。
- Python：CherryPy `Access-Control-Allow-Origin: *`，无鉴权，绑定 127.0.0.1。
- 前端旁路：`astrostudyui/src/integrations/kentang/serviceRoot.js` 把 `:9999` 改写为 `:8899`，直连 Python。

## 4. 运行拓扑

```text
[桌面壳/浏览器]
   │ A. 签名 + RSA/GCM，{ResultCode,Result}
   ▼
[Java Spring Boot :9999]
   ├─ 本地：八字/紫微/六壬/农历/节气/卦/七政 moira/JDN
   ├─ 代理：西占/印占/现代/德国/ACG/扩展盘/3D/天文馆/calc
   ├─ 用户/命盘库/AI/Reader/Admin
   ├─ MongoDB（可选，本地 fallback）、Redis（桌面禁用）
   └─ MySQL（遗留，未启用）
   │ B. 普通 JSON POST
   ▼
[Python CherryPy :8899]
   ├─ 根服务 + 16 核心挂载 + 18 kentang/kinastro 挂载
   └─ flatlib + pyswisseph + vendor 引擎 + 只读 SQLite

[桌面壳/浏览器] ── C. 无签名、CORS 直连 ──► [Python :8899]
```

关键事实：

- Java 的八字/农历仍反向调用 Python `/jieqi/*`，并非自包含。
- Python 不反向调用 Java。
- 前端保留历史端口常量 8892/8893/8894/8895/8898，全部重写到 8899。

## 5. 共享数据资产

| 类型 | 路径 | 大小 |
|---|---|---:|
| 瑞士星历 | `flatlib-ctrad2/flatlib/resources/swefiles` | 约 123MB（157 文件） |
| 星历副本 | `flatlib-ctrad2/build/lib/.../swefiles` | 约 123MB（重复） |
| BSC5 恒星表 | `astropy/resources/bsc5-horosa.json` | 约 1.0MB |
| 玄史公共库 | `astropy/astrostudy/xuanshi/data/public_data.sqlite` | 约 35MB |
| 玄史编辑库 | `.../editorial.sqlite` | 约 64MB |
| 玄史地理 | `.../china.geo.json` | 约 424KB |
| 地占数据 | `.../geomancy/data/*.json` | 约 162KB |
| kinastro 数据 | `vendor/kinastro/astro/data` | 约 17MB（含 16.4MB CJK 字体） |
| 铁板长表 | `.../tieban/data/tiaowen_full_12000.json` | 约 1.3MB |
| 城市数据 | `vendor/kinastro/tools/cities/*`、`astrostudyui/src/data/citiesFull.json` | 26.8MB + 925KB + 3.8MB（三份） |
| 名人库 | `astrostudyui/public/astrodata/astrodata-aa.sqlite.gz` | 约 50MB |
| 塔罗牌面 | `astrostudyui/public/tarot-art` | 约 2.2MB |

## 6. 重写应消除的问题

1. 双计算后端（Python/Java）。
2. Java 反向依赖 Python 历法。
3. 双请求协议（签名信封 vs 裸 JSON/CORS *）。
4. 双缓存/三层缓存与多个版本盐。
5. 薄代理 Controller 泛滥（55 Controller、211 Mapping）。
6. 算法重复：JDN、农历/节气、七政规则各两套。
7. 星历/数据重复：`build/lib`、城市三份、0 字节占位。
8. vendor 过度打包（Streamlit 整包、字体、docs/tests）。
9. 兼容层/环境开关过多（lazy mount、startup gate、sys.modules purge、streamlit stub）。
10. 模块/仓库卫生（空模块、无根 POM、手工 main 混入 reactor）。
11. 存储 sprawl（10+ Mongo DB、Redis、未启用 MySQL）。
12. 明文密钥（BOS/SMTP/MQTT/RSA/管理员）。
13. 前端直连引擎端口，绕过鉴权/审计/限流。

## 7. B1 目标分层

### L0 核心计算引擎（纯 Rust library）

- 星历、时间尺度、儒略日、历法、节气、本命盘、推运、各术数内核、地占、印占、七政、择日扫描。
- 无 HTTP/DB/文件扫描/全局可变状态；强类型输入输出；只读、版本化、可校验资产。

### L1 技法适配/规范化层

- 把 L0 结果映射为统一 `ChartRequest`/`ChartResult`/`PredictionResult`。
- kind 注册表、版本号、流派参数、坐标/时区规范化、结果整形。
- 替代 Python 35 个薄适配器 + Java 55 个 Controller 的双重白名单。

### L2 服务编排层（Rust server）

- 单一 HTTP API、鉴权、账号、命盘库、AI 代理、Reader/Media 可选、缓存、限流、审计、健康检查。
- 只调用 L0/L1 进程内接口；不再 Java 调 Python 或 UI 直连引擎。
- 本地 SQLite（用户/命盘/书籍/缓存元数据）；可选 Postgres/Mongo 云端同步；Redis 仅会话/短期缓存。

### L3 可选云边缘

- 账号同步、AI 供应商网关、对象存储、RTMP/媒体、支付/订阅、管理后台、遥测。
- 桌面离线时 L0/L1/L2 完整可用；云边缘只做增强。
- 支付作为独立服务，不混入命盘库。

### 横切

- 单一协议、单一历法权威、单一缓存层、单一数据资产清单、单一技法注册表。
- 测试基线：Python 3 万行 + Java 测试转 Rust golden/fixture，覆盖 `/chart`、`/predict/*`、`/india/*`、`/jieqi/*`、`/bazi/*`、`/ziwei/*`、`/liureng/*`、`/qimen/pan`、`/taiyi/pan`。
