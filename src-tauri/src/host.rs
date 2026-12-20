#[cfg(desktop)]
use tauri::webview::NewWindowResponse;
use tauri::{Url, WebviewUrl, WebviewWindowBuilder};

#[cfg(target_os = "ios")]
unsafe extern "C" {
    fn afterdot_bind_appearance(webview: *mut std::ffi::c_void);
}

fn allowed_navigation(url: &Url) -> bool {
    #[cfg(all(feature = "custom-protocol", any(target_os = "android", windows)))]
    let origin = ("https", Some("tauri.localhost"), None);
    #[cfg(all(feature = "custom-protocol", not(any(target_os = "android", windows))))]
    let origin = ("tauri", Some("localhost"), None);
    #[cfg(not(feature = "custom-protocol"))]
    let origin = ("http", Some("127.0.0.1"), Some(5173));

    // Mobile WebViews also ask for a decision on the reader's iframe navigation.
    #[cfg(mobile)]
    if url.scheme() == "blob" {
        return Url::parse(url.path())
            .is_ok_and(|inner| (inner.scheme(), inner.host_str(), inner.port()) == origin);
    }
    (url.scheme(), url.host_str(), url.port()) == origin
}

pub(super) fn builder() -> tauri::Builder<tauri::Wry> {
    let builder = tauri::Builder::default();
    #[cfg(any(windows, target_os = "linux"))]
    let builder = builder.plugin(tauri_plugin_single_instance::init(
        crate::shared_books::second_instance,
    ));
    builder
        .plugin(crate::shared_books::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(crate::backup::BackupWriter::default())
        .manage(crate::wifi::Transfer::default())
        .setup(|app| {
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                // Keep the packaged IndexedDB origin stable across app updates.
                .use_https_scheme(cfg!(feature = "custom-protocol"))
                .on_navigation(allowed_navigation);
            #[cfg(not(target_os = "ios"))]
            let window = window.background_color(tauri::window::Color(250, 249, 246, 255));
            #[cfg(desktop)]
            let window = window
                .title("Afterdot · 句末")
                .inner_size(1100.0, 780.0)
                .min_inner_size(400.0, 520.0)
                .center()
                .disable_drag_drop_handler()
                .on_new_window(|_, _| NewWindowResponse::Deny);
            #[cfg(not(target_os = "ios"))]
            window.build()?;
            #[cfg(target_os = "ios")]
            window.build()?.with_webview(|view| {
                // SAFETY: Tauri provides the active WKWebView on the main thread.
                // The native handler never retains this borrowed pointer.
                unsafe { afterdot_bind_appearance(view.inner()) }
            })?;
            Ok(())
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allows_only_the_active_application_origin() {
        #[cfg(any(target_os = "android", windows))]
        let packaged = Url::parse("https://tauri.localhost/index.html#reader").unwrap();
        #[cfg(not(any(target_os = "android", windows)))]
        let packaged = Url::parse("tauri://localhost/index.html#reader").unwrap();
        let vite = Url::parse("http://127.0.0.1:5173/").unwrap();
        assert_eq!(
            allowed_navigation(&packaged),
            cfg!(feature = "custom-protocol")
        );
        assert_eq!(
            allowed_navigation(&vite),
            !cfg!(feature = "custom-protocol")
        );
        for address in [
            "https://example.org/",
            "http://tauri.localhost/",
            "https://tauri.localhost.example.org/",
            "https://tauri.localhost:5173/",
            "http://127.0.0.1:5174/",
            "blob:https://example.org/chapter",
            "file:///C:/book.epub",
        ] {
            assert!(
                !allowed_navigation(&Url::parse(address).unwrap()),
                "{address}"
            );
        }
    }

    #[cfg(feature = "custom-protocol")]
    #[test]
    fn embeds_the_entry_point_and_its_local_assets() {
        let context: tauri::Context<tauri::Wry> = tauri::generate_context!();
        let assets = context.assets();
        let bytes = assets
            .get(&"index.html".into())
            .expect("missing index.html");
        let html = std::str::from_utf8(&bytes).unwrap();
        let entries = html.split('"').filter(|value| value.starts_with("./"));
        let mut bundled_script = false;
        for path in entries {
            let key = path.trim_start_matches("./").into();
            assert!(assets.get(&key).is_some(), "missing {path}");
            bundled_script |= path.ends_with(".js");
        }
        assert!(
            bundled_script,
            "expected a locally bundled application script"
        );
    }
}
