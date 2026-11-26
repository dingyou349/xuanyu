# Issue tracker: Local Markdown

本项目的任务和规格以 Markdown 文件保存在 `.scratch/` 中。

## 约定

- 每个功能一个目录：`.scratch/<feature-slug>/`。
- 规格文件：`.scratch/<feature-slug>/spec.md`。
- 每个实施任务单独一个文件：`.scratch/<feature-slug>/issues/<NN>-<slug>.md`，从 `01` 开始编号；不要将多个任务合并到同一个文件。
- 在任务文件顶部附近的 `Status:` 行记录分类状态；状态名见 `triage-labels.md`。
- 评论和讨论历史追加到文件末尾的 `## Comments` 标题下。

## 发布与读取

- 技能要求“发布到任务跟踪器”时，在对应的 `.scratch/<feature-slug>/` 下创建文件，并按需创建目录。
- 技能要求读取任务时，读取用户提供的路径；用户也可以提供任务编号。

## Wayfinding 操作

`wayfinder` 使用一张地图和各自独立的子任务文件：

- 地图：`.scratch/<effort>/map.md`，记录 Notes、Decisions-so-far 和 Fog。
- 子任务：`.scratch/<effort>/issues/NN-<slug>.md`，从 `01` 开始编号，正文记录问题；`Type:` 行为 `research`、`prototype`、`grilling` 或 `task`，`Status:` 行为 `claimed` 或 `resolved`。
- 阻塞关系：在顶部附近写 `Blocked by: NN, NN`；列出的任务全部为 `resolved` 时才解除阻塞。
- 查找可执行任务：扫描未解决、未阻塞且未认领的子任务，按编号从小到大选择。
- 认领：开始工作前设为 `Status: claimed` 并保存。
- 完成：在 `## Answer` 下追加答案，设为 `Status: resolved`，并向地图的 Decisions-so-far 追加摘要和链接。
