# bazi 命宫/身宫 参考实现（Java，round 123 发现）

`FourColumns.java:159 setupMing` / `:177 setupSheng`：

```java
int nongliMonth = StemBranch.ZiMonth.get(month.branch.cell);
int sunMonth    = StemBranch.SigSunMonth.get(StemBranch.SignZi.get(sunInfo.get("sign")));   // 身宫用 SigSunMonthInv
int mdelta = sunMonth - nongliMonth;
int mziIdx = 13 - nongliMonth;                 // 身宫: (nongliMonth-1)%12
int tmidx  = StemBranch.BranchIndex.get(time.branch.cell);
int n = (3 - tmidx + 12) % 12;                 // 身宫: (tmidx - 9 + 12) % 12
...
this.ming = new GanZi(gan, zi, phaseType);
```

→ 命宫/身宫依赖 **太阳宫（sunInfo.sign → 月将/太阳星座）** 与农历月，而不是引擎现有的「月支+时支」简化算法。
这解释了 `gong12God` 里 `命/身` 角色与夹具不符；`时` 角色偏差很可能也源于命宫/身宫链路的 `gan`（天干起法）在参考里由 `mdelta` 组合而来。

## 下一步
1. 在 Rust 侧实现参考 `setupMing/setupSheng`：
   - 需要 `SunInfo`（太阳星座）——检查引擎是否已算（`sunInfo.sign`）；
   - `ZiMonth`、`SigSunMonth`、`SigSunMonthInv` 三张表需从 Java 源码/资源导出（可复用 gong12 资源文件方式）；
2. 用新 ming/shen 干支重跑 `gong12God` 8 角色断言；
3. 全绿后推广 10 流年 × 9 大运。
