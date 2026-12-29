//! Resolve a public GitHub directory without cloning or executing repository code.
use crate::{Result, process};
use serde_json::Value;
use std::process::Command;

const URL: &str = "Use https://github.com/OWNER/REPO/tree/REF/DIR with a simple ref or commit SHA";
const FETCH: &str =
    "Cannot fetch public GitHub Skill. Check the URL, API rate limit and repository size";
fn get(url: &str, limit: usize, accept: &str) -> Result<Vec<u8>> {
    let mut cmd = Command::new("/usr/bin/curl");
    cmd.env_clear().args([
        "-q",
        "--fail",
        "--silent",
        "--proto",
        "=https",
        "--max-time",
        "15",
        "--connect-timeout",
        "5",
        "--max-filesize",
        &limit.to_string(),
        "--header",
        accept,
        url,
    ]);
    process::Process::download(&mut cmd, limit)
        .map_err(|e| if e == process::CANCEL { e } else { FETCH })
}

fn parse(url: &str) -> Result<(String, &str, String)> {
    let parts: Vec<_> = url
        .strip_prefix("https://github.com/")
        .ok_or(URL)?
        .trim_end_matches('/')
        .split('/')
        .collect();
    if url.len() > 1024
        || parts.iter().any(|s| {
            s.is_empty()
                || matches!(*s, "." | "..")
                || !s
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
        })
    {
        return Err(URL);
    }
    let (owner, repo, reference, dir) = match parts.as_slice() {
        [owner, repo] => (owner, repo, "HEAD", String::new()),
        [owner, repo, "tree", reference, dir @ ..]
        | [owner, repo, "blob", reference, dir @ .., "SKILL.md"] => {
            (owner, repo, *reference, dir.join("/"))
        }
        _ => return Err(URL),
    };
    Ok((format!("{owner}/{repo}"), reference, dir))
}

pub fn fetch(url: &str) -> Result<(String, Vec<u8>)> {
    resolve(url, get)
}

pub(crate) fn resolve(
    url: &str,
    request: impl Fn(&str, usize, &str) -> Result<Vec<u8>>,
) -> Result<(String, Vec<u8>)> {
    let (repo, reference, dir) = parse(url)?;
    let api = format!("https://api.github.com/repos/{repo}");
    let commit = String::from_utf8(request(
        &format!("{api}/commits/{reference}"),
        128,
        "Accept: application/vnd.github.sha",
    )?)
    .map_err(|_| FETCH)?;
    let commit = commit.trim();
    if (reference.len() == 40
        && reference.bytes().all(|b| b.is_ascii_hexdigit())
        && !reference.eq_ignore_ascii_case(commit))
        || commit.len() != 40
        || !commit.bytes().all(|c| c.is_ascii_hexdigit())
    {
        return Err(FETCH);
    }
    let tree: Value = serde_json::from_slice(&request(
        &format!("{api}/git/trees/{commit}?recursive=1"),
        4_000_000,
        "Accept: application/json",
    )?)
    .map_err(|_| FETCH)?;
    let path = if dir.is_empty() {
        "SKILL.md".into()
    } else {
        format!("{dir}/SKILL.md")
    };
    let size = tree["tree"]
        .as_array()
        .filter(|_| tree["truncated"] == false)
        .and_then(|items| items.iter().find(|entry| entry["path"] == path))
        .filter(|entry| entry["mode"] == "100644" && entry["type"] == "blob")
        .and_then(|entry| entry["size"].as_u64())
        .filter(|&n| n <= crate::skill::MAX_SKILL_BYTES as u64)
        .ok_or("Expected a regular SKILL.md up to 256 KiB in a complete GitHub tree")?;
    let data = request(
        &format!("https://raw.githubusercontent.com/{repo}/{commit}/{path}"),
        crate::skill::MAX_SKILL_BYTES,
        "Accept: */*",
    )?;
    if data.len() as u64 != size {
        return Err("Downloaded SKILL.md does not match its pinned GitHub tree size");
    }
    Ok((
        format!("https://github.com/{repo}/tree/{commit}/{dir}"),
        data,
    ))
}

pub fn pinned(url: &str) -> bool {
    parse(url).is_ok_and(|(_, r, _)| r.len() == 40 && r.bytes().all(|c| c.is_ascii_hexdigit()))
}

pub fn file_link(url: &str) -> Option<(&str, String)> {
    let (repo, commit, dir) = parse(url).ok()?;
    let base = format!("https://github.com/{repo}/blob/{commit}/{dir}");
    Some((commit, format!("{}/SKILL.md", base.trim_end_matches('/'))))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pins_before_reading_and_rejects_links() {
        let sha = "a".repeat(40);
        for mode in ["100644", "120000"] {
            let result = resolve(
                "https://github.com/a/b/blob/main/ui/SKILL.md",
                |url, _, _| {
                    if url.ends_with("/commits/main") {
                        return Ok(sha.as_bytes().to_vec());
                    }
                    assert!(url.contains(&sha));
                    if url.ends_with("?recursive=1") {
                        return Ok(serde_json::to_vec(&serde_json::json!({"truncated":false,"tree":[{"type":"blob","path":"ui/SKILL.md","size":4,"mode":mode}]})).unwrap());
                    }
                    assert_eq!(mode, "100644");
                    assert_eq!(
                        url,
                        format!("https://raw.githubusercontent.com/a/b/{sha}/ui/SKILL.md")
                    );
                    Ok(b"test".to_vec())
                },
            );
            if mode == "100644" {
                assert_eq!(
                    result.unwrap(),
                    (
                        format!("https://github.com/a/b/tree/{sha}/ui"),
                        b"test".to_vec()
                    )
                );
            } else {
                assert!(result.is_err());
            }
        }
    }
    #[test]
    fn refuses_incomplete_downloads_and_links_to_root_manifests() {
        let commit = "e".repeat(40);
        let url = format!("https://github.com/design/print/tree/{commit}/");
        assert_eq!(
            file_link(&url),
            Some((
                commit.as_str(),
                format!("https://github.com/design/print/blob/{commit}/SKILL.md")
            ))
        );
        let result = resolve(&url, |request, _, _| {
            if request.contains("/commits/") {
                return Ok(commit.as_bytes().to_vec());
            }
            if request.contains("/trees/") {
                return Ok(br#"{"truncated":false,"tree":[{"path":"SKILL.md","type":"blob","mode":"100644","size":64}]}"#.to_vec());
            }
            Ok(b"partial".to_vec())
        });
        assert!(result.unwrap_err().contains("size"));
    }

    #[test]
    fn github_enforces_the_same_skill_limit_before_downloading() {
        use crate::skill::MAX_SKILL_BYTES;
        for size in [MAX_SKILL_BYTES, MAX_SKILL_BYTES + 1] {
            let result = resolve("https://github.com/a/b/tree/main", |url, limit, _| {
                if url.contains("/commits/") {
                    return Ok(vec![b'a'; 40]);
                }
                if url.contains("/trees/") {
                    return Ok(serde_json::to_vec(&serde_json::json!({"truncated":false,"tree":[{"type":"blob","path":"SKILL.md","mode":"100644","size":size}]})).unwrap());
                }
                assert_eq!(limit, MAX_SKILL_BYTES);
                assert_eq!(size, MAX_SKILL_BYTES);
                Ok(vec![b'x'; size])
            });
            assert_eq!(result.is_ok(), size == MAX_SKILL_BYTES);
        }
    }

    #[test]
    fn strict_github_paths() {
        assert!(parse("https://github.com/a/b/tree/main/ui").is_ok());
        for url in [
            "https://github.com.evil/a/b/tree/main",
            "http://github.com/a/b/tree/main",
            "https://github.com/a/b/tree/main/..",
            "https://github.com/a/b/tree/main/a?x",
            "https://github.com/a/b/tree/main/%2e",
            "https://github.com/a/b/tree/main/{a,b}",
        ] {
            assert!(parse(url).is_err());
        }
    }
}
