use axum::{
    extract::rejection::JsonRejection,
    http::StatusCode,
    response::{IntoResponse, Response},
    Extension, Json,
};
use serde_json::{json, Value};
use crate::reference_techniques::Admission;

fn calculate(body: &Value) -> (u16, Value) {
    use chrono::Datelike;
    xuanyu_contract::calculation_endpoints::bazi_workbench(
        body, &super::now_rfc3339(), chrono::Local::now().year(), super::calculate,
    )
}

pub(crate) async fn handler(
    Extension(permit): Extension<Admission>,
    body: Result<Json<Value>, JsonRejection>,
) -> Response {
    let Json(body) = match body {
        Ok(body) => body,
        Err(rejection) => return super::json_rejection_response(rejection),
    };
    let (code, result) = match permit.run(move || calculate(&body)).await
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

    fn observed_start_luck(without_luck: bool) -> Value {
        let source: Value = serde_json::from_str(include_str!(
            "../../xuanyu-contract/test-data/calendar-selected-windows-55c75c5.json"
        )).unwrap();
        let case = &source["bazi"]["cases"][usize::from(without_luck)];
        assert_eq!(case["params"]["withoutLuck"], without_luck);
        case.clone()
    }

    #[test]
    fn workbench_matches_the_observed_reference_start_luck_and_validates_options() {
        let mut request = beijing();
        let (code, result) = calculate(&request);
        assert_eq!(code, 200, "{result}");
        assert_eq!(result["result"]["local"], true);
        let bazi = &result["result"]["bazi"];
        // The current workbench displays solar time but starts luck on the civil clock.
        let observed = observed_start_luck(false);
        assert_eq!(bazi["nongli"]["solarTime"], observed["solarTime"]);
        assert_eq!(bazi["directInfo"], observed["directInfo"]);
        assert_eq!(bazi["directTime"], observed["directTime"]);
        assert_eq!(bazi["wuxingStat"]["cangVersion"], "fenye");
        assert_eq!(bazi["fourColumns"]["tianyiSchool"], "ziping");
        assert_eq!(result["params"], request["params"]);

        request["params"]["options"]["dayunPrecision"] = json!("unknown");
        assert_eq!(calculate(&request).0, 400);
    }

    #[test]
    fn workbench_omits_luck_tables_on_request() {
        let mut request = beijing();
        request["params"]["options"]["withoutLuck"] = json!(true);
        let (status, result) = calculate(&request);
        assert_eq!(status, 200, "{result}");
        let bazi = &result["result"]["bazi"];
        for key in ["direction", "mainDirection", "smallDirection"] {
            assert_eq!(bazi[key], json!([]), "{key}");
        }
        let observed = observed_start_luck(true);
        assert_eq!(bazi["directTime"], observed["directTime"]);
        assert_eq!(bazi["directInfo"], observed["directInfo"]);
        assert_eq!(bazi["nongli"]["solarTime"], observed["solarTime"]);
        assert_eq!(bazi["fourColumns"]["tianyiSchool"], "ziping");
        assert_eq!(result["params"], request["params"]);

        request["params"]["options"]["withoutLuck"] = json!("yes");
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
