//! Resolve once and stage only verified bytes in the treatment workspace.
use crate::{Result, files};
use serde_json::{Value, json};
use std::{
    fs,
    os::unix::fs::MetadataExt,
    path::{Path, PathBuf},
    time::Instant,
};

pub const NAME: &str = "frontend-design";
#[cfg(test)]
pub const RELATIVE: &str = ".claude/skills/frontend-design";
const COMMIT: &str = "41bbe19d1a1a7eaab5e7bb9050a417e5c6cffc8f";
const FILES: [(&str, &str); 2] = [
    (
        "LICENSE.txt",
        "0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594",
    ),
    (
        "SKILL.md",
        "d91970639e9f5c37682ac7ab60094d35f1c7c1f38d731bd56396563aee10c1d3",
    ),
];
const INVALID: &str = "Bundled Frontend Design failed verification. Reinstall Diffed";

pub fn provenance() -> Value {
    json!({"name":NAME,"repository":"anthropics/skills","path":"skills/frontend-design",
        "commit":COMMIT,"sha256":FILES.into_iter().collect::<std::collections::BTreeMap<_,_>>(),
        "verification":"exact bytes of the two files reviewed with scripts/scan-skill.ts"})
}

pub struct Snapshot {
    pub name: String,
    pub metadata: Value,
    input: bouncer::Snapshot,
    // Only for the local terminal. Never serialize the user's source path.
    local_file: Option<PathBuf>,
    pub github_fetch_ms: Option<u128>,
}

pub const MAX_SKILL_BYTES: usize = 256 * 1024;
const INVALID_CUSTOM: &str = "Expected static UTF-8 SKILL.md with name, description, supported descriptive metadata and a nonempty body";

// Recognize a small, inert subset of YAML. Claude receives the original file,
// so reject unknown top-level keys rather than silently discarding them.
fn scalar(value: &str) -> bool {
    !value.is_empty() && !value.starts_with(['&', '*', '!', '|', '>', '{', '[', '#'])
}

fn frontmatter(front: &str) -> Result<&str> {
    let mut fields = std::collections::BTreeMap::new();
    let mut lines = front.lines().peekable();
    while let Some(line) = lines.next() {
        if line.trim().is_empty() || line.starts_with('#') {
            continue;
        }
        let (key, raw) = line.split_once(':').ok_or(INVALID_CUSTOM)?;
        let value = raw.trim();
        if (!raw.is_empty() && !raw.starts_with(' ')) || fields.insert(key, value).is_some() {
            return Err(INVALID_CUSTOM);
        }
        match key {
            "metadata" if value.is_empty() => {
                let mut keys = std::collections::BTreeSet::new();
                while let Some(line) = lines.next_if(|l| l.starts_with(' ') || l.is_empty()) {
                    if line.trim().is_empty() {
                        continue;
                    }
                    let (k, v) = line
                        .strip_prefix("  ")
                        .and_then(|l| l.split_once(": "))
                        .ok_or(INVALID_CUSTOM)?;
                    if k.is_empty()
                        || !k
                            .bytes()
                            .all(|b| b.is_ascii_alphanumeric() || b"-_./".contains(&b))
                        || !keys.insert(k)
                        || !scalar(v.trim())
                    {
                        return Err(INVALID_CUSTOM);
                    }
                }
                if keys.is_empty() {
                    return Err(INVALID_CUSTOM);
                }
            }
            "description" if matches!(value, ">" | ">-" | ">+" | "|" | "|-" | "|+") => {
                let mut content = false;
                while let Some(line) = lines.next_if(|l| l.starts_with(' ') || l.is_empty()) {
                    content |= !line.trim().is_empty();
                }
                if !content {
                    return Err(INVALID_CUSTOM);
                }
            }
            "name" | "description" | "license" | "version" | "compatibility" | "argument-hint"
                if scalar(value) => {}
            _ => return Err(INVALID_CUSTOM),
        }
    }
    if !fields.contains_key("description") {
        return Err(INVALID_CUSTOM);
    }
    fields.get("name").copied().ok_or(INVALID_CUSTOM)
}

// A bare integer may be a positional argument. Require an explicit price
// format such as $500k, $48,210 or $19.99 before allowing it.
fn price(s: &str) -> bool {
    let digits = |c: char| c.is_ascii_digit();
    let mut rest = s.trim_start_matches(digits);
    let count = s.len() - rest.len();
    if count == 0 {
        return false;
    }
    let mut formatted = false;
    if count <= 3 {
        while let Some(group) = rest.strip_prefix(',') {
            let end = group.trim_start_matches(digits);
            if group.len() - end.len() != 3 {
                break;
            }
            rest = end;
            formatted = true;
        }
    }
    if let Some(cents) = rest.strip_prefix('.') {
        let end = cents.trim_start_matches(digits);
        if cents.len() - end.len() == 2 {
            rest = end;
            formatted = true;
        }
    }
    if let Some(end) = rest.strip_prefix(['k', 'K', 'm', 'M', 'b', 'B']) {
        rest = end;
        formatted = true;
    }
    formatted && !rest.starts_with(|c: char| c.is_alphanumeric() || c == '_')
}

fn validate(data: &[u8]) -> Result<String> {
    let text = std::str::from_utf8(data).map_err(|_| INVALID_CUSTOM)?;
    let (front, body) = text
        .strip_prefix("---\n")
        .and_then(|s| s.split_once("\n---\n"))
        .ok_or(INVALID_CUSTOM)?;
    if body.trim().is_empty()
        || text.match_indices('$').any(|(i, _)| {
            let tail = &text[i + 1..];
            tail.starts_with(|c: char| c.is_ascii_digit()) && !price(tail)
        })
        || text
            .lines()
            .any(|line| line.trim_start().starts_with("```!"))
        || text
            .chars()
            .any(|c| c.is_control() && !matches!(c, '\n' | '\t'))
        || text.lines().any(|line| {
            // A code span containing only exclamation marks can close a
            // sentence. Keep rejecting command markers anywhere else.
            let end = line.trim_end_matches([' ', '.', ',', ';', ':', '?']);
            let Some(prefix) = end.strip_suffix("!`") else {
                return line.contains("!`");
            };
            let before = prefix.trim_end_matches('!');
            !before.ends_with('`') || before.contains("!`")
        })
        || ["$ARGUMENTS", "${CLAUDE_"].iter().any(|p| text.contains(p))
    {
        return Err("Only static Skill instructions are supported");
    }
    let name = frontmatter(front)?;
    if name.len() > 64
        || name.starts_with('-')
        || name.ends_with('-')
        || name.contains("--")
        || name == "plugin-authoring"
        || !name
            .bytes()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-')
    {
        return Err(INVALID_CUSTOM);
    }
    Ok(name.to_string())
}

const CHANGED: &str = "The staged workspace differs from the scanned Skill. No prompt sent";

fn input(files: impl IntoIterator<Item = (&'static str, Vec<u8>)>) -> Result<bouncer::Snapshot> {
    // files::write creates 0600 files regardless of permissions at the source.
    bouncer::Snapshot::from_files(files.into_iter().map(|(path, bytes)| {
        (
            path.to_owned(),
            bouncer::SkillFile {
                bytes,
                executable: false,
            },
        )
    }))
    .map_err(|_| "Cannot build the Skill snapshot")
}

impl Snapshot {
    pub fn input(&self) -> &bouncer::Snapshot {
        &self.input
    }

    pub fn body(&self) -> Result<&str> {
        std::str::from_utf8(&self.input.files()["SKILL.md"].bytes)
            .ok()
            .and_then(|text| text.split_once("\n---\n"))
            .map(|(_, body)| body.trim())
            .ok_or("Missing Skill snapshot body")
    }

    pub fn local_file(&self) -> Option<&Path> {
        self.local_file.as_deref()
    }

    pub fn github_file(&self) -> Option<(&str, String)> {
        if let Some(url) = self.metadata["source"].as_str() {
            crate::github::file_link(url)
        } else {
            Some((
                COMMIT,
                format!(
                    "https://github.com/anthropics/skills/blob/{COMMIT}/skills/frontend-design/SKILL.md"
                ),
            ))
        }
    }

    pub fn load() -> Result<Self> {
        let bytes: [&[u8]; 2] = [
            include_bytes!("../vendor/frontend-design/LICENSE.txt"),
            include_bytes!("../vendor/frontend-design/SKILL.md"),
        ];
        let mut files = vec![];
        for ((name, hash), data) in FILES.into_iter().zip(bytes) {
            if files::digest(data) != hash {
                return Err(INVALID);
            }
            files.push((name, data.to_vec()));
        }
        Ok(Self {
            name: NAME.into(),
            metadata: provenance(),
            input: input(files)?,
            local_file: None,
            github_fetch_ms: None,
        })
    }

    pub fn resolve(spec: &str, offline: bool) -> Result<Self> {
        Self::resolve_with(spec, offline, crate::github::fetch)
    }

    fn resolve_with(
        spec: &str,
        offline: bool,
        fetch: impl FnOnce(&str) -> Result<(String, Vec<u8>)>,
    ) -> Result<Self> {
        if spec == NAME {
            return Self::load();
        }
        if spec.starts_with("https://") {
            if offline {
                return Err("Offline mode requires a local Skill folder or frontend-design");
            }
            let start = Instant::now();
            let (source, data) = fetch(spec)?;
            let elapsed = start.elapsed().as_millis();
            let mut snapshot = Self::custom(&source, data, None)?;
            snapshot.github_fetch_ms = Some(elapsed);
            return Ok(snapshot);
        }
        let dir = Path::new(spec);
        if spec.is_empty() || !dir.symlink_metadata().is_ok_and(|m| m.is_dir()) {
            return Err("Expected a local Skill folder or a public GitHub tree URL");
        }
        let path = dir.join("SKILL.md");
        if path
            .symlink_metadata()
            .is_ok_and(|m| m.is_file() && m.len() > MAX_SKILL_BYTES as u64)
        {
            return Err("SKILL.md exceeds the 256 KiB limit");
        }
        Self::custom("local", files::read(&path, MAX_SKILL_BYTES)?, Some(path))
    }

    fn custom(source: &str, data: Vec<u8>, local_file: Option<PathBuf>) -> Result<Self> {
        if source != "local" && !crate::github::pinned(source) {
            return Err("Invalid saved Skill source");
        }
        let name = validate(&data)?;
        let metadata = json!({"name":name,"source":source,"sha256":{"SKILL.md":files::digest(&data)},"verification":"static-markdown-only"});
        Ok(Self {
            name,
            metadata,
            input: input([("SKILL.md", data)])?,
            local_file,
            github_fetch_ms: None,
        })
    }

    pub fn restore(root: &Path, metadata: &Value) -> Result<Self> {
        if *metadata == provenance() {
            return Self::load();
        }
        let snapshot = Self::custom(
            metadata["source"].as_str().ok_or("Invalid saved Skill")?,
            files::read(&root.join("skill.md"), MAX_SKILL_BYTES)?,
            (metadata["source"] == "local").then(|| root.join("skill.md")),
        )?;
        if snapshot.metadata != *metadata {
            return Err("Saved Skill changed");
        }
        Ok(snapshot)
    }

    pub fn save(&self, root: &Path) -> Result<()> {
        if self.metadata["source"].is_string() {
            files::write(
                &root.join("skill.md"),
                &self.input.files()["SKILL.md"].bytes,
            )?;
        }
        Ok(())
    }

    pub fn install(&self, work: &Path) -> Result<()> {
        let dir = work.join(".claude/skills").join(&self.name);
        fs::create_dir_all(&dir).map_err(|_| "Cannot install the project Skill")?;
        for (name, file) in self.input.files() {
            files::write(&dir.join(name), &file.bytes)?;
        }
        self.verify_workspace(work, true)
    }

    // Called again for every active worker at the shared pre-prompt barrier.
    pub fn verify_workspace(&self, work: &Path, treatment: bool) -> Result<()> {
        let check_dir = |dir: &Path, count: usize| {
            if !dir.symlink_metadata().is_ok_and(|m| m.is_dir())
                || fs::read_dir(dir).map_err(|_| CHANGED)?.count() != count
            {
                return Err(CHANGED);
            }
            Ok(())
        };
        check_dir(work, usize::from(treatment))?;
        if !treatment {
            return Ok(());
        }
        let skills = work.join(".claude/skills");
        let dir = skills.join(&self.name);
        check_dir(&work.join(".claude"), 1)?;
        check_dir(&skills, 1)?;
        check_dir(&dir, self.input.file_count())?;
        for (name, file) in self.input.files() {
            let path = dir.join(name);
            let m = path.symlink_metadata().map_err(|_| CHANGED)?;
            if !m.is_file()
                || (m.mode() & 0o111 != 0) != file.executable
                || files::read(&path, MAX_SKILL_BYTES).map_err(|_| CHANGED)? != file.bytes
            {
                return Err(CHANGED);
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{cli::Reporter, github, sandbox::Workspace, security};
    use std::{cell::Cell, os::unix::fs::PermissionsExt};

    const MARKDOWN: &[u8] =
        b"---\nname: print-shop\ndescription: Editorial layout\n---\nUse ink blue.\n";

    #[test]
    fn formatted_prices_and_literal_punctuation_are_static() {
        for text in [
            "The $500k bar.",
            "Use `$48,210` and `$124,860.40`.",
            "$9.99",
            "$1.25M",
            "Never use `!!`.",
        ] {
            assert!(
                validate(&[MARKDOWN, text.as_bytes()].concat()).is_ok(),
                "{text}"
            );
        }
        for text in [
            "$0",
            "$1.",
            "$12",
            "$1key",
            "$1,23",
            "$500k $1",
            "$ARGUMENTS[1]",
            "!`date`",
            "!`date` and `!!`.",
            "Never use `!!`date`",
            "!`!!`",
            "!!!`",
            "```!bash",
        ] {
            assert!(
                validate(&[MARKDOWN, text.as_bytes()].concat()).is_err(),
                "{text}"
            );
        }
    }

    #[test]
    fn descriptive_headers_keep_the_body_and_reject_behavior_changes() {
        for style in [">", ">-", ">+", "|", "|-", "|+"] {
            let data = format!(
                "---\nname: poster\ndescription: {style}\n  Type\n  and color\nargument-hint: \"<prompt>\"\nversion: 1.0\ncompatibility: Claude Code\nmetadata:\n  author: Jean\n  opencode/slash: \"true\"\n---\nMake a poster."
            );
            let s = Snapshot::custom("local", data.as_bytes().to_vec(), None).unwrap();
            assert_eq!(s.body().unwrap(), "Make a poster.");
            assert_eq!(s.input().files()["SKILL.md"].bytes, data.as_bytes());
        }
        for extra in [
            "hooks: run",
            "allowed-tools: Bash",
            "model: other",
            "context: fork",
            "name: second",
            "description: second",
            "metadata:\n  x: 1\n  x: 2",
            "metadata:\n  x: !tag",
            "metadata:\n  nested:\n    x: 1",
            "metadata:\n  x: *alias",
            "metadata:\n  x: value\nhooks: run",
            "version: &alias 1",
            "metadata:\n  x: ${CLAUDE_SKILL_DIR}",
        ] {
            let text = format!("---\nname: poster\ndescription: >-\n  Poster\n{extra}\n---\nTest");
            assert!(validate(text.as_bytes()).is_err(), "{extra}");
        }
    }

    #[test]
    fn pinned_github_resolves_once_and_only_scanned_files_reach_treatment() {
        let commit = "abc1".repeat(10);
        let count = Cell::new(0);
        let url = "https://github.com/demo/design/tree/main/print";
        let snapshot = Snapshot::resolve_with(url, false, |url| github::resolve(url, |request, _, _| {
            count.set(count.get() + 1);
            match count.get() {
                1 => {
                    assert!(request.ends_with("/commits/main"));
                    Ok(commit.as_bytes().to_vec())
                }
                2 => {
                    assert!(request.ends_with(&format!("/trees/{commit}?recursive=1")));
                    Ok(json!({"truncated":false,"tree":[{"type":"blob","path":"print/SKILL.md","mode":"100644","size":MARKDOWN.len()},
                        {"type":"blob","path":"print/unrelated","mode":"100755","size":42}]}).to_string().into_bytes())
                }
                3 => {
                    assert_eq!(request,format!("https://raw.githubusercontent.com/demo/design/{commit}/print/SKILL.md"));
                    Ok(MARKDOWN.to_vec())
                }
                _ => panic!("unexpected fetch"),
            }
        })).unwrap();
        assert!(snapshot.github_fetch_ms.is_some());
        assert!(Snapshot::resolve_with(url, true, |_| panic!("offline fetch")).is_err());
        assert_eq!(
            snapshot.github_file().unwrap(),
            (
                commit.as_str(),
                format!("https://github.com/demo/design/blob/{commit}/print/SKILL.md")
            )
        );
        let approved = security::approve(Ok(snapshot), None, false, &Reporter::new(true)).unwrap();
        let s = approved.snapshot();
        let a = Workspace::new(None).unwrap();
        let b = Workspace::new(Some(s)).unwrap();
        s.verify_workspace(&a.work, false).unwrap();
        s.verify_workspace(&b.work, true).unwrap();
        let root = b.work.join(".claude/skills/print-shop");
        assert_eq!(fs::read(root.join("SKILL.md")).unwrap(), MARKDOWN);
        assert_eq!(
            bouncer::Snapshot::read(root).unwrap().digest(),
            s.input().digest()
        );
        let saved = files::Scratch::new().unwrap();
        s.save(&saved.0).unwrap();
        assert_eq!(
            Snapshot::restore(&saved.0, &s.metadata)
                .unwrap()
                .input()
                .digest(),
            s.input().digest()
        );
        assert_eq!(count.get(), 3);
    }

    #[test]
    fn immutable_local_bytes_survive_source_replacement_and_staging_is_rechecked() {
        let dir = files::Scratch::new().unwrap();
        let source = dir.0.join("SKILL.md");
        files::write(&source, MARKDOWN).unwrap();
        fs::set_permissions(&source, fs::Permissions::from_mode(0o700)).unwrap();
        files::write(&dir.0.join("ignored.sh"), b"m1xed.onl").unwrap();
        let s = Snapshot::resolve(dir.0.to_str().unwrap(), true);
        let approved = security::approve(s, None, false, &Reporter::new(true)).unwrap();
        fs::write(&source, b"changed after scan").unwrap();
        let s = approved.snapshot();
        let w = Workspace::new(Some(s)).unwrap();
        let installed = w.work.join(".claude/skills/print-shop/SKILL.md");
        assert_eq!(fs::read(&installed).unwrap(), MARKDOWN);
        assert_eq!(fs::metadata(&installed).unwrap().mode() & 0o111, 0);
        fs::set_permissions(&installed, fs::Permissions::from_mode(0o700)).unwrap();
        assert_eq!(s.verify_workspace(&w.work, true), Err(CHANGED));
        fs::set_permissions(&installed, fs::Permissions::from_mode(0o600)).unwrap();
        fs::write(&installed, b"changed in worker").unwrap();
        assert_eq!(s.verify_workspace(&w.work, true), Err(CHANGED));
        fs::write(&installed, MARKDOWN).unwrap();
        fs::write(w.work.join(".claude/settings.json"), b"{}").unwrap();
        assert_eq!(s.verify_workspace(&w.work, true), Err(CHANGED));
        let a = Workspace::new(None).unwrap();
        fs::write(a.work.join("CLAUDE.md"), b"unexpected").unwrap();
        assert_eq!(s.verify_workspace(&a.work, false), Err(CHANGED));
    }

    #[test]
    fn bundled_license_is_in_scope_and_a_changed_license_stops_preflight() {
        let s = Snapshot::load().unwrap();
        let work = Workspace::new(Some(&s)).unwrap();
        let dir = work.work.join(RELATIVE);
        assert_eq!(
            bouncer::Snapshot::read(&dir).unwrap().digest(),
            s.input().digest()
        );
        fs::write(dir.join("LICENSE.txt"), b"changed").unwrap();
        assert_eq!(s.verify_workspace(&work.work, true), Err(CHANGED));
    }
}
