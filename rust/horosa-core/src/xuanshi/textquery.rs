//! Original XuanShi query alternatives, including OpenCC 0.1.7 s2t/t2s dictionaries.
//! Dictionary sources and Apache-2.0 license are recorded in `opencc/README.md`.

use super::params::str_param;
use serde_json::Value;
use std::collections::HashMap;
use std::ops::Deref;
use std::sync::OnceLock;

const MAX_QUERY_CHARS: usize = 512;
const MAX_ALTERNATIVE_CHARS: usize = 200;
const MAX_ALTERNATIVES: usize = 32;
const MAX_ALTERNATIVES_CHARS: usize = 2048;

/// Validate before accessing either database. These bounds prevent a large
/// request from multiplying work by the number of records being searched.
pub(super) fn validate(payload: &Value) -> Result<(), String> {
    fn scalar_length(field: &str, value: &Value, maximum: usize) -> Result<usize, String> {
        let value = match value {
            Value::Null => "",
            Value::Bool(true) => "True",
            Value::Bool(false) => "False",
            Value::Number(n) => n.as_str(),
            Value::String(s) => s,
            Value::Array(_) | Value::Object(_) => {
                return Err(format!("检索参数 `{field}` 必须是单个词"));
            }
        };
        // Stop at the first character beyond the limit; never copy a large
        // query or scan all of an oversized request just to reject it.
        let length = value.chars().take(maximum + 1).count();
        if length > maximum {
            return Err(format!("检索参数 `{field}` 最多 {maximum} 个字符"));
        }
        Ok(length)
    }

    for field in ["q", "query", "keyword", "search_text"] {
        if let Some(value) = payload.get(field) {
            scalar_length(field, value, MAX_QUERY_CHARS)?;
        }
    }
    if let Some(value) = payload.get("q_any").filter(|value| !value.is_null()) {
        let values = value
            .as_array()
            .ok_or_else(|| "检索参数 `q_any` 必须是列表".to_owned())?;
        if values.len() > MAX_ALTERNATIVES {
            return Err(format!("检索参数 `q_any` 最多 {MAX_ALTERNATIVES} 个写法"));
        }
        let mut total = 0;
        for value in values {
            total += scalar_length("q_any", value, MAX_ALTERNATIVE_CHARS)?;
            if total > MAX_ALTERNATIVES_CHARS {
                return Err(format!(
                    "检索参数 `q_any` 合计最多 {MAX_ALTERNATIVES_CHARS} 个字符"
                ));
            }
        }
    }
    Ok(())
}

/// Preserve the original spellings for SQLite LIKE and precompute the
/// case-folded spellings used repeatedly by the in-memory searches.
#[derive(Clone, Debug, Default)]
pub(super) struct QueryTerms {
    original: Vec<String>,
    lowered: Vec<String>,
}

impl Deref for QueryTerms {
    type Target = [String];

    fn deref(&self) -> &Self::Target {
        &self.original
    }
}

struct Dictionary {
    phrases: HashMap<&'static str, &'static str>,
    chars: HashMap<&'static str, &'static str>,
    max_phrase: usize,
}

fn dictionary(phrases: &'static str, chars: &'static str) -> Dictionary {
    fn parse(text: &'static str) -> HashMap<&'static str, &'static str> {
        text.lines()
            .filter_map(|line| {
                let (key, value) = line.trim().split_once('\t')?;
                Some((key, value.split_whitespace().next()?))
            })
            .collect()
    }
    let phrases = parse(phrases);
    let max_phrase = phrases.keys().map(|k| k.chars().count()).max().unwrap_or(0);
    Dictionary {
        phrases,
        chars: parse(chars),
        max_phrase,
    }
}

fn dictionaries() -> &'static (Dictionary, Dictionary) {
    static DICTS: OnceLock<(Dictionary, Dictionary)> = OnceLock::new();
    DICTS.get_or_init(|| {
        (
            dictionary(
                include_str!("opencc/TSPhrases.txt"),
                include_str!("opencc/TSCharacters.txt"),
            ),
            dictionary(
                include_str!("opencc/STPhrases.txt"),
                include_str!("opencc/STCharacters.txt"),
            ),
        )
    })
}

fn is_separator(c: char) -> bool {
    c.is_whitespace() || "-,.?!*，。、；：？！…“”‘’『』「」﹁﹂—－（）《》〈〉～．／＼︒︑︔︓︿﹀︹︺︙︐［﹇］﹈︕︖︰︳︴︽︾︵︶｛︷｝︸﹃﹄【︻】︼".contains(c)
}

// opencc-python-reimplemented scans for the longest phrase anywhere in a
// segment, then recursively converts the unmatched parts; ties choose the left.
fn convert_piece(piece: &str, dict: &Dictionary, output: &mut String) {
    if piece.is_empty() {
        return;
    }
    let mut bounds: Vec<usize> = piece.char_indices().map(|(i, _)| i).collect();
    bounds.push(piece.len());
    let count = bounds.len() - 1;
    for len in (1..=count.min(dict.max_phrase)).rev() {
        for start in 0..=count - len {
            let part = &piece[bounds[start]..bounds[start + len]];
            if let Some(value) = dict.phrases.get(part) {
                convert_piece(&piece[..bounds[start]], dict, output);
                output.push_str(value);
                convert_piece(&piece[bounds[start + len]..], dict, output);
                return;
            }
        }
    }
    for range in bounds.windows(2) {
        let ch = &piece[range[0]..range[1]];
        output.push_str(dict.chars.get(ch).copied().unwrap_or(ch));
    }
}

fn convert(s: &str, dict: &Dictionary) -> String {
    let mut output = String::with_capacity(s.len());
    let mut start = 0;
    for (i, c) in s.char_indices() {
        if is_separator(c) {
            convert_piece(&s[start..i], dict, &mut output);
            output.push(c);
            start = i + c.len_utf8();
        }
    }
    convert_piece(&s[start..], dict, &mut output);
    output
}

fn variants(s: &str) -> Vec<String> {
    if s.is_empty() || s.chars().count() > 200 {
        return Vec::new();
    }
    let (t2s, s2t) = dictionaries();
    let mut result = Vec::new();
    for dict in [t2s, s2t] {
        let converted = convert(s, dict).trim().to_owned();
        if !converted.is_empty()
            && converted != s
            && converted.chars().count() <= 200
            && !result.contains(&converted)
        {
            result.push(converted);
        }
    }
    result
}

fn extra_text(value: &Value) -> String {
    match value {
        Value::Null => String::new(),
        Value::String(s) => s.clone(),
        Value::Bool(true) => "True".into(),
        Value::Bool(false) => "False".into(),
        _ => value.to_string(),
    }
}

/// Preserve case for SQLite LIKE; the reference normalizes case only for
/// in-memory matching. The first nonempty key is the base term.
pub(super) fn query(payload: &Value, keys: &[&str]) -> QueryTerms {
    let base = keys.iter().find_map(|key| str_param(payload, key));
    let extras: Vec<String> = payload
        .get("q_any")
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .map(extra_text)
                .map(|s| s.trim().to_owned())
                .filter(|s| !s.is_empty() && s.chars().count() <= 200)
                .collect()
        })
        .unwrap_or_default();
    let head = base.or_else(|| extras.first().cloned());
    let mut result = Vec::new();
    if let Some(head) = head {
        let mut candidates = vec![head.clone()];
        candidates.extend(variants(&head));
        candidates.extend(extras);
        for candidate in candidates {
            if !result.contains(&candidate) {
                result.push(candidate);
            }
            if result.len() == 6 {
                break;
            }
        }
    }
    let lowered = result
        .iter()
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty())
        .collect();
    QueryTerms {
        original: result,
        lowered,
    }
}

pub(super) fn hits(hay: &str, alternatives: &QueryTerms) -> bool {
    let lower = hay.to_lowercase();
    alternatives.lowered.iter().any(|term| lower.contains(term))
}

pub(super) fn like_any(cols: &[&str], alternatives: &[String]) -> (String, Vec<String>) {
    let mut values = Vec::new();
    let groups: Vec<String> = alternatives
        .iter()
        .map(|term| {
            values.extend(cols.iter().map(|_| format!("%{term}%")));
            format!(
                "({})",
                cols.iter()
                    .map(|col| format!("{col} LIKE ?"))
                    .collect::<Vec<_>>()
                    .join(" OR ")
            )
        })
        .collect();
    let sql = if groups.len() == 1 {
        groups[0].clone()
    } else {
        format!("({})", groups.join(" OR "))
    };
    (sql, values)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn reference_opencc_uses_phrase_context_for_one_to_many_characters() {
        for (input, expected) in [
            ("历法", Some("曆法")),
            ("曆法", Some("历法")),
            ("天干", None),
            ("干燥", Some("乾燥")),
            ("树干", Some("樹幹")),
            ("头发", Some("頭髮")),
            ("髮型", Some("发型")),
        ] {
            assert_eq!(
                variants(input),
                expected.into_iter().map(str::to_owned).collect::<Vec<_>>(),
                "{input}"
            );
        }
        assert_eq!(
            &*query(&json!({"q":" É ","q_any":["é","É"]}), &["q"]),
            &["É", "é"]
        );
        assert!(!like_any(&["name"], &["É".into()])
            .1
            .contains(&"%é%".to_owned()));
        assert!(hits("É", &query(&json!({"q":"é"}), &["q"])));
    }
}
