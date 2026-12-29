use super::{
    Failure, Profile, connect,
    files::{self, BLOCK, Part},
    records, snapshot,
};
use base64::{Engine, engine::general_purpose::STANDARD};
use rusqlite::Connection;
use serde_json::{Value, json};
use std::sync::{Arc, Barrier};

const TOKEN: &str = "6866066e-0a36-4e01-ad8c-c0d9c6b59402";

fn setup() -> (tempfile::TempDir, Connection) {
    let dir = tempfile::tempdir().unwrap();
    let db = connect(&dir.path().join("test.sqlite3")).unwrap();
    (dir, db)
}

fn patch(profile: &str, revision: i64) -> Value {
    let empty = json!({"put":[],"remove":[],"reorder":[]});
    json!({"profile":profile,"revision":revision,"words":empty,"books":empty})
}
fn save(db: &mut Connection, change: Value) -> Result<(), Failure> {
    records::write(
        db,
        serde_json::from_value(json!({"kind":"save","change":change})).unwrap(),
    )
}
fn state(db: &mut Connection, profile: Profile) -> Value {
    serde_json::to_value(snapshot::load(db, profile).unwrap()).unwrap()
}
fn part(offset: u32, bytes: u32) -> Part {
    let fill = u8::try_from(offset / BLOCK).unwrap();
    let len = usize::try_from((bytes - offset).min(BLOCK)).unwrap();
    Part {
        token: TOKEN.to_owned(),
        offset,
        bytes,
        body: STANDARD.encode(vec![fill; len]),
    }
}
fn new_book() -> Value {
    let mut change = patch("en", 0);
    change["books"]["put"] = json!([{"position":0,"record":{
        "id":"m","profile":"en","bookmarks":[],"cfi":"","progress":0.0,"cover":"data:image/png;base64,AA=="
    },"upload":TOKEN}]);
    change["words"]["put"] = json!([{"position":0,"record":{
        "id":"word","status":"learning","memory":{"due":"2026-12-20T10:00:00.000Z"}
    }}]);
    change["familiar"] = json!(["book"]);
    change
}

#[test]
fn migrates_both_v1_profiles_without_changing_reading_files_or_reviews() {
    let (dir, mut db) = setup();
    files::stage(&mut db, part(0, 7)).unwrap();
    save(&mut db, new_book()).unwrap();
    turn(
        &mut db,
        json!({"progress":0.6,"cfi":"c","bookmarks":[{"cfi":"c","chapter":"1","progress":0.6}]}),
    )
    .unwrap();
    let mut ja = patch("ja", 0);
    ja["words"]["put"] = json!([{"position":0,"record":{
        "id":"cat","term":"猫","meaning":"猫","translation":"猫在睡觉。",
        "memory":{"due":"2026-12-20T10:00:00.000Z","repetitions":1},
        "history":[{"reviewed":"2026-12-19T10:00:00.000Z","grade":"good"}]
    }}]);
    save(&mut db, ja).unwrap();
    let expected = [Profile::En, Profile::Ja].map(|profile| state(&mut db, profile));
    db.execute_batch(
        "UPDATE study_units SET record=json_remove(record,'$.explanationLanguage');
                      PRAGMA user_version=1;",
    )
    .unwrap();
    drop(db);
    let path = dir.path().join("test.sqlite3");
    let mut db = connect(&path).unwrap();
    assert_eq!(
        db.pragma_query_value(None, "user_version", |r| r.get::<_, i64>(0))
            .unwrap(),
        3
    );
    assert_eq!(
        [Profile::En, Profile::Ja].map(|profile| state(&mut db, profile)),
        expected
    );
    assert_eq!(
        files::read(&db, Profile::En, "m", TOKEN, 0).unwrap(),
        vec![0; 7]
    );
    let mut extra = patch("ja", 1);
    extra["words"]["put"] = json!([{"position":1,"record":{
        "id":"cat-en","term":"猫！","meaning":"A cat!","explanationLanguage":"en","kind":"sentence"
    }}]);
    save(&mut db, extra).unwrap();
    drop(db);
    let mut db = connect(&path).unwrap();
    let saved = state(&mut db, Profile::Ja);
    assert_eq!(saved["words"][0], expected[1]["words"][0]);
    assert_eq!(saved["words"][0]["explanationLanguage"], "zh-Hans");
    assert_eq!(saved["words"][1]["explanationLanguage"], "en");
    assert_eq!(saved["words"][1]["kind"], "sentence");
}

#[test]
fn failed_v1_upgrade_keeps_original_version_and_records() {
    let (dir, mut db) = setup();
    save(&mut db, patch("en", 0)).unwrap();
    db.execute_batch(
        "INSERT INTO study_units VALUES('en','a',0,'{}'),('en','b',1,'broken');
                      PRAGMA user_version=1;",
    )
    .unwrap();
    drop(db);
    let path = dir.path().join("test.sqlite3");
    assert!(connect(&path).is_err());
    let db = Connection::open(path).unwrap();
    assert_eq!(
        db.pragma_query_value(None, "user_version", |r| r.get::<_, i64>(0))
            .unwrap(),
        1
    );
    assert_eq!(
        db.query_row("SELECT record FROM study_units WHERE id='a'", [], |r| {
            r.get::<_, String>(0)
        })
        .unwrap(),
        "{}"
    );
}

#[test]
fn incomplete_out_of_order_and_replayed_parts_never_publish() {
    let (_dir, mut db) = setup();
    let size = BLOCK * 2 + 5;
    assert!(files::stage(&mut db, part(BLOCK, size)).is_err());
    files::stage(&mut db, part(0, size)).unwrap();
    assert!(files::stage(&mut db, part(0, size)).is_err());
    assert!(files::stage(&mut db, part(BLOCK * 2, size)).is_err());
    assert!(matches!(save(&mut db, new_book()), Err(Failure::Missing)));
    assert!(state(&mut db, Profile::En).is_null());
    files::discard(&mut db, &[TOKEN.to_owned()]).unwrap();
    let orphan_count: i64 = db
        .query_row("SELECT COUNT(*) FROM chunks", [], |row| row.get(0))
        .unwrap();
    assert_eq!(orphan_count, 0);
}

#[test]
fn large_book_survives_restart_with_progress_without_changing_its_attachment() {
    let (dir, mut db) = setup();
    let size = 24 * 1024 * 1024 + 17;
    for offset in (0..size).step_by(usize::try_from(BLOCK).unwrap()) {
        files::stage(&mut db, part(offset, size)).unwrap();
    }
    save(&mut db, new_book()).unwrap();
    files::discard(&mut db, &[TOKEN.to_owned()]).unwrap();
    turn(&mut db, json!({"progress":0.71,"cfi":"chapter-three"})).unwrap();
    drop(db);
    let mut db = connect(&dir.path().join("test.sqlite3")).unwrap();
    let result = state(&mut db, Profile::En);
    assert_eq!(result["revision"], 1);
    assert_eq!(result["books"][0]["progress"], 0.71);
    assert_eq!(result["books"][0]["cover"], "data:image/png;base64,AA==");
    assert_eq!(
        result["words"][0]["memory"]["due"],
        "2026-12-20T10:00:00.000Z"
    );
    assert_eq!(result["familiar"], json!(["book"]));
    assert_eq!(result["assets"]["m"]["bytes"], size);
    assert_eq!(
        files::read(&db, Profile::En, "m", TOKEN, BLOCK * 32).unwrap(),
        vec![32; 17]
    );
    assert!(matches!(
        files::read(&db, Profile::Ja, "m", TOKEN, 0),
        Err(Failure::Missing)
    ));
    let mut remove = patch("en", 1);
    remove["books"]["remove"] = json!(["m"]);
    save(&mut db, remove).unwrap();
    let after = state(&mut db, Profile::En);
    assert_eq!(after["books"], json!([]));
    assert_eq!(after["words"], result["words"]);
    let used: i64 = db
        .query_row("SELECT COUNT(*) FROM chunks", [], |row| row.get(0))
        .unwrap();
    assert_eq!(used, 0);
}

#[test]
fn second_profile_failure_rolls_back_both_libraries_and_their_files() {
    let (_dir, mut db) = setup();
    files::stage(&mut db, part(0, 8)).unwrap();
    save(&mut db, new_book()).unwrap();
    save(&mut db, patch("ja", 0)).unwrap();
    let before = state(&mut db, Profile::En);
    let mut invalid = patch("ja", 1);
    invalid["books"]["put"] =
        json!([{"position":0,"record":{"profile":"en","sample":"bad","id":"bad"}}]);
    let request = json!({"kind":"restore","en":patch("en",1),"ja":invalid});
    assert!(matches!(
        records::write(&mut db, serde_json::from_value(request).unwrap()),
        Err(Failure::Invalid)
    ));
    assert_eq!(state(&mut db, Profile::En), before);
    assert_eq!(
        files::read(&db, Profile::En, "m", TOKEN, 0).unwrap(),
        vec![0; 8]
    );
    assert_eq!(state(&mut db, Profile::Ja)["revision"], 1);
    let request = json!({"kind":"restore","en":patch("en",1),"ja":patch("ja",1)});
    records::write(&mut db, serde_json::from_value(request).unwrap()).unwrap();
    assert_eq!(state(&mut db, Profile::Ja)["revision"], 2);
    assert!(files::read(&db, Profile::En, "m", TOKEN, 0).is_err());
    assert!(matches!(
        save(&mut db, patch("en", 1)),
        Err(Failure::Conflict)
    ));
}

#[test]
fn stale_window_cannot_overwrite_a_concurrent_review() {
    let (dir, mut db) = setup();
    save(&mut db, patch("en", 0)).unwrap();
    let start = Arc::new(Barrier::new(2));
    let windows = ["alpha", "beta"].map(|term| {
        let barrier = Arc::clone(&start);
        let path = dir.path().join("test.sqlite3");
        std::thread::spawn(move || {
            let mut conn = connect(&path).unwrap();
            let mut change = patch("en", 1);
            change["words"]["put"] = json!([{"record":{"id":term},"position":0}]);
            barrier.wait();
            save(&mut conn, change)
        })
    });
    let results = windows.map(|thread| thread.join().unwrap());
    assert_eq!(results.iter().filter(|item| item.is_ok()).count(), 1);
    assert_eq!(
        results
            .iter()
            .filter(|item| matches!(item, Err(Failure::Conflict)))
            .count(),
        1
    );
    assert_eq!(state(&mut db, Profile::En)["revision"], 2);
}

fn turn(db: &mut Connection, patch: Value) -> Result<(), Failure> {
    records::write(
        db,
        serde_json::from_value(json!({"kind":"reading","profile":"en","id":"m","patch":patch}))
            .unwrap(),
    )
}

#[test]
fn reading_without_a_study_table_avoids_all_catalog_and_vocabulary_queries() {
    let (_dir, mut db) = setup();
    files::stage(&mut db, part(0, 4)).unwrap();
    save(&mut db, new_book()).unwrap();
    // Names are unavailable for any attempted SQL read or write.
    db.execute_batch(
        "ALTER TABLE study_units RENAME TO parked_units;
                    ALTER TABLE books RENAME TO parked_books;
                    ALTER TABLE profiles RENAME TO parked_profiles;
                    ALTER TABLE bookmarks RENAME TO parked_bookmarks;",
    )
    .unwrap();
    let initial = db.total_changes();
    turn(&mut db, json!({"progress":0.4,"cfi":"six"})).unwrap();
    assert_eq!(db.total_changes() - initial, 1);
    db.execute_batch("ALTER TABLE parked_bookmarks RENAME TO bookmarks;")
        .unwrap();
    turn(
        &mut db,
        json!({"bookmarks":[{"cfi":"six","chapter":"chapter","progress":0.4}]}),
    )
    .unwrap();
    assert!(turn(&mut db, json!({"progress":-1,"cfi":"thirteen"})).is_err());
    assert_eq!(
        db.query_row("SELECT cfi FROM reading_positions", [], |r| r
            .get::<_, String>(0))
            .unwrap(),
        "six"
    );
    assert!(
        db.query_row("SELECT marks FROM bookmarks", [], |r| r.get::<_, String>(0))
            .unwrap()
            .contains("six")
    );
}

#[test]
fn simultaneous_first_launches_can_open_both_languages() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("startup.sqlite3");
    let start = Arc::new(Barrier::new(2));
    let writers = ["en", "ja"].map(|profile| {
        let file = path.to_path_buf();
        let gate = Arc::clone(&start);
        std::thread::spawn(move || {
            gate.wait();
            let mut database = connect(&file)?;
            save(&mut database, patch(profile, 0))
        })
    });
    for writer in writers {
        writer.join().unwrap().unwrap();
    }
    let mut db = connect(&path).unwrap();
    assert_eq!(state(&mut db, Profile::En)["revision"], 1);
    assert_eq!(state(&mut db, Profile::Ja)["revision"], 1);
}

#[test]
fn non_sample_book_without_upload_is_rejected_unless_sync_file_is_explicitly_false() {
    let (_dir, mut db) = setup();

    // Missing syncFile (legacy default = true) without upload -> Failure::Missing.
    let mut legacy_missing = patch("en", 0);
    legacy_missing["books"]["put"] = json!([{
        "position": 0,
        "record": {"id": "legacy", "profile": "en", "bookmarks": [], "cfi": "", "progress": 0.0}
    }]);
    assert!(matches!(save(&mut db, legacy_missing), Err(Failure::Missing)));

    // Explicit syncFile: true without upload -> Failure::Missing.
    let mut synced_missing = patch("en", 0);
    synced_missing["books"]["put"] = json!([{
        "position": 0,
        "record": {"id": "synced", "profile": "en", "syncFile": true, "bookmarks": [], "cfi": "", "progress": 0.0}
    }]);
    assert!(matches!(save(&mut db, synced_missing), Err(Failure::Missing)));

    // Malformed non-boolean syncFile -> Failure::Invalid.
    let mut bad_flag = patch("en", 0);
    bad_flag["books"]["put"] = json!([{
        "position": 0,
        "record": {"id": "bad", "profile": "en", "syncFile": "false", "bookmarks": [], "cfi": "", "progress": 0.0}
    }]);
    assert!(matches!(save(&mut db, bad_flag), Err(Failure::Invalid)));
}

#[test]
fn metadata_only_sync_file_false_book_persists_reports_file_not_synced_and_supports_late_attach() {
    let (_dir, mut db) = setup();

    // Restore a metadata-only syncFile:false book without any staged upload.
    let mut en = patch("en", 0);
    en["books"]["put"] = json!([{
        "position": 0,
        "record": {
            "id": "remote-only",
            "profile": "en",
            "title": "Dune",
            "syncFile": false,
            "fileBytes": 9,
            "bookmarks": [{"cfi": "c1", "chapter": "One", "progress": 0.25}],
            "cfi": "c1",
            "progress": 0.25
        }
    }]);
    let restore_req = json!({"kind": "restore", "en": en, "ja": patch("ja", 0)});
    records::write(&mut db, serde_json::from_value(restore_req).unwrap()).unwrap();

    let loaded = state(&mut db, Profile::En);
    assert_eq!(loaded["books"][0]["id"], "remote-only");
    assert_eq!(loaded["books"][0]["syncFile"], false);
    assert_eq!(loaded["books"][0]["progress"], 0.25);
    assert!(loaded["assets"].get("remote-only").is_none());

    // Reading before original file import returns FileNotSynced ("file_not_synced").
    let read_err = files::read(&db, Profile::En, "remote-only", TOKEN, 0).unwrap_err();
    assert!(matches!(read_err, Failure::FileNotSynced));
    assert_eq!(serde_json::to_value(&read_err).unwrap(), json!("file_not_synced"));

    // Flipping syncFile back to true without attaching a file fails closed.
    let mut flip_without_file = patch("en", 1);
    flip_without_file["books"]["put"] = json!([{
        "position": 0,
        "record": {
            "id": "remote-only",
            "profile": "en",
            "title": "Dune",
            "syncFile": true,
            "bookmarks": [{"cfi": "c1", "chapter": "One", "progress": 0.25}],
            "cfi": "c1",
            "progress": 0.25
        }
    }]);
    assert!(matches!(save(&mut db, flip_without_file), Err(Failure::Missing)));

    // Later attaching the staged original book file binds books.token and enables reading.
    files::stage(&mut db, part(0, 9)).unwrap();
    let mut attach = patch("en", 1);
    attach["books"]["put"] = json!([{
        "position": 0,
        "record": {
            "id": "remote-only",
            "profile": "en",
            "title": "Dune",
            "syncFile": false,
            "fileBytes": 9,
            "bookmarks": [{"cfi": "c1", "chapter": "One", "progress": 0.4}],
            "cfi": "c2",
            "progress": 0.4
        },
        "upload": TOKEN
    }]);
    save(&mut db, attach).unwrap();

    let after = state(&mut db, Profile::En);
    assert_eq!(after["assets"]["remote-only"]["token"], TOKEN);
    assert_eq!(after["assets"]["remote-only"]["bytes"], 9);
    assert_eq!(after["books"][0]["progress"], 0.4);
    assert_eq!(
        files::read(&db, Profile::En, "remote-only", TOKEN, 0).unwrap(),
        vec![0; 9]
    );

    // Once bound, replacing the attachment via Save remains forbidden.
    let second_token = "11111111-1111-4111-8111-111111111111";
    let mut rebind = patch("en", 2);
    rebind["books"]["put"] = json!([{
        "position": 0,
        "record": {
            "id": "remote-only",
            "profile": "en",
            "syncFile": false,
            "bookmarks": [],
            "cfi": "c2",
            "progress": 0.4
        },
        "upload": second_token
    }]);
    assert!(matches!(save(&mut db, rebind), Err(Failure::Invalid)));
}

#[test]
fn legacy_book_record_without_sync_file_remains_fully_compatible() {
    let (_dir, mut db) = setup();
    files::stage(&mut db, part(0, 6)).unwrap();
    save(&mut db, new_book()).unwrap();
    let loaded = state(&mut db, Profile::En);
    assert!(loaded["books"][0].get("syncFile").is_none());
    assert_eq!(loaded["assets"]["m"]["bytes"], 6);

    // Updating a legacy book to syncFile:false preserves its existing local file attachment.
    let mut pause = patch("en", 1);
    pause["books"]["put"] = json!([{
        "position": 0,
        "record": {
            "id": "m",
            "profile": "en",
            "syncFile": false,
            "bookmarks": [],
            "cfi": "c1",
            "progress": 0.3
        }
    }]);
    save(&mut db, pause).unwrap();
    let paused = state(&mut db, Profile::En);
    assert_eq!(paused["books"][0]["syncFile"], false);
    assert_eq!(paused["assets"]["m"]["bytes"], 6);
    assert_eq!(
        files::read(&db, Profile::En, "m", TOKEN, 0).unwrap(),
        vec![0; 6]
    );
}

#[test]
fn book_timestamps_use_camel_case_and_skip_missing_fields() {
    use super::model::BookTimestamps;

    let parsed: BookTimestamps = serde_json::from_value(json!({"lastOpenedAt": 42})).unwrap();
    assert_eq!(parsed.last_opened_at, Some(42));
    assert_eq!(parsed.added_at, None);
    assert_eq!(
        serde_json::to_value(&parsed).unwrap(),
        json!({"lastOpenedAt": 42})
    );
    let negative: BookTimestamps = serde_json::from_value(json!({"lastOpenedAt": -1})).unwrap();
    assert!(!negative.valid());
    assert!(serde_json::from_value::<BookTimestamps>(json!({"addedAt": 1.5})).is_err());
    let beyond_safe: BookTimestamps =
        serde_json::from_value(json!({"addedAt": 9_007_199_254_740_992_u64})).unwrap();
    assert!(!beyond_safe.valid());
    let safe: BookTimestamps =
        serde_json::from_value(json!({"addedAt": 9_007_199_254_740_991_u64})).unwrap();
    assert!(safe.valid());
}

#[test]
fn saves_added_at_and_updates_last_opened_at_across_reading_turns() {
    let (_dir, mut db) = setup();
    files::stage(&mut db, part(0, 5)).unwrap();
    let mut change = new_book();
    change["books"]["put"][0]["record"]["addedAt"] = json!(100);
    change["books"]["put"][0]["record"]["lastOpenedAt"] = json!(200);
    save(&mut db, change).unwrap();

    let loaded = state(&mut db, Profile::En);
    assert_eq!(loaded["books"][0]["addedAt"], 100);
    assert_eq!(loaded["books"][0]["lastOpenedAt"], 200);

    turn(&mut db, json!({"progress": 0.25, "cfi": "c"})).unwrap();
    let advanced = state(&mut db, Profile::En);
    assert_eq!(advanced["books"][0]["lastOpenedAt"], 200);
    assert_eq!(advanced["books"][0]["progress"], 0.25);

    turn(&mut db, json!({"lastOpenedAt": 300})).unwrap();
    let opened = state(&mut db, Profile::En);
    assert_eq!(opened["books"][0]["lastOpenedAt"], 300);
    assert_eq!(opened["books"][0]["progress"], 0.25);

    assert!(matches!(
        turn(&mut db, json!({"lastOpenedAt": -1})),
        Err(Failure::Invalid)
    ));

    let mut bad = patch("en", 1);
    bad["books"]["put"] = json!([{
        "position": 0,
        "record": {
            "id": "m",
            "profile": "en",
            "addedAt": 1.5,
            "bookmarks": [],
            "cfi": "c",
            "progress": 0.25
        }
    }]);
    assert!(matches!(save(&mut db, bad), Err(Failure::Invalid)));
}

#[test]
fn v2_database_adds_last_opened_column_without_losing_reading_data() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("v2.sqlite3");
    {
        let db = Connection::open(&path).unwrap();
        db.execute_batch(
            "CREATE TABLE profiles(profile TEXT PRIMARY KEY CHECK(profile IN ('en','ja')), revision INTEGER NOT NULL CHECK(revision >= 1), familiar TEXT NOT NULL DEFAULT '[]');
             CREATE TABLE files(token TEXT PRIMARY KEY, bytes INTEGER NOT NULL CHECK(bytes > 0), received INTEGER NOT NULL DEFAULT 0 CHECK(received BETWEEN 0 AND bytes), published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)), staged_at INTEGER NOT NULL DEFAULT(unixepoch()));
             CREATE TABLE chunks(token TEXT NOT NULL REFERENCES files(token) ON DELETE CASCADE, offset INTEGER NOT NULL CHECK(offset >= 0), data BLOB NOT NULL, PRIMARY KEY(token, offset));
             CREATE TABLE books(profile TEXT NOT NULL REFERENCES profiles(profile) ON DELETE CASCADE, id TEXT NOT NULL, position INTEGER NOT NULL CHECK(position >= 0), metadata TEXT NOT NULL, cover TEXT, token TEXT UNIQUE REFERENCES files(token), PRIMARY KEY(profile,id));
             CREATE TABLE reading_positions(profile TEXT NOT NULL, book_id TEXT NOT NULL, progress REAL NOT NULL CHECK(progress BETWEEN 0 AND 1), cfi TEXT NOT NULL, PRIMARY KEY(profile,book_id), FOREIGN KEY(profile,book_id) REFERENCES books(profile,id) ON DELETE CASCADE);
             CREATE TABLE bookmarks(profile TEXT NOT NULL, book_id TEXT NOT NULL, marks TEXT NOT NULL, PRIMARY KEY(profile,book_id), FOREIGN KEY(profile,book_id) REFERENCES books(profile,id) ON DELETE CASCADE);
             CREATE TABLE study_units(profile TEXT NOT NULL REFERENCES profiles(profile) ON DELETE CASCADE, id TEXT NOT NULL, position INTEGER NOT NULL CHECK(position >= 0), record TEXT NOT NULL, PRIMARY KEY(profile,id));
             INSERT INTO profiles(profile,revision) VALUES('en',1);
             INSERT INTO books(profile,id,position,metadata) VALUES('en','legacy',0,'{\"id\":\"legacy\",\"profile\":\"en\",\"title\":\"Old\",\"format\":\"txt\"}');
             INSERT INTO reading_positions VALUES('en','legacy',0.4,'c1');
             INSERT INTO bookmarks VALUES('en','legacy','[]');
             PRAGMA user_version=2;",
        )
        .unwrap();
    }

    let mut db = connect(&path).unwrap();
    assert_eq!(
        db.pragma_query_value(None, "user_version", |r| r.get::<_, i64>(0))
            .unwrap(),
        3
    );
    let loaded = state(&mut db, Profile::En);
    assert_eq!(loaded["books"][0]["progress"], 0.4);
    assert!(loaded["books"][0].get("lastOpenedAt").is_none());

    records::write(
        &mut db,
        serde_json::from_value(json!({
            "kind": "reading",
            "profile": "en",
            "id": "legacy",
            "patch": {"lastOpenedAt": 1234}
        }))
        .unwrap(),
    )
    .unwrap();
    let updated = state(&mut db, Profile::En);
    assert_eq!(updated["books"][0]["lastOpenedAt"], 1234);
    assert_eq!(updated["books"][0]["progress"], 0.4);
    assert_eq!(updated["books"][0]["cfi"], "c1");
}
