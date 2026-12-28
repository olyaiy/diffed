//! The only accepted input is the exact pair of files scanned and reviewed at this revision.
use crate::{Result, files};
use serde_json::{Value, json};
use std::{fs, path::Path};

pub const NAME: &str = "frontend-design";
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
const INVALID: &str = "Expected the scanned two-file Frontend Design snapshot at ~/diffed-runs/shootout/skills/frontend-design";

pub fn provenance() -> Value {
    json!({"name":NAME,"repository":"anthropics/skills","path":"skills/frontend-design",
        "commit":COMMIT,"sha256":FILES.into_iter().collect::<std::collections::BTreeMap<_,_>>(),
        "verification":"exact bytes of the two files reviewed with scripts/scan-skill.ts"})
}

pub struct Snapshot(Vec<(&'static str, Vec<u8>)>);

impl Snapshot {
    pub fn load() -> Result<Self> {
        Self::from_dir(
            &files::home()?
                .join("diffed-runs/shootout/skills")
                .join(NAME),
        )
    }

    fn from_dir(dir: &Path) -> Result<Self> {
        if !dir.symlink_metadata().is_ok_and(|m| m.is_dir())
            || fs::read_dir(dir).map_err(|_| INVALID)?.take(3).count() != FILES.len()
        {
            return Err(INVALID);
        }
        let mut snapshot = vec![];
        for (name, hash) in FILES {
            let path = dir.join(name);
            if !path.symlink_metadata().is_ok_and(|m| m.is_file()) {
                return Err(INVALID);
            }
            let bytes = files::read(&path, 16_384).map_err(|_| INVALID)?;
            if files::digest(&bytes) != hash {
                return Err(INVALID);
            }
            snapshot.push((name, bytes));
        }
        Ok(Self(snapshot))
    }

    pub fn install(&self, work: &Path) -> Result<()> {
        let dir = work.join(RELATIVE);
        fs::create_dir_all(&dir).map_err(|_| "Cannot install the project Skill")?;
        for (name, bytes) in &self.0 {
            files::write(&dir.join(name), bytes)?;
        }
        Self::from_dir(&dir)?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reject_unreviewed_and_extra_files() {
        let root = files::Scratch::new().unwrap();
        for (file, _) in FILES {
            files::write(&root.0.join(file), b"not the pinned file").unwrap();
        }
        assert!(Snapshot::from_dir(&root.0).is_err());
        files::write(&root.0.join("extra"), b"bad").unwrap();
        assert!(Snapshot::from_dir(&root.0).is_err());
    }
}
