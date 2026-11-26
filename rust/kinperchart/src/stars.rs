//! 67 颗恒星（`fixedStars`/`stars`/`fixedStarSu28` 的体表）与北斗/北极七星。
//!
//! provenance：
//! - `flatlib-ctrad2/flatlib/const.py:520-540 LIST_FIXED_STARS`（**67 项**，顺序原样）
//! - 各 `STAR_*` 的 Swiss 名：`const.py:218-286`。两处**故意保留的重复**：
//!   1. `:222 STAR_ALCYONE='Alcyone'` 与 `:223 STAR_PLEIADES=STAR_ALCYONE` —— LIST 里两项都出现 → "Alcyone" ×2；
//!   2. `:244 STAR_UNUKALHAI='Unukalhai'` 被 `:277 STAR_UNUKALHAI='Unuk Alhai'` **覆盖**，
//!      而 LIST 里 `STAR_UNUKALHAI` 出现在 :527 与 :536 两处 → 两条都是 "Unuk Alhai"。
//!   ⇒ `fixedStars` 输出 **67 条且不按 id 去重**：`getFixedStars@3408` 直接按 LIST 逐项 append
//!   （`stars.content[id]` 取同一对象两次）。**这是旧核心行为，不是 bug**；
//!   金标实测重复 id = `["Alcyone","Unuk Alhai"]`。**勿"顺手去重"**——下面的单测就是防这个的。
//! - `const.py:383 LIST_BEIDOU`（北斗七星）与 `:387-395 LIST_BEIJI`（北极/极星七项）。
//!   取星方式：`sweFixedStar(name, jd)`（`guo74.py:132` 用法），名字里以 `,` 开头的是 Bayer 简称。
use serde_json::{json, Value};

/// `LIST_FIXED_STARS`（`const.py:520-540`，67 项，顺序原样，含两条故意重复）。
pub const FIXED_STARS_67: [&str; 67] = [
    "Algenib",
    "Alpheratz",
    "Zaur",
    "Algol",
    "Alcyone",
    "Alcyone", // STAR_PLEIADES = STAR_ALCYONE（:223）→ 旧核心输出第二条 Alcyone
    "Aldebaran",
    "Rigel",
    "Capella",
    "Betelgeuse",
    "Sirius",
    "Canopus",
    "Castor",
    "Pollux",
    "Procyon",
    "Asellus Borealis",
    "Asellus Australis",
    "Alphard",
    "Regulus",
    "Denebola",
    "Algorab",
    "Spica",
    "Arcturus",
    "Alphecca",
    "Zuben Eshamali", // STAR_ZUBEN_ELSCHEMALI（:243）
    "Unuk Alhai",     // STAR_UNUKALHAI（:527 引用；:277 覆盖值）
    "Agena",
    "Rigel Kentaurus",
    "Antares",
    "Lesath",
    "Vega",
    "Altair",
    "Deneb Algedi",
    "Fomalhaut",
    "Deneb", // STAR_DENEB_ADIGE（Alpha-Cygnus，:253）
    "Achernar",
    "Alderamin",
    "Andromeda",
    "Alrischa",
    "Mirach",
    "Almac",
    "Alnath",
    "Alnilam",
    "Menkalinan",
    "Murzim",
    "Alhena",
    "Wasat",
    "Adara",
    "Wezen",
    "Kochab",
    "Acubens",
    "Suhail",
    "Avior",
    "Vindemiatrix",
    "Miaplacidus",
    "Gacrux",
    "Acrux",
    "Unuk Alhai", // 第二处 STAR_UNUKALHAI（:536）→ 与 :527 同值，重复
    "Ras Alhague",
    "Shaula",
    "Sargas",
    "Apex",
    "Kaus Australis",
    "Peacock",
    "Alnair",
    "Nashira",
    "Skat",
];

/// `STAR_NAMES`（`const.py:288-355`）：67 星中文名（`stars` 每项第 5 元素用它）。
/// 注意条目数 = 69（含 `Zuben Elgenubi`/`Zuben Eshamali` 两条与两个 Unukalhai 写法），
/// 而 `FIXED_STARS_67` 的 **唯一 id = 65**（Alcyone/Unuk Alhai 各重复一次）→ 断言为
/// 「67 个位置逐个查得到中文名」，而非「字典长度 67」。
pub fn star_name(id: &str) -> Option<&'static str> {
    Some(match id {
        "Algenib" => "壁宿一",
        "Alpheratz" => "壁宿二",
        "Zaur" => "天苑一",
        "Algol" => "大陵五",
        "Alcyone" => "昴宿六",
        "Aldebaran" => "毕宿五",
        "Rigel" => "参宿七",
        "Capella" => "五车二",
        "Betelgeuse" => "参宿四",
        "Sirius" => "天狼星",
        "Canopus" => "老人星",
        "Castor" => "北河二",
        "Pollux" => "北河三",
        "Procyon" => "南河三",
        "Asellus Borealis" => "鬼宿三",
        "Asellus Australis" => "鬼宿四",
        "Alphard" => "星宿一",
        "Regulus" => "狮心轩辕十四",
        "Denebola" => "五帝座一",
        "Algorab" => "轸宿三",
        "Spica" => "角宿一",
        "Arcturus" => "大角",
        "Alphecca" => "贯索四",
        "Zuben Elgenubi" => "氐宿一",
        "Zuben Eshamali" => "氐宿四",
        "Unukalhai" => "天市右垣七",
        "Agena" => "马腹一",
        "Rigel Kentaurus" => "南門二",
        "Antares" => "蝎心心宿二",
        "Lesath" => "尾宿九",
        "Vega" => "织女星",
        "Altair" => "牛郎星",
        "Deneb Algedi" => "垒壁阵四",
        "Fomalhaut" => "北落师门",
        "Deneb" => "天津四",
        "Achernar" => "水委一",
        "Alderamin" => "天鉤五",
        "Andromeda" => "仙女星雲",
        "Alrischa" => "外屏七",
        "Mirach" => "奎宿九",
        "Almac" => "天大將軍一",
        "Alnath" => "五車五",
        "Alnilam" => "參宿二",
        "Menkalinan" => "五车三",
        "Murzim" => "軍市一",
        "Alhena" => "井宿三",
        "Wasat" => "天樽二",
        "Adara" => "弧矢七",
        "Wezen" => "弧矢一",
        "Acubens" => "柳宿增三",
        "Suhail" => "天社",
        "Avior" => "海石一",
        "Vindemiatrix" => "东次將",
        "Miaplacidus" => "南船五",
        "Gacrux" => "十字架一",
        "Acrux" => "十字架二",
        "Unuk Alhai" => "蜀",
        "Ras Alhague" => "侯",
        "Shaula" => "尾宿八",
        "Sargas" => "尾宿五",
        "Apex" => "太陽奔赴点",
        "Kaus Australis" => "箕宿三",
        "Peacock" => "孔雀十一",
        "Alnair" => "鶴一",
        "Nashira" => "壁垒阵三",
        "Skat" => "羽林军二六",
        "Kochab" => "帝星，北极二", // const.py:371；七政之外的固定星也在此表
        "Dubhe" => "天枢，大熊座α",
        "Merak" => "天璇，大熊座β",
        "Phecda" => "天玑，大熊座γ",
        _ => return None,
    })
}

/// `LIST_BEIDOU`（`const.py:383`）：北斗七星（Dubhe…Alkaid）。
pub const BEIDOU_7: [&str; 7] = ["Dubhe", "Merak", "Phecda", "Megrez", "Alioth", "Mizar", "Alkaid"];

/// `LIST_BEIJI`（`const.py:395`）：极星七项（Polaris…Kochab）。
pub const BEIJI_7: [&str; 7] = [
    "Polaris",
    "Edasich",
    "Thuban",
    "Ketu",
    "Alrai",
    ",zeUMi",
    "Kochab",
];

/// 北斗/极星中文名（`const.py:357-371`，与 `STAR_NAMES` 同源）。
pub const BEIDOU_BEIJI_NAME: [(&str, &str); 14] = [
    ("Dubhe", "天枢，大熊座α"),
    ("Merak", "天璇，大熊座β"),
    ("Phecda", "天玑，大熊座γ"),
    ("Megrez", "天权，大熊座δ"),
    ("Alioth", "玉衡，大熊座ε"),
    ("Mizar", "开阳，大熊座ζ"),
    ("Alkaid", "摇光，大熊座η"),
    ("Polaris", "勾陈一"),
    (",zeUMi", "勾陈四"),
    ("Edasich", "左枢"),
    ("Thuban", "右枢"),
    ("Ketu", "天龙座κ"),
    ("Alrai", "少卫增八"),
    ("Kochab", "帝星，北极二"),
];

/// 便于后续实现的 `FixedStar` 视图（`{id, type}`；真实坐标由 Swiss `sweFixedStar(name, jd)` 给出）。
pub fn fixed_star_stub(name: &str) -> Value {
    json!({ "id": name, "type": "Fixed Star" })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn fixed_stars_67_and_duplicates_are_intentional() {
        assert_eq!(FIXED_STARS_67.len(), 67, "LIST_FIXED_STARS 必须 67 项");
        // 旧核心行为：不去重。重复 id 恰为 Alcyone(×2) 与 Unuk Alhai(×2)。
        let mut seen: HashSet<&str> = HashSet::new();
        let mut dups: Vec<&str> = Vec::new();
        for s in FIXED_STARS_67 {
            if !seen.insert(s) {
                dups.push(s);
            }
        }
        dups.sort();
        assert_eq!(dups, vec!["Alcyone", "Unuk Alhai"], "重复项必须恰为这两个（勿去重）");
        // 顺序抽查（const.py:520-540）
        assert_eq!(FIXED_STARS_67[0], "Algenib");
        assert_eq!(FIXED_STARS_67[4], "Alcyone");
        assert_eq!(FIXED_STARS_67[21], "Spica");
        assert_eq!(FIXED_STARS_67[66], "Skat");
    }

    #[test]
    fn star_names_align_with_fixed_stars_67() {
        // 67 个位置逐个查中文名（唯一 id 65；Alcyone/Unuk Alhai 各重复一次 → 同 id 同名）。
        let mut unique = std::collections::HashSet::new();
        for id in FIXED_STARS_67 {
            unique.insert(id);
            assert!(
                star_name(id).is_some(),
                "FIXED_STARS_67 中的 {id} 缺少 STAR_NAMES 中文名（错位会让 stars 整组错）"
            );
        }
        assert_eq!(unique.len(), 65, "唯一 id 应为 65（67 条含两处重复）");
        assert_eq!(star_name("Algenib"), Some("壁宿一"));
        assert_eq!(star_name("Antares"), Some("蝎心心宿二"));
        assert_eq!(star_name("Skat"), Some("羽林军二六"));
    }

    #[test]
    fn beiji_skips_polaris_because_content_lookup_misses() {
        assert_eq!(BEIDOU_7.len(), 7);
        // 金标 `beidou[0].id == "Dubhe"`；Alkaid/Mizar 均在表内（Mizar 第 6、Alkaid 第 7）
        assert_eq!(BEIDOU_7[0], "Dubhe");
        assert!(BEIDOU_7.contains(&"Alkaid"));
        assert!(BEIDOU_7.contains(&"Mizar"));
        assert_eq!(BEIJI_7.len(), 7);
        assert_eq!(BEIJI_7[0], "Polaris");
        // 金标 `beiji[0].id == "Edasich"`（Polaris 在 `stars.content` 里取不到时按 try/except 跳过，
        // 故线上首条常为 Edasich —— 这是旧核心的取星顺序行为，不是表错）。
        assert_eq!(BEIJI_7[1], "Edasich");
        assert!(BEIJI_7.contains(&",zeUMi"));
    }
}
