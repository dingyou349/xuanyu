// 临时诊断脚本（诊断完成后删除）：往 `astro_relative.rs` 的 tests 模块尾部追加一个
// `#[ignore]` 的 dump 用例，把 astrology 某用例的完整输出写到 %TEMP%，便于与金标逐键比对。
// 用法：node scripts/ai-oracle/tmp-dump-astrology.mjs  [--remove]
import fs from "node:fs";
import path from "node:path";

const target = path.resolve("rust/horosa-engine/src/contract/astro_relative.rs");
const marker = "fn debug_dump_astrology()";
const remove = process.argv.includes("--remove");

const block = `
    /// 临时诊断（诊断完即删）：把 astrology 某用例输出写盘，便于与金标逐键比对。
    #[test]
    #[ignore = "临时诊断"]
    fn debug_dump_astrology() {
        use super::super::goldens::cases;
        let case_id = std::env::var("DEBUG_CASE").unwrap_or_else(|_| "b01".into());
        let all = cases("astrology");
        let case = all
            .iter()
            .find(|c| c["id"].as_str() == Some(case_id.as_str()))
            .expect("case");
        let validated = validate(&case["request"]).unwrap();
        let actual = super::astrology(&validated).unwrap();
        let path = std::env::temp_dir().join(format!("debug_astrology_{case_id}.json"));
        std::fs::write(&path, serde_json::to_vec_pretty(&actual).unwrap()).unwrap();
        println!("wrote {}", path.display());
    }
`;

let src = fs.readFileSync(target, "utf8");
const present = src.includes(marker);

if (remove) {
  if (!present) {
    console.log("dump test not present, nothing to remove");
    process.exit(0);
  }
  const idx = src.indexOf("    /// 临时诊断（诊断完即删）：把 astrology 某用例输出写盘");
  if (idx < 0) throw new Error("dump block start not found");
  const endMarker = "    }\n";
  const end = src.indexOf(endMarker, src.indexOf(marker)) + endMarker.length;
  src = src.slice(0, idx) + src.slice(end);
  fs.writeFileSync(target, src, "utf8");
  console.log("dump test removed");
  process.exit(0);
}

if (present) {
  console.log("dump test already present");
  process.exit(0);
}

// 追加到 tests 模块最后（文件以 "\n}\n" 结束）
const lastBrace = src.lastIndexOf("}");
if (lastBrace < 0) throw new Error("closing brace not found");
src = src.slice(0, lastBrace) + block + src.slice(lastBrace);
fs.writeFileSync(target, src, "utf8");
console.log("dump test appended");
