//! Ephemeral shelf management. Only the foreground app can access the original files.
mod inbox;
mod network;
mod protocol;
mod server;
mod validate;

use std::{
    io,
    sync::{Arc, Weak},
    time::Duration,
};

use inbox::Inbox;
use network::Network;
pub use protocol::{Completion, Status};
use rand::Rng;
use serde::Serialize;
use tauri::{State, ipc::Response};
use tokio::{
    net::TcpListener,
    sync::{Mutex, watch},
    task::JoinHandle,
    time::Instant,
};

const WINDOW: Duration = Duration::from_secs(15 * 60);
const LEASE: Duration = Duration::from_secs(15);
const CHUNK_SIZE: usize = 512 * 1024;

#[derive(Default)]
pub struct Transfer {
    current: Mutex<Option<Session>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Ticket {
    session_id: String,
    address: String,
    code: String,
}

#[derive(Serialize, Debug, thiserror::Error)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Failure {
    #[error("Private Wi-Fi or Ethernet connection required")]
    Offline,
    #[cfg(any(target_os = "ios", test))]
    #[error("No private IPv4 address on the local network")]
    NoPrivateIpv4,
    #[error("The system could not choose a local address")]
    Route {
        #[serde(rename = "osCode", serialize_with = "os_code")]
        #[source]
        source: io::Error,
    },
    #[error("Unable to start the receiver")]
    Bind {
        #[serde(rename = "osCode", serialize_with = "os_code")]
        #[source]
        source: io::Error,
    },
    #[error("The transfer session ended")]
    Expired,
    #[error("Too many invalid codes")]
    Locked,
    #[error("Book unavailable")]
    NoFile,
}

fn os_code<S: serde::Serializer>(error: &io::Error, serializer: S) -> Result<S::Ok, S::Error> {
    error.raw_os_error().serialize(serializer)
}

struct Session {
    id: String,
    // Only the timed task owns the inbox. If the WebView disappears without sending
    // 'stop', the OS listener, code and book are released at the lease deadline.
    inbox: Weak<Inbox>,
    pulse: watch::Sender<Instant>,
    task: JoinHandle<()>,
}

impl Session {
    async fn launch(network: Network, window: Duration) -> Result<(Self, Ticket), Failure> {
        let listener = TcpListener::bind((network.ip, 0))
            .await
            .map_err(|source| Failure::Bind { source })?;
        let address = listener
            .local_addr()
            .map_err(|source| Failure::Bind { source })?;
        let code = format!("{:06}", rand::rngs::OsRng.gen_range(0..1_000_000u32));
        let id = format!("{:016x}", rand::random::<u64>());
        let expires = Instant::now() + window;
        let inbox = Arc::new(Inbox::new(address, code.clone(), expires));
        let (pulse, rx) = watch::channel(Instant::now());
        let ticket = Ticket {
            session_id: id.clone(),
            address: format!("http://{address}"),
            code,
        };
        let weak = Arc::downgrade(&inbox);
        let task = tokio::spawn(async move {
            let deadline = deadline(rx, expires);
            tokio::pin!(deadline);
            tokio::select! {
                _ = &mut deadline => {}
                terminal = server::serve(listener, &inbox, network) => {
                    // Preserve a locked session long enough for the app to display the failure.
                    if terminal.is_ok() { deadline.await; }
                }
            }
            drop(inbox);
        });
        Ok((
            Self {
                id,
                inbox: weak,
                pulse,
                task,
            },
            ticket,
        ))
    }

    fn active(&self, id: &str) -> Result<Arc<Inbox>, Failure> {
        let now = Instant::now();
        if id != self.id || now >= *self.pulse.borrow() + LEASE {
            return Err(Failure::Expired);
        }
        let inbox = self.inbox.upgrade().ok_or(Failure::Expired)?;
        if now >= inbox.expires || self.pulse.send(now).is_err() {
            return Err(Failure::Expired);
        }
        Ok(inbox)
    }

    async fn stop(self) {
        drop(self.pulse);
        let _finished = self.task.await;
    }
}

async fn deadline(mut rx: watch::Receiver<Instant>, expires: Instant) {
    loop {
        let until = expires.min(*rx.borrow_and_update() + LEASE);
        if Instant::now() >= until {
            return;
        }
        tokio::select! {
            _ = tokio::time::sleep_until(until) => return,
            beat = rx.changed() => if beat.is_err() { return },
        }
    }
}

impl Transfer {
    async fn start(&self, network: Network) -> Result<Ticket, Failure> {
        let mut current = self.current.lock().await;
        if let Some(old) = current.take() {
            old.stop().await;
        }
        let (session, ticket) = Session::launch(network, WINDOW).await?;
        *current = Some(session);
        Ok(ticket)
    }

    async fn inbox(&self, id: &str) -> Result<Arc<Inbox>, Failure> {
        self.current
            .lock()
            .await
            .as_ref()
            .ok_or(Failure::Expired)?
            .active(id)
    }

    async fn stop(&self, id: &str) {
        let mut current = self.current.lock().await;
        if let Some(session) = current.take_if(|s| s.id == id) {
            session.stop().await;
        }
    }
}

#[tauri::command]
pub async fn wifi_start(transfer: State<'_, Transfer>) -> Result<Ticket, Failure> {
    transfer.start(network::route()?).await
}

#[tauri::command]
pub async fn wifi_poll(
    transfer: State<'_, Transfer>,
    session_id: String,
) -> Result<Status, Failure> {
    transfer.inbox(&session_id).await?.status()
}

#[tauri::command]
pub async fn wifi_read(
    transfer: State<'_, Transfer>,
    session_id: String,
    request: u32,
    offset: usize,
) -> Result<Response, Failure> {
    let bytes = transfer
        .inbox(&session_id)
        .await?
        .read(request, offset)
        .await?;
    Ok(Response::new(bytes))
}

#[tauri::command]
pub async fn wifi_finish(
    transfer: State<'_, Transfer>,
    session_id: String,
    request: u32,
    result: Completion,
) -> Result<(), Failure> {
    transfer
        .inbox(&session_id)
        .await?
        .finish(request, result)
        .await
}

#[tauri::command]
pub async fn wifi_stop(transfer: State<'_, Transfer>, session_id: String) -> Result<(), Failure> {
    transfer.stop(&session_id).await;
    Ok(())
}

#[cfg(test)]
mod tests;
