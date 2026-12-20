use super::{Failure, Profile};
use rusqlite::{Connection, params};
use serde::Deserialize;
use serde_json::{Map, Value};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct ReadingPatch {
    cfi: Option<String>,
    progress: Option<f64>,
    bookmarks: Option<Vec<Value>>,
}

impl ReadingPatch {
    pub(super) fn take(fields: &mut Map<String, Value>) -> Result<Self, Failure> {
        let mut reading = Map::new();
        for key in ["cfi", "progress", "bookmarks"] {
            reading.insert(key.to_owned(), fields.remove(key).ok_or(Failure::Invalid)?);
        }
        Ok(serde_json::from_value(Value::Object(reading))?)
    }

    // Only import, restore and full catalog edits go through this path.
    pub(super) fn save(self, db: &Connection, profile: &str, id: &str) -> Result<(), Failure> {
        let (Some(cfi), Some(progress), Some(marks)) = (self.cfi, self.progress, self.bookmarks)
        else {
            return Err(Failure::Invalid);
        };
        db.prepare_cached(
            "INSERT INTO reading_positions(profile,book_id,progress,cfi) VALUES(?1,?2,?3,?4)
          ON CONFLICT(profile,book_id) DO UPDATE SET progress=?3,cfi=?4",
        )?
        .execute(params![profile, id, progress, cfi])?;
        db.prepare_cached(
            "INSERT INTO bookmarks(profile,book_id,marks) VALUES(?1,?2,?3)
          ON CONFLICT(profile,book_id) DO UPDATE SET marks=?3",
        )?
        .execute(params![profile, id, serde_json::to_string(&marks)?])?;
        Ok(())
    }

    // Frequent page turns touch a single position row. A bookmark edit can
    // atomically include the current CFI without loading the study records.
    pub(super) fn update(self, db: &Connection, profile: Profile, id: &str) -> Result<(), Failure> {
        let name = <&str>::from(profile);
        if self.progress.is_some() || self.cfi.is_some() {
            let count = db.execute(
                "UPDATE reading_positions
         SET progress=COALESCE(?3,progress),cfi=COALESCE(?4,cfi)
         WHERE profile=?1 AND book_id=?2",
                params![name, id, self.progress, self.cfi],
            )?;
            if count != 1 {
                return Err(Failure::Missing);
            }
        } else if self.bookmarks.is_none() {
            return Err(Failure::Invalid);
        }
        if let Some(marks) = self.bookmarks {
            let count = db.execute(
                "UPDATE bookmarks SET marks=?3 WHERE profile=?1 AND book_id=?2",
                params![name, id, serde_json::to_string(&marks)?],
            )?;
            if count != 1 {
                return Err(Failure::Missing);
            }
        }
        Ok(())
    }
}
