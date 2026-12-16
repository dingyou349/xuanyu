//! 转盘寄干、天禽和翻宫、转宫推演使用排盘后的格位编号。
use crate::qimen_native_planes::{enabled, GATE, GRID, LUO, OUTER, STARS};
use serde_json::{json, Value};

pub(super) struct HostedStem<'a> {
    pub gan: &'a str,
    pub di_num: Option<usize>,
    pub tian_num: Option<usize>,
}

pub(super) fn hosted_stem<'a>(
    gan: &'a str,
    host_home_stem: &str,
    earth: &[String],
    sky: &[String],
) -> Option<HostedStem<'a>> {
    let find = |layer: &[String]| {
        OUTER
            .into_iter()
            .find(|&palace| layer[palace] == host_home_stem)
    };
    let di_num = find(earth);
    let tian_num = find(sky);
    (di_num.is_some() || tian_num.is_some()).then_some(HostedStem {
        gan,
        di_num,
        tian_num,
    })
}

pub(super) struct Chart<'a> {
    pub earth: &'a [String],
    pub sky: &'a [String],
    pub stars: &'a [String],
    pub doors: &'a [String],
    pub void_palaces: &'a [usize],
    pub zhi_fu_palace: usize,
    pub zhi_shi_palace: usize,
    pub anchor_stem: &'a str,
    pub rotate_stars: bool,
    pub hosted: Option<HostedStem<'a>>,
}

pub(super) fn copy_fields(source: &Value, target: &mut Value) {
    for key in ["jiGan", "tuiYan"] {
        if let Some(value) = source.get(key) {
            target[key] = value.clone();
        }
    }
}

pub(super) fn view_label(view: &str) -> Option<&'static str> {
    match view {
        "fan" => Some("翻宫（上翻过去·下翻将来）"),
        "zhuan" => Some("转宫（空亡转对宫·大伏吟转先天位）"),
        _ => None,
    }
}

pub(super) fn gong_spec(opts: &Value) -> &str {
    opts["tuiYanGong"]
        .as_str()
        .filter(|value| !value.is_empty())
        .unwrap_or("shigan")
}

pub(super) fn decorate(pan: &mut Value, opts: &Value, chart: Chart<'_>) {
    if let Some(ji) = &chart.hosted {
        let show = enabled(opts, "showJiGan");
        let tian_qin = enabled(opts, "showTianQin") && chart.rotate_stars && ji.tian_num.is_some();
        if show || tian_qin {
            pan["jiGan"] = json!({
                "gan": ji.gan, "diNum": ji.di_num.unwrap_or(0), "tianNum": ji.tian_num.unwrap_or(0),
                "show": show, "tianQin": tian_qin,
            });
            if show {
                if let Some(n) = ji.di_num {
                    pan["cells"][n - 1]["jiDiGan"] = json!(ji.gan);
                }
                if let Some(n) = ji.tian_num {
                    pan["cells"][n - 1]["jiTianGan"] = json!(ji.gan);
                }
            }
            if let Some(n) = ji.tian_num.filter(|_| tian_qin) {
                pan["cells"][n - 1]["tianQin"] = Value::Bool(true);
            }
        }
    }

    let view = opts["tuiYanView"].as_str().unwrap_or_default();
    if view_label(view).is_none() {
        return;
    }
    let gong = gong_spec(opts);
    let start = start_palace(&chart, gong);
    let mut tags: [Vec<String>; 10] = std::array::from_fn(|_| Vec::new());
    if start != 0 {
        tags[start].push("用".into());
    }
    let (fan, zhuan) = if view == "fan" {
        (fan_gong(&chart, start, &mut tags), Value::Null)
    } else {
        (Value::Null, zhuan_gong(&chart, start, &mut tags))
    };
    pan["tuiYan"] = json!({
        "view": view, "gong": gong, "gongLabel": gong_label(gong), "start": start,
        "fan": fan, "zhuan": zhuan,
    });
    for (n, tags) in tags.into_iter().enumerate().skip(1) {
        if !tags.is_empty() {
            pan["cells"][n - 1]["tuiYanTags"] = json!(tags);
        }
    }
}

fn start_palace(chart: &Chart<'_>, gong: &str) -> usize {
    match gong {
        "zhifu" | "zhishi" => {
            let marker = if gong == "zhifu" {
                chart.zhi_fu_palace
            } else {
                chart.zhi_shi_palace
            };
            if marker == 5 {
                chart
                    .hosted
                    .as_ref()
                    .and_then(|ji| ji.di_num)
                    .unwrap_or(marker)
            } else {
                marker
            }
        }
        _ => {
            if let Ok(n) = gong.parse::<usize>() {
                if OUTER.contains(&n) {
                    return n;
                }
            }
            if let Some(n) = OUTER
                .into_iter()
                .find(|&n| chart.sky[n] == chart.anchor_stem)
            {
                return n;
            }
            if let Some(ji) = &chart.hosted {
                return ji
                    .tian_num
                    .filter(|_| ji.gan == chart.anchor_stem)
                    .unwrap_or(0);
            }
            if chart.sky[5] == chart.anchor_stem {
                5
            } else {
                0
            }
        }
    }
}

fn fan_gong(chart: &Chart<'_>, start: usize, tags: &mut [Vec<String>; 10]) -> Value {
    let fuyin = OUTER.contains(&start)
        && !chart.sky[start].is_empty()
        && chart.sky[start] == chart.earth[start];
    let mut walk =
        |from: &[String], to: &[String], hosted_at: Option<usize>, tag: &str| -> Vec<Value> {
            let mut steps = Vec::new();
            if fuyin || !OUTER.contains(&start) {
                return steps;
            }
            let mut seen = [false; 10];
            let mut current = start;
            seen[current] = true;
            for step in 1..=3 {
                let gan = &from[current];
                if gan.is_empty() {
                    break;
                }
                let next = OUTER.into_iter().find(|&n| {
                    to[n] == *gan
                        || (hosted_at == Some(n)
                            && chart.hosted.as_ref().is_some_and(|ji| ji.gan == gan))
                });
                let Some(next) = next.filter(|&n| !seen[n]) else {
                    break;
                };
                tags[next].push(format!("{tag}{step}"));
                steps.push(json!({"num": next, "gan": gan}));
                current = next;
                seen[current] = true;
            }
            steps
        };
    let host = chart.hosted.as_ref();
    let up = walk(chart.sky, chart.earth, host.and_then(|ji| ji.di_num), "上");
    let down = walk(
        chart.earth,
        chart.sky,
        host.and_then(|ji| ji.tian_num),
        "下",
    );
    json!({"start": start, "fuyin": fuyin, "up": up, "down": down})
}

fn zhuan_gong(chart: &Chart<'_>, start: usize, tags: &mut [Vec<String>; 10]) -> Value {
    const XIANTIAN: [usize; 10] = [0, 3, 4, 8, 7, 0, 1, 9, 6, 2];
    let kong: Vec<Value> = chart
        .void_palaces
        .iter()
        .map(|&from| {
            let to = 10 - from;
            tags[from].push(format!("空转{}", GRID[to - 1]));
            json!({"from": from, "to": to})
        })
        .collect();
    let da_fuyin = OUTER.into_iter().all(|n| {
        let home = LUO.iter().position(|&gua| gua == GRID[n - 1]).unwrap();
        let star = chart.stars[n].as_str();
        let star_at_home =
            STARS[home] == star || (STARS[home] == "芮" && matches!(star, "禽" | "内"));
        star_at_home && GATE[home] == chart.doors[n]
    });
    let start_xian_tian = if da_fuyin { XIANTIAN[start] } else { 0 };
    let xian_tian = if da_fuyin {
        OUTER
            .map(|from| json!({"from": from, "to": XIANTIAN[from]}))
            .to_vec()
    } else {
        Vec::new()
    };
    if start_xian_tian != 0 {
        tags[start_xian_tian].push("先天位".into());
    }
    json!({
        "start": start, "startKong": chart.void_palaces.contains(&start), "kong": kong,
        "daFuyin": da_fuyin, "xianTian": xian_tian, "startXianTian": start_xian_tian,
    })
}

fn gong_label(gong: &str) -> String {
    match gong {
        "shigan" => "时干落宫（默认）".into(),
        "zhifu" => "值符落宫".into(),
        "zhishi" => "值使落宫".into(),
        _ => gong
            .parse::<usize>()
            .ok()
            .filter(|n| OUTER.contains(n))
            .map_or_else(
                || gong.to_owned(),
                |n| {
                    let gua = GRID[n - 1];
                    let luo = LUO.iter().position(|&g| g == gua).unwrap();
                    let number = ['一', '二', '三', '四', '五', '六', '七', '八', '九'][luo];
                    format!("{gua}{number}宫")
                },
            ),
    }
}

fn name(value: &Value) -> String {
    let palace = value.as_u64().unwrap_or(0) as usize;
    if (1..=9).contains(&palace) {
        format!("{}宫", GRID[palace - 1])
    } else {
        format!("{palace}宫")
    }
}

pub(super) fn snapshot_lines(pan: &Value) -> Vec<String> {
    let mut lines = Vec::new();
    if let Some(ji) = pan.get("jiGan") {
        if ji["show"] == true {
            let hosted_at = |key: &str| {
                if ji[key] == 0 {
                    "—".into()
                } else {
                    name(&ji[key])
                }
            };
            let gan = ji["gan"].as_str().unwrap_or_default();
            lines.push(format!(
                "寄干：中五宫{gan}：地盘寄{}，天盘随星寄{}",
                hosted_at("diNum"),
                hosted_at("tianNum")
            ));
        }
        if ji["tianQin"] == true && ji["tianNum"] != 0 {
            lines.push(format!("天禽：随寄宫之星落{}", name(&ji["tianNum"])));
        }
    }
    if let Some(tui_yan) = pan.get("tuiYan") {
        lines.extend(tui_yan_lines(tui_yan));
    }
    lines
}

fn tui_yan_lines(tui_yan: &Value) -> Vec<String> {
    let start = &tui_yan["start"];
    let label = tui_yan["gongLabel"].as_str().unwrap_or_default();
    let label = label.strip_suffix("（默认）").unwrap_or(label);
    let start_name = if start == 0 {
        "未找到".into()
    } else {
        name(start)
    };
    let mut rows = vec![format!("用神宫 {start_name}（{label}）")];
    let (title, note) = if tui_yan["view"] == "fan" {
        let fan = &tui_yan["fan"];
        let note = if start == 0 {
            ""
        } else if start == 5 {
            rows.push("翻宫 用神宫在中五宫，翻宫只在外八宫之间取，此局不取".into());
            ""
        } else if fan["fuyin"] == true {
            rows.push("翻宫 用神宫天地盘同干（伏吟），翻宫无效，宜改看转宫".into());
            ""
        } else {
            for (key, tag, direction) in [("up", "上", "过去"), ("down", "下", "将来")] {
                let chain = fan[key]
                    .as_array()
                    .filter(|steps| !steps.is_empty())
                    .map(|steps| {
                        steps
                            .iter()
                            .enumerate()
                            .map(|(i, step)| {
                                let gan = step["gan"].as_str().unwrap_or_default();
                                format!("{tag}{} {}（{gan}）", i + 1, name(&step["num"]))
                            })
                            .collect::<Vec<_>>()
                            .join(" → ")
                    })
                    .unwrap_or_else(|| "无".into());
                rows.push(format!("{tag}翻（往{direction}） {chain}"));
            }
            "天盘为现在、地盘为过去；翻宫只取象推前因后果、区分同类，生克成败仍以原宫为准。"
        };
        ("翻宫", note)
    } else {
        let zhuan = &tui_yan["zhuan"];
        let kong = zhuan["kong"]
            .as_array()
            .map(Vec::as_slice)
            .unwrap_or_default();
        let start_kong = kong.iter().find(|pair| &pair["from"] == start);
        rows.push(if let Some(pair) = start_kong {
            format!("空亡转宫 用神宫空亡，信息转看对冲{}", name(&pair["to"]))
        } else {
            "空亡转宫 用神宫不空亡".into()
        });
        if !kong.is_empty() {
            let pairs = kong
                .iter()
                .map(|pair| format!("{}→{}", name(&pair["from"]), name(&pair["to"])))
                .collect::<Vec<_>>();
            rows.push(format!("全盘空亡 {}", pairs.join("、")));
        }
        rows.push(if zhuan["daFuyin"] == true {
            format!(
                "大伏吟 星门全伏吟，用神宫转看先天位{}",
                name(&zhuan["startXianTian"])
            )
        } else {
            "大伏吟 非大伏吟".into()
        });
        (
            "转宫",
            "空亡转对冲（逢孤看虚）、大伏吟转先天八卦位，只作辅助取信息；应期与生克仍取原宫。",
        )
    };
    let mut lines = vec![format!("推演 · {title}：{}", rows.join("；"))];
    if !note.is_empty() {
        lines.push(format!("推演说明：{note}"));
    }
    lines
}
