//! Starque's 20-column archive exchange workbook. Only active chart records
//! are exported here. The JSON backup remains the full-fidelity local backup.
use super::{Storage, StoreError};
use futures_util::TryStreamExt;
use serde_json::Value;
use std::collections::HashMap;
use std::io::{Cursor, Write};
use std::sync::LazyLock;
use zip::{write::SimpleFileOptions, CompressionMethod, ZipWriter};

pub(crate) const MIME: &str = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const MAX_DATA_ROWS: usize = 1_048_575;
const MAX_CELL_LENGTH: usize = 32_767;
const COLUMNS: [&str; 20] = [
    "name",
    "birth",
    "zone",
    "lon",
    "lat",
    "gpsLon",
    "gpsLat",
    "pos",
    "gender",
    "isPub",
    "group",
    "cid",
    "memoAstro",
    "memoBaZi",
    "memoZiWei",
    "memo74",
    "memoGua",
    "memoLiuReng",
    "memoQiMeng",
    "memoSuZhan",
];
pub(crate) type ArchiveRow = [String; COLUMNS.len()];

impl Storage {
    pub(crate) async fn archive_workbook_rows(&self) -> Result<Vec<ArchiveRow>, StoreError> {
        // Project only the chart inputs and metadata. In particular, do not load
        // the potentially large computed result or the original payload snapshot.
        let mut records = sqlx::query_scalar::<_, String>(
            "SELECT json_object(
                'id', id, 'name', name, 'group', group_name,
                'tags', json_extract(record_json, '$.tags'),
                'memos', json_extract(record_json, '$.memos'),
                'notes', json_extract(record_json, '$.notes'),
                'kind', kind,
                'raw', CASE WHEN json_extract(record_json, '$.legacy.format') = 'horosa-local-charts'
                    THEN json_remove(json_extract(record_json, '$.legacy.raw'), '$.payload') END,
                'params', json_extract(record_json, '$.chart.params')
            )
            FROM archives WHERE deleted_at IS NULL AND record_type = 'chart'
            ORDER BY updated_at ASC, id ASC",
        )
        .fetch(&self.pool);
        let mut rows = Vec::new();
        while let Some(record) = records.try_next().await? {
            if rows.len() == MAX_DATA_ROWS {
                return Err(StoreError::Invalid(
                    "XLSX 档案数量超出工作表行数限制".into(),
                ));
            }
            let record = serde_json::from_str(&record).map_err(|error| {
                StoreError::Invalid(format!("stored archive JSON is invalid: {error}"))
            })?;
            let row = project(&record);
            if row
                .iter()
                .any(|text| text.encode_utf16().count() > MAX_CELL_LENGTH)
            {
                return Err(StoreError::Invalid(
                    "XLSX 档案存在超过单元格容量的字段".into(),
                ));
            }
            rows.push(row);
        }
        // Stable sorting preserves the ascending update order for identical keys.
        rows.sort_by_cached_key(|row| name_key(&row[0]));
        Ok(rows)
    }
}

fn name_key(name: &str) -> Vec<u16> {
    // Starque transliterates Java char units and compares the resulting UTF-16.
    let mut key = Vec::with_capacity(name.len());
    for unit in name.encode_utf16() {
        if let Some(reading) = FIRST_READINGS.get(&unit) {
            key.extend(reading.bytes().map(u16::from));
        } else {
            key.push(unit);
        }
    }
    key
}

static FIRST_READINGS: LazyLock<HashMap<u16, &str>> = LazyLock::new(|| {
    include_str!("../../data/reference/pinyin4j-first-readings.tsv")
        .lines()
        .map(|line| {
            let (unit, reading) = line.split_once('\t').expect("pinyin table columns");
            (
                u16::from_str_radix(unit, 16).expect("pinyin table unit"),
                reading,
            )
        })
        .collect()
});

/// Number and list text used by ConvertUtility.getValueAsString.
fn cell_text(value: &Value) -> String {
    match value {
        Value::Null => String::new(),
        Value::String(text) => text.clone(),
        Value::Bool(value) => if *value { "1" } else { "0" }.into(),
        Value::Number(number) if number.is_f64() => {
            let value = number.as_f64().expect("finite JSON number");
            if value != 0.0 && !(0.001..10_000_000.0).contains(&value.abs()) {
                let scientific = format!("{value:e}");
                let (mantissa, exponent) = scientific.split_once('e').expect("exponent");
                let suffix = if mantissa.contains('.') { "" } else { ".0" };
                format!("{mantissa}{suffix}E{exponent}")
            } else {
                let text = value.to_string();
                if text.contains('.') {
                    text
                } else {
                    format!("{text}.0")
                }
            }
        }
        Value::Array(values) => values
            .iter()
            .map(Value::to_string)
            .collect::<Vec<_>>()
            .join(","),
        value => value.to_string(),
    }
}

fn chart_birth(params: &Value) -> String {
    if let Some(birth) = params["birth"].as_str() {
        return birth.to_owned();
    }
    let (Some(date), Some(time)) = (params["date"].as_str(), params["time"].as_str()) else {
        return String::new();
    };
    let (era, date) = date
        .strip_prefix('-')
        .map_or(("", date), |date| ("-", date));
    format!("{era}{} {time}", date.replace('-', "/"))
}

fn chart_coordinate(params: &Value, short: &str, long: &str, latitude: bool) -> String {
    if let Some(value) = params[short].as_str() {
        return value.to_owned();
    }
    let limit = if latitude { 90.0 } else { 180.0 };
    params[short]
        .as_f64()
        .or_else(|| params[long].as_f64())
        .filter(|value| value.abs() <= limit)
        .map_or_else(String::new, |value| {
            xuanyu_contract::java_direction(value, latitude)
        })
}

fn group_text(record: &Value) -> String {
    if record["tags"]
        .as_array()
        .is_some_and(|tags| !tags.is_empty())
    {
        return cell_text(&record["tags"]);
    }
    if let Some(group) = record["group"].as_str().filter(|group| !group.is_empty()) {
        return Value::String(group.to_owned()).to_string();
    }
    cell_text(&record["raw"]["group"])
}

// The local memo keys are shared with web/src/archive/types.ts.
const MEMOS: [(&str, &str); 8] = [
    ("memoAstro", "astrology"),
    ("memoBaZi", "bazi"),
    ("memoZiWei", "ziwei"),
    ("memo74", "qizhengkin"),
    ("memoGua", "guazhan"),
    ("memoLiuReng", "liureng-gods"),
    ("memoQiMeng", "qimen"),
    ("memoSuZhan", "suzhan"),
];

fn memo_text(record: &Value, key: &str) -> String {
    let kind = MEMOS
        .iter()
        .find(|(column, _)| *column == key)
        .map(|(_, kind)| *kind)
        .expect("known memo column");
    if let Some(memo) = record["memos"]
        .get(kind)
        .or_else(|| record["memos"].get(key))
        .or_else(|| record["raw"].get(key))
    {
        return cell_text(memo);
    }
    if record["raw"].is_null() && record["kind"].as_str() == Some(kind) {
        cell_text(&record["notes"])
    } else {
        String::new()
    }
}

fn project(record: &Value) -> ArchiveRow {
    let raw = &record["raw"];
    let params = &record["params"];
    COLUMNS.map(|key| match key {
        "name" => cell_text(&record["name"]),
        "group" => group_text(record),
        "cid" => cell_text(
            raw.get(key)
                .filter(|value| !value.is_null())
                .unwrap_or(&record["id"]),
        ),
        key if key.starts_with("memo") => memo_text(record, key),
        key => {
            if let Some(value) = raw.get(key) {
                return cell_text(value);
            }
            match key {
                "birth" => chart_birth(params),
                "lon" => chart_coordinate(params, key, "longitude", false),
                "lat" => chart_coordinate(params, key, "latitude", true),
                "pos" => cell_text(
                    params
                        .get(key)
                        .or_else(|| params.get("cityName"))
                        .or_else(|| params.get("place"))
                        .unwrap_or(&Value::Null),
                ),
                "gender" => match params[key].as_str() {
                    Some("female" | "女" | "坤造") => "0".into(),
                    Some("male" | "男" | "乾造") => "1".into(),
                    Some("unknown" | "") => String::new(),
                    _ => cell_text(&params[key]),
                },
                "isPub" if raw.is_null() => "0".into(),
                _ => cell_text(&params[key]),
            }
        }
    })
}

const TYPES: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>"#;
const RELATIONS: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>"#;
const WORKBOOK: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets>
</workbook>"#;
const SHEET_RELATIONS: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>"#;
const SHEET_START: &[u8] = br#"<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>"#;

/// Escape both XML and Excel ST_Xstring tokens. Every cell, including an empty
/// string or formula-like user input, has the inline-string cell type.
fn escape_cell(text: &str, out: &mut String) {
    use std::fmt::Write as _;
    for (index, character) in text.char_indices() {
        match character {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '_' if text.as_bytes().get(index..index + 7).is_some_and(|token| {
                token[1] == b'x'
                    && token[2..6].iter().all(u8::is_ascii_hexdigit)
                    && token[6] == b'_'
            }) =>
            {
                out.push_str("_x005F_")
            }
            '\0'..='\x08' | '\x0b'..='\x1f' | '\u{fffe}' | '\u{ffff}' => {
                write!(out, "_x{:04X}_", character as u32).expect("string writes are infallible");
            }
            character => out.push(character),
        }
    }
}

pub(crate) fn encode(rows: &[ArchiveRow]) -> zip::result::ZipResult<Vec<u8>> {
    let mut package = ZipWriter::new(Cursor::new(Vec::new()));
    let option = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    for (name, contents) in [
        ("[Content_Types].xml", TYPES),
        ("_rels/.rels", RELATIONS),
        ("xl/workbook.xml", WORKBOOK),
        ("xl/_rels/workbook.xml.rels", SHEET_RELATIONS),
    ] {
        package.start_file(name, option)?;
        package.write_all(contents.as_bytes())?;
    }
    package.start_file("xl/worksheets/sheet1.xml", option)?;
    package.write_all(SHEET_START)?;
    let header = COLUMNS.map(str::to_owned);
    let mut buffer = String::new();
    for (index, row) in std::iter::once(&header).chain(rows).enumerate() {
        use std::fmt::Write as _;
        buffer.clear();
        let row_number = index + 1;
        write!(buffer, r#"<row r="{row_number}">"#).expect("string writes are infallible");
        for (column, text) in ('A'..='T').zip(row) {
            write!(
                buffer,
                r#"<c r="{column}{row_number}" t="inlineStr"><is><t xml:space="preserve">"#
            )
            .expect("string writes are infallible");
            escape_cell(text, &mut buffer);
            buffer.push_str("</t></is></c>");
        }
        buffer.push_str("</row>");
        package.write_all(buffer.as_bytes())?;
    }
    package.write_all(b"</sheetData></worksheet>")?;
    Ok(package.finish()?.into_inner())
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        body::Body,
        http::{header, Request, StatusCode},
    };
    use serde_json::json;
    use std::io::Read;
    use tower::ServiceExt;

    #[tokio::test]
    async fn workbook_rows_follow_reference_name_and_update_order() {
        let fixture: Value = serde_json::from_str(include_str!(
            "../../test-data/archive-workbook-name-order.json"
        ))
        .unwrap();
        let expected: Vec<ArchiveRow> = serde_json::from_value(fixture["rows"].clone()).unwrap();
        let order = fixture["archiveOrder"].as_array().unwrap();
        assert_eq!(expected.len(), order.len());
        let storage = Storage::open_memory().await.unwrap();
        let mut first_homophone = String::new();
        for (index, cid) in order.iter().enumerate() {
            let row = expected.iter().find(|row| cid == &row[11]).unwrap();
            let record = storage
                .create_archive(&json!({
                    "name": row[0], "kind": "pc-legacy", "legacy": {
                        "format": "horosa-local-charts", "unmappedFields": [], "raw": {
                            "cid": row[11], "name": row[0], "birth": row[1], "zone": row[2],
                            "lon": row[3], "lat": row[4], "gender": 1, "isPub": 0,
                            "memoAstro": row[12]
                        }
                    }
                }))
                .await
                .unwrap();
            let id = record["id"].as_str().unwrap();
            sqlx::query("UPDATE archives SET updated_at = ? WHERE id = ?")
                .bind(format!("2000-01-01T00:00:{index:02}.000Z"))
                .bind(id)
                .execute(&storage.pool)
                .await
                .unwrap();
            if row[11] == "tie-1" {
                first_homophone = id.to_owned();
            }
        }
        assert_eq!(storage.archive_workbook_rows().await.unwrap(), expected);
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!(
            "http://{}/api/v1/backups/export?format=xlsx",
            listener.local_addr().unwrap()
        );
        let app = crate::app_with_storage(storage.clone());
        let server = tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
        let response = reqwest::Client::builder()
            .no_proxy()
            .timeout(std::time::Duration::from_secs(5))
            .build()
            .unwrap()
            .get(url)
            .send()
            .await
            .unwrap();
        assert_eq!(response.status().as_u16(), 200);
        assert_eq!(response.headers()[header::CONTENT_TYPE], MIME);
        let workbook = response.bytes().await.unwrap();
        server.abort();
        assert!(workbook.as_ref() == encode(&expected).unwrap());

        storage
            .update_archive(
                &first_homophone,
                &json!({"name": "张林" , "notes": "新版本"}),
                None,
            )
            .await
            .unwrap();
        let rows = storage.archive_workbook_rows().await.unwrap();
        let ids: Vec<&str> = rows
            .iter()
            .map(|row| row[11].as_str())
            .filter(|id| id.starts_with("tie-"))
            .collect();
        assert_eq!(ids, ["tie-2", "tie-3", "tie-1"]);
    }

    #[tokio::test]
    async fn archive_workbook_is_private_chart_data_and_uses_literal_cells() {
        let storage = Storage::open_memory().await.unwrap();
        let common = json!({
            "name": "甲档案",
            "kind": "qimen",
            "tags": ["茶", "逗号,组"],
            "memos": {"qimen": "=1+1\n空格 <&> _x000D_\r结束", "bazi": "八字备注"},
            "chart": {
                "name": "甲档案",
                "kind": "qimen",
                "params": {
                    "date": "-0044-03-15", "time": "09:10:11", "zone": "+08:00",
                    "latitude": 31.2, "longitude": 121.5, "gender": "female", "cityName": "上海"
                },
                "coreVersion": "test",
                "calculatedAt": "2026-11-28T00:00:00Z",
                "result": {"secret": "workbook excludes the result snapshot"}
            }
        });
        storage.create_archive(&common).await.unwrap();

        let mut case = common.clone();
        case["name"] = json!("事盘限定文案");
        case["recordType"] = json!("case");
        storage.create_archive(&case).await.unwrap();

        let mut trash = common;
        trash["name"] = json!("回收站限定文案");
        let deleted = storage.create_archive(&trash).await.unwrap();
        storage
            .soft_delete_archive(deleted["id"].as_str().unwrap())
            .await
            .unwrap();

        let app = crate::app_with_storage(storage);
        let response = app
            .oneshot(
                Request::builder()
                    .uri("/api/v1/backups/export?format=xlsx")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(response.headers()[header::CONTENT_TYPE], MIME);
        assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
        assert!(response.headers()[header::CONTENT_DISPOSITION]
            .to_str()
            .unwrap()
            .ends_with(".xlsx\""));

        let body = axum::body::to_bytes(response.into_body(), 100_000)
            .await
            .unwrap();
        let mut archive = zip::ZipArchive::new(Cursor::new(body)).unwrap();
        let mut xml = String::new();
        archive
            .by_name("xl/worksheets/sheet1.xml")
            .unwrap()
            .read_to_string(&mut xml)
            .unwrap();
        assert_eq!(xml.matches("<row r=").count(), 2);
        assert_eq!(xml.matches("t=\"inlineStr\"").count(), 40);
        assert!(xml.contains("-0044/03/15 09:10:11"));
        assert!(xml.contains("121e30"));
        assert!(xml.contains("\"茶\",\"逗号,组\""));
        assert!(xml.contains("=1+1\n空格 &lt;&amp;&gt; _x005F_x000D__x000D_结束"));
        assert!(xml.contains("八字备注"));
        assert!(!xml.contains("<f>"));
        for excluded in ["事盘限定文案", "回收站限定文案", "result snapshot"] {
            assert!(!xml.contains(excluded), "unexpected text: {excluded}");
        }
    }

    #[test]
    fn workbook_projection_keeps_imported_coordinates_memos_and_record_id() {
        let row = project(&json!({
            "name":"曾重吕",
            "id":"new-key",
            "raw":{"cid":"pc-key","lon":"121e30:17","gpsLon":121.0,"group":["工作"],"memo74":"旧笔记"},
            "memos":{"qizhengkin":"新笔记"},
            "notes":"旧档的汇总备注"
        }));
        assert_eq!(row[3], "121e30:17");
        assert_eq!(row[5], "121.0");
        assert_eq!(row[10], "\"工作\"");
        assert_eq!(row[11], "pc-key");
        assert_eq!(row[12], "");
        assert_eq!(row[15], "新笔记");
    }
}
