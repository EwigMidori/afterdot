fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("ios") {
        println!("cargo::rerun-if-changed=src/wifi/interfaces.c");
        cc::Build::new()
            .file("src/wifi/interfaces.c")
            .compile("afterdot_interfaces");
    }
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("android") {
        println!("cargo::rustc-link-arg-cdylib=-Wl,-z,max-page-size=16384");
    }
    println!("cargo::rerun-if-changed=icons/icon.ico");
    #[cfg(feature = "custom-protocol")]
    println!("cargo::rerun-if-changed=../dist");
    tauri_build::build();
}
