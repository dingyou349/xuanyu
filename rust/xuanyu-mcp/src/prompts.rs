//! Reusable MCP Prompts for classic metaphysics & astrology workflows.

use serde_json::{json, Value};

pub fn list_prompts() -> Value {
    json!([
        {
            "name": "bazi_reading",
            "description": "四柱八字专业详批（严格先调 chart_calculate(kind=\"bazi\") 获取真实四柱与大运，再结合古籍典籍印证）",
            "arguments": [
                { "name": "birth_info", "description": "出生公历日期时间、出生地点与性别", "required": true },
                { "name": "focus", "description": "重点关注方向（如事业、感情、流年、健康）", "required": false }
            ]
        },
        {
            "name": "ziwei_reading",
            "description": "紫微斗数十二宫与四化大限深度解析",
            "arguments": [
                { "name": "birth_info", "description": "出生公历日期时间、出生地点与性别", "required": true },
                { "name": "focus", "description": "关注宫位或流年年份", "required": false }
            ]
        },
        {
            "name": "qimen_divination",
            "description": "奇门遁甲实时起局占断（自动取当前时间或指定时刻排盘）",
            "arguments": [
                { "name": "question", "description": "所问之事与背景", "required": true },
                { "name": "time_info", "description": "起局时间与地点（省略则按当前北京时间起局）", "required": false }
            ]
        },
        {
            "name": "east_west_synthesis",
            "description": "东西方合参（并行调用八字 + 紫微 + 西方占星三盘交叉印证性格、格局与运势节点）",
            "arguments": [
                { "name": "birth_info", "description": "出生公历日期时间、出生地点与性别", "required": true }
            ]
        },
        {
            "name": "classical_verification",
            "description": "古籍考证与玄学史溯源（通过典籍全文检索与二十四史天象/方术记载交叉考据）",
            "arguments": [
                { "name": "topic", "description": "待考证的术语、格局、典故、星象或历史人物", "required": true }
            ]
        }
    ])
}

fn arg_str<'a>(args: &'a Value, key: &str, default: &'a str) -> &'a str {
    args.get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(default)
}

pub fn get_prompt(name: &str, args: &Value) -> Result<Value, String> {
    let (description, prompt_text) = match name {
        "bazi_reading" => {
            let birth = arg_str(args, "birth_info", "（请先向用户确认出生年月日时、地点与性别）");
            let focus = arg_str(args, "focus", "综合命局、喜用神与近五年大运流年");
            (
                "四柱八字专业详批",
                format!(
                    "请使用玄语 MCP 工具为以下信息做专业四柱八字详批：\n\
                     - 生辰信息：{birth}\n\
                     - 关注重点：{focus}\n\n\
                     执行要求：\n\
                     1. 必须先调用 `chart_calculate`（`kind: \"bazi\"`）获取精确真太阳时、四柱、十神、藏干与大运，禁止心算干支。\n\
                     2. 若涉及特定格局或经典断语，请调用 `dianji_search` 在《渊海子平》《三命通会》《子平真栓》《滴天髓》等典籍中查证原文并注明书名与卷次。\n\
                     3. 回答分为：命盘实据摘要、日主与格局分析、喜用与调候、大运流年走势、现实可执行建议。"
                ),
            )
        }
        "ziwei_reading" => {
            let birth = arg_str(args, "birth_info", "（请先向用户确认出生年月日时、地点与性别）");
            let focus = arg_str(args, "focus", "命身宫格局、三方四正与当前大限");
            (
                "紫微斗数十二宫解析",
                format!(
                    "请使用玄语 MCP 工具进行紫微斗数详批：\n\
                     - 生辰信息：{birth}\n\
                     - 关注重点：{focus}\n\n\
                     执行要求：\n\
                     1. 先调用 `chart_calculate`（`kind: \"ziwei\"`）获取五行局、命身主、四化与十二宫星曜庙旺。\n\
                     2. 结合命宫三方四正、来因宫与四化飞伏展开解读，并视需要用 `dianji_search` 查证《紫微斗数全书》原文。"
                ),
            )
        }
        "qimen_divination" => {
            let question = arg_str(args, "question", "（请明确占问事项）");
            let time_info = arg_str(args, "time_info", "当前北京时间与默认经纬度");
            (
                "奇门遁甲占断",
                format!(
                    "请使用玄语 MCP 工具起奇门遁甲局并占断：\n\
                     - 占问事项：{question}\n\
                     - 起局时空：{time_info}\n\n\
                     执行要求：\n\
                     1. 调用 `chart_calculate`（`kind: \"qimen\"`）取得精确局数、值符、值使、九宫天地盘与门星神。\n\
                     2. 先列出日干、时干、用神宫位与空亡马星，再分析生克旺衰与格局，最后给出清晰判断与行动时机建议。"
                ),
            )
        }
        "east_west_synthesis" => {
            let birth = arg_str(args, "birth_info", "（请先向用户确认出生年月日时、地点与性别）");
            (
                "东西方三盘合参",
                format!(
                    "请使用玄语 MCP 工具对以下生辰进行东西方合参：\n\
                     - 生辰信息：{birth}\n\n\
                     执行要求：\n\
                     1. 依次调用 `chart_calculate` 计算 `bazi`（八字）、`ziwei`（紫微斗数）与 `astrology`（西方本命星盘）。\n\
                     2. 提炼三套体系的共鸣点与互补视角，分别从性格底色、天赋路径、关系模式与当前行运节律给出结构化综合解读。"
                ),
            )
        }
        "classical_verification" => {
            let topic = arg_str(args, "topic", "（请提供考证主题）");
            (
                "术数古籍与玄学史考证",
                format!(
                    "请围绕「{topic}」开展古籍与正史考证：\n\
                     1. 调用 `dianji_search` 检索术数典籍馆相关原文，必要时用 `dianji_chapter` 调取完整上下文。\n\
                     2. 调用 `xuanshi_search` 检索中国玄学史正史/野史/人物/天象记载。\n\
                     3. 严格区分「典籍原文实据」与「现代归纳解读」，每条引文必须标注出处书名与卷章。"
                ),
            )
        }
        other => return Err(format!("未知 Prompt 模板: {other}")),
    };

    Ok(json!({
        "description": description,
        "messages": [
            {
                "role": "user",
                "content": {
                    "type": "text",
                    "text": prompt_text
                }
            }
        ]
    }))
}
