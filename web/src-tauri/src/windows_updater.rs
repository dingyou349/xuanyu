use std::{
    fs::{self, File, OpenOptions},
    io::{self, BufReader, Read, Write},
    os::windows::{ffi::OsStrExt, fs::OpenOptionsExt, process::CommandExt},
    path::{Path, PathBuf},
    process::Command,
    thread,
    time::Duration,
};

use base64::{engine::general_purpose::STANDARD, Engine};
use flate2::read::GzDecoder;
use memmap2::MmapOptions;
use minisign_verify::{PublicKey, Signature};
use reqwest::{blocking::Client, header, redirect, StatusCode, Url};
use semver::Version;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use tauri::{
    utils::{config::BundleType, platform::bundle_type},
    App, AppHandle, Manager,
};
use windows::{
    core::{w, PCWSTR},
    Win32::UI::WindowsAndMessaging::{
        MessageBoxW, IDYES, MB_DEFBUTTON2, MB_ICONINFORMATION, MB_YESNO,
    },
};
use winreg::{enums::HKEY_CURRENT_USER, RegKey};

type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;
const MAX_FEED: u64 = 64 * 1024;
const MAX_ARTIFACT: u64 = 1536 * 1024 * 1024;
const BASE_INSTALLER: &str = "windows-update-base.bin";

#[derive(Deserialize)]
struct Envelope {
    manifest: String,
    signature: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Manifest {
    schema_version: u64,
    app_id: String,
    target: String,
    #[serde(deserialize_with = "deserialize_version")]
    version: Version,
    installer: Fingerprint,
    full: Asset,
    #[serde(default)]
    deltas: Vec<serde_json::Value>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Delta {
    #[serde(deserialize_with = "deserialize_version")]
    from_version: Version,
    base: Fingerprint,
    payload: Asset,
}

#[derive(Deserialize)]
struct Asset {
    file: String,
    #[serde(flatten)]
    fingerprint: Fingerprint,
}

#[derive(Deserialize)]
struct Fingerprint {
    size: u64,
    sha256: String,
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

    fn copy_verified(&self, mut source: impl Read, mut destination: impl Write) -> Result<()> {
        self.validate()?;
        let mut digest = Sha256::new();
        let mut count = 0_u64;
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

struct Updater {
    endpoint: Url,
    client: Client,
    key: PublicKey,
    app_id: String,
    current: Version,
    installed: PathBuf,
    staging: PathBuf,
}

fn endpoint(input: &str, allow_loopback: bool) -> Result<Url> {
    let url = Url::parse(input)?;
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

fn decode_feed(bytes: &[u8], key: &PublicKey, app_id: &str) -> Result<Manifest> {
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

impl Updater {
    fn check(&self) -> Result<Option<Manifest>> {
        let response = self
            .client
            .get(self.endpoint.clone())
            .header(header::CACHE_CONTROL, "no-cache")
            .timeout(Duration::from_secs(25))
            .send()?;
        match response.status() {
            StatusCode::NO_CONTENT => return Ok(None),
            StatusCode::OK => {}
            status => return Err(format!("update feed returned HTTP {status}").into()),
        }
        let mut bytes = Vec::new();
        response.take(MAX_FEED + 1).read_to_end(&mut bytes)?;
        if bytes.len() as u64 > MAX_FEED {
            return Err("update feed exceeds size limit".into());
        }
        let release = decode_feed(&bytes, &self.key, &self.app_id)?;
        Ok((release.version > self.current).then_some(release))
    }

    fn download(&self, asset: &Asset, extension: &str, output: &Path) -> Result<()> {
        asset.fingerprint.validate()?;
        if asset.file != format!("{}{extension}", asset.fingerprint.sha256) {
            return Err("invalid signed artifact filename".into());
        }
        let response = self
            .client
            .get(self.endpoint.join(&asset.file)?)
            .header(header::ACCEPT_ENCODING, "identity")
            .timeout(Duration::from_secs(30 * 60))
            .send()?;
        if response.status() != StatusCode::OK {
            return Err(format!("update artifact returned HTTP {}", response.status()).into());
        }
        let mut file = OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(output)?;
        asset.fingerprint.copy_verified(response, &mut file)?;
        file.sync_all()?;
        Ok(())
    }

    fn stage(&self, release: &Manifest, work: &Path) -> Result<PathBuf> {
        let ready = self.staging.join(format!("ready-{}.exe", release.version));
        if release.installer.verify_file(&ready).is_ok() {
            return Ok(ready);
        }
        let installer = work.join("installer.exe");
        let base = self.installed.join(BASE_INSTALLER);
        let mut used_delta = false;
        for delta in release
            .deltas
            .iter()
            .filter_map(|value| serde_json::from_value::<Delta>(value.clone()).ok())
        {
            if delta.from_version != self.current
                || delta.payload.fingerprint.size >= release.full.fingerprint.size
                || delta.base.verify_file(&base).is_err()
            {
                continue;
            }
            let patch = work.join("installer.delta");
            let result = self
                .download(&delta.payload, ".delta", &patch)
                .and_then(|()| apply_delta(&base, &patch, &installer, &release.installer));
            match result {
                Ok(()) => used_delta = true,
                Err(error) => {
                    eprintln!("Windows update delta failed, using full download: {error}");
                    remove_file_if_present(&installer)?;
                }
            }
            break;
        }
        if !used_delta {
            let archive = work.join("installer.gz");
            self.download(&release.full, ".exe.gz", &archive)?;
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
        Ok(ready)
    }

    fn prepare_and_offer(&self, app: &AppHandle) -> Result<()> {
        fs::create_dir_all(&self.staging)?;
        let lock = OpenOptions::new()
            .create(true)
            .truncate(false)
            .read(true)
            .write(true)
            .open(self.staging.join("update.lock"))?;
        if let Err(error) = lock.try_lock() {
            return match error {
                std::fs::TryLockError::WouldBlock => Ok(()),
                std::fs::TryLockError::Error(error) => Err(error.into()),
            };
        }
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
        let Some(release) = self.check()? else {
            return Ok(());
        };
        let work = self.staging.join("work");
        // The lock covers all updater instances for this user and app ID.
        for file in ["installer.exe", "installer.gz", "installer.delta"] {
            remove_file_if_present(&work.join(file))?;
        }
        fs::create_dir_all(&work)?;
        let stage = self.stage(&release, &work);
        for file in ["installer.exe", "installer.gz", "installer.delta"] {
            remove_file_if_present(&work.join(file))?;
        }
        let installer = stage?;
        if !confirm(app, &release.version) {
            return Ok(());
        }
        // Hold a read-only handle denying changes through process creation.
        let mut trusted = OpenOptions::new()
            .read(true)
            .share_mode(1)
            .open(&installer)?;
        release.installer.copy_verified(&mut trusted, io::sink())?;
        let mut destination = std::ffi::OsString::from("/D=");
        destination.push(&self.installed);
        // NSIS treats the unquoted remainder after /D= as the directory, including spaces.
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
    // The base file stays open for the mapping's lifetime and denies concurrent writes and deletion.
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
    // The owner HWND belongs to the current app, and the message buffer lives through the call.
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
    // Tauri's NSIS stores the installation location with surrounding quotes.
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

pub fn start(app: &App) {
    let (Some(feed), Some(public_key)) = (
        option_env!("XUANYU_WINDOWS_UPDATE_FEED"),
        option_env!("XUANYU_WINDOWS_UPDATE_PUBLIC_KEY"),
    ) else {
        return;
    };
    if let Err(error) = start_configured(app, feed, public_key) {
        eprintln!("Windows updater could not start: {error}");
    }
}

// A loopback acceptance build always writes to its own profile, including after NSIS relaunch.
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
    let allow_loopback = option_env!("XUANYU_WINDOWS_UPDATE_TEST") == Some("1")
        && app.config().identifier == "app.xuanyu.updatertest";
    let endpoint = endpoint(feed, allow_loopback)?;
    let key = PublicKey::decode(&String::from_utf8(STANDARD.decode(public_key.trim())?)?)?;
    let app_id = app.config().identifier.clone();
    let current = app.package_info().version.clone();
    let staging = app.path().app_local_data_dir()?.join("windows-update");
    let app = app.handle().clone();
    thread::Builder::new()
        .name("windows-updater".into())
        .spawn(move || {
            let mut client = Client::builder()
                .redirect(redirect::Policy::none())
                .user_agent("Xuanyu/windows-updater")
                .connect_timeout(Duration::from_secs(15));
            if endpoint.scheme() == "http" {
                client = client.no_proxy();
            }
            let Ok(client) = client.build() else {
                eprintln!("Windows updater could not initialize HTTP client");
                return;
            };
            let updater = Updater {
                endpoint,
                client,
                key,
                app_id,
                current,
                installed,
                staging,
            };
            thread::sleep(Duration::from_secs(10));
            loop {
                let delay = match updater.prepare_and_offer(&app) {
                    Ok(()) => Duration::from_secs(6 * 60 * 60),
                    Err(error) => {
                        eprintln!("Windows update check failed: {error}");
                        Duration::from_secs(30 * 60)
                    }
                };
                thread::sleep(delay);
            }
        })?;
    Ok(())
}
