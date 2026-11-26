// 修 `astrology` 的两处已定位差异（契约层，`astro_relative.rs`）：
// 1) `chart.nongli.bazi` 应为 Java `OnlyFourColumns.getNongli()` 的 **四柱快照投影**
//    （神煞数组全空、`gua/gua64/huGua*/tongGua` 全 null、无 `naYin`），
//    形状/顺序统一取 `astrostudycn::bazi::legacy`（其内部 `ordered_four_columns` 已复刻
//    Java `HashSet` 桶序 + `GodRule` 插入序、`strip_na_yin`）；
// 2) `chart.nongli.direct` 应为 `{direction, directAge, directTime, directTimeJdn}` 包装
//    （`OnlyFourColumns.getNongli()`），且 `direction` 取 `reshape_direction` 的 `FateDirect[9]`
//    （含 `gong12God/gong12GodDirect`，无 `startJd`）；
// 3) `LifeMasterDeg74.house`：Java `BaZi.java:564` `sunhouse.substring(4,5)` 取到 `'e'` →
//    `getValueAsInt("e")=0` ⇒ `sunhidx` 恒 `-1`。
// 用法：node scripts/ai-oracle/fix-astrology-nongli-bazi.mjs
import fs from "node:fs";
import path from "node:path";

const target = path.resolve("rust/horosa-engine/src/contract/astro_relative.rs");
let src = fs.readFileSync(target, "utf8");
const changes = [];

// ── 1) nongli.bazi / nongli.direct ───────────────────────────────────────────
const oldBazi = `    if let Some(map) = nongli.as_object_mut() {
        if let Some(four) = bazi_core.pointer("/bazi/fourColumns") {
            map.insert("bazi".into(), four.clone());
        }
        if let Some(direct) = bazi_core.pointer("/bazi/direction") {
            map.insert("direct".into(), direct.clone());
        }
    }`;
const newBazi = `    // Java \`OnlyFourColumns.getNongli()\`（\`astrostudycn/model/OnlyFourColumns.java\`）：
    // - \`bazi\` = 该时刻的 \`FourColumns\` **快照**：神煞与卦字段尚未回填（金标实测
    //   \`goodGods/badGods/neutralGods/taisuiGods\` 全 \`[]\`、\`gua/gua64/huGua*/tongGua\` 全 \`null\`、
    //   且无 \`naYin\` 键），故按 Java DTO 做投影（\`project_java_four_columns\`）；
    // - \`direct\` = \`{direction, directAge, directTime, directTimeJdn}\` 包装，其中 \`direction\` 是
    //   \`FateDirect[9]\`（含 \`gong12God/gong12GodDirect\`、无 \`startJd\`）。
    // 形状与数组顺序一律取 \`astrostudycn::bazi::legacy\`（内部 \`ordered_four_columns\` 复刻 Java
    // \`HashSet\` 桶序 + \`GodRule\` 插入序，\`reshape_direction\` 复刻 \`FateDirect\`，见 \`shared_bazi.rs\`）。
    let bazi_full = astrostudycn::bazi::legacy(&args).map_err(engine_err)?;
    if let Some(map) = nongli.as_object_mut() {
        if let Some(four) = bazi_full.pointer("/bazi/fourColumns") {
            map.insert("bazi".into(), project_java_four_columns(four));
        }
        map.insert(
            "direct".into(),
            json!({
                "direction": bazi_full.pointer("/bazi/direction").cloned().unwrap_or_else(|| json!([])),
                "directAge": bazi_full.pointer("/bazi/directAge").cloned().unwrap_or(Value::Null),
                "directTime": bazi_full.pointer("/bazi/directTime").cloned().unwrap_or(Value::Null),
                "directTimeJdn": bazi_full
                    .pointer("/bazi/directTimeJdn")
                    .cloned()
                    .unwrap_or(Value::Null),
            }),
        );
    }`;
if (!src.includes(oldBazi)) throw new Error("nongli.bazi 原块未找到");
src = src.replace(oldBazi, newBazi);
changes.push("nongli.bazi/direct → astrostudycn::bazi::legacy + 投影");

// ── 2) LifeMasterDeg74 sunhidx（Java substring 语义） ─────────────────────────
const oldSun = `    let sun_house = sun["house"].as_str().unwrap_or("House1");
    let sunhidx: i64 = sun_house
        .trim_start_matches("House")
        .parse::<i64>()
        .map(|value| value - 1)
        .unwrap_or(0);`;
const newSun = `    let sun_house = sun["house"].as_str().unwrap_or("House1");
    // Java \`BaZi.java:564\`：\`int sunhidx = ConvertUtility.getValueAsInt(sunhouse.substring(4, 5)) - 1;\`
    // ⚠️ Java \`substring(4,5)\` 取**下标 4 的单个字符**，而 \`"HouseN"\` 的下标 4 是 \`'e'\`
    // （0..4 = H,o,u,s,e）→ \`getValueAsInt("e")\` 解析失败得 0 ⇒ \`sunhidx\` **恒为 -1**。
    // 金标 19 例实测吻合：\`hidx = (hdelta + 11) % 12 + 1\`
    // （b01：Sun=House10、hdelta=-9 → House3；b06：hdelta=0 → House12）。
    let sun_house_chars: Vec<char> = sun_house.chars().collect();
    let sunhidx: i64 = sun_house_chars
        .get(4)
        .and_then(|c| c.to_string().parse::<i64>().ok())
        .unwrap_or(0)
        - 1;`;
if (!src.includes(oldSun)) throw new Error("sunhidx 原块未找到");
src = src.replace(oldSun, newSun);
changes.push("LifeMasterDeg74 sunhidx → Java substring(4,5) 语义（恒 -1）");

// ── 3) 投影辅助函数（放在 inject_life_master_deg 之前） ──────────────────────
const helper = `/// \`OnlyFourColumns.getNongli()\` 的 \`bazi\` 快照投影（Java DTO 字段语义）。
///
/// 金标实测（19 例一致）：四柱对象的
/// - \`goodGods/badGods/neutralGods\`（柱级）与 \`goodGods/badGods/neutralGods/taisuiGods\`（stem/branch/
///   stemInBranch 元）全为 \`[]\`；
/// - \`gua\`（stem/branch/stemInBranch）与柱级 \`gua64/huGuaUp/huGuaDown/huGua/tongGua\` 全为 \`null\`；
/// - 柱级**无** \`naYin\` 键（只有小写 \`naying\`）。
///
/// 其余标量字段（\`cell/relative/element/polar/ganzi/naying/nayingElement/ganziPhase/nayingPhase/
/// zhu/xunEmpty/starCharger/zhiStarGod\`）与 \`ming12/ganHe/ziCong/…/guolaoGods/minggongMethod\` 原样保留。
fn project_java_four_columns(four: &Value) -> Value {
    const PILLARS: [&str; 7] = ["year", "month", "day", "time", "tai", "ming", "shen"];
    const PILLAR_CLEARED: [&str; 3] = ["goodGods", "badGods", "neutralGods"];
    const PILLAR_NULLED: [&str; 5] = ["gua64", "huGuaUp", "huGuaDown", "huGua", "tongGua"];
    const CELL_CLEARED: [&str; 4] = ["goodGods", "badGods", "neutralGods", "taisuiGods"];
    let mut out = four.clone();
    for pillar in PILLARS {
        let Some(row) = out.get_mut(pillar).and_then(Value::as_object_mut) else {
            continue;
        };
        row.remove("naYin");
        for key in PILLAR_CLEARED {
            row.insert(key.into(), json!([]));
        }
        for key in PILLAR_NULLED {
            row.insert(key.into(), Value::Null);
        }
        for cell_key in ["stem", "branch"] {
            if let Some(cell) = row.get_mut(cell_key).and_then(Value::as_object_mut) {
                for key in CELL_CLEARED {
                    cell.insert(key.into(), json!([]));
                }
                cell.insert("gua".into(), Value::Null);
            }
        }
        if let Some(items) = row.get_mut("stemInBranch").and_then(Value::as_array_mut) {
            for item in items.iter_mut() {
                let Some(cell) = item.as_object_mut() else { continue };
                for key in CELL_CLEARED {
                    cell.insert(key.into(), json!([]));
                }
                cell.insert("gua".into(), Value::Null);
            }
        }
    }
    out
}

`;
const anchor = "/// `BaZi.java:410 genLifeMasterDeg`（默认分支";
if (!src.includes(anchor)) throw new Error("投影辅助函数锚点未找到");
const anchorIdx = src.indexOf(anchor);
// 找到该文档注释块之前的起始（函数体插入点）
src = src.slice(0, anchorIdx) + helper + src.slice(anchorIdx);
changes.push("新增 project_java_four_columns()");

fs.writeFileSync(target, src, "utf8");
console.log("patched astro_relative.rs:");
for (const line of changes) console.log("  -", line);
