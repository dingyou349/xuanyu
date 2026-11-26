# 印占 v3.12：KP、分盘、择时、年盘与问事验证

日期：2026-10-29（Asia/Shanghai），分支 `codex/upstream-3-12-sync`。沿用原生 Rust 计算及现有前端架构，保留工作区先前改动。

## 来源与范围

来源固定为官方 v3.12.0，提交 `e31e684315804409818fcc9a89f7e7d714b03b19`。独立参考运行目录为 `.data/reference-v312/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c`；未改写参考源码。预期由该目录的原始 Python/Flatlib 与随包 pyswisseph 2.10.03 实际执行生成，生成器把来源文件 SHA-256 保存在 oracle 中。生产计算没有调用 Python，也没有加载 oracle 答案。

本记录覆盖 `india_kernel`、`india_varga`、`india_kp_muhurta`、`india_annual`、`india_transit`、`india_tajaka_pure`、`india_prashna` / `india_prashna_rules` 与对应 Vedic 界面。大运协调、基础分析和六力由同一迁移任务的其他检查覆盖。

## 迁移行为

- KP 恒以 D1 宫头计算 A/B/C/D 意义星与罗计节点代理；沿用 Placidus / 等宫降级口径，日主使用共享吠陀日。
- 择时按出生所在的日出至次日日出窗口，显示吠陀日期、星期、昼夜 Hora / Choghadia、Panchaka 与周三 Abhijit 不取吉。极区和日出浮点边界保留参考端的可用/缺项形状。
- 分盘补齐 D5 Parashara、D11 cyclic 变体、D8 固定星座规则和精确边界归后一段；六组流派对照消费 D1 原始黄经，选择后触发原生重算。
- 年盘传入实际逆行状态及年盘昼夜，修正入相/离相；太阳返照、阴历返照、三旗图使用民用历日数轴。年 Yogini 使用共享精确宿界。
- Sarvatobhadra 的牛宿字典与行运叠层保持新版口径；界面明确显示源端当前的顺序占位布局，未将其标成已完成的经典格位。
- 问事 Parashari 从 `panchanga.tithi.paksha` 取白黑分，从真实 `items/status/id` 取有效 Yoga；Tajika 传入实际逆行，按两位事项主星筛选传光、集光与月助，高阶瑜伽的数组、空数组和未取数分别展示。
- 问事解析接受民用历公元前和儒略闰日，保留显示标签；运期算术使用同一时刻的外推格里历，公元前没有 datetime 运期时明确缺项。派生问时重置继承的 `ad`，无效页面盘返回 `page_kernel_error` 和 `partialErrors`。极端纬度路径重新分配实际宫位，避免 Yoga 误读临时纬度的对象宫号。
- 四个问时输入使用共享民用历校验，保留秒数，接受公元前/1500-02-29，拒绝 1582-10-05 至 10-14 缺失日期。
- 归档/HTTP 的 `params.options` 与原生结果参数合并回显；JSON 对象形式的 `dashaVariants`、`vargaVariant` 均可恢复。切换另一盘后同步设置、分盘、大运体系及生辰。实际返回分盘优先于旧请求的分盘号，日期仍保留该盘请求原文。
- 前端与 AI 原版规范化补齐第二十三项 `deeptadiKhala`（默认 `malefic_sign`；可选 `debilitation`），键集合与新版源码一致。

## 原生验证

现存四份 kernel / KP-Muhurta / annual / transit oracle 重新从完整 v3.12 来源生成后，逐字节核对与已安装新版夹具一致。问事生成器另增历史日期、继承 `ad` 与高阶 Yoga 按对筛选的独立来源案例。

| 模块 | 原始来源覆盖 | 结果 |
| --- | --- | --- |
| Kernel | 151 全盘、47 岁差、24 宫制、282 尊贵边界；13 个原始异常按异常记录 | 5 项通过 |
| Varga | 所有支持分盘、变体、边界、宫位与 D1 原文保留 | 9 项通过 |
| KP / Muhurta | 244 包装结果，173 原生盘，10,297 纯函数边界 | 3 项通过 |
| Annual | 52 服务案例、193 辅助函数案例 | 2 项通过 |
| Transit / SBC | 2,770 纯函数结果、31 实际服务上下文 | 2 项通过 |
| Tajaka | 4,962 纯函数来源结果，含 288 项按对筛选高阶瑜伽 | 1 项通过 |
| Prashna | 413 服务案例、835 纯函数案例；139 Parashari / 138 Tajika 子块 | 18 项通过 |
| 新版集成 | D1 KP、择时、D5/D11、D8 边界、实际逆行、牛宿 | 6 项通过 |

日志：`.data/v312-locale-native-scope-green.log`、`.data/v312-locale-prashna-green4.log`、`.data/v312-locale-india-integration.log`。参考输出来自真实计算；测试没有把原生输出重新录为预期。

## 前端验证

通过 `Get-ChildItem web/tests` 选取 `vedic-*` 与 `native-vedic-*` 后运行 Vitest：**29 个文件、174 项全部通过**。日志 `.data/v312-locale-all-vedic-ui-green.log`。

新增回归先复现失败，再实施修复：归档设置回显、切换另一盘、保留非当前分盘偏好、二十三项流派规范化、高阶 Yoga 可见、四种问时控件保留秒数及民用历日期。整体回归另发现且修复“新 D9 原生结果被旧 D1 请求设置覆盖”的待计算提示问题。

`pnpm --filter horosa-web typecheck` 通过（exit 0）；本范围 `git -c core.whitespace=cr-at-eol diff --check` 通过。

## 验证边界

本记录证明上述来源语料、动态计算和界面消费回归；不据此声明全部菜单在所有视口像素一致。真实 HTTP 端点、完整应用构建及桌面/手机浏览器对照由本次整体版本验收单独记录。SBC 经典锚未在源端给出，当前顺序占位和禁用 Vedha 判定的限制被原样保留并显示。
