//! Canonical celestial-omen labels and folding rules from the reference data.

pub(super) const CANONICAL_LABELS: &[&str] = &[
    "日食",
    "月食",
    "月犯",
    "流星",
    "彗孛",
    "客星",
    "五星",
    "太白昼见",
    "老人星",
    "北斗",
    "合聚",
    "星变",
    "云气",
    "其他",
];

pub(super) fn is_canonical(label: &str) -> bool {
    label == "未分类" || CANONICAL_LABELS.contains(&label)
}

pub(super) fn fold_to_canonical(label: &str) -> &'static str {
    let value = label.trim();
    if value.is_empty() {
        return "未分类";
    }
    if value == "未分类" {
        return "未分类";
    }
    if let Some(&canonical) = CANONICAL_LABELS.iter().find(|&&item| item == value) {
        return canonical;
    }
    match value {
        "彗孛妖星" => return "彗孛",
        "五纬合聚" => return "合聚",
        "日晕日珥" => return "云气",
        "月晕" => return "月犯",
        "陨石" => return "流星",
        "雷电雹" | "风灾" | "水旱" | "地震山崩" | "生物异" | "人事异" | "天鼓" | "火灾" =>
        {
            return "其他";
        }
        _ => {}
    }
    const RULES: &[(&str, &[&str])] = &[
        ("日食", &["日食", "日蚀", "日有食之", "日掩", "日变"]),
        ("月食", &["月食", "月蚀", "月掩"]),
        ("月犯", &["月犯", "月入", "月行", "月当", "月晕", "月生齿"]),
        ("流星", &["流星", "陨星", "天狗", "陨石", "石陨", "陨于"]),
        ("彗孛", &["彗", "孛", "长星", "蓬星", "妖星"]),
        ("客星", &["客星"]),
        (
            "五星",
            &[
                "五星", "荧惑", "岁星", "太白", "辰星", "镇星", "填星", "木星", "火星", "金星",
                "水星", "土星", "犯守",
            ],
        ),
        ("太白昼见", &["太白昼见", "太白经天"]),
        ("老人星", &["老人", "南极老人"]),
        ("北斗", &["北斗", "斗", "魁"]),
        ("合聚", &["合聚", "五纬", "三星合", "聚于"]),
        ("星变", &["星变", "星陨", "星孛", "星亡", "无云而见"]),
        (
            "云气",
            &[
                "云气", "白虹", "赤气", "黑气", "黄气", "云霞", "霾", "雾", "日晕", "日珥", "戴",
                "背", "珥", "抱", "璚",
            ],
        ),
    ];
    RULES
        .iter()
        .find(|(_, words)| words.iter().any(|word| value.contains(word)))
        .map(|(label, _)| *label)
        .unwrap_or("其他")
}
