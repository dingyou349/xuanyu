# 太乙（taiyi）参考实现位置（round 133）

`project/astropy/websrv/webtaiyisrv.py` 头部：

```python
_KINTAIYI_SRC = project/vendor/kintaiyi/src
from kintaiyi.kintaiyi import Taiyi
```

即太乙算法来自 **vendored `kintaiyi`**（与奇门用 `kinqimen` 同模式），`webtaiyisrv.py` 只是 HTTP 包装 + 字段中文化（NUM_TO_GONG / GONG16_ORDER / METHOD_SOURCES 等）。

## Rust 移植路径
1. 读 `vendor/kintaiyi/src/kintaiyi/kintaiyi.py`（Taiyi 类）作为算法源；
2. 读 `webtaiyisrv.py` 的响应组装（字段名、九宫/十六宫顺序、繁体字段）；
3. 在 `web/src-tauri/src/taiyi_engine.rs` 逐函数移植；
4. 用 `taiyi-original-source-oracle.json`（432KB）逐字段断言；
5. `compute_traditional` 增加 `"taiyi"` → `server-rs` 放行。

规模评估：kintaiyi 是完整太乙排盘（计类/十六神/九宫/主客/算数等），属中大型移植（比奇门金函小、比字段修补大）。
