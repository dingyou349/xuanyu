# 技法还原进度与阻塞（2026-10-19，round 65）

## 已完成（Rust，零 Java/Python，逐字段验收）

### qimen（奇门遁甲）— 全部模式
| 模式 | 验收依据 | 结果 |
|---|---|---|
| 年家 year(0) | `ypan()` 真值 | `selected.年家=陰七局` ✅ |
| 月家 month(1) | `pan(2,"轉盤")` 真值 | 17/17 键、0 差异 ✅ |
| 时家 hour(3) | `qimen-core-hour.json` | 全字段 0 差异 ✅ |
| 刻家 minute(4) | `pan_minute(2)` 真值 | 17/17 键、0 差异 ✅ |
| 金函 golden(6) | `qimen-core-golden.json` | 全树 0 差异（含 allRaw 刻家） ✅ |
| 综合 overall(5) | 原版未校准 | 显式拒绝（不伪造） ✅ |

关键修复：
- 显式 `paiPanType` 优先（曾误被 qimenMode 覆盖）；
- 金函走 `qimen_jinhan_native` 独立主链（16 鹤神/局/星门神）；
- 刻家值使门宫按 9 宫循环（`% 8` → `% len`），一次修复消除 23 处差异；
- 字形白名单归一（招搖/攝提/馬星/天盤/地盤）。

验收器：`scripts/verify_qimen_contract.py`（fixture/真值 ↔ Rust BFF 递归比对）。

## 进行中：bazi（八字）

已对齐：`nongliMonth=9`、`ad=1`、`adjustJieqi=false`（3/9 参考标量）。
未对齐 6 项，其中两项被**参考源缺失**阻塞：
- `directTimeJdn = 2496586.295…` 不是常规公历儒略日（2033 年应约 2463700），
  且 Python 侧检索 `directTimeJdn/directAge` **0 命中** → 由 Java 核心生成；
- `directAge = 6.521902…` 同源，无法由「6年6个月10天」字符串精确重建；
→ 需反编译 `horosa-core.jar` 或找到 Java 源码，才可按原公式实现；在此之前保持 `null`（不造假）。

其余待补：`timeOffset/timeOffsetJDN`（apparent−raw 秒差）、`timezi`（时支序号）、`season`（旺相休囚死）。
另：bazi 深层 3102 差异主体是 `fourColumns` 结构映射（键名体系不同），属可做的结构对齐。

## 下一步建议（按可行性排序）
1. `fourColumns`/`nongli`/`direction` 结构映射（纯结构，可验证）；
2. `timeOffset/timeOffsetJDN/timezi/season`（数据在 Rust 历法/解释层，可完成）；
3. `directTimeJdn/directAge`：反编译 Java 核心后实现（或长期标注未取数）；
4. 其余技法：优先有 Python/JS 参考实现的（六壬、六爻、太乙、数算族），Java-only 的（部分紫微/七政）同样需要反编译。
