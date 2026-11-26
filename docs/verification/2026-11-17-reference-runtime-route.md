# 参考端 8004 运行链只读核对

2026-11-17 02:44（+08:00）对本机监听、进程命令行、安装包和六组源码作只读检查；没有请求计算接口、运行测试或源计算，也没有更改或停止服务。进程与监听信息是该时刻快照。

## 静态页面与浏览器后端选择

`127.0.0.1:8004` 的监听 PID 为 44112，父进程 21864 是本工作区 `run-owned.py` 托管器。子进程启动时间为 2026-11-16 03:59:49，其命令为：

```text
C:\ProgramData\anaconda3\python.exe C:\Users\mi\Desktop\Horosa\horosa-mobile\scripts\audit\serve-installed-reference.py
```

该脚本 SHA-256 为 `d6c2b41897e01555640a7e7c3bd9f096655197f846aaad648e265b7ec1766b63`，修改时间早于进程启动；它以 `SimpleHTTPRequestHandler` 提供 `%LOCALAPPDATA%/Programs/Horosa/resources/rt/rt/bundle/dist-file` 的静态文件，没有请求转发逻辑。当前检查进程环境的 `LOCALAPPDATA` 为 `C:/Users/mi/AppData/Local`，对应安装目录存在；未读取 PID 44112 的环境块，所以其完整静态根是基于同账号环境与脚本的推断。

该目录的 `index.html` 加载 `umi.4da8b0ed.js`（SHA-256 `6745d9c52709a5fd8dab80c653c8451cac750dae36f3ab1fb406b7163f5be4f0`）；`build-info.json` 记录前端构建 commit `18832889c37bb80eda9211a2b617a3839ae29012`、`dirty:false` 和 `2026-11-13T05:42:03.027Z`。这是前端构建自述，不是 Java/Python 服务来源证明。

已直接检查安装包 JS：本地页面先看 URL `srv`，然后依存储模式选择 `horosaLocalServerRoot`；无优先存储时由页面端口加 1999，因此普通 `:8004` 初值是 `http://127.0.0.1:10003`。身份检查和自愈候选还包含存储值及 `http://127.0.0.1:9999`，也可能被关闭或受到 query、手动/固定设置影响。该逻辑与参考源码 `astrostudyui/src/utils/constants.js:42`、`:79`、`:163` 及 `backendIdentity.js:115` 的结构相符。快照时 `10003` 无监听，`9999` 为 Java PID 32968，`8899` 为 Python PID 2000。

**这只能确定候选和监听，不能单凭静态代码断定当前浏览器已经选择 9999。** 应从现有页面只读查看完整地址栏 `srv`、本页面的 `horosaLocalServerRoot` / `horosaLocalServerRootMode` 与已发生请求的 Network 目的地址；不必触发新计算。若实际请求已到 `9999`，以下是对应运行链；否则应按浏览器实际目标重新核对。

主代理随后通过 CUA 对既有内置浏览器页面 `http://127.0.0.1:8004/#/` 作只读 CDP 检查；`performance.getEntriesByType("resource")` 显示已发生请求依次包含 `10003/common/time`、`9999/common/time`、`9999/chart`、`9999/india/chart` 和 `9999/chart`，各地址均为 `127.0.0.1`。页面当时显示完整本命盘。没有重载、点击或修改页面。该证据确认本页面已请求 9999；资源记录本身不证明每条响应状态或内容，最终 HTTP 内容另由录制器核对。

## 实际 Java → Python 配置

PID 32968 和 2000 的父进程均为 `C:/Users/mi/AppData/Local/Programs/Horosa/Horosa.exe` PID 21700；父进程启动于 2026-11-15 04:12:47，两个服务均启动于 04:12:49。Java 命令行显式设定 `--server.port=9999`、`--server.address=127.0.0.1` 和 `--astrosrv=http://127.0.0.1:8899`；Java 自己实现的入口不必然转发 Python。该进程同时启用本地 paramhash 缓存，实际返回可能来自缓存，录制时应记录缓存状态而非清理它。

Java PID 32968 当前命令行如下（此命令没有包含凭据；仅作证据，不应执行）：

```text
C:\Users\mi\AppData\Local\HorosaDesktop\embedded-runtime\89b68dde9e3daaf4a90e12d1de049a94311cf225\rt\java\bin\java.exe -Dhorosa.log.basedir=C:\Users\mi\AppData\Local\HorosaDesktop\logs\runtime\java -Dhorosa.desktop.fastPath=true -Dhorosa.runtime.owner=horosa-desktop -Djava.net.useSystemProxies=true -Dhttp.nonProxyHosts=localhost|127.*|[::1] -DsocksNonProxyHosts=localhost|127.*|[::1] -Dhorosa.mongo.serverSelectionTimeoutMS=180 -Dhorosa.mongo.connectTimeoutMS=180 -Dhorosa.mongo.readTimeoutMS=220 -XX:+UseSerialGC -Xms128m -Xmx512m -XX:+ExitOnOutOfMemoryError -Dspring.backgroundpreinitializer.ignore=true -Dlog4j2.disable.jmx=true -XX:-UsePerfData -Dspring.mvc.servlet.load-on-startup=1 -Dorg.springframework.boot.logging.LoggingSystem=none -Dlog4j2.statusLevel=WARN -Dspring.main.banner-mode=off -Djava.awt.headless=true -Duser.language=zh -Duser.country=CN -Dparamhash.cache.redis.enable=false -Dparamhash.cache.enable=true -Dparamhash.cache.local.enable=true -Dparamhash.cache.local.dir=C:\Users\mi\AppData\Local\HorosaDesktop\cache\paramhash -Dcachehelper.needcache=false -Dastrohelper.skip.inner.cached.paths=true -XX:+DisableExplicitGC -Dhorosa.cache.lazyinit=true -Dhorosa.trustedRuntime=true -Xshare:auto -XX:SharedArchiveFile=C:\Users\mi\AppData\Local\HorosaDesktop\embedded-runtime\89b68dde9e3daaf4a90e12d1de049a94311cf225\rt\bundle\astrostudyboot-exploded\appcds-static\horosa-static-e38bb95defcfc089.jsa -XX:+RecordDynamicDumpInfo -Xlog:cds=off @C:\Users\mi\AppData\Local\HorosaDesktop\embedded-runtime\89b68dde9e3daaf4a90e12d1de049a94311cf225\rt\bundle\astrostudyboot-exploded\.horosa-cp.args spacex.astrostudyboot.AstroStudyProgram --server.port=9999 --astrosrv=http://127.0.0.1:8899 --server.address=127.0.0.1 --mongodb.ip=127.0.0.1 --mongodb.host=127.0.0.1 --redis.ip=127.0.0.1 --redis.pool.timeout=400 --cachehelper.needcache=false --cachehelper.expireinsecond=300 --paramhash.cache.enable=true --paramhash.cache.redis.enable=false --paramhash.cache.local.enable=true --astrohelper.disable.request.cache=false --server.tomcat.threads.min-spare=2 --server.tomcat.threads.max=20 --needtranslog=false --spring.main.log-startup-info=false --mongo.statement.log=false
```

Python PID 2000 当前命令行明确将安装副本的 `astropy`、`flatlib-ctrad2`、`vendor` 放在 `sys.path` 前，并用 `runpy` 启动该副本的 `webchartsrv.py`（以下仅作证据，不应执行）：

```text
C:\Users\mi\AppData\Local\HorosaDesktop\embedded-runtime\89b68dde9e3daaf4a90e12d1de049a94311cf225\rt\python\python.exe -E -s -X utf8 -c "import os, runpy, sys; import mimetypes; (os.environ.get('HOROSA_PY_MIME_SHIM', '1') != '0') and setattr(mimetypes.MimeTypes, 'read_windows_registry', lambda self, strict=True: None); os.chdir(\"C:\\Users\\mi\\AppData\\Local\\HorosaDesktop\\embedded-runtime\\89b68dde9e3daaf4a90e12d1de049a94311cf225\\project\"); sys.path[:] = [p for p in sys.path if p not in (\"\", os.getcwd())]; sys.path[0:0]=[\"C:\\Users\\mi\\AppData\\Local\\HorosaDesktop\\embedded-runtime\\89b68dde9e3daaf4a90e12d1de049a94311cf225\\project\\astropy\", \"C:\\Users\\mi\\AppData\\Local\\HorosaDesktop\\embedded-runtime\\89b68dde9e3daaf4a90e12d1de049a94311cf225\\project\\flatlib-ctrad2\", \"C:\\Users\\mi\\AppData\\Local\\HorosaDesktop\\embedded-runtime\\89b68dde9e3daaf4a90e12d1de049a94311cf225\\project\\vendor\"]; runpy.run_path(\"C:\\Users\\mi\\AppData\\Local\\HorosaDesktop\\embedded-runtime\\89b68dde9e3daaf4a90e12d1de049a94311cf225\\project\\astropy\\websrv\\webchartsrv.py\", run_name='__main__')"
```

Java 所用参数文件 `.horosa-cp.args` 的 SHA-256 是 `5873ce2f7bfd20e09dc86a309970d9e00d42fa51a30f6daec0adf2caabb2e582`，其中列有 `BOOT-INF/horosa-classes.jar`、`BOOT-INF/lib/astrostudy-1.0.0.jar`、`basecomm-1.1.1.jar`、`boundless-1.2.1.2.jar`、`image-1.0.0.jar`、`astrostudycn-1.0.0.jar` 和 `BOOT-INF/horosa-uber.jar`。安装目录中前三项抽查产物散列：`horosa-classes.jar` 为 `a3a3ccbdf0a969b02387b1fa3eff3d77c9b61626af49280777c8bb5032cdaefe`，`astrostudy-1.0.0.jar` 为 `bd9ae8650543a2d683e0e9f0af9922d41b7612688d74c71f9b76211c9573e6d8`，`astrostudycn-1.0.0.jar` 为 `412902d0a20cbe57da4916845b4c78c8c2dc9c888447a1905f73959cf0e8b986`。未验证其与 checkout 源码的构建对应，也未核对所有依赖和运行时加载字节。

## Python 安装副本与 checkout 比较

安装根记为 `I = C:/Users/mi/AppData/Local/HorosaDesktop/embedded-runtime/89b68dde9e3daaf4a90e12d1de049a94311cf225/project`；checkout 根为 `R = C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c`。下表是当前磁盘原始字节 SHA-256；六组虽字节不同，但逐一将 CRLF 归一为 LF 后文本均相等，不能据此宣称业务实现不同。安装文件时间均早于该 Python 进程启动，但文件哈希与进程启动命令仍不足以证明进程当前内存中的每个模块、依赖和配置。

| 相对路径 | 安装副本 SHA-256 | checkout SHA-256 |
| --- | --- | --- |
| `astropy/websrv/webchartsrv.py` | `335338c2e5d5930c6690dc56b2501d6ebda7f2d34df6b27dd002800d0aa0d92b` | `f9724af234aab31a7722ae5489fe398157976013d337873c36ceb936e04918a0` |
| `astropy/websrv/webastroextrasrv.py` | `f25472c02efd89d5504e3b1177fc936e223218f8d29b17c4ba8de1344fd7a3f7` | `ab6cb197de539aee0a4380e7d1dd671bc8fe02f2c8f8c06ab16a160789192a6b` |
| `astropy/astrostudy/astroextra.py` | `af579ae4918d241571ce0c40319229294188dc9598a2680ec49c73dd0a4fad7f` | `3febf450c2fe34c434a640c72a88b77618c11c1e8f8b354d32036807c490abd5` |
| `astropy/websrv/webpredictsrv.py` | `f42031fa3248f1c11ed3f335916532c3db9bec3b49693daefaf2382e50a03319` | `2a6e0ed8e07b0e8d00f2111f8ce38ff9126f878a3ff217d85bb67cc0702c2ccf` |
| `astropy/websrv/webgermanysrv.py` | `48bfd0b3c414d6210e106384ceb723899b1df56a05c26bef6b55ffa4cc99d424` | `041d04cb24ace82a537190cf2ce0b91f47344c0abafdb0838b6ecbe0c3d572df` |
| `flatlib-ctrad2/flatlib/datetime.py` | `91b829f99bb6c4589ef81a2d99b0e022f7bbfcb8db10a3b2ce52bbf8b43ca910` | `7f968477bc41684cf287d85a54bd9b91c49b232b7f0bae1a47b5b8bbd177e2b0` |

当前只能说服务**从安装副本启动**，所抽查六个文件的文本与 checkout 相同；其他源、星历、环境和 Java 构建关系尚未建立。此前 checkout 的 Python 来源录制是其录制环境结果，不自动等同当前 8899，更不自动等同 Java 最终响应。后续不停止服务即可先被动核对浏览器实际目标、进程 PID/启动时间、classpath 及安装文件指纹；若要证明当前最终输出，须对确定的实际 BFF 请求记录完整响应和缓存/运行来源，不能由源码静态相似性推断。
