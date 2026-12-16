//! Build identity for `/api/v1/version` and response headers.
//!
//! M0 keeps this intentionally dependency-free: the git SHA is advisory, never
//! used for calculation or cache keys yet. A missing git binary (packaged
//! source tarball) degrades to `unknown` instead of failing the build.
use std::process::Command;

fn main() {
    println!("cargo:rerun-if-changed=../../.git/HEAD");
    let sha = Command::new("git")
        .args(["rev-parse", "--short", "HEAD"])
        .output()
        .ok()
        .filter(|out| out.status.success())
        .map(|out| String::from_utf8_lossy(&out.stdout).trim().to_string())
        .filter(|sha| !sha.is_empty())
        .unwrap_or_else(|| "unknown".into());
    println!("cargo:rustc-env=XUANYU_GIT_SHA={sha}");
}
