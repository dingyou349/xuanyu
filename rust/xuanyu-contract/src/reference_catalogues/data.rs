//! Byte-exact embedded reference resources.
//! Reuses `xuanyu_bazi::bazi_analysis::HEXAGRAMS` to avoid duplicating the 279 KB 64-gua corpus.
pub use xuanyu_bazi::bazi_analysis::HEXAGRAMS as GUA;

pub const MEIYI: [(&str, &str); 8] = [
    (
        "000",
        include_str!("../../../xuanyu-bazi/resources/bazi/meihuayi/000.json"),
    ),
    (
        "001",
        include_str!("../../../xuanyu-bazi/resources/bazi/meihuayi/001.json"),
    ),
    (
        "010",
        include_str!("../../../xuanyu-bazi/resources/bazi/meihuayi/010.json"),
    ),
    (
        "011",
        include_str!("../../../xuanyu-bazi/resources/bazi/meihuayi/011.json"),
    ),
    (
        "100",
        include_str!("../../../xuanyu-bazi/resources/bazi/meihuayi/100.json"),
    ),
    (
        "101",
        include_str!("../../../xuanyu-bazi/resources/bazi/meihuayi/101.json"),
    ),
    (
        "110",
        include_str!("../../../xuanyu-bazi/resources/bazi/meihuayi/110.json"),
    ),
    (
        "111",
        include_str!("../../../xuanyu-bazi/resources/bazi/meihuayi/111.json"),
    ),
];

pub const PITHY: &str = include_str!("../data/reference-catalogues/bazipithy.json");

pub const CLASSIC_KEYS: [&str; 3] = [
    "huangji_jingshi_shu",
    "xinyi_fawei",
    "guanwu_yanyi",
];

pub fn classic_source(key: &str) -> &'static str {
    match key {
        "xinyi_fawei" => xuanyu_ephe::pack_str!(
            "taiyi-wangji",
            "xinyi_fawei.md",
            "../data/reference-catalogues/wangji/xinyi_fawei.md"
        ),
        "guanwu_yanyi" => xuanyu_ephe::pack_str!(
            "taiyi-wangji",
            "guanwu_yanyi.md",
            "../data/reference-catalogues/wangji/guanwu_yanyi.md"
        ),
        _ => xuanyu_ephe::pack_str!(
            "taiyi-wangji",
            "huangji_jingshi_shu.md",
            "../data/reference-catalogues/wangji/huangji_jingshi_shu.md"
        ),
    }
}
