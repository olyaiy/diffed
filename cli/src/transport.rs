//! Each sandbox can reach a single ephemeral loopback port. For native sessions this is
//! a CONNECT tunnel to a fixed destination. Claude Code and Anthropic own both TLS
//! endpoints. No TLS termination, request rewriting, certificate overrides or logs.
use crate::Result;
use std::{
    io::{self, Read, Write},
    net::{Shutdown, TcpListener, TcpStream, ToSocketAddrs},
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};

pub struct Endpoint {
    pub port: u16,
    stop: Arc<AtomicBool>,
    worker: Option<JoinHandle<()>>,
}

impl Endpoint {
    pub fn new(handler: impl Fn(TcpStream) + Send + Sync + 'static) -> Result<Self> {
        let listener = TcpListener::bind(("127.0.0.1", 0))
            .map_err(|_| "Cannot bind a private loopback port")?;
        let port = listener
            .local_addr()
            .map_err(|_| "Cannot get loopback address")?
            .port();
        let stop = Arc::new(AtomicBool::new(false));
        let done = stop.clone();
        let handler = Arc::new(handler);
        let worker = thread::spawn(move || {
            // Bound clients per short-lived endpoint, including malformed handshakes.
            for stream in listener.incoming().take(24).flatten() {
                if done.load(Ordering::Relaxed) {
                    break;
                }
                let handler = handler.clone();
                thread::spawn(move || {
                    let timeout = Some(Duration::from_secs(5));
                    if stream.set_read_timeout(timeout).is_ok()
                        && stream.set_write_timeout(timeout).is_ok()
                    {
                        handler(stream);
                    }
                });
            }
        });
        Ok(Self {
            port,
            stop,
            worker: Some(worker),
        })
    }

    pub fn native() -> Result<Self> {
        Self::new(|s| {
            let _ = tunnel(s);
        })
    }

    pub fn url(&self) -> String {
        format!("http://127.0.0.1:{}", self.port)
    }
}

impl Drop for Endpoint {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
        let _ = TcpStream::connect(("127.0.0.1", self.port));
        if let Some(worker) = self.worker.take() {
            let _ = worker.join();
        }
    }
}

pub fn header(stream: &mut TcpStream) -> io::Result<String> {
    let mut data = Vec::with_capacity(512);
    // A per-read socket timeout alone can be reset indefinitely by a slow sender.
    let end = Instant::now() + Duration::from_secs(1);
    // Do not read past the blank line into the next protocol.
    for _ in 0..16_384 {
        if Instant::now() >= end {
            return Err(io::ErrorKind::TimedOut.into());
        }
        let mut byte = [0];
        stream.read_exact(&mut byte)?;
        data.push(byte[0]);
        if data.ends_with(b"\r\n\r\n") {
            return String::from_utf8(data).map_err(|_| io::ErrorKind::InvalidData.into());
        }
    }
    Err(io::ErrorKind::InvalidData.into())
}

fn destination(request: &str) -> Option<&'static str> {
    match request.lines().next()? {
        "CONNECT api.anthropic.com:443 HTTP/1.1" => Some("api.anthropic.com:443"),
        _ => None,
    }
}

fn tunnel(mut client: TcpStream) -> io::Result<()> {
    let Some(origin) = destination(&header(&mut client)?) else {
        return client.write_all(
            b"HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n",
        );
    };
    let remote = origin
        .to_socket_addrs()?
        .filter(|addr| !addr.ip().is_loopback() && !addr.ip().is_unspecified())
        .find_map(|addr| TcpStream::connect_timeout(&addr, Duration::from_secs(5)).ok())
        .ok_or(io::ErrorKind::NotConnected)?;
    client.write_all(b"HTTP/1.1 200 Connection Established\r\n\r\n")?;
    relay(client, remote, Duration::from_secs(90))
}

fn relay(mut client: TcpStream, mut remote: TcpStream, idle: Duration) -> io::Result<()> {
    // After the request the CLI can stay silent for the entire response.
    // Only time out a stalled provider. Closing either socket wakes the
    // other copy loop, and generation is still bounded by the worker deadline.
    client.set_read_timeout(None)?;
    remote.set_read_timeout(Some(idle))?;
    for s in [&client, &remote] {
        s.set_write_timeout(Some(Duration::from_secs(10)))?;
    }
    let (mut outbound, mut upstream) = (client.try_clone()?, remote.try_clone()?);
    thread::scope(|scope| {
        scope.spawn(move || {
            let _ = io::copy(&mut outbound, &mut upstream);
            let _ = upstream.shutdown(Shutdown::Both);
        });
        let _ = io::copy(&mut remote, &mut client);
        let _ = client.shutdown(Shutdown::Both);
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn sockets() -> (TcpStream, TcpStream) {
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let client = TcpStream::connect(listener.local_addr().unwrap()).unwrap();
        (client, listener.accept().unwrap().0)
    }

    #[test]
    fn streaming_response_survives_silent_request_side() {
        let (mut cli, client) = sockets();
        let (mut provider, remote) = sockets();
        cli.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let proxy =
            thread::spawn(move || relay(client, remote, Duration::from_millis(200)).unwrap());
        cli.write_all(b"prompt").unwrap();
        let mut request = [0; 6];
        provider.read_exact(&mut request).unwrap();
        assert_eq!(&request, b"prompt");
        // Simulate an active response lasting more than two idle intervals.
        for byte in 0..12 {
            provider.write_all(&[byte]).unwrap();
            let mut got = [0];
            cli.read_exact(&mut got).unwrap();
            assert_eq!(got, [byte]);
            thread::sleep(Duration::from_millis(40));
        }
        drop(provider);
        proxy.join().unwrap();
    }

    #[test]
    fn allows_only_one_literal_service_authority() {
        assert!(destination("CONNECT api.anthropic.com:443 HTTP/1.1\r\n\r\n").is_some());
        for invalid in [
            "CONNECT api.anthropic.com.evil:443 HTTP/1.1",
            "CONNECT api.anthropic.com:80 HTTP/1.1",
            "GET https://api.anthropic.com/ HTTP/1.1",
            "CONNECT 127.0.0.1:443 HTTP/1.1",
            "CONNECT api.anthropic.com@evil:443 HTTP/1.1",
            "CONNECT example.org:443 HTTP/1.1",
        ] {
            assert!(destination(invalid).is_none());
        }
    }
    #[test]
    fn rejects_other_hosts_at_runtime_and_closes() {
        let endpoint = Endpoint::native().unwrap();
        let addr = ("127.0.0.1", endpoint.port);
        let mut s = TcpStream::connect(addr).unwrap();
        s.write_all(b"CONNECT example.invalid:443 HTTP/1.1\r\n\r\n")
            .unwrap();
        assert!(header(&mut s).unwrap().starts_with("HTTP/1.1 403"));
        drop(endpoint);
        assert!(TcpStream::connect(addr).is_err());
    }
}
