# 参考端星历请求作用域与调用顺序

本轮最终 Java 回包与旧 Python 诊断录制在少量自定义恒星制请求上不同。分别在独立 Python 进程中，以相同输入、顺序、源码、依赖和 157 个星历资源运行参考实现，唯一改变 `HOROSA_EPHE_PATH_FASTPATH`。九组 PC 分析中，Fast 1 的完整 `Result` 与 Java 全部精确相等；Fast 0 与原诊断录制相等。两组历史盘的独立模式对照也确认同样关系，逐路径差异及摘要见历史占星验收报告。没有添加人工预热日期，没有改参考目录或运行服务，也没有从本机结果构造期望。

`horosa-ephe` 增加同步 `with_reference_ephemeris_request`：Java 分析和占星的 Python 阶段使用 `Fast`，同一请求持有全局 Swiss 锁，顺序会话复用文件状态。显式 `Fresh` 和没有请求作用域的既有路径继续逐调用重设文件路径；`planet_fresh` / `fixed_star_fresh` 的语义保持不变。作用域不跨异步边界或线程；嵌套、会话重叠和逃逸期间的新请求会明确拒绝。逃逸会话继续持锁，错误和 panic 后清理资源。历法及后续独立预测计算在占星的 Python 作用域之外执行。

原生实现还需遵循源实现可观察的调用顺序。历史盘的福点原先复用会合搜索之前读取的日月；现仅在 Fast 作用域内，按参考 Fortuna 所在位置重新读取日月、Whole Sign 宫位和真实地平高度。该修复先消除了福点及非恒星差异；随后按下述源缓存和查询顺序修复剩余恒星差异，最后两套历史能力回归均通过。

## 锁覆盖修复

只读复审发现，`chartdetails` / `timelords` 在建立星历会话之前调用行星时公共函数，该函数直接执行 `swe_rise_trans`。原来两个其他调用者各自持锁，不能简单在内核无条件再次加锁。

新增跨线程回归实际失败：当一个 Fast 请求在会话间继续持锁时，另一线程的行星时计算仍提前完成。修复后，公共入口在日期验证成功后建立会话；分析和时主的已持锁调用者传入原会话，升落调用复用 `EphemerisSession::rise_set_transit`。缺失或非法日期继续返回 `None`，升落无解继续走原回退。请求参数、计算公式和数值容差未改变。

## 实际验证

| 范围 | 结果 | 日志 |
| --- | --- | --- |
| 星历库完整单元套件 | 17/17 通过，退出 0；含混合线程、错误、panic、嵌套和逃逸回归 | `.scratch/backend-technique-completion/ephe-current-full.log` |
| 行星时锁回归修复前 | 失败，确实绕过另一请求持有的锁 | `.scratch/backend-technique-completion/fixedstar-and-hours-red.log` |
| 行星时及盘面细节、时主回归 | 14/14 通过，退出 0 | `.scratch/backend-technique-completion/planetary-hours-lock-green.log` |
| 完整工作区测试目标预编译 | 退出 0；只证明编译，不代表测试通过 | `.scratch/backend-technique-completion/workspace-precompile-current.log` |
| 福点顺序修复后的历史套件 | shared 1/1 通过，BCE 1 项失败；剩余恒星差异继续定位 | `.scratch/backend-technique-completion/historical-fortuna-order-current.log` |

全仓 Rust、实际 HTTP 回放和最终恒星顺序验收待完成。测试中的显式鲜算匹配只用于定位状态差异，不作为生产替换策略。上述锁测试不证明任意外部调用原始 C FFI 或运行期间重置资源注册表安全；这里核对的是已登记的产品请求调用链。

## 最终专项复验与剩余边界

参考 PerChart 的 setupPhasis 会在构造期按源对象顺序发起偕日查询。Fast 分支现执行相同查询，并以类型缓存保留结果供序列化复用；查询异常立即终止整个事件循环。太阳即使被公开 objlists 隐藏，内部仍保存本次计算已取得的真实太阳黄经。Fresh 仅保存输入，不提前查询；缓存明确区分“尚未计算”和“计算完成但无事件”。该状态混淆有实际 RED（Some(None) 对 None），修复后三项缓存专项通过；隐藏太阳的水星阶段在 Fresh、Fast 下均通过回归。没有额外计算太阳，没有私有 JSON 字段或人工预热。

源实现的虚宿赤纬和北极星复用已完成的恒星批。原生模式 0 的虚宿现复用同盘原始 28 宿赤纬，北极星复用 67 恒星中同一颗星的完整结果，并核对 JD、地理和恒星制上下文。另新增 36 条原始请求的 Fast 1 来源实录，覆盖九种宿制各四条；它揭示模式 6 的比例运算顺序、模式 7 预先舍入的累计宿度及模式 8 锚点偏移取模顺序差异。产品改为逐步遵循参考算式；旧测试比较器和容差保持不变，新测试精确比较四个完整恒星子树。

| 当前候选专项 | 实际结果 | 日志 |
| --- | --- | --- |
| phasis 顺序、异常与 Fresh 待计算状态 | 3/3，退出 0 | `.scratch/backend-technique-completion/source-phasis-final-focused.log` |
| 隐藏太阳的真实水星阶段，含 Fresh/Fast | 1/1，退出 0 | `.scratch/backend-technique-completion/hidden-sun-final-focused.log` |
| 国老能力及 36 条 Fast 来源矩阵 | 5/5，退出 0 | `.scratch/backend-technique-completion/guolao-mode8-final-focused.log` |
| BCE 与 shared 历史能力，含 14 条占星样本 | 1 + 1 项通过，退出 0 | `.scratch/backend-technique-completion/historical-final-focused.log` |
| 现占星与非盘面部分 | 2/2，25 条盘面样本逐字段通过，退出 0 | `.scratch/backend-technique-completion/astrology-final-focused.log` |
| 九条 Java 分析完整回包，本机及服务各一组 | 1 + 1 项通过，退出 0 | `.scratch/backend-technique-completion/pc-nine-final-focused.log` |

以上领域回归的数值规则沿用各自比较器，不冒充严格十进制 HTTP 验收。61 条实际 HTTP 回放及完整工作流仍待执行。静态复核还标记了变换盘重算、重复对象、跨请求复用和其余隐藏太阳字段的边界，尚无当前样本输出失败证据，不据此声称任意公开 API 组合均已验收。类型缓存校验几何，但不含跨请求身份令牌；生产适配的作用域保持本报告登记的同步调用链。
