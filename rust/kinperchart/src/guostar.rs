//! Python `astrostudy/guostarsect/guostarsect.py::GuoStarSect.allTerm` 逐字移植。
//!
//! provenance：
//! - `.runtime/core/<sha>/project/astropy/astrostudy/guostarsect/guostarsect.py`（allTerm 全函数）
//! - `.runtime/core/<sha>/project/astropy/astrostudy/guostarsect/guotables.py`（27 宿表/相属/六宫/命宿分类）
//! - 表数据 = StarQue Windows 原版 astrostudy 同源生成表；本文件内嵌的 JSON 与
//!   `web/src-tauri/resources/western-guostar-27-original-tables.json` 逐字节相同
//!   （sha256 `62AFA911DC3A58B7DFEF23BD6E06821AC20F7F654B5BAB6AEE590775354263CB`；仅搬运，不改一字）。
//!
//! 口径（逐条对应 Python）：
//! 1. `terms = copySu27()`：27 个宿各取模板（sign/signlon/lon/size/category/character）；
//! 2. 遍历 `objs`（tradition 时 13 项，否则 16 项），命中 chart.objects 的取 `planet.su`
//!    （= `TERM_SU27[sign]` 按 signlon 落宿，见 `chinese::su_of`），把天体 id 追加进该宿
//!    `planets`；月亮所在宿即「命宿」，并把 `SU_CATEGORY[category].birth` 追加进 `character`；
//! 3. 从命宿起按 `LIST_SU` 顺序旋转 27 项，逐位填 `relation = LIST_SU_RELATION[j]`、
//!    `sixhouse = null`；
//! 4. 五个六宫格局锚点：`idx = (count - 1) % 27`（Python 的 `s` 恒为 0）。
use serde_json::{json, Value};
use std::sync::OnceLock;

/// 原版 `guotables` 生成表（13KB；键：TERM_SU27/SU27/LIST_SU/LIST_SU_RELATION/LIST_SU_SIXHOUSE/SU_CATEGORY）。
const TABLES_JSON: &str = r#"{
  "TERM_SU27": {
    "Aries": [
      [
        "娄",
        0,
        13.333333333333334
      ],
      [
        "胃",
        13.333333333333334,
        26.666666666666668
      ],
      [
        "昴",
        26.666666666666668,
        30
      ]
    ],
    "Taurus": [
      [
        "昴",
        0,
        10
      ],
      [
        "毕",
        10,
        23.333333333333332
      ],
      [
        "觜",
        23.333333333333332,
        30
      ]
    ],
    "Gemini": [
      [
        "觜",
        0,
        6.666666666666667
      ],
      [
        "参",
        6.666666666666667,
        20
      ],
      [
        "井",
        20,
        30
      ]
    ],
    "Cancer": [
      [
        "井",
        0,
        3.3333333333333335
      ],
      [
        "鬼",
        3.3333333333333335,
        16.666666666666668
      ],
      [
        "柳",
        16.666666666666668,
        30
      ]
    ],
    "Leo": [
      [
        "星",
        0,
        13.333333333333334
      ],
      [
        "张",
        13.333333333333334,
        26.666666666666668
      ],
      [
        "翼",
        26.666666666666668,
        30
      ]
    ],
    "Virgo": [
      [
        "翼",
        0,
        10
      ],
      [
        "轸",
        10,
        23.333333333333332
      ],
      [
        "角",
        23.333333333333332,
        30
      ]
    ],
    "Libra": [
      [
        "角",
        0,
        6.666666666666667
      ],
      [
        "亢",
        6.666666666666667,
        20
      ],
      [
        "氐",
        20,
        30
      ]
    ],
    "Scorpio": [
      [
        "氐",
        0,
        3.3333333333333335
      ],
      [
        "房",
        3.3333333333333335,
        16.666666666666668
      ],
      [
        "心",
        16.666666666666668,
        30
      ]
    ],
    "Sagittarius": [
      [
        "尾",
        0,
        13.333333333333334
      ],
      [
        "箕",
        13.333333333333334,
        26.666666666666668
      ],
      [
        "斗",
        26.666666666666668,
        30
      ]
    ],
    "Capricorn": [
      [
        "斗",
        0,
        10
      ],
      [
        "女",
        10,
        23.333333333333332
      ],
      [
        "虚",
        23.333333333333332,
        30
      ]
    ],
    "Aquarius": [
      [
        "虚",
        0,
        6.666666666666667
      ],
      [
        "危",
        6.666666666666667,
        20
      ],
      [
        "室",
        20,
        30
      ]
    ],
    "Pisces": [
      [
        "室",
        0,
        3.3333333333333335
      ],
      [
        "壁",
        3.3333333333333335,
        16.666666666666668
      ],
      [
        "奎",
        16.666666666666668,
        30
      ]
    ]
  },
  "SU27": {
    "娄": {
      "sign": "Aries",
      "signlon": 0,
      "lon": 0,
      "size": 13.333333333333334,
      "category": "急速",
      "character": [
        "癖好收集，拈花惹草",
        "苑牧、聚集、聚众、狱"
      ]
    },
    "胃": {
      "sign": "Aries",
      "signlon": 13.333333333333334,
      "lon": 13.333333333333334,
      "size": 13.333333333333334,
      "category": "急速",
      "character": [
        "强硬驱策，意欲主宰",
        "五谷、仓廪、运输"
      ]
    },
    "昴": {
      "sign": "Aries",
      "signlon": 26.666666666666668,
      "lon": 26.666666666666668,
      "size": 13.333333333333334,
      "category": "刚柔",
      "character": [
        "小气胆怯、擅长辩论",
        "狱事、囚犯、白衣"
      ]
    },
    "毕": {
      "sign": "Taurus",
      "signlon": 10,
      "lon": 40,
      "size": 13.333333333333334,
      "category": "安重",
      "character": [
        "满腹理想，优柔寡断",
        "听察、谗言/良言、边兵"
      ]
    },
    "觜": {
      "sign": "Taurus",
      "signlon": 23.333333333333332,
      "lon": 53.333333333333336,
      "size": 13.333333333333334,
      "category": "和善",
      "character": [
        "巧言善辩，擅理好礼",
        "贼寇"
      ]
    },
    "参": {
      "sign": "Gemini",
      "signlon": 6.666666666666667,
      "lon": 66.66666666666667,
      "size": 13.333333333333334,
      "category": "毒害",
      "character": [
        "冒险改革、明亮花心",
        "度量衡"
      ]
    },
    "井": {
      "sign": "Gemini",
      "signlon": 20,
      "lon": 80,
      "size": 13.333333333333334,
      "category": "轻燥",
      "character": [
        "双面不定，柔和擅行",
        "水、池、渠"
      ]
    },
    "鬼": {
      "sign": "Cancer",
      "signlon": 3.3333333333333335,
      "lon": 93.33333333333333,
      "size": 13.333333333333334,
      "category": "急速",
      "character": [
        "人情世故、沟通健谈",
        "尸、鬼"
      ]
    },
    "柳": {
      "sign": "Cancer",
      "signlon": 16.666666666666668,
      "lon": 106.66666666666667,
      "size": 13.333333333333334,
      "category": "毒害",
      "character": [
        "善恶分明，倔强激烈",
        "草木、木工、厨、食、味"
      ]
    },
    "星": {
      "sign": "Leo",
      "signlon": 0,
      "lon": 120,
      "size": 13.333333333333334,
      "category": "猛恶",
      "character": [
        "较真古怪，责任刻板",
        "衣裳"
      ]
    },
    "张": {
      "sign": "Leo",
      "signlon": 13.333333333333334,
      "lon": 133.33333333333334,
      "size": 13.333333333333334,
      "category": "猛恶",
      "character": [
        "傲慢讨好，擅势利用",
        "酒食、赏赐"
      ]
    },
    "翼": {
      "sign": "Leo",
      "signlon": 26.666666666666668,
      "lon": 146.66666666666666,
      "size": 13.333333333333334,
      "category": "安重",
      "character": [
        "计划持重、不喜纷争",
        "音律、礼乐"
      ]
    },
    "轸": {
      "sign": "Virgo",
      "signlon": 10,
      "lon": 160,
      "size": 13.333333333333334,
      "category": "急速",
      "character": [
        "思维敏迅，内敛善妒",
        "风、车骑"
      ]
    },
    "角": {
      "sign": "Virgo",
      "signlon": 23.333333333333332,
      "lon": 173.33333333333334,
      "size": 13.333333333333334,
      "category": "和善",
      "character": [
        "思纯情浮，阴弱聪策",
        "天门"
      ]
    },
    "亢": {
      "sign": "Libra",
      "signlon": 6.666666666666667,
      "lon": 186.66666666666666,
      "size": 13.333333333333334,
      "category": "轻燥",
      "character": [
        "骄傲虚荣，自尊反叛",
        "三公、丞相、布政、享祠"
      ]
    },
    "氐": {
      "sign": "Libra",
      "signlon": 20,
      "lon": 200,
      "size": 13.333333333333334,
      "category": "刚柔",
      "character": [
        "不拘好闲，爽直轻松",
        "行宫、后宫、疫病、徭役"
      ]
    },
    "房": {
      "sign": "Scorpio",
      "signlon": 3.3333333333333335,
      "lon": 213.33333333333334,
      "size": 13.333333333333334,
      "category": "和善",
      "character": [
        "开朗任性、自我拒外",
        "天子明堂、车架"
      ]
    },
    "心": {
      "sign": "Scorpio",
      "signlon": 16.666666666666668,
      "lon": 226.66666666666666,
      "size": 13.333333333333334,
      "category": "毒害",
      "character": [
        "难以捉摸，擅弄心理",
        "中枢、天子、宰相"
      ]
    },
    "尾": {
      "sign": "Sagittarius",
      "signlon": 0,
      "lon": 240,
      "size": 13.333333333333334,
      "category": "毒害",
      "character": [
        "顽固报复，偏激好斗",
        "后宫、皇后、内室、边臣"
      ]
    },
    "箕": {
      "sign": "Sagittarius",
      "signlon": 13.333333333333334,
      "lon": 253.33333333333334,
      "size": 13.333333333333334,
      "category": "猛恶",
      "character": [
        "粗暴直爽、心急独行",
        "嫔妃、大风、蛮夷"
      ]
    },
    "斗": {
      "sign": "Sagittarius",
      "signlon": 26.666666666666668,
      "lon": 266.6666666666667,
      "size": 13.333333333333334,
      "category": "安重",
      "character": [
        "争强好胜，力趋人上",
        "兵、（天子）寿命"
      ]
    },
    "女": {
      "sign": "Capricorn",
      "signlon": 10,
      "lon": 280,
      "size": 13.333333333333334,
      "category": "轻燥",
      "character": [
        "擅技冷情，自私漠然",
        "嫁娶、女工、布帛"
      ]
    },
    "虚": {
      "sign": "Capricorn",
      "signlon": 23.333333333333332,
      "lon": 293.3333333333333,
      "size": 13.333333333333334,
      "category": "轻燥",
      "character": [
        "阴沉神秘，宗密祝祷",
        "庙堂、祭祀、坟冢"
      ]
    },
    "危": {
      "sign": "Aquarius",
      "signlon": 6.666666666666667,
      "lon": 306.6666666666667,
      "size": 13.333333333333334,
      "category": "轻燥",
      "character": [
        "多情飘忽，小聪大失",
        "市场、架构、盖屋、亦主坟祀"
      ]
    },
    "室": {
      "sign": "Aquarius",
      "signlon": 20,
      "lon": 320,
      "size": 13.333333333333334,
      "category": "猛恶",
      "character": [
        "刚猛无畏、野心机权",
        "军粮"
      ]
    },
    "壁": {
      "sign": "Pisces",
      "signlon": 3.3333333333333335,
      "lon": 333.3333333333333,
      "size": 13.333333333333334,
      "category": "安重",
      "character": [
        "慎密悭涩，内向冷静",
        "文章、图书"
      ]
    },
    "奎": {
      "sign": "Pisces",
      "signlon": 16.666666666666668,
      "lon": 346.6666666666667,
      "size": 13.333333333333334,
      "category": "和善",
      "character": [
        "高傲洁癖、眼高挑剔",
        "军库、将军"
      ]
    }
  },
  "LIST_SU": [
    "娄",
    "胃",
    "昴",
    "毕",
    "觜",
    "参",
    "井",
    "鬼",
    "柳",
    "星",
    "张",
    "翼",
    "轸",
    "角",
    "亢",
    "氐",
    "房",
    "心",
    "尾",
    "箕",
    "斗",
    "女",
    "虚",
    "危",
    "室",
    "壁",
    "奎"
  ],
  "LIST_SU_RELATION": [
    "命",
    "荣",
    "衰",
    "安",
    "危",
    "成",
    "坏",
    "友",
    "亲",
    "业",
    "荣",
    "衰",
    "安",
    "危",
    "成",
    "坏",
    "友",
    "亲",
    "胎",
    "荣",
    "衰",
    "安",
    "危",
    "成",
    "坏",
    "友",
    "亲"
  ],
  "LIST_SU_SIXHOUSE": [
    {
      "id": "意",
      "count": 4
    },
    {
      "id": "事",
      "count": 10
    },
    {
      "id": "克",
      "count": 13
    },
    {
      "id": "聚",
      "count": 16
    },
    {
      "id": "同",
      "count": 20
    }
  ],
  "SU_CATEGORY": {
    "安重": {
      "su": [
        "毕",
        "翼",
        "斗",
        "壁"
      ],
      "duty": "宜修殿宇园林、贮纳仓库、结交朋友婚姻、造家具、设学供养入道场及安稳、随师长入坛受灌顶法、造久长之事。唯不宜远行索债、无保进路造酒、剃头剪甲博戏",
      "birth": "法合安重威肃正福德、有大名闻。"
    },
    "和善": {
      "su": [
        "觜",
        "角",
        "房",
        "奎"
      ],
      "duty": "宜入道场问学技艺、真言结斋戒、立道场受灌顶、造功德设音乐、及吉祥事喜庆、求婚举放、对君王参将相、冠带出行、服药合和。",
      "birth": "法合柔软温良。聪明而爱典教。"
    },
    "毒害": {
      "su": [
        "参",
        "柳",
        "心",
        "尾"
      ],
      "duty": "宜围城破营、设兵掠贼、交阵破敌、劫盗攎蒱射猎。",
      "birth": "法合碜毒刚猛恶性。"
    },
    "急速": {
      "su": [
        "鬼",
        "轸",
        "胃",
        "娄"
      ],
      "duty": "宜放债贷钱、买卖交关、进路出行、调六畜乘习鹰鹞、设斋行道入学受业、服药入道场受灌顶市买。",
      "birth": "法合刚猛而捷疾有筋力。"
    },
    "猛恶": {
      "su": [
        "星",
        "张",
        "箕",
        "室"
      ],
      "duty": "宜守路设险劫掠相攻、攎蒱博戏造兵器谋断决囚徒、放药行酪射猎、祭天祀神承兵威并吉。",
      "birth": "法合凶害猛杀。宜舍身出家作沙门。"
    },
    "轻燥": {
      "su": [
        "井",
        "亢",
        "女",
        "虚",
        "危"
      ],
      "duty": "宜学乘象马骄射驰走、浮江泛舟、奉使绝域和国入蕃、又劝行礼乐兰阅兵马、种莳造酒合和药。",
      "birth": "法合浇薄不然则质直平稳。"
    },
    "刚柔": {
      "su": [
        "昴",
        "氐"
      ],
      "duty": "宜锻炼炉治修五行家具、及造瓦买卖之事、又宜设斋送葬钻、炼酥乳计算畜生入宅王者作盟会。",
      "birth": "法合为性、宽柔而猛、君子之人流也。"
    }
  },
  "_source": "Windows astrostudy/guostarsect/guotables.py"
}"#;

fn tables() -> &'static Value {
    static TABLES: OnceLock<Value> = OnceLock::new();
    TABLES.get_or_init(|| serde_json::from_str(TABLES_JSON).expect("guostar 原版表数据是固定 JSON"))
}

const NONTRADITIONAL: [&str; 16] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
    "North Node", "South Node", "Syzygy", "Pars Fortuna", "Dark Moon", "Purple Clouds",
];
const TRADITIONAL: [&str; 13] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "North Node", "South Node",
    "Syzygy", "Pars Fortuna", "Dark Moon", "Purple Clouds",
];

/// `GuoStarSect.allTerm`：返回旋转后的 27 宿数组（`webchartsrv.py:332-334` 包成
/// `{"houses": [...]}` 由 `PerChart::guo_star_sect()` 负责）。
pub(super) fn all_term(chart: &Value, tradition: bool) -> Result<Value, String> {
    let objects = chart["chart"]["objects"]
        .as_array()
        .ok_or_else(|| "guostar: 星盘缺少 objects".to_string())?;
    let t = tables();
    let list = t["LIST_SU"]
        .as_array()
        .ok_or_else(|| "guostar: LIST_SU 缺失".to_string())?;
    if list.len() != 27 {
        return Err("guostar: LIST_SU 不是 27 宿".into());
    }
    let mut terms: Vec<(String, Value)> = Vec::new();
    for su in list {
        let id = su.as_str().ok_or_else(|| "guostar: 宿名损坏".to_string())?;
        let mut term = t["SU27"][id].clone();
        if !term.is_object() {
            return Err(format!("guostar: SU27[{id}] 缺失"));
        }
        term["id"] = json!(id);
        term["planets"] = json!([]);
        terms.push((id.to_string(), term));
    }
    let roster: &[&str] = if tradition { &TRADITIONAL } else { &NONTRADITIONAL };
    let mut life_su: Option<String> = None;
    for id in roster {
        let Some(point) = objects.iter().find(|item| item["id"] == *id) else {
            continue;
        };
        let (Some(lon), Some(sign)) = (point["lon"].as_f64(), point["sign"].as_str()) else {
            continue;
        };
        let Some(su) = crate::chinese::su_of(sign, lon % 30.0) else {
            continue;
        };
        let Some((_, term)) = terms.iter_mut().find(|(name, _)| name == su) else {
            continue;
        };
        if let Some(planets) = term["planets"].as_array_mut() {
            planets.push(json!(id));
        }
        if *id == "Moon" {
            life_su = Some(su.to_string());
            let category = term["category"].as_str().unwrap_or("").to_string();
            let birth = t["SU_CATEGORY"][category.as_str()]["birth"].clone();
            if !birth.is_null() {
                if let Some(characters) = term["character"].as_array_mut() {
                    characters.push(birth);
                }
            }
        }
    }
    let Some(life) = life_su else {
        return Err("guostar: 缺少真实月亮黄经/命宿，拒绝构造二十七宿".into());
    };
    let first = list
        .iter()
        .position(|su| su.as_str() == Some(life.as_str()))
        .ok_or_else(|| "guostar: 命宿不在原版宿名单".to_string())?;
    let relations = t["LIST_SU_RELATION"]
        .as_array()
        .ok_or_else(|| "guostar: LIST_SU_RELATION 缺失".to_string())?;
    let sixhouse = t["LIST_SU_SIXHOUSE"]
        .as_array()
        .ok_or_else(|| "guostar: LIST_SU_SIXHOUSE 缺失".to_string())?;
    let mut arranged: Vec<Value> = Vec::new();
    for j in 0..27 {
        let name = list[(first + j) % 27]
            .as_str()
            .ok_or_else(|| "guostar: 宿名损坏".to_string())?;
        let index = terms
            .iter()
            .position(|(key, _)| key == name)
            .ok_or_else(|| format!("guostar: 缺宿位 {name}"))?;
        let (_, mut item) = terms.remove(index);
        item["relation"] = relations.get(j).cloned().unwrap_or(Value::Null);
        item["sixhouse"] = Value::Null;
        arranged.push(item);
    }
    // Python `for obj in LIST_SU_SIXHOUSE: idx = (s + obj['count'] - 1) % sulen`（s 恒 0）。
    for group in sixhouse {
        let count = group["count"]
            .as_u64()
            .ok_or_else(|| "guostar: 六宫计数无效".to_string())?;
        let idx = ((count + 26) % 27) as usize;
        arranged[idx]["sixhouse"] = group["id"].clone();
    }
    Ok(Value::Array(arranged))
}