// 修掉 v2 补丁留下的多余 `}`（`project_java_four_columns` 之后多了一层）。
import fs from "node:fs";
import path from "node:path";

const target = path.resolve("rust/horosa-engine/src/contract/astro_relative.rs");
let src = fs.readFileSync(target, "utf8");
const broken = `    let mut out = value.clone();
    walk(&mut out);
    out
}

}

/// \`BaZi.java:410 genLifeMasterDeg\``;
const fixed = `    let mut out = value.clone();
    walk(&mut out);
    out
}

/// \`BaZi.java:410 genLifeMasterDeg\``;
if (!src.includes(broken)) throw new Error("多余括号段落未找到（可能已修）");
src = src.replace(broken, fixed);
fs.writeFileSync(target, src, "utf8");
console.log("removed stray brace");
