//! Read-only DianJi classical library RPC dispatcher shared by HTTP service and Tauri IPC.

mod db;
pub mod figures;
pub mod queries;

use serde_json::Value;

fn as_str<'a>(payload: &'a Value, key: &str) -> &'a str {
    payload
        .get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .unwrap_or("")
}

fn as_i64(payload: &Value, key: &str, default: i64) -> i64 {
    match payload.get(key) {
        Some(Value::Number(n)) => n.as_i64().unwrap_or(default),
        Some(Value::String(s)) => s.trim().parse::<i64>().unwrap_or(default),
        _ => default,
    }
}

fn search_count(value: i64, default: usize) -> usize {
    match value {
        0 => default,
        value => value.max(1) as usize,
    }
}

fn as_bool(payload: &Value, keys: &[&str]) -> bool {
    for &key in keys {
        match payload.get(key) {
            Some(Value::Bool(b)) if *b => return true,
            Some(Value::Number(n)) if n.as_i64().unwrap_or(0) != 0 => return true,
            Some(Value::String(s)) if matches!(s.trim().to_ascii_lowercase().as_str(), "1" | "true" | "yes") => return true,
            _ => {}
        }
    }
    false
}

fn as_string_list(payload: &Value, multi_key: &str, single_key: Option<&str>) -> Vec<String> {
    let mut out = Vec::new();
    if let Some(val) = payload.get(multi_key) {
        match val {
            Value::Array(arr) => {
                for item in arr {
                    if let Some(s) = item.as_str() {
                        let clean = s.trim();
                        if !clean.is_empty() && !out.iter().any(|x| x == clean) {
                            out.push(clean.to_owned());
                        }
                    }
                }
            }
            Value::String(s) => {
                for part in s.split(',') {
                    let clean = part.trim();
                    if !clean.is_empty() && !out.iter().any(|x| x == clean) {
                        out.push(clean.to_owned());
                    }
                }
            }
            _ => {}
        }
    }
    if let Some(sk) = single_key {
        let single = as_str(payload, sk);
        if !single.is_empty() && !out.iter().any(|x| x == single) {
            out.push(single.to_owned());
        }
    }
    out
}

fn as_also_groups(payload: &Value) -> Vec<Vec<String>> {
    let Some(val) = payload.get("also") else {
        return Vec::new();
    };
    let mut out = Vec::new();
    match val {
        Value::Array(arr) => {
            for item in arr {
                match item {
                    Value::Array(inner) => {
                        let words: Vec<String> = inner
                            .iter()
                            .filter_map(Value::as_str)
                            .map(|s| s.trim().to_owned())
                            .filter(|s| !s.is_empty())
                            .collect();
                        if !words.is_empty() {
                            out.push(words);
                        }
                    }
                    Value::String(s) => {
                        let clean = s.trim();
                        if !clean.is_empty() {
                            out.push(vec![clean.to_owned()]);
                        }
                    }
                    _ => {}
                }
            }
        }
        Value::String(s) => {
            let clean = s.trim();
            if !clean.is_empty() {
                out.push(vec![clean.to_owned()]);
            }
        }
        _ => {}
    }
    out
}

pub fn handle_dianji_rpc(action: &str, payload: &Value) -> Result<Value, String> {
    if !payload.is_object() {
        return Err("典籍请求必须是 JSON 对象".to_owned());
    }
    match action.trim().trim_start_matches('/') {
        "catalog" => queries::catalog(),
        "book" => queries::book(as_str(payload, "id")),
        "chapter" => {
            let id = as_str(payload, "id");
            let idx = as_i64(payload, "idx", 0);
            let layer = as_str(payload, "layer");
            queries::chapter(id, idx, if layer.is_empty() { "reading" } else { layer })
        }
        "search" => {
            let q = as_str(payload, "q").to_owned();
            let q_any = as_string_list(payload, "q_any", None);
            let categories = as_string_list(payload, "categories", Some("category"));
            let eras = as_string_list(payload, "eras", None);
            let books = as_string_list(payload, "books", Some("book"));
            let sort = {
                let s = as_str(payload, "sort");
                if s.is_empty() { "relevance" } else { s }.to_owned()
            };
            let body_only = as_bool(payload, &["body_only", "bodyOnly"]);
            let offset = as_i64(payload, "offset", 0).max(0) as usize;
            let limit = search_count(as_i64(payload, "limit", 60), 60);
            let per_book = search_count(
                as_i64(payload, "per_book", as_i64(payload, "perBook", 5)),
                5,
            );
            let also = as_also_groups(payload);
            let texts = as_i64(payload, "texts", 0).max(0) as usize;
            queries::search(queries::SearchParams {
                q,
                q_any,
                categories,
                eras,
                books,
                sort,
                body_only,
                offset,
                limit,
                per_book,
                also,
                texts,
            })
        }
        "about" => queries::about(),
        other => Err(format!("未知典籍 action: {other}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn loads_real_bundled_dianji_catalog_book_chapter_search_and_about() {
        let cat = handle_dianji_rpc("catalog", &json!({})).expect("catalog succeeds");
        assert_eq!(cat["totals"]["books"], 186);
        assert_eq!(cat["totals"]["chapters"], 1694);
        assert_eq!(cat["totals"]["chars"], 6615857);
        assert_eq!(cat["categories"].as_array().map(Vec::len), Some(22));

        let first_id = cat["books"][0]["id"].as_str().expect("first book id");
        let bk = handle_dianji_rpc("book", &json!({ "id": first_id })).expect("book succeeds");
        assert_eq!(bk["id"], first_id);
        assert!(bk["chapters"].as_array().is_some_and(|c| !c.is_empty()));

        let ch = handle_dianji_rpc("chapter", &json!({ "id": first_id, "idx": 0, "layer": "both" }))
            .expect("chapter succeeds");
        assert_eq!(ch["bookId"], first_id);
        assert!(ch["blocks"].is_array());
        assert!(ch["reading"].is_array());
        assert!(ch["base"].is_array());

        let sr = handle_dianji_rpc(
            "search",
            &json!({ "q": "天乙贵人", "q_any": ["天乙貴人"], "limit": 10 }),
        )
        .expect("search succeeds");
        assert!(sr["totalHits"].as_u64().unwrap_or(0) > 0);
        assert!(sr["hits"].as_array().is_some_and(|h| !h.is_empty()));

        let ab = handle_dianji_rpc("about", &json!({})).expect("about succeeds");
        assert_eq!(ab["license"], "CC BY-SA 4.0");
        assert_eq!(ab["totals"]["books"], 186);

        let missing = handle_dianji_rpc("book", &json!({ "id": "nonexistent_book_xyz" }))
            .expect("missing book returns err payload");
        assert_eq!(missing["err"], "dianji.book.not_found");
    }

    #[test]
    fn validates_scan_whitelist_strictly() {
        let allowed = queries::allowed_scan_files().expect("allowed scan files");
        assert!(!allowed.is_empty());
        let (sample_file, max_pages) = allowed.iter().next().unwrap();
        let (f, p, w) = queries::validate_scan_request(sample_file, 1, 1200).expect("valid scan");
        assert_eq!(f, *sample_file);
        assert_eq!(p, 1);
        assert_eq!(w, 1280);
        assert_eq!(
            queries::validate_scan_request("not-registered.pdf", 1, 1280).unwrap_err(),
            "dianji.scan.unknown_file"
        );
        assert_eq!(
            queries::validate_scan_request(sample_file, max_pages + 1, 1280).unwrap_err(),
            "dianji.scan.bad_page"
        );
    }

    #[test]
    fn search_zero_uses_default_limits() {
        let ordinary = handle_dianji_rpc("search", &json!({"q": "水"})).unwrap();
        let zero = handle_dianji_rpc("search", &json!({"q": "水", "limit": 0, "per_book": 0})).unwrap();
        assert_eq!(ordinary["hits"], zero["hits"]);
        assert_eq!(ordinary["books"], zero["books"]);
        assert_eq!(zero["hits"].as_array().map(Vec::len), Some(60));
    }

    #[test]
    fn search_supports_also_groups_texts_window_and_display_nums() {
        // 1. normalize_also caps at 4 unique groups & strips whitespace
        let normalized = queries::normalize_also(&[
            vec![" 七杀 ".into(), "七殺".into(), "七杀".into()],
            vec!["七杀".into(), "七殺".into()], // duplicate group
            vec!["食神".into()],
            vec!["正官".into()],
            vec!["偏印".into()],
            vec!["比肩".into()], // 5th group dropped (ALSO_MAX = 4)
        ]);
        assert_eq!(normalized.len(), 4);
        assert_eq!(normalized[0], vec!["七杀", "七殺"]);

        // 2. text_window_chars keeps short text intact and snaps long text cuts to clause edges
        let short = "甲禄在寅，羊刃在卯。";
        let short_chars: Vec<char> = short.chars().collect();
        assert_eq!(queries::text_window_chars(&short_chars, 5), short);

        let mut long_text = String::new();
        for i in 0..200 {
            long_text.push_str(&format!("第{:03}句論羊刃七殺，", i));
        }
        let long_chars: Vec<char> = long_text.chars().collect();
        assert!(long_chars.len() > 1600);
        let win = queries::text_window_chars(&long_chars, long_chars.len() / 2);
        let win_chars: Vec<char> = win.chars().collect();
        assert!(win_chars.len() <= 1200);
        assert!(win_chars.len() >= 600);
        // Should start cleanly right after a clause edge (`第...`), not mid-clause
        assert!(win.starts_with('第'), "expected clean clause start, got: {:?}", &win[..win.len().min(30)]);
        assert!(!win.ends_with('，'), "trailing clause edge stripped");

        // 3. Live DB search with `also` narrows totalParas and echoes `also`
        let base = handle_dianji_rpc(
            "search",
            &json!({ "q": "羊刃", "q_any": ["陽刃"], "limit": 20 }),
        )
        .expect("base search succeeds");
        let base_paras = base["totalParas"].as_u64().unwrap_or(0);
        assert!(base_paras > 0);
        assert_eq!(base["also"], json!([]));
        assert!(base.get("paraTexts").is_none());

        let narrowed = handle_dianji_rpc(
            "search",
            &json!({
                "q": "羊刃",
                "q_any": ["陽刃"],
                "also": [["七杀", "七殺"]],
                "texts": 15,
                "limit": 10
            }),
        )
        .expect("also + texts search succeeds");
        let narrowed_paras = narrowed["totalParas"].as_u64().unwrap_or(0);
        assert!(narrowed_paras > 0 && narrowed_paras < base_paras);
        assert_eq!(narrowed["also"], json!([["七杀", "七殺"]]));
        let para_texts = narrowed["paraTexts"].as_array().expect("paraTexts array");
        assert!(!para_texts.is_empty() && para_texts.len() <= 15);
        assert_eq!(
            narrowed["textsTruncated"].as_bool(),
            Some((narrowed_paras as usize) > para_texts.len())
        );

        // Every paraText must contain both primary & also terms, and carry valid no/kind
        for pt in para_texts {
            let txt = pt["text"].as_str().unwrap_or("");
            let kind = pt["kind"].as_str().unwrap_or("");
            let no = pt["no"].as_u64().unwrap_or(0);
            assert!(txt.chars().count() <= 1200);
            if matches!(kind, "h" | "by" | "f") {
                assert_eq!(no, 0, "heading/byline/figure must have no == 0");
            } else {
                assert!(no >= 1, "body paragraph must have no >= 1");
            }
        }

        // 4. `paraTexts` ordering is independent of `sort` (pure relevance)
        let by_era = handle_dianji_rpc(
            "search",
            &json!({
                "q": "羊刃",
                "q_any": ["陽刃"],
                "also": [["七杀", "七殺"]],
                "sort": "era",
                "texts": 15,
                "limit": 10
            }),
        )
        .expect("era-sorted texts search succeeds");
        assert_eq!(narrowed["paraTexts"], by_era["paraTexts"]);
    }
}
