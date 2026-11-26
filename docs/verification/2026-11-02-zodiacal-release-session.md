# 黄道星释切页会话（2026-11-02）

本次检查黄道星释与其他星运技法互切时的面板、运期树及快照；已访问的面板保持挂载，切离后保留基点、AI 输出范围、展开路径和选中状态。隐藏期间更换本命会使旧快照失效，返回后采用新本命重算；迟到的旧结果不能覆盖新命盘。

本端有意修正参考端的一个换盘边界：保留运期路径而福点换座后，盘面高亮按**新运期节点**的星座更新，而不沿用旧星座。回归覆盖原选中狮子座、换盘后对应节点变为白羊座；再次点击取消树选中时仍保留盘面高亮，与参考端原有的取消选择行为一致。

## 本工作区回归

在 `web/` 中直接使用已安装的 Vitest 运行以下命令，11 个文件共 122 项通过：

```powershell
node node_modules/vitest/vitest.mjs run --configLoader runner `
  tests/direction-zr-session-v313.test.tsx tests/direction-zodiacal-release-v312.test.tsx `
  tests/direction-zr-ai-live.test.tsx tests/ai-snapshot-zr.test.ts tests/ai-snapshot-zr-panel.test.tsx `
  tests/direction-persian-session-v313.test.tsx tests/direction-persian-v313.test.tsx `
  tests/direction-persian-step-boundary-v313.test.tsx tests/direction-persian-date-v312.test.tsx `
  tests/direction-planetary-arc-display-v312.test.tsx tests/direction-retained-layout.test.ts
```

黄道星释会话测试覆盖切页无重复取数、隐藏时换本命、在途及迟到结果、换座后的选中与高亮，以及深层运期加载或失败时的快照失效与重试。波斯向运和行星弧测试覆盖相邻面板的状态保留。样式测试在 jsdom 中检查隐藏及恢复的计算样式，不能证明浏览器中的尺寸和触控效果。

`node node_modules/typescript/bin/tsc --noEmit` 通过。生产构建使用 `node node_modules/vite/bin/vite.js build --configLoader runner --outDir ../.artifacts/direction-zr-session-build/final-20261102`，4708 个模块转换后完成；构建提示动态与静态导入共用模块及大资源包。产物留在忽略的 `.artifacts/`，构建成功不代表运行时对照通过。

## 早期参考对照与限制

早期开发页面报告位于 `G:/CodexTemp/horosa-zr-revisit-v313/`。固定 1990 年东八区本命，切离返回前后，参考端和本端的基点、AI 选择、运期行、选中、高亮和快照一致，返回无新增星释请求（`same-dev`）；隐藏时改为 1985 年西五区本命后，上述字段一致，返回产生 12 个本端请求（`natal-dev`）。这两次对照只覆盖记录中的样本和状态。

早期 `same-dev-checked` 在 320／390px 模拟视口中记录状态一致、无额外请求且页面无横向溢出，但切换按钮高度为 28.96875px，低于 44px；这些数据产生于后续样式修改之前，不能作为最终样式通过的证据。

最终样式的 Chromium 布局探针在本环境未产生测量报告：Chrome 退出码为 2147483651，Edge 退出码为 3221225477。需在可运行浏览器的环境重跑 `node scripts/audit/direction-retained-layout.mjs`，才能确认最终视口尺寸及触控目标。以上证据不覆盖真实手机、原生选择菜单、Tauri 壳、其他命盘或整个星运模块。
