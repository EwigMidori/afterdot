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
    let items = next_batch(dir.path(), Profile::Ja, vec![]).unwrap();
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
    let en = dir.path().join("en");
    let ja = dir.path().join("ja");
    fs::create_dir(&en).unwrap();
    fs::create_dir(&ja).unwrap();
    let path = en.join("ab--book.txt");
    fs::write(&path, b"abcdef").unwrap();
    fs::write(ja.join("cd--book.txt"), b"abcdef").unwrap();
    let read = |id, profile| read_chunk(&db, profile, find(dir.path(), id).unwrap(), 0);
    assert!(read("ab", Profile::En).unwrap().is_empty());
    assert_eq!(read("cd", Profile::Ja).unwrap(), b"abcdef");
    assert!(matches!(read("ab", Profile::Ja), Err(Failure::Invalid)));
    fs::write(path, b"abcdeg").unwrap();
    assert_eq!(read("ab", Profile::En).unwrap(), b"abcdeg");
}

#[test]
fn old_and_first_run_books_survive_until_indexed_and_keep_their_shelf() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    fs::create_dir(root.join("unassigned")).unwrap();
    fs::create_dir(root.join("en")).unwrap();
    fs::write(root.join("en/ff--English.txt"), b"other").unwrap();
    let old = root.join("abc--old.txt");
    fs::write(&old, b"old contents").unwrap();
    File::options()
        .write(true)
        .open(&old)
        .unwrap()
        .set_modified(std::time::SystemTime::UNIX_EPOCH)
        .unwrap();
    for n in 0..23 {
        fs::write(root.join(format!("unassigned/{n:02x}--same.txt")), [n]).unwrap();
    }
    let first = next_batch(root, Profile::Ja, vec![]).unwrap();
    assert_eq!(first.len(), BATCH);
    assert!(matches!(
        find(root, "abc").unwrap().profile,
        Some(Profile::Ja)
    ));
    assert!(matches!(
        find(root, "ff").unwrap().profile,
        Some(Profile::En)
    ));
    assert_eq!(fs::read_to_string(root.join(".profile")).unwrap(), "ja");
    let mut failed: Vec<_> = first.into_iter().map(|file| file.id).collect();
    let second = next_batch(root, Profile::En, failed.clone()).unwrap();
    assert_eq!(second.len(), BATCH);
    assert!(
        second
            .iter()
            .all(|p| matches!(p.profile, Some(Profile::Ja)))
    );
    failed.extend(second.into_iter().map(|file| file.id));
    let last = next_batch(root, Profile::En, failed).unwrap();
    assert_eq!(last.len(), 5);
    assert_eq!(fs::read_to_string(root.join(".profile")).unwrap(), "en");
    assert_eq!(
        fs::read(find(root, "abc").unwrap().path).unwrap(),
        b"old contents"
    );
    assert_eq!(next_batch(root, Profile::En, vec![]).unwrap().len(), BATCH);
}

#[test]
fn binding_legacy_entries_never_overwrites_an_existing_book() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    fs::create_dir(root.join("en")).unwrap();
    fs::write(root.join("en/abc--same.txt"), b"original").unwrap();
    fs::write(root.join("abc--same.txt"), b"separate").unwrap();
    let files = next_batch(root, Profile::En, vec![]).unwrap();
    assert_eq!(files.len(), 2);
    assert_ne!(files[0].id, files[1].id);
    let contents: Vec<_> = files
        .into_iter()
        .map(|file| fs::read(file.path).unwrap())
        .collect();
    assert!(contents.contains(&b"original".to_vec()));
    assert!(contents.contains(&b"separate".to_vec()));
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
    let files = next_batch(dir.path(), Profile::En, vec![]).unwrap();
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
    arrivals::enqueue(dir.path(), &vec![original.clone(); BATCH + 1]).unwrap();
    let all = inbox::entries(&dir.path().join("en"), Some(Profile::En)).unwrap();
    assert_eq!(all.iter().filter(|p| p.size > 0).count(), BATCH + 2);
    assert_eq!(all.iter().filter(|p| p.size == 0).count(), 1);
    for entry in all {
        fs::remove_file(entry.path).unwrap()
    }
    assert!(original.exists());
    assert!(
        next_batch(dir.path(), Profile::En, vec![])
            .unwrap()
            .is_empty()
    );
}
