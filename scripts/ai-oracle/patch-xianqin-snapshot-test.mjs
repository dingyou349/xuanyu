/** task-25：演禽快照测试的「无结果不注册」断言改为挂载注册表口径（持久化快照按设计留存）。 */
import { readFileSync, writeFileSync } from "node:fs";
const url = new URL("../../web/tests/xianqin-ai-snapshot.test.ts", import.meta.url);
let text = readFileSync(url, "utf8");
let changed = 0;
const pairs = [
  [
    'import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";',
    'import { collectAiSnapshots, collectMountedAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";\nimport { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";',
  ],
  [
    "beforeEach(() => {\n  __resetAiSnapshots();",
    "beforeEach(() => {\n  __resetAiSnapshots();\n  __resetTechniqueSnapshots();",
  ],
  [
    '    const { unmount } = render(Panel({}));\n    expect(collectAiSnapshots()).toEqual([]);',
    '    const { unmount } = render(Panel({}));\n    // 挂载注册表为空；持久化仓库（原版 saveModuleAISnapshot 语义）本用例内亦无写入。\n    expect(collectMountedAiSnapshots()).toEqual([]);\n    expect(collectAiSnapshots().filter((s) => s.id === "xianqin")).toEqual([]);',
  ],
];
for (const [from, to] of pairs) {
  if (text.includes(to)) { console.log("[skip] already patched"); continue; }
  if (!text.includes(from)) { console.error(`[miss] ${from.slice(0, 60)}`); continue; }
  text = text.split(from).join(to);
  changed += 1;
}
writeFileSync(url, text);
console.log(`patched: ${changed}`);
