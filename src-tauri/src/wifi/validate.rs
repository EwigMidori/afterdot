use super::protocol::Operation;
use axum::{
    body::{Body, Bytes, to_bytes},
    http::{HeaderMap, StatusCode, header},
};
use percent_encoding::percent_decode_str;

pub(super) const MAX_BYTES: usize = 32 * 1024 * 1024;

pub(super) async fn parse(
    path: &str,
    headers: &HeaderMap,
    body: Body,
) -> Result<(Operation, Bytes), StatusCode> {
    const INVALID: StatusCode = StatusCode::UNPROCESSABLE_ENTITY;
    if path == "/upload" {
        let size = headers
            .get(header::CONTENT_LENGTH)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.parse::<u64>().ok())
            .ok_or(StatusCode::LENGTH_REQUIRED)?;
        let size = usize::try_from(size).map_err(|_| StatusCode::PAYLOAD_TOO_LARGE)?;
        if size > MAX_BYTES {
            return Err(StatusCode::PAYLOAD_TOO_LARGE);
        }
        if size == 0 {
            return Err(StatusCode::BAD_REQUEST);
        }
        let (name, kind) = headers
            .get("x-afterdot-name")
            .and_then(|v| v.to_str().ok())
            .and_then(valid_name)
            .ok_or(StatusCode::UNPROCESSABLE_ENTITY)?;
        let data = to_bytes(body, size)
            .await
            .map_err(|_| StatusCode::BAD_REQUEST)?;
        if data.len() != size {
            return Err(StatusCode::BAD_REQUEST);
        }
        if !kind.accepts(&data) {
            return Err(StatusCode::UNPROCESSABLE_ENTITY);
        }

        return Ok((Operation::Upload { name, size }, data));
    }
    if path == "/shelf" {
        return Ok((Operation::Shelf, Bytes::new()));
    }
    let value = |key: &'static str| {
        headers
            .get(key)
            .and_then(|v| v.to_str().ok())
            .ok_or(INVALID)
    };
    let id = value("x-afterdot-id")?;
    if !(1..=128).contains(&id.len())
        || id == "__proto__"
        || !id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err(INVALID);
    }
    let id = id.to_owned();
    let command = match path {
        "/rename" => {
            let raw = value("x-afterdot-title")?;
            let decoded = percent_decode_str(raw).decode_utf8().map_err(|_| INVALID)?;
            let title = decoded.trim();
            if title.is_empty() || title.chars().count() > 120 || title.chars().any(unsafe_char) {
                return Err(INVALID);
            }
            Operation::Rename {
                id,
                title: title.to_owned(),
            }
        }
        "/remove" => Operation::Remove { id },
        _ => return Err(StatusCode::NOT_FOUND),
    };
    Ok((command, Bytes::new()))
}

fn unsafe_char(c: char) -> bool {
    c.is_control() || matches!(c,'\u{202a}'..='\u{202e}'|'\u{2066}'..='\u{2069}')
}

// Metadata remains display-only: no user-provided name is passed to a filesystem API.
fn valid_name(raw: &str) -> Option<(String, BookKind)> {
    let decoded = percent_decode_str(raw).decode_utf8().ok()?;
    let name = decoded.trim();
    if name.len() > 240
        || name.starts_with('.')
        || name.contains(['/', '\\', ':', '"', '*', '?', '<', '>', '|'])
        || name.chars().any(unsafe_char)
    {
        return None;
    }
    let (label, extension) = name.rsplit_once('.')?;
    if label.trim().is_empty() {
        return None;
    }
    let kind = match extension.to_ascii_lowercase().as_str() {
        "epub" => BookKind::Epub,
        "txt" => BookKind::Text,
        "mobi" | "azw3" => BookKind::Mobipocket,
        _ => return None,
    };
    Some((name.to_owned(), kind))
}

enum BookKind {
    Epub,
    Text,
    Mobipocket,
}

impl BookKind {
    fn accepts(&self, data: &[u8]) -> bool {
        match self {
            Self::Epub => data.starts_with(b"PK\x03\x04"),
            Self::Text => !data.contains(&0) && !data.starts_with(b"PK\x03\x04"),
            Self::Mobipocket => mobi_header(data).is_some(),
        }
    }
}

// This only screens the container before import. The reading engine
// validates the document, including any embedded KF8 rendition, on import.
fn mobi_header(data: &[u8]) -> Option<()> {
    const DIRECTORY: usize = 78;
    const ENTRY: usize = 8;
    if data.get(60..68)? != b"BOOKMOBI" {
        return None;
    }
    let count = usize::from(u16::from_be_bytes(data.get(76..78)?.try_into().ok()?));
    if count < 2 {
        return None;
    }
    let offset = |pos| {
        let raw = u32::from_be_bytes(data.get(pos..pos + 4)?.try_into().ok()?);
        usize::try_from(raw).ok()
    };
    let start = offset(DIRECTORY)?;
    let end = offset(DIRECTORY + ENTRY)?;
    if start < DIRECTORY + count * ENTRY || end >= data.len() {
        return None;
    }
    let header = data.get(start..end)?;
    let text_records = usize::from(u16::from_be_bytes(header.get(8..10)?.try_into().ok()?));
    if header.len() < 248 || text_records == 0 || text_records >= count {
        return None;
    }
    let encryption = header.get(12..14)?;
    (encryption == [0, 0] && header.get(16..20)? == b"MOBI").then_some(())
}
