//! Private local artifacts. No operation resolves a path supplied by a website.
use crate::Result;
use sha2::{Digest, Sha256};
use std::{
    fs::{self, DirBuilder, File, OpenOptions},
    io::{Read, Write},
    os::unix::fs::{DirBuilderExt, MetadataExt, OpenOptionsExt},
    path::{Path, PathBuf},
};

pub fn digest(bytes: impl AsRef<[u8]>) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

pub fn nonce() -> Result<String> {
    let mut bytes = [0u8; 16];
    File::open("/dev/urandom")
        .and_then(|mut f| f.read_exact(&mut bytes))
        .map_err(|_| "Unable to create a random run ID")?;
    Ok(format!("{:032x}", u128::from_be_bytes(bytes)))
}

pub fn is_id(id: &str) -> bool {
    id.len() == 32
        && id
            .bytes()
            .all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase())
}

pub fn home() -> Result<PathBuf> {
    std::env::home_dir()
        .filter(|p| p.is_absolute() && p.to_str().is_some_and(|s| !s.chars().any(char::is_control)))
        .ok_or("A local home directory is required")
}

pub fn mkdir(path: &Path) -> Result<()> {
    DirBuilder::new()
        .mode(0o700)
        .create(path)
        .map_err(|_| "Cannot create a private directory")
}

pub fn private_dir(path: &Path) -> Result<()> {
    let m = path
        .symlink_metadata()
        .map_err(|_| "Missing private run directory")?;
    // SAFETY: geteuid has no preconditions.
    if !m.is_dir() || m.uid() != unsafe { libc::geteuid() } || m.mode() & 0o077 != 0 {
        return Err("Expected a private directory owned by this user");
    }
    Ok(())
}

pub fn run_dir(id: &str, create: bool) -> Result<PathBuf> {
    if !is_id(id) {
        return Err("Expected a Diffed run ID");
    }
    let base = home()?.join("diffed-runs");
    let pairs = base.join("pairs");
    if create && !base.exists() {
        mkdir(&base)?;
    }
    let m = base
        .symlink_metadata()
        .map_err(|_| "Missing Diffed runs directory")?;
    // Validate the parent before creating any child directories through it.
    // SAFETY: geteuid has no preconditions.
    if !m.is_dir() || m.uid() != unsafe { libc::geteuid() } || m.mode() & 0o022 != 0 {
        return Err("Unsafe Diffed runs directory");
    }
    if create && !pairs.exists() {
        mkdir(&pairs)?;
    }
    private_dir(&pairs)?;
    let path = pairs.join(id);
    if create {
        mkdir(&path)?;
    }
    private_dir(&path)?;
    Ok(path)
}

/// Never follow a symlink, open a FIFO for a blocking read, or read unbounded input.
pub fn read(path: &Path, limit: usize) -> Result<Vec<u8>> {
    let file = OpenOptions::new()
        .read(true)
        .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
        .open(path)
        .map_err(|_| "Cannot open the expected local file")?;
    let m = file
        .metadata()
        .map_err(|_| "Cannot inspect the local file")?;
    if !m.is_file() || m.nlink() != 1 || m.len() > limit as u64 {
        return Err("Expected a bounded regular file without links");
    }
    let mut bytes = vec![];
    file.take(limit as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "Cannot read the local file")?;
    if bytes.len() > limit {
        return Err("Local file is too large");
    }
    Ok(bytes)
}

pub fn write(path: &Path, bytes: &[u8]) -> Result<()> {
    OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(path)
        .and_then(|mut f| f.write_all(bytes))
        .map_err(|_| "Cannot write a private file")
}

pub fn replace(path: &Path, bytes: &[u8]) -> Result<()> {
    let tmp = path.with_extension(nonce()?);
    write(&tmp, bytes)?;
    fs::rename(tmp, path).map_err(|_| "Cannot save the run record")
}

pub struct Scratch(pub PathBuf);

impl Scratch {
    pub fn new() -> Result<Self> {
        let dir = Path::new("/private/tmp").join(format!("diffed-{}", nonce()?));
        mkdir(&dir)?;
        Ok(Self(dir))
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::fs::symlink;

    #[test]
    fn only_generated_ids_are_paths() {
        assert!(is_id(&nonce().unwrap()));
        for bad in [
            "",
            ".",
            "../",
            "a/b",
            "/etc/passwd",
            "0000000000000000000000000000000g",
        ] {
            assert!(!is_id(bad));
        }
    }

    #[test]
    fn bounded_reads_reject_links_and_oversize() {
        let d = Scratch::new().unwrap();
        let file = d.0.join("sample");
        write(&file, b"data").unwrap();
        assert_eq!(read(&file, 4).unwrap(), b"data");
        assert!(read(&file, 3).is_err());
        let link = d.0.join("link");
        symlink(&file, &link).unwrap();
        assert!(read(&link, 4).is_err());
        fs::hard_link(&file, d.0.join("hardlink")).unwrap();
        assert!(read(&file, 4).is_err());
        assert!(write(&file, b"overwritten").is_err());
    }
}
