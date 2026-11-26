# 星阙 → Rust：塔罗 Opening of the Key 五操作源码验收

日期：2026-10-10
目标工程：horosa-mobile，保留所有原有未提交修改。
原始只读参照：Horosa-Web-App-comprehensively-improved-Windows
源目录：astrostudyui/src/components/tarot/engine/openingOfKey.js

## 已实现的完整五操作核心

Rust 文件 web/src-tauri/src/tarot_opening_engine.rs 是真实参数化计算模块，不从 golden 文件返回结果。

* 操作一：四元素 / YHVH 四界。对整个原始牌组独立用 seed|ook1 洗牌并发入四堆，定位指示牌。
* 操作二：黄道十二宫。对 seed|ook2 独立洗牌，按轮流发牌到十二堆并定位指示牌。
* 操作三：三十六旬。seed|ook3 独立洗牌、36 堆、定位指示牌。
* 操作四：生命树 10 质点。seed|ook4 独立洗牌、10 堆、定位指示牌。
* 前四次操作均计算原始牌朝向（Queen/Page 向右，King/Knight 向左，逆位翻向）、原始卡片计数值（标准及 sephira 宫廷质点版本）、环形 seen 防重数链（最多 13 链）、牌堆首尾向中间配对、元素尊位强弱与注释，正中单牌保持 center:true。
* 操作五：用前四步实际指示牌所在堆、链长、配对数生成原始 summary 字串；不是固定结果。
* 扩展：原本 78 张核心牌；当源读法允许 includeBlank 时动态纳入 id 78 的第 79 张空白牌、按 79 张重新消耗所有随机数。不是“原 78 张结果改个名字”。
* 源 caps.ook 严格限制于 golden_dawn、thoth。rws、tdm 的完整开钥不可用；缺少或不属于牌组的指示牌产生与源一致的明确错误。

## 真正独立源码验收（未用 Rust 生成测试预期值）

原始文件 SHA-256：
12547522ef88c35ede7864e676a7a111b28657e06f6cc16f8a36785e21f2ba0c

源 oracle 生成器：
scripts/import-tarot-opening-oracle.mjs
执行方法（参数传入原版塔罗组件目录）：
node scripts/import-tarot-opening-oracle.mjs "<original>/astrostudyui/src/components/tarot"

脚本使用 esbuild 打包并直接执行星阙原始 engine/openingOfKey.js、engine/reading.js、decks/core78.js，SHA-256 由 Node crypto 提供原 node-forge 的兼容接口。保存以下测试-only 证据：
web/src-tauri/test-data/tarot-opening-original-oracle.json

对照矩阵：
* 140 个标准 78 张案例：10 个不同种子 × 7 个指示牌 × 标准/质点双计数表，分别核对四个操作中落堆索引与名称、链上真实牌 id/朝向、首尾配对元素强弱和注释，以及第五阶段完整中文字符串。
* 24 个 79 张空白牌案例：3 个种子 × 4 个指示牌（包括空白牌 78）× 两种计数表，独立核对完整结果。
* 7 个源错误案例：缺失/null、超范围、负整数、数字字符串、小数、布尔假值和不在 78 张牌池的第 79 张。Rust 对未选与已提供但非法的指示牌严格分别返回源错误。
* 24 个 source buildReading 联动案例：Golden Dawn / Thoth / RWS、真实指示牌和 none、标准及 sephira 设置，双表联动含空白牌；Rust reading-core.ook 与原源阅读对象逐字段一致。
* 真实原生 API 额外覆盖端点、两个牌组限制、异常输入和整个 tarot 未完成的明确标记。

## 实际 Rust 原生接口

universal_backend_rpc("tarot/opening-of-key", payload):
参数 deckId=golden_dawn|thoth，seed，sigId，table=standard|sephira，可选 includeBlank=true。
返回 ResultCode:0 + 真正 Rust Result，fullReadingAvailable:false。
没有指示牌或不在牌库时与源函数一样返回明确 error 对象；非法 deck/缺 seed 不伪造成功。

universal_backend_rpc("tarot/reading-core", payload):
当 spreadType=opening_of_key 且 deckId 为 golden_dawn/thoth 时，ook 字段装载真实四操作与第五操作，用户设置 sig.mode=manual|none、ookTable、includeBlank 得到真实源结果。
rws/tdm 的 ook=null，整套 tarot 入口仍不开放。

get_backend_info().capabilities 声明 tarot_opening_of_key 子引擎，但 pendingRustTechniques 仍含 tarot，calculate_chart("tarot") 继续拒绝未完成整套技法。

## 测试与尚未完成的内容

独立 Rust 开钥专项 **4/4 通过**（含 164 组独立原版结果、7 个源错误边界及 24 组 source buildReading 联动）。Rust 原生 RPC 端到端测试 **1/1 通过**。严格非法指示牌边界修改后的最终全库 cargo test --lib **157/157 通过，0 失败，0 ignored**（实际执行退出码 0）；Rust 不再把源码的非法非空 sigId 误认为未选指示牌。

前端 TypeScript tsc --noEmit **通过**；既有 Vitest 六文件定向回归 **39/39 通过**；这不等于全量前端测试或安装包验证。
仍未完成：其它历史牌组/Lenormand、开钥可视化 UI、特殊计时与进阶读法、完整版牌义报告、Windows/Android 安装包和真机验证。不要把开钥子模块误称“全部塔罗已完工”。
