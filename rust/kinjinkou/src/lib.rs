//! kinjinkou（金口诀）逐字移植：
//! `.runtime/core/…/project/vendor/kinjinkou/kinjinkou/jinkoujue/{jinkoujue_api,_paipan}.py`
//! 数据表 `data/tables.json`（`scripts/generate-kinjinkou-tables.py` 自 utils.db 机械导出）。

use serde_json::{json, Map, Value};

static TABLES_JSON: &str = include_str!("../data/tables.json");
static TABLES: std::sync::LazyLock<Value> =
    std::sync::LazyLock::new(|| serde_json::from_str(TABLES_JSON).unwrap());

pub const GAN: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
pub const ZHI: [&str; 12] = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
pub const JIANGSHEN: [&str; 12] =
    ["神后", "大吉", "功曹", "太冲", "天罡", "太乙", "胜光", "小吉", "传送", "从魁", "河魁", "登明"];
pub const GUISHEN: [&str; 12] =
    ["贵人", "腾蛇", "朱雀", "六合", "勾陈", "青龙", "天空", "白虎", "太常", "玄武", "太阴", "天后"];
pub const GUISHEN_DIZHI: [&str; 12] =
    ["丑", "巳", "午", "卯", "辰", "寅", "戌", "申", "未", "子", "酉", "亥"];
/// 基础表-五行 dict 插入序（sqlite 行序）—— Python `Wuxing.keys()` 迭代序。
pub const WUXING_ORDER: [&str; 5] = ["木", "火", "土", "金", "水"];
pub const JIAZI: [&str; 60] = [
    "甲子", "乙丑", "丙寅", "丁卯", "戊辰", "己巳", "庚午", "辛未", "壬申", "癸酉", "甲戌", "乙亥",
    "丙子", "丁丑", "戊寅", "己卯", "庚辰", "辛巳", "壬午", "癸未", "甲申", "乙酉", "丙戌", "丁亥",
    "戊子", "己丑", "庚寅", "辛卯", "壬辰", "癸巳", "甲午", "乙未", "丙申", "丁酉", "戊戌", "己亥",
    "庚子", "辛丑", "壬寅", "癸卯", "甲辰", "乙巳", "丙午", "丁未", "戊申", "己酉", "庚戌", "辛亥",
    "壬子", "癸丑", "甲寅", "乙卯", "丙辰", "丁巳", "戊午", "己未", "庚申", "辛酉", "壬戌", "癸亥",
];
const KE_KEYS: [&str; 4] = ["人元", "贵神", "将神", "地分"];

fn tbl(name: &str) -> &'static Value {
    &TABLES[name]["dict"]
}
fn f64v(v: &Value) -> f64 {
    v.as_str().and_then(|s| s.parse().ok()).or(v.as_f64()).unwrap_or(0.0)
}
pub fn sv(v: &Value) -> String {
    v.as_str().unwrap_or("").to_string()
}
fn zhi_idx(z: &str) -> usize {
    ZHI.iter().position(|x| *x == z).unwrap_or(0)
}
fn obj() -> Map<String, Value> {
    Map::new()
}

/// Db2Cdata.get_wuxing_shengke（input_y=None）：五行序号 1..5，耗+2/克-2/生-1/助0/泄+1（1 起模 5）。
fn wuxing_shengke(input_x: &str, return_type: &str) -> String {
    let idx = f64v(&tbl("基础表-五行")[input_x]["序号"]) as i64;
    let shift = match return_type {
        "耗" => 2,
        "克" => -2,
        "生" => -1,
        "助" => 0,
        "泄" => 1,
        _ => 0,
    };
    let mut t = (idx + shift) % 5;
    if t <= 0 {
        t += 5;
    }
    for w in WUXING_ORDER {
        if f64v(&tbl("基础表-五行")[w]["序号"]) as i64 == t {
            return w.to_string();
        }
    }
    String::new()
}

fn remove_value(v: &mut Vec<String>, x: &str) {
    if let Some(p) = v.iter().position(|e| e == x) {
        v.remove(p);
    }
}

/// `_paipan.Paipan`
pub struct Paipan {
    pan: Map<String, Value>,
    zhanshi_obj: Map<String, Value>,
    ke: Map<String, Value>,
}

impl Paipan {
    pub fn new() -> Self {
        let mut pan = obj();
        for (i, z) in ZHI.iter().enumerate() {
            let mut m = obj();
            m.insert("地盘".into(), json!(z));
            pan.insert((i + 1).to_string(), m.into());
        }
        let mut ke = obj();
        for k in KE_KEYS {
            let mut m = obj();
            m.insert("用神".into(), json!("  "));
            ke.insert(k.into(), m.into());
        }
        let mut zhanshi_obj = obj();
        zhanshi_obj.insert("占时".into(), Value::Object(obj()));
        zhanshi_obj.insert("月将".into(), Value::Object(obj()));
        Paipan { pan, zhanshi_obj, ke }
    }

    fn put_pan(&mut self, i: i64, key: &str, val: &str) {
        self.pan[i.to_string().as_str()].as_object_mut().unwrap().insert(key.into(), json!(val));
    }

    /// `Paipan.paipan(ganzhi, difen, yuejiang, zhanshi)` → {'占时','盘','课'}
    pub fn paipan(
        &mut self,
        ganzhi: &Value,
        difen: &str,
        yuejiang: Option<&str>,
        zhanshi: Option<&str>,
    ) -> Value {
        let yuejiang = match yuejiang {
            Some(y) => y.to_string(),
            None => {
                let yuejian = &sv(&ganzhi["月柱"])[3..6];
                let mut idx = zhi_idx(yuejian) as i64;
                if 13 - idx >= 12 {
                    idx += 12;
                }
                ZHI[(13 - idx) as usize].to_string()
            }
        };
        let zhanshi = zhanshi
            .map(String::from)
            .unwrap_or_else(|| sv(&ganzhi["时柱"])[3..6].to_string());

        let (difen, jiangshen, jiangshen_name) = self.qike_jiangshen(&yuejiang, &zhanshi, difen);
        let (guishen, guishen_name) = self.qike_guishen(&sv(&ganzhi["日柱"]), &zhanshi, &difen);
        let (renyuan, jianggan, shengan) =
            Self::qike_renyuandungan(&sv(&ganzhi["日柱"]), &difen, &jiangshen, &guishen);

        self.zhanshi_obj["占时"]
            .as_object_mut()
            .unwrap()
            .insert("干支".into(), ganzhi["文本"].clone());
        self.zhanshi_obj["月将"]
            .as_object_mut()
            .unwrap()
            .insert("干支".into(), json!(yuejiang));
        self.zhanshi_obj.insert(
            "四大空亡".into(),
            json!(Self::qike_sidakongwang(&sv(&ganzhi["日柱"]))),
        );

        self.ke["人元"].as_object_mut().unwrap().insert("干支".into(), json!(renyuan));
        self.ke["贵神"].as_object_mut().unwrap().insert(
            "干支".into(),
            json!(format!("{shengan}{guishen}（{guishen_name}）")),
        );
        self.ke["将神"].as_object_mut().unwrap().insert(
            "干支".into(),
            json!(format!("{jianggan}{jiangshen}（{jiangshen_name}）")),
        );
        self.ke["地分"].as_object_mut().unwrap().insert("干支".into(), json!(difen));

        self.qike_wuxing();
        self.qike_yinyang();
        self.qike_wangshuai();
        self.qike_yongshen();
        self.qike_nayin();

        let mut res = obj();
        res.insert("占时".into(), Value::Object(self.zhanshi_obj.clone()));
        res.insert("盘".into(), Value::Object(self.pan.clone()));
        res.insert("课".into(), Value::Object(self.ke.clone()));
        Value::Object(res)
    }

    fn qike_sidakongwang(rizhu: &str) -> String {
        let idx = f64v(&tbl("基础表-六十甲子")[rizhu]["序号"]) as i64;
        if (1..=10).contains(&idx) || (31..=40).contains(&idx) {
            "水".into()
        } else if (21..=30).contains(&idx) || (51..=60).contains(&idx) {
            "金".into()
        } else {
            "无".into()
        }
    }

    fn qike_jiangshen(&mut self, yuejiang: &str, zhanshi: &str, difen: &str) -> (String, String, String) {
        let mut idx = zhi_idx(yuejiang) as i64 - zhi_idx(zhanshi) as i64;
        if idx < 0 {
            idx += 12;
        }
        for i in 1..=12i64 {
            if i - 1 + idx >= 12 {
                idx -= 12;
            }
            let pos = (i - 1 + idx) as usize;
            self.put_pan(i, "天盘", ZHI[pos]);
            self.put_pan(i, "将神", JIANGSHEN[pos]);
        }
        let pos = zhi_idx(difen) as i64 + 1;
        (
            difen.to_string(),
            sv(&self.pan[pos.to_string().as_str()]["天盘"]),
            sv(&self.pan[pos.to_string().as_str()]["将神"]),
        )
    }

    fn qike_guishen(&mut self, rizhu: &str, zhanshi: &str, difen: &str) -> (String, String) {
        const ZHOU: [&str; 6] = ["卯", "辰", "巳", "午", "未", "申"];
        let rigan = &rizhu[..3];
        let day = ZHOU.contains(&zhanshi);
        let guiren = match rigan {
            "甲" | "戊" | "庚" => if day { "丑" } else { "未" },
            "乙" | "己" => if day { "子" } else { "申" },
            "丙" | "丁" => if day { "亥" } else { "酉" },
            "壬" | "癸" => if day { "巳" } else { "卯" },
            "辛" => if day { "午" } else { "寅" },
            _ => "丑",
        };
        let mut idx = 0i64;
        for i in 1..=12i64 {
            if sv(&self.pan[i.to_string().as_str()]["地盘"]) == guiren {
                idx = i - 1;
            }
        }
        let forward = (day && !["壬", "癸", "辛"].contains(&rigan))
            || (!day && ["壬", "癸", "辛"].contains(&rigan));
        for i in 1..=12i64 {
            if forward {
                if idx + i >= 13 {
                    idx -= 12;
                }
                self.put_pan(idx + i, "神盘", GUISHEN_DIZHI[(i - 1) as usize]);
                self.put_pan(idx + i, "贵神", GUISHEN[(i - 1) as usize]);
            } else {
                if idx - i + 2 <= 0 {
                    idx += 12;
                }
                self.put_pan(idx - i + 2, "神盘", GUISHEN_DIZHI[(i - 1) as usize]);
                self.put_pan(idx - i + 2, "贵神", GUISHEN[(i - 1) as usize]);
            }
        }
        let pos = zhi_idx(difen) as i64 + 1;
        (
            sv(&self.pan[pos.to_string().as_str()]["神盘"]),
            sv(&self.pan[pos.to_string().as_str()]["贵神"]),
        )
    }

    fn qike_renyuandungan(
        rizhu: &str,
        difen: &str,
        jiangshen: &str,
        guishen: &str,
    ) -> (String, String, String) {
        let s = match &rizhu[..3] {
            "甲" | "己" => 1,
            "乙" | "庚" => 3,
            "丙" | "辛" => 5,
            "丁" | "壬" => 7,
            "戊" | "癸" => 9,
            _ => 1,
        };
        let g = |branch: &str| -> String {
            let mut i = zhi_idx(branch) as i64 + s - 1;
            if i >= 10 {
                i -= 10;
            }
            GAN[i as usize].to_string()
        };
        (g(difen), g(jiangshen), g(guishen))
    }

    fn ke_branch(&self, key: &str) -> String {
        // Python: 贵神/将神 干支='X支（名）'→[1:2]；地分 干支=单支字 → 全串
        let gz = sv(&self.ke[key]["干支"]);
        if gz.chars().count() == 1 { gz } else { gz[3..6].to_string() }
    }

    fn qike_wuxing(&mut self) {
        for k in KE_KEYS {
            let wuxing = if k == "人元" {
                sv(&tbl("基础表-十天干")[sv(&self.ke[k]["干支"]).as_str()]["五行"])
            } else {
                sv(&tbl("基础表-十二地支")[self.ke_branch(k).as_str()]["五行"])
            };
            self.ke[k].as_object_mut().unwrap().insert("五行".into(), json!(wuxing));
        }
    }

    fn qike_yinyang(&mut self) {
        for k in KE_KEYS {
            let yy = if k == "人元" {
                sv(&tbl("基础表-十天干")[sv(&self.ke[k]["干支"]).as_str()]["阴阳"])
            } else {
                sv(&tbl("基础表-十二地支")[self.ke_branch(k).as_str()]["阴阳"])
            };
            self.ke[k].as_object_mut().unwrap().insert("阴阳".into(), json!(yy));
        }
    }

    fn qike_wangshuai(&mut self) {
        let mut count: [i64; 5] = [0; 5];
        for k in KE_KEYS {
            let w = sv(&self.ke[k]["五行"]);
            if let Some(i) = WUXING_ORDER.iter().position(|x| *x == w) {
                count[i] += 1;
            }
        }
        let wuxing: Vec<String> = WUXING_ORDER
            .iter()
            .enumerate()
            .filter(|(i, _)| count[*i] > 0)
            .map(|(_, w)| w.to_string())
            .collect();
        // Python `for i in wuxing1: … wuxing1.remove(i)` —— 活列表按索引迭代、
        // 删除后 i+1 跳过前移元素。此处封装为函数。
        fn remove_if_killed(wuxing1: &mut Vec<String>) {
            let mut i = 0usize;
            while i < wuxing1.len() {
                let e = wuxing1[i].clone();
                let killer = wuxing_shengke(&e, "克");
                if wuxing1.contains(&killer) {
                    remove_value(wuxing1, &e);
                }
                i += 1;
            }
        }
        let mut wang: Option<String> = None;
        match wuxing.len() {
            4 => {
                let mut wuxing1 = wuxing.clone();
                remove_if_killed(&mut wuxing1);
                wang = wuxing1.first().cloned();
            }
            3 => {
                let mut wuxing1 = wuxing.clone();
                remove_if_killed(&mut wuxing1);
                if wuxing1.len() > 1 {
                    for i in &wuxing1 {
                        let hao = wuxing_shengke(i, "耗");
                        if wuxing.contains(&hao) {
                            wang = Some(i.clone());
                        }
                    }
                } else {
                    wang = wuxing1.first().cloned();
                }
            }
            2 => {
                let mut cishu_flag = 0;
                let mut shengke_flag = 0;
                for (i, w) in WUXING_ORDER.iter().enumerate() {
                    if count[i] >= 3 {
                        cishu_flag += 1;
                        shengke_flag += 1;
                        wang = Some(w.to_string());
                    }
                }
                if cishu_flag == 0 {
                    let mut wuxing1 = wuxing.clone();
                    let mut i = 0usize;
                    while i < wuxing1.len() {
                        let e = wuxing1[i].clone();
                        let killer = wuxing_shengke(&e, "克");
                        if wuxing1.contains(&killer) {
                            remove_value(&mut wuxing1, &e);
                            shengke_flag += 1;
                        }
                        i += 1;
                    }
                    wang = wuxing1.first().cloned();
                }
                if shengke_flag == 0 {
                    for i in &wuxing {
                        let sheng = wuxing_shengke(i, "生");
                        if wuxing.contains(&sheng) {
                            wang = Some(i.clone());
                        }
                    }
                }
            }
            1 => wang = Some(wuxing[0].clone()),
            _ => {}
        }
        let wang = wang.unwrap_or_default();
        let xiang = wuxing_shengke(&wang, "泄");
        let xiu = wuxing_shengke(&wang, "生");
        let qiu = wuxing_shengke(&wang, "克");
        let si = wuxing_shengke(&wang, "耗");
        for k in KE_KEYS {
            let w = sv(&self.ke[k]["五行"]);
            let ws = if w == wang {
                "旺"
            } else if w == xiang {
                "相"
            } else if w == xiu {
                "休"
            } else if w == qiu {
                "囚"
            } else if w == si {
                "死"
            } else {
                ""
            };
            self.ke[k].as_object_mut().unwrap().insert("旺衰".into(), json!(ws));
        }
    }

    fn qike_yongshen(&mut self) {
        let mut tongji = 0;
        for k in KE_KEYS {
            if sv(&self.ke[k]["阴阳"]) == "阳" {
                tongji += 1;
            }
        }
        match tongji {
            0 | 2 => {
                self.ke["将神"].as_object_mut().unwrap().insert("用神".into(), json!("用"));
            }
            1 => {
                for k in KE_KEYS {
                    if sv(&self.ke[k]["阴阳"]) == "阳" {
                        self.ke[k].as_object_mut().unwrap().insert("用神".into(), json!("用"));
                    }
                }
            }
            3 => {
                for k in KE_KEYS {
                    if sv(&self.ke[k]["阴阳"]) == "阴" {
                        self.ke[k].as_object_mut().unwrap().insert("用神".into(), json!("用"));
                    }
                }
            }
            4 => {
                self.ke["贵神"].as_object_mut().unwrap().insert("用神".into(), json!("用"));
            }
            _ => {}
        }
    }

    fn qike_nayin(&mut self) {
        for k in ["贵神", "将神"] {
            let gz_full = sv(&self.ke[k]["干支"]);
            let gz = gz_full.split('（').next().unwrap_or("");
            let ny = format!("纳音{}", sv(&tbl("基础表-六十甲子")[gz]["纳音五行"]));
            self.ke[k].as_object_mut().unwrap().insert("纳音".into(), json!(ny));
        }
    }

    /// `Paipan.output()` —— rawText 逐字节
    pub fn output(&self) -> String {
        let mut s = String::new();
        s.push_str("地盘：");
        for i in 1..=12i64 {
            s.push_str(&sv(&self.pan[i.to_string().as_str()]["地盘"]));
        }
        s.push_str("
");
        s.push_str("天盘：");
        for i in 1..=12i64 {
            s.push_str(&sv(&self.pan[i.to_string().as_str()]["天盘"]));
        }
        s.push_str("
");
        s.push_str("神盘：");
        for i in 1..=12i64 {
            s.push_str(&sv(&self.pan[i.to_string().as_str()]["神盘"]));
        }
        s.push_str("
");
        s.push_str("月将：");
        s.push_str(&sv(&self.zhanshi_obj["月将"]["干支"]));
        s.push_str("
");
        s.push_str(&sv(&self.zhanshi_obj["占时"]["干支"]));
        s.push(' ');
        s.push_str("四大空亡：");
        s.push_str(&sv(&self.zhanshi_obj["四大空亡"]));
        s.push_str("
");
        let sign = |k: &str| -> char {
            if sv(&self.ke[k]["阴阳"]) == "阳" {
                '+'
            } else {
                '-'
            }
        };
        let row = |s: &mut String, k: &str, tab: &str, nayin: bool| {
            s.push_str(k);
            s.push('：');
            s.push_str(&sv(&self.ke[k]["干支"]));
            s.push_str(&sv(&self.ke[k]["用神"]));
            s.push_str(tab);
            s.push_str(&sv(&self.ke[k]["五行"]));
            s.push(sign(k));
            s.push_str(&sv(&self.ke[k]["旺衰"]));
            if nayin {
                s.push(' ');
                s.push_str(&sv(&self.ke[k]["纳音"]));
            }
            s.push_str("
");
        };
        row(&mut s, "人元", "		", false);
        row(&mut s, "贵神", "	", true);
        row(&mut s, "将神", "	", true);
        row(&mut s, "地分", "		", false);
        s
    }
}

pub mod normalize;
