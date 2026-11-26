use axum::{
    extract::rejection::JsonRejection,
    http::StatusCode,
    response::{IntoResponse, Response},
    Extension, Json,
};
use serde_json::{json, Value};
use std::sync::Arc;
use tokio::sync::OwnedSemaphorePermit;

fn calculate(body: &Value) -> (u16, Value) {
    use chrono::Datelike;
    horosa_contract::calculation_endpoints::bazi_workbench(
        body, &super::now_rfc3339(), chrono::Local::now().year(), super::calculate,
    )
}

pub(crate) async fn handler(
    Extension(permit): Extension<Arc<OwnedSemaphorePermit>>,
    body: Result<Json<Value>, JsonRejection>,
) -> Response {
    let Json(body) = match body {
        Ok(body) => body,
        Err(rejection) => return super::json_rejection_response(rejection),
    };
    let (code, result) = match tokio::task::spawn_blocking(move || {
        let _permit = permit;
        calculate(&body)
    })
    .await
    {
        Ok(result) => result,
        Err(_) => (500, json!({"code":"ENGINE_ERROR","message":"八字排盘失败"})),
    };
    (
        StatusCode::from_u16(code).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR),
        Json(result),
    )
        .into_response()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn beijing() -> Value {
        json!({"kind":"bazi","name":"北京夏令时","params":{
            "date":"1990-05-18", "time":"16:30:25", "zone":"+09:00",
            "longitude":116.4, "latitude":39.9, "gender":"male",
            "options":{"timeAlg":0,"after23NewDay":true,"lateZiHourUseNextDay":true,
                "dayunPrecision":"precise","cangVersion":"fenye","fenyeVersion":"fajue","tianyiSchool":"ziping"},
        }})
    }

    #[test]
    fn workbench_matches_the_observed_reference_start_luck_and_validates_options() {
        let mut request = beijing();
        let (code, result) = calculate(&request);
        assert_eq!(code, 200, "{result}");
        assert_eq!(result["result"]["local"], true);
        let bazi = &result["result"]["bazi"];
        // Local reference web build 18832889c37bb80eda9211a2b617a3839ae29012.
        assert_eq!(bazi["nongli"]["solarTime"], "1990-05-18 15:19:38");
        assert_eq!(bazi["directInfo"], "出生后6年2个月20天0小时起运");
        assert_eq!(bazi["directTime"], "1996-08-07 15:19:38");
        assert_eq!(bazi["wuxingStat"]["cangVersion"], "fenye");
        assert_eq!(bazi["fourColumns"]["tianyiSchool"], "ziping");
        assert_eq!(result["params"], request["params"]);

        request["params"]["options"]["dayunPrecision"] = json!("unknown");
        assert_eq!(calculate(&request).0, 400);
    }

    #[test]
    fn pre_common_era_keeps_the_legacy_calculation() {
        let mut request = beijing();
        request["params"]["options"] = json!({"ad":0});
        assert_eq!(
            super::calculate(&request).1["result"],
            crate::calculate(&request).1["result"]
        );
        assert_eq!(super::calculate(&request).0, 200);
    }
}
