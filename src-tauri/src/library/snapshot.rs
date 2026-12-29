use super::{Failure, Profile};
use rusqlite::{Connection, OptionalExtension};
use serde::Serialize;
use serde_json::Value;
use std::collections::BTreeMap;

#[derive(Serialize)]
pub(crate) struct Snapshot {
    revision: i64,
    books: Vec<Value>,
    words: Vec<Value>,
    familiar: Vec<String>,
    assets: BTreeMap<String, Asset>,
}

#[derive(Serialize)]
struct Asset {
    token: String,
    bytes: u32,
}

pub(super) fn load(db: &mut Connection, profile: Profile) -> Result<Option<Snapshot>, Failure> {
    let name = <&str>::from(profile);
    let tx = db.transaction()?;
    let Some((revision, terms)) = tx
        .query_row(
            "SELECT revision,familiar FROM profiles WHERE profile=?1",
            [name],
            |row| Ok((row.get(0)?, row.get::<_, String>(1)?)),
        )
        .optional()?
    else {
        return Ok(None);
    };
    let mut snapshot = Snapshot {
        revision,
        familiar: serde_json::from_str(&terms)?,
        books: Vec::new(),
        words: Vec::new(),
        assets: BTreeMap::new(),
    };
    snapshot.collect_books(&tx, name)?;
    snapshot.collect_words(&tx, name)?;
    tx.commit()?;
    Ok(Some(snapshot))
}

impl Snapshot {
    fn collect_words(&mut self, db: &Connection, profile: &str) -> Result<(), Failure> {
        let mut statement =
            db.prepare("SELECT record FROM study_units WHERE profile=?1 ORDER BY position")?;
        let mut rows = statement.query([profile])?;
        while let Some(row) = rows.next()? {
            self.words
                .push(serde_json::from_str(&row.get::<_, String>(0)?)?);
        }
        Ok(())
    }

    fn collect_books(&mut self, db: &Connection, profile: &str) -> Result<(), Failure> {
        let mut statement = db.prepare(
            "SELECT b.id,b.metadata,b.cover,b.token,f.bytes,r.progress,r.cfi,m.marks,r.last_opened_at
       FROM books b
       LEFT JOIN files f ON b.token=f.token
       LEFT JOIN reading_positions r ON r.profile=b.profile AND r.book_id=b.id
       LEFT JOIN bookmarks m ON m.profile=b.profile AND m.book_id=b.id
       WHERE b.profile=?1 ORDER BY b.position",
        )?;
        let mut rows = statement.query([profile])?;
        while let Some(row) = rows.next()? {
            let mut record: Value = serde_json::from_str(&row.get::<_, String>(1)?)?;
            let fields = record.as_object_mut().ok_or(Failure::Invalid)?;
            if let Some(cover) = row.get::<_, Option<String>>(2)? {
                fields.insert("cover".into(), Value::String(cover));
            }
            if let Some(token) = row.get::<_, Option<String>>(3)? {
                self.assets.insert(
                    row.get(0)?,
                    Asset {
                        token,
                        bytes: row.get(4)?,
                    },
                );
            }
            fields.insert("progress".into(), Value::from(row.get::<_, f64>(5)?));
            fields.insert("cfi".into(), Value::String(row.get(6)?));
            fields.insert(
                "bookmarks".into(),
                serde_json::from_str(&row.get::<_, String>(7)?)?,
            );
            if let Some(last_opened_at) = row.get::<_, Option<i64>>(8)? {
                fields.insert("lastOpenedAt".into(), Value::from(last_opened_at));
            }
            self.books.push(record);
        }
        Ok(())
    }
}
