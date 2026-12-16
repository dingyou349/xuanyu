//! Source `PerChart.setupPhasis` calls and their per-chart results.
//!
//! Heliacal searches are observable Swiss operations in a Fast request, so
//! they have to run while constructing the chart, in source object order.
//! The typed cache lets the later PerChart serializer reuse those results
//! without adding implementation-only fields to the public chart JSON.

use xuanyu_ephe::EphemerisSession;
use serde_json::Value;

const TRADITIONAL_ORDER: [&str; 5] = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"];

fn arcus_visionis(id: &str) -> Option<f64> {
    Some(match id {
        "Mercury" => 10.0,
        "Venus" => 5.0,
        "Mars" => 11.5,
        "Jupiter" => 10.0,
        "Saturn" => 11.0,
        _ => return None,
    })
}

#[derive(Clone, Debug)]
struct PlanetInput {
    id: String,
    lon: f64,
}

/// Positions before the display-oriented longitude sort.
pub struct SourcePhasisInputs {
    sun_lon: f64,
    planets: Vec<PlanetInput>,
}

/// Follow `setupPlanets`' input order: custom object order in modern mode,
/// and `LIST_OBJECTS_TRADITIONAL` order in traditional mode.
pub fn source_inputs(objects: &[Value], traditional: bool) -> Option<SourcePhasisInputs> {
    source_inputs_with_sun(objects, None, traditional)
}

/// Build setup inputs when the public object list hides Sun. The original
/// PerChart still retains its real Sun in the pre-variant object batch.
pub fn source_inputs_with_sun(
    objects: &[Value], fallback_sun_lon: Option<f64>, traditional: bool,
) -> Option<SourcePhasisInputs> {
    let sun_lon = objects
        .iter()
        .find(|o| o["id"] == "Sun")
        .and_then(|object| object["lon"].as_f64())
        .or(fallback_sun_lon.filter(|value| value.is_finite()))?;
    let planet = |object: &Value| {
        let id = object["id"].as_str()?;
        arcus_visionis(id)?;
        Some(PlanetInput {
            id: id.to_owned(),
            lon: object["lon"].as_f64()?,
        })
    };
    let planets = if traditional {
        TRADITIONAL_ORDER
            .iter()
            .filter_map(|id| objects.iter().find(|o| o["id"] == *id).and_then(planet))
            .collect()
    } else {
        objects.iter().filter_map(planet).collect()
    };
    Some(SourcePhasisInputs { sun_lon, planets })
}

#[derive(Clone, Debug)]
struct CachedPlanet {
    input: PlanetInput,
    // None means deferred; Some(None) means a completed search found no event.
    event: Option<Option<&'static str>>,
}

/// Results tied to the exact chart geometry used by the source computation.
#[derive(Clone, Debug)]
pub struct SourcePhasisCache {
    jd: f64,
    latitude: f64,
    longitude: f64,
    sun_lon: f64,
    planets: Vec<CachedPlanet>,
}

impl SourcePhasisCache {
    /// `Some(None)` is a valid cached absence; `None` means the geometry or
    /// object has changed and the caller must calculate again.
    pub fn event(
        &self,
        jd: f64,
        latitude: f64,
        longitude: f64,
        id: &str,
        lon: f64,
        sun_lon: f64,
    ) -> Option<Option<&'static str>> {
        if self.jd != jd
            || self.latitude != latitude
            || self.longitude != longitude
            || self.sun_lon != sun_lon
        {
            return None;
        }
        self.planets
            .iter()
            .find(|p| p.input.id == id && p.input.lon == lon)
            .and_then(|p| p.event)
    }

    /// Source solar longitude remains available when the visible chart
    /// intentionally filters Sun from its public object array.
    pub fn solar_lon(&self, jd: f64, latitude: f64, longitude: f64) -> Option<f64> {
        (self.jd == jd && self.latitude == latitude && self.longitude == longitude)
            .then_some(self.sun_lon)
    }
}

fn within_visual_arc(id: &str, lon: f64, sun_lon: f64) -> bool {
    let elong = ((lon - sun_lon + 180.0).rem_euclid(360.0) - 180.0).abs();
    arcus_visionis(id).is_some_and(|arcus| (elong - arcus).abs() <= 5.0)
}

fn search_window(
    jd: f64,
    mut search: impl FnMut(i32) -> Result<f64, String>,
) -> Option<&'static str> {
    for (event, label) in [(1, "morningRising"), (2, "eveningSetting")] {
        if search(event).is_ok_and(|found| (found - jd).abs() <= 7.0) {
            return Some(label);
        }
    }
    None
}

/// Calculate one event using the caller's existing Swiss session.
pub fn event(
    session: &EphemerisSession,
    jd: f64,
    latitude: f64,
    longitude: f64,
    id: &str,
    lon: f64,
    sun_lon: f64,
) -> Option<&'static str> {
    if !within_visual_arc(id, lon, sun_lon) {
        return None;
    }
    session.cached_phasis_event(id, jd, longitude, latitude, || {
        search_window(jd, |event| {
            session
                .heliacal_visibility(
                    jd - 15.0,
                    [longitude, latitude, 0.0],
                    [1013.25, 15.0, 40.0, 0.25],
                    [36.0, 1.0, 0.0, 0.0, 0.0, 0.0],
                    id,
                    event,
                )
                .map(|found| found[0])
        })
    })
}

/// Execute the source searches once and retain only their typed results.
pub fn calculate(
    session: &EphemerisSession,
    jd: f64,
    latitude: f64,
    longitude: f64,
    inputs: SourcePhasisInputs,
    calculate_events: bool,
) -> SourcePhasisCache {
    let sun_lon = inputs.sun_lon;
    let planets = inputs
        .planets
        .into_iter()
        .map(|input| {
            let result = if calculate_events {
                Some(event(session, jd, latitude, longitude, &input.id, input.lon, sun_lon))
            } else {
                None
            };
            CachedPlanet {
                input,
                event: result,
            }
        })
        .collect();
    SourcePhasisCache {
        jd,
        latitude,
        longitude,
        sun_lon,
        planets,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn source_order_and_cache_geometry_are_explicit() {
        let objects = vec![
            json!({"id":"Sun","lon":100.0}),
            json!({"id":"Mars","lon":111.5}),
            json!({"id":"Mercury","lon":110.0}),
        ];
        let modern = source_inputs(&objects, false).unwrap();
        assert_eq!(
            modern
                .planets
                .iter()
                .map(|p| p.id.as_str())
                .collect::<Vec<_>>(),
            ["Mars", "Mercury"]
        );
        let traditional = source_inputs(&objects, true).unwrap();
        assert_eq!(
            traditional
                .planets
                .iter()
                .map(|p| p.id.as_str())
                .collect::<Vec<_>>(),
            ["Mercury", "Mars"]
        );
        let cache = SourcePhasisCache {
            jd: 42.0,
            latitude: 1.0,
            longitude: 2.0,
            sun_lon: 100.0,
            planets: vec![CachedPlanet {
                input: modern.planets[0].clone(),
                event: Some(None),
            }],
        };
        assert_eq!(
            cache.event(42.0, 1.0, 2.0, "Mars", 111.5, 100.0),
            Some(None)
        );
        for (jd, lat, geo_lon, lon, sun_lon) in [
            (43.0, 1.0, 2.0, 111.5, 100.0),
            (42.0, 3.0, 2.0, 111.5, 100.0),
            (42.0, 1.0, 3.0, 111.5, 100.0),
            (42.0, 1.0, 2.0, 112.0, 100.0),
            (42.0, 1.0, 2.0, 111.5, 101.0),
        ] {
            assert_eq!(cache.event(jd, lat, geo_lon, "Mars", lon, sun_lon), None);
        }
    }

    #[test]
    fn fresh_cache_retains_sun_without_marking_events_as_calculated() {
        let objects = vec![json!({"id":"Mercury","lon":110.0})];
        let inputs = source_inputs_with_sun(&objects, Some(100.0), false).unwrap();
        let session = EphemerisSession::new(None).unwrap();
        let deferred = calculate(&session, 42.0, 1.0, 2.0, inputs, false);
        assert_eq!(deferred.solar_lon(42.0, 1.0, 2.0), Some(100.0));
        assert_eq!(deferred.event(42.0, 1.0, 2.0, "Mercury", 110.0, 100.0), None,
            "Fresh must defer the real heliacal query, not cache an absent event");
    }

    #[test]
    fn local_swiss_returns_the_labels_from_the_original_window_cases() {
        // v3.15 test_below_polar_latitude_searches_directly, seed 11:
        // first occurrence of each distinct label in the original 120 cases.
        let session = EphemerisSession::new(None).unwrap();
        let cases = [
            (2481401.424210584, 127.8164289255331, 51.91329817707922,
             181.274850395323, 186.47174312545306, None),
            (2495405.5356527804, 100.1190263555676, 25.179312552915132,
             318.3283435082528, 312.3538310790284, Some("eveningSetting")),
            (2501323.00886544, -29.077021541167483, -34.51486040476158,
             15.526138224179315, 25.902716855955624, Some("morningRising")),
        ];
        for (jd, longitude, latitude, mercury, sun, expected) in cases {
            assert!(within_visual_arc("Mercury", mercury, sun));
            assert_eq!(event(&session, jd, latitude, longitude, "Mercury", mercury, sun), expected);
        }
    }

    #[test]
    fn window_early_return_and_exception_follow_source() {
        assert!(within_visual_arc("Mercury", 110.0, 100.0));
        assert!(!within_visual_arc("Mercury", 130.0, 100.0));
        assert!(!within_visual_arc("Moon", 110.0, 100.0));
        let mut calls = Vec::new();
        assert_eq!(
            search_window(1000.0, |e| {
                calls.push(e);
                Ok(1003.0)
            }),
            Some("morningRising")
        );
        assert_eq!(calls, [1]);
        calls.clear();
        assert_eq!(
            search_window(1000.0, |e| {
                calls.push(e);
                if e == 1 { Err("no heliacal date found".into()) } else { Ok(1004.0) }
            }),
            Some("eveningSetting")
        );
        assert_eq!(calls, [1, 2]);
        assert_eq!(search_window(1000.0, |_| Ok(1008.0)), None);
    }
}
