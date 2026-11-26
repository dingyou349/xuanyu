//! 塔罗 crate 内 oracle 的 m0 门禁（放在 server-rs 侧，与 conclusion_assertions 同风格）。
//!
//! 为什么在这里重复 crate 自己的单测：\`scripts/ci/m0.sh\` 只跑
//! \`cargo test --manifest-path rust/server-rs/Cargo.toml --test ...\`，跑不到
//! \`rust/horosa-tarot\` 的 \`#[cfg(test)]\`。门禁必须有独立的失败入口，否则 oracle 被改坏也没人知道。
//!
//! 真值来源（不是本测试自造）：桌面端 JS 原引擎录制，参考源 sha256 见
//! docs/parity/2026-10-10-tarot-reading-core-source-golden.md:20-22（spreads.js）与
//! docs/parity/2026-10-10-lingqi-tarot-source-golden.md:56（shuffle.js）。
//! oracle 文件本身也带 source sha 字段，本测试同时钉住字段值，参考源一漂移就红。
//!
//! 负例（手工验证，默认路径读仓库 oracle）：
//!   mkdir -p /tmp/tarot-tampered && cp rust/horosa-tarot/test-data/tarot-*-original-oracle.json /tmp/tarot-tampered/
//!   篡改 /tmp/tarot-tampered/tarot-draw-original-oracle.json 里任意 expected[].cardId
//!   TAROT_ORACLE_OVERRIDE=/tmp/tarot-tampered cargo test --offline \
//!     --manifest-path rust/server-rs/Cargo.toml --test tarot_conclusions   # 必须 FAILED

use std::collections::BTreeSet;
use std::path::PathBuf;

use serde_json::{json, Value};

const DRAW_ORACLE: &str = "rust/horosa-tarot/test-data/tarot-draw-original-oracle.json";
const SHUFFLE_ORACLE: &str = "rust/horosa-tarot/test-data/tarot-shuffle-original-oracle.json";

const DRAW_CASES: usize = 429;
const SHUFFLE_CASES: usize = 290;
const SHUFFLE_LEGACY: usize = 29;
const SPREADS: usize = 71;
const CARDS: usize = 78;

/// 参考 JS 源文件 sha256（与 oracle 里的 originalSpreadsSha256 / sourceSha256 字段同值）。
const SPREADS_SHA256: &str = "e25f7b64cae9ae1503553899e1010a91347a0e2ba2783558974fbb7052c66499";
const SHUFFLE_SHA256: &str = "a93c4a8a856ceba059f883e2f7b502971dcfcc37fe49d948a6ebbbdc64bd587f";

fn repo_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..").join("..")
}

/// 默认读仓库 oracle；TAROT_ORACLE_OVERRIDE=<目录> 时读该目录下同名文件（只用于负例演练）。
fn oracle_path(rel: &str) -> PathBuf {
    let name = rel.rsplit('/').next().expect("oracle 路径必须含文件名");
    if let Ok(dir) = std::env::var("TAROT_ORACLE_OVERRIDE") {
        let p = PathBuf::from(&dir).join(name);
        assert!(
            p.is_file(),
            "TAROT_ORACLE_OVERRIDE={} 下缺 {}（负例演练要放一份完整 oracle 副本再篡改）",
            dir,
            name
        );
        return p;
    }
    repo_root().join(rel)
}

fn read_oracle(rel: &str) -> Value {
    let path = oracle_path(rel);
    let text = std::fs::read_to_string(&path)
        .unwrap_or_else(|e| panic!("读取 {} 失败: {e}", path.display()));
    serde_json::from_str(&text).unwrap_or_else(|e| panic!("解析 {} 失败: {e}", path.display()))
}

fn u(v: &Value) -> usize {
    v.as_u64().unwrap_or_else(|| panic!("应为无符号整数，实际 {v}")) as usize
}

/// 429 例抽牌：每例逐字段比 draws（position/cardId/isReversed），并二次调用证确定性。
/// 面积：71 种牌阵、78 张牌、每例 draws 长度 == expected 长度。
#[test]
fn tarot_draw_429_original_cases_match_crate_oracle() {
    let data = read_oracle(DRAW_ORACLE);
    assert_eq!(
        data["originalSpreadsSha256"].as_str(),
        Some(SPREADS_SHA256),
        "oracle 里 spreads.js 的 sha256 与钉子不一致（参考源或 oracle 被换过）"
    );
    assert_eq!(
        data["originalShuffleSha256"].as_str(),
        Some(SHUFFLE_SHA256),
        "oracle 里 shuffle.js 的 sha256 与钉子不一致"
    );
    let cases = data["cases"].as_array().expect("draw oracle 缺 cases");
    assert_eq!(cases.len(), DRAW_CASES, "draw oracle 例数应为 {DRAW_CASES}");

    let mut spreads: BTreeSet<String> = BTreeSet::new();
    let mut cards: BTreeSet<u64> = BTreeSet::new();
    let mut checked_draws = 0usize;

    for c in cases {
        let spread = c["spreadType"].as_str().expect("spreadType 必须是字符串");
        let seed = c["seed"].as_str().expect("seed 必须是字符串");
        spreads.insert(spread.to_string());
        let params = json!({
            "seed": seed,
            "spreadType": spread,
            "size": c["opts"]["size"],
            "usesReversals": c["opts"]["usesReversals"],
            "pReversed": c["opts"]["pReversed"],
        });
        let got = horosa_tarot::tarot_draw_engine::compute_tarot_spread_draw(&params)
            .unwrap_or_else(|e| panic!("draw 计算失败 spread={spread} seed={seed}: {e}"));
        assert_eq!(got["spreadType"], c["spreadType"], "spread={spread} seed={seed}: spreadType 回显不一致");
        assert_eq!(got["seed"], c["seed"], "spread={spread} seed={seed}: seed 回显不一致");
        let draws = got["draws"].as_array().expect("draw 结果缺 draws");
        let expected = c["expected"].as_array().expect("oracle case 缺 expected");
        assert_eq!(
            draws.len(),
            expected.len(),
            "spread={spread} seed={seed}: draws 例数 {} != expected {}",
            draws.len(),
            expected.len()
        );
        assert_eq!(
            got["draws"], c["expected"],
            "spread={spread} seed={seed}: draws 与原始 oracle 不一致"
        );
        for d in draws {
            cards.insert(d["cardId"].as_u64().expect("cardId 必须是整数"));
        }
        checked_draws += draws.len();
        // 确定性：同参数二次调用必须逐字节相同（禁止内部用时间/随机数）。
        let again = horosa_tarot::tarot_draw_engine::compute_tarot_spread_draw(&params)
            .unwrap_or_else(|e| panic!("draw 二次计算失败 spread={spread} seed={seed}: {e}"));
        assert_eq!(again, got, "spread={spread} seed={seed}: 同参数二次调用结果不稳定");
    }

    assert_eq!(spreads.len(), SPREADS, "牌阵覆盖数应为 {SPREADS}，实际 {}", spreads.len());
    assert_eq!(cards.len(), CARDS, "牌 id 覆盖数应为 {CARDS}，实际 {}", cards.len());
    println!(
        "tarot-draw: {DRAW_CASES}/{DRAW_CASES} 例通过，{} 次抽牌，{} 种牌阵，{} 张牌",
        checked_draws,
        spreads.len(),
        cards.len()
    );
}

/// 290 例洗牌 + 29 例 legacy 默认参数：整对象相等（order/reversed），并二次调用证确定性。
#[test]
fn tarot_shuffle_290_and_legacy_29_match_crate_oracle() {
    let data = read_oracle(SHUFFLE_ORACLE);
    assert_eq!(
        data["sourceFile"].as_str(),
        Some("tarot\\engine\\shuffle.js"),
        "shuffle oracle 的 sourceFile 变了（参考源说明被换）"
    );
    assert_eq!(
        data["sourceSha256"].as_str(),
        Some(SHUFFLE_SHA256),
        "shuffle oracle 的 sourceSha256 与钉子不一致"
    );
    let cases = data["cases"].as_array().expect("shuffle oracle 缺 cases");
    assert_eq!(cases.len(), SHUFFLE_CASES, "shuffle oracle 例数应为 {SHUFFLE_CASES}");

    let mut sizes: BTreeSet<usize> = BTreeSet::new();
    let mut checked_cards = 0usize;
    for c in cases {
        let seed = c["seed"].as_str().expect("seed 必须是字符串");
        let size = u(&c["opts"]["size"]);
        sizes.insert(size);
        let params = json!({
            "seed": seed,
            "size": c["opts"]["size"],
            "usesReversals": c["opts"]["usesReversals"],
            "pReversed": c["opts"]["pReversed"],
        });
        let got = horosa_tarot::tarot_shuffle_engine::compute_tarot_shuffle(&params)
            .unwrap_or_else(|e| panic!("shuffle 计算失败 seed={seed} size={size}: {e}"));
        assert_eq!(
            got, c["expected"],
            "seed={seed} size={size} opts={}: shuffle 与原始 oracle 不一致",
            c["opts"]
        );
        checked_cards += got["order"].as_array().map(Vec::len).unwrap_or(0);
        let again = horosa_tarot::tarot_shuffle_engine::compute_tarot_shuffle(&params)
            .unwrap_or_else(|e| panic!("shuffle 二次计算失败 seed={seed} size={size}: {e}"));
        assert_eq!(again, got, "seed={seed} size={size}: 同参数二次调用结果不稳定");
    }

    let legacy = data["legacy"].as_array().expect("shuffle oracle 缺 legacy");
    assert_eq!(legacy.len(), SHUFFLE_LEGACY, "legacy 例数应为 {SHUFFLE_LEGACY}");
    for c in legacy {
        let seed = c["seed"].as_str().expect("legacy seed 必须是字符串");
        let got = horosa_tarot::tarot_shuffle_engine::compute_tarot_shuffle(&json!({ "seed": seed }))
            .unwrap_or_else(|e| panic!("legacy shuffle 计算失败 seed={seed}: {e}"));
        assert_eq!(got, c["expected"], "legacy seed={seed}（缺省 78 张/反转开）与原始 oracle 不一致");
        // legacy 默认 size=78。
        assert_eq!(got["order"].as_array().map(Vec::len), Some(CARDS), "legacy seed={seed}: 缺省牌数应为 {CARDS}");
    }

    assert!(sizes.contains(&CARDS), "shuffle 例必须覆盖 78 张缺省尺寸，实际 {sizes:?}");
    println!(
        "tarot-shuffle: {SHUFFLE_CASES}/{SHUFFLE_CASES} 例 + {SHUFFLE_LEGACY} legacy 通过，{} 次洗牌，尺寸集合 {sizes:?}",
        checked_cards
    );
}

/// 负例可执行性：TAROT_ORACLE_OVERRIDE 指到不存在的目录必须立刻失败，
/// 防止有人把门禁改成「读不到就跳过」。
#[test]
fn tarot_oracle_override_must_exist() {
    let path = repo_root().join(DRAW_ORACLE);
    assert!(path.is_file(), "仓库内 draw oracle 必须存在: {}", path.display());
    // 用子进程隔离 env，避免污染同进程其它测试（env::set_var 在 2021 edition 下不安全）。
    let exe = std::env::current_exe().expect("取当前测试可执行文件路径");
    let out = std::process::Command::new(exe)
        .args(["--exact", "tarot_draw_429_original_cases_match_crate_oracle", "--nocapture"])
        .env("TAROT_ORACLE_OVERRIDE", "/nonexistent-tarot-oracle-dir")
        .output()
        .expect("启动子进程失败");
    assert!(
        !out.status.success(),
        "TAROT_ORACLE_OVERRIDE 指向不存在目录时子进程必须失败（stdout={} stderr={}）",
        String::from_utf8_lossy(&out.stdout),
        String::from_utf8_lossy(&out.stderr)
    );
    println!("tarot-oracle: override 目录缺失时按预期失败（负例通路可用）");
}
