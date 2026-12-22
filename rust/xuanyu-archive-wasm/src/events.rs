//! 玄学万象事件、多维动态分面与元信息 Rust 列式查询引擎

use crate::reader::{matches_any, BinReader, PairedStringColumn, StringColumn, U16_NULL};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};

const FACET_DYNASTY_GROUPS: &[(&str, &str)] = &[
    ("先秦两汉", "☰"),
    ("东汉", "☱"),
    ("三国", "☲"),
    ("两晋", "☴"),
    ("南北朝", "☷"),
    ("隋", "☵"),
    ("唐", "☉"),
    ("五代", "☶"),
    ("宋", "☯"),
    ("辽金", "☋"),
    ("元", "☄"),
    ("明", "☽"),
];

const FACET_CORPUS_GROUPS: &[(&str, &str)] = &[
    ("志怪笔记", "☲"),
    ("道教神仙", "☯"),
    ("佛教神异", "卍"),
    ("占书天象", "☄"),
];

pub struct EventsStore {
    pub count: usize,
    dyn_dict: Vec<String>,
    hist_dict: Vec<String>,
    ev_dict: Vec<String>,
    tech_dict: Vec<String>,
    trad_lookup: HashMap<String, u16>,
    dyn_lookup: HashMap<String, u16>,
    hist_lookup: HashMap<String, u16>,
    ev_lookup: HashMap<String, u16>,
    tech_lookup: HashMap<String, u16>,
    trad_ids: Vec<u16>,
    dyn_ids: Vec<u16>,
    hist_ids: Vec<u16>,
    ev_ids: Vec<u16>,
    vol_ids: Vec<u16>,
    flags: Vec<u8>,
    tech_offsets: Vec<u32>,
    tech_ids: Vec<u16>,
    title_orig_prefix: Vec<u32>,
    cross_refs: StringColumn,
    id_lookup: HashMap<String, usize>,
    search_and_json: PairedStringColumn,
    zs_id: Option<u16>,
    yz_id: Option<u16>,
}

fn build_lookup(dict: &[String]) -> HashMap<String, u16> {
    let mut map = HashMap::with_capacity(dict.len());
    for (i, s) in dict.iter().enumerate() {
        map.insert(s.clone(), i as u16);
    }
    map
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

fn int_field(payload: &Value, fallback: i32, keys: &[&str]) -> i32 {
    for k in keys {
        if let Some(v) = payload.get(*k) {
            if let Some(n) = v.as_i64() {
                return n as i32;
            }
            if let Some(s) = v.as_str() {
                if let Ok(n) = s.trim().parse::<i32>() {
                    return n;
                }
            }
        }
    }
    fallback
}

fn string_list_field(payload: &Value, array_key: &str, single_key: Option<&str>) -> Vec<String> {
    if let Some(arr) = payload.get(array_key).and_then(|v| v.as_array()) {
        return arr
            .iter()
            .filter_map(|x| x.as_str().map(|s| s.trim().to_string()))
            .filter(|s| !s.is_empty())
            .collect();
    }
    if let Some(sk) = single_key {
        if let Some(arr) = payload.get(sk).and_then(|v| v.as_array()) {
            return arr
                .iter()
                .filter_map(|x| x.as_str().map(|s| s.trim().to_string()))
                .filter(|s| !s.is_empty())
                .collect();
        }
        if let Some(s) = payload.get(sk).and_then(|v| v.as_str()) {
            let t = s.trim();
            if !t.is_empty() && t != "全部" {
                return vec![t.to_string()];
            }
        }
    }
    Vec::new()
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

impl EventsStore {
    pub fn from_bytes(bytes: &[u8]) -> Result<Self, String> {
        let mut r = BinReader::new(bytes);
        r.read_magic()?;
        let kind = r.read_u32()?;
        if kind != 2 {
            return Err(format!("expected events kind=2, got {kind}"));
        }
        let count = r.read_u32()? as usize;
        let trad_dict = r.read_string_dict()?;
        let dyn_dict = r.read_string_dict()?;
        let hist_dict = r.read_string_dict()?;
        let ev_dict = r.read_string_dict()?;
        let _vol_dict = r.read_string_dict()?;
        let tech_dict = r.read_string_dict()?;

        let trad_ids = r.read_u16_vec(count)?;
        let dyn_ids = r.read_u16_vec(count)?;
        let hist_ids = r.read_u16_vec(count)?;
        let ev_ids = r.read_u16_vec(count)?;
        let vol_ids = r.read_u16_vec(count)?;
        let flags = r.read_u8_vec(count)?;
        let tech_offsets = r.read_u32_vec(count + 1)?;
        let tech_len = r.read_u32()? as usize;
        let tech_ids = r.read_u16_vec(tech_len)?;
        let title_orig_prefix = r.read_u32_vec(count)?;
        let event_ids = r.read_string_column(count)?;
        let cross_refs = r.read_string_column(count)?;
        let search_and_json = r.read_paired_column(count)?;

        let mut id_lookup = HashMap::with_capacity(count);
        for i in 0..count {
            id_lookup.insert(event_ids.get(i).to_string(), i);
        }

        let trad_lookup = build_lookup(&trad_dict);
        let dyn_lookup = build_lookup(&dyn_dict);
        let hist_lookup = build_lookup(&hist_dict);
        let ev_lookup = build_lookup(&ev_dict);
        let tech_lookup = build_lookup(&tech_dict);
        let zs_id = trad_lookup.get("正史").copied();
        let yz_id = trad_lookup.get("野载").copied();

        Ok(Self {
            count,
            dyn_dict,
            hist_dict,
            ev_dict,
            tech_dict,
            trad_lookup,
            dyn_lookup,
            hist_lookup,
            ev_lookup,
            tech_lookup,
            trad_ids,
            dyn_ids,
            hist_ids,
            ev_ids,
            vol_ids,
            flags,
            tech_offsets,
            tech_ids,
            title_orig_prefix,
            cross_refs,
            id_lookup,
            search_and_json,
            zs_id,
            yz_id,
        })
    }

    #[inline]
    fn row_has_any_tech(&self, row: usize, tech_set: &[u16]) -> bool {
        let start = self.tech_offsets[row] as usize;
        let end = self.tech_offsets[row + 1] as usize;
        for &tid in &self.tech_ids[start..end] {
            if tech_set.contains(&tid) {
                return true;
            }
        }
        false
    }

    fn resolve_id_list(lookup: &HashMap<String, u16>, names: &[String]) -> Option<Vec<u16>> {
        if names.is_empty() {
            return None;
        }
        let ids: Vec<u16> = names.iter().filter_map(|s| lookup.get(s).copied()).collect();
        Some(ids)
    }

    pub fn handle_events(&self, payload: &Value) -> String {
        let q = query_alternatives(payload, &["q"]);
        let tradition = str_field(payload, &["tradition"]);
        let evidence = str_field(payload, &["evidence"]);
        let dynasties = string_list_field(payload, "dynasties", Some("dynasty"));
        let histories = string_list_field(payload, "histories", Some("history"));
        let techniques = string_list_field(payload, "techniques", Some("technique"));

        let page = int_field(payload, 1, &["page"]).max(1) as usize;
        let page_size = int_field(payload, 30, &["page_size", "pageSize"]).max(1) as usize;

        let trad_filter = if !tradition.is_empty() && tradition != "全部" {
            Some(self.trad_lookup.get(&tradition).copied())
        } else {
            None
        };
        let ev_filter = if !evidence.is_empty() && evidence != "全部" {
            Some(self.ev_lookup.get(&evidence).copied())
        } else {
            None
        };
        let dyn_ids = Self::resolve_id_list(&self.dyn_lookup, &dynasties);
        let hist_ids = Self::resolve_id_list(&self.hist_lookup, &histories);
        let tech_ids = Self::resolve_id_list(&self.tech_lookup, &techniques);

        let offset = (page - 1) * page_size;
        let mut total = 0usize;
        let mut page_indices: Vec<usize> = Vec::with_capacity(page_size);

        // 行已按 compareXuanxueEvents 预排序：扫描一次即可直接分页，零排序分配
        for i in 0..self.count {
            if let Some(target) = trad_filter {
                match target {
                    Some(tid) if self.trad_ids[i] == tid => {}
                    _ => continue,
                }
            }
            if let Some(ref set) = dyn_ids {
                if !set.contains(&self.dyn_ids[i]) {
                    continue;
                }
            }
            if let Some(ref set) = tech_ids {
                if !self.row_has_any_tech(i, set) {
                    continue;
                }
            }
            if let Some(ref set) = hist_ids {
                if !set.contains(&self.hist_ids[i]) {
                    continue;
                }
            }
            if let Some(target) = ev_filter {
                match target {
                    Some(tid) if self.ev_ids[i] == tid => {}
                    _ => continue,
                }
            }
            if !q.is_empty() && !matches_any(self.search_and_json.get_a(i), &q) {
                continue;
            }

            if total >= offset && page_indices.len() < page_size {
                page_indices.push(i);
            }
            total += 1;
        }

        let total_pages = (total + page_size - 1) / page_size;
        let items_json = self.join_raw_json(&page_indices);
        format!(
            "{{\"items\":{items_json},\"total\":{total},\"page\":{page},\"page_size\":{page_size},\"pages\":{total_pages},\"total_pages\":{total_pages}}}"
        )
    }

    pub fn handle_event(&self, payload: &Value) -> Result<String, String> {
        let eid = str_field(payload, &["event_id", "id"]);
        if eid.is_empty() {
            return Err("Missing event_id".to_string());
        }
        let &idx = self
            .id_lookup
            .get(&eid)
            .ok_or_else(|| format!("Event not found: {eid}"))?;

        let mut seen: HashSet<usize> = HashSet::new();
        seen.insert(idx);
        let mut related: Vec<usize> = Vec::with_capacity(8);

        let cr = self.cross_refs.get(idx);
        if !cr.is_empty() {
            for part in cr.split(|c| matches!(c, ';' | '；' | '、' | '，' | ',')) {
                let key = part.trim();
                if key.is_empty() {
                    continue;
                }
                if let Some(&r_idx) = self.id_lookup.get(key) {
                    if seen.insert(r_idx) {
                        related.push(r_idx);
                    }
                }
            }
        }

        let ev_hist = self.hist_ids[idx];
        let ev_vol = self.vol_ids[idx];
        let ev_dyn = self.dyn_ids[idx];
        let ev_trad = self.trad_ids[idx];

        if related.len() < 8 && ev_hist != U16_NULL && ev_vol != U16_NULL {
            for i in 0..self.count {
                if related.len() >= 8 {
                    break;
                }
                if !seen.contains(&i) && self.hist_ids[i] == ev_hist && self.vol_ids[i] == ev_vol {
                    related.push(i);
                    seen.insert(i);
                }
            }
        }

        let mut same_dyn: Vec<usize> = Vec::with_capacity(6);
        let mut same_hist: Vec<usize> = Vec::with_capacity(6);
        for i in 0..self.count {
            if i == idx {
                continue;
            }
            if same_dyn.len() < 6 && ev_dyn != U16_NULL && self.dyn_ids[i] == ev_dyn && self.trad_ids[i] == ev_trad {
                same_dyn.push(i);
            }
            if same_hist.len() < 6 && ev_hist != U16_NULL && self.hist_ids[i] == ev_hist {
                same_hist.push(i);
            }
            if same_dyn.len() >= 6 && same_hist.len() >= 6 {
                break;
            }
        }

        let base = self.search_and_json.get_b(idx);
        let trimmed = base.trim_end();
        let prefix = trimmed.strip_suffix('}').unwrap_or(trimmed);
        let rel_json = self.join_raw_json(&related);
        let dyn_json = self.join_raw_json(&same_dyn);
        let hist_json = self.join_raw_json(&same_hist);
        Ok(format!(
            "{prefix},\"related\":{rel_json},\"same_dyn\":{dyn_json},\"same_hist\":{hist_json}}}"
        ))
    }

    pub fn handle_facets(&self, payload: &Value) -> String {
        let trad_str = if str_field(payload, &["tradition"]) == "野载" {
            "野载"
        } else {
            "正史"
        };
        let trad_id = self.trad_lookup.get(trad_str).copied();
        let q = query_alternatives(payload, &["q"]);
        let dynasties = string_list_field(payload, "dynasties", Some("dynasty"));
        let techniques = string_list_field(payload, "techniques", Some("technique"));
        let histories = string_list_field(payload, "histories", Some("history"));
        let evidence = str_field(payload, &["evidence"]);

        let dyn_filter = Self::resolve_id_list(&self.dyn_lookup, &dynasties);
        let tech_filter = Self::resolve_id_list(&self.tech_lookup, &techniques);
        let hist_filter = Self::resolve_id_list(&self.hist_lookup, &histories);
        let ev_filter = if !evidence.is_empty() && evidence != "全部" {
            Some(self.ev_lookup.get(&evidence).copied())
        } else {
            None
        };

        // 单遍扫描计算 4 维交叉分面计数 + 传统统计，避免重复 60+ 次全表遍历
        let mut zs_count = 0usize;
        let mut yz_count = 0usize;
        let mut scoped_dyn = vec![0usize; self.dyn_dict.len()];
        let mut scoped_tech = vec![0usize; self.tech_dict.len()];
        let mut scoped_hist = vec![0usize; self.hist_dict.len()];

        let mut dyn_counts = vec![0usize; self.dyn_dict.len()];
        let mut tech_counts = vec![0usize; self.tech_dict.len()];
        let mut hist_counts = vec![0usize; self.hist_dict.len()];
        let mut ev_counts = vec![0usize; self.ev_dict.len()];
        let mut total_matched = 0usize;

        for i in 0..self.count {
            if Some(self.trad_ids[i]) == self.zs_id {
                zs_count += 1;
            } else if Some(self.trad_ids[i]) == self.yz_id {
                yz_count += 1;
            }
            if Some(self.trad_ids[i]) != trad_id {
                continue;
            }

            let d = self.dyn_ids[i];
            if d != U16_NULL {
                scoped_dyn[d as usize] += 1;
            }
            let h = self.hist_ids[i];
            if h != U16_NULL {
                scoped_hist[h as usize] += 1;
            }
            let t_start = self.tech_offsets[i] as usize;
            let t_end = self.tech_offsets[i + 1] as usize;
            for &tid in &self.tech_ids[t_start..t_end] {
                scoped_tech[tid as usize] += 1;
            }

            if !q.is_empty() && !matches_any(self.search_and_json.get_a(i), &q) {
                continue;
            }

            let m_dyn = dyn_filter.as_ref().map_or(true, |set| set.contains(&d));
            let m_tech = tech_filter.as_ref().map_or(true, |set| self.row_has_any_tech(i, set));
            let m_hist = hist_filter.as_ref().map_or(true, |set| set.contains(&h));
            let m_ev = match ev_filter {
                None => true,
                Some(Some(eid)) => self.ev_ids[i] == eid,
                Some(None) => false,
            };

            if m_dyn && m_tech && m_hist && m_ev {
                total_matched += 1;
            }
            if m_tech && m_hist && m_ev && d != U16_NULL {
                dyn_counts[d as usize] += 1;
            }
            if m_dyn && m_hist && m_ev {
                // 避免单行含重复 tech 计两次
                let slice = &self.tech_ids[t_start..t_end];
                for (pos, &tid) in slice.iter().enumerate() {
                    if !slice[..pos].contains(&tid) {
                        tech_counts[tid as usize] += 1;
                    }
                }
            }
            if m_dyn && m_tech && m_ev && h != U16_NULL {
                hist_counts[h as usize] += 1;
            }
            if m_dyn && m_tech && m_hist {
                let e = self.ev_ids[i];
                if e != U16_NULL {
                    ev_counts[e as usize] += 1;
                }
            }
        }

        let order = if trad_str == "正史" { FACET_DYNASTY_GROUPS } else { FACET_CORPUS_GROUPS };
        let mut dyn_names: Vec<u16> = Vec::new();
        for &(name, _) in order {
            if let Some(&id) = self.dyn_lookup.get(name) {
                if scoped_dyn[id as usize] > 0 {
                    dyn_names.push(id);
                }
            }
        }
        let mut extra_dyn: Vec<u16> = (0..self.dyn_dict.len())
            .filter(|&id| scoped_dyn[id] > 0 && !dyn_names.contains(&(id as u16)))
            .map(|id| id as u16)
            .collect();
        extra_dyn.sort_by(|&a, &b| scoped_dyn[b as usize].cmp(&scoped_dyn[a as usize]));
        dyn_names.extend(extra_dyn);

        let mut tech_order: Vec<u16> = (0..self.tech_dict.len())
            .filter(|&id| scoped_tech[id] > 0)
            .map(|id| id as u16)
            .collect();
        tech_order.sort_by(|&a, &b| scoped_tech[b as usize].cmp(&scoped_tech[a as usize]));
        tech_order.truncate(24);

        let mut hist_order: Vec<u16> = (0..self.hist_dict.len())
            .filter(|&id| scoped_hist[id] > 0)
            .map(|id| id as u16)
            .collect();
        hist_order.sort_by(|&a, &b| scoped_hist[b as usize].cmp(&scoped_hist[a as usize]));

        let dyn_opts: Vec<Value> = dyn_names
            .iter()
            .map(|&id| json!({ "name": self.dyn_dict[id as usize], "count": dyn_counts[id as usize] }))
            .collect();
        let tech_opts: Vec<Value> = tech_order
            .iter()
            .map(|&id| json!({ "name": self.tech_dict[id as usize], "count": tech_counts[id as usize] }))
            .collect();
        let hist_opts: Vec<Value> = hist_order
            .iter()
            .map(|&id| json!({ "name": self.hist_dict[id as usize], "count": hist_counts[id as usize] }))
            .collect();
        let ev_opts: Vec<Value> = ["高", "中", "低"]
            .iter()
            .map(|&name| {
                let c = self
                    .ev_lookup
                    .get(name)
                    .map(|&id| ev_counts[id as usize])
                    .unwrap_or(0);
                json!({ "name": name, "count": c })
            })
            .collect();

        serde_json::to_string(&json!({
            "tradition": trad_str,
            "total_matched": total_matched,
            "traditions": [
                { "key": "正史", "label": "正史玄学", "count": zs_count },
                { "key": "野载", "label": "野载玄学", "count": yz_count },
            ],
            "options": {
                "dynasty": dyn_opts,
                "technique": tech_opts,
                "history": hist_opts,
                "evidence": ev_opts,
            },
            "totals": {
                "xuanxue_events": total_matched,
                "corpus_paragraphs": 0,
            },
        }))
        .unwrap_or_else(|_| "{}".into())
    }

    pub fn handle_events_meta_core(&self, payload: &Value) -> String {
        let trad_str = if str_field(payload, &["tradition"]) == "野载" {
            "野载"
        } else {
            "正史"
        };
        let trad_id = self.trad_lookup.get(trad_str).copied();

        let mut zs_count = 0usize;
        let mut yz_count = 0usize;
        let mut total = 0usize;
        let mut translated = 0usize;
        let mut scoped_histories: HashSet<u16> = HashSet::new();
        let mut by_dyn_hist: HashMap<u16, HashMap<u16, usize>> = HashMap::new();
        let mut by_dyn_count: HashMap<u16, usize> = HashMap::new();

        for i in 0..self.count {
            if Some(self.trad_ids[i]) == self.zs_id {
                zs_count += 1;
            } else {
                yz_count += 1;
            }
            if Some(self.trad_ids[i]) != trad_id {
                continue;
            }
            total += 1;
            if (self.flags[i] & 1) != 0 {
                translated += 1;
            }
            let h = self.hist_ids[i];
            if h != U16_NULL {
                scoped_histories.insert(h);
            }
            let d = self.dyn_ids[i];
            if d != U16_NULL {
                *by_dyn_count.entry(d).or_insert(0) += 1;
                if h != U16_NULL {
                    *by_dyn_hist.entry(d).or_default().entry(h).or_insert(0) += 1;
                }
            }
        }

        let groups = if trad_str == "正史" {
            FACET_DYNASTY_GROUPS
        } else {
            FACET_CORPUS_GROUPS
        };
        let mut all_dynasties: Vec<Value> = Vec::new();
        for &(name, icon) in groups {
            if let Some(&did) = self.dyn_lookup.get(name) {
                let cnt = by_dyn_count.get(&did).copied().unwrap_or(0);
                if cnt == 0 {
                    continue;
                }
                let mut h_list: Vec<(&str, usize)> = by_dyn_hist
                    .get(&did)
                    .map(|m| {
                        m.iter()
                            .map(|(&hid, &c)| (self.hist_dict[hid as usize].as_str(), c))
                            .collect()
                    })
                    .unwrap_or_default();
                h_list.sort_by(|a, b| b.1.cmp(&a.1));
                let histories: Vec<Value> = h_list
                    .into_iter()
                    .map(|(hname, c)| json!({ "name": hname, "count": c }))
                    .collect();
                all_dynasties.push(json!({
                    "name": name,
                    "icon": icon,
                    "count": cnt,
                    "histories": histories,
                }));
            }
        }

        let dyn_len = all_dynasties.len();
        serde_json::to_string(&json!({
            "tradition": trad_str,
            "stats": {
                "total": total,
                "translated": translated,
                "dynasties": dyn_len,
                "histories": scoped_histories.len(),
            },
            "all_dynasties": all_dynasties,
            "tradition_tabs": [
                { "key": "正史", "label": "正史玄学", "count": zs_count },
                { "key": "野载", "label": "野载玄学", "count": yz_count },
            ],
        }))
        .unwrap_or_else(|_| "{}".into())
    }

    pub fn search_hits(&self, queries: &[String], limit: usize) -> Vec<String> {
        let mut out = Vec::with_capacity(limit);
        if queries.is_empty() || limit == 0 {
            return out;
        }
        for i in 0..self.count {
            let hay = self.search_and_json.get_a_prefix(i, self.title_orig_prefix[i] as usize);
            if matches_any(hay, queries) {
                out.push(self.search_and_json.get_b(i).to_string());
                if out.len() >= limit {
                    break;
                }
            }
        }
        out
    }

    fn join_raw_json(&self, indices: &[usize]) -> String {
        let mut out = String::with_capacity(indices.len() * 640 + 2);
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
