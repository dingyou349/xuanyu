//! Local document-material extraction for the Java-compatible AI endpoint.
mod docx;
mod office;

use axum::{
    extract::{rejection::JsonRejection, Json, Request},
    http::{header, StatusCode},
    middleware::Next,
    response::{IntoResponse, Response},
};
use base64::{
    alphabet,
    engine::{
        general_purpose::{GeneralPurpose, GeneralPurposeConfig},
        DecodePaddingMode,
    },
    Engine,
};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::reference_techniques::PatternAccess;

const DECODER: GeneralPurpose = GeneralPurpose::new(
    &alphabet::STANDARD,
    GeneralPurposeConfig::new()
        .with_decode_padding_mode(DecodePaddingMode::Indifferent)
        .with_decode_allow_trailing_bits(true),
);
const TEXT_LIMIT: usize = 2_000_000;
const FILE_LIMIT: usize = 30 * 1024 * 1024;
const BASE64_LIMIT: usize = FILE_LIMIT * 4 / 3 + 4096;
// Allow the Base64 allowance and a separate budget for JSON and metadata.
pub(crate) const REQUEST_LIMIT: usize = BASE64_LIMIT + 64 * 1024;
const TOO_LARGE: &str = "资料过大:超过 30 MB 上限";
static WORKERS: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(2);

pub(crate) async fn admit(req: Request, next: Next) -> Response {
    let allowed = req
        .extensions()
        .get::<PatternAccess>()
        .is_some_and(|access| access.has_local_credential(req.headers()));
    if !allowed {
        return (StatusCode::FORBIDDEN, Json(json!({"code":"FORBIDDEN"}))).into_response();
    }
    let Ok(permit) = WORKERS.try_acquire() else {
        return (StatusCode::TOO_MANY_REQUESTS, Json(json!({"code":"BUSY"}))).into_response();
    };
    match crate::request_body::read(req, REQUEST_LIMIT).await {
        Ok(mut request) => {
            request.extensions_mut().insert(std::sync::Arc::new(permit));
            next.run(request).await
        }
        Err(error) => error,
    }
}

pub(crate) async fn extract(
    axum::Extension(permit): axum::Extension<std::sync::Arc<tokio::sync::SemaphorePermit<'static>>>,
    payload: Result<Json<Value>, JsonRejection>,
) -> Response {
    let Json(params) = match payload {
        Ok(v) => v,
        Err(e) => return crate::json_rejection_response(e),
    };
    match tokio::task::spawn_blocking(move || {
        let _permit = permit;
        material(&params)
    })
    .await
    {
        Ok(Ok(value)) => (
            [(header::CACHE_CONTROL, "no-store")],
            Json(json!({"ResultCode":0,"Result":{"Result":value}})),
        )
            .into_response(),
        Ok(Err((code, message))) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            [(header::CACHE_CONTROL, "no-store")],
            Json(json!({"ResultCode":code,"Result":form_encode(&message)})),
        )
            .into_response(),
        Err(_) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"code":"EXTRACTION_FAILED"})),
        )
            .into_response(),
    }
}

fn java_trim(s: &str) -> &str {
    s.trim_matches(|c| c <= '\u{20}')
}

fn field<'a>(params: &'a Value, key: &str) -> std::borrow::Cow<'a, str> {
    match params.get(key) {
        Some(Value::String(s)) => java_trim(s).into(),
        Some(Value::Bool(b)) => b.to_string().into(),
        Some(Value::Number(n)) => n.to_string().into(),
        _ => "".into(),
    }
}

// Java's UTF-8 decoder groups an encoded surrogate into one replacement.
fn utf8_lossy(mut bytes: &[u8]) -> String {
    let mut result = String::with_capacity(bytes.len());
    loop {
        match std::str::from_utf8(bytes) {
            Ok(s) => {
                result.push_str(s);
                return result;
            }
            Err(e) => {
                let (valid, rest) = bytes.split_at(e.valid_up_to());
                result.push_str(std::str::from_utf8(valid).expect("validated prefix"));
                result.push('\u{fffd}');
                let consumed =
                    if rest[0] == 0xed && rest.get(1).is_some_and(|b| (0xa0..=0xbf).contains(b)) {
                        2 + usize::from(rest.get(2).is_some_and(|b| b & 0xc0 == 0x80))
                    } else {
                        e.error_len().unwrap_or(rest.len())
                    };
                bytes = &rest[consumed..];
            }
        }
    }
}

fn form_encode(s: &str) -> String {
    use std::fmt::Write;
    let mut encoded = String::new();
    for b in s.bytes() {
        match b {
            b' ' => encoded.push('+'),
            b'-' | b'_' | b'.' | b'*' => encoded.push(b as char),
            b if b.is_ascii_alphanumeric() => encoded.push(b as char),
            _ => {
                write!(encoded, "%{b:02X}").expect("write to String");
            }
        }
    }
    encoded
}

fn java_base64_error(input: &str) -> String {
    let input: Vec<u8> = input
        .chars()
        .map(|c| u8::try_from(c as u32).unwrap_or(b'?'))
        .collect();
    if input.len() < 2 {
        return "Input byte[] should at least have 2 bytes for base64 bytes".into();
    }
    for (i, &b) in input.iter().enumerate() {
        if b == b'=' {
            let end = match i % 4 {
                2 if input.get(i + 1) == Some(&b'=') => i + 2,
                3 => i + 1,
                _ => return "Input byte array has wrong 4-byte ending unit".into(),
            };
            return format!("Input byte array has incorrect ending byte at {end}");
        }
        if !(b.is_ascii_alphanumeric() || b == b'+' || b == b'/') {
            return format!("Illegal base64 character {:x}", b as i8 as i32);
        }
    }
    "Last unit does not have enough valid bits".into()
}

fn mime_from_bytes(bytes: &[u8]) -> &'static str {
    if bytes.starts_with(b"%PDF-") {
        return "application/pdf";
    }
    if let Some(kind) = infer::get(bytes) {
        return kind.mime_type();
    }
    if bytes.starts_with(b"<?xml") {
        return "application/xml";
    }
    if bytes.contains(&0) || std::str::from_utf8(bytes).is_err() {
        "application/octet-stream"
    } else {
        "text/plain"
    }
}

fn sha256(bytes: &[u8]) -> String {
    use std::fmt::Write;
    let digest = Sha256::digest(bytes);
    let mut value = String::with_capacity(64);
    for b in digest {
        write!(value, "{b:02x}").expect("write to String");
    }
    value
}

fn document_error(message: String) -> (u32, String) {
    (580102, format!("资料抽取失败：{message}"))
}

fn material(params: &Value) -> Result<Value, (u32, String)> {
    let name = field(params, "fileName");
    let mime = field(params, "mimeType");
    let data = field(params, "base64Data");
    if data.is_empty() {
        return Err((580101, "缺少 base64Data".into()));
    }
    if data.encode_utf16().count() > BASE64_LIMIT {
        return Err((580103, TOO_LARGE.into()));
    }
    // Java accepts omitted padding, but an explicit '=' must complete a quartet.
    if data.ends_with('=') && data.len() % 4 != 0 {
        return Err((9999, java_base64_error(&data)));
    }
    let bytes = DECODER
        .decode(data.as_bytes())
        .map_err(|_| (9999, java_base64_error(&data)))?;
    if bytes.len() > FILE_LIMIT {
        return Err((580103, TOO_LARGE.into()));
    }
    let detect_mime = mime.is_empty();
    let mut mime = if detect_mime {
        mime_from_bytes(&bytes).into()
    } else {
        mime
    };
    let ext = name
        .rfind('.')
        .map(|i| name[i..].to_lowercase())
        .unwrap_or_default();
    let pdf = ext == ".pdf" || mime.contains("pdf");
    let office = pdf || ext == ".doc";
    let (text, mut metadata) = if office {
        let result = office::extract(&bytes, pdf, detect_mime).map_err(document_error)?;
        if let Some(detected) = result.detected_mime {
            mime = detected.into();
        }
        (result.text, result.metadata)
    } else if ext == ".docx" {
        if !bytes.starts_with(b"PK") {
            return Err(document_error("No valid entries or contents found, this is not a valid OOXML (Office Open XML) file".into()));
        }
        let (text, paragraphs) = docx::extract(&bytes).map_err(document_error)?;
        (
            text,
            json!({"extractor":"poi-xwpf","paragraphCount":paragraphs}),
        )
    } else {
        (utf8_lossy(&bytes), json!({"extractor":"plain-text"}))
    };
    let trimmed = if office {
        text.as_str()
    } else {
        java_trim(&text)
    };
    let mut text = std::borrow::Cow::Borrowed(trimmed);
    let mut units = 0;
    for (i, c) in trimmed.char_indices() {
        let next = units + c.len_utf16();
        if next > TEXT_LIMIT {
            text = std::borrow::Cow::Borrowed(&trimmed[..i]);
            // Java encodes a trailing unmatched high surrogate as '?' for its hash and response.
            if units < TEXT_LIMIT {
                text.to_mut().push('?');
            }
            metadata["truncated"] = json!(true);
            metadata["textCap"] = json!(TEXT_LIMIT);
            break;
        }
        units = next;
    }
    Ok(
        json!({"fileName":name,"fileExt":ext,"mimeType":mime,"size":bytes.len(),
        "fileHash":sha256(&bytes), "extractedText":text,
        "textHash":sha256(text.as_bytes()), "extractMeta":metadata}),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    #[ignore = "requires the prepared ai-material-runtime beside the Cargo profile executable"]
    async fn ai_material_pdf_and_doc_return_text_and_document_metadata() {
        let cases = [
            (
                "sample.pdf",
                Some("application/pdf"),
                "application/pdf",
                include_bytes!("../../../web/tests/fixtures/ai-material-test.pdf").as_slice(),
                "Sample PDF reference material",
                json!({"extractor":"pdfbox","pageCount":1}),
            ),
            (
                "sample.doc",
                None,
                "application/x-tika-msoffice",
                include_bytes!("../test-data/ai-material-synthetic.doc").as_slice(),
                "Synthetic Word paragraph 1\r\nSecond synthetic paragraph",
                json!({"extractor":"poi-hwpf","paragraphCount":3}),
            ),
        ];
        for (name, mime, expected_mime, bytes, text, metadata) in cases {
            let params =
                json!({"fileName":name,"mimeType":mime,"base64Data":DECODER.encode(bytes)});
            let result = tokio::task::spawn_blocking(move || material(&params))
                .await
                .unwrap()
                .unwrap();
            assert_eq!(result["extractedText"], text, "{name}");
            assert_eq!(result["extractMeta"], metadata, "{name}");
            assert_eq!(result["mimeType"], expected_mime, "{name}");
        }
    }

    #[tokio::test]
    async fn ai_material_route_accepts_thirty_mib_and_rejects_larger_files() {
        use axum::body::{to_bytes, Body};
        use tower::ServiceExt;

        const TOKEN: &str = "ai-material-test-credential";
        const THIRTY_MIB: usize = 30 * 1024 * 1024;
        let app = crate::app()
            .layer(axum::Extension(
                crate::reference_runtime::LaunchProbe::from_environment(),
            ))
            .layer(axum::Extension(
                PatternAccess::local(Some(TOKEN), None).unwrap(),
            ));

        for (size, status, code) in [
            (THIRTY_MIB, StatusCode::OK, 0),
            (THIRTY_MIB + 1, StatusCode::INTERNAL_SERVER_ERROR, 580103),
        ] {
            let encoded = base64::engine::general_purpose::STANDARD.encode(vec![b' '; size]);
            let request = Request::builder()
                .method("POST")
                .uri("/aianalysis/materials/extract")
                .header(header::AUTHORIZATION, format!("Bearer {TOKEN}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(format!(
                    r#"{{"fileName":"large.txt","mimeType":"text/plain","base64Data":"{encoded}"}}"#
                )))
                .unwrap();
            let response = app.clone().oneshot(request).await.unwrap();
            assert_eq!(response.status(), status, "decoded size {size}");
            let body = to_bytes(response.into_body(), 4096).await.unwrap();
            let body: Value = serde_json::from_slice(&body).unwrap();
            assert_eq!(body["ResultCode"], code);
            if status == StatusCode::OK {
                assert_eq!(body["Result"]["Result"]["size"], size);
            }
        }
    }

    #[test]
    fn ai_material_plain_text_matches_reference_decoding() {
        let v = material(
            &json!({"fileName":" notes.TXT ","mimeType":"text/plain","base64Data":"Qf/DQg=="}),
        )
        .unwrap();
        assert_eq!(v["extractedText"], "A��B");
        assert_eq!(
            v["textHash"],
            "e374a961be8c23bbbd72c264d35a9c350c988d75acc1ec01c3837faac27a555c"
        );
        assert_eq!(v["fileExt"], ".txt");
        assert_eq!(utf8_lossy(&[0xed, 0xa0, 0x80]), "�");
    }
    #[test]
    fn ai_material_truncated_high_surrogate_matches_java_wire_text() {
        let mut src = "A".repeat(TEXT_LIMIT - 1);
        src.push('😀');
        let v =
            material(&json!({"base64Data":DECODER.encode(src),"mimeType":"text/plain"})).unwrap();
        assert_eq!(
            v["textHash"],
            "819619cf7252938141776108057ab48690ad51678a82dd69afbc28200021e229"
        );
        let text = v["extractedText"].as_str().unwrap();
        assert_eq!(text.len(), TEXT_LIMIT);
        assert!(text.ends_with('?'));
    }
    #[test]
    fn ai_material_accepts_optional_padding_but_rejects_partial_padding() {
        for encoded in ["QQ", "QQ=="] {
            let value = material(&json!({"base64Data":encoded,"mimeType":"text/plain"})).unwrap();
            assert_eq!(value["extractedText"], "A");
        }
        let error = material(&json!({"base64Data":"QQ="})).unwrap_err();
        assert_eq!(
            error,
            (9999, "Input byte array has wrong 4-byte ending unit".into())
        );
    }
    #[test]
    fn ai_material_utf16_length_limit_precedes_hash() {
        let src = "中".repeat(TEXT_LIMIT + 1);
        let v =
            material(&json!({"base64Data":DECODER.encode(src),"mimeType":"text/plain"})).unwrap();
        assert_eq!(
            v["extractedText"].as_str().unwrap().chars().count(),
            TEXT_LIMIT
        );
        assert_eq!(v["extractMeta"]["textCap"], TEXT_LIMIT);
    }
}
