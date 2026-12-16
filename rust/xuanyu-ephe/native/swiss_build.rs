use std::path::Path;

/// Compile unchanged upstream sources through a small I/O compatibility
/// header. Shared with isolated verification harnesses so they test the same
/// native archive configuration as the production crate.
pub fn compile(vendor: &Path, native: &Path) {
    let out = std::path::PathBuf::from(std::env::var_os("OUT_DIR").unwrap());
    let mut library = cc::Build::new();
    library.include(vendor).include(native).warnings(false);
    for file in [
        "swephlib.c",
        "swedate.c",
        "swehouse.c",
        "swecl.c",
        "swejpl.c",
        "swemmoon.c",
        "swemplan.c",
        "swehel.c",
    ] {
        let wrapper = out.join(format!("xuanyu_{file}"));
        std::fs::write(
            &wrapper,
            format!("#include \"xuanyu_swiss_io.h\"\n#include \"{file}\"\n"),
        )
        .unwrap();
        library.file(wrapper);
    }
    library.file(native.join("xuanyu_swiss_segments.c"));
    library.file(native.join("xuanyu_swiss_io.c"));
    println!("cargo:rerun-if-changed={}", vendor.display());
    println!("cargo:rerun-if-changed={}", native.display());
    library.compile("swisseph");
    if std::env::var("CARGO_CFG_TARGET_FAMILY").as_deref() == Ok("unix") {
        println!("cargo:rustc-link-lib=m");
    }
}
