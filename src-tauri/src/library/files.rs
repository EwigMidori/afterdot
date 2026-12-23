use super::{Failure, Profile};
use base64::{Engine, engine::general_purpose::STANDARD};
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde::Deserialize;

const LIMIT: u32 = 128 * 1024 * 1024;
pub(super) const BLOCK: u32 = 768 * 1024;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Part {
    pub(super) token: String,
    pub(super) bytes: u32,
    pub(super) offset: u32,
    pub(super) body: String,
}

// Publish by linking a completed immutable file from a book record. A crashed
// import leaves only invisible temporary rows, never a partially readable book.
pub(super) fn stage(db: &mut Connection, part: Part) -> Result<(), Failure> {
    let Part {
        token,
        bytes,
        offset,
        body,
    } = part;
    if !(1..=LIMIT).contains(&bytes)
        || offset >= bytes
        || !offset.is_multiple_of(BLOCK)
        || body.len() > 1_048_576
        || token.len() != 36
        || !token.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-')
    {
        return Err(Failure::Invalid);
    }
    let data = STANDARD.decode(body)?;
    let length = usize::try_from((bytes - offset).min(BLOCK)).map_err(|_| Failure::Invalid)?;
    if data.len() != length {
        return Err(Failure::Invalid);
    }
    let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    if offset == 0 {
        tx.execute(
            "DELETE FROM files WHERE published=0 AND staged_at<unixepoch()-86400",
            [],
        )?;
        tx.execute(
            "INSERT INTO files(token,bytes) VALUES(?1,?2)",
            params![token, bytes],
        )?;
    }
    let changed=tx.execute(
        "UPDATE files SET received=received+?1 WHERE token=?2 AND received=?3 AND bytes=?4 AND published=0",
        params![length,token,offset,bytes])?;
    if changed != 1 {
        return Err(Failure::Invalid);
    }
    tx.execute(
        "INSERT INTO chunks(token,offset,data) VALUES(?1,?2,?3)",
        params![token, offset, data],
    )?;
    tx.commit()?;
    Ok(())
}

pub(super) fn discard(db: &mut Connection, tokens: &[String]) -> Result<(), Failure> {
    let tx = db.transaction()?;
    for token in tokens {
        tx.execute("DELETE FROM files WHERE token=?1 AND published=0", [token])?;
    }
    Ok(tx.commit()?)
}

pub(super) fn publish(db: &Connection, token: &str) -> Result<(), Failure> {
    let published = db.execute(
        "UPDATE files SET published=1 WHERE token=?1 AND published=0 AND bytes=received",
        [token],
    )?;
    if published != 1 {
        return Err(Failure::Missing);
    }
    Ok(())
}

pub(super) fn read(
    db: &Connection,
    profile: Profile,
    id: &str,
    token: &str,
    offset: u32,
) -> Result<Vec<u8>, Failure> {
    // Include the version token so a restore between reads cannot splice
    // together two different editions with the same book id.
    let profile = <&str>::from(profile);
    if let Some(data) = db
        .query_row(
            "SELECT chunks.data FROM chunks JOIN books USING(token)
             WHERE books.profile=?1 AND books.id=?2
               AND chunks.token=?3 AND chunks.offset=?4",
            params![profile, id, token, offset],
            |row| row.get(0),
        )
        .optional()?
    {
        return Ok(data);
    }
    let metadata_only: bool = db
        .query_row(
            "SELECT token IS NULL AND json_extract(metadata, '$.syncFile') = 0
             FROM books WHERE profile=?1 AND id=?2",
            params![profile, id],
            |row| row.get(0),
        )
        .optional()?
        .unwrap_or(false);
    if metadata_only {
        return Err(Failure::FileNotSynced);
    }
    Err(Failure::Missing)
}
