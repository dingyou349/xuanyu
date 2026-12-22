//! Chart calculation and technique discovery tools backed by `xuanyu-service` & `xuanyu-contract`.

use serde_json::{json, Map, Value};
use xuanyu_contract::{DVal, FType, Field};

use crate::compact::{shape_chart_result, DetailMode};

pub fn definitions() -> Vec<Value> {
    vec![
        json!({
            "name": "chart_list_techniques",
            "description": "列出玄语支持的全部 40 种核心排盘技法（八字/紫微/占星/奇门/太乙/金口诀/大六壬/印占/七政/合盘/推运/神数等）及其专属 options 参数说明，以及常用扩展原生预测端点（六爻/塔罗/玄空风水/占星地图/四柱反推等）。可传 kind 查询单个技法的完整参数定义。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "kind": {
                        "type": "string",
                        "description": "可选：只查看指定技法 kind 的详细参数定义（如 bazi / ziwei / qimen / synastry / solarreturn）"
                    }
                },
                "additionalProperties": false
            }
        }),
        json!({
            "name": "chart_calculate",
            "description": "离线高精度排盘计算（与玄语桌面端完全一致的 Rust + Swiss Ephemeris 内核）。支持全部 40 种核心技法：bazi（四柱八字）、ziwei（紫微斗数）、astrology（西方占星）、qimen（奇门遁甲）、taiyi（太乙神数）、jinkou（金口诀）、liureng-gods（大六壬）、india（印度吠陀占星）、qizhengkin（七政四余）、synastry（比较盘）、composite（组合盘）、solarreturn（太阳返照）、lunarreturn（月亮返照）、profection（年限法）、solararc（太阳弧）、planetaryarc（行星弧）、secondary（次限推运）、zodiacalrelease（黄道释放）、harmonic（调波盘）、draconic（龙盘）、relocation（重置盘）、germany（汉堡中点）、analysis（星盘格局分析）、chart3d（3D星盘）、shaozi/tieban/fendjing/beiji/nanji/xianqin/jingjue/taixuan/shenyishu/wangji/chunzi/wuzhao/geomancy/lingqijing、nongli、calendar。",
            "inputSchema": {
                "type": "object",
                "required": ["kind", "date"],
                "properties": {
                    "kind": {
                        "type": "string",
                        "description": "技法标识，如 bazi, ziwei, astrology, qimen, taiyi, jinkou, liureng-gods, india, qizhengkin, synastry, composite, solarreturn 等（支持常见别名：qizheng -> qizhengkin, liuren/liureng -> liureng-gods）"
                    },
                    "date": {
                        "type": "string",
                        "description": "公历日期，格式 YYYY-MM-DD（公元前可用负年份如 -0500-01-01）"
                    },
                    "time": {
                        "type": "string",
                        "description": "当地时间，格式 HH:MM:SS（支持 HH:MM 自动补秒；省略时默认 12:00:00）"
                    },
                    "zone": {
                        "type": "string",
                        "description": "时区偏移，格式 ±HH:MM（省略默认 +08:00）"
                    },
                    "latitude": {
                        "type": "number",
                        "description": "地理纬度，北纬正南纬负（省略默认 39.9042 北京）"
                    },
                    "longitude": {
                        "type": "number",
                        "description": "地理经度，东经正西经负（省略默认 116.4074 北京）"
                    },
                    "gender": {
                        "type": "string",
                        "enum": ["male", "female", "男", "女"],
                        "description": "性别（省略默认 male）"
                    },
                    "hsys": {
                        "type": "integer",
                        "description": "宫位制索引（默认 0=Placidus，1=Koch，4=Equal，5=Whole Sign 等）"
                    },
                    "zodiacal": {
                        "type": "integer",
                        "enum": [0, 1],
                        "description": "黄道制：0=回归黄道（默认），1=恒星黄道"
                    },
                    "name": {
                        "type": "string",
                        "description": "命主或占事名称（可选）"
                    },
                    "options": {
                        "type": "object",
                        "description": "该技法专属选项对象（可先用 chart_list_techniques(kind=...) 查询允许的键；如 synastry 需传第二人信息，solarreturn 需传 targetDate/targetTime）"
                    },
                    "detail": {
                        "type": "string",
                        "enum": ["compact", "full"],
                        "description": "输出粒度：compact（默认，适合 AI 阅读的核心结构）或 full（完整原始字段，最大 96KB）"
                    }
                },
                "additionalProperties": false
            }
        }),
        json!({
            "name": "chart_calculate_batch",
            "description": "对同一生辰一次并行计算 2～4 种关联排盘技法（如同时排 bazi + ziwei + astrology 东西方合参），避免多轮工具往返。",
            "inputSchema": {
                "type": "object",
                "required": ["kinds", "date"],
                "properties": {
                    "kinds": {
                        "type": "array",
                        "minItems": 1,
                        "maxItems": 4,
                        "items": { "type": "string" },
                        "description": "要并行计算的技法数组，最多 4 项（如 [\"bazi\", \"ziwei\", \"astrology\"]）"
                    },
                    "date": { "type": "string", "description": "公历日期 YYYY-MM-DD" },
                    "time": { "type": "string", "description": "当地时间 HH:MM:SS（默认 12:00:00）" },
                    "zone": { "type": "string", "description": "时区偏移 ±HH:MM（默认 +08:00）" },
                    "latitude": { "type": "number", "description": "纬度（默认 39.9042）" },
                    "longitude": { "type": "number", "description": "经度（默认 116.4074）" },
                    "gender": { "type": "string", "enum": ["male", "female", "男", "女"], "description": "性别（默认 male）" },
                    "hsys": { "type": "integer", "description": "宫位制（默认 0）" },
                    "zodiacal": { "type": "integer", "enum": [0, 1], "description": "黄道制（默认 0）" },
                    "name": { "type": "string", "description": "命主名称（可选）" },
                    "options_by_kind": { "type": "object", "description": "可选：按 kind 分组的专属选项对象" }
                },
                "additionalProperties": false
            }
        }),
        json!({
            "name": "chart_predict_native",
            "description": "调用玄语扩展原生预测与术数端点，用于主契约之外的专项技法：如 liuyao/pan（六爻排盘）、liuren/full（大六壬完整三传四课）、fengshui/xuankong（玄空飞星）、fengshui/three-original-native（三元风水）、qizheng/moira（七政莫伊拉）、tarot/draw 等塔罗端点、location/acg（占星地图）、jieqi/24-real-swiss（二十四节气）、jieqi/season-real-swiss（分至节气盘）、reference/java/common/inversebazi（八字反推公历日期）、reference/python/cetian/pan（策天飞星）、reference/python/electionscan/scan（天星择日扫描）。",
            "inputSchema": {
                "type": "object",
                "required": ["endpoint"],
                "properties": {
                    "endpoint": {
                        "type": "string",
                        "description": "端点名称，如 liuyao/pan, liuren/full, fengshui/xuankong, location/acg, reference/java/common/inversebazi, reference/python/cetian/pan"
                    },
                    "params": {
                        "type": "object",
                        "description": "传给该端点的参数对象"
                    },
                    "detail": {
                        "type": "string",
                        "enum": ["compact", "full"],
                        "description": "输出粒度：compact（默认）或 full"
                    }
                },
                "additionalProperties": false
            }
        }),
    ]
}

pub fn normalize_kind(raw: &str) -> &str {
    match raw.trim() {
        "qizheng" => "qizhengkin",
        "liuren" | "liureng" => "liureng-gods",
        "dunjia" => "qimen",
        other => other,
    }
}

pub fn normalize_date(raw: &str) -> String {
    raw.trim().replace('/', "-")
}

pub fn normalize_time(raw: Option<&str>) -> String {
    let Some(s) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return "12:00:00".to_owned();
    };
    let parts: Vec<&str> = s.split(':').collect();
    match parts.len() {
        2 => format!(
            "{:02}:{:02}:00",
            parts[0].parse::<u32>().unwrap_or(12),
            parts[1].parse::<u32>().unwrap_or(0)
        ),
        3 => format!(
            "{:02}:{:02}:{:02}",
            parts[0].parse::<u32>().unwrap_or(12),
            parts[1].parse::<u32>().unwrap_or(0),
            parts[2].parse::<u32>().unwrap_or(0)
        ),
        _ => s.to_owned(),
    }
}

pub fn normalize_zone(raw: Option<&str>) -> String {
    let Some(s) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return "+08:00".to_owned();
    };
    if s.eq_ignore_ascii_case("utc") || s.eq_ignore_ascii_case("z") {
        return "+00:00".to_owned();
    }
    s.to_owned()
}

pub fn normalize_gender(raw: Option<&str>) -> &'static str {
    match raw.map(str::trim).map(str::to_ascii_lowercase).as_deref() {
        Some("female" | "f" | "女" | "坤" | "阴女" | "阳女") => "female",
        _ => "male",
    }
}

fn describe_ftype(ft: FType) -> &'static str {
    match ft {
        FType::Integer => "integer",
        FType::Number => "number",
        FType::Text => "string",
        FType::Date | FType::ReferenceDate => "date(YYYY-MM-DD)",
        FType::Time => "time(HH:MM:SS)",
        FType::Zone => "zone(±HH:MM)",
        FType::Boolean => "boolean",
        FType::Select => "enum",
        FType::IntegerArray => "integer[]",
        FType::CastSeed => "seed(int|string)",
        FType::SiderealAyanamsa => "ayanamsa(int|string)",
        FType::JsonTable => "json(object|array)",
    }
}

fn describe_field(field: &Field) -> Value {
    let mut obj = Map::new();
    obj.insert("key".into(), json!(field.key));
    obj.insert("type".into(), json!(describe_ftype(field.ftype)));
    obj.insert("required".into(), json!(field.required));
    if let Some(d) = field.default {
        let dv = match d {
            DVal::Str(s) => json!(s),
            DVal::Int(i) => json!(i),
            DVal::Bool(b) => json!(b),
        };
        obj.insert("default".into(), dv);
    }
    if let Some(min) = field.min {
        obj.insert("min".into(), json!(min));
    }
    if let Some(max) = field.max {
        obj.insert("max".into(), json!(max));
    }
    if let Some(choices) = field.choices {
        obj.insert("choices".into(), json!(choices));
    }
    Value::Object(obj)
}

fn kind_zh_label(kind: &str) -> &'static str {
    match kind {
        "bazi" => "四柱八字",
        "ziwei" => "紫微斗数",
        "astrology" => "西方占星本命盘",
        "qimen" => "奇门遁甲",
        "taiyi" => "太乙神数",
        "jinkou" => "金口诀",
        "liureng-gods" => "大六壬神煞式盘",
        "india" => "印度吠陀占星",
        "qizhengkin" => "七政四余（古法星盘）",
        "synastry" => "双人比较盘（合盘）",
        "composite" => "双人组合盘（合盘）",
        "solarreturn" => "太阳返照年盘",
        "lunarreturn" => "月亮返照月盘",
        "profection" => "小限年限法",
        "solararc" => "太阳弧推运",
        "planetaryarc" => "行星弧推运",
        "secondary" => "次限法推运",
        "zodiacalrelease" => "黄道释放（ZR）",
        "harmonic" => "调波盘",
        "draconic" => "龙盘",
        "relocation" => "重置盘",
        "germany" => "汉堡中点盘",
        "analysis" => "星盘格局分析",
        "chart3d" => "3D 星盘坐标",
        "nongli" => "单日农历四柱",
        "calendar" => "整月历法",
        "shaozi" => "邵子神数",
        "tieban" => "铁板神数",
        "fendjing" => "河洛理数/分经",
        "beiji" => "北极紫微数",
        "nanji" => "南极神数",
        "xianqin" => "演禽神数",
        "jingjue" => "京氏易传/精诀",
        "taixuan" => "太玄数",
        "shenyishu" => "神易数",
        "wangji" => "皇极经世",
        "chunzi" => "纯子易数",
        "wuzhao" => "五兆卜法",
        "geomancy" => "地占术（Geomancy）",
        "lingqijing" => "灵棋经",
        _ => "专业排盘技法",
    }
}

pub fn techniques_summary_value() -> Value {
    let core: Vec<Value> = xuanyu_contract::catalog()
        .iter()
        .filter(|m| xuanyu_contract::has_legacy(m.kind))
        .map(|m| {
            let option_keys: Vec<&str> = m.fields.iter().map(|f| f.key).collect();
            json!({
                "kind": m.kind,
                "label": kind_zh_label(m.kind),
                "optionKeys": option_keys
            })
        })
        .collect();

    json!({
        "coreCount": core.len(),
        "coreTechniques": core,
        "nativePredictEndpoints": [
            { "endpoint": "liuyao/pan", "label": "六爻排盘", "params": "yaos(6位数组), moving(动爻下标数组), dayGan" },
            { "endpoint": "liuren/full", "label": "大六壬完整四课三传", "params": "dayGan, dayZhi, yueJiang, shiZhi, isDiurnal" },
            { "endpoint": "fengshui/xuankong", "label": "玄空飞星", "params": "yun(1..9), zuoShan, xiangShan" },
            { "endpoint": "fengshui/three-original-native", "label": "三元风水", "params": "year, mountain 等" },
            { "endpoint": "qizheng/moira", "label": "七政四余 Moira 分析", "params": "chartObj, params" },
            { "endpoint": "jieqi/24-real-swiss", "label": "全年24节气精算", "params": "year, zone, lat, lon" },
            { "endpoint": "jieqi/season-real-swiss", "label": "分至节气盘", "params": "year, jieqi, zone, lat, lon" },
            { "endpoint": "location/acg", "label": "占星地图（ACG）", "params": "date, time, zone, lat, lon" },
            { "endpoint": "reference/java/common/inversebazi", "label": "八字四柱反推公历", "params": "year/month/day/hour 干支" },
            { "endpoint": "reference/python/cetian/pan", "label": "策天飞星", "params": "date, time, zone, lat, lon" },
            { "endpoint": "reference/python/electionscan/scan", "label": "天星择日扫描", "params": "时间区间与条件" }
        ]
    })
}

pub fn list_techniques(args: &Value) -> Result<Value, String> {
    if let Some(raw_kind) = args.get("kind").and_then(Value::as_str).map(str::trim).filter(|s| !s.is_empty()) {
        let kind = normalize_kind(raw_kind);
        let Some(module) = xuanyu_contract::find_module(kind) else {
            return Err(format!(
                "未找到技法 `{raw_kind}`。可省略 kind 调用 chart_list_techniques 查看全部 40 种核心技法。"
            ));
        };
        let fields: Vec<Value> = module.fields.iter().map(describe_field).collect();
        return Ok(json!({
            "kind": module.kind,
            "label": kind_zh_label(module.kind),
            "supported": xuanyu_contract::has_legacy(module.kind),
            "baseParams": {
                "date": "YYYY-MM-DD (必填)",
                "time": "HH:MM:SS (默认 12:00:00)",
                "zone": "±HH:MM (默认 +08:00)",
                "latitude": "number -90..90 (默认 39.9042)",
                "longitude": "number -180..180 (默认 116.4074)",
                "gender": "male | female (默认 male)",
                "hsys": "integer 0..12 (india 0..24, 默认 0)",
                "zodiacal": "0=回归 | 1=恒星 (默认 0)"
            },
            "optionsSchema": fields
        }));
    }
    Ok(techniques_summary_value())
}

pub fn build_contract_request(args: &Value) -> Result<(String, Value), String> {
    let raw_kind = args
        .get("kind")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or("缺少必填参数 `kind`（如 bazi / ziwei / astrology / qimen）")?;
    let kind = normalize_kind(raw_kind).to_owned();
    let Some(module) = xuanyu_contract::find_module(&kind) else {
        return Err(format!(
            "不支持的主排盘技法 `{raw_kind}`。请先调用 `chart_list_techniques` 查看支持的 40 种 kind，或用 `chart_predict_native` 调用扩展端点（如 liuyao/pan, fengshui/xuankong）。"
        ));
    };

    let raw_date = args
        .get("date")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or("缺少必填参数 `date`（公历日期，格式 YYYY-MM-DD）")?;
    let date = normalize_date(raw_date);
    let time = normalize_time(args.get("time").and_then(Value::as_str));
    let zone = normalize_zone(args.get("zone").and_then(Value::as_str));
    let latitude = args
        .get("latitude")
        .and_then(Value::as_f64)
        .unwrap_or(39.9042);
    let longitude = args
        .get("longitude")
        .and_then(Value::as_f64)
        .unwrap_or(116.4074);
    let gender = normalize_gender(args.get("gender").and_then(Value::as_str));
    let hsys = args.get("hsys").and_then(Value::as_i64).unwrap_or(0);
    let zodiacal = args.get("zodiacal").and_then(Value::as_i64).unwrap_or(0);
    let name = args
        .get("name")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_owned();

    let mut params = Map::new();
    params.insert("date".into(), json!(date));
    params.insert("time".into(), json!(time));
    params.insert("zone".into(), json!(zone));
    params.insert("latitude".into(), json!(latitude));
    params.insert("longitude".into(), json!(longitude));
    params.insert("gender".into(), json!(gender));
    params.insert("hsys".into(), json!(hsys));
    params.insert("zodiacal".into(), json!(zodiacal));

    if let Some(opts) = args.get("options") {
        if !opts.is_null() {
            if !opts.is_object() {
                return Err("`options` 必须是 JSON 对象".to_owned());
            }
            params.insert("options".into(), opts.clone());
        }
    }

    let request = json!({
        "kind": module.kind,
        "name": name,
        "params": Value::Object(params)
    });
    Ok((kind, request))
}

pub async fn calculate(args: &Value) -> Result<Value, String> {
    let (kind, request) = build_contract_request(args)?;
    let detail = DetailMode::from_arg(args.get("detail").and_then(Value::as_str));

    let kind_for_err = kind.clone();
    let (status, body) = tokio::task::spawn_blocking(move || xuanyu_service::calculate(&request))
        .await
        .map_err(|e| format!("排盘计算任务异常中断: {e}"))?;

    if status != 200 {
        let msg = body
            .get("message")
            .and_then(Value::as_str)
            .unwrap_or("参数校验未通过或计算失败");
        let allowed_opts: Vec<&str> = xuanyu_contract::find_module(&kind_for_err)
            .map(|m| m.fields.iter().map(|f| f.key).collect())
            .unwrap_or_default();
        return Err(format!(
            "排盘失败（HTTP {status}，kind={kind_for_err}）：{msg}。该技法允许的 options 键：{allowed_opts:?}；如需详情可调用 chart_list_techniques(kind=\"{kind_for_err}\")。"
        ));
    }

    let raw_result = body.get("result").cloned().unwrap_or(Value::Null);
    let shaped = shape_chart_result(&kind, raw_result, detail);

    Ok(json!({
        "kind": body.get("kind").cloned().unwrap_or_else(|| json!(kind)),
        "label": kind_zh_label(&kind),
        "name": body.get("name").cloned().unwrap_or_else(|| json!("")),
        "params": body.get("params").cloned().unwrap_or(Value::Null),
        "calculatedAt": body.get("calculatedAt").cloned().unwrap_or(Value::Null),
        "detail": if detail == DetailMode::Full { "full" } else { "compact" },
        "result": shaped
    }))
}

pub async fn predict_native(args: &Value) -> Result<Value, String> {
    let endpoint = args
        .get("endpoint")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or("缺少必填参数 `endpoint`")?
        .to_owned();
    let params = args.get("params").cloned().unwrap_or_else(|| json!({}));
    if !params.is_object() {
        return Err("`params` 必须是 JSON 对象".to_owned());
    }
    let detail = DetailMode::from_arg(args.get("detail").and_then(Value::as_str));
    let req = json!({
        "endpoint": endpoint,
        "params": params
    });

    let ep_copy = endpoint.clone();
    let (status, body) = tokio::task::spawn_blocking(move || {
        xuanyu_contract::predictive_rpc::calculate(
            &req,
            xuanyu_contract::local_today_pub,
            || chrono::Utc::now().naive_utc(),
        )
    })
    .await
    .map_err(|e| format!("预测端点执行异常: {e}"))?;

    if status != 200 {
        let msg = body
            .get("message")
            .or_else(|| body.get("Result"))
            .and_then(Value::as_str)
            .unwrap_or("端点调用失败");
        return Err(format!("扩展端点 `{ep_copy}` 失败（HTTP {status}）：{msg}"));
    }

    let shaped = shape_chart_result(&ep_copy, body, detail);
    Ok(json!({
        "endpoint": ep_copy,
        "detail": if detail == DetailMode::Full { "full" } else { "compact" },
        "response": shaped
    }))
}

pub async fn calculate_batch(args: &Value) -> Result<Value, String> {
    let kinds: Vec<String> = args
        .get("kinds")
        .and_then(Value::as_array)
        .ok_or("缺少必填数组参数 `kinds`（例如 [\"bazi\", \"ziwei\", \"astrology\"]）")?
        .iter()
        .filter_map(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
        .collect();
    if kinds.is_empty() || kinds.len() > 4 {
        return Err("`kinds` 需包含 1～4 个有效技法名称".to_owned());
    }

    let options_by_kind = args.get("options_by_kind").and_then(Value::as_object);
    let mut results = Map::new();
    let per_chart_budget = (crate::compact::DEFAULT_COMPACT_MAX_BYTES * 2 / kinds.len()).max(8192);

    for raw_kind in kinds {
        let mut single = Map::new();
        single.insert("kind".into(), json!(raw_kind));
        for key in [
            "date", "time", "zone", "latitude", "longitude", "gender", "hsys", "zodiacal", "name",
        ] {
            if let Some(v) = args.get(key) {
                single.insert(key.into(), v.clone());
            }
        }
        single.insert("detail".into(), json!("compact"));
        if let Some(opts) = options_by_kind
            .and_then(|m| m.get(&raw_kind).or_else(|| m.get(normalize_kind(&raw_kind))))
        {
            single.insert("options".into(), opts.clone());
        }
        match calculate(&Value::Object(single)).await {
            Ok(val) => {
                let bounded = crate::compact::enforce_byte_budget(val, per_chart_budget);
                results.insert(raw_kind, bounded);
            }
            Err(err) => {
                results.insert(raw_kind, json!({ "error": err }));
            }
        }
    }

    Ok(json!({
        "batchCount": results.len(),
        "charts": Value::Object(results)
    }))
}
