//! Stateful compatibility for the StarQue Java BaZi pattern controller.
use axum::{
    extract::{rejection::JsonRejection, State},
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Extension, Json,
};
use chrono::{FixedOffset, Utc};
use xuanyu_bazi::inverse_bazi::validate_pillars;
use xuanyu_ephe::java_parameters::integer;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;

use crate::{
    storage::{Storage, StoreError},
    storage_api::storage_error,
    AppState,
};

const ATTRIBUTES: [(&str, u8); 6] = [
    ("配偶数", 0),
    ("有孩子", 1),
    ("有儿子", 1),
    ("易受伤", 1),
    ("易生病", 1),
    ("易牢狱", 1),
];
const PILLARS: [&str; 4] = ["year", "month", "date", "time"];

#[derive(Clone, Copy)]
enum Operation {
    Read { readonly: bool },
    Refresh { gender: Option<i64> },
    Initialize,
}

#[derive(Clone, Copy)]
enum Role {
    Anonymous,
    User,
    Admin,
}

#[derive(Clone)]
pub(crate) enum PatternAccess {
    Disabled,
    Local {
        user: Option<[u8; 32]>,
        admin: Option<[u8; 32]>,
    },
}

impl PatternAccess {
    pub(crate) fn for_listener(loopback: bool) -> Self {
        if !loopback {
            return Self::Disabled;
        }
        Self::local(
            std::env::var("XUANYU_HEADLESS_TOKEN").ok().as_deref(),
            std::env::var("XUANYU_HEADLESS_ADMIN_TOKEN").ok().as_deref(),
        )
        .unwrap_or(Self::Local {
            user: None,
            admin: None,
        })
    }

    pub(crate) fn local(user: Option<&str>, admin: Option<&str>) -> Result<Self, String> {
        let user = user.filter(|key| !key.is_empty());
        let admin = admin.filter(|key| !key.is_empty());
        if (user.is_some() && user == admin)
            || [user, admin].into_iter().flatten().any(|key| {
                !(24..=512).contains(&key.len())
                    || !key.bytes().all(|byte| (b'!'..=b'~').contains(&byte))
            })
        {
            return Err(
                "BaZi pattern service requires distinct, valid local tool and admin tokens".into(),
            );
        }
        Ok(Self::Local {
            user: user.map(|key| Sha256::digest(key.as_bytes()).into()),
            admin: admin.map(|key| Sha256::digest(key.as_bytes()).into()),
        })
    }

    pub(crate) fn has_local_credential(&self, headers: &HeaderMap) -> bool {
        matches!(self.role(headers), Some(Role::User | Role::Admin))
    }

    fn role(&self, headers: &HeaderMap) -> Option<Role> {
        let Self::Local { user, admin } = self else {
            return None;
        };
        let mut headers = headers.get_all(header::AUTHORIZATION).iter();
        let Some(token) = headers
            .next()
            .and_then(|value| value.to_str().ok())
            .and_then(|value| value.strip_prefix("Bearer "))
            .filter(|_| headers.next().is_none())
        else {
            return Some(Role::Anonymous);
        };
        let hash: [u8; 32] = Sha256::digest(token.as_bytes()).into();
        if admin.as_ref().is_some_and(|value| hash.ct_eq(value).into()) {
            Some(Role::Admin)
        } else if user.as_ref().is_some_and(|value| hash.ct_eq(value).into()) {
            Some(Role::User)
        } else {
            Some(Role::Anonymous)
        }
    }
}

fn pattern_reply(status: StatusCode, code: u32, result: Value) -> Response {
    (
        status,
        [(header::CACHE_CONTROL, "no-store")],
        Json(json!({"ResultCode": code, "Result": result})),
    )
        .into_response()
}

fn required_pillars(body: &Value) -> Result<[String; 4], (u32, &'static str)> {
    const MISSING: [&str; 4] = [
        "miss.year.ganzi",
        "miss.month.ganzi",
        "miss.date.ganzi",
        "miss.time.ganzi",
    ];
    let text = PILLARS.map(|key| {
        let value = body.get(key).or_else(|| {
            body.as_object()?
                .iter()
                .find_map(|(name, value)| name.eq_ignore_ascii_case(key).then_some(value))
        });
        match value {
            None | Some(Value::Null) => String::new(),
            Some(Value::Array(items)) if items.is_empty() => String::new(),
            Some(Value::String(text)) => text.clone(),
            Some(value) => value.to_string(),
        }
    });
    if let Some(index) = text.iter().position(String::is_empty) {
        return Err((2_000_001 + index as u32, MISSING[index]));
    }
    Ok(text)
}

fn set_timestamp(record: &mut Value) {
    let now = Utc::now();
    let zone = FixedOffset::east_opt(8 * 3600).expect("UTC+08:00 is valid");
    record["tm"] = json!(now.timestamp_millis());
    record["tmStr"] = json!(now
        .with_timezone(&zone)
        .format("%Y-%m-%d %H:%M:%S")
        .to_string());
}

async fn patterns(
    storage: &Storage,
    columns: [&str; 4],
    operation: Operation,
) -> Result<Value, StoreError> {
    let _gate = storage.write_gate.lock().await;
    let mut tx = storage.pool.begin_with("BEGIN IMMEDIATE").await?;
    let mut result = json!({});
    let pillars = columns.concat();
    let [year, month, date, time] = columns;
    for (field, name, code) in [("Male", "男", 1), ("Female", "女", 0)] {
        if let Operation::Refresh {
            gender: Some(selected),
        } = operation
        {
            if selected != code {
                continue;
            }
        }
        let key = format!("{name}{pillars}");
        let stored = sqlx::query_scalar::<_, String>(
            "SELECT record_json FROM bazi_pattern_records WHERE id = ?",
        )
        .bind(&key)
        .fetch_optional(&mut *tx)
        .await?;
        if matches!(operation, Operation::Initialize) && stored.is_some() {
            continue;
        }
        let mut record: Value = match &stored {
            Some(raw) => serde_json::from_str(raw)
                .map_err(|_| StoreError::Invalid("invalid stored BaZi pattern record".into()))?,
            None => {
                let mut record = json!({"year":year,"month":month,"date":date,"time":time,
                    "性别":name,"描述":null,"格局":null,"格局码":-1,"格局成立":-1,"格局级别":-1});
                for (attribute, _) in ATTRIBUTES {
                    record[attribute] = json!(-1);
                }
                record
            }
        };
        if matches!(operation, Operation::Refresh { .. }) || stored.is_none() {
            // In 3.15, the legacy update derives its values from the stored
            // record. A successful request refreshes the selected timestamp.
            set_timestamp(&mut record);
            sqlx::query(
                "INSERT INTO bazi_pattern_records(id, record_json) VALUES (?, ?) \
                ON CONFLICT(id) DO UPDATE SET record_json = excluded.record_json",
            )
            .bind(&key)
            .bind(record.to_string())
            .execute(&mut *tx)
            .await?;
        }
        if matches!(operation, Operation::Read { .. }) {
            if stored.is_some() {
                record["_id"] = json!(key);
                record["_expires_"] = json!(0);
            }
            result[field] = record;
        }
    }
    tx.commit().await?;
    if let Operation::Read { readonly } = operation {
        result["Attributes"] = json!(ATTRIBUTES.map(|(key, kind)| json!({"key":key,"type":kind})));
        result["readonly"] = json!(u8::from(readonly));
    }
    Ok(result)
}

pub(crate) fn pattern_chart_storage<'a>(
    state: &'a AppState,
    access: Option<&PatternAccess>,
    endpoint: Option<&str>,
) -> Option<&'a Storage> {
    if matches!(access, Some(PatternAccess::Disabled))
        || !matches!(
            endpoint,
            Some("reference/java/bazi/birth" | "reference/java/bazi/direct" | "bazi/birth")
        )
    {
        return None;
    }
    state.storage.as_ref()
}

pub(super) async fn remember_chart(storage: &Storage, response: &Value) -> Result<(), StoreError> {
    let columns = &response["Result"]["bazi"]["fourColumns"];
    let pillars = ["year", "month", "day", "time"]
        .map(|column| columns[column]["ganzi"].as_str().unwrap_or_default());
    if validate_pillars(pillars).is_ok() {
        patterns(storage, pillars, Operation::Initialize).await?;
    }
    Ok(())
}

async fn handle(
    state: AppState,
    access: Option<Extension<PatternAccess>>,
    headers: HeaderMap,
    body: Result<Json<Value>, JsonRejection>,
    write: bool,
) -> Response {
    let role = match access {
        Some(Extension(access)) => match access.role(&headers) {
            Some(role) => role,
            None => return crate::not_found().await.into_response(),
        },
        None => Role::Anonymous,
    };
    let Json(body) = match body {
        Ok(body) => body,
        Err(rejection) => return crate::json_rejection_response(rejection),
    };
    let internal_error = StatusCode::INTERNAL_SERVER_ERROR;
    let columns = match required_pillars(&body) {
        Ok(columns) => columns,
        Err((code, message)) => return pattern_reply(internal_error, code, json!(message)),
    };
    if write {
        match role {
            Role::Anonymous => {
                return pattern_reply(internal_error, 2_000_005, json!("must.login"))
            }
            Role::User => return pattern_reply(internal_error, 2_000_006, json!("no.priviliege")),
            Role::Admin => {}
        }
    }
    if let Err(error) = validate_pillars(columns.each_ref().map(String::as_str)) {
        return pattern_reply(internal_error, 9999, json!(error));
    }
    let Some(storage) = &state.storage else {
        return storage_error(StoreError::StorageNotReady);
    };
    let operation = if write {
        let gender = body
            .get("性别")
            .map(|value| i64::from(integer(Some(value), 1) != 0));
        Operation::Refresh { gender }
    } else {
        Operation::Read {
            readonly: !matches!(role, Role::Admin),
        }
    };
    match patterns(storage, columns.each_ref().map(String::as_str), operation).await {
        Ok(result) => pattern_reply(StatusCode::OK, 0, result),
        Err(error) => storage_error(error),
    }
}

pub(super) async fn query(
    State(state): State<AppState>,
    access: Option<Extension<PatternAccess>>,
    headers: HeaderMap,
    body: Result<Json<Value>, JsonRejection>,
) -> Response {
    handle(state, access, headers, body, false).await
}

pub(super) async fn update(
    State(state): State<AppState>,
    access: Option<Extension<PatternAccess>>,
    headers: HeaderMap,
    body: Result<Json<Value>, JsonRejection>,
) -> Response {
    handle(state, access, headers, body, true).await
}
