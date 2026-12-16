//! Sparse changes witnessed twice on the pinned reference. The input ledger
//! covers unchanged rows too, including the historical controlled JingJue draw.
use super::reference_release_replay::hex_sha;
use flate2::read::GzDecoder;
use serde_json::Value;
use std::{collections::HashSet, io::Read, sync::OnceLock};

fn fixture() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let bytes = include_bytes!("../test-data/reference-service-v3161-delta.json.gz");
        let mut raw = Vec::new();
        GzDecoder::new(&bytes[..]).read_to_end(&mut raw).unwrap();
        assert_eq!(hex_sha(&raw), "PENDING_ORIGINAL_CAPTURE");
        let data: Value = serde_json::from_slice(&raw).unwrap();
        assert_eq!(data["version"], 1);
        assert_eq!(
            data["referenceRevision"],
            "3ce47211ae9a433cc4a621d9c0496c980a8a4750"
        );
        assert_eq!(
            data["coverageSha256"],
            "d70eb123689c7d479d6e275f2f8b32287a1773d832e279be40400240fc5e39d6"
        );
        let reports = data["sourceReports"].as_array().unwrap();
        assert_eq!(reports.len(), 2);
        assert_ne!(reports[0], reports[1]);
        data
    })
}

pub(super) struct Suite {
    suite: &'static Value,
    ledger: String,
    seen: HashSet<String>,
}

impl Suite {
    pub(super) fn new(name: &str) -> Self {
        Self {
            suite: &fixture()["suites"][name],
            ledger: String::new(),
            seen: HashSet::new(),
        }
    }

    pub(super) fn archive(&mut self, bytes: &[u8]) {
        self.ledger.push_str(&hex_sha(bytes));
    }

    pub(super) fn apply(
        &mut self,
        language: &str,
        row: &Value,
        input: &str,
        prior_status: u16,
        expected: &mut Value,
    ) -> u16 {
        let key = format!(
            "{language}-direct|{}|{}",
            row["endpoint"].as_str().unwrap(),
            row["id"].as_str().unwrap()
        );
        assert!(
            self.seen.insert(key.clone()),
            "duplicate service case {key}"
        );
        let sha = hex_sha(input.as_bytes());
        self.ledger.push_str(&format!("{key}|{sha}\n"));
        let Some(record) = self.suite["cases"].get(&key) else {
            return prior_status;
        };
        assert_eq!(record["requestSha256"], sha, "changed input {key}");
        for edit in record["changes"].as_array().unwrap() {
            let mut target = &mut *expected;
            let (field, parents) = edit[1]
                .as_array()
                .unwrap()
                .split_last()
                .expect("field-level change");
            for component in parents {
                target = child(target, component);
            }
            match edit[0].as_str().unwrap() {
                "set" => *child(target, field) = edit[2].clone(),
                "add" => {
                    let prior = target
                        .as_object_mut()
                        .unwrap()
                        .insert(field.as_str().unwrap().to_owned(), edit[2].clone());
                    assert!(prior.is_none(), "field already exists: {key} {}", edit[1]);
                }
                "remove" => {
                    target
                        .as_object_mut()
                        .unwrap()
                        .remove(field.as_str().unwrap())
                        .expect("missing old field");
                }
                _ => panic!("unsupported original response change for {key}"),
            }
        }
        if let Some(status) = record.get("httpStatus") {
            assert_eq!(record["oldStatus"], prior_status, "old HTTP status {key}");
            u16::try_from(status.as_u64().unwrap()).unwrap()
        } else {
            prior_status
        }
    }

    pub(super) fn finish(self) {
        assert_eq!(self.suite["count"], self.seen.len());
        assert_eq!(self.suite["ledgerSha256"], hex_sha(self.ledger.as_bytes()));
        for key in self.suite["cases"].as_object().unwrap().keys() {
            assert!(
                self.seen.contains(key),
                "unconsumed original response change {key}"
            );
        }
    }
}

fn child<'a>(target: &'a mut Value, component: &Value) -> &'a mut Value {
    if let Some(name) = component.as_str() {
        target.get_mut(name).expect("historical field")
    } else {
        target
            .get_mut(component.as_u64().unwrap() as usize)
            .expect("historical array index")
    }
}
