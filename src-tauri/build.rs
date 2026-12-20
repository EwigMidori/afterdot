fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("ios") {
        println!("cargo::rerun-if-changed=src/wifi/interfaces.c");
        cc::Build::new()
            .file("src/wifi/interfaces.c")
            .compile("afterdot_interfaces");
        println!("cargo::rerun-if-changed=src/ios_appearance.m");
        cc::Build::new()
            .file("src/ios_appearance.m")
            .flag("-fobjc-arc")
            .compile("afterdot_appearance");
    }
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("android") {
        println!("cargo::rustc-link-arg-cdylib=-Wl,-z,max-page-size=16384");
    }
    println!("cargo::rerun-if-changed=icons/icon.ico");
    #[cfg(feature = "custom-protocol")]
    println!("cargo::rerun-if-changed=../dist");
    tauri_build::build();
}
