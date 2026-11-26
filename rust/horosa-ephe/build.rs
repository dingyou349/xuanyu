//! Compile the pinned, unmodified Swiss Ephemeris sources through the shared
//! I/O compatibility header. Moved from `web/src-tauri` so the shell and the
//! future service link the same archive configuration.
#[path = "native/swiss_build.rs"]
mod swiss_build;

fn main() {
    let manifest_dir = std::path::PathBuf::from(
        std::env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR"),
    );
    swiss_build::compile(
        &manifest_dir.join("vendor/swisseph"),
        &manifest_dir.join("native"),
    );
}
