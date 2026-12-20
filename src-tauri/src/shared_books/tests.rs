use super::*;

fn database() -> Connection {
    let db = Connection::open_in_memory().unwrap();
    db.execute_batch(include_str!("../library/schema.sql"))
        .unwrap();
    db
}

#[test]
fn checks_boundaries_and_cleans_abandoned_parts() {
    let dir = tempfile::tempdir().unwrap();
    let part = dir.path().join(".part-123");
    File::create(&part)
        .unwrap()
        .set_modified(std::time::SystemTime::UNIX_EPOCH)
        .unwrap();
    for name in [
        "a--error.invalid",
        "b--book.txt.exe",
        "c--a\u{202e}.epub",
        "d--empty.txt",
    ] {
        File::create(dir.path().join(name)).unwrap();
    }
    File::create(dir.path().join("f--long.txt"))
        .unwrap()
        .set_len(LIMIT + 1)
        .unwrap();
    let items = pending(dir.path()).unwrap();
    assert_eq!(items.len(), 5);
    assert!(items.iter().all(|p| p.size == 0));
    assert!(!part.exists());
    assert!(find(dir.path(), "../a").is_err());
    assert!(supported("novel.AZW3", LIMIT));
    assert!(supported("novel.MOBI", 1));
}

#[test]
fn compares_bytes_across_chunks_only_within_the_destination_profile() {
    let dir = tempfile::tempdir().unwrap();
    let db = database();
    db.execute_batch(
        "INSERT INTO profiles(profile,revision) VALUES('en',1);
       INSERT INTO files(token,bytes,received,published) VALUES ('a',6,6,1);
       INSERT INTO books(profile,id,position,metadata,token) VALUES ('en','x',0,'{}','a');
       INSERT INTO chunks VALUES('a',0,x'616263'),('a',3,x'646566');",
    )
    .unwrap();
    let path = dir.path().join("ab--book.txt");
    fs::write(&path, b"abcdef").unwrap();
    let read = |profile| read_chunk(&db, profile, find(dir.path(), "ab").unwrap(), 0).unwrap();
    assert!(read(Profile::En).is_empty());
    assert_eq!(read(Profile::Ja), b"abcdef");
    fs::write(path, b"abcdeg").unwrap();
    assert_eq!(read(Profile::En), b"abcdeg");
}

#[cfg(any(windows, target_os = "linux"))]
#[test]
fn cold_and_warm_launch_publish_stable_copies_and_reject_excess() {
    let cwd = tempfile::tempdir().unwrap();
    let dir = tempfile::tempdir().unwrap();
    let name = "山 海.TXT";
    let original = cwd.path().join(name);
    fs::write(&original, vec![17u8; usize::try_from(CHUNK).unwrap() + 1]).unwrap();
    let url = tauri::Url::from_file_path(&original).unwrap();
    for arg in [name, url.as_str()] {
        let files: Vec<_> = arrivals::paths(["app", "--ignored", arg], cwd.path()).collect();
        assert_eq!(files, std::slice::from_ref(&original));
        arrivals::enqueue(dir.path(), &files).unwrap();
    }
    let files = pending(dir.path()).unwrap();
    assert_eq!(files.len(), 2);
    assert_ne!(files[0].id, files[1].id);
    let db = database();
    assert_eq!(
        read_chunk(
            &db,
            Profile::En,
            find(dir.path(), &files[0].id).unwrap(),
            CHUNK
        )
        .unwrap(),
        [17]
    );
    arrivals::enqueue(dir.path(), &vec![original.clone(); BATCH]).unwrap();
    let all = pending(dir.path()).unwrap();
    assert_eq!(all.iter().filter(|p| p.size > 0).count(), BATCH);
    assert_eq!(all.iter().filter(|p| p.size == 0).count(), 1);
    for entry in all {
        fs::remove_file(entry.path).unwrap()
    }
    assert!(original.exists());
    assert!(pending(dir.path()).unwrap().is_empty());
}
