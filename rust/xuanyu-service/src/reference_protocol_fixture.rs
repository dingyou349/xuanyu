//! Original request archives paired with the complete responses of the reviewed release.
use super::reference_release_replay::{active_release, hex_sha};
use super::{request_on, GzDecoder, Method, StatusCode, Value};
use serde::Deserialize;
use std::{collections::BTreeMap, io::Read, sync::OnceLock};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Release {
    version: u32,
    reference_revision: String,
    coverage_sha256: String,
    fixtures: BTreeMap<String, Recording>,
}

#[derive(Deserialize)]
pub(super) struct Recording {
    suite: String,
    cases: BTreeMap<String, BTreeMap<String, Case>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Case {
    source_case: String,
    request_sha256: String,
    decoded_sha256: String,
    pub http_status: u16,
    splice: Option<(usize, String, usize)>,
    pub controlled_request: Option<String>,
    first_on_worker: Option<String>,
}

pub(super) fn recording(bytes: &[u8], suite: &str) -> &'static Recording {
    static FIXTURE: OnceLock<Release> = OnceLock::new();
    let fixture = FIXTURE.get_or_init(|| {
        let active = active_release();
        let mut decoded = Vec::new();
        GzDecoder::new(&include_bytes!("../test-data/reference-protocols.json.gz")[..])
            .read_to_end(&mut decoded)
            .unwrap();
        assert_eq!(hex_sha(&decoded), active["protocolFixtureDecodedSha256"]);
        let release: Release = serde_json::from_slice(&decoded).unwrap();
        assert_eq!(release.version, 1);
        assert_eq!(release.reference_revision, active["referenceRevision"]);
        assert_eq!(release.coverage_sha256, active["coverageSha256"]);
        release
    });
    let file = fixture
        .fixtures
        .get(&hex_sha(bytes))
        .expect("unreviewed original recording");
    assert_eq!(file.suite, suite);
    file
}

impl Recording {
    pub fn case(&self, row: &Value) -> &Case {
        &self.cases[row["endpoint"].as_str().unwrap()][row["id"].as_str().unwrap()]
    }

    pub fn len(&self) -> usize {
        self.cases.values().map(BTreeMap::len).sum()
    }
}

impl Case {
    pub fn input_and_expected<'a>(&'a self, row: &'a Value) -> (&'a str, Value) {
        let original = row["requestText"].as_str().unwrap();
        assert_eq!(hex_sha(original.as_bytes()), row["requestSha256"]);
        let input = self.controlled_request.as_deref().unwrap_or(original);
        assert_eq!(
            hex_sha(input.as_bytes()),
            self.request_sha256,
            "{}",
            self.source_case
        );

        let old = row["decodedText"].as_str().unwrap();
        let rebuilt;
        let text = if let Some((head, insert, tail)) = &self.splice {
            let suffix = old
                .len()
                .checked_sub(*tail)
                .expect("invalid reference suffix");
            assert!(*head <= suffix);
            rebuilt = format!("{}{}{}", &old[..*head], insert, &old[suffix..]);
            rebuilt.as_str()
        } else {
            old
        };
        assert_eq!(
            hex_sha(text.as_bytes()),
            self.decoded_sha256,
            "{}",
            self.source_case
        );
        (input, serde_json::from_str(text).unwrap())
    }

    pub async fn request(
        &self,
        app: &axum::Router,
        route: &str,
        input: &str,
        gateway: bool,
    ) -> (StatusCode, Value) {
        if self.first_on_worker.is_some() {
            // This recording was independently reproduced as the first request
            // of a source worker. A new router starts with a fresh worker pool.
            return post_recorded_request(&crate::app(), route, input, gateway).await;
        }
        post_recorded_request(app, route, input, gateway).await
    }
}

/// Keep the exact recorded input bytes, including number spelling on the gateway.
pub(super) async fn post_recorded_request(
    app: &axum::Router,
    route: &str,
    input: &str,
    gateway: bool,
) -> (StatusCode, Value) {
    let (path, body) = if gateway {
        let target = serde_json::to_string(route).unwrap();
        (
            "/api/v1/predict/native".to_owned(),
            format!(r#"{{"endpoint":{target},"params":{input}}}"#),
        )
    } else {
        (format!("/api/v1/{route}"), input.to_owned())
    };
    request_on(app.clone(), Method::POST, &path, Some(body)).await
}
