//! Final map-astrology observations and compatibility of existing callers.
use super::reference_release_replay::{replay, Replay};

#[tokio::test]
async fn geometry_matches_final_http_observations() {
    replay("location/acg", 602, Replay::Map).await;
}

#[tokio::test]
async fn points_match_final_http_observations() {
    replay("location/acgpoint", 102, Replay::Map).await;
}

#[tokio::test]
async fn events_match_final_http_observations() {
    replay("location/acgevent", 92, Replay::Map).await;
}

#[tokio::test]
async fn legacy_consumers_preserve_source_calculations_and_their_own_envelope() {
    replay("location/acg", 4, Replay::LegacyMap).await;
    replay("location/acgpoint", 51, Replay::LegacyMap).await;
    replay("location/acgevent", 46, Replay::LegacyMap).await;
}
