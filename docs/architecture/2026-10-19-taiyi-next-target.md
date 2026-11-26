# 原版归属核对（round 132）

参考核心 `.runtime/core/90269b7e…/project/astropy/websrv` 中与占卜技法相关的服务文件：

| 文件 | 对应技法 |
|---|---|
| `webqimensrv.py` | 奇门（已 Rust 还原并金标通过） |
| `webtaiyisrv.py` | **太乙** ← Python 后端实现，可直接作为移植参考 |
| （无 liuren/liuyao 服务） | 六壬/六爻 不在 Python 后端 |

→ 结论：
- **太乙是原版后端（Python）技法**，有源码 + `taiyi-original-source-oracle.json`（432KB）金标，是下一个最适合的 Rust 移植目标；
- 六壬不在 Python 后端（可能 Java 或前端），需另行确认；
- 六爻已确认原版前端（无需后端）。

## 太乙 Rust 移植步骤（下一轮）
1. 读 `webtaiyisrv.py`：入参、`taiyi` 计算模块调用、返回字段；
2. 在 `web/src-tauri/src` 新建 `taiyi_engine.rs` 逐函数移植；
3. `metaphysics_engine::compute_traditional` 增加 `"taiyi" => taiyi_engine::compute(...)`；
4. 用 `taiyi-original-source-oracle.json` 逐字段断言；
5. `server-rs` 白名单放行 `taiyi`。
