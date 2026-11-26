//! 28 宿（不等分）与「历元起度」表——`su28Adjust` / `su28Virtual` / `fixedStarSu28` /
//! `signsRaDoubingSu28` 的共同底座。
//!
//! provenance（逐条转录，包名+版本行号可复核）：
//! - `flatlib-ctrad2/flatlib/const.py:397-424`：28 个 `START_*` = 各宿**锚定恒星**（Swiss `sweFixedStar`
//!   接受的名字；以 `,` 开头的是 Bayer 简称，如 `,kaVir` = κ Virginis）。
//! - `flatlib/const.py:542-547 LIST_FIXED_SU28`（= 上面 28 个 `START_*` 的顺序）与
//!   `:549-554 LIST_FIXED_SU28_NAME`（28 个中文宿名，角→亢→…→轸）。
//! - `astropy/astrostudy/guostarsect/guo74.py:23-52 SuDeg`：28 个**不等分宽度**。
//!   **总和 = 365.25（= 回归年天数），不是度数**——作者把它当**归一化分母**：
//!   `guo74.py:91-93` 累加 `SU28TOTALDEG`，`:137` 用 `LiCunParam['deg'] / SU28TOTALDEG * 360`
//!   折算到黄道度。故此处断言 `sum == 365.25`，**不要**强行凑成 360。
//! - `guo74.py:15-20 LiCunParam`：虚星 28 宿「历元起度」锚 `{deg: 38, sign: Scorpio, su: [房,心,…]}`，
//!   宿序从**房**开始（与 `LIST_FIXED_SU28` 的角起序不同，勿混）。
//!
//! 注意（旧核心行为，勿"修 bug"）：
//! - `fixedStars` 输出 **67 条且不按 id 去重**（`getFixedStars@3408` 直接按
//!   `const.LIST_FIXED_STARS` 逐项 append）。金标实测重复 id = `["Alcyone", "Unuk Alhai"]`
//!   （`STAR_ALCYONE` 与 `STAR_PLEIADES` 都解析到 Swiss 的 "Alcyone"；`STAR_UNUKALHAI`
//!   在 `const.py:527` 与 `:536` 各出现一次）。**这是旧核心行为，不是 bug**。

/// `LIST_FIXED_SU28_NAME`（`const.py:549-554`）——28 宿中文名（角起）。
pub const SU28_NAME: [&str; 28] = [
    "角", "亢", "氐", "房", "心", "尾", "箕",
    "斗", "牛", "女", "虚", "危", "室", "壁",
    "奎", "娄", "胃", "昴", "毕", "觜", "参",
    "井", "鬼", "柳", "星", "张", "翼", "轸",
];

/// `LIST_FIXED_SU28`（`const.py:542-547`）——各宿锚定恒星（Swiss 名字，见 `START_*` 定义 `:397-424`）。
pub const SU28_ANCHOR: [&str; 28] = [
    "Spica",
    ",kaVir",
    "Zubenelgenubi",
    ",piSco",
    "Alniyat",
    ",epSco",
    "Alnasl",
    ",phSgr",
    "Dabih",
    "Albali",
    "Sadalsuud",
    "Sadalmelik",
    "Markab",
    "Alpheratz",
    ",zeAnd",
    "Sheratan",
    ",41Ari",
    "Electra",
    ",epTau",
    "Bellatrix",
    "Mintaka",
    "Tejat",
    ",etCnc",
    ",deHya",
    "Alphard",
    ",nuHya",
    "Alkes",
    ",gaCrv",
];

/// `guo74.py:23-52 SuDeg`——28 宿不等分宽度（**和为 365.25**，作归一化分母用）。
pub const SU_DEG: [f64; 28] = [
    12.0, 9.0, 17.0, 7.0, 12.0, 9.0, 10.25, 22.0, 9.0, 10.0, 14.0, 9.0, 20.0, 15.0,
    12.0, 15.0, 11.0, 15.0, 15.0, 6.0, 9.0, 29.0, 5.0, 18.0, 13.0, 13.0, 13.0, 16.0,
];

/// `const.py:556-586 Su28WuXing`（28 项，**与 [`SU28_NAME`] 逐位对位**；注意 虚/室/尾 等为火/水火混合，
/// 不是纯五行循环，勿"顺手规范化"）。
pub const SU28_WU_XING: [&str; 28] = [
    "木", "金", "土", "火", "水", "火", "水", "木", "金", "土", "火", "水", "火", "水",
    "木", "金", "土", "火", "水", "火", "水", "木", "金", "土", "火", "水", "火", "水",
];

/// `const.py:588-617 Su28Animal`（28 项，与 [`SU28_NAME`] 逐位对位；含 日/月 交替档，勿改）。
pub const SU28_ANIMAL: [&str; 28] = [
    "木蛟", "金龙", "土貉", "日兔", "月狐", "火虎", "水豹", "木獬", "金牛", "土蝠", "日鼠", "月燕",
    "火猪", "水獝", "木狼", "金狗", "土雉", "日鸡", "月乌", "火猴", "水猿", "木犴", "金羊", "土獐",
    "日马", "月鹿", "火蛇", "水蚓",
];

/// `guo74.py:91-93`：`SU28TOTALDEG` = `SuDeg` 总和（归一化分母；365.25 = 回归年天数）。
pub fn su28_total_deg() -> f64 {
    SU_DEG.iter().sum()
}

/// `guo74.py:15-20 LiCunParam`：虚星 28 宿历元锚。
pub const LI_CUN_DEG: f64 = 38.0;
/// `LiCunParam['sign']` = `const.SCORPIO`。
pub const LI_CUN_SIGN: &str = "Scorpio";
/// `LiCunParam['su']`：宿序（自**房**起，与 `SU28_NAME` 角起序不同）。
pub const LI_CUN_SU: [&str; 28] = [
    "房", "心", "尾", "箕", "斗", "牛", "女", "虚", "危", "室", "壁", "奎", "娄", "胃",
    "昴", "毕", "觜", "参", "井", "鬼", "柳", "星", "张", "翼", "轸", "角", "亢", "氐",
];

/// `Su28Id`（`guo74.py:54-90`）：宿名 → 锚定恒星（`SU28_NAME[i] -> SU28_ANCHOR[i]`）。
pub fn su28_anchor_of(name: &str) -> Option<&'static str> {
    SU28_NAME
        .iter()
        .position(|n| *n == name)
        .map(|i| SU28_ANCHOR[i])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn su_deg_sum_is_regression_year_not_360() {
        // 旧核心用它当**归一化分母**（guo74.py:91-93 + :137），365.25 = 回归年天数，非度数。
        assert_eq!(su28_total_deg(), 365.25);
    }

    #[test]
    fn su28_wuxing_animal_align_with_names() {
        assert_eq!(SU28_WU_XING.len(), 28);
        assert_eq!(SU28_ANIMAL.len(), 28);
        // 与 SU28_NAME 对位（角/亢/氐/房 前四项抽查）
        assert_eq!(SU28_NAME[0], "角");
        assert_eq!(SU28_WU_XING[0], "木");
        assert_eq!(SU28_ANIMAL[0], "木蛟");
        assert_eq!(SU28_ANIMAL[3], "日兔"); // 房 = 日兔（不是火兔）
        assert_eq!(SU28_ANIMAL[27], "水蚓"); // 轸
    }

    #[test]
    fn su28_tables_are_consistent() {
        assert_eq!(SU28_NAME.len(), 28);
        assert_eq!(SU28_ANCHOR.len(), 28);
        assert_eq!(SU_DEG.len(), 28);
        assert_eq!(LI_CUN_SU.len(), 28);
        // 角起序：角→Spica；轸→,gaCrv
        assert_eq!(su28_anchor_of("角"), Some("Spica"));
        assert_eq!(su28_anchor_of("轸"), Some(",gaCrv"));
        // LiCun 宿序自房起
        assert_eq!(LI_CUN_SU[0], "房");
        assert_eq!(LI_CUN_SU[27], "氐");
        // 两套序互为旋转：LI_CUN_SU 的最后一个之后的循环回到房
        assert_eq!(SU28_NAME[3], "房");
    }
}
