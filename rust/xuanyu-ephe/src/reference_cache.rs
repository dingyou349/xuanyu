//! The original Python process memoizes flatlib fixed-star reads and heliacal
//! searches. A hit skips the Swiss call, including its effect on the next call.
use super::EphemerisSession;
use std::collections::{HashMap, VecDeque};
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard, OnceLock};

const STAR_LIMIT: usize = 8192;
const PHASIS_LIMIT: usize = 512;

#[derive(PartialEq, Eq, Hash)]
struct StarKey {
    star: String,
    jd: u64,
    flags: i32,
    sidereal: Option<(i32, u64, u64)>,
}

#[derive(PartialEq, Eq)]
struct PhasisKey {
    object: String,
    jd: u64,
    longitude: u64,
    latitude: u64,
}

#[derive(Default)]
struct SourceCache {
    path: PathBuf,
    stars: HashMap<StarKey, [f64; 6]>,
    events: VecDeque<(PhasisKey, Option<&'static str>)>,
}

static CACHE: OnceLock<Mutex<SourceCache>> = OnceLock::new();

#[cfg(target_arch = "wasm32")]
pub(super) fn reset() {
    if let Some(cache) = CACHE.get() {
        *cache.lock().unwrap_or_else(|p| p.into_inner()) = SourceCache::default();
    }
}

fn float_key(value: f64) -> u64 {
    if value == 0.0 {
        0
    } else {
        value.to_bits()
    }
}

fn rounded_key(value: f64, places: usize) -> u64 {
    // Python round(float, ndigits) rounds the binary value to decimal places.
    // Multiplying by a power of ten first can create a spurious halfway case.
    float_key(format!("{value:.places$}").parse::<f64>().unwrap())
}

impl EphemerisSession {
    fn source_cache(&self) -> MutexGuard<'static, SourceCache> {
        let mut cache = CACHE
            .get_or_init(Mutex::default)
            .lock()
            .unwrap_or_else(|p| p.into_inner());
        if cache.path != self.data_path {
            *cache = SourceCache {
                path: self.data_path.clone(),
                ..SourceCache::default()
            };
        }
        cache
    }

    /// flatlib.swe._fixstarUtCached. Direct Swiss callers still use fixed_star.
    fn flatlib_fixed_star(&self, jd: f64, star: &str, flags: i32) -> Result<[f64; 6], String> {
        let mode = self.sidereal_context;
        let key = StarKey {
            star: star.to_owned(),
            jd: float_key(jd),
            flags,
            sidereal: self
                .explicit_sidereal
                .then(|| (mode.mode, float_key(mode.t0), float_key(mode.ayan_t0))),
        };
        if let Some(&position) = self.source_cache().stars.get(&key) {
            return Ok(position);
        }
        let position = self.fixed_star(jd, star, flags)?;
        let mut cache = self.source_cache();
        if cache.stars.len() >= STAR_LIMIT {
            cache.stars.clear();
        }
        cache.stars.insert(key, position);
        Ok(position)
    }

    /// Both flatlib fixed-star serializers request ecliptic then true-of-date equatorial coordinates.
    pub fn flatlib_star_coordinates(
        &self,
        jd: f64,
        star: &str,
        flags: i32,
    ) -> Result<([f64; 6], [f64; 6]), String> {
        let position = self.flatlib_fixed_star(jd, star, flags)?;
        let equatorial =
            self.flatlib_fixed_star(jd, star, (flags & !super::SIDEREAL) | super::EQUATORIAL)?;
        Ok((position, equatorial))
    }

    /// heliacal_window.phasis_event caches both a found event and its absence.
    pub fn cached_phasis_event(
        &self,
        object: &str,
        jd: f64,
        longitude: f64,
        latitude: f64,
        search: impl FnOnce() -> Option<&'static str>,
    ) -> Option<&'static str> {
        let key = PhasisKey {
            object: object.to_owned(),
            jd: rounded_key(jd, 7),
            longitude: rounded_key(longitude, 6),
            latitude: rounded_key(latitude, 6),
        };
        {
            let mut cache = self.source_cache();
            if let Some(i) = cache.events.iter().position(|(saved, _)| saved == &key) {
                let entry = cache.events.remove(i).unwrap();
                let value = entry.1;
                cache.events.push_back(entry);
                return value;
            }
        }
        let value = search();
        let mut cache = self.source_cache();
        if cache.events.len() == PHASIS_LIMIT {
            cache.events.pop_front();
        }
        cache.events.push_back((key, value));
        value
    }
}
