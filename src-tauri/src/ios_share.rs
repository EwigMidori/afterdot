use objc2_foundation::{NSFileManager, NSString};
use std::path::PathBuf;
use tauri::Manager;

pub(crate) fn inbox<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> Option<PathBuf> {
    let group = NSString::from_str(&format!("group.{}.share", app.config().identifier));
    let root = NSFileManager::defaultManager()
        .containerURLForSecurityApplicationGroupIdentifier(&group)
        .and_then(|url| url.path())
        .map(|path| PathBuf::from(path.to_string()))
        // Open In still works in development builds created without the extension.
        .or_else(|| app.path().app_cache_dir().ok())?;
    Some(root.join("shared-books"))
}
