// v2：把 Java DTO 快照投影改成**递归**（同一规则适用于 `nongli.bazi` 与 `nongli.direct.direction[*]`
// 的 `mainDirect`/`subDirect`），因为金标里这些 GanZi 对象的 神煞数组/卦字段同样全空/全 null。
//
// 规则（只作用在 GanZi / Cell 形状的对象上，避免误伤 `guolaoGods.ziGods.*` 那些「数组即数据」的节点）：
// - Cell（含 `cell` + `relative`）：`goodGods/badGods/neutralGods/taisuiGods` → `[]`，`gua` → null；
// - GanZi（含 `stem` + `branch` 对象）：柱级 `goodGods/badGods/neutralGods` → `[]`、
//   `gua64/huGuaUp/huGuaDown/huGua/tongGua` → null、`starCharger` → null、删 `naYin`；
// - 其余节点递归。
// 用法：node scripts/ai-oracle/fix-astrology-ganzi-projection.mjs
import fs from "node:fs";
import path from "node:path";

const target = path.resolve("rust/horosa-engine/src/contract/astro_relative.rs");
let src = fs.readFileSync(target, "utf8");

// 1) 用递归版替换 v1 的 project_java_four_columns
const startMarker = "/// `OnlyFourColumns.getNongli()` 的 `bazi` 快照投影（Java DTO 字段语义）。";
const start = src.indexOf(startMarker);
if (start < 0) throw new Error("v1 投影函数未找到");
const endMarker = "\n}\n";
const bodyEnd = src.indexOf("\nfn project_java_four_columns", start);
const end = src.indexOf(endMarker, bodyEnd);
if (bodyEnd < 0 || end < 0) throw new Error("v1 投影函数结尾未找到");
const newFn = `/// Java \`OnlyFourColumns.getNongli()\` 的**快照投影**：\`bazi\` 与 \`direct.direction[*]\` 里的
/// GanZi/Cell 对象是「神煞与卦字段尚未回填」的状态（金标 19 例实测）。
///
/// 只对 **GanZi/Cell 形状**的对象动手，避免误伤 \`guolaoGods.ziGods.*\`（那里的
/// \`goodGods/badGods/neutralGods/taisuiGods\` 是**真实数据**，必须保留）：
/// - Cell（含 \`cell\` + \`relative\`）：\`goodGods/badGods/neutralGods/taisuiGods\` → \`[]\`、\`gua\` → null；
/// - GanZi（含 \`stem\` 与 \`branch\` 对象）：柱级 \`goodGods/badGods/neutralGods\` → \`[]\`、
///   \`gua64/huGuaUp/huGuaDown/huGua/tongGua\` → null、\`starCharger\` → null、删 \`naYin\` 键
///   （金标柱级只有小写 \`naying\`）；
/// - 其余节点递归（\`direction[*].mainDirect/subDirect[j]\`、\`stemInBranch\` 等一视同仁）。
fn project_java_four_columns(value: &Value) -> Value {
    fn is_cell(map: &Map<String, Value>) -> bool {
        map.contains_key("cell") && map.contains_key("relative")
    }
    fn is_ganzi(map: &Map<String, Value>) -> bool {
        map.get("stem").map(Value::is_object).unwrap_or(false)
            && map.get("branch").map(Value::is_object).unwrap_or(false)
    }
    fn walk(value: &mut Value) {
        match value {
            Value::Array(items) => {
                for item in items.iter_mut() {
                    walk(item);
                }
            }
            Value::Object(map) => {
                if is_cell(map) {
                    for key in ["goodGods", "badGods", "neutralGods", "taisuiGods"] {
                        if map.contains_key(key) {
                            map.insert(key.into(), json!([]));
                        }
                    }
                    if map.contains_key("gua") {
                        map.insert("gua".into(), Value::Null);
                    }
                } else if is_ganzi(map) {
                    for key in ["goodGods", "badGods", "neutralGods"] {
                        if map.contains_key(key) {
                            map.insert(key.into(), json!([]));
                        }
                    }
                    for key in ["gua64", "huGuaUp", "huGuaDown", "huGua", "tongGua"] {
                        if map.contains_key(key) {
                            map.insert(key.into(), Value::Null);
                        }
                    }
                    if map.contains_key("starCharger") {
                        map.insert("starCharger".into(), Value::Null);
                    }
                    map.remove("naYin");
                }
                for child in map.values_mut() {
                    walk(child);
                }
            }
            _ => {}
        }
    }
    let mut out = value.clone();
    walk(&mut out);
    out
}
`;
src = src.slice(0, start) + newFn + src.slice(end);

// 2) nongli.bazi 用递归版：project_java_four_columns(four) 不变（签名仍 &Value → Value）

// 3) nongli.direct.direction 也过同一投影
const oldDirect = `                "direction": bazi_full.pointer("/bazi/direction").cloned().unwrap_or_else(|| json!([])),`;
const newDirect = `                "direction": project_java_four_columns(
                    &bazi_full.pointer("/bazi/direction").cloned().unwrap_or_else(|| json!([])),
                ),`;
if (!src.includes(oldDirect)) throw new Error("direction 插入点未找到");
src = src.replace(oldDirect, newDirect);

fs.writeFileSync(target, src, "utf8");
console.log("patched: recursive ganzi projection + direction projection");
