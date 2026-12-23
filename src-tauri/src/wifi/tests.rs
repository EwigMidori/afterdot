use super::protocol::Operation;
use super::*;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::TcpStream,
    time::{sleep, timeout},
};

const LOOPBACK: Network = Network {
    ip: std::net::Ipv4Addr::LOCALHOST,
    mask: u32::MAX,
};

#[test]
fn startup_errors_preserve_the_stage_and_system_code_for_the_ui() {
    assert_eq!(
        serde_json::to_value(Failure::NoPrivateIpv4).unwrap(),
        serde_json::json!({"kind": "no_private_ipv4"})
    );
    assert_eq!(
        serde_json::to_value(Failure::Bind {
            source: io::Error::from_raw_os_error(49),
        })
        .unwrap(),
        serde_json::json!({"kind": "bind", "osCode": 49})
    );
}

fn host(ticket: &Ticket) -> &str {
    ticket.address.strip_prefix("http://").unwrap()
}

async fn request(ticket: &Ticket, first_line: &str, headers: &str, body: &[u8]) -> String {
    let mut socket = TcpStream::connect(host(ticket)).await.unwrap();
    let payload = format!("{first_line} HTTP/1.1\r\n{headers}\r\n\r\n");
    socket.write_all(payload.as_bytes()).await.unwrap();
    socket.write_all(body).await.unwrap();
    let mut reply = Vec::new();
    match timeout(Duration::from_secs(10), socket.read_to_end(&mut reply))
        .await
        .unwrap()
    {
        Ok(_) => {}
        // macOS BSD TCP can deliver RST when the server rejects a large payload and closes early.
        Err(err)
            if matches!(
                err.kind(),
                io::ErrorKind::ConnectionReset | io::ErrorKind::BrokenPipe
            ) => {}
        Err(err) => panic!("unexpected read error: {err}"),
    }
    String::from_utf8(reply).unwrap()
}

fn upload_headers(ticket: &Ticket, name: &str, len: usize) -> String {
    format!(
        "Host: {}\r\nOrigin: {}\r\nContent-Type: application/octet-stream\r\nContent-Length: {len}\r\nX-Afterdot-Code: {}\r\nX-Afterdot-Name: {name}",
        host(ticket),
        ticket.address,
        ticket.code,
    )
}

async fn upload(ticket: &Ticket, name: &str, data: &[u8]) -> String {
    request(
        ticket,
        "POST /upload",
        &upload_headers(ticket, name, data.len()),
        data,
    )
    .await
}

async fn closed(address: &str) {
    timeout(Duration::from_secs(6), async {
        while TcpStream::connect(address).await.is_ok() {
            sleep(Duration::from_millis(10)).await;
        }
    })
    .await
    .expect("receiver continued listening");
}

async fn next_request(inbox: &Inbox) -> (u32, Operation) {
    timeout(Duration::from_secs(3), async {
        loop {
            if let Ok(Status::Ready { request, operation }) = inbox.status() {
                return (request, operation);
            }
            sleep(Duration::from_millis(2)).await;
        }
    })
    .await
    .unwrap()
}

async fn save_book(transfer: &Transfer, ticket: &Ticket, name: &str, bytes: &[u8]) {
    let inbox = transfer.inbox(&ticket.session_id).await.unwrap();
    let receive = async {
        let (id, operation) = next_request(&inbox).await;
        assert!(matches!(operation, Operation::Upload{size,..} if size==bytes.len()));
        assert!(matches!(inbox.status(), Ok(Status::Receiving)));
        assert!(matches!(
            inbox.read(id, CHUNK_SIZE).await,
            Err(Failure::NoFile)
        ));
        assert!(matches!(inbox.read(id + 1, 0).await, Err(Failure::NoFile)));
        assert!(inbox.finish(id + 1, Completion::Saved).await.is_err());
        let mut book = Vec::new();
        while book.len() < bytes.len() {
            let chunk = inbox.read(id, book.len()).await.unwrap();
            assert!(chunk.len() <= CHUNK_SIZE);
            book.extend(chunk);
        }
        assert_eq!(book, bytes);
        assert!(inbox.read(id, 0).await.is_err());
        inbox.finish(id, Completion::Saved).await.unwrap();
    };
    let (reply, ()) = tokio::join!(upload(ticket, name, bytes), receive);
    assert!(reply.starts_with("HTTP/1.1 201"));
}

#[tokio::test]
async fn session_accepts_multiple_books_and_reports_actual_commit_failure() {
    let transfer = Transfer::default();
    let ticket = transfer.start(LOOPBACK).await.unwrap();
    let page = request(&ticket, "GET /", &format!("Host: {}", host(&ticket)), &[]).await;
    assert!(page.contains("Wi-Fi 传书"));
    assert!(page.contains("content-security-policy:"));
    assert!(!page.contains(&ticket.code));
    let check = request(&ticket, "POST /check", &upload_headers(&ticket, "", 0), &[]).await;
    assert!(check.starts_with("HTTP/1.1 204"));
    let inbox = transfer.inbox(&ticket.session_id).await.unwrap();
    assert_eq!(WINDOW.as_secs(), 900);
    assert!(matches!(inbox.status(),Ok(Status::Waiting{seconds}) if seconds>890));
    let bytes = "東京の夜".repeat(100_000);
    save_book(
        &transfer,
        &ticket,
        "%E6%9D%B1%E4%BA%AC.TXT",
        bytes.as_bytes(),
    )
    .await;
    let reject = async {
        let (id, _) = next_request(&inbox).await;
        assert!(
            upload(&ticket, "conflict.txt", b"hello")
                .await
                .starts_with("HTTP/1.1 409")
        );
        inbox.finish(id, Completion::Invalid).await.unwrap();
    };
    let (reply, ()) = tokio::join!(upload(&ticket, "bad.epub", b"PK\x03\x04bad"), reject);
    assert!(reply.starts_with("HTTP/1.1 422"));
    save_book(&transfer, &ticket, "second.txt", b"the other book").await;
    transfer.stop(&ticket.session_id).await;
    closed(host(&ticket)).await;
    assert!(matches!(
        transfer.inbox(&ticket.session_id).await,
        Err(Failure::Expired)
    ));
}

#[tokio::test]
async fn management_requires_pairing_and_round_trips_only_catalog_fields() {
    let transfer = Transfer::default();
    let ticket = transfer.start(LOOPBACK).await.unwrap();
    let inbox = transfer.inbox(&ticket.session_id).await.unwrap();
    let base = upload_headers(&ticket, "", 0);
    let title = format!("{base}\r\nX-Afterdot-Id: abc\r\nX-Afterdot-Title: %E5%A4%9C");
    for path in ["/shelf", "/rename", "/remove"] {
        let line = format!("POST {path}");
        let denied = title.replace(&ticket.code, "wrong");
        assert!(
            request(&ticket, &line, &denied, &[])
                .await
                .starts_with("HTTP/1.1 401")
        );
        let accept = async {
            let (id, op) = next_request(&inbox).await;
            let result=match op {
                Operation::Shelf=>{
                    serde_json::from_value(serde_json::json!({"kind":"listed","profile":"en","books":[{"id":"abc","title":"Night","author":"Stone","format":"txt","progress":0.2}]})).unwrap()
                },
                Operation::Rename{id,title}=>{
                    assert_eq!((id.as_str(),title.as_str()),("abc","夜"));
                    Completion::Saved
                }
                Operation::Remove{id}=>{
                    assert_eq!(id,"abc");
                    Completion::Missing
                }
                _=>panic!("unexpected upload")
            };
            inbox.finish(id, result).await.unwrap()
        };
        let (response, ()) = tokio::join!(request(&ticket, &line, &title, &[]), accept);
        match path {
            "/shelf" => {
                assert!(response.starts_with("HTTP/1.1 200"));
                assert!(response.contains("application/json"));
                assert!(response.contains("Night"));
                assert!(!response.contains(&ticket.code));
            }
            "/rename" => assert!(response.starts_with("HTTP/1.1 204")),
            _ => assert!(response.starts_with("HTTP/1.1 404")),
        };
    }
    for invalid in ["%00", "%0a", "%E2%80%AE", "%20", "%ff"] {
        let bad = title.replace("%E5%A4%9C", invalid);
        assert!(
            request(&ticket, "POST /rename", &bad, &[])
                .await
                .starts_with("HTTP/1.1 422")
        );
    }
    transfer.stop(&ticket.session_id).await;
}
#[tokio::test]
async fn rejects_foreign_origins_oversize_and_path_names_before_accepting_a_book() {
    let transfer = Transfer::default();
    let ticket = transfer.start(LOOPBACK).await.unwrap();
    let forged = request(&ticket, "GET /", "Host: other.invalid", &[]).await;
    assert!(forged.starts_with("HTTP/1.1 403"));
    let mut headers = upload_headers(&ticket, "abc.txt", 1);
    headers = headers.replace(&ticket.address, "http://other.invalid");
    let forged = request(&ticket, "POST /upload", &headers, b"x").await;
    assert!(forged.starts_with("HTTP/1.1 403"));
    let too_large = upload_headers(&ticket, "book.epub", validate::MAX_BYTES + 1);
    assert!(
        request(&ticket, "POST /upload", &too_large, &[])
            .await
            .starts_with("HTTP/1.1 413")
    );
    for name in [
        "..%2Fother.txt",
        "%5Cname.epub",
        "book.txt.exe",
        "C%3Abook.epub",
        "book%00.txt",
        "x%E2%80%AE.txt",
    ] {
        assert!(
            upload(&ticket, name, b"abc")
                .await
                .starts_with("HTTP/1.1 422")
        );
    }
    assert!(
        upload(&ticket, "a.epub", b"abc")
            .await
            .starts_with("HTTP/1.1 422")
    );
    assert!(
        upload(&ticket, "a.txt", b"\0")
            .await
            .starts_with("HTTP/1.1 422")
    );
    assert!(matches!(
        transfer.inbox(&ticket.session_id).await.unwrap().status(),
        Ok(Status::Waiting { .. })
    ));
    save_book(&transfer, &ticket, "book.txt", b"abc").await;
    transfer.stop(&ticket.session_id).await;
}

#[tokio::test]
async fn accepts_unencrypted_mobipocket_headers_and_preserves_bytes() {
    let transfer = Transfer::default();
    for (name, version) in [
        ("Alice.MOBI", 6u32),
        ("Alice.azw3", 8),
        ("Alice-kf8.mobi", 8),
    ] {
        let ticket = transfer.start(LOOPBACK).await.unwrap();
        let mut data = vec![0; 400];
        data[60..68].copy_from_slice(b"BOOKMOBI");
        data[76..78].copy_from_slice(&2u16.to_be_bytes());
        data[78..82].copy_from_slice(&96u32.to_be_bytes());
        data[86..90].copy_from_slice(&384u32.to_be_bytes());
        data[104..106].copy_from_slice(&1u16.to_be_bytes());
        data[112..116].copy_from_slice(b"MOBI");
        data[132..136].copy_from_slice(&version.to_be_bytes());
        for field in [60, 76, 78, 86, 104, 108, 112] {
            let mut damaged = data.clone();
            damaged[field] ^= 0xff;
            let reply = upload(&ticket, name, &damaged).await;
            assert!(reply.starts_with("HTTP/1.1 422"), "offset {field}");
        }
        let truncated = upload(&ticket, name, &data[..85]).await;
        assert!(truncated.starts_with("HTTP/1.1 422"));
        save_book(&transfer, &ticket, name, &data).await;
        transfer.stop(&ticket.session_id).await;
    }
}

#[tokio::test]
async fn fifth_failed_code_closes_session_and_old_cleanup_cannot_stop_new_session() {
    let transfer = Transfer::default();
    let mut ticket = transfer.start(LOOPBACK).await.unwrap();
    ticket.code = "invalid".to_owned();
    let check = request(&ticket, "POST /check", &upload_headers(&ticket, "", 0), &[]).await;
    assert!(check.starts_with("HTTP/1.1 401"));
    for _ in 0..3 {
        assert!(
            upload(&ticket, "book.txt", b"x")
                .await
                .starts_with("HTTP/1.1 401")
        );
    }
    assert!(
        upload(&ticket, "book.txt", b"x")
            .await
            .starts_with("HTTP/1.1 429")
    );
    closed(host(&ticket)).await;
    assert!(matches!(
        transfer.inbox(&ticket.session_id).await.unwrap().status(),
        Err(Failure::Locked)
    ));
    let next = transfer.start(LOOPBACK).await.unwrap();
    transfer.stop(&ticket.session_id).await;
    assert!(transfer.inbox(&ticket.session_id).await.is_err());
    save_book(&transfer, &next, "other.epub", b"PK\x03\x04").await;
    transfer.stop(&next.session_id).await;
}

#[tokio::test]
async fn closing_during_partial_upload_cancels_all_io() {
    let transfer = Transfer::default();
    let ticket = transfer.start(LOOPBACK).await.unwrap();
    let mut stream = TcpStream::connect(host(&ticket)).await.unwrap();
    let headers = upload_headers(&ticket, "incomplete.txt", 100);
    stream
        .write_all(format!("POST /upload HTTP/1.1\r\n{headers}\r\n\r\nx").as_bytes())
        .await
        .unwrap();
    timeout(Duration::from_secs(2), async {
        while !matches!(
            transfer.inbox(&ticket.session_id).await.unwrap().status(),
            Ok(Status::Receiving)
        ) {
            sleep(Duration::from_millis(5)).await;
        }
    })
    .await
    .unwrap();
    assert!(
        upload(&ticket, "second.txt", b"x")
            .await
            .starts_with("HTTP/1.1 409")
    );
    timeout(Duration::from_secs(2), transfer.stop(&ticket.session_id))
        .await
        .unwrap();
    closed(host(&ticket)).await;
    let mut bytes = [0u8; 1];
    assert!(
        !matches!(timeout(Duration::from_secs(2),stream.read(&mut bytes)).await.unwrap(), Ok(n) if n>0)
    );
}

#[tokio::test]
async fn session_expires_without_frontend_cleanup() {
    let (session, ticket) = Session::launch(LOOPBACK, Duration::from_millis(120))
        .await
        .unwrap();
    closed(host(&ticket)).await;
    assert!(matches!(
        session.active(&ticket.session_id),
        Err(Failure::Expired)
    ));
    assert!(session.inbox.upgrade().is_none());
    session.stop().await;
}
