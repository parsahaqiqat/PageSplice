//! Portable skill installation and client configuration; no host config is edited.
use clap::{Args, Subcommand, ValueEnum};
use pagesplice_core::{Error, Result, VERSION};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    collections::BTreeMap,
    fs,
    path::{Component, Path, PathBuf},
};

const MARKER: &str = ".pagesplice-skill.json";
const FILES: &[(&str, &str)] = &[
    ("LICENSE-MIT", include_str!("../../../LICENSE-MIT")),
    ("LICENSE-APACHE", include_str!("../../../LICENSE-APACHE")),
    (
        "SKILL.md",
        include_str!("../../../skills/pagesplice/SKILL.md"),
    ),
    (
        "references/cli.md",
        include_str!("../../../skills/pagesplice/references/cli.md"),
    ),
    (
        "references/mcp.md",
        include_str!("../../../skills/pagesplice/references/mcp.md"),
    ),
    (
        "agents/openai.yaml",
        include_str!("../../../skills/pagesplice/agents/openai.yaml"),
    ),
];

#[derive(Clone, Copy, Debug, ValueEnum)]
pub enum Client {
    Chatgpt,
    Codex,
    Claude,
    ClaudeCode,
}
impl Client {
    fn name(self) -> &'static str {
        match self {
            Self::Chatgpt => "chatgpt",
            Self::Codex => "codex",
            Self::Claude => "claude",
            Self::ClaudeCode => "claude-code",
        }
    }
}

#[derive(Args)]
pub struct SkillLocation {
    pub client: Client,
    /// Install for one existing project instead of your user account.
    #[arg(long, conflicts_with = "skills_dir")]
    pub project: Option<PathBuf>,
    /// Override the skills parent directory (the pagesplice subfolder is added).
    #[arg(long)]
    pub skills_dir: Option<PathBuf>,
}

#[derive(Subcommand)]
pub enum AgentCommand {
    /// Install the embedded skill; preserves existing managed versions as backups.
    Install {
        #[command(flatten)]
        location: SkillLocation,
    },
    /// Remove an unchanged, managed skill. Never removes the CLI or documents.
    Remove {
        #[command(flatten)]
        location: SkillLocation,
    },
    /// Print a local MCP configuration snippet without editing client settings.
    Config {
        client: Client,
        /// Existing document directories; repeat for multiple permitted roots.
        #[arg(long = "allow-root", required = true)]
        roots: Vec<PathBuf>,
    },
}

fn io(error: std::io::Error) -> Error {
    Error::new("AGENT_SETUP_IO", error.to_string(), 5)
}
fn absolute(path: &Path) -> Result<PathBuf> {
    if path.is_absolute() {
        Ok(path.to_owned())
    } else {
        Ok(std::env::current_dir().map_err(io)?.join(path))
    }
}
fn destination(location: &SkillLocation) -> Result<PathBuf> {
    if matches!(location.client, Client::Claude) {
        return Err(Error::argument(
            "Claude account skills use the pagesplice-skill ZIP upload. Use claude-code for a local filesystem install; see docs/agents.md.",
        ));
    }
    let root = if let Some(root) = &location.skills_dir {
        absolute(root)?
    } else {
        let base = if let Some(project) = &location.project {
            let project = project.canonicalize().map_err(io)?;
            if !project.is_dir() {
                return Err(Error::argument("Project must be an existing directory"));
            }
            project
        } else {
            std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" })
                .map(PathBuf::from)
                .ok_or_else(|| Error::argument("Home directory unavailable; pass --skills-dir"))?
        };
        base.join(if matches!(location.client, Client::ClaudeCode) {
            ".claude/skills"
        } else {
            ".agents/skills"
        })
    };
    Ok(absolute(&root)?.join("pagesplice"))
}
fn hashes() -> BTreeMap<String, String> {
    FILES
        .iter()
        .map(|(name, data)| {
            (
                name.to_string(),
                format!("{:x}", Sha256::digest(data.as_bytes())),
            )
        })
        .collect()
}
fn managed(path: &Path) -> Result<BTreeMap<String, String>> {
    if fs::symlink_metadata(path)
        .map_err(io)?
        .file_type()
        .is_symlink()
    {
        return Err(Error::new(
            "SKILL_CONFLICT",
            "Refusing to replace a skill symlink",
            5,
        ));
    }
    let marker = path.join(MARKER);
    if fs::symlink_metadata(&marker)
        .map(|m| !m.is_file() || m.file_type().is_symlink())
        .unwrap_or(true)
    {
        return Err(Error::new(
            "SKILL_CONFLICT",
            "An unmanaged pagesplice skill already exists; choose another --skills-dir or move it first",
            5,
        ));
    }
    if fs::metadata(&marker).map_err(io)?.len() > 1024 * 1024 {
        return Err(Error::new(
            "SKILL_CONFLICT",
            "Managed skill record is too large",
            5,
        ));
    }
    let value: Value = serde_json::from_slice(&fs::read(marker).map_err(io)?)
        .map_err(|_| Error::new("SKILL_CONFLICT", "Invalid managed skill record", 5))?;
    if value["product"] != "pagesplice" || value["schema_version"] != "1" {
        return Err(Error::new(
            "SKILL_CONFLICT",
            "Unrecognized skill ownership record",
            5,
        ));
    }
    let entries: BTreeMap<String, String> = serde_json::from_value(value["files"].clone())
        .map_err(|_| Error::new("SKILL_CONFLICT", "Invalid skill file record", 5))?;
    if entries.is_empty()
        || entries.keys().any(|name| {
            !Path::new(name)
                .components()
                .all(|c| matches!(c, Component::Normal(_)))
        })
    {
        return Err(Error::new(
            "SKILL_CONFLICT",
            "Invalid managed skill paths",
            5,
        ));
    }
    Ok(entries)
}
fn unchanged(path: &Path, entries: &BTreeMap<String, String>) -> Result<bool> {
    fn visit(root: &Path, relative: &Path, entries: &BTreeMap<String, String>) -> Result<bool> {
        for entry in fs::read_dir(root.join(relative)).map_err(io)? {
            let entry = entry.map_err(io)?;
            let relative = relative.join(entry.file_name());
            let name = relative.to_string_lossy().replace('\\', "/");
            let kind = entry.file_type().map_err(io)?;
            if kind.is_symlink() {
                return Ok(false);
            }
            if kind.is_dir() {
                if !entries.keys().any(|p| p.starts_with(&format!("{name}/")))
                    || !visit(root, &relative, entries)?
                {
                    return Ok(false);
                }
            } else if name != MARKER {
                let Some(expected) = entries.get(&name) else {
                    return Ok(false);
                };
                if !kind.is_file()
                    || entry.metadata().map_err(io)?.len() > 4 * 1024 * 1024
                    || expected
                        != &format!("{:x}", Sha256::digest(fs::read(entry.path()).map_err(io)?))
                {
                    return Ok(false);
                }
            }
        }
        Ok(true)
    }
    for name in entries.keys() {
        // Never follow a replaced directory or file symlink while checking ownership.
        let mut part = path.to_owned();
        for component in Path::new(name).components() {
            part.push(component);
            match fs::symlink_metadata(&part) {
                Ok(meta) if !meta.file_type().is_symlink() => (),
                _ => return Ok(false),
            }
        }
        if !path.join(name).is_file() {
            return Ok(false);
        }
    }
    visit(path, Path::new(""), entries)
}

pub fn run(command: &AgentCommand, dry_run: bool, overwrite: bool) -> Result<Value> {
    if let AgentCommand::Config { client, roots } = command {
        let binary = std::env::current_exe()
            .map_err(io)?
            .canonicalize()
            .map_err(io)?;
        let mut args = vec!["mcp".to_string(), "serve".to_string()];
        for root in roots {
            let root = root.canonicalize().map_err(io)?;
            if !root.is_dir() {
                return Err(Error::argument(
                    "Each --allow-root must be an existing directory",
                ));
            }
            args.extend(["--allow-root".into(), root.to_string_lossy().into_owned()]);
        }
        let (format, config) = if matches!(client, Client::Codex | Client::Chatgpt) {
            (
                "toml",
                format!(
                    "[mcp_servers.pagesplice]\ncommand = {}\nargs = {}\n",
                    serde_json::to_string(&binary).unwrap(),
                    serde_json::to_string(&args).unwrap()
                ),
            )
        } else {
            (
                "json",
                serde_json::to_string_pretty(
                    &json!({"mcpServers":{"pagesplice":{"command":binary,"args":args}}}),
                )
                .unwrap()
                    + "\n",
            )
        };
        return Ok(
            json!({"schema_version":"1","ok":true,"operation":"agent.config","client":client.name(),"format":format,"config":config,"written":false}),
        );
    }
    let (location, remove) = match command {
        AgentCommand::Install { location } => (location, false),
        AgentCommand::Remove { location } => (location, true),
        _ => unreachable!(),
    };
    let path = destination(location)?;
    let exists = fs::symlink_metadata(&path).is_ok();
    let owned = if exists { Some(managed(&path)?) } else { None };
    if remove && owned.is_none() {
        return Err(Error::new(
            "SKILL_NOT_INSTALLED",
            "No managed PageSplice skill at this location",
            3,
        ));
    }
    let clean = owned
        .as_ref()
        .map(|entries| unchanged(&path, entries))
        .transpose()?
        .unwrap_or(true);
    if !clean && (remove || !overwrite) {
        return Err(Error::new(
            "SKILL_MODIFIED",
            "The installed skill has local changes. Keep it, or install with --overwrite to preserve it as a backup. Removal leaves modified skills untouched.",
            5,
        ));
    }
    let already_installed = !remove && clean && owned.as_ref() == Some(&hashes());
    let mut backup = None;
    if !dry_run && !already_installed {
        if remove {
            fs::remove_dir_all(&path).map_err(io)?;
        } else {
            let parent = path.parent().expect("skill parent");
            fs::create_dir_all(parent).map_err(io)?;
            let staging = tempfile::Builder::new()
                .prefix(".pagesplice-skill-")
                .tempdir_in(parent)
                .map_err(io)?;
            for (name, data) in FILES {
                let file = staging.path().join(name);
                fs::create_dir_all(file.parent().unwrap()).map_err(io)?;
                fs::write(file, data).map_err(io)?;
            }
            fs::write(staging.path().join(MARKER), serde_json::to_vec_pretty(&json!({"schema_version":"1","product":"pagesplice","version":VERSION,"files":hashes()})).unwrap()).map_err(io)?;
            if exists {
                let reserved = tempfile::Builder::new()
                    .prefix(".pagesplice-backup-")
                    .tempdir_in(parent)
                    .map_err(io)?;
                let previous = reserved.path().join("pagesplice");
                fs::rename(&path, &previous).map_err(io)?;
                let preserved = reserved.keep();
                backup = Some(preserved.join("pagesplice"));
            }
            if let Err(error) = fs::rename(staging.path(), &path) {
                if let Some(previous) = &backup {
                    let _ = fs::rename(previous, &path);
                }
                return Err(io(error));
            }
        }
    }
    Ok(
        json!({"schema_version":"1","ok":true,"operation":if remove {"agent.remove"} else {"agent.install"},"client":location.client.name(),"path":path,"dry_run":dry_run,"already_installed":already_installed,"backup":backup,"version":VERSION}),
    )
}
