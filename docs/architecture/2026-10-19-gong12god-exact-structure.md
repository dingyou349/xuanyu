# gong12God 精确结构（round 82 实测）

夹具 `direction[0].gong12God`：

```
list len = 10                     ← 10 个大运
  [i] = dict(8 roles)             ← 运/年/日/时/月/身/命/胎
        role = { "干": {name,event,mind}, "支": {name,event,mind} }
```

即：**每个大运 × 8 个角色 × 干/支两个维度 × 3 字段**，而不是单纯 12 宫列表。

## 实现路径（Rust）
- `auxiliary_gong12::gong12_query(x)["干"]`：按天干基准的 10 项星表；
- `auxiliary_gong12::gong12_query(x)["支"]`：按地支基准的 12 项星表；
- 每个角色的「干」项 = 以 运支(或运干寄支) 为基准，`delta_branch` 到「角色天干寄支」取星；
- 「支」项 = `delta_branch` 到「角色地支」取星；
- `mind` 字段需从 `stars` 表原始条目取（`gong12_query` 目前只回 name/event）。

## 验收
- 先对齐 `direction[0].gong12God` 的 8 角色 × 2 维 × 3 字段（48 项）；
- 再推及 10 个大运；
- 之后补 `gong12GodDirect`（若同构但基准不同）。
