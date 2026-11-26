# 玄语印度占星三流派统一 Prashna 服务原版对齐验收
日期：2026-10-12。基于最新 origin/master 基线 00c89d0。此前已验收 KP、Parashari、Tajika 三个问事子模块，本次补齐原版服务组合的真正原生 Rust 实现。

## 核心源码与独立真值
原版权威 Python: astropy/websrv/webindiasrv.py 中的 _compute_prashna、_prashna_kp_block、_prashna_page_kernel、_prashna_parashari_block、_prashna_tajika_block。原版真实 Python/Swiss 运行结果已在较早阶段冻结于 web/src-tauri/test-data/india-prashna-oracle.json，包含 835 条纯函数 golden 和 406 条服务 golden。本次复用已保存的独立原版执行结果，未执行 Python 生成器，也没有用 Rust 或测试桩回填 oracle。

## 本轮实现
- 原先未启用、只能返回 None 的 web/src-tauri/src/india_prashna.rs 被真实 Rust 代码替代，lib.rs 正式注册该模块并为 india/prashna/full 注册统一 RPC。
- 冻结的 prashnaTime 是显式启用条件。无输入、非法日期、年份 0 和超过 Python datetime 取值范围的年份返回 null，不会生成示例问事。
- prashnaSchools 按原版逐字逗号拆分且只过滤空标识，保持大小写和前导空格。空输入默认只启用 KP；未知流派原样显示但不执行。
- 统一返回 questionTime、matter、schools 和实际请求的 KP/Parashari/Tajika 子对象。KP 独立页面附加 targetLon 不属于原版统一接口，组合时移除。
- KP 严格使用原版的 1–249 问数 Placidus；另外两派独立使用页面岁差、宫制、真实问时 D1。原版先将 matter 非字符串值按 Python 规则转为文本再向子流派传递。
- 子块抛异常按原版处理；KP 内部报错返回 available:false, reason:kp_block_error，不用 null 掩盖；页面宫位无法生成时省略不支持的页面流派对象。
- 缺本命、缺本命月亮在 Parashari 维持 taraBala/chandraBala 为 null。RPC 可用真实出生参数计算 natal D1，或显式 natal:null 禁止生成本命。
- 主 India Chart 计算器只在 prashnaTime 明确存在时设置 jyotish.prashna；没有问时的普通本命盘不无故增加耗时。
- VedicUnifiedPrashnaPanel 连接原生 RPC，允许一次冻结时间自由选择三流派、设 KP 问数及事项、本命联动开关；验证缺流派/缺字段的异常响应。保留原有三个独立面板供细节分析。

## 原版对验涵盖的边界
- 835 条纯算法测试：问数分段 260、问数经度 249、事项裁决 56、Vimshottari 分层 246、Asc 反解 24。
- 406 条完整原版服务样例：16 个期望 null 的异常问时，KP、三派同时选择、只选择单派、未知流派、大小写/空格、非字符串事项、非法主判宫、空本命与缺月亮、非物理纬度、跨岁差参数、极区日出及历史日期。
- 本次修复原先 Rust 不支持的原版日期区别：Python datetime 不接受公元 0；公元 1400 的 Swiss/flatlib 历法星期按 JD/时区计算，而非 Rust proleptic Gregorian 的 weekday。
- 原版在非法 KP 主判宫字符串时保留 kp_block_error 两字段对象；统一返回不能将其偷换为 null。
- Rust 源验证测试使用原版深层 JSON，文本、数组顺序、字段、null 严格相等；经度/浮点允许原 golden 测试夹具既定 1e-8 绝对误差。测试 oracle 只在测试编译条件下装载，生产运行时完全计算。

## 验证
- cargo test --manifest-path web/src-tauri/Cargo.toml owned_prashna_original_pure_functions --lib
- cargo test --manifest-path web/src-tauri/Cargo.toml owned_prashna_original_service_outputs --lib
- cargo test --manifest-path web/src-tauri/Cargo.toml owned_prashna_actual_native_kernel_compounds --lib
- cargo test --manifest-path web/src-tauri/Cargo.toml --lib
- pnpm --dir web typecheck
- pnpm --dir web exec vitest run tests/vedic-prashna-unified-native.test.tsx tests/vedic-kp-horary-native.test.tsx tests/vedic-tajika-horary-native.test.tsx tests/vedic-parashari-horary-native.test.tsx tests/vedic-studio.test.tsx
- pnpm --dir web build

## 未完成与保护
本轮只声称被原版独立 golden 覆盖的 Prashna 三流派组合达到对齐目标，不代表星阙其余全部印度占星、紫微、数算、西占或七政四余功能均完成。此前前端整套回归仍有已记录的失败，专项前端通过不可概括为全前端通过。保留其他会话 Android 大型星历资源、gradlew 行尾以及神数正传独立来源脚本/oracle 的本地未提交状态，不擅自混入本次提交。
