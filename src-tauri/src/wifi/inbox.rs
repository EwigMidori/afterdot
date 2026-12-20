use super::{
    CHUNK_SIZE, Failure, Status,
    protocol::{Completion, Operation},
    validate,
};
use axum::{
    body::{Body, Bytes},
    http::{HeaderMap, StatusCode, header},
    response::Response,
};
use std::net::SocketAddr;
use tokio::{
    sync::{Mutex, MutexGuard, oneshot},
    time::Instant,
};
const ATTEMPTS: u8 = 5;

struct Pending {
    operation: Operation,
    bytes: Bytes,
    reply: oneshot::Sender<Completion>,
    delivered: bool,
}

#[derive(Default)]
struct Slot {
    failures: u8,
    sequence: u32,
    pending: Option<Pending>,
}

pub(super) struct Inbox {
    pub host: String,
    pub origin: String,
    pub expires: Instant,
    code: String,
    slot: Mutex<Slot>,
}

impl Inbox {
    pub fn new(address: SocketAddr, code: String, expires: Instant) -> Self {
        Self {
            host: address.to_string(),
            origin: format!("http://{address}"),
            code,
            expires,
            slot: Mutex::default(),
        }
    }

    fn seconds(&self) -> u64 {
        self.expires
            .saturating_duration_since(Instant::now())
            .as_secs()
            .max(1)
    }

    pub fn status(&self) -> Result<Status, Failure> {
        let Ok(mut slot) = self.slot.try_lock() else {
            return Ok(Status::Receiving);
        };
        if slot.failures >= ATTEMPTS {
            return Err(Failure::Locked);
        }
        let request = slot.sequence;
        if let Some(job) = &mut slot.pending {
            if job.delivered {
                return Ok(Status::Receiving);
            }
            if !job.reply.is_closed() {
                job.delivered = true;
                return Ok(Status::Ready {
                    request,
                    operation: job.operation.clone(),
                });
            }
            slot.pending = None;
        }
        Ok(Status::Waiting {
            seconds: self.seconds(),
        })
    }

    pub fn closed(&self) -> bool {
        self.slot
            .try_lock()
            .is_ok_and(|slot| slot.failures >= ATTEMPTS)
    }

    pub async fn read(&self, request: u32, offset: usize) -> Result<Vec<u8>, Failure> {
        let mut slot = self.slot.lock().await;
        if slot.sequence == request
            && let Some(Pending {
                bytes,
                operation: Operation::Upload { size, .. },
                delivered: true,
                ..
            }) = &mut slot.pending
            && !bytes.is_empty()
            && offset == *size - bytes.len()
        {
            let part = bytes.split_to(bytes.len().min(CHUNK_SIZE)).to_vec();
            if bytes.is_empty() {
                *bytes = Bytes::new();
            }
            return Ok(part);
        }
        Err(Failure::NoFile)
    }

    pub async fn finish(&self, request: u32, result: Completion) -> Result<(), Failure> {
        let mut slot = self.slot.lock().await;
        if slot.sequence != request || !slot.pending.as_ref().is_some_and(|p| p.delivered) {
            return Err(Failure::NoFile);
        }
        let job = slot.pending.take().ok_or(Failure::NoFile)?;
        let result = if !job.bytes.is_empty() && matches!(result, Completion::Saved) {
            Completion::Invalid
        } else {
            result
        };
        // The browser can disconnect after the device has committed the change.
        // Always release the reservation, even if nobody is left to read the reply.
        let _disconnected = job.reply.send(result);
        Ok(())
    }

    fn authorize(&self, headers: &HeaderMap) -> Result<MutexGuard<'_, Slot>, StatusCode> {
        if headers
            .get(header::ORIGIN)
            .is_none_or(|v| v != &self.origin)
        {
            return Err(StatusCode::FORBIDDEN);
        }
        if headers
            .get(header::CONTENT_TYPE)
            .is_none_or(|v| v != "application/octet-stream")
        {
            return Err(StatusCode::UNSUPPORTED_MEDIA_TYPE);
        }
        if Instant::now() >= self.expires {
            return Err(StatusCode::GONE);
        }
        let mut slot = self.slot.try_lock().map_err(|_| StatusCode::CONFLICT)?;
        if slot.failures >= ATTEMPTS {
            return Err(StatusCode::TOO_MANY_REQUESTS);
        }
        if slot.pending.is_some() {
            return Err(StatusCode::CONFLICT);
        }
        if headers
            .get("x-afterdot-code")
            .is_none_or(|v| v != &self.code)
        {
            slot.failures += 1;
            return Err(if slot.failures >= ATTEMPTS {
                StatusCode::TOO_MANY_REQUESTS
            } else {
                StatusCode::UNAUTHORIZED
            });
        }
        Ok(slot)
    }

    pub fn check(&self, headers: &HeaderMap) -> Result<StatusCode, StatusCode> {
        let _pending = self.authorize(headers)?;
        Ok(StatusCode::NO_CONTENT)
    }

    // Keep only one request and one bounded book in memory. A batch is a sequence
    // of these requests, and each response reflects the actual device transaction.
    pub async fn submit(
        &self,
        path: &str,
        headers: HeaderMap,
        body: Body,
    ) -> Result<Response, StatusCode> {
        let mut slot = self.authorize(&headers)?;
        let (operation, bytes) = validate::parse(path, &headers, body).await?;
        if Instant::now() >= self.expires {
            return Err(StatusCode::GONE);
        }
        let (reply, wait) = oneshot::channel();
        slot.sequence = slot.sequence.checked_add(1).ok_or(StatusCode::GONE)?;
        slot.pending = Some(Pending {
            operation: operation.clone(),
            bytes,
            reply,
            delivered: false,
        });
        drop(slot);
        let done = wait.await.map_err(|_| StatusCode::SERVICE_UNAVAILABLE)?;
        Ok(done.response(&operation, self.seconds()))
    }
}
