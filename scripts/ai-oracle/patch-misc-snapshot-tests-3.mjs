/** task-18 收尾 4：塔罗快照「卸载/预览不注册」断言改为挂载注册表口径（持久化快照按设计留存）。 */
import { readFileSync, writeFileSync } from "node:fs";
const url = new URL("../../web/tests/ai-snapshot-calendar-tarot.test.tsx", import.meta.url);
let text = readFileSync(url, "utf8");
let changed = 0;
const pairs = [
  [
    "    view.unmount();\n    expect(collectAiSnapshots()).toEqual([]);",
    "    view.unmount();\n    // 卸载只注销挂载注册表；持久化模块快照（原版 saveModuleAISnapshot 语义）按设计留存。\n    expect(collectMountedAiSnapshots()).toEqual([]);",
  ],
  [
    "    expect(collectAiSnapshots()).toEqual([]);\n  });\n});",
    "    expect(collectMountedAiSnapshots()).toEqual([]);\n  });\n});",
  ],
];
for (const [from, to] of pairs) {
  if (!text.includes(from)) { console.error(`[miss] ${from.slice(0, 50)}`); continue; }
  text = text.split(from).join(to);
  changed += 1;
}
writeFileSync(url, text);
console.log(`patched: ${changed}`);
