//! 星象大典、天象微年表与星象词条画像 Rust 列式查询引擎

use crate::reader::{matches_any, BinReader, PairedStringColumn, I32_NULL, U16_NULL};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap};

pub const CELESTIAL_MACROS: &[&str] = &[
    "西周", "春秋", "战国", "秦", "西汉", "新莽", "东汉", "三国", "西晋", "东晋",
    "十六国", "南朝", "北朝", "隋", "唐", "五代", "北宋", "南宋", "辽", "金",
    "西夏", "元", "明",
];

pub const CELESTIAL_CANONICAL_OMENS: &[&str] = &[
    "日食", "月食", "月犯", "流星", "彗孛", "客星", "五星",
    "太白昼见", "老人星", "北斗", "合聚", "星变", "云气", "其他",
];

const MICRO_CANONICAL_OMENS: &[&str] = &[
    "日食", "月食", "月犯", "五星", "客星", "彗孛", "流星",
    "星变", "云气", "风霾", "地震", "水旱", "物怪", "其它",
];

pub struct CelestialStore {
    pub count: usize,
    dyn_dict: Vec<String>,
    omen_dict: Vec<String>,
    hist_dict: Vec<String>,
    src_dict: Vec<String>,
    src_label_dict: Vec<String>,
    dyn_lookup: HashMap<String, u16>,
    omen_lookup: HashMap<String, u16>,
    hist_lookup: HashMap<String, u16>,
    src_lookup: HashMap<String, u16>,
    src_label_lookup: HashMap<String, u16>,
    years: Vec<i32>,
    eff_years: Vec<i32>,
    dyn_ids: Vec<u16>,
    omen_ids: Vec<u16>,
    hist_ids: Vec<u16>,
    src_ids: Vec<u16>,
    src_label_ids: Vec<u16>,
    flags: Vec<u8>,
    micro_order: Vec<u32>,
    orig_omen_prefix: Vec<u32>,
    micro_prefix: Vec<u32>,
    id_lookup: HashMap<String, usize>,
    search_and_json: PairedStringColumn,
    global_summary_json: Value,
}

fn build_lookup(dict: &[String]) -> HashMap<String, u16> {
    let mut map = HashMap::with_capacity(dict.len());
    for (i, s) in dict.iter().enumerate() {
        map.insert(s.clone(), i as u16);
    }
    map
}

#[inline]
fn floor_decade(yr: i32) -> i32 {
    yr.div_euclid(10) * 10
}

fn str_field(payload: &Value, keys: &[&str]) -> String {
    for k in keys {
        if let Some(s) = payload.get(*k).and_then(|v| v.as_str()) {
            let trimmed = s.trim();
            if !trimmed.is_empty() {
                return trimmed.to_string();
            }
        }
    }
    String::new()
}

fn opt_int(payload: &Value, keys: &[&str]) -> Option<i32> {
    for k in keys {
        if let Some(v) = payload.get(*k) {
            if let Some(n) = v.as_i64() {
                return Some(n as i32);
            }
            if let Some(n) = v.as_f64() {
                if n.is_finite() {
                    return Some(n.trunc() as i32);
                }
            }
            if let Some(s) = v.as_str() {
                let t = s.trim();
                if !t.is_empty() {
                    if let Ok(n) = t.parse::<i32>() {
                        return Some(n);
                    }
                }
            }
        }
    }
    None
}

fn opt_flag_bool(payload: &Value, keys: &[&str]) -> Option<bool> {
    for k in keys {
        if let Some(v) = payload.get(*k) {
            if v.is_null() {
                continue;
            }
            if let Some(b) = v.as_bool() {
                return Some(b);
            }
            if let Some(n) = v.as_i64() {
                return Some(n == 1);
            }
            if let Some(s) = v.as_str() {
                if s.is_empty() {
                    continue;
                }
                return Some(s == "1");
            }
        }
    }
    None
}

fn query_alternatives(payload: &Value, keys: &[&str]) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for k in keys {
        if let Some(s) = payload.get(*k).and_then(|v| v.as_str()) {
            let t = s.trim();
            if !t.is_empty() {
                let low = t.to_lowercase();
                if !out.contains(&low) {
                    out.push(low);
                }
                break;
            }
        }
    }
    if let Some(arr) = payload.get("q_any").and_then(|v| v.as_array()) {
        for item in arr {
            if let Some(s) = item.as_str() {
                let t = s.trim();
                if !t.is_empty() && t.len() <= 600 {
                    let low = t.to_lowercase();
                    if !out.contains(&low) {
                        out.push(low);
                    }
                }
            }
        }
    }
    out.truncate(6);
    out
}

impl CelestialStore {
    pub fn from_bytes(bytes: &[u8]) -> Result<Self, String> {
        let mut r = BinReader::new(bytes);
        r.read_magic()?;
        let kind = r.read_u32()?;
        if kind != 1 {
            return Err(format!("expected celestial kind=1, got {kind}"));
        }
        let count = r.read_u32()? as usize;
        let dyn_dict = r.read_string_dict()?;
        let omen_dict = r.read_string_dict()?;
        let hist_dict = r.read_string_dict()?;
        let src_dict = r.read_string_dict()?;
        let src_label_dict = r.read_string_dict()?;

        let years = r.read_i32_vec(count)?;
        let eff_years = r.read_i32_vec(count)?;
        let dyn_ids = r.read_u16_vec(count)?;
        let omen_ids = r.read_u16_vec(count)?;
        let hist_ids = r.read_u16_vec(count)?;
        let src_ids = r.read_u16_vec(count)?;
        let src_label_ids = r.read_u16_vec(count)?;
        let flags = r.read_u8_vec(count)?;
        let micro_order = r.read_u32_vec(count)?;
        let orig_omen_prefix = r.read_u32_vec(count)?;
        let micro_prefix = r.read_u32_vec(count)?;
        let event_ids = r.read_string_column(count)?;
        let search_and_json = r.read_paired_column(count)?;

        let mut id_lookup = HashMap::with_capacity(count);
        for i in 0..count {
            id_lookup.insert(event_ids.get(i).to_string(), i);
        }

        let dyn_lookup = build_lookup(&dyn_dict);
        let omen_lookup = build_lookup(&omen_dict);
        let hist_lookup = build_lookup(&hist_dict);
        let src_lookup = build_lookup(&src_dict);
        let src_label_lookup = build_lookup(&src_label_dict);

        let mut store = Self {
            count,
            dyn_dict,
            omen_dict,
            hist_dict,
            src_dict,
            src_label_dict,
            dyn_lookup,
            omen_lookup,
            hist_lookup,
            src_lookup,
            src_label_lookup,
            years,
            eff_years,
            dyn_ids,
            omen_ids,
            hist_ids,
            src_ids,
            src_label_ids,
            flags,
            micro_order,
            orig_omen_prefix,
            micro_prefix,
            id_lookup,
            search_and_json,
            global_summary_json: Value::Null,
        };
        let all_idx: Vec<usize> = (0..count).collect();
        store.global_summary_json = store.summarize_indices(&all_idx);
        Ok(store)
    }

    fn summarize_indices(&self, indices: &[usize]) -> Value {
        let total = indices.len();
        let mut with_year: usize = 0;
        let mut has_crosswalk: usize = 0;
        let mut in_chapter: usize = 0;

        let mut by_source: HashMap<&str, usize> = HashMap::new();
        let mut by_hist = vec![0usize; self.hist_dict.len()];
        let mut by_dyn = vec![0usize; self.dyn_dict.len()];
        let mut by_omen = vec![0usize; self.omen_dict.len()];
        let mut by_decade: BTreeMap<i32, usize> = BTreeMap::new();
        let mut matrix: HashMap<(u16, u16), usize> = HashMap::new();

        let unclassified_id = self.omen_lookup.get("未分类").copied();

        for &i in indices {
            let sl = self.src_label_ids[i];
            let s = self.src_ids[i];
            if sl != U16_NULL {
                *by_source.entry(self.src_label_dict[sl as usize].as_str()).or_insert(0) += 1;
            } else if s != U16_NULL {
                *by_source.entry(self.src_dict[s as usize].as_str()).or_insert(0) += 1;
            }

            let h = self.hist_ids[i];
            if h != U16_NULL {
                by_hist[h as usize] += 1;
            }
            let d = self.dyn_ids[i];
            if d != U16_NULL {
                by_dyn[d as usize] += 1;
            }
            let o = self.omen_ids[i];
            if o != U16_NULL {
                by_omen[o as usize] += 1;
            }

            let yr = self.years[i];
            if yr != I32_NULL {
                with_year += 1;
                *by_decade.entry(floor_decade(yr)).or_insert(0) += 1;
            }

            let f = self.flags[i];
            if (f & 1) != 0 {
                has_crosswalk += 1;
            }
            if (f & 2) != 0 {
                in_chapter += 1;
            }

            if d != U16_NULL && o != U16_NULL && Some(o) != unclassified_id {
                *matrix.entry((d, o)).or_insert(0) += 1;
            }
        }

        let macro_order: Vec<(&str, u16)> = CELESTIAL_MACROS
            .iter()
            .filter_map(|&m| {
                let id = *self.dyn_lookup.get(m)?;
                if by_dyn[id as usize] > 0 { Some((m, id)) } else { None }
            })
            .collect();

        let omen_order: Vec<(&str, u16)> = CELESTIAL_CANONICAL_OMENS
            .iter()
            .filter(|&&o| o != "未分类" && o != "其他")
            .filter_map(|&o| {
                let id = *self.omen_lookup.get(o)?;
                if by_omen[id as usize] > 0 { Some((o, id)) } else { None }
            })
            .collect();

        let matrix_rows: Vec<Value> = macro_order
            .iter()
            .map(|&(m, did)| {
                let cells: Vec<Value> = omen_order
                    .iter()
                    .map(|&(o, oid)| {
                        let n = matrix.get(&(did, oid)).copied().unwrap_or(0);
                        json!({ "omen": o, "n": n })
                    })
                    .collect();
                json!({ "macro": m, "total": by_dyn[did as usize], "cells": cells })
            })
            .collect();

        let mut src_vec: Vec<(&str, usize)> = by_source.into_iter().collect();
        src_vec.sort_by(|a, b| b.1.cmp(&a.1));

        let mut hist_vec: Vec<(&str, usize)> = by_hist
            .iter()
            .enumerate()
            .filter(|(_, &c)| c > 0)
            .map(|(id, &c)| (self.hist_dict[id].as_str(), c))
            .collect();
        hist_vec.sort_by(|a, b| b.1.cmp(&a.1));

        let dyn_vec: Vec<(&str, usize)> = macro_order
            .iter()
            .map(|&(m, id)| (m, by_dyn[id as usize]))
            .collect();

        let mut omen_vec: Vec<(&str, usize)> = by_omen
            .iter()
            .enumerate()
            .filter(|(_, &c)| c > 0)
            .map(|(id, &c)| (self.omen_dict[id].as_str(), c))
            .collect();
        omen_vec.sort_by(|a, b| b.1.cmp(&a.1));

        let dec_vec: Vec<(i32, usize)> = by_decade.into_iter().collect();
        let max_decade_n = dec_vec.iter().map(|(_, n)| *n).max().unwrap_or(1);
        let max_cell = matrix.values().copied().max().unwrap_or(1);
        let matrix_omens: Vec<&str> = omen_order.iter().map(|(o, _)| *o).collect();

        json!({
            "total": total,
            "with_year": with_year,
            "has_crosswalk": has_crosswalk,
            "in_chapter": in_chapter,
            "by_source": src_vec,
            "by_history": hist_vec,
            "by_dynasty": dyn_vec,
            "by_omen": omen_vec,
            "by_decade": dec_vec,
            "matrix_rows": matrix_rows,
            "matrix_omens": matrix_omens,
            "max_decade_n": max_decade_n,
            "max_cell": max_cell,
        })
    }

    pub fn handle_celestial(&self, payload: &Value) -> String {
        let dynasty = str_field(payload, &["dynasty"]);
        let omen = str_field(payload, &["omen"]);
        let history = str_field(payload, &["history"]);
        let source = str_field(payload, &["source"]);
        let year_from = opt_int(payload, &["year_from", "yearFrom"]);
        let year_to = opt_int(payload, &["year_to", "yearTo"]);
        let has_cw = opt_flag_bool(payload, &["has_crosswalk", "crosswalk"]);
        let in_ch = opt_flag_bool(payload, &["in_chapter", "inChapter"]);
        let keywords = query_alternatives(payload, &["keyword", "q"]);
        let page = opt_int(payload, &["page"]).unwrap_or(1).max(1) as usize;
        let page_size = opt_int(payload, &["page_size", "pageSize"])
            .unwrap_or(20)
            .clamp(1, 200) as usize;

        let dyn_filter = if !dynasty.is_empty() && dynasty != "全部" {
            Some(self.dyn_lookup.get(&dynasty).copied())
        } else {
            None
        };
        let omen_filter = if !omen.is_empty() && omen != "全部" {
            Some(self.omen_lookup.get(&omen).copied())
        } else {
            None
        };
        let hist_filter = if !history.is_empty() && history != "全部" {
            Some(self.hist_lookup.get(&history).copied())
        } else {
            None
        };
        let src_filter = if !source.is_empty() && source != "全部" {
            Some((
                self.src_label_lookup.get(&source).copied(),
                self.src_lookup.get(&source).copied(),
            ))
        } else {
            None
        };

        let any_filter = dyn_filter.is_some()
            || omen_filter.is_some()
            || hist_filter.is_some()
            || src_filter.is_some()
            || year_from.is_some()
            || year_to.is_some()
            || has_cw.is_some()
            || in_ch.is_some()
            || !keywords.is_empty();

        let mut matched: Vec<usize> = Vec::new();
        if !any_filter {
            let total = self.count;
            let total_pages = (total + page_size - 1) / page_size;
            let offset = (page - 1) * page_size;
            let end = (offset + page_size).min(total);
            let page_rows = self.join_raw_json_range(offset, end);
            let gs = serde_json::to_string(&self.global_summary_json).unwrap_or_else(|_| "null".into());
            let labels = serde_json::to_string(CELESTIAL_CANONICAL_OMENS).unwrap_or_else(|_| "[]".into());
            return format!(
                "{{\"events\":{page_rows},\"items\":{page_rows},\"total\":{total},\"page\":{page},\"page_size\":{page_size},\"pages\":{total_pages},\"total_pages\":{total_pages},\"global_summary\":{gs},\"filtered_summary\":null,\"omen_labels\":{labels}}}"
            );
        }

        for i in 0..self.count {
            if let Some(target) = dyn_filter {
                match target {
                    Some(tid) if self.dyn_ids[i] == tid => {}
                    _ => continue,
                }
            }
            if let Some(target) = omen_filter {
                match target {
                    Some(tid) if self.omen_ids[i] == tid => {}
                    _ => continue,
                }
            }
            if let Some(target) = hist_filter {
                match target {
                    Some(tid) if self.hist_ids[i] == tid => {}
                    _ => continue,
                }
            }
            if let Some((lbl_id, raw_id)) = src_filter {
                let ok = lbl_id.is_some_and(|id| self.src_label_ids[i] == id)
                    || raw_id.is_some_and(|id| self.src_ids[i] == id);
                if !ok {
                    continue;
                }
            }
            if let Some(yf) = year_from {
                let y = self.years[i];
                if y == I32_NULL || y < yf {
                    continue;
                }
            }
            if let Some(yt) = year_to {
                let y = self.years[i];
                if y == I32_NULL || y > yt {
                    continue;
                }
            }
            if let Some(cw) = has_cw {
                if ((self.flags[i] & 1) != 0) != cw {
                    continue;
                }
            }
            if let Some(ch) = in_ch {
                if ((self.flags[i] & 2) != 0) != ch {
                    continue;
                }
            }
            if !keywords.is_empty() && !matches_any(self.search_and_json.get_a(i), &keywords) {
                continue;
            }
            matched.push(i);
        }

        let total = matched.len();
        let total_pages = (total + page_size - 1) / page_size;
        let offset = (page - 1) * page_size;
        let slice = if offset < total {
            &matched[offset..(offset + page_size).min(total)]
        } else {
            &[]
        };
        let page_rows = self.join_raw_json_indices(slice);
        let filtered_summary = self.summarize_indices(&matched);
        let gs = serde_json::to_string(&self.global_summary_json).unwrap_or_else(|_| "null".into());
        let fs = serde_json::to_string(&filtered_summary).unwrap_or_else(|_| "null".into());
        let labels = serde_json::to_string(CELESTIAL_CANONICAL_OMENS).unwrap_or_else(|_| "[]".into());
        format!(
            "{{\"events\":{page_rows},\"items\":{page_rows},\"total\":{total},\"page\":{page},\"page_size\":{page_size},\"pages\":{total_pages},\"total_pages\":{total_pages},\"global_summary\":{gs},\"filtered_summary\":{fs},\"omen_labels\":{labels}}}"
        )
    }

    pub fn handle_celestial_event(&self, payload: &Value) -> Result<String, String> {
        let eid = str_field(payload, &["event_id", "id"]);
        if eid.is_empty() {
            return Err("Missing celestial event_id".to_string());
        }
        let &idx = self
            .id_lookup
            .get(&eid)
            .ok_or_else(|| format!("Celestial event not found: {eid}"))?;
        Ok(self.search_and_json.get_b(idx).to_string())
    }

    pub fn handle_microchronology(&self, payload: &Value) -> String {
        let history = str_field(payload, &["history"]);
        let omen_type = str_field(payload, &["omen_type", "omenType", "omen"]);
        let decade = opt_int(payload, &["decade"]);
        let limit = opt_int(payload, &["limit"]).map(|n| n.max(0) as usize);

        let hist_filter = if !history.is_empty() && history != "全部" {
            Some(self.hist_lookup.get(&history).copied())
        } else {
            None
        };
        let is_canonical = !omen_type.is_empty() && MICRO_CANONICAL_OMENS.contains(&omen_type.as_str());
        let canonical_omen_id = if is_canonical {
            Some(self.omen_lookup.get(&omen_type).copied())
        } else {
            None
        };
        let omen_low = if !omen_type.is_empty() && omen_type != "全部" && !is_canonical {
            Some(omen_type.to_lowercase())
        } else {
            None
        };

        let mut by_hist = vec![0usize; self.hist_dict.len()];
        let mut by_omen = vec![0usize; self.omen_dict.len()];
        let mut by_decade: BTreeMap<i32, usize> = BTreeMap::new();
        let mut decade_omens: BTreeMap<i32, HashMap<u16, usize>> = BTreeMap::new();
        let mut with_year: usize = 0;
        let mut total: usize = 0;
        let mut kept: Vec<usize> = Vec::with_capacity(limit.unwrap_or(512).min(4096));

        // 沿预排序索引 micro_order 线性扫描：零运行时排序！
        for &raw_idx in &self.micro_order {
            let i = raw_idx as usize;
            if let Some(target) = hist_filter {
                match target {
                    Some(tid) if self.hist_ids[i] == tid => {}
                    _ => continue,
                }
            }
            if let Some(target) = canonical_omen_id {
                match target {
                    Some(tid) if self.omen_ids[i] == tid => {}
                    _ => continue,
                }
            } else if let Some(ref needle) = omen_low {
                let hay = self.search_and_json.get_a_prefix(i, self.micro_prefix[i] as usize);
                if !hay.contains(needle.as_str()) {
                    continue;
                }
            }

            let yr = self.eff_years[i];
            if let Some(dec_filter) = decade {
                if yr == I32_NULL || yr < dec_filter || yr >= dec_filter + 10 {
                    continue;
                }
            }

            total += 1;
            if limit.is_none() || kept.len() < limit.unwrap() {
                kept.push(i);
            }

            let h = self.hist_ids[i];
            if h != U16_NULL {
                by_hist[h as usize] += 1;
            }
            let o = self.omen_ids[i];
            if o != U16_NULL {
                by_omen[o as usize] += 1;
            }
            if yr != I32_NULL {
                with_year += 1;
                let dec = floor_decade(yr);
                *by_decade.entry(dec).or_insert(0) += 1;
                *decade_omens.entry(dec).or_default().entry(o).or_insert(0) += 1;
            }
        }

        let events_val: Vec<Value> = kept
            .iter()
            .filter_map(|&i| {
                let raw: Value = serde_json::from_str(self.search_and_json.get_b(i)).ok()?;
                let ey = if self.eff_years[i] == I32_NULL {
                    Value::Null
                } else {
                    Value::from(self.eff_years[i])
                };
                let get_s = |k: &str| raw.get(k).and_then(|v| v.as_str()).unwrap_or("");
                let date_phrase = get_s("date_phrase");
                let modern_date_disp = get_s("modern_date_disp");
                let event_id = get_s("event_id");
                let title = if !date_phrase.is_empty() {
                    date_phrase
                } else if !modern_date_disp.is_empty() {
                    modern_date_disp
                } else {
                    event_id
                };
                let era = {
                    let e = get_s("era");
                    if !e.is_empty() { e } else { modern_date_disp }
                };
                let interp = {
                    let s = get_s("interpretation");
                    if !s.is_empty() { s } else { get_s("modern") }
                };
                let omen = get_s("omen");
                let paragraph_no = raw.get("paragraph_no").cloned().unwrap_or_else(|| Value::String(String::new()));
                Some(json!({
                    "event_id": event_id,
                    "history": get_s("history"),
                    "volume_no": get_s("volume_no"),
                    "paragraph_no": paragraph_no,
                    "period": get_s("dynasty"),
                    "title": title,
                    "original": get_s("original"),
                    "year": ey,
                    "date_phrase": date_phrase,
                    "era": era,
                    "omen": omen,
                    "omen_raw": omen,
                    "interpretation": interp,
                    "routing_theme": "",
                    "subject": get_s("subject"),
                    "target": get_s("target"),
                    "modern_date_disp": modern_date_disp,
                    "julian_date": get_s("julian_date"),
                    "modern_precision": get_s("modern_precision"),
                }))
            })
            .collect();

        let mut hist_vec: Vec<(&str, usize)> = by_hist
            .iter()
            .enumerate()
            .filter(|(_, &c)| c > 0)
            .map(|(id, &c)| (self.hist_dict[id].as_str(), c))
            .collect();
        hist_vec.sort_by(|a, b| b.1.cmp(&a.1));

        let mut omen_vec: Vec<(&str, usize)> = by_omen
            .iter()
            .enumerate()
            .filter(|(_, &c)| c > 0)
            .map(|(id, &c)| (self.omen_dict[id].as_str(), c))
            .collect();
        omen_vec.sort_by(|a, b| b.1.cmp(&a.1));
        omen_vec.truncate(30);

        let dec_vec: Vec<(i32, usize)> = by_decade.into_iter().collect();
        let mut dec_omens_obj = serde_json::Map::new();
        for (dec, map) in decade_omens {
            let mut inner = serde_json::Map::new();
            for (oid, cnt) in map {
                let label = if oid == U16_NULL {
                    "其它"
                } else {
                    self.omen_dict[oid as usize].as_str()
                };
                inner.insert(label.to_string(), Value::from(cnt));
            }
            dec_omens_obj.insert(dec.to_string(), Value::Object(inner));
        }

        serde_json::to_string(&json!({
            "events": events_val,
            "summary": {
                "by_history": hist_vec,
                "by_omen": omen_vec,
                "by_decade": dec_vec,
                "decade_omens": dec_omens_obj,
                "total": total,
                "with_year": with_year,
            }
        }))
        .unwrap_or_else(|_| "{}".into())
    }

    pub fn handle_term_profile(&self, payload: &Value) -> String {
        let omen = str_field(payload, &["omen", "label"]);
        let target = self.omen_lookup.get(&omen).copied();
        let mut dynasty_dist: HashMap<&str, usize> = HashMap::new();
        let mut sample_idx: Vec<usize> = Vec::with_capacity(10);
        let mut count = 0usize;

        if let Some(tid) = target {
            for i in 0..self.count {
                if self.omen_ids[i] != tid {
                    continue;
                }
                count += 1;
                let d = self.dyn_ids[i];
                let dname = if d == U16_NULL {
                    "未知"
                } else {
                    self.dyn_dict[d as usize].as_str()
                };
                *dynasty_dist.entry(dname).or_insert(0) += 1;
                if sample_idx.len() < 10 {
                    sample_idx.push(i);
                }
            }
        }
        let samples = self.join_raw_json_indices(&sample_idx);
        let dist = serde_json::to_string(&dynasty_dist).unwrap_or_else(|_| "{}".into());
        let omen_json = serde_json::to_string(&omen).unwrap_or_else(|_| "\"\"".into());
        format!("{{\"omen\":{omen_json},\"count\":{count},\"dynasty_distribution\":{dist},\"samples\":{samples}}}")
    }

    pub fn search_hits(&self, queries: &[String], limit: usize) -> Vec<String> {
        let mut out = Vec::with_capacity(limit);
        if queries.is_empty() || limit == 0 {
            return out;
        }
        for i in 0..self.count {
            let hay = self.search_and_json.get_a_prefix(i, self.orig_omen_prefix[i] as usize);
            if matches_any(hay, queries) {
                out.push(self.search_and_json.get_b(i).to_string());
                if out.len() >= limit {
                    break;
                }
            }
        }
        out
    }

    fn join_raw_json_range(&self, start: usize, end: usize) -> String {
        let mut out = String::with_capacity((end.saturating_sub(start)) * 420 + 2);
        out.push('[');
        for i in start..end {
            if i > start {
                out.push(',');
            }
            out.push_str(self.search_and_json.get_b(i));
        }
        out.push(']');
        out
    }

    fn join_raw_json_indices(&self, indices: &[usize]) -> String {
        let mut out = String::with_capacity(indices.len() * 420 + 2);
        out.push('[');
        for (pos, &i) in indices.iter().enumerate() {
            if pos > 0 {
                out.push(',');
            }
            out.push_str(self.search_and_json.get_b(i));
        }
        out.push(']');
        out
    }
}
