//! 金函日家奇门：星阙原版六十甲子、阴阳盘、传本/全顺八门原生全盘。
//! This is not a claim that year/month/day/hour/ke other Qimen schools are migrated.
use serde_json::{json, Value};
use std::sync::OnceLock;
static SRC: OnceLock<Value> = OnceLock::new();
fn source() -> &'static Value {
    SRC.get_or_init(|| {
        serde_json::from_str(include_str!(
            "../test-data/qimen-jinhan-windows-original-source-tables.json"
        ))
        .expect("actual Windows Jinhan source tables")
    })
}
fn text(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
fn map(v: &Value, k: &str) -> Value {
    v.get(k).cloned().unwrap_or(Value::Null)
}
fn gz(stem: &Value, branch: &Value) -> Result<String, String> {
    let s = text(stem);
    let b = text(branch);
    if s.is_empty() || b.is_empty() {
        return Err("奇门金函四柱干支必须来自真实历法".into());
    }
    Ok(format!("{s}{b}"))
}
pub fn from_verified(p: &Value) -> Result<Value, String> {
    let day = text(&p["dayGz"]);
    let rec = &source()["table"][day];
    if rec.is_null() {
        return Err(format!("金函日家原版六十甲子不含日柱 {day}"));
    }
    let yang = p["yang"]
        .as_bool()
        .ok_or("金函日家阴阳盘必须由真实冬夏至或明确源金标指定")?;
    let menpai = p["menPai"].as_str().unwrap_or("book");
    if menpai != "book" && menpai != "shun" {
        return Err("金函日家仅提供书表直录或全顺两种门派".into());
    }
    let stars = rec[if yang { "yangStars" } else { "yinStars" }]
        .as_array()
        .ok_or("原版金函缺八方星表")?;
    let doors = if menpai == "book" {
        rec[if yang { "yangDoors" } else { "yinDoors" }]
            .as_array()
            .ok_or("原版金函缺八方门表")?
            .clone()
    } else {
        "休生伤杜景死惊开"
            .chars()
            .map(|s| json!(s.to_string()))
            .collect::<Vec<_>>()
    };
    let dirs = source()["dirs"].as_array().ok_or("原版金函方位表损坏")?;
    let active = rec[if yang { "daJiYang" } else { "daJiYin" }]
        .as_array()
        .ok_or("原版金函大吉方缺失")?;
    let note = text(&rec[if yang { "daJiYangNote" } else { "daJiYinNote" }]);
    let mut cells = vec![];
    for g in 1..=9 {
        if g == 5 {
            let star = rec["center"].clone();
            cells.push(json!({"palaceNum":g,"palaceName":"中","isCenter":true,
   "diGan":"","tianGan":"","god":"","door":"","tianXing":star,
   "jinhanStarJi":map(&source()["starJi"],text(&star)),"jinhanDoorJi":"","isJinhan":true}));
            continue;
        }
        let dir_index = match g {
            1 => 3,
            2 => 4,
            3 => 5,
            4 => 2,
            6 => 6,
            7 => 1,
            8 => 0,
            9 => 7,
            _ => unreachable!(),
        };
        let dir = &dirs[dir_index];
        let star = &stars[dir_index];
        let door = &doors[dir_index];
        let name = match g {
            1 => "巽",
            2 => "离",
            3 => "坤",
            4 => "震",
            6 => "兑",
            7 => "艮",
            8 => "坎",
            9 => "乾",
            _ => "",
        };
        cells.push(json!({"palaceNum":g,"palaceName":name,"isCenter":false,
  "diGan":"","tianGan":"","god":"","door":door,"tianXing":star,"jinhanDir":dir,
  "jinhanDoorJi":map(&source()["doorJi"],text(door)),
  "jinhanStarJi":map(&source()["starJi"],text(star)),
  "isXiShen":rec["xiShen"]==*dir,"isDaJi":active.contains(dir),"isJinhan":true}));
    }
    let daji = active.iter().map(text).collect::<Vec<_>>().join("、");
    let daji = if note.is_empty() {
        daji
    } else {
        format!("{daji}（{note}）")
    };
    let ganzhi = match p.get("ganzhi").filter(|v| v.is_object()) {
        Some(v) => v.clone(),
        None => json!({"year":"甲子","month":"丙寅","day":day,"time":"戊午"}),
    };
    let date = p
        .get("dateStr")
        .and_then(Value::as_str)
        .unwrap_or("2026-01-01");
    let time = p
        .get("timeStr")
        .and_then(Value::as_str)
        .unwrap_or("12:00:00");
    let lunar = p.get("lunarText").and_then(Value::as_str).unwrap_or("");
    let label = if menpai == "book" {
        "书表直录（默认）"
    } else {
        "全顺变体（休门北起顺布）"
    };
    Ok(
        json!({"isJinhan":true,"dateStr":date,"timeStr":time,"lunarText":lunar,
 "ganzhi":ganzhi,"cells":cells,"juText":if yang{"古籍日家·阳盘"}else{"古籍日家·阴盘"},
 "局":format!("{}遁{}日",if yang{"陽"}else{"陰"},day),"鶴神":crane_god(&day),
 "jinhan":{"dayGz":day,"pantype":if yang{"阳"}else{"阴"},"menPai":menpai,
  "center":rec["center"],"xiShen":rec["xiShen"],"jiShi":rec["jiShi"],
  "daJiFang":daji,"shiText":rec["shiText"]},
 "options":{"paiPanType":6,"paiPanLabel":"日家·古籍金函系","jinhanMenPai":menpai,"jinhanMenPaiLabel":label}}),
    )
}
/// 十六鹤神（星阙端 vendored kinqimen 实测规则：仅庚申~丁卯 8 个日干支有值）。
fn crane_god(day: &str) -> Option<Vec<&'static str>> {
    const ROT: [&str; 8] = ["庚申", "辛酉", "壬戌", "癸亥", "甲子", "乙丑", "丙寅", "丁卯"];
    const GROUPS: [(&str, usize); 8] = [("巽", 6), ("離", 5), ("坤", 6), ("兌", 5), ("乾", 6), ("坎", 5), ("天", 16), ("艮", 6)];
    ROT.iter().position(|g| *g == day).map(|i| vec![GROUPS[i].0; GROUPS[i].1])
}

fn pillar_text(v: &Value) -> Result<String, String> {
    gz(
        &json!(
            xuanyu_bazi::metaphysics::HEAVENLY_STEMS
                [v["stemIndex"].as_u64().ok_or("金函历法干缺失")? as usize]
        ),
        &json!(
            xuanyu_bazi::metaphysics::EARTHLY_BRANCHES
                [v["branchIndex"].as_u64().ok_or("金函历法支缺失")? as usize]
        ),
    )
}
/// From a real birth and genuine Swiss calendar; respects longitude, true solar time,
/// year/month/day/time and solar longitude through exact winter/summer solstice crossings.
pub fn calculate_chart(p: &Value) -> Result<Value, String> {
    let mut v = xuanyu_ephe::chart_parameters::flatten_options(p)?;
    if v.get("lon").is_none() {
        v["lon"] = v.get("longitude").cloned().unwrap_or(Value::Null)
    }
    if v.get("lat").is_none() {
        v["lat"] = v.get("latitude").cloned().unwrap_or(Value::Null)
    }
    if v["paiPanType"] != 6 {
        return Err("奇门目前仅金函日家原版传表有已验收的 Rust 完整排盘。其余年/月/日/时/刻家必须完成源算法移植，绝不伪造排盘。".into());
    }
    let calendar = xuanyu_bazi::bazi_calendar::compute_calendar(&v)?;
    let day = pillar_text(&calendar["day"])?;
    let gan = json!({"year":pillar_text(&calendar["year"])?,"month":pillar_text(&calendar["month"])?,
 "day":day,"time":pillar_text(&calendar["hour"])?});
    let sol = calendar["solarLongitude"]
        .as_f64()
        .ok_or("无法取得星历真实太阳黄经")?
        .rem_euclid(360.0);
    // Original Jinhan dayJiaHalfYear() compares the civil solar-term DATE,
    // not the exact second of a solstice. Source-compatible on the entire
    // 夏至/冬至 calendar day, including the hours before the crossing.
    let basis_local = calendar["basisTime"]
        .as_str()
        .ok_or("金函实际起局当地日期缺失")?;
    let day_local = basis_local.get(..10).ok_or("金函起局当地日期无效")?;
    let civil_year: i32 = day_local
        .get(..4)
        .ok_or("金函年份无效")?
        .parse()
        .map_err(|_| "金函年份无效")?;
    let solar_terms = xuanyu_bazi::traditional_solar_terms::compute_solar_terms(
        &json!({"year":civil_year,"zone":v["zone"]}),
    )?;
    let terms = solar_terms["fenzhi"]["terms"]
        .as_array()
        .ok_or("冬夏至节气输出缺失")?;
    let term_day = |idx: usize| -> Result<&str, String> {
        terms
            .get(idx)
            .and_then(|r| r["time"].as_str())
            .and_then(|s| s.get(..10))
            .ok_or_else(|| format!("金函第{idx}节气日期无效"))
    };
    let summer = term_day(11)?;
    let winter = term_day(23)?;
    // 金函日家出生面板按「冬夏至civil日期」分半区（dayJiaHalfYear）：夏至当日整天为阴盘。
    // 但原版 `/qimen/pan` 的金函玉镜段（`Qimen.gpan()`）按**分钟级当前节气**判半区：
    // 2024-12-21 17:19 仍是 大雪(阴) / 17:20 才 冬至(阳)。调用方用 `jinhanYangMode="minute"`
    // 选择后者；缺省（出生面板）保持日期级。
    let wall_date = v["date"].as_str().unwrap_or("");
    let wall_time = v["time"].as_str().unwrap_or("");
    let current_term = xuanyu_bazi::sxtwl_jieqi::current_term(wall_date, wall_time)?;
    let minute_mode = v.get("jinhanYangMode").and_then(Value::as_str) == Some("minute");
    let yang = if minute_mode {
        xuanyu_bazi::sxtwl_jieqi::is_yang_half(current_term.index)
    } else {
        day_local < summer || day_local >= winter
    };
    // Original UI lunar-javascript calendar is already fully implemented and separately goldened.
    // Reuse its real Chinese lunar display rather than the former empty string placeholder.
    let lunar_source = xuanyu_bazi::bazi_lunar::compute_ui_calendar(&v)?;
    let nongli = &lunar_source["nongli"];
    let lunar_text = format!("{}年{}{}{}",
        text(&nongli["year"]),
        if nongli["leap"].as_bool().unwrap_or(false) {"闰"} else {""},
        text(&nongli["month"]), text(&nongli["day"]));
    let verified = json!({"dayGz":day,"yang":yang,
   "menPai":v.get("jinhanMenPai").and_then(Value::as_str).unwrap_or("book"),
   "dateStr":v["date"],"timeStr":v["time"],"ganzhi":gan,"lunarText":lunar_text});
    let mut pan = from_verified(&verified)?;
    pan["sourceCalendar"] = json!({"solarLongitude":sol,"basisTime":calendar["basisTime"],
  "summerSolsticeDate":summer,"winterSolsticeDate":winter,"localDate":day_local,
  "yang":yang,
  "currentJieqi":xuanyu_bazi::sxtwl_jieqi::TERM_NAMES[current_term.index],
  "currentJieqiDate":current_term.date,"currentJieqiMinute":current_term.minute,
  "day":calendar["day"],"prevJie":calendar["prevJie"],"nextJie":calendar["nextJie"]});
    pan["algorithmProvenance"] =
        json!("星阙 Windows 金函日家 60甲子原文，Rust 原生九宫，真实瑞士星历冬夏至分盘与四柱");
    let mut selected = json!({"干支":format!("{}年 {}月 {}日 {}时",text(&gan["year"]),text(&gan["month"]),text(&gan["day"]),text(&gan["time"])),
  "排局":pan["juText"],"節氣":calendar["prevJie"]["name"],"节气":calendar["prevJie"]["name"],
  "旬首":"","值符值使":{"值符星宮":[],"值使門宮":[]},
  "旬空":{},"馬星":{},"神":{},"星":{},"門":{},"天盤":{},"地盤":{}});
    let mut doors = json!({});
    let mut stars = json!({});
    for cell in pan["cells"].as_array().ok_or("金函原版宫数异常")? {
        let name = text(&cell["palaceName"]);
        doors[name] = cell["door"].clone();
        stars[name] = cell["tianXing"].clone();
    }
    selected["門"] = doors.clone();
    selected["门"] = doors;
    selected["星"] = stars;
    // Native Rust source-verbatim Jinhan text, never a JavaScript fallback.
    let snapshot_text=crate::qimen_native_snapshot::build(&pan)?;
    Ok(
        json!({"mode":"jinhan","ninePalaces":pan["cells"],"pan":pan,"selected":selected,
  "qijuMethod":"jinhan","ju":pan["juText"],"dateStr":v["date"],"timeStr":v["time"],
  "ganzhiStr":selected["干支"],"ganzhi":gan,
  "modeLabel":"日家·古籍金函系（原版60甲子）","nativeOriginalSource":true,
  "snapshotText":snapshot_text,"snapshotEngine":"rust-original-windows-jinhan"}),
    )
}
#[cfg(test)]
mod tests {
    use super::*;

    /// `serde_json` is built with `preserve_order`; object equality then depends
    /// on insertion order. Compare canonicalized JSON instead of changing either
    /// the engine or the frozen oracle.
    fn canon(value: &Value) -> Value {
        match value {
            Value::Object(map) => {
                let mut keys: Vec<_> = map.keys().cloned().collect();
                keys.sort();
                let mut out = serde_json::Map::new();
                for key in keys {
                    out.insert(key.clone(), canon(&map[&key]));
                }
                Value::Object(out)
            }
            Value::Array(items) => Value::Array(items.iter().map(canon).collect()),
            other => other.clone(),
        }
    }

    #[test]
    fn jinhan_all_240_windows_original_function_outputs_exact() {
        let oracle: Value = serde_json::from_str(include_str!(
            "../test-data/qimen-jinhan-windows-original-function-oracle.json"
        ))
        .unwrap();
        let cases = oracle["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 240);
        for (i, v) in cases.iter().enumerate() {
            let mut computed =
                from_verified(&json!({"dayGz":v["dayGz"],"yang":v["yang"],"menPai":v["menPai"]}))
                    .unwrap();
            // The 240-case oracle predates two presentation-only top-level fields
            // (`鶴神` crane rotation, `局` ju summary); the qimen contract output is
            // covered separately by BFF goldens.
            if let Some(obj) = computed.as_object_mut() {
                obj.remove("鶴神");
                obj.remove("局");
            }
            let got = canon(&computed);
            let want = canon(&v["expected"]);
            if got != want {
                let a = serde_json::to_string(&got).unwrap();
                let b = serde_json::to_string(&want).unwrap();
                let pos = a.bytes().zip(b.bytes()).position(|(x, y)| x != y).unwrap_or(a.len().min(b.len()));
                panic!("case {i} differs at {pos}
 got: {}
want: {}", &a[pos.saturating_sub(120)..a.len().min(pos + 240)], &b[pos.saturating_sub(120)..b.len().min(pos + 240)]);
            }
        }
    }
    #[test]
    fn jinhan_real_swiss_calendar_birth_and_chart_dispatch() {
        let input = json!({"date":"2026-05-18","time":"10:30:00","zone":"+08:00",
          "lon":116.4,"lat":39.9,"gender":"male",
          "options":{"paiPanType":6,"jinhanMenPai":"book","timeAlg":1}});
        let wrapped =
            crate::test_shim::calculate_chart("qimen".into(), "金函真起盘".into(), input.clone()).unwrap();
        let result = &wrapped["result"];
        assert_eq!(result["nativeOriginalSource"], true);
        assert_eq!(result["pan"]["cells"].as_array().unwrap().len(), 9);
        assert_eq!(result["pan"]["options"]["paiPanType"], 6);
        assert!(result["pan"]["sourceCalendar"]["solarLongitude"]
            .as_f64()
            .is_some());
        assert!(
            result["pan"]["jinhan"]["dayGz"]
                .as_str()
                .unwrap()
                .chars()
                .count()
                == 2
        );
        let bad = json!({"date":"2026-05-18","time":"10:30","zone":"+08:00",
          "lon":116.4,"lat":39.9,"options":{"paiPanType":5}});
        assert!(crate::qimen_native_pan::full_birth(&bad).is_err());
    }
    #[test]
    fn jinhan_real_civil_birth_against_unchanged_windows_builder_and_independent_lunarjs() {
        let fixture: Value=serde_json::from_str(include_str!("../test-data/qimen-jinhan-birth-original-source-oracle.json")).unwrap();
        let entries=fixture["cases"].as_array().unwrap();
        assert_eq!(entries.len(),322);
        for (idx,entry) in entries.iter().enumerate() {
            let result=calculate_chart(&entry["nativeInput"]).unwrap_or_else(|e|panic!("calendar case {idx}: {e}"));
            let got=&result["pan"];
            let source=&entry["expected"];
            for key in ["ganzhi","cells","juText","jinhan","options","lunarText"] {
                assert_eq!(got[key],source[key],"unchanged Windows full-source birth case #{idx}: {key} input={} source calendar={}",entry["nativeInput"],entry["originalCalendar"]);
            }
            assert_eq!(got["dateStr"],source["dateStr"],"source civil date #{idx}");
            assert_eq!(got["timeStr"],source["timeStr"],"source civil time #{idx}");
        }
    }
    #[test]
    fn jinhan_failclosed_does_not_claim_general_qimen() {
        assert!(from_verified(&json!({"dayGz":"假子","yang":true})).is_err());
        assert!(from_verified(&json!({"dayGz":"甲子","yang":null})).is_err());
        assert!(from_verified(&json!({"dayGz":"甲子","yang":true,"menPai":"fake"})).is_err());
    }
}
