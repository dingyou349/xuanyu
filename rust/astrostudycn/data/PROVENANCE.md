# 数据文件 provenance

| 文件 | 来源（旧核心完整源码） | sha256 |
|---|---|---|
| `data/jieqi_chef.json` | `.data/pc-core-build-spike/source/astrostudy/src/main/java/spacex/astrostudy/helper/JieqiChef.json`（原 Java 以 classpath 资源加载：`FileUtility.getStringFromClassPath("spacex/astrostudy/helper/JieqiChef.json")`，见 `NongliHelper.java:166`） | `f4e118db75631e78aaded5006af1dd57524366045dd4345e98f009c128781ede` |

用途：旧 Java `NongliHelper` 的「人元司令」（`chef`，如「癸水用事」）与 `jiedelta` 由该表按
「上一节 + 天数」查段得到（`NongliHelper.java:669-698`）。crate 内 `src/bazi.rs` 逐字按该算法查表，
不新增/改写任何常量。
