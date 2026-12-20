use super::{BATCH, Failure, LIMIT, inbox, inbox_dir, supported};
use std::{
    fs::{self, File},
    io::{self, Read},
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{AppHandle, Manager};

#[cfg(any(windows, target_os = "linux"))]
pub(super) fn paths<T: Into<std::ffi::OsString>>(
    args: impl IntoIterator<Item = T>,
    cwd: &Path,
) -> impl Iterator<Item = PathBuf> {
    args.into_iter()
        .skip(1)
        .map(Into::into)
        .filter(|arg| !arg.to_string_lossy().starts_with('-'))
        .map(|arg| {
            let name = arg.to_string_lossy();
            if name.starts_with("file:")
                && let Some(path) = tauri::Url::parse(&name)
                    .ok()
                    .and_then(|url| url.to_file_path().ok())
            {
                return path;
            }
            cwd.join(arg)
        })
}

#[cfg(any(windows, target_os = "linux"))]
pub(crate) fn second_instance(app: &AppHandle, args: Vec<String>, cwd: String) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
    receive(app, paths(args, Path::new(&cwd)));
}

fn stage(dir: &Path, path: &Path, available: u64) -> Result<u64, Failure> {
    let meta = fs::symlink_metadata(path)?;
    let name = path
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or(Failure::Invalid)?;
    if !meta.is_file() || meta.len() > available || !supported(name, meta.len()) {
        return Err(Failure::Invalid);
    }
    let mut output = tempfile::Builder::new().prefix(".part-").tempfile_in(dir)?;
    let mut input = File::open(path)?.take(LIMIT + 1);
    if io::copy(&mut input, &mut output)? != meta.len() {
        return Err(Failure::Invalid);
    }
    let target = dir.join(format!("{:032x}--{name}", rand::random::<u128>()));
    output.persist_noclobber(target).map_err(|e| e.error)?;
    #[cfg(target_os = "ios")]
    remove_inbox_copy(path);
    Ok(meta.len())
}

// UIKit copies documents opened from other apps into the host's Documents/Inbox.
// Only remove a confirmed sandbox copy after the independent queue entry exists.
#[cfg(target_os = "ios")]
fn remove_inbox_copy(path: &Path) {
    let Some(home) = std::env::home_dir() else {
        return;
    };
    let expected = home.join("Documents/Inbox");
    if let (Ok(parent), Ok(copy)) = (expected.canonicalize(), path.canonicalize())
        && copy.parent() == Some(parent.as_path())
        && fs::symlink_metadata(&expected).is_ok_and(|m| m.is_dir())
    {
        let _ = fs::remove_file(path);
    }
}

pub(super) fn enqueue(root: &Path, paths: &[PathBuf]) -> Result<(), Failure> {
    // Serialize concurrent second-instance deliveries, including the capacity check.
    static WRITER: Mutex<()> = Mutex::new(());
    let _guard = WRITER.lock().unwrap_or_else(|e| e.into_inner());
    let profile = inbox::selected(root)?;
    let dir = root.join(profile.map(<&str>::from).unwrap_or("unassigned"));
    inbox::ensure_dir(&dir)?;
    let queued = inbox::entries(&dir, profile)?;
    let available = BATCH.min(100usize.saturating_sub(queued.len()));
    let mut bytes = (512u64 * 1024 * 1024).saturating_sub(queued.iter().map(|p| p.size).sum());
    let mut failed = paths.len() > available;
    for path in paths.iter().take(available) {
        match stage(&dir, path, bytes) {
            Ok(size) => bytes -= size,
            Err(_) => failed = true,
        }
    }
    if failed && !queued.iter().any(|p| p.size == 0) {
        File::create_new(dir.join(format!("{:032x}--error.invalid", rand::random::<u128>())))?;
    }
    Ok(())
}

pub(super) fn receive(app: &AppHandle, paths: impl Iterator<Item = PathBuf>) {
    let paths: Vec<_> = paths.take(BATCH + 1).collect();
    if paths.is_empty() {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let result = inbox_dir(&app).and_then(|dir| enqueue(&dir, &paths));
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.eval(if result.is_ok() {
                "window.dispatchEvent(new Event('shared-books'))"
            } else {
                "window.dispatchEvent(new Event('shared-books-error'))"
            });
        }
    });
}
