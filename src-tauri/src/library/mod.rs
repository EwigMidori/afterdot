mod files;
mod reading;
mod records;
mod snapshot;
#[cfg(test)]
mod tests;

use files::Part;
use records::Write;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use snapshot::Snapshot;
use std::{path::Path, time::Duration};
use tauri::{AppHandle, Manager, ipc::Response};

#[derive(thiserror::Error, Debug)]
pub(crate) enum Failure {
    #[error("The library was changed by another reader")]
    Conflict,
    #[error("The book record or file is invalid")]
    Invalid,
    #[error("The file is missing or incomplete")]
    Missing,
    #[error("Database operation failed")]
    Sql(#[from] rusqlite::Error),
    #[error("Book chunk is not valid base64")]
    Encoding(#[from] base64::DecodeError),
    #[error("Invalid saved metadata")]
    Metadata(#[from] serde_json::Error),
    #[error("Cannot create the application data directory")]
    Directory(#[from] std::io::Error),
    #[error("Could not access local storage")]
    Host(#[from] tauri::Error),
}

// Preserve causes for local diagnosis; only stable codes cross the IPC boundary.
impl Serialize for Failure {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(match self {
            Self::Conflict => "conflict",
            Self::Missing => "missing",
            Self::Invalid | Self::Encoding(_) | Self::Metadata(_) => "invalid",
            _ => "storage",
        })
    }
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Profile {
    En,
    Ja,
}

impl From<Profile> for &'static str {
    fn from(value: Profile) -> Self {
        match value {
            Profile::En => "en",
            Profile::Ja => "ja",
        }
    }
}

fn connect(file: &Path) -> Result<Connection, Failure> {
    let db = Connection::open(file)?;
    db.busy_timeout(Duration::from_secs(8))?;
    db.pragma_update(None, "foreign_keys", true)?;
    let version: i64 = db.pragma_query_value(None, "user_version", |row| row.get(0))?;
    match version {
        0 => {
            // Concurrent first launches must serialize before changing schema.
            // Switching journal modes here can fail immediately with SQLITE_BUSY.
            db.execute_batch("BEGIN IMMEDIATE")?;
            let current: i64 = db.pragma_query_value(None, "user_version", |row| row.get(0))?;
            if current == 0 {
                db.execute_batch(include_str!("schema.sql"))?;
                db.execute_batch("PRAGMA user_version=1")?;
            } else if current != 1 {
                return Err(Failure::Invalid);
            }
            db.execute_batch("COMMIT")?;
        }
        1 => {}
        _ => return Err(Failure::Invalid),
    }
    Ok(db)
}

async fn execute<T: Send + 'static>(
    app: AppHandle,
    op: impl FnOnce(&mut Connection) -> Result<T, Failure> + Send + 'static,
) -> Result<T, Failure> {
    let dir = app.path().app_local_data_dir()?;
    tauri::async_runtime::spawn_blocking(move || {
        std::fs::create_dir_all(&dir)?;
        let mut db = connect(&dir.join("library.sqlite3"))?;
        op(&mut db)
    })
    .await?
}

#[tauri::command]
pub(crate) async fn library_load(
    app: AppHandle,
    profile: Profile,
) -> Result<Option<Snapshot>, Failure> {
    execute(app, move |db| snapshot::load(db, profile)).await
}

#[tauri::command]
pub(crate) async fn library_write(app: AppHandle, request: Write) -> Result<(), Failure> {
    execute(app, move |db| records::write(db, request)).await
}

#[tauri::command]
pub(crate) async fn library_stage(app: AppHandle, part: Part) -> Result<(), Failure> {
    execute(app, move |db| files::stage(db, part)).await
}

#[tauri::command]
pub(crate) async fn library_discard(app: AppHandle, tokens: Vec<String>) -> Result<(), Failure> {
    execute(app, move |db| files::discard(db, &tokens)).await
}

#[tauri::command]
pub(crate) async fn library_file(
    app: AppHandle,
    profile: Profile,
    id: String,
    token: String,
    offset: u32,
) -> Result<Response, Failure> {
    execute(app, move |db| {
        files::read(db, profile, &id, &token, offset).map(Response::new)
    })
    .await
}
