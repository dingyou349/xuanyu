//! Offline asset and local data directory discovery for `xuanyu-mcp`.

use std::env;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Default)]
pub struct PathOverrides {
    pub resources_dir: Option<PathBuf>,
    pub ephe_dir: Option<PathBuf>,
    pub dianji_dir: Option<PathBuf>,
    pub xuanshi_dir: Option<PathBuf>,
    pub astrodata_path: Option<PathBuf>,
    pub data_dir: Option<PathBuf>,
}

#[derive(Debug, Clone)]
pub struct ResolvedPaths {
    pub ephe_dir: Option<PathBuf>,
    pub dianji_dir: Option<PathBuf>,
    pub xuanshi_dir: Option<PathBuf>,
    pub astrodata_path: Option<PathBuf>,
    pub cache_dir: PathBuf,
    pub data_dir: PathBuf,
    pub archive_db: PathBuf,
}

fn non_empty_env(name: &str) -> Option<PathBuf> {
    env::var_os(name)
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
}

fn is_valid_ephe_dir(path: &Path) -> bool {
    path.is_dir() && (path.join("sepl_18.se1").is_file() || path.join("seas_18.se1").is_file())
}

fn is_valid_dianji_dir(path: &Path) -> bool {
    if path
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("sqlite"))
    {
        path.is_file()
    } else {
        path.join("dianji.sqlite").is_file()
    }
}

fn is_valid_xuanshi_dir(path: &Path) -> bool {
    path.join("public_data.sqlite").is_file() && path.join("editorial.sqlite").is_file()
}

fn is_valid_astrodata_path(path: &Path) -> bool {
    if path.is_file() {
        return true;
    }
    if path.is_dir() {
        return path.join("astrodata-aa.sqlite").is_file()
            || path.join("astrodata-aa.sqlite.gz").is_file();
    }
    false
}

fn normalize_astrodata_file(path: PathBuf) -> Option<PathBuf> {
    if path.is_file() {
        return Some(path);
    }
    if path.is_dir() {
        let plain = path.join("astrodata-aa.sqlite");
        if plain.is_file() {
            return Some(plain);
        }
        let gz = path.join("astrodata-aa.sqlite.gz");
        if gz.is_file() {
            return Some(gz);
        }
    }
    None
}

fn candidate_roots(resources_override: Option<&Path>) -> Vec<PathBuf> {
    let mut roots = Vec::new();
    if let Some(res) = resources_override {
        roots.push(res.to_path_buf());
    }
    if let Some(env_res) = non_empty_env("XUANYU_RESOURCES_DIR") {
        if !roots.contains(&env_res) {
            roots.push(env_res);
        }
    }
    if let Ok(exe) = env::current_exe() {
        let mut cursor = exe.parent().map(Path::to_path_buf);
        for _ in 0..5 {
            if let Some(dir) = cursor {
                if !roots.contains(&dir) {
                    roots.push(dir.clone());
                }
                cursor = dir.parent().map(Path::to_path_buf);
            }
        }
    }
    if let Ok(cwd) = env::current_dir() {
        let mut cursor = Some(cwd);
        for _ in 0..4 {
            if let Some(dir) = cursor {
                if !roots.contains(&dir) {
                    roots.push(dir.clone());
                }
                cursor = dir.parent().map(Path::to_path_buf);
            }
        }
    }
    #[cfg(target_os = "windows")]
    {
        if let Some(local_app_data) = non_empty_env("LOCALAPPDATA") {
            for name in ["玄语", "Xuanyu"] {
                let candidate = local_app_data.join(name);
                if !roots.contains(&candidate) {
                    roots.push(candidate);
                }
            }
        }
    }
    let manifest_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .and_then(Path::parent)
        .map(Path::to_path_buf);
    if let Some(root) = manifest_root {
        if !roots.contains(&root) {
            roots.push(root);
        }
    }
    roots
}

fn find_first<F>(
    explicit: Option<PathBuf>,
    env_key: &str,
    roots: &[PathBuf],
    suffixes: &[&str],
    valid: F,
) -> Option<PathBuf>
where
    F: Fn(&Path) -> bool,
{
    if let Some(path) = explicit {
        return valid(&path).then_some(path);
    }
    if let Some(path) = non_empty_env(env_key) {
        return valid(&path).then_some(path);
    }
    for root in roots {
        for suffix in suffixes {
            let candidate = if suffix.is_empty() {
                root.clone()
            } else {
                root.join(suffix)
            };
            if valid(&candidate) {
                return Some(candidate);
            }
        }
    }
    None
}

fn default_cache_dir(data_dir: &Path) -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        if let Some(local) = non_empty_env("LOCALAPPDATA") {
            return local.join("app.xuanyu.client").join("cache");
        }
    }
    #[cfg(target_os = "macos")]
    {
        if let Some(home) = non_empty_env("HOME") {
            return home
                .join("Library")
                .join("Caches")
                .join("app.xuanyu.client");
        }
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        if let Some(xdg) = non_empty_env("XDG_CACHE_HOME") {
            return xdg.join("xuanyu");
        }
        if let Some(home) = non_empty_env("HOME") {
            return home.join(".cache").join("xuanyu");
        }
    }
    data_dir.join("cache")
}

pub fn resolve_paths(overrides: &PathOverrides) -> ResolvedPaths {
    let roots = candidate_roots(overrides.resources_dir.as_deref());

    let ephe_dir = find_first(
        overrides.ephe_dir.clone(),
        "XUANYU_EPHE_PATH",
        &roots,
        &["resources/ephe", "ephe", "web/src-tauri/resources/ephe"],
        is_valid_ephe_dir,
    );

    let dianji_dir = find_first(
        overrides.dianji_dir.clone(),
        "XUANYU_DIANJI_DATA_DIR",
        &roots,
        &[
            "resources/dianji",
            "dianji",
            "rust/xuanyu-core/resources/dianji",
        ],
        is_valid_dianji_dir,
    );

    let xuanshi_dir = find_first(
        overrides.xuanshi_dir.clone(),
        "XUANYU_XUANSHI_DATA_DIR",
        &roots,
        &[
            "resources/xuanshi",
            "xuanshi",
            "rust/xuanyu-core/resources/xuanshi",
        ],
        is_valid_xuanshi_dir,
    );

    let astrodata_raw = find_first(
        overrides.astrodata_path.clone(),
        "XUANYU_ASTRODATA_PATH",
        &roots,
        &[
            "resources/astrodata/astrodata-aa.sqlite",
            "resources/astrodata/astrodata-aa.sqlite.gz",
            "astrodata/astrodata-aa.sqlite",
            "astrodata/astrodata-aa.sqlite.gz",
            "web/public/astrodata/astrodata-aa.sqlite",
            "web/public/astrodata/astrodata-aa.sqlite.gz",
        ],
        is_valid_astrodata_path,
    );
    let astrodata_path = astrodata_raw.and_then(normalize_astrodata_file);

    let data_dir = overrides
        .data_dir
        .clone()
        .or_else(|| non_empty_env("XUANYU_DATA_DIR"))
        .unwrap_or_else(xuanyu_service::storage::default_data_dir);

    let cache_dir = default_cache_dir(&data_dir);
    let archive_db = data_dir.join(xuanyu_service::storage::DB_FILE);

    ResolvedPaths {
        ephe_dir,
        dianji_dir,
        xuanshi_dir,
        astrodata_path,
        cache_dir,
        data_dir,
        archive_db,
    }
}

/// Apply discovered paths before launching worker threads or async tasks.
/// Must be called early on the main thread before Tokio starts.
pub fn apply_process_environment(paths: &ResolvedPaths) -> Result<(), String> {
    if let Some(ref ephe) = paths.ephe_dir {
        env::set_var("XUANYU_EPHE_PATH", ephe);
        if let Err(err) = xuanyu_ephe::set_data_path(ephe.clone()) {
            if !err.contains("already configured") {
                return Err(format!("配置瑞士星历路径失败: {err}"));
            }
        }
    }
    if let Some(ref dianji) = paths.dianji_dir {
        env::set_var("XUANYU_DIANJI_DATA_DIR", dianji);
    }
    if let Some(ref xuanshi) = paths.xuanshi_dir {
        env::set_var("XUANYU_XUANSHI_DATA_DIR", xuanshi);
    }
    if let Some(ref astro) = paths.astrodata_path {
        env::set_var("XUANYU_ASTRODATA_PATH", astro);
    }
    env::set_var("XUANYU_DATA_DIR", &paths.data_dir);
    Ok(())
}

/// Locate the repository root when running from a source checkout.
pub fn find_workspace_root() -> Option<PathBuf> {
    for root in candidate_roots(None) {
        if root.join("Cargo.toml").is_file() && root.join("rust/xuanyu-mcp/Cargo.toml").is_file() {
            return Some(root);
        }
    }
    None
}
