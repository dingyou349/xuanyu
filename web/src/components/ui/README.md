# UI 基础组件

本目录是应用的 shadcn/ui 基础层，使用 `components.json` 中的 Base UI 配置和项目现有的 `--xy-*` 主题令牌。新增通用交互时，优先组合这里的组件，再由业务组件提供文案和状态；视觉规范以仓库根目录与 `web/` 下的 `DESIGN.md` 为准。

`xq-ui/` 提供既有业务 API 的兼容层：表单、选择器、弹层、卡片、空态、骨架屏、折叠区与通知展示分别复用对应的基础组件；按钮直接使用 Button。`unstyled` 用于保留兼容组件的现有 CSS、领域承载或专用 render，不是新页面的默认样式选项。

需要真实 `HTMLSelectElement`、form.elements、FormData、多选及浏览器菜单的字段使用 NativeSelect；新弹出式选择使用 Select / Combobox。通知的队列和定时关闭由 `XQToastProvider` 和 Base UI `Toast` 管理。修改这些行为时，应同时验证键盘、焦点、无障碍名称、表单重置及移动端布局。

Solid Glass 由 `styles/v2/solid-glass-adapter.css` 统一适配。默认控件和内容表面通过 `data-solid-glass` 标记接入：`button`、`field`、`choice`、`segment`、`card`、`frame`、`skeleton`、`pane`。数值输入只在 Group 外框显示材质；表格只处理外框，行和单元格保持平面；弹窗只标记实际内容表面，定位包装和遮罩保持原有行为。`unstyled` 不自动获得材质；已有业务语义类由适配层显式映射，新增业务优先使用共享组件或这些角色。

边缘、控件、卡片、浮层和选中态共用 `--sg-shadow-*` 配方。嵌套卡片只保留内缘；高对比度、强制颜色和减少透明度会统一关闭装饰阴影。检查夹具为 `tests/fixtures/solid-glass-components.html`。

字段使用 FieldRow 的 label/hint/error 与 density；NumberDraftInput 保留字符串草稿，分别提供 onValueChange / onCommit，blur 与 enter 模式由业务选择。通用信息卡直接组合 Card 与 SectionHeader；键值行、纯展示反馈和 ResultTable 在 `components/shared`。Table 可声明 density、stickyHeader、stickyFirstColumn 和 wrap，具名表格默认提供可聚焦的局部滚动区。

尺寸/层级的生成源、断点注册、浮层容器及兼容边界见 [共享层契约](../../../../docs/architecture/ui-sharing.md)。新增页面运行 `node scripts/audit/check-ui-sharing.mjs`，对新增候选说明所有者后再更新基线。
