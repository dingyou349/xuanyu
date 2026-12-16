fn main() {
    if std::env::var("CARGO_CFG_TARGET_ARCH").as_deref() != Ok("wasm32")
        || std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("unknown")
    {
        return;
    }

    let vendor = std::path::Path::new("vendor/arm-math");
    println!("cargo:rerun-if-changed={}", vendor.display());
    let mut build = cc::Build::new();
    build
        .include(vendor)
        .flag("-fno-builtin")
        .flag("-fno-fast-math")
        .flag("-ffp-contract=off")
        .flag("-fvisibility=hidden")
        .define("hidden", Some(""))
        .define("exp", Some("xuanyu_formula_exp"))
        .define("log", Some("xuanyu_formula_log"))
        .define("pow", Some("xuanyu_formula_pow"))
        .define("__exp_data", Some("xuanyu_formula_exp_data"))
        .define("__log_data", Some("xuanyu_formula_log_data"))
        .define("__pow_log_data", Some("xuanyu_formula_pow_log_data"));
    for source in [
        "exp.c",
        "exp_data.c",
        "log.c",
        "log_data.c",
        "pow.c",
        "pow_data.c",
    ] {
        build.file(vendor.join(source));
    }
    build.compile("xuanyu_formula_arm_math");
}
