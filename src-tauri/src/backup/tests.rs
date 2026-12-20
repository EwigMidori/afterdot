use super::*;

#[test]
fn document_providers_accept_only_their_own_picker_urls() {
    let ios_file = tauri::Url::parse("file:///private/My%20Files/Afterdot.zip").unwrap();
    let android_file = tauri::Url::parse("content://example/document/123").unwrap();
    assert!(mobile_destination(&ios_file, true));
    assert!(!mobile_destination(&ios_file, false));
    assert!(mobile_destination(&android_file, false));
    assert!(!mobile_destination(&android_file, true));
    for address in ["file:///tmp/unsafe.txt", "https://example.com/file.zip"] {
        assert!(!mobile_destination(
            &tauri::Url::parse(address).unwrap(),
            true
        ));
    }
}

fn staging(total: u32) -> Staging {
    Staging {
        id: 7,
        total,
        offset: 0,
        file: NamedTempFile::new().unwrap(),
        output: FilePath::Path("archive.zip".into()),
    }
}

#[test]
fn rejects_bad_or_repeated_chunks_and_bounds_size() {
    let mut archive = staging(6);
    let prefix = STANDARD.encode(b"PK\x03\x04");
    assert!(archive.append(0, &STANDARD.encode(b"not zip")).is_err());
    assert!(archive.append(0, "??").is_err());
    assert!(archive.append(1, &prefix).is_err());
    assert!(
        archive
            .append(0, &"X".repeat(MAX_ENCODED_CHUNK + 1))
            .is_err()
    );
    archive.append(0, &prefix).unwrap();
    assert!(archive.append(0, &prefix).is_err());
    assert!(archive.append(4, &STANDARD.encode(b"abc")).is_err());
    archive.append(4, &STANDARD.encode(b"ab")).unwrap();
    assert_eq!(std::fs::read(archive.file.path()).unwrap(), b"PK\x03\x04ab");
}

#[test]
fn cancelled_export_removes_staging_and_rejects_late_requests() {
    let writer = BackupWriter::default();
    let active = staging(54);
    let path = active.file.path().to_owned();
    *writer.lock().unwrap() = Some(active);
    assert!(writer.take(22).is_err());
    assert!(path.is_file());
    drop(writer.take(7).unwrap());
    assert!(!path.exists());
    assert!(writer.take(7).is_err());
}

#[test]
fn ipc_error_never_includes_paths() {
    let error = BackupError::from(io::Error::other("private backup path"));
    assert_eq!(serde_json::to_string(&error).unwrap(), r#"{"kind":"io"}"#);
}

#[test]
fn desktop_commit_only_replaces_the_chosen_file_with_a_complete_archive() {
    let folder = tempfile::tempdir().unwrap();
    let target = folder.path().join("书籍.zip");
    std::fs::write(&target, b"old content").unwrap();
    for complete in [false, true] {
        let mut stage = staging(8);
        stage.file = NamedTempFile::new_in(folder.path()).unwrap();
        stage.output = FilePath::Path(target.clone());
        stage.append(0, &STANDARD.encode(b"PK\x03\x04")).unwrap();
        if complete {
            stage.append(4, &STANDARD.encode(b"test")).unwrap();
        }
        let commit =
            stage.finish(|_| panic!("desktop save must not invoke the mobile document provider"));
        assert_eq!(commit.is_ok(), complete);
        let expected: &[u8] = if complete {
            b"PK\x03\x04test"
        } else {
            b"old content"
        };
        assert_eq!(std::fs::read(&target).unwrap(), expected);
    }
}

#[test]
fn mobile_save_rewinds_staging_and_passes_the_selected_uri_to_the_document_provider() {
    let mut stage = staging(7);
    let selected = tauri::Url::parse("content://example/document/123").unwrap();
    stage.output = FilePath::Url(selected.clone());
    stage.append(0, &STANDARD.encode(b"PK\x03\x04abc")).unwrap();
    let output = NamedTempFile::new().unwrap();
    stage
        .finish(|document| {
            assert!(matches!(document, FilePath::Url(uri) if selected==uri));
            output.reopen()
        })
        .unwrap();
    assert_eq!(std::fs::read(output.path()).unwrap(), b"PK\x03\x04abc");
}
