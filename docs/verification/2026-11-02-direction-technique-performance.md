# 推运重复切换性能（2026-11-02）

本次针对用户反馈的“切换不同推运技法要等待几秒”，在本地离线工作流中减少推运与恒星推运的重复完整盘请求。范围包括桌面统一面板、手机次限及手机恒星推运；不覆盖所有 28 项星运技法的首次加载优化。

## 已测瓶颈与改动

浏览器实际连接 `5173 → 8090`。切入推运的请求链是先获取 `progressions` 的精确推运历元、位置和相位，再按当前方法的真实历元调用 `astro.chart` 取得双轮完整盘。优化前桌面重复切回样本中，两项请求分别为 256ms 与 1370ms；两步有数据依赖，不能简单并行。切走会卸载该面板，切回来原先重复执行完整盘请求。

新增 `directionCalculationCache.ts` 只复用当前成功本命 `calculationId` 会话中的完整原生派生盘。同一完整 payload（含原生参数、完整盘标志、名称）及方法通道才命中；在途相同请求去重。结果隔离复制，失败和空盘不保留；已完成结果上限 16 项、约 16MiB，每方法通道最多两项，按最近使用淘汰。该内存估算是保留内容的近似预算，不是浏览器堆硬限制。

本命每次进入、换档、重排仍调用完整原生计算并创建新身份。请求开始、档案提交变化、退出会话或卸载会立即失效派生缓存，迟到请求不能填回新来源。面板内的显示键也纳入计算身份。缺少有效身份的普通模块直接沿用真实计算；聚合 `progressions` 请求和 AI 刷新流程不缓存。未更改星历、数学公式、原生参数或双轮数据字段。

## 实际浏览器测量

同一本地服务、档案、目标日期和默认参数，点击从主限切回推运，等到完整双轮 SVG 可见。数字包含浏览器自动化动作与可见性检查开销，只代表本机样本，不是稳定的 P95 或真实手机结果：

| 场景 | 优化前 | 优化后 | 优化后请求 |
| --- | ---: | ---: | --- |
| 桌面重复切回推运 | 1840ms | 427ms | 仅 progressions，240ms |
| 390px 模拟视口重复切回推运 | 1423ms | 463ms | 仅 progressions，277ms |
| 390px 模拟视口首次打开推运 | 未另列同批基准 | 1718ms | progressions 260ms + astro.chart 1231ms |

首次打开、换档或重排后的首次计算仍可能超过一秒。本次不以旧数据或不完整星位代替完整盘，不宣称所有技法首次打开均在一秒内完成。原始请求计时（仅记录端点、方法、耗时和体积）与截图在被忽略的 `.artifacts/direction-technique-performance/`。

## 自动化验证

冻结实现后联合运行 **18 个文件、179 项全部通过**，无失败，退出码 0。覆盖四种桌面/手机与黄道入口的卸载重挂、在途去重、目标时间和全参数变化、新本命代次首帧旧盘屏蔽、失败重试、原有相位/显示/时区，以及档案切换、AI 往返、导出和本命重排门禁。

缓存负对照（临时直接计算后恢复原字节实现）有 11 项行为断言失败；组件接入前四入口均复现重复完整盘请求。修复后缓存单测 18 项、控制器 12 项、组件专项 33 项通过，这些计数包含在上述联合回归中，不累加。

<details>
<summary>联合回归命令（web 目录）</summary>

```powershell
$taskPerfTests = @(
  'tests/direction-calculation-cache.test.ts'
  'tests/direction-original-progression-aspects-parity.test.ts'
  'tests/direction-active-profile-direct-calc.test.tsx'
  'tests/direction-ai-session-retention.test.tsx'
  'tests/direction-current-source-exports.test.ts'
  'tests/direction-legacy-ayanamsa-editor-v313.test.tsx'
  'tests/direction-mobile-progression-wheel.test.tsx'
  'tests/direction-parent-source-cache.test.tsx'
  'tests/direction-progression-chart-zone.test.ts'
  'tests/direction-progression-display-v312.test.tsx'
  'tests/direction-progression-revisit-performance.test.tsx'
  'tests/direction-progressions-parity.test.tsx'
  'tests/direction-radix-consumer-v313.test.tsx'
  'tests/direction-radix-controller.test.tsx'
  'tests/direction-radix-native-rebuild.test.tsx'
  'tests/direction-snapshot-source.test.ts'
  'tests/direction-swiss-original-real-ephemeris-progressions.test.tsx'
  'tests/workbench-topbar-integration.test.tsx'
)
node node_modules/vitest/vitest.mjs run --configLoader runner @taskPerfTests --maxWorkers=2
```

</details>

最终冻结实现后的 TypeScript `tsc --noEmit` 检查退出码 0。独立审查未发现有证据的新 P0–P2 问题。

## 环境与限制

前端仍连接此前运行的 8090 调试服务；当前源码构建的 8095 服务只做独立公开样本 HTTP 探针，没有混用两端盘数据。对 8095 的简化参数样本，多数独立推运接口在约 0.01–0.4 秒返回，完整盘约 1.5–1.7 秒；这不能代表所有选项、命盘或页面端到端速度。

另对恒星制和带秒坐标的公开样本检查了非完整盘通道：该通道会收窄参数，不能作为同精度快捷替换。现有聚合位置也缺完整盘中点、Lots 和运动状态，未用于替代双轮。

生产 Vite 构建退出码 0（4713 模块，约 1 分 49 秒）。本机沿用被忽略的 `build-with-esbuild-pipe.mjs` 适配器，把一次 esbuild 大输入从 Windows 临时文件改走管道；保留原有压缩配置，未修改依赖、ACL 或正式构建脚本。仍有现存的混合静态/动态导入及大 chunk 警告，不能据此宣称首屏包体积已优化。
