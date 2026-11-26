use super::*;
use serde_json::json;
use std::{
    fs,
    path::PathBuf,
    sync::{mpsc, Arc, Barrier, Condvar, Mutex},
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

const ASSETS: [EmbeddedAsset; 4] = [
    EmbeddedAsset {
        spec: AssetSpec {
            name: "public_data.sqlite",
            len: 14,
            sha256: "f05927da84e8f868dc61a86b97c2dfeda6c6d689e86045ec8860196e86ded5c0",
        },
        bytes: b"public fixture",
    },
    EmbeddedAsset {
        spec: AssetSpec {
            name: "editorial.sqlite",
            len: 17,
            sha256: "02926d6103b805ab04fb73fa8770fe01d9352d51bec32f5997894572c39a90f7",
        },
        bytes: b"editorial fixture",
    },
    EmbeddedAsset {
        spec: AssetSpec {
            name: "china.geo.json",
            len: 11,
            sha256: "adfd8095146496e036a181ea87e25f5608a1395aff269eb7530b741572ecd44b",
        },
        bytes: b"geo fixture",
    },
    EmbeddedAsset {
        spec: AssetSpec {
            name: "source-manifest.json",
            len: 16,
            sha256: "8f36ab2b3fd94e8d14eae1e5904e6b9be0d43de0dad112009a6ca8b91080f85b",
        },
        bytes: b"manifest fixture",
    },
];

struct TestDirectory(PathBuf);

impl TestDirectory {
    fn new() -> Self {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let path =
            std::env::temp_dir().join(format!("horosa 玄学史 #{}-{unique}", std::process::id()));
        fs::create_dir(&path).unwrap();
        Self(path)
    }
}

impl Drop for TestDirectory {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn materializes_and_reuses_the_identical_bundle_in_a_unicode_path() {
    let dir = TestDirectory::new();
    let installed = install_assets(&dir.0, &ASSETS).unwrap();
    assert!(installed.starts_with(dir.0.join("ownedassetcache")));
    for asset in &ASSETS {
        assert_eq!(
            fs::read(installed.join(asset.spec.name)).unwrap(),
            asset.bytes
        );
    }
    let public = installed.join("public_data.sqlite");
    let modified = fs::metadata(&public).unwrap().modified().unwrap();
    let sentinel = installed.join("unrelated-user-file");
    fs::write(&sentinel, b"keep me").unwrap();

    assert_eq!(install_assets(&dir.0, &ASSETS).unwrap(), installed);
    assert_eq!(fs::metadata(public).unwrap().modified().unwrap(), modified);
    assert_eq!(fs::read(sentinel).unwrap(), b"keep me");
}

#[test]
fn corrupt_existing_bundle_is_preserved_while_a_valid_copy_is_published() {
    let dir = TestDirectory::new();
    let installed = install_assets(&dir.0, &ASSETS).unwrap();
    let public = installed.join("public_data.sqlite");
    fs::write(&public, b"tampered bytes").unwrap();

    let recovered = install_assets(&dir.0, &ASSETS).unwrap();
    assert_ne!(recovered, installed);
    assert_eq!(
        fs::read(recovered.join("public_data.sqlite")).unwrap(),
        b"public fixture"
    );
    assert_eq!(fs::read(public).unwrap(), b"tampered bytes");
    assert_eq!(
        fs::read(installed.join("editorial.sqlite")).unwrap(),
        b"editorial fixture"
    );
}

#[test]
fn retry_after_interrupted_install_preserves_partial_bundle_and_publishes_a_complete_one() {
    let dir = TestDirectory::new();
    let partial = install_assets(&dir.0, &ASSETS).unwrap();
    fs::remove_file(partial.join("editorial.sqlite")).unwrap();
    fs::write(partial.join("incomplete-sentinel"), b"preserve").unwrap();

    let ready = install_assets(&dir.0, &ASSETS).expect("an interrupted install must be retryable");
    assert_ne!(partial, ready);
    assert!(!partial.join("editorial.sqlite").exists());
    assert_eq!(
        fs::read(partial.join("incomplete-sentinel")).unwrap(),
        b"preserve"
    );
    for asset in &ASSETS {
        assert_eq!(fs::read(ready.join(asset.spec.name)).unwrap(), asset.bytes);
    }
}

#[test]
fn failed_publication_preserves_candidate_and_a_retry_can_publish_another() {
    let dir = TestDirectory::new();
    let original = install_assets(&dir.0, &ASSETS).unwrap();
    let cache = original.parent().unwrap();
    let name = original.file_name().unwrap().to_str().unwrap();
    let version = &name[.."xuanshi-".len() + 64];
    let candidate = cache.join(format!("{version}-candidate-interrupted"));
    fs::create_dir(&candidate).unwrap();
    write_candidate(&candidate, &ASSETS).unwrap();
    // A pre-existing directory at the publish-marker path makes create_new
    // fail without relying on platform permissions or an injected test hook.
    let blocked_marker = candidate.join(".complete");
    fs::create_dir(&blocked_marker).unwrap();
    assert!(publish_candidate(&candidate).is_err());
    fs::remove_file(original.join("public_data.sqlite")).unwrap();

    let ready = install_assets(&dir.0, &ASSETS).unwrap();
    assert_ne!(ready, original);
    assert_ne!(ready, candidate);
    assert!(blocked_marker.is_dir());
    assert_eq!(
        fs::read(candidate.join("editorial.sqlite")).unwrap(),
        b"editorial fixture"
    );
    for asset in &ASSETS {
        assert_eq!(fs::read(ready.join(asset.spec.name)).unwrap(), asset.bytes);
    }
}

#[test]
fn concurrent_installers_each_return_a_complete_verified_bundle() {
    let dir = TestDirectory::new();
    let cache = dir.0.join("ownedassetcache");
    fs::create_dir(&cache).unwrap();
    let unknown = cache.join("unrelated-data");
    fs::create_dir(&unknown).unwrap();
    fs::write(unknown.join("keep"), b"safe").unwrap();
    let barrier = Arc::new(Barrier::new(8));
    let mut jobs = Vec::new();
    for _ in 0..8 {
        let barrier = barrier.clone();
        let path = dir.0.clone();
        jobs.push(thread::spawn(move || {
            barrier.wait();
            install_assets(&path, &ASSETS)
        }));
    }
    for job in jobs {
        let ready = job
            .join()
            .unwrap()
            .expect("concurrent installer must see a complete bundle");
        for asset in &ASSETS {
            assert_eq!(fs::read(ready.join(asset.spec.name)).unwrap(), asset.bytes);
        }
    }
    assert_eq!(fs::read(unknown.join("keep")).unwrap(), b"safe");
}

#[test]
fn changing_resource_content_creates_a_new_version_and_preserves_the_old_one() {
    let dir = TestDirectory::new();
    let old = install_assets(&dir.0, &ASSETS).unwrap();
    let mut next = ASSETS;
    next[2].bytes = b"geo fixture v2";
    next[2].spec.len = 14;
    next[2].spec.sha256 = "a9c800a19a776b5d3d0076c83d0752c6813d9e900ae8c83446cdc411285fbe2b";
    let new = install_assets(&dir.0, &next).unwrap();
    assert_ne!(old, new);
    assert_eq!(
        fs::read(old.join("china.geo.json")).unwrap(),
        b"geo fixture"
    );
    assert_eq!(
        fs::read(new.join("china.geo.json")).unwrap(),
        b"geo fixture v2"
    );
}

#[cfg(not(target_os = "android"))]
#[test]
fn desktop_prepares_the_actual_reference_bundle_from_the_resource_directory() {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../rust/horosa-core/resources");
    let unused_private = TestDirectory::new();
    let result = prepare_resources(&root, &unused_private.0).unwrap();
    assert_eq!(result, root.join("xuanshi"));
    assert!(!unused_private.0.join("ownedassetcache").exists());
}

#[test]
fn mismatched_embedded_bytes_are_rejected_before_installation() {
    let dir = TestDirectory::new();
    let mut assets = ASSETS;
    assets[0].bytes = b"wrong contents";
    assert!(install_assets(&dir.0, &assets).is_err());
    assert!(!dir.0.join("ownedassetcache").exists());
}

#[test]
fn files_in_place_of_private_or_cache_directories_are_rejected() {
    let dir = TestDirectory::new();
    let private = dir.0.join("private-file");
    fs::write(&private, b"do not modify").unwrap();
    assert!(install_assets(&private, &ASSETS).is_err());
    assert_eq!(fs::read(private).unwrap(), b"do not modify");

    let cache = dir.0.join("ownedassetcache");
    fs::write(&cache, b"also keep").unwrap();
    assert!(install_assets(&dir.0, &ASSETS).is_err());
    assert_eq!(fs::read(cache).unwrap(), b"also keep");
}

#[cfg(any(unix, windows))]
fn create_dir_symlink(target: &std::path::Path, link: &std::path::Path) -> std::io::Result<()> {
    #[cfg(unix)]
    {
        std::os::unix::fs::symlink(target, link)
    }
    #[cfg(windows)]
    {
        std::os::windows::fs::symlink_dir(target, link)
    }
}

#[cfg(any(unix, windows))]
fn create_file_symlink(target: &std::path::Path, link: &std::path::Path) -> std::io::Result<()> {
    #[cfg(unix)]
    {
        std::os::unix::fs::symlink(target, link)
    }
    #[cfg(windows)]
    {
        std::os::windows::fs::symlink_file(target, link)
    }
}

#[cfg(any(unix, windows))]
#[test]
fn symlink_cache_directory_is_rejected_without_touching_the_target() {
    let dir = TestDirectory::new();
    let target = dir.0.join("outside");
    fs::create_dir(&target).unwrap();
    fs::write(target.join("sentinel"), b"untouched").unwrap();
    let link = dir.0.join("ownedassetcache");
    if let Err(error) = create_dir_symlink(&target, &link) {
        #[cfg(windows)]
        if error.raw_os_error() == Some(1314) {
            eprintln!("symlink test requires Windows developer mode or symbolic-link privilege");
            return;
        }
        panic!("could not create test symlink: {error}");
    }
    assert!(install_assets(&dir.0, &ASSETS).is_err());
    assert_eq!(fs::read(target.join("sentinel")).unwrap(), b"untouched");
    assert_eq!(fs::read_dir(target).unwrap().count(), 1);
}

#[cfg(any(unix, windows))]
#[test]
fn symlink_asset_in_an_existing_bundle_is_not_followed_or_overwritten() {
    let dir = TestDirectory::new();
    let installed = install_assets(&dir.0, &ASSETS).unwrap();
    let external = dir.0.join("outside.sqlite");
    fs::write(&external, b"public fixture").unwrap();
    let link = installed.join("public_data.sqlite");
    fs::remove_file(&link).unwrap();
    if let Err(error) = create_file_symlink(&external, &link) {
        #[cfg(windows)]
        if error.raw_os_error() == Some(1314) {
            eprintln!("symlink test requires Windows developer mode or symbolic-link privilege");
            return;
        }
        panic!("could not create test symlink: {error}");
    }
    let recovered = install_assets(&dir.0, &ASSETS).unwrap();
    assert_ne!(recovered, installed);
    assert_eq!(
        fs::read(recovered.join("public_data.sqlite")).unwrap(),
        b"public fixture"
    );
    assert_eq!(fs::read(external).unwrap(), b"public fixture");
    assert!(fs::symlink_metadata(link).unwrap().file_type().is_symlink());
}

#[test]
fn bounded_workers_keep_their_slot_until_work_ends_after_cancellation() {
    let pool = Arc::new(tokio::sync::Semaphore::new(4));
    let gate = Arc::new((Mutex::new(false), Condvar::new()));
    let (started_tx, started_rx) = mpsc::channel();
    let mut jobs = Vec::new();
    for _ in 0..4 {
        let pool = pool.clone();
        let gate = gate.clone();
        let started = started_tx.clone();
        jobs.push(tauri::async_runtime::spawn(async move {
            let ipc_thread = thread::current().id();
            run_bounded(pool, move || {
                started.send((ipc_thread, thread::current().id())).unwrap();
                let (lock, signal) = &*gate;
                let guard = lock.lock().unwrap();
                let _ = signal
                    .wait_timeout_while(guard, Duration::from_secs(10), |released| !*released)
                    .unwrap();
                Ok(())
            })
            .await
        }));
    }
    for _ in 0..4 {
        let (ipc_thread, worker_thread) = started_rx
            .recv_timeout(Duration::from_secs(5))
            .expect("worker did not start");
        assert_ne!(
            ipc_thread, worker_thread,
            "blocking query ran on the IPC executor thread"
        );
    }
    let fifth = || tauri::async_runtime::block_on(run_bounded(pool.clone(), || Ok(())));
    assert!(
        fifth().is_err(),
        "a fifth concurrent query must be rejected"
    );
    let cancelled = jobs.remove(0);
    cancelled.abort();
    assert!(
        tauri::async_runtime::block_on(cancelled).is_err(),
        "caller was not cancelled"
    );
    assert!(
        fifth().is_err(),
        "cancelling a waiter released a still-running worker's slot"
    );
    {
        let (lock, signal) = &*gate;
        *lock.lock().unwrap() = true;
        signal.notify_all();
    }
    for job in jobs {
        tauri::async_runtime::block_on(job).unwrap().unwrap();
    }
    let deadline = Instant::now() + Duration::from_secs(5);
    while pool.available_permits() != 4 && Instant::now() < deadline {
        thread::sleep(Duration::from_millis(5));
    }
    assert_eq!(
        pool.available_permits(),
        4,
        "completed workers did not release their slots"
    );
    assert!(fifth().is_ok());
}

#[test]
fn native_query_uses_real_core_dispatch_and_propagates_errors() {
    let found =
        tauri::async_runtime::block_on(query("search".to_owned(), json!({"q": "  "}))).unwrap();
    assert_eq!(found, json!([]));
    assert!(tauri::async_runtime::block_on(query("unknown-action".to_owned(), json!({}))).is_err());
    assert!(tauri::async_runtime::block_on(query("search".to_owned(), json!(null))).is_err());
}
