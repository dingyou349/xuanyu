use std::{
    fs::{self, File, OpenOptions},
    io::{self, BufReader, Read, Write},
    os::windows::{ffi::OsStrExt, fs::OpenOptionsExt, process::CommandExt},
    path::{Path, PathBuf},
    process::Command,
    sync::Mutex,
    thread,
    time::Duration,
};

use base64::{engine::general_purpose::STANDARD, Engine};
use chrono::Utc;
use flate2::read::GzDecoder;
use memmap2::MmapOptions;
use minisign_verify::{PublicKey, Signature};
use reqwest::{blocking::Client, header, redirect, StatusCode, Url};
use semver::Version;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{
    utils::{config::BundleType, platform::bundle_type},
    App, AppHandle, Emitter, Manager,
};
use windows::{
    core::{w, PCWSTR},
    Win32::UI::WindowsAndMessaging::{
        MessageBoxW, IDYES, MB_DEFBUTTON2, MB_ICONINFORMATION, MB_YESNO,
    },
};
use winreg::{enums::HKEY_CURRENT_USER, RegKey};

pub type Result<T> = std::result::Result<T, Box<dyn std::error::Error + Send + Sync>>;
const MAX_FEED: u64 = 128 * 1024;
const MAX_ARTIFACT: u64 = 1536 * 1024 * 1024;
const MAX_REDIRECTS: usize = 5;
const BASE_INSTALLER: &str = "windows-update-base.bin";
const PREFS_FILE: &str = "prefs.json";
pub const DEFAULT_OSS_GITHUB_FEED: &str =
    "https://github.com/dingyou349/xuanyu/releases/latest/download/windows-x64-latest.json";

#[derive(Deserialize)]
struct Envelope {
    manifest: String,
    signature: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    schema_version: u64,
    app_id: String,
    target: String,
    #[serde(deserialize_with = "deserialize_version")]
    pub version: Version,
    #[serde(default)]
    pub published_at: Option<String>,
    #[serde(default)]
    pub release_notes: Option<String>,
    installer: Fingerprint,
    full: Asset,
    #[serde(default)]
    deltas: Vec<serde_json::Value>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Delta {
    #[serde(deserialize_with = "deserialize_version")]
    from_version: Version,
    base: Fingerprint,
    payload: Asset,
}

#[derive(Debug, Clone, Deserialize)]
struct Asset {
    file: String,
    #[serde(flatten)]
    fingerprint: Fingerprint,
}

#[derive(Debug, Clone, Deserialize, PartialEq, Eq)]
struct Fingerprint {
    size: u64,
    sha256: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdaterPreferences {
    #[serde(default = "default_true")]
    pub auto_check: bool,
    #[serde(default = "default_source_mode")]
    pub source_mode: String,
    #[serde(default)]
    pub custom_feed_url: String,
    #[serde(default)]
    pub last_checked_at: Option<String>,
}

fn default_true() -> bool {
    true
}

fn default_source_mode() -> String {
    "auto".to_string()
}

impl Default for UpdaterPreferences {
    fn default() -> Self {
        Self {
            auto_check: true,
            source_mode: default_source_mode(),
            custom_feed_url: String::new(),
            last_checked_at: None,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AvailableUpdateInfo {
    pub version: String,
    pub published_at: Option<String>,
    pub release_notes: String,
    pub installer_size_bytes: u64,
    pub full_size_bytes: u64,
    pub can_use_delta: bool,
    pub delta_size_bytes: Option<u64>,
    pub saved_bytes: u64,
    pub saved_percent: u8,
    pub feed_url: String,
    pub staged_ready: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdaterProgress {
    pub phase: String,
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub percent: u8,
    pub using_delta: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdaterStateSnapshot {
    pub supported: bool,
    pub platform: String,
    pub configured: bool,
    pub installed_via_nsis: bool,
    pub current_version: String,
    pub phase: String,
    pub primary_feed_url: String,
    pub mirror_feed_urls: Vec<String>,
    pub preferences: UpdaterPreferences,
    pub available: Option<AvailableUpdateInfo>,
    pub progress: Option<UpdaterProgress>,
    pub error: Option<String>,
}

pub struct UpdaterRuntimeState {
    pub snapshot: Mutex<UpdaterStateSnapshot>,
    staged_release: Mutex<Option<(Manifest, Url, PathBuf)>>,
    busy: Mutex<bool>,
}

impl UpdaterRuntimeState {
    pub fn new(current_version: String, installed_via_nsis: bool) -> Self {
        let primary = compiled_primary_feed().unwrap_or_else(|| DEFAULT_OSS_GITHUB_FEED.to_string());
        let mirrors = compiled_mirror_feeds();
        let configured = compiled_public_key().is_some() && compiled_primary_feed().is_some();
        Self {
            snapshot: Mutex::new(UpdaterStateSnapshot {
                supported: true,
                platform: "windows".to_string(),
                configured,
                installed_via_nsis,
                current_version,
                phase: "idle".to_string(),
                primary_feed_url: primary,
                mirror_feed_urls: mirrors,
                preferences: UpdaterPreferences::default(),
                available: None,
                progress: None,
                error: None,
            }),
            staged_release: Mutex::new(None),
            busy: Mutex::new(false),
        }
    }
}

impl Fingerprint {
    fn validate(&self) -> Result<()> {
        if !(1..=MAX_ARTIFACT).contains(&self.size)
            || self.sha256.len() != 64
            || !self
                .sha256
                .bytes()
                .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
        {
            return Err("invalid signed artifact size or digest".into());
        }
        Ok(())
    }

    fn copy_verified_with_progress<F>(
        &self,
        mut source: impl Read,
        mut destination: impl Write,
        mut on_progress: F,
    ) -> Result<()>
    where
        F: FnMut(u64, u64),
    {
        self.validate()?;
        let mut digest = Sha256::new();
        let mut count = 0_u64;
        let mut last_reported = 0_u64;
        let mut buffer = [0_u8; 64 * 1024];
        loop {
            let read = source.read(&mut buffer)?;
            if read == 0 {
                break;
            }
            count += read as u64;
            if count > self.size {
                return Err("artifact exceeds signed size".into());
            }
            digest.update(&buffer[..read]);
            destination.write_all(&buffer[..read])?;
            if count.saturating_sub(last_reported) >= 256 * 1024 || count == self.size {
                last_reported = count;
                on_progress(count, self.size);
            }
        }
        let actual: String = digest
            .finalize()
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect();
        if count != self.size || actual != self.sha256 {
            return Err("artifact does not match signed SHA-256 and size".into());
        }
        Ok(())
    }

    fn copy_verified(&self, source: impl Read, destination: impl Write) -> Result<()> {
        self.copy_verified_with_progress(source, destination, |_, _| {})
    }

    fn verify_file(&self, path: &Path) -> Result<()> {
        let file = File::open(path)?;
        if file.metadata()?.len() != self.size {
            return Err("file does not match signed size".into());
        }
        self.copy_verified(file, io::sink())
    }
}

fn deserialize_version<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> std::result::Result<Version, D::Error> {
    Version::parse(&String::deserialize(deserializer)?).map_err(serde::de::Error::custom)
}

fn compiled_primary_feed() -> Option<String> {
    option_env!("XUANYU_WINDOWS_UPDATE_FEED")
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToString::to_string)
}

fn compiled_mirror_feeds() -> Vec<String> {
    option_env!("XUANYU_WINDOWS_UPDATE_MIRRORS")
        .unwrap_or("")
        .split([',', ';', '\n'])
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToString::to_string)
        .collect()
}

fn compiled_public_key() -> Option<String> {
    option_env!("XUANYU_WINDOWS_UPDATE_PUBLIC_KEY")
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToString::to_string)
}

fn is_loopback_test_mode(app_id: &str) -> bool {
    option_env!("XUANYU_WINDOWS_UPDATE_TEST") == Some("1") && app_id == "app.xuanyu.updatertest"
}

pub fn endpoint(input: &str, allow_loopback: bool) -> Result<Url> {
    let url = Url::parse(input.trim())?;
    let loopback = matches!(url.host_str(), Some("127.0.0.1" | "[::1]"));
    if url.host().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.fragment().is_some()
        || url.query().is_some()
        || (url.scheme() != "https" && !(allow_loopback && loopback && url.scheme() == "http"))
    {
        return Err(
            "Windows update feed needs an HTTPS URL or an isolated loopback test URL".into(),
        );
    }
    Ok(url)
}

pub fn validate_redirect_url(url: &Url, allow_loopback: bool) -> bool {
    let loopback = matches!(url.host_str(), Some("127.0.0.1" | "[::1]"));
    url.host().is_some()
        && url.username().is_empty()
        && url.password().is_none()
        && (url.scheme() == "https" || (allow_loopback && loopback && url.scheme() == "http"))
}

fn build_http_client(allow_loopback: bool, no_proxy_for_http: bool) -> Result<Client> {
    let policy = redirect::Policy::custom(move |attempt| {
        if attempt.previous().len() >= MAX_REDIRECTS {
            return attempt.error("too many redirects while downloading update");
        }
        if !validate_redirect_url(attempt.url(), allow_loopback) {
            return attempt.error("refused insecure update redirect");
        }
        attempt.follow()
    });
    let mut builder = Client::builder()
        .redirect(policy)
        .user_agent("Xuanyu/windows-updater")
        .connect_timeout(Duration::from_secs(15));
    if no_proxy_for_http {
        builder = builder.no_proxy();
    }
    Ok(builder.build()?)
}

pub fn resolve_candidate_feeds(
    prefs: &UpdaterPreferences,
    primary_feed: &str,
    mirror_feeds: &[String],
    allow_loopback: bool,
) -> Vec<Url> {
    let mut ordered_raw: Vec<String> = Vec::new();
    let custom = prefs.custom_feed_url.trim();
    if prefs.source_mode == "custom" && !custom.is_empty() {
        if custom.ends_with(".json") {
            ordered_raw.push(custom.to_string());
        } else {
            let prefix = custom.trim_end_matches('/');
            ordered_raw.push(format!("{prefix}/{primary_feed}"));
        }
    }
    match prefs.source_mode.as_str() {
        "mirror" => {
            ordered_raw.extend(mirror_feeds.iter().cloned());
            ordered_raw.push(primary_feed.to_string());
        }
        "primary" | "github" => {
            ordered_raw.push(primary_feed.to_string());
        }
        _ => {
            ordered_raw.push(primary_feed.to_string());
            ordered_raw.extend(mirror_feeds.iter().cloned());
        }
    }
    let mut out: Vec<Url> = Vec::new();
    for raw in ordered_raw {
        if let Ok(url) = endpoint(&raw, allow_loopback) {
            if !out.contains(&url) {
                out.push(url);
            }
        }
    }
    out
}

pub fn decode_feed(bytes: &[u8], key: &PublicKey, app_id: &str) -> Result<Manifest> {
    let envelope: Envelope = serde_json::from_slice(bytes)?;
    let manifest = STANDARD.decode(envelope.manifest)?;
    let signature = Signature::decode(&String::from_utf8(STANDARD.decode(envelope.signature)?)?)?;
    key.verify(&manifest, &signature, false)?;
    let release: Manifest = serde_json::from_slice(&manifest)?;
    let version = &release.version;
    if release.schema_version != 1
        || release.app_id != app_id
        || release.target != "windows-x86_64-nsis"
        || !version.pre.is_empty()
        || !version.build.is_empty()
        || [version.major, version.minor, version.patch]
            .iter()
            .any(|&n| n > 65535)
    {
        return Err("signed feed is incompatible with this Windows installation".into());
    }
    release.installer.validate()?;
    Ok(release)
}

struct Updater {
    feeds: Vec<Url>,
    client: Client,
    key: PublicKey,
    app_id: String,
    current: Version,
    installed: Option<PathBuf>,
    staging: PathBuf,
}

impl Updater {
    fn matching_delta(&self, release: &Manifest) -> Option<Delta> {
        let base = self.installed.as_ref()?.join(BASE_INSTALLER);
        for delta in release
            .deltas
            .iter()
            .filter_map(|value| serde_json::from_value::<Delta>(value.clone()).ok())
        {
            if delta.from_version == self.current
                && delta.payload.fingerprint.size < release.full.fingerprint.size
                && delta.base.verify_file(&base).is_ok()
            {
                return Some(delta);
            }
        }
        None
    }

    fn describe_available(&self, release: &Manifest, feed_url: &Url) -> AvailableUpdateInfo {
        let delta = self.matching_delta(release);
        let full_size = release.full.fingerprint.size;
        let delta_size = delta.as_ref().map(|d| d.payload.fingerprint.size);
        let saved_bytes = delta_size.map(|d| full_size.saturating_sub(d)).unwrap_or(0);
        let saved_percent = if full_size > 0 && saved_bytes > 0 {
            ((saved_bytes * 100) / full_size).min(99) as u8
        } else {
            0
        };
        let ready_path = self.staging.join(format!("ready-{}.exe", release.version));
        let staged_ready = release.installer.verify_file(&ready_path).is_ok();
        AvailableUpdateInfo {
            version: release.version.to_string(),
            published_at: release.published_at.clone(),
            release_notes: release.release_notes.clone().unwrap_or_default(),
            installer_size_bytes: release.installer.size,
            full_size_bytes: full_size,
            can_use_delta: delta.is_some(),
            delta_size_bytes: delta_size,
            saved_bytes,
            saved_percent,
            feed_url: feed_url.to_string(),
            staged_ready,
        }
    }

    fn check(&self) -> Result<Option<(Manifest, Url)>> {
        let mut last_error: Option<Box<dyn std::error::Error + Send + Sync>> = None;
        for feed in &self.feeds {
            let response = match self
                .client
                .get(feed.clone())
                .header(header::CACHE_CONTROL, "no-cache")
                .timeout(Duration::from_secs(25))
                .send()
            {
                Ok(resp) => resp,
                Err(err) => {
                    last_error = Some(Box::new(err));
                    continue;
                }
            };
            match response.status() {
                StatusCode::NO_CONTENT => return Ok(None),
                StatusCode::OK => {}
                status => {
                    last_error = Some(format!("update feed {feed} returned HTTP {status}").into());
                    continue;
                }
            }
            let mut bytes = Vec::new();
            if let Err(err) = response.take(MAX_FEED + 1).read_to_end(&mut bytes) {
                last_error = Some(Box::new(err));
                continue;
            }
            if bytes.len() as u64 > MAX_FEED {
                last_error = Some("update feed exceeds size limit".into());
                continue;
            }
            match decode_feed(&bytes, &self.key, &self.app_id) {
                Ok(release) => {
                    return Ok((release.version > self.current).then_some((release, feed.clone())));
                }
                Err(err) => {
                    last_error = Some(err);
                }
            }
        }
        if let Some(err) = last_error {
            Err(err)
        } else {
            Err("no valid update feed configured".into())
        }
    }

    fn download_from_candidates<F>(
        &self,
        preferred_feed: &Url,
        asset: &Asset,
        extension: &str,
        output: &Path,
        mut on_progress: F,
    ) -> Result<()>
    where
        F: FnMut(u64, u64),
    {
        asset.fingerprint.validate()?;
        if asset.file != format!("{}{extension}", asset.fingerprint.sha256) {
            return Err("invalid signed artifact filename".into());
        }
        let mut sources = vec![preferred_feed.clone()];
        for feed in &self.feeds {
            if !sources.contains(feed) {
                sources.push(feed.clone());
            }
        }
        let mut last_error: Option<Box<dyn std::error::Error + Send + Sync>> = None;
        for base_feed in sources {
            remove_file_if_present(output)?;
            let url = match base_feed.join(&asset.file) {
                Ok(u) => u,
                Err(err) => {
                    last_error = Some(Box::new(err));
                    continue;
                }
            };
            let response = match self
                .client
                .get(url)
                .header(header::ACCEPT_ENCODING, "identity")
                .timeout(Duration::from_secs(30 * 60))
                .send()
            {
                Ok(resp) => resp,
                Err(err) => {
                    last_error = Some(Box::new(err));
                    continue;
                }
            };
            if response.status() != StatusCode::OK {
                last_error =
                    Some(format!("update artifact returned HTTP {}", response.status()).into());
                continue;
            }
            let mut file = OpenOptions::new()
                .create_new(true)
                .write(true)
                .open(output)?;
            match asset
                .fingerprint
                .copy_verified_with_progress(response, &mut file, &mut on_progress)
            {
                Ok(()) => {
                    file.sync_all()?;
                    return Ok(());
                }
                Err(err) => {
                    drop(file);
                    let _ = remove_file_if_present(output);
                    last_error = Some(err);
                }
            }
        }
        Err(last_error.unwrap_or_else(|| "unable to download update artifact".into()))
    }

    fn stage<F>(
        &self,
        release: &Manifest,
        preferred_feed: &Url,
        work: &Path,
        mut on_progress: F,
    ) -> Result<PathBuf>
    where
        F: FnMut(UpdaterProgress),
    {
        let ready = self.staging.join(format!("ready-{}.exe", release.version));
        if release.installer.verify_file(&ready).is_ok() {
            on_progress(UpdaterProgress {
                phase: "ready".to_string(),
                downloaded_bytes: release.installer.size,
                total_bytes: release.installer.size,
                percent: 100,
                using_delta: false,
                message: "新版本已完成下载与签名校验，随时可重启安装。".to_string(),
            });
            return Ok(ready);
        }
        let installer = work.join("installer.exe");
        let mut used_delta = false;
        if let (Some(installed), Some(delta)) = (&self.installed, self.matching_delta(release)) {
            let base = installed.join(BASE_INSTALLER);
            let patch = work.join("installer.delta");
            let total = delta.payload.fingerprint.size;
            let download_res = self.download_from_candidates(
                preferred_feed,
                &delta.payload,
                ".delta",
                &patch,
                |done, tot| {
                    let pct = if tot > 0 { ((done * 85) / tot).min(85) as u8 } else { 0 };
                    on_progress(UpdaterProgress {
                        phase: "downloading".to_string(),
                        downloaded_bytes: done,
                        total_bytes: tot,
                        percent: pct,
                        using_delta: true,
                        message: "正在下载增量更新补丁…".to_string(),
                    });
                },
            );
            let apply_res = download_res.and_then(|()| {
                on_progress(UpdaterProgress {
                    phase: "patching".to_string(),
                    downloaded_bytes: total,
                    total_bytes: total,
                    percent: 90,
                    using_delta: true,
                    message: "正在本地合成新版安装包并校验签名…".to_string(),
                });
                apply_delta(&base, &patch, &installer, &release.installer)
            });
            match apply_res {
                Ok(()) => used_delta = true,
                Err(error) => {
                    eprintln!("Windows update delta failed, using full download: {error}");
                    remove_file_if_present(&installer)?;
                }
            }
        }
        if !used_delta {
            let archive = work.join("installer.gz");
            let total = release.full.fingerprint.size;
            self.download_from_candidates(
                preferred_feed,
                &release.full,
                ".exe.gz",
                &archive,
                |done, tot| {
                    let pct = if tot > 0 { ((done * 85) / tot).min(85) as u8 } else { 0 };
                    on_progress(UpdaterProgress {
                        phase: "downloading".to_string(),
                        downloaded_bytes: done,
                        total_bytes: tot,
                        percent: pct,
                        using_delta: false,
                        message: "正在下载完整更新包…".to_string(),
                    });
                },
            )?;
            on_progress(UpdaterProgress {
                phase: "verifying".to_string(),
                downloaded_bytes: total,
                total_bytes: total,
                percent: 92,
                using_delta: false,
                message: "正在解压并校验完整安装包哈希…".to_string(),
            });
            let mut output = OpenOptions::new()
                .create_new(true)
                .write(true)
                .open(&installer)?;
            release
                .installer
                .copy_verified(GzDecoder::new(File::open(archive)?), &mut output)?;
            output.sync_all()?;
        }
        remove_file_if_present(&ready)?;
        fs::rename(installer, &ready)?;
        on_progress(UpdaterProgress {
            phase: "ready".to_string(),
            downloaded_bytes: release.installer.size,
            total_bytes: release.installer.size,
            percent: 100,
            using_delta: used_delta,
            message: "更新包已准备就绪，重启即可完成升级。".to_string(),
        });
        Ok(ready)
    }

    fn prepare_and_offer(&self, app: &AppHandle) -> Result<()> {
        let Some((release, feed_url)) = self.check()? else {
            return Ok(());
        };
        let info = self.describe_available(&release, &feed_url);
        let _ = app.emit("xuanyu:updater-available", &info);
        let installer = self.stage_with_lock(&release, &feed_url, |progress| {
            let _ = app.emit("xuanyu:updater-progress", &progress);
        })?;
        if let Some(state) = app.try_state::<UpdaterRuntimeState>() {
            if let Ok(mut staged) = state.staged_release.lock() {
                *staged = Some((release.clone(), feed_url.clone(), installer.clone()));
            }
            if let Ok(mut snap) = state.snapshot.lock() {
                let mut ready_info = info;
                ready_info.staged_ready = true;
                snap.phase = "ready".to_string();
                snap.available = Some(ready_info);
                snap.error = None;
            }
        }
        if !confirm(app, &release.version) {
            return Ok(());
        }
        self.launch_verified_installer(app, &release, &installer)
    }

    fn stage_with_lock<F>(
        &self,
        release: &Manifest,
        feed_url: &Url,
        on_progress: F,
    ) -> Result<PathBuf>
    where
        F: FnMut(UpdaterProgress),
    {
        fs::create_dir_all(&self.staging)?;
        let lock = OpenOptions::new()
            .create(true)
            .truncate(false)
            .read(true)
            .write(true)
            .open(self.staging.join("update.lock"))?;
        lock.try_lock()
            .map_err(|_| "已有另一个更新任务正在执行，请稍候。")?;
        for entry in fs::read_dir(&self.staging)? {
            let entry = entry?;
            let name = entry.file_name();
            let version = name
                .to_str()
                .and_then(|name| name.strip_prefix("ready-")?.strip_suffix(".exe"))
                .and_then(|version| Version::parse(version).ok());
            if version.is_some_and(|version| version <= self.current) {
                remove_file_if_present(&entry.path())?;
            }
        }
        let work = self.staging.join("work");
        for file in ["installer.exe", "installer.gz", "installer.delta"] {
            remove_file_if_present(&work.join(file))?;
        }
        fs::create_dir_all(&work)?;
        let stage = self.stage(release, feed_url, &work, on_progress);
        for file in ["installer.exe", "installer.gz", "installer.delta"] {
            remove_file_if_present(&work.join(file))?;
        }
        stage
    }

    fn launch_verified_installer(
        &self,
        app: &AppHandle,
        release: &Manifest,
        installer: &Path,
    ) -> Result<()> {
        let Some(installed) = &self.installed else {
            return Err("当前不是通过标准安装程序安装的玄语，请先手动安装正式版。".into());
        };
        let mut trusted = OpenOptions::new()
            .read(true)
            .share_mode(1)
            .open(installer)?;
        release.installer.copy_verified(&mut trusted, io::sink())?;
        let mut destination = std::ffi::OsString::from("/D=");
        destination.push(installed);
        Command::new(installer)
            .args(["/P", "/UPDATE", "/R"])
            .raw_arg(destination)
            .spawn()?;
        app.exit(0);
        Ok(())
    }
}

fn remove_file_if_present(path: &Path) -> io::Result<()> {
    match fs::remove_file(path) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        result => result,
    }
}

fn wide(path: &std::ffi::OsStr) -> Vec<u16> {
    path.encode_wide().chain([0]).collect()
}

fn apply_delta(base: &Path, patch: &Path, output: &Path, installer: &Fingerprint) -> Result<()> {
    let base = OpenOptions::new().read(true).share_mode(1).open(base)?;
    if !(1..=MAX_ARTIFACT).contains(&base.metadata()?.len()) {
        return Err("invalid differential base size".into());
    }
    let dictionary = unsafe { MmapOptions::new().map(&base)? };
    let archive = BufReader::new(File::open(patch)?);
    let mut decoder = zstd::stream::read::Decoder::with_ref_prefix(archive, &dictionary)?;
    decoder.window_log_max(31)?;
    let mut output = OpenOptions::new()
        .create_new(true)
        .write(true)
        .open(output)?;
    installer.copy_verified(decoder, &mut output)?;
    output.sync_all()?;
    Ok(())
}

fn confirm(app: &AppHandle, version: &Version) -> bool {
    let Some(window) = app.get_webview_window("main") else {
        return false;
    };
    let Ok(owner) = window.hwnd() else {
        return false;
    };
    let message = format!("玄语 {version} 已下载并通过验证。现在关闭应用、安装更新并重新打开吗？");
    let message = wide(message.as_ref());
    (unsafe {
        MessageBoxW(
            Some(owner),
            PCWSTR(message.as_ptr()),
            w!("玄语更新"),
            MB_YESNO | MB_ICONINFORMATION | MB_DEFBUTTON2,
        )
    }) == IDYES
}

fn installed_directory(product: &str) -> Result<Option<PathBuf>> {
    if bundle_type() != Some(BundleType::Nsis) {
        return Ok(None);
    }
    let path = format!("Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\{product}");
    let key = match RegKey::predef(HKEY_CURRENT_USER).open_subkey(path) {
        Ok(key) => key,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error.into()),
    };
    let location: String = key.get_value("InstallLocation")?;
    let location = location
        .strip_prefix('"')
        .and_then(|unquoted| unquoted.strip_suffix('"'))
        .unwrap_or(&location);
    let directory = PathBuf::from(location);
    let registered = directory.canonicalize()?;
    let executable = std::env::current_exe()?;
    let main_binary: String = key.get_value("MainBinaryName")?;
    if executable
        .file_name()
        .is_some_and(|name| name == std::ffi::OsStr::new(&main_binary))
        && executable
            .parent()
            .is_some_and(|parent| parent.canonicalize().is_ok_and(|path| path == registered))
        && directory.join("uninstall.exe").is_file()
    {
        return Ok(Some(directory));
    }
    Ok(None)
}

fn prefs_path(staging: &Path) -> PathBuf {
    staging.join(PREFS_FILE)
}

fn load_preferences(staging: &Path) -> UpdaterPreferences {
    let Ok(raw) = fs::read_to_string(prefs_path(staging)) else {
        return UpdaterPreferences::default();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

fn save_preferences(staging: &Path, prefs: &UpdaterPreferences) -> Result<()> {
    fs::create_dir_all(staging)?;
    let raw = serde_json::to_string_pretty(prefs)?;
    fs::write(prefs_path(staging), raw)?;
    Ok(())
}

fn build_updater(app: &AppHandle, prefs: &UpdaterPreferences) -> Result<Updater> {
    let primary = compiled_primary_feed().ok_or("当前版本未内置更新源，请使用正式发布版安装包。")?;
    let public_key =
        compiled_public_key().ok_or("当前版本未内置更新验签公钥，无法执行自动更新。")?;
    let mirrors = compiled_mirror_feeds();
    let app_id = app.config().identifier.clone();
    let allow_loopback = is_loopback_test_mode(&app_id);
    let feeds = resolve_candidate_feeds(prefs, &primary, &mirrors, allow_loopback);
    if feeds.is_empty() {
        return Err("更新源地址无效，请检查自定义源是否为合法 HTTPS 地址。".into());
    }
    let no_proxy_for_http = feeds.iter().all(|u| u.scheme() == "http");
    let client = build_http_client(allow_loopback, no_proxy_for_http)?;
    let key = PublicKey::decode(&String::from_utf8(STANDARD.decode(public_key.trim())?)?)?;
    let product = app.config().product_name.as_deref().unwrap_or("玄语");
    let installed = installed_directory(product).ok().flatten();
    let current = app.package_info().version.clone();
    let staging = app.path().app_local_data_dir()?.join("windows-update");
    Ok(Updater {
        feeds,
        client,
        key,
        app_id,
        current,
        installed,
        staging,
    })
}

pub fn get_state_snapshot(app: &AppHandle) -> UpdaterStateSnapshot {
    if let Some(state) = app.try_state::<UpdaterRuntimeState>() {
        if let Ok(snap) = state.snapshot.lock() {
            return snap.clone();
        }
    }
    UpdaterStateSnapshot {
        supported: true,
        platform: "windows".to_string(),
        configured: compiled_public_key().is_some() && compiled_primary_feed().is_some(),
        installed_via_nsis: false,
        current_version: app.package_info().version.to_string(),
        phase: "idle".to_string(),
        primary_feed_url: compiled_primary_feed()
            .unwrap_or_else(|| DEFAULT_OSS_GITHUB_FEED.to_string()),
        mirror_feed_urls: compiled_mirror_feeds(),
        preferences: UpdaterPreferences::default(),
        available: None,
        progress: None,
        error: None,
    }
}

pub fn update_preferences(
    app: &AppHandle,
    auto_check: Option<bool>,
    source_mode: Option<String>,
    custom_feed_url: Option<String>,
) -> std::result::Result<UpdaterStateSnapshot, String> {
    let staging = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("windows-update");
    let app_id = app.config().identifier.clone();
    let allow_loopback = is_loopback_test_mode(&app_id);
    let mut prefs = load_preferences(&staging);
    if let Some(v) = auto_check {
        prefs.auto_check = v;
    }
    if let Some(mode) = source_mode {
        if matches!(mode.as_str(), "auto" | "github" | "primary" | "mirror" | "custom") {
            prefs.source_mode = mode;
        } else {
            return Err("不支持的更新源模式。".to_string());
        }
    }
    if let Some(custom) = custom_feed_url {
        let trimmed = custom.trim().to_string();
        if !trimmed.is_empty() {
            let check_target = if trimmed.ends_with(".json") {
                trimmed.clone()
            } else {
                format!("{}/{}", trimmed.trim_end_matches('/'), DEFAULT_OSS_GITHUB_FEED)
            };
            endpoint(&check_target, allow_loopback)
                .map_err(|_| "自定义更新源必须为有效的 HTTPS 地址。".to_string())?;
        }
        prefs.custom_feed_url = trimmed;
    }
    save_preferences(&staging, &prefs).map_err(|e| e.to_string())?;
    if let Some(state) = app.try_state::<UpdaterRuntimeState>() {
        if let Ok(mut snap) = state.snapshot.lock() {
            snap.preferences = prefs;
            snap.error = None;
            return Ok(snap.clone());
        }
    }
    Ok(get_state_snapshot(app))
}

pub fn check_now(app: &AppHandle) -> std::result::Result<UpdaterStateSnapshot, String> {
    let staging = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("windows-update");
    let mut prefs = load_preferences(&staging);
    if let Some(state) = app.try_state::<UpdaterRuntimeState>() {
        if let Ok(mut snap) = state.snapshot.lock() {
            snap.phase = "checking".to_string();
            snap.error = None;
        }
    }
    let updater = match build_updater(app, &prefs) {
        Ok(u) => u,
        Err(err) => {
            let msg = err.to_string();
            if let Some(state) = app.try_state::<UpdaterRuntimeState>() {
                if let Ok(mut snap) = state.snapshot.lock() {
                    snap.phase = "error".to_string();
                    snap.error = Some(msg.clone());
                }
            }
            return Err(msg);
        }
    };
    let checked = updater.check();
    prefs.last_checked_at = Some(Utc::now().to_rfc3339());
    let _ = save_preferences(&staging, &prefs);
    match checked {
        Ok(Some((release, feed_url))) => {
            let info = updater.describe_available(&release, &feed_url);
            let ready_path = updater
                .staging
                .join(format!("ready-{}.exe", release.version));
            if let Some(state) = app.try_state::<UpdaterRuntimeState>() {
                if info.staged_ready {
                    if let Ok(mut staged) = state.staged_release.lock() {
                        *staged = Some((release, feed_url, ready_path));
                    }
                }
                if let Ok(mut snap) = state.snapshot.lock() {
                    snap.preferences = prefs;
                    snap.phase = if info.staged_ready {
                        "ready".to_string()
                    } else {
                        "available".to_string()
                    };
                    snap.available = Some(info);
                    snap.error = None;
                    return Ok(snap.clone());
                }
            }
            Ok(get_state_snapshot(app))
        }
        Ok(None) => {
            if let Some(state) = app.try_state::<UpdaterRuntimeState>() {
                if let Ok(mut snap) = state.snapshot.lock() {
                    snap.preferences = prefs;
                    snap.phase = "up-to-date".to_string();
                    snap.available = None;
                    snap.progress = None;
                    snap.error = None;
                    return Ok(snap.clone());
                }
            }
            Ok(get_state_snapshot(app))
        }
        Err(err) => {
            let msg = format!("检查更新失败：{err}");
            if let Some(state) = app.try_state::<UpdaterRuntimeState>() {
                if let Ok(mut snap) = state.snapshot.lock() {
                    snap.preferences = prefs;
                    snap.phase = "error".to_string();
                    snap.error = Some(msg.clone());
                }
            }
            Err(msg)
        }
    }
}

pub fn download_and_stage(app: &AppHandle) -> std::result::Result<UpdaterStateSnapshot, String> {
    if let Some(state) = app.try_state::<UpdaterRuntimeState>() {
        let mut busy = state.busy.lock().map_err(|_| "更新状态锁异常".to_string())?;
        if *busy {
            return Err("正在下载更新，请稍候。".to_string());
        }
        *busy = true;
    }
    let result = (|| -> std::result::Result<UpdaterStateSnapshot, String> {
        let staging = app
            .path()
            .app_local_data_dir()
            .map_err(|e| e.to_string())?
            .join("windows-update");
        let prefs = load_preferences(&staging);
        let updater = build_updater(app, &prefs).map_err(|e| e.to_string())?;
        let Some((release, feed_url)) = updater.check().map_err(|e| format!("读取更新清单失败：{e}"))? else {
            return Ok(get_state_snapshot(app));
        };
        let app_clone = app.clone();
        let ready = updater
            .stage_with_lock(&release, &feed_url, |progress| {
                if let Some(state) = app_clone.try_state::<UpdaterRuntimeState>() {
                    if let Ok(mut snap) = state.snapshot.lock() {
                        snap.phase = progress.phase.clone();
                        snap.progress = Some(progress.clone());
                    }
                }
                let _ = app_clone.emit("xuanyu:updater-progress", &progress);
            })
            .map_err(|e| format!("下载或合成更新包失败：{e}"))?;
        let mut info = updater.describe_available(&release, &feed_url);
        info.staged_ready = true;
        if let Some(state) = app.try_state::<UpdaterRuntimeState>() {
            if let Ok(mut staged) = state.staged_release.lock() {
                *staged = Some((release, feed_url, ready));
            }
            if let Ok(mut snap) = state.snapshot.lock() {
                snap.phase = "ready".to_string();
                snap.available = Some(info);
                snap.error = None;
                return Ok(snap.clone());
            }
        }
        Ok(get_state_snapshot(app))
    })();
    if let Some(state) = app.try_state::<UpdaterRuntimeState>() {
        if let Ok(mut busy) = state.busy.lock() {
            *busy = false;
        }
        if let Err(ref msg) = result {
            if let Ok(mut snap) = state.snapshot.lock() {
                snap.phase = "error".to_string();
                snap.error = Some(msg.clone());
            }
        }
    }
    result
}

pub fn install_staged(app: &AppHandle) -> std::result::Result<(), String> {
    let staging = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("windows-update");
    let prefs = load_preferences(&staging);
    let updater = build_updater(app, &prefs).map_err(|e| e.to_string())?;
    let staged_entry = app
        .try_state::<UpdaterRuntimeState>()
        .and_then(|state| state.staged_release.lock().ok().and_then(|g| g.clone()));
    let (release, installer) = match staged_entry {
        Some((rel, _, path)) => (rel, path),
        None => {
            let Some((rel, _)) = updater.check().map_err(|e| e.to_string())? else {
                return Err("当前没有待安装的更新。".to_string());
            };
            let path = updater.staging.join(format!("ready-{}.exe", rel.version));
            (rel, path)
        }
    };
    updater
        .launch_verified_installer(app, &release, &installer)
        .map_err(|e| format!("启动安装程序失败：{e}"))
}

pub fn start(app: &App) {
    let product = app.config().product_name.as_deref().unwrap_or("玄语");
    let installed = installed_directory(product).ok().flatten();
    let runtime_state =
        UpdaterRuntimeState::new(app.package_info().version.to_string(), installed.is_some());
    if let Ok(local_dir) = app.path().app_local_data_dir() {
        let staging = local_dir.join("windows-update");
        let prefs = load_preferences(&staging);
        if let Ok(mut snap) = runtime_state.snapshot.lock() {
            snap.preferences = prefs;
        }
    }
    app.manage(runtime_state);

    let (Some(feed), Some(public_key)) = (compiled_primary_feed(), compiled_public_key()) else {
        return;
    };
    if let Err(error) = start_configured(app, &feed, &public_key) {
        eprintln!("Windows updater could not start: {error}");
    }
}

pub fn test_storage_directory(app: &App) -> tauri::Result<Option<PathBuf>> {
    if option_env!("XUANYU_WINDOWS_UPDATE_TEST") == Some("1")
        && app.config().identifier == "app.xuanyu.updatertest"
    {
        return Ok(Some(
            app.path().app_local_data_dir()?.join("synthetic-data"),
        ));
    }
    Ok(None)
}

fn start_configured(app: &App, feed: &str, public_key: &str) -> Result<()> {
    let Some(product) = app.config().product_name.as_deref() else {
        return Ok(());
    };
    let Some(installed) = installed_directory(product)? else {
        return Ok(());
    };
    let app_id = app.config().identifier.clone();
    let allow_loopback = is_loopback_test_mode(&app_id);
    let _ = endpoint(feed, allow_loopback)?;
    let key = PublicKey::decode(&String::from_utf8(STANDARD.decode(public_key.trim())?)?)?;
    let mirrors = compiled_mirror_feeds();
    let primary_feed = feed.to_string();
    let current = app.package_info().version.clone();
    let staging = app.path().app_local_data_dir()?.join("windows-update");
    let app_handle = app.handle().clone();
    thread::Builder::new()
        .name("windows-updater".into())
        .spawn(move || {
            thread::sleep(Duration::from_secs(10));
            loop {
                let prefs = load_preferences(&staging);
                if !prefs.auto_check {
                    thread::sleep(Duration::from_secs(30 * 60));
                    continue;
                }
                let feeds =
                    resolve_candidate_feeds(&prefs, &primary_feed, &mirrors, allow_loopback);
                let no_proxy_for_http = feeds.iter().all(|u| u.scheme() == "http");
                let delay = match build_http_client(allow_loopback, no_proxy_for_http) {
                    Ok(client) => {
                        let updater = Updater {
                            feeds,
                            client,
                            key: key.clone(),
                            app_id: app_id.clone(),
                            current: current.clone(),
                            installed: Some(installed.clone()),
                            staging: staging.clone(),
                        };
                        match updater.prepare_and_offer(&app_handle) {
                            Ok(()) => Duration::from_secs(6 * 60 * 60),
                            Err(error) => {
                                eprintln!("Windows update check failed: {error}");
                                Duration::from_secs(30 * 60)
                            }
                        }
                    }
                    Err(error) => {
                        eprintln!("Windows updater could not initialize HTTP client: {error}");
                        Duration::from_secs(30 * 60)
                    }
                };
                thread::sleep(delay);
            }
        })?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn redirect_validator_allows_https_and_rejects_downgrade() {
        let gh = Url::parse("https://objects.githubusercontent.com/release/patch.delta").unwrap();
        let http_ext = Url::parse("http://example.com/patch.delta").unwrap();
        let http_loop = Url::parse("http://127.0.0.1:8080/patch.delta").unwrap();
        assert!(validate_redirect_url(&gh, false));
        assert!(!validate_redirect_url(&http_ext, false));
        assert!(!validate_redirect_url(&http_ext, true));
        assert!(!validate_redirect_url(&http_loop, false));
        assert!(validate_redirect_url(&http_loop, true));
    }

    #[test]
    fn candidate_feed_ordering_supports_auto_mirror_primary_and_custom_prefix() {
        let primary = DEFAULT_OSS_GITHUB_FEED;
        let mirrors = vec!["https://xuanyu.app/downloads/windows/x64/latest.json".to_string()];

        let auto_urls = resolve_candidate_feeds(&UpdaterPreferences::default(), primary, &mirrors, false);
        assert_eq!(auto_urls.len(), 2);
        assert_eq!(auto_urls[0].as_str(), primary);
        assert_eq!(auto_urls[1].as_str(), mirrors[0]);

        let mirror_prefs = UpdaterPreferences {
            source_mode: "mirror".to_string(),
            ..UpdaterPreferences::default()
        };
        let mirror_urls = resolve_candidate_feeds(&mirror_prefs, primary, &mirrors, false);
        assert_eq!(mirror_urls[0].as_str(), mirrors[0]);
        assert_eq!(mirror_urls[1].as_str(), primary);

        let custom_prefix_prefs = UpdaterPreferences {
            source_mode: "custom".to_string(),
            custom_feed_url: "https://mirror.example.org/proxy/".to_string(),
            ..UpdaterPreferences::default()
        };
        let custom_urls = resolve_candidate_feeds(&custom_prefix_prefs, primary, &mirrors, false);
        assert_eq!(
            custom_urls[0].as_str(),
            format!("https://mirror.example.org/proxy/{primary}")
        );
    }

    #[test]
    fn apply_delta_reconstructs_exact_target_and_verifies_hash() {
        let dir = std::env::temp_dir().join(format!(
            "xuanyu-updater-unit-{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();

        let mut base_bytes = vec![0x5Au8; 256 * 1024];
        for (i, byte) in base_bytes.iter_mut().enumerate() {
            *byte = ((i * 31 + 17) % 251) as u8;
        }
        let mut target_bytes = base_bytes.clone();
        target_bytes[4096..4112].copy_from_slice(b"XUANYU-DELTA-OK!");
        target_bytes.extend_from_slice(b"TAIL-PATCH-PAYLOAD");

        let base_path = dir.join("base.bin");
        let patch_path = dir.join("patch.delta");
        let out_path = dir.join("rebuilt.exe");
        fs::write(&base_path, &base_bytes).unwrap();

        let mut compressor = zstd::bulk::Compressor::with_dictionary(3, &base_bytes).unwrap();
        let compressed = compressor.compress(&target_bytes).unwrap();
        fs::write(&patch_path, &compressed).unwrap();
        assert!(compressed.len() < target_bytes.len() / 20);

        let sha: String = Sha256::digest(&target_bytes)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect();
        let fp = Fingerprint {
            size: target_bytes.len() as u64,
            sha256: sha,
        };
        apply_delta(&base_path, &patch_path, &out_path, &fp).unwrap();
        assert_eq!(fs::read(&out_path).unwrap(), target_bytes);

        let bad_fp = Fingerprint {
            size: target_bytes.len() as u64,
            sha256: "0".repeat(64),
        };
        let bad_out = dir.join("bad.exe");
        assert!(apply_delta(&base_path, &patch_path, &bad_out, &bad_fp).is_err());

        let _ = fs::remove_dir_all(&dir);
    }
}
