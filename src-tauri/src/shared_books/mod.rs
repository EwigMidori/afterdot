//! Native senders publish <random-id>--<display-name> by atomic rename.
//! Only the opaque ID goes back to the host. Never accept a webview path.
#[cfg(not(target_os = "android"))]
mod arrivals;
#[cfg(test)]
mod tests;

use crate::library::{self, Failure, Profile};
use rusqlite::{Connection, params};
use serde::Serialize;
use std::{
    fs::{self, File},
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    time::Duration,
};
#[cfg(not(target_os = "ios"))]
use tauri::Manager;
use tauri::{
    AppHandle,
    ipc::Response,
    plugin::{Builder, TauriPlugin},
};

const LIMIT: u64 = 32 * 1024 * 1024;
const CHUNK: u64 = 512 * 1024;
const BATCH: usize = 10;
const EXPIRY: Duration = Duration::from_secs(86400);

fn inbox(app: &AppHandle) -> Result<PathBuf, Failure> {
    #[cfg(target_os = "ios")]
    let dir = crate::ios_share::inbox(app).ok_or(Failure::Missing)?;
    #[cfg(not(target_os = "ios"))]
    let dir = app.path().app_cache_dir()?.join("shared-books");
    fs::create_dir_all(&dir)?;
    if !fs::symlink_metadata(&dir)?.is_dir() {
        return Err(Failure::Invalid);
    }
    Ok(dir)
}

#[derive(Serialize)]
pub(crate) struct Pending {
    id: String,
    name: String,
    size: u64,
    #[serde(skip)]
    path: PathBuf,
}

fn supported(name: &str, size: u64) -> bool {
    (1..=LIMIT).contains(&size)
        && !name.chars().any(|c| {
            c.is_control()
                || matches!(c, '/' | '\\' | ':' | '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}')
        })
        && name.rsplit_once('.').is_some_and(|(stem, ext)| {
            !stem.trim().is_empty()
                && matches!(
                    ext.to_ascii_lowercase().as_str(),
                    "txt" | "epub" | "mobi" | "azw3"
                )
        })
}

fn pending(dir: &Path) -> Result<Vec<Pending>, Failure> {
    let mut entries = vec![];
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let Some(file) = entry.file_name().to_str().map(String::from) else {
            continue;
        };
        let meta = match entry.metadata() {
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => continue,
            other => other?,
        };
        if !meta.is_file() {
            continue;
        }
        if meta.modified()?.elapsed().is_ok_and(|age| age > EXPIRY) {
            let _ = fs::remove_file(entry.path());
            continue;
        }
        if file.starts_with(".part-") {
            continue;
        }
        let Some((id, name)) = file.split_once("--") else {
            continue;
        };
        if id.is_empty() || !id.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-') {
            continue;
        }
        entries.push(Pending {
            id: id.into(),
            name: name.into(),
            size: if supported(name, meta.len()) {
                meta.len()
            } else {
                0
            },
            path: entry.path(),
        });
    }
    entries.sort_by(|a, b| a.name.cmp(&b.name).then(a.id.cmp(&b.id)));
    Ok(entries)
}

fn find(dir: &Path, id: &str) -> Result<Pending, Failure> {
    pending(dir)?
        .into_iter()
        .find(|p| p.id == id)
        .ok_or(Failure::Missing)
}

#[tauri::command]
pub(crate) async fn shared_list(app: AppHandle) -> Result<Vec<Pending>, Failure> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut files = pending(&inbox(&app)?)?;
        files.truncate(BATCH);
        Ok(files)
    })
    .await?
}

// Compare only same-size books in this profile. An interrupted acknowledgement
// can then be retried without replacing progress or importing a second copy.
fn duplicate(
    db: &Connection,
    profile: Profile,
    file: &mut File,
    size: u64,
) -> Result<bool, Failure> {
    let mut statement = db.prepare(
        "SELECT chunks.token,chunks.offset,chunks.data FROM books
         JOIN files USING(token) JOIN chunks USING(token)
         WHERE books.profile=?1 AND files.bytes=?2 ORDER BY chunks.token,chunks.offset",
    )?;
    let mut rows = statement.query(params![<&str>::from(profile), size])?;
    let mut matched = 0;
    let mut buffer = Vec::new();
    while let Some(row) = rows.next()? {
        let offset: u64 = row.get(1)?;
        if offset == 0 {
            matched = 0;
            file.rewind()?;
        }
        if matched != offset {
            continue;
        }
        let data = row.get_ref(2)?.as_blob().map_err(rusqlite::Error::from)?;
        buffer.resize(data.len(), 0);
        file.read_exact(&mut buffer)?;
        if data == buffer {
            matched += u64::try_from(data.len()).map_err(|_| Failure::Invalid)?;
            if matched == size {
                return Ok(true);
            }
        }
    }
    Ok(false)
}

fn read_chunk(
    db: &Connection,
    profile: Profile,
    item: Pending,
    offset: u64,
) -> Result<Vec<u8>, Failure> {
    if offset >= item.size || !offset.is_multiple_of(CHUNK) {
        return Err(Failure::Invalid);
    }
    let mut file = File::open(item.path)?;
    if offset == 0 && duplicate(db, profile, &mut file, item.size)? {
        return Ok(vec![]);
    }
    file.seek(SeekFrom::Start(offset))?;
    let mut data =
        vec![0; usize::try_from((item.size - offset).min(CHUNK)).map_err(|_| Failure::Invalid)?];
    file.read_exact(&mut data)?;
    Ok(data)
}

#[tauri::command]
pub(crate) async fn shared_read(
    app: AppHandle,
    profile: Profile,
    id: String,
    offset: u64,
) -> Result<Response, Failure> {
    let dir = inbox(&app)?;
    library::execute(app, move |db| {
        read_chunk(db, profile, find(&dir, &id)?, offset).map(Response::new)
    })
    .await
}

#[tauri::command]
pub(crate) async fn shared_remove(app: AppHandle, id: String) -> Result<(), Failure> {
    tauri::async_runtime::spawn_blocking(move || {
        fs::remove_file(find(&inbox(&app)?, &id)?.path)?;
        Ok(())
    })
    .await?
}

#[cfg(any(windows, target_os = "linux"))]
pub(crate) use arrivals::second_instance;

pub(crate) fn init() -> TauriPlugin<tauri::Wry> {
    let plugin = Builder::new("shared-books");
    #[cfg(any(windows, target_os = "linux"))]
    let plugin = plugin.setup(|app, _| {
        arrivals::receive(
            app,
            arrivals::paths(std::env::args_os(), &std::env::current_dir()?),
        );
        Ok(())
    });
    #[cfg(any(target_os = "ios", target_os = "macos"))]
    let plugin = plugin.on_event(|app, event| {
        if let tauri::RunEvent::Opened { urls, .. } = event {
            arrivals::receive(app, urls.iter().filter_map(|url| url.to_file_path().ok()));
        }
    });
    plugin.build()
}
