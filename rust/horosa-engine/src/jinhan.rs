//! 金函玉镜 crane_god（十六鹤神）——按星阙端 vendored kinqimen 实测规则逐字还原。
//!
//! 参考：`.runtime/core/…/project/vendor/kinqimen/kinqimen.py::crane_god`
//! ```python
//! dict(zip(new_list(jiazi(), "庚申"), [
//!     ["巽"]*6, ["離"]*5, ["坤"]*6, ["兌"]*5,
//!     ["乾"]*6, ["坎"]*5, ["天"]*16, ["艮"]*6]))
//! ```
//! 关键：zip 只产生 8 个键（庚申/辛酉/壬戌/癸亥/甲子/乙丑/丙寅/丁卯），其余日干支为 None。

pub const CRANE_ROTATION: [&str; 8] = [
    "庚申", "辛酉", "壬戌", "癸亥", "甲子", "乙丑", "丙寅", "丁卯",
];
pub const CRANE_GROUPS: [(&str, usize); 8] = [
    ("巽", 6), ("離", 5), ("坤", 6), ("兌", 5), ("乾", 6), ("坎", 5), ("天", 16), ("艮", 6),
];

/// 返回某日干支对应的鹤神（16/6/5 个同名卦字）；非 8 键日干支返回 None（原版行为）。
pub fn crane_god(day_ganzhi: &str) -> Option<Vec<&'static str>> {
    CRANE_ROTATION
        .iter()
        .position(|g| *g == day_ganzhi)
        .map(|i| vec![CRANE_GROUPS[i].0; CRANE_GROUPS[i].1])
}

/// 金函「局」：阴阳遁 + 日干支 + "日"（如 陽遁丙寅日）。
pub fn jinhan_ju(yin_yang: &str, day_ganzhi: &str) -> String {
    format!("{yin_yang}{day_ganzhi}日")
}
