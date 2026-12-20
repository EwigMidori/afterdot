//! Only the system picker can supply a destination. A WebView may append
//! ordered chunks to its current export but cannot pass a local path.
use base64::{Engine, engine::general_purpose::STANDARD};
use std::io::{self, Write};
use std::sync::{
    Mutex, MutexGuard,
    atomic::{AtomicU32, Ordering},
};
use tauri::{AppHandle, State, async_runtime::spawn_blocking};
use tauri_plugin_dialog::{DialogExt, FilePath};
use tempfile::NamedTempFile;
use time::OffsetDateTime;

const MAX_ARCHIVE: u32 = 512 * 1024 * 1024;
const MAX_ENCODED_CHUNK: usize = 384 * 1024;

#[derive(Debug, thiserror::Error, serde::Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum BackupError {
    #[error("Backup archive is too large or missing")]
    Size,
    #[error("Invalid backup destination")]
    Destination,
    #[error("The save operation is no longer active")]
    Session,
    #[error("Invalid or out-of-order backup data")]
    Chunk,
    #[error("Invalid binary chunk")]
    Encoding {
        #[from]
        #[serde(skip)]
        source: base64::DecodeError,
    },
    #[error("Failed to save the archive")]
    Io {
        #[from]
        #[serde(skip)]
        source: io::Error,
    },
    #[error("System file service failed")]
    Host {
        #[from]
        #[serde(skip)]
        source: tauri::Error,
    },
}

#[derive(Default)]
pub struct BackupWriter {
    sequence: AtomicU32,
    active: Mutex<Option<Staging>>,
}

struct Staging {
    id: u32,
    total: u32,
    offset: u32,
    file: NamedTempFile,
    output: FilePath,
}

impl BackupWriter {
    fn lock(&self) -> Result<MutexGuard<'_, Option<Staging>>, BackupError> {
        self.active.lock().map_err(|_| BackupError::Session)
    }

    fn take(&self, id: u32) -> Result<Staging, BackupError> {
        let mut active = self.lock()?;
        if active.as_ref().is_none_or(|stage| stage.id != id) {
            return Err(BackupError::Session);
        }
        active.take().ok_or(BackupError::Session)
    }
}

impl Staging {
    fn create(id: u32, total: u32, output: FilePath, app: &AppHandle) -> Result<Self, BackupError> {
        let file = match &output {
            FilePath::Path(path) => {
                if !path
                    .extension()
                    .is_some_and(|ext| ext.eq_ignore_ascii_case("zip"))
                {
                    return Err(BackupError::Destination);
                }
                NamedTempFile::new_in(path.parent().ok_or(BackupError::Destination)?)?
            }
            FilePath::Url(uri) if mobile_destination(uri, cfg!(target_os = "ios")) => {
                use tauri::Manager;
                let cache = app.path().app_cache_dir()?;
                std::fs::create_dir_all(&cache)?;
                NamedTempFile::new_in(cache)?
            }
            _ => return Err(BackupError::Destination),
        };
        Ok(Self {
            id,
            total,
            offset: 0,
            file,
            output,
        })
    }

    fn append(&mut self, offset: u32, data: &str) -> Result<(), BackupError> {
        if offset != self.offset || data.len() > MAX_ENCODED_CHUNK || data.is_empty() {
            return Err(BackupError::Chunk);
        }
        let block = STANDARD.decode(data)?;
        let len = u32::try_from(block.len()).map_err(|_| BackupError::Size)?;
        if len > self.total - self.offset || (offset == 0 && !block.starts_with(b"PK\x03\x04")) {
            return Err(BackupError::Chunk);
        }
        self.file.write_all(&block)?;
        self.offset += len;
        Ok(())
    }

    fn finish(
        mut self,
        open_document: impl FnOnce(FilePath) -> io::Result<std::fs::File>,
    ) -> Result<(), BackupError> {
        if self.offset != self.total
            || self.file.as_file().metadata()?.len() != u64::from(self.total)
        {
            return Err(BackupError::Chunk);
        }
        self.file.as_file().sync_all()?;
        match self.output {
            FilePath::Path(path) => {
                self.file.persist(path).map_err(|e| e.error)?;
            }
            document @ FilePath::Url(_) => {
                use std::io::Seek;
                self.file.rewind()?;
                let mut out = open_document(document)?;
                if io::copy(&mut self.file, &mut out)? != u64::from(self.total) {
                    return Err(BackupError::Chunk);
                }
                out.flush()?;
            }
        }
        Ok(())
    }
}

// The iOS picker exports a placeholder file and grants access to its URL,
// not write access to the containing directory. Stage inside the sandbox.
fn mobile_destination(uri: &tauri::Url, ios: bool) -> bool {
    if ios {
        uri.scheme() == "file"
            && uri
                .path()
                .rsplit_once('.')
                .is_some_and(|(_, ext)| ext.eq_ignore_ascii_case("zip"))
    } else {
        uri.scheme() == "content"
    }
}

#[tauri::command]
pub async fn backup_start(
    app: AppHandle,
    writer: State<'_, BackupWriter>,
    total: u32,
) -> Result<Option<u32>, BackupError> {
    if !(22..=MAX_ARCHIVE).contains(&total) {
        return Err(BackupError::Size);
    }
    let id = writer.sequence.fetch_add(1, Ordering::Relaxed);
    let stage = spawn_blocking(move || {
        let now = OffsetDateTime::now_utc();
        let name = format!(
            "Afterdot-{:04}{:02}{:02}-{:02}{:02}{:02}Z.zip",
            now.year(),
            u8::from(now.month()),
            now.day(),
            now.hour(),
            now.minute(),
            now.second()
        );
        app.dialog()
            .file()
            .set_file_name(name)
            .add_filter("Afterdot", &["zip"])
            .blocking_save_file()
            .map(|output| Staging::create(id, total, output, &app))
            .transpose()
    })
    .await??;
    if let Some(staging) = stage {
        *writer.lock()? = Some(staging);
        Ok(Some(id))
    } else {
        Ok(None)
    }
}

#[tauri::command]
pub async fn backup_chunk(
    writer: State<'_, BackupWriter>,
    id: u32,
    offset: u32,
    data: String,
) -> Result<(), BackupError> {
    let mut active = writer.lock()?;
    let stage = active
        .as_mut()
        .filter(|stage| stage.id == id)
        .ok_or(BackupError::Session)?;
    stage.append(offset, &data)
}

#[tauri::command]
pub async fn backup_finish(
    app: AppHandle,
    writer: State<'_, BackupWriter>,
    id: u32,
) -> Result<(), BackupError> {
    let stage = writer.take(id)?;
    spawn_blocking(move || {
        use tauri_plugin_fs::{FsExt, OpenOptions};
        #[cfg(target_os = "ios")]
        let mut scope = None;
        let result = stage.finish(|document| {
            let mut options = OpenOptions::new();
            options.write(true).create(true).truncate(true);
            #[cfg(target_os = "ios")]
            {
                scope = Some(document.clone());
            }
            app.fs().open(document, options)
        });
        #[cfg(target_os = "ios")]
        if let Some(document) = scope {
            let release = app.fs().stop_accessing_security_scoped_resource(document);
            result?;
            return release.map_err(|_| BackupError::Destination);
        }
        result
    })
    .await?
}

#[tauri::command]
pub fn backup_abort(writer: State<'_, BackupWriter>, id: u32) -> Result<(), BackupError> {
    drop(writer.take(id)?);
    Ok(())
}

#[cfg(test)]
mod tests;
