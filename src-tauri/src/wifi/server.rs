use super::inbox::Inbox;
use axum::{
    Router,
    extract::{Request, State},
    http::{HeaderValue, Method, StatusCode, header},
    response::{Html, IntoResponse, Response},
};
use hyper::server::conn::http1;
use hyper_util::{rt::TokioIo, service::TowerToHyperService};
use std::{io, sync::Arc, time::Duration};
use tokio::{net::TcpListener, task::JoinSet, time::timeout};

const MAX_CLIENTS: usize = 6;
const CLIENT_TIMEOUT: Duration = Duration::from_secs(90);
const POLICY: &str = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

pub(super) async fn serve(listener: TcpListener, inbox: &Arc<Inbox>) -> io::Result<()> {
    let routes = Router::new().fallback(handle).with_state(Arc::clone(inbox));
    let mut clients = JoinSet::new();
    loop {
        tokio::select! {
            joined=clients.join_next(), if !clients.is_empty()=>{
                if joined.is_some() && inbox.closed(){break;}
            }
            socket=listener.accept(), if clients.len()<MAX_CLIENTS=>{
                let (socket,peer)=socket?;
                let allowed=match peer.ip(){
                    std::net::IpAddr::V4(addr)=>addr.is_private()||addr.is_loopback(),
                    _=>false
                };
                if !allowed {continue}
                let app=TowerToHyperService::new(routes.clone());
                clients.spawn(async move{
                    let connection=http1::Builder::new().keep_alive(false)
                        .max_buf_size(64*1024).serve_connection(TokioIo::new(socket),app);
                    // Malformed requests and idle peers end just this connection.
                    let _ended=timeout(CLIENT_TIMEOUT,connection).await;
                });
            }
        }
    }
    drop(listener);
    // A sibling request may finish first. Drain the accepted response while
    // refusing new clients, then cancel remaining idle connections.
    let _drained = timeout(Duration::from_millis(750), async {
        while clients.join_next().await.is_some() {}
    })
    .await;
    clients.shutdown().await;
    Ok(())
}

async fn handle(State(inbox): State<Arc<Inbox>>, request: Request) -> Response {
    let (request, body) = request.into_parts();
    if request
        .headers
        .get(header::HOST)
        .is_none_or(|value| value != &inbox.host)
        || request
            .headers
            .get(header::ORIGIN)
            .is_some_and(|value| value != &inbox.origin)
    {
        return StatusCode::FORBIDDEN.into_response();
    }
    let mut response = match (&request.method, request.uri.path()) {
        (&Method::GET, "/") => Html(include_str!("sender/index.html")).into_response(),
        (&Method::GET, "/send.css") => (
            [(header::CONTENT_TYPE, "text/css; charset=utf-8")],
            include_str!("sender/send.css"),
        )
            .into_response(),
        (&Method::GET, "/send.js") => (
            [(header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
            include_str!("sender/send.js"),
        )
            .into_response(),
        (&Method::GET, "/favicon.svg") => (
            [(header::CONTENT_TYPE, "image/svg+xml")],
            include_str!("../../../public/favicon.svg"),
        )
            .into_response(),
        (&Method::GET, "/favicon.ico") => StatusCode::NO_CONTENT.into_response(),
        (&Method::POST, "/check") => inbox.check(&request.headers).into_response(),
        (&Method::POST, "/upload" | "/shelf" | "/rename" | "/remove") => inbox
            .submit(request.uri.path(), request.headers, body)
            .await
            .into_response(),
        _ => StatusCode::NOT_FOUND.into_response(),
    };
    response.headers_mut().extend([
        (header::CACHE_CONTROL, HeaderValue::from_static("no-store")),
        (
            header::CONTENT_SECURITY_POLICY,
            HeaderValue::from_static(POLICY),
        ),
        (
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ),
        (
            header::REFERRER_POLICY,
            HeaderValue::from_static("same-origin"),
        ),
        (header::X_FRAME_OPTIONS, HeaderValue::from_static("DENY")),
    ]);
    response
}
