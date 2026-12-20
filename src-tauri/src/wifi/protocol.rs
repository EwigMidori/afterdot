use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde::{Deserialize, Serialize};

#[derive(Serialize)]
#[serde(tag = "stage", rename_all = "snake_case")]
pub enum Status {
    Waiting { seconds: u64 },
    Receiving,
    Ready { request: u32, operation: Operation },
}

#[derive(Clone, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Operation {
    Shelf,
    Upload { name: String, size: usize },
    Rename { id: String, title: String },
    Remove { id: String },
}

// Explicit allowlist at the IPC boundary. No file handle, thumbnail, vocabulary,
// bookmark, paragraph or device-specific credential is sent to the browser.
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Entry {
    id: String,
    title: String,
    author: String,
    format: String,
    progress: f64,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Completion {
    Listed { profile: String, books: Vec<Entry> },
    Saved,
    Invalid,
    Missing,
    Storage,
}

#[derive(Serialize)]
struct Catalog {
    profile: String,
    seconds: u64,
    books: Vec<Entry>,
}

impl Completion {
    pub(super) fn response(self, operation: &Operation, seconds: u64) -> Response {
        let status = match (self, operation) {
            (Self::Listed { profile, books }, Operation::Shelf) => {
                let list = Catalog {
                    profile,
                    books,
                    seconds,
                };
                return match serde_json::to_vec(&list) {
                    Ok(bytes) => (
                        [(axum::http::header::CONTENT_TYPE, "application/json")],
                        bytes,
                    )
                        .into_response(),
                    Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
                };
            }
            (Self::Saved, Operation::Upload { .. }) => StatusCode::CREATED,
            (Self::Saved, Operation::Rename { .. } | Operation::Remove { .. }) => {
                StatusCode::NO_CONTENT
            }
            (Self::Invalid, _) => StatusCode::UNPROCESSABLE_ENTITY,
            (Self::Missing, _) => StatusCode::NOT_FOUND,
            (Self::Storage, _) => StatusCode::INSUFFICIENT_STORAGE,
            _ => StatusCode::SERVICE_UNAVAILABLE,
        };
        status.into_response()
    }
}
