#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpStream;
    use std::time::Duration;

    const TOKEN: &str = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
    const OTHER_TOKEN: &str = "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBA";
    const ATTEMPT: &str = "b52f5afa-5e03-4b40-a5f9-af398a1bcb49";
    const TICKET: &str = "CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCA";
    const LEGACY_CODE: &str = "23456789ABCD";

    fn request(port: u16, host: &str, path: &str) -> String {
        let mut stream = TcpStream::connect(("127.0.0.1", port)).unwrap();
        stream
            .set_read_timeout(Some(Duration::from_secs(2)))
            .unwrap();
        write!(
            stream,
            "GET {path} HTTP/1.1\r\nHost: {host}\r\nConnection: close\r\n\r\n"
        )
        .unwrap();
        let mut response = String::new();
        stream.read_to_string(&mut response).unwrap();
        response
    }

    #[test]
    fn hands_the_proof_to_only_the_waiting_app_once() {
        let receiver = DesktopOAuthReturn::default();
        let port = receiver.reserve(TOKEN.to_owned()).unwrap();
        let host = format!("127.0.0.1:{port}");
        let route = format!("/oauth/return/{TOKEN}/{ATTEMPT}/{TICKET}");
        let unrelated = format!("/oauth/return/{OTHER_TOKEN}/{ATTEMPT}/{TICKET}");
        let legacy = format!("/oauth/return/{TOKEN}/{ATTEMPT}/{LEGACY_CODE}");
        assert!(request(port, &host, &unrelated).starts_with("HTTP/1.1 404"));
        assert!(request(port, &host, &legacy).starts_with("HTTP/1.1 404"));
        assert!(request(port, "known.example.test", &route).starts_with("HTTP/1.1 404"));
        assert_eq!(receiver.take(TOKEN).unwrap(), None);

        let response = request(port, &host, &route);
        assert!(response.starts_with("HTTP/1.1 200"));
        assert!(!response.contains(TICKET));
        assert_eq!(receiver.take(OTHER_TOKEN).unwrap(), None);
        assert_eq!(
            receiver.take(TOKEN).unwrap(),
            Some([ATTEMPT.into(), TICKET.into()])
        );
        assert_eq!(receiver.take(TOKEN).unwrap(), None);
    }

    #[test]
    fn cancels_only_the_matching_listener() {
        let receiver = DesktopOAuthReturn::default();
        let port = receiver.reserve(TOKEN.to_owned()).unwrap();
        receiver.cancel(OTHER_TOKEN).unwrap();
        assert!(request(port, &format!("127.0.0.1:{port}"), "/").starts_with("HTTP/1.1 404"));
        receiver.cancel(TOKEN).unwrap();
        assert_eq!(receiver.take(TOKEN).unwrap(), None);
    }
}
use std::io::{Read, Write};
use std::net::{Ipv4Addr, TcpListener, TcpStream};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    mpsc::{self, Receiver, SyncSender, TryRecvError},
    Arc, Mutex,
};
use std::time::{Duration, Instant};

const LIFETIME: Duration = Duration::from_secs(300);
const READ_LIMIT: Duration = Duration::from_secs(1);
const UNAVAILABLE: &str = "无法连接本机授权回传。";
type Receipt = [String; 2];

struct PendingReturn {
    token: String,
    receiver: Receiver<Receipt>,
    cancelled: Arc<AtomicBool>,
    expires_at: Instant,
}

impl Drop for PendingReturn {
    fn drop(&mut self) {
        self.cancelled.store(true, Ordering::Relaxed);
    }
}

/// A short-lived receiver for the system browser, scoped to one desktop login.
#[derive(Default)]
pub(crate) struct DesktopOAuthReturn(Mutex<Option<PendingReturn>>);

impl DesktopOAuthReturn {
    pub(crate) fn reserve(&self, token: String) -> Result<u16, &'static str> {
        if token.len() != 43
            || !token
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
        {
            return Err(UNAVAILABLE);
        }
        let mut pending = self.0.lock().map_err(|_| UNAVAILABLE)?;
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).map_err(|_| UNAVAILABLE)?;
        let port = listener.local_addr().map_err(|_| UNAVAILABLE)?.port();
        listener.set_nonblocking(true).map_err(|_| UNAVAILABLE)?;
        let (sender, receiver) = mpsc::sync_channel(1);
        let cancelled = Arc::new(AtomicBool::new(false));
        let cancelled_in_worker = Arc::clone(&cancelled);
        let prefix = format!("/oauth/return/{token}/");
        let host = format!("127.0.0.1:{port}");
        let expires_at = Instant::now() + LIFETIME;
        std::thread::Builder::new()
            .name("oauth-return".into())
            .spawn(move || {
                serve(
                    listener,
                    &host,
                    &prefix,
                    sender,
                    cancelled_in_worker,
                    expires_at,
                )
            })
            .map_err(|_| UNAVAILABLE)?;
        *pending = Some(PendingReturn {
            token,
            receiver,
            cancelled,
            expires_at,
        });
        Ok(port)
    }

    pub(crate) fn take(&self, token: &str) -> Result<Option<Receipt>, &'static str> {
        let mut pending = self.0.lock().map_err(|_| UNAVAILABLE)?;
        let Some(attempt) = pending.as_ref().filter(|attempt| attempt.token == token) else {
            return Ok(None);
        };
        if Instant::now() >= attempt.expires_at {
            *pending = None;
            return Ok(None);
        }
        match attempt.receiver.try_recv() {
            Err(TryRecvError::Empty) => Ok(None),
            result => {
                *pending = None;
                Ok(result.ok())
            }
        }
    }

    pub(crate) fn cancel(&self, token: &str) -> Result<(), &'static str> {
        let mut pending = self.0.lock().map_err(|_| UNAVAILABLE)?;
        if pending
            .as_ref()
            .is_some_and(|attempt| attempt.token == token)
        {
            *pending = None;
        }
        Ok(())
    }
}

fn serve(
    listener: TcpListener,
    host: &str,
    prefix: &str,
    sender: SyncSender<Receipt>,
    cancelled: Arc<AtomicBool>,
    expires_at: Instant,
) {
    while Instant::now() < expires_at && !cancelled.load(Ordering::Relaxed) {
        let mut stream = match listener.accept() {
            Ok((stream, _)) => stream,
            Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(25));
                continue;
            }
            Err(_) => break,
        };
        let receipt = read_receipt(&mut stream, host, prefix);
        if let Some(receipt) =
            receipt.filter(|_| !cancelled.load(Ordering::Relaxed) && Instant::now() < expires_at)
        {
            let delivered = sender.send(receipt).is_ok();
            respond(&mut stream, delivered);
            break;
        }
        respond(&mut stream, false);
    }
}

fn read_receipt(stream: &mut TcpStream, host: &str, prefix: &str) -> Option<Receipt> {
    let deadline = Instant::now() + READ_LIMIT;
    stream.set_nonblocking(false).ok()?;
    stream
        .set_read_timeout(Some(Duration::from_millis(200)))
        .ok()?;
    let mut head = [0_u8; 8192];
    let mut size = 0;
    while size < head.len() && Instant::now() < deadline {
        let read = stream.read(&mut head[size..]).ok()?;
        if read == 0 {
            return None;
        }
        size += read;
        if let Some(end) = head[..size]
            .windows(4)
            .position(|bytes| bytes == b"\r\n\r\n")
        {
            return parse_receipt(std::str::from_utf8(&head[..end]).ok()?, host, prefix);
        }
    }
    None
}

fn parse_receipt(head: &str, host: &str, prefix: &str) -> Option<Receipt> {
    let mut lines = head.split("\r\n");
    let path = lines
        .next()?
        .strip_prefix("GET ")?
        .strip_suffix(" HTTP/1.1")?;
    let (id, ticket) = path.strip_prefix(prefix)?.split_once('/')?;
    let mut hosts = lines
        .filter_map(|line| line.split_once(':'))
        .filter(|(key, _)| key.eq_ignore_ascii_case("host"))
        .map(|(_, value)| value.trim());
    if hosts.next() != Some(host)
        || hosts.next().is_some()
        || !valid_attempt_id(id)
        || !valid_proof_token(ticket)
    {
        return None;
    }
    Some([id.to_owned(), ticket.to_owned()])
}

fn valid_proof_token(value: &str) -> bool {
    value.len() == 43
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
}

fn valid_attempt_id(id: &str) -> bool {
    let bytes = id.as_bytes();
    bytes.len() == 36
        && bytes[14] == b'4'
        && b"89ab".contains(&bytes[19])
        && bytes.iter().enumerate().all(|(index, byte)| match index {
            8 | 13 | 18 | 23 => *byte == b'-',
            _ => byte.is_ascii_digit() || (b'a'..=b'f').contains(byte),
        })
}

fn respond(stream: &mut TcpStream, delivered: bool) {
    let (status, body) = if delivered {
        ("200 OK", "授权结果已送回玄语，可以关闭此页。")
    } else {
        ("404 Not Found", "此授权回传不可用，请返回玄语。")
    };
    let _ = stream.set_write_timeout(Some(READ_LIMIT));
    let _ = write!(stream, "HTTP/1.1 {status}\r\nContent-Type: text/plain; charset=utf-8\r\n\
        Cache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\n\
        Content-Security-Policy: default-src 'none'; frame-ancestors 'none'\r\n\
        Connection: close\r\nContent-Length: {}\r\n\r\n{body}", body.len());
}
