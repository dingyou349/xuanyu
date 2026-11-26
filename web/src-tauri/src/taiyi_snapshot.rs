//! 太乙快照文案 —— 原版 `TaiYiCore.js` 的 `buildTaiyiSnapshotLines(pan)` 逐字移植。
//!
//! 该函数把断法/数理/格局/纳音/流派结果拼成人读行；文案、行序、分隔符与原版逐字一致，
//! 金标 `taiyi-original-source-oracle.json` 的 4 组 `buildTaiyiSnapshotLines` 逐行比对。
use serde_json::Value;

use crate::taiyi_duanfa::{
    active_door_jixiong, compute_ehui, compute_fenye, compute_he_shen, compute_limit_yun,
    compute_sanyuan, compute_shen_suan, compute_shi_jing, compute_taisui_alias, compute_victory,
    compute_wuziyuan,
};
use crate::taiyi_geju::compute_geju;
use crate::taiyi_nayin::compute_taiyi_nayin;
use crate::taiyi_shuli::compute_taiyi_shuli;

/// JS 真值语义（`''`/`0`/`null`/`false` 为假，对象/数组恒真）。
fn truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64().map(|f| f != 0.0).unwrap_or(true),
        Value::String(s) => !s.is_empty(),
        Value::Array(_) | Value::Object(_) => true,
    }
}

/// JS 模板字符串插值（`String(x)`）；未定义标记用 `undefined`。
fn js_text(value: &Value) -> String {
    match value {
        Value::Null => "undefined".to_string(),
        Value::Bool(b) => b.to_string(),
        Value::Number(n) => n.to_string(),
        Value::String(s) => s.clone(),
        _ => "[object Object]".to_string(),
    }
}

/// 取字段并做 JS 插值；缺失字段等同 `undefined`。
fn field(value: &Value, key: &str) -> String {
    value.get(key).map(js_text).unwrap_or_else(|| "undefined".to_string())
}

/// 取字段文本，缺失回落空串（原版模板里多数为字符串字段）。
fn field_or_empty(value: &Value, key: &str) -> String {
    value.get(key).and_then(Value::as_str).unwrap_or("").to_string()
}

fn join_texts(items: &[Value], sep: &str) -> String {
    items.iter().map(js_text).collect::<Vec<_>>().join(sep)
}

/// 原版 `buildTaiyiSnapshotLines(pan)` → 快照文案数组。
pub fn build_taiyi_snapshot_lines(pan: &Value) -> Value {
    if pan.is_null() {
        return Value::Array(Vec::new());
    }
    let mut lines: Vec<String> = Vec::new();

    if let Some(note) = pan.get("_schoolNote").filter(|v| truthy(v)) {
        lines.push(format!("流派覆盖：{}（其余从盘）", js_text(note)));
    }

    let options = pan.get("options").cloned().unwrap_or(Value::Null);
    lines.push(format!(
        "盘式：{}",
        if options.is_object() { field_or_empty(&options, "styleLabel") } else { String::new() }
    ));
    let method_label = if options.is_object() { field_or_empty(&options, "methodLabel") } else { String::new() };
    let accum_label = if options.is_object() { field_or_empty(&options, "accumLabel") } else { String::new() };
    let formula = if method_label.is_empty() { accum_label } else { method_label };
    lines.push(format!("古法公式：{formula}"));
    if options.is_object() {
        let source = field_or_empty(&options, "methodSource");
        if !source.is_empty() && source != "命法不适用" {
            lines.push(format!("古法出处：{source}"));
        }
    }

    let jiyuan = field_or_empty(pan, "jiyuan");
    if !jiyuan.is_empty() {
        let sanyuan = compute_sanyuan(pan);
        let extra = if truthy(&sanyuan) { format!("·{}", js_text(&sanyuan)) } else { String::new() };
        lines.push(format!("纪元：{jiyuan}{extra}"));
    }

    let kook = pan.get("kook").cloned().unwrap_or(Value::Null);
    let kook_text = if kook.is_object() { field_or_empty(&kook, "text") } else { String::new() };
    let kook_year = if kook.is_object() { field_or_empty(&kook, "year") } else { String::new() };
    lines.push(format!("局式：{kook_text}（{kook_year}）"));
    lines.push(format!("积数：{}", field(pan, "accNum")));
    lines.push(format!(
        "太乙：{}宫（太乙数{}）",
        field_or_empty(pan, "taiyiPalace"),
        field(pan, "taiyiNum")
    ));
    let se = field_or_empty(pan, "se");
    lines.push(format!(
        "文昌：{} 始击：{} 定目：{}",
        field_or_empty(pan, "skyeyes"),
        field_or_empty(pan, "sf"),
        if se.is_empty() { "—".to_string() } else { se }
    ));
    lines.push(format!(
        "太岁：{} 合神：{} 计神：{}",
        field_or_empty(pan, "taishui"),
        field_or_empty(pan, "hegod"),
        field_or_empty(pan, "jigod")
    ));
    lines.push(format!(
        "主算：{} 客算：{} 定算：{}",
        field(pan, "homeCal"),
        field(pan, "awayCal"),
        field(pan, "setCal")
    ));

    let nayin = compute_taiyi_nayin(pan);
    if truthy(&nayin) {
        lines.push(format!(
            "纳音：{}柱 {}·{}",
            field_or_empty(&nayin, "pillar"),
            field_or_empty(&nayin, "ganzhi"),
            field_or_empty(&nayin, "nayin")
        ));
    }

    let wuziyuan = compute_wuziyuan(pan);
    if truthy(&wuziyuan) {
        lines.push(format!("五子元：{}", js_text(&wuziyuan)));
    }

    let he_shen = compute_he_shen(pan);
    if truthy(&he_shen) && truthy(he_shen.get("he").unwrap_or(&Value::Null)) {
        lines.push(format!(
            "合神六合：合神{}·六合{}",
            field_or_empty(&he_shen, "hegod"),
            field_or_empty(&he_shen, "he")
        ));
    }

    let shi_jing = compute_shi_jing(pan);
    if truthy(&shi_jing) {
        let items: Vec<String> = shi_jing
            .as_array()
            .map(|list| {
                list.iter()
                    .map(|item| format!("{}·{}", field_or_empty(item, "name"), field(item, "at")))
                    .collect()
            })
            .unwrap_or_default();
        lines.push(format!("十精(二目·八将)：{}", items.join(" ")));
    }

    let shuli = compute_taiyi_shuli(pan);
    if truthy(&shuli) {
        let part = |key: &str| -> String {
            shuli
                .get(key)
                .and_then(Value::as_array)
                .map(|list| join_texts(list, "、"))
                .unwrap_or_default()
        };
        lines.push(format!(
            "数理(主/客/定算)：主[{}] 客[{}] 定[{}]",
            part("home"),
            part("away"),
            part("set")
        ));
    }

    let geju_list = compute_geju(pan);
    let victory = compute_victory(pan, &geju_list);
    if truthy(&victory) {
        lines.push(format!(
            "主客胜负：{} — {}",
            field_or_empty(&victory, "side"),
            field_or_empty(&victory, "verdict")
        ));
    }
    let geju_text = geju_list
        .as_array()
        .filter(|list| !list.is_empty())
        .map(|list| {
            list.iter()
                .map(|item| format!("{}({})", field_or_empty(item, "name"), field_or_empty(item, "text")))
                .collect::<Vec<_>>()
                .join("；")
        })
        .unwrap_or_else(|| "无显著掩迫囚格对".to_string());
    lines.push(format!("格局：{geju_text}"));

    let fenye = compute_fenye(pan);
    if truthy(&fenye) && truthy(fenye.get("taiyi").unwrap_or(&Value::Null)) {
        let taiyi = fenye.get("taiyi").cloned().unwrap_or(Value::Null);
        let shiji = fenye.get("shiji");
        let shiji_text = match shiji.filter(|v| truthy(v)) {
            Some(shiji) => format!("；始击临{}", field_or_empty(shiji, "zhou")),
            None => String::new(),
        };
        lines.push(format!(
            "分野占：太乙临{}{}·{}({}·{})·主象{}{}",
            field(&taiyi, "gong"),
            field_or_empty(&taiyi, "gua"),
            field_or_empty(&taiyi, "zhou"),
            field_or_empty(&taiyi, "men"),
            field_or_empty(&taiyi, "qi"),
            field_or_empty(&taiyi, "omen"),
            shiji_text
        ));
    }

    let alias = compute_taisui_alias(pan);
    if truthy(&alias) {
        lines.push(format!("太岁古名：{}", js_text(&alias)));
    }

    let shen_suan = compute_shen_suan(pan);
    if truthy(&shen_suan) {
        let mut parts: Vec<String> = Vec::new();
        if let Some(map) = shen_suan.as_object() {
            for (key, item) in map {
                if !truthy(item) {
                    continue;
                }
                let tags = item
                    .get("tags")
                    .and_then(Value::as_array)
                    .map(|list| join_texts(list, "、"))
                    .unwrap_or_default();
                parts.push(format!("{key}{}[{}]", field(item, "value"), tags));
            }
        }
        lines.push(format!("诸神之算：{}", parts.join(" ")));
    }

    let door = active_door_jixiong(pan);
    if truthy(&door) {
        lines.push(format!(
            "值使门：{}门·{}",
            field_or_empty(&door, "door"),
            field_or_empty(&door, "jixiong")
        ));
    }

    let ehui = compute_ehui(pan);
    if ehui.as_array().is_some_and(|list| !list.is_empty()) {
        lines.push(format!("厄会：{}", join_texts(js_array(&ehui), "、")));
    }

    let limit_yun = compute_limit_yun(pan);
    if truthy(&limit_yun) {
        let daxian = limit_yun.get("daxian").cloned().unwrap_or(Value::Null);
        let xiaoxian = limit_yun.get("xiaoxian").cloned().unwrap_or(Value::Null);
        let erxian = limit_yun.get("erxian").cloned().unwrap_or(Value::Null);
        lines.push(format!(
            "限运：大限太乙临{}({})、小限文昌临{}({})、二限大游{}/小游{}",
            field(&daxian, "at"),
            field(&daxian, "span"),
            field(&xiaoxian, "at"),
            field(&xiaoxian, "span"),
            field(&erxian, "dayou"),
            field(&erxian, "xiaoyou")
        ));
    }

    lines.push(format!(
        "主大/主参：{}/{} 客大/客参：{}/{}",
        field(pan, "homeGeneralPalace"),
        field(pan, "homeVGenPalace"),
        field(pan, "awayGeneralPalace"),
        field(pan, "awayVGenPalace")
    ));
    lines.push(format!(
        "君臣民基：{}/{}/{}",
        field_or_empty(pan, "kingbase"),
        field_or_empty(pan, "officerbase"),
        field_or_empty(pan, "pplbase")
    ));
    lines.push(format!(
        "四神/天乙/地乙/直符/飞符：{}/{}/{}/{}/{}",
        field_or_empty(pan, "fgd"),
        field_or_empty(pan, "skyyi"),
        field_or_empty(pan, "earthyi"),
        field_or_empty(pan, "zhifu"),
        field_or_empty(pan, "flyfu")
    ));
    lines.push(format!(
        "五福/帝符/太尊/飞鸟：{}/{}/{}/{}",
        field_or_empty(pan, "wufuPalace"),
        field_or_empty(pan, "kingfu"),
        field_or_empty(pan, "taijun"),
        field_or_empty(pan, "flybird")
    ));
    lines.push(format!(
        "三风/五风/八风：{}/{}/{}",
        field_or_empty(pan, "threewindPalace"),
        field_or_empty(pan, "fivewindPalace"),
        field_or_empty(pan, "eightwindPalace")
    ));
    lines.push(format!(
        "大游/小游：{}/{}",
        field_or_empty(pan, "bigyoPalace"),
        field_or_empty(pan, "smyoPalace")
    ));

    Value::Array(lines.into_iter().map(Value::String).collect())
}

fn js_array(value: &Value) -> &[Value] {
    value.as_array().map(|list| list.as_slice()).unwrap_or(&[])
}
