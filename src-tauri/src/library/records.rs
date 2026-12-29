use super::{Failure, Profile, files, model::BookTimestamps, reading::ReadingPatch};
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde::Deserialize;
use serde_json::Value;
use std::collections::BTreeSet;

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub(crate) enum Write {
    Save {
        change: Box<Change>,
    },
    Reading {
        profile: Profile,
        id: String,
        patch: ReadingPatch,
    },
    Restore {
        en: Box<Change>,
        ja: Box<Change>,
    },
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Change {
    profile: Profile,
    revision: i64,
    familiar: Option<Vec<String>>,
    books: List,
    words: List,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct List {
    remove: Vec<String>,
    put: Vec<Item>,
    reorder: Vec<(String, u32)>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Item {
    position: u32,
    record: Value,
    upload: Option<String>,
}

pub(super) fn write(db: &mut Connection, change: Write) -> Result<(), Failure> {
    let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    match change {
        Write::Save { change } => change.apply(&tx, false)?,
        Write::Reading { profile, id, patch } => patch.update(&tx, profile, &id)?,
        Write::Restore { en, ja } => {
            if !matches!((en.profile, ja.profile), (Profile::En, Profile::Ja)) {
                return Err(Failure::Invalid);
            }
            en.apply(&tx, true)?;
            ja.apply(&tx, true)?;
        }
    }
    Ok(tx.commit()?)
}

impl Change {
    fn apply(self, db: &Connection, replace: bool) -> Result<(), Failure> {
        let name = <&str>::from(self.profile);
        let revision: i64 = db
            .query_row(
                "SELECT revision FROM profiles WHERE profile=?1",
                [name],
                |r| r.get(0),
            )
            .optional()?
            .unwrap_or(0);
        if revision != self.revision {
            return Err(Failure::Conflict);
        }
        if replace {
            db.execute("DELETE FROM profiles WHERE profile=?1", [name])?;
        }
        if replace || revision == 0 {
            db.execute(
                "INSERT INTO profiles(profile,revision) VALUES(?1,?2)",
                params![name, revision + 1],
            )?;
        } else {
            db.execute(
                "UPDATE profiles SET revision=revision+1 WHERE profile=?1",
                [name],
            )?;
        }
        if let Some(terms) = self.familiar {
            if terms.len() > 30_000
                || terms
                    .iter()
                    .any(|term| term.is_empty() || term.encode_utf16().count() > 72)
            {
                return Err(Failure::Invalid);
            }
            db.execute(
                "UPDATE profiles SET familiar=?1 WHERE profile=?2",
                params![serde_json::to_string(&terms)?, name],
            )?;
        }
        self.books.apply(db, name, Collection::Books)?;
        self.words.apply(db, name, Collection::Words)?;
        Ok(())
    }
}

enum Collection {
    Books,
    Words,
}

impl List {
    fn apply(self, db: &Connection, profile: &str, collection: Collection) -> Result<(), Failure> {
        if self.remove.is_empty() && self.reorder.is_empty() && self.put.is_empty() {
            return Ok(());
        }
        let (deletion, movement) = match collection {
            Collection::Books => (
                "DELETE FROM books WHERE profile=?1 AND id=?2",
                "UPDATE books SET position=?3 WHERE profile=?1 AND id=?2",
            ),
            Collection::Words => (
                "DELETE FROM study_units WHERE profile=?1 AND id=?2",
                "UPDATE study_units SET position=?3 WHERE profile=?1 AND id=?2",
            ),
        };
        let mut seen = BTreeSet::new();
        for id in self.remove {
            if db.prepare_cached(deletion)?.execute(params![profile, id])? != 1 || !seen.insert(id)
            {
                return Err(Failure::Invalid);
            }
        }
        for (id, position) in self.reorder {
            if db
                .prepare_cached(movement)?
                .execute(params![profile, id, position])?
                != 1
                || !seen.insert(id)
            {
                return Err(Failure::Invalid);
            }
        }
        for item in self.put {
            let id = item
                .record
                .get("id")
                .and_then(Value::as_str)
                .filter(|id| !id.is_empty())
                .ok_or(Failure::Invalid)?
                .to_owned();
            match collection {
                Collection::Books => item.book(db, profile, &id)?,
                Collection::Words => item.word(db, profile, &id)?,
            }
            if !seen.insert(id) {
                return Err(Failure::Invalid);
            }
        }
        Ok(())
    }
}

impl Item {
    fn word(mut self, db: &Connection, profile: &str, id: &str) -> Result<(), Failure> {
        if self.upload.is_some() {
            return Err(Failure::Invalid);
        }
        let fields = self.record.as_object_mut().ok_or(Failure::Invalid)?;
        let language = fields
            .entry("explanationLanguage")
            .or_insert_with(|| Value::from("zh-Hans"));
        match (language.as_str(), profile) {
            (Some("zh-Hans"), _) | (Some("en"), "ja") => {}
            _ => return Err(Failure::Invalid),
        }
        db.prepare_cached(
            "INSERT INTO study_units(profile,id,position,record) VALUES(?1,?2,?3,?4)
     ON CONFLICT(profile,id) DO UPDATE SET position=?3,record=?4",
        )?
        .execute(params![
            profile,
            id,
            self.position,
            serde_json::to_string(&self.record)?
        ])?;
        Ok(())
    }
    fn book(mut self, db: &Connection, profile: &str, id: &str) -> Result<(), Failure> {
        let timestamps: BookTimestamps =
            serde_json::from_value(self.record.clone()).map_err(|_| Failure::Invalid)?;
        if !timestamps.valid() {
            return Err(Failure::Invalid);
        }
        let fields = self.record.as_object_mut().ok_or(Failure::Invalid)?;
        let cover = fields.remove("cover");
        let thumbnail = cover.as_ref().and_then(Value::as_str);
        let existing: Option<(Option<String>, Option<String>)> = db
            .prepare_cached(
                "SELECT token, json_extract(metadata, '$.sample') FROM books WHERE profile=?1 AND id=?2",
            )?
            .query_row(params![profile, id], |r| Ok((r.get(0)?, r.get(1)?)))
            .optional()?;
        let sample = fields.get("sample");
        let sync_file = match fields.get("syncFile") {
            None => true,
            Some(Value::Bool(flag)) => *flag,
            Some(_) => return Err(Failure::Invalid),
        };
        if fields.get("profile").and_then(Value::as_str) != Some(profile)
            || sample.is_some_and(|s| s.as_str() != Some(id))
            || thumbnail.is_some_and(|s| s.len() > 160 * 1024)
        {
            return Err(Failure::Invalid);
        }
        if sample.is_some() {
            if self.upload.is_some() {
                return Err(Failure::Invalid);
            }
            if let Some((previous_token, previous_sample)) = &existing
                && (previous_token.is_some() || previous_sample.is_none())
            {
                return Err(Failure::Invalid);
            }
        } else if let Some((previous_token, previous_sample)) = &existing {
            if previous_sample.is_some() {
                return Err(Failure::Invalid);
            }
            match (previous_token.is_some(), self.upload.is_some()) {
                (true, true) => return Err(Failure::Invalid),
                (false, false) if sync_file => return Err(Failure::Missing),
                _ => {}
            }
        } else if self.upload.is_none() && sync_file {
            return Err(Failure::Missing);
        }
        if let Some(token) = &self.upload {
            files::publish(db, token)?
        }
        let reading = ReadingPatch::take(fields)?;
        let metadata = serde_json::to_string(&self.record)?;
        db.prepare_cached(
            "INSERT INTO books(profile,id,position,metadata,cover,token) VALUES(?1,?2,?3,?4,?5,?6)
        ON CONFLICT(profile,id) DO UPDATE SET position=?3,metadata=?4,
          cover=CASE WHEN ?7 THEN ?5 ELSE books.cover END,
          token=COALESCE(books.token, ?6)",
        )?
        .execute(params![
            profile,
            id,
            self.position,
            metadata,
            thumbnail,
            self.upload,
            cover.is_some()
        ])?;
        reading.save(db, profile, id)
    }
}
