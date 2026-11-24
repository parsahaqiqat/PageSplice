use serde_json::Value;
use std::{fs, path::Path, process::Command};

fn run(args: &[&str], expected: i32) -> Value {
    let result = Command::new(env!("CARGO_BIN_EXE_pagesplice"))
        .args(args)
        .arg("--json")
        .env("PAGESPLICE_PDFIUM_PATH", "/missing/engine")
        .output()
        .unwrap();
    assert_eq!(
        result.status.code(),
        Some(expected),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
    serde_json::from_slice(&result.stdout).unwrap()
}

#[test]
fn managed_skill_install_preview_update_backup_and_removal() {
    let temp = tempfile::tempdir().unwrap();
    let project = temp.path().to_str().unwrap();
    let args = ["agent", "install", "codex", "--project", project];
    let mut preview = args.to_vec();
    preview.push("--dry-run");
    let path = temp.path().join(".agents/skills/pagesplice");
    assert_eq!(run(&preview, 0)["dry_run"], true);
    assert!(!path.exists());
    let installed = run(&args, 0);
    assert_eq!(
        Path::new(installed["path"].as_str().unwrap())
            .canonicalize()
            .unwrap(),
        path.canonicalize().unwrap()
    );
    for file in [
        "SKILL.md",
        "references/cli.md",
        "references/mcp.md",
        "agents/openai.yaml",
    ] {
        assert!(path.join(file).is_file());
    }
    assert_eq!(run(&args, 0)["already_installed"], true);
    fs::write(path.join("SKILL.md"), "my local changes").unwrap();
    assert_eq!(run(&args, 5)["error"]["code"], "SKILL_MODIFIED");
    let remove = ["agent", "remove", "codex", "--project", project];
    assert_eq!(run(&remove, 5)["error"]["code"], "SKILL_MODIFIED");
    assert_eq!(
        fs::read_to_string(path.join("SKILL.md")).unwrap(),
        "my local changes"
    );
    let mut replace = args.to_vec();
    replace.push("--overwrite");
    let updated = run(&replace, 0);
    let backup = Path::new(updated["backup"].as_str().unwrap());
    assert_eq!(
        fs::read_to_string(backup.join("SKILL.md")).unwrap(),
        "my local changes"
    );
    assert!(
        fs::read_to_string(path.join("SKILL.md"))
            .unwrap()
            .contains("# PageSplice")
    );
    fs::write(path.join("my-notes.md"), "keep this extra file").unwrap();
    assert_eq!(run(&remove, 5)["error"]["code"], "SKILL_MODIFIED");
    assert!(path.join("my-notes.md").exists());
    fs::remove_file(path.join("my-notes.md")).unwrap();
    let mut preview = remove.to_vec();
    preview.push("--dry-run");
    run(&preview, 0);
    assert!(path.exists());
    run(&remove, 0);
    assert!(!path.exists());
    assert!(backup.join("SKILL.md").exists());
    assert_eq!(run(&remove, 3)["error"]["code"], "SKILL_NOT_INSTALLED");
}

#[test]
fn skill_conflicts_symlinks_and_host_locations_are_respected() {
    let temp = tempfile::tempdir().unwrap();
    let parent = temp.path().join("custom skills");
    fs::create_dir_all(parent.join("pagesplice")).unwrap();
    fs::write(parent.join("pagesplice/SKILL.md"), "another skill").unwrap();
    let args = [
        "agent",
        "install",
        "codex",
        "--skills-dir",
        parent.to_str().unwrap(),
        "--overwrite",
    ];
    assert_eq!(run(&args, 5)["error"]["code"], "SKILL_CONFLICT");
    assert_eq!(
        fs::read_to_string(parent.join("pagesplice/SKILL.md")).unwrap(),
        "another skill"
    );
    let project = temp.path().to_str().unwrap();
    run(
        &["agent", "install", "claude-code", "--project", project],
        0,
    );
    assert!(
        temp.path()
            .join(".claude/skills/pagesplice/SKILL.md")
            .is_file()
    );
    run(&["agent", "install", "chatgpt", "--project", project], 0);
    assert!(
        temp.path()
            .join(".agents/skills/pagesplice/SKILL.md")
            .is_file()
    );
    assert_eq!(
        run(&["agent", "install", "claude", "--project", project], 2)["error"]["code"],
        "INVALID_ARGUMENT"
    );
    #[cfg(unix)]
    {
        let linked = temp.path().join("linked");
        fs::create_dir(&linked).unwrap();
        std::os::unix::fs::symlink(&parent, linked.join("pagesplice")).unwrap();
        assert_eq!(
            run(
                &[
                    "agent",
                    "install",
                    "codex",
                    "--skills-dir",
                    linked.to_str().unwrap()
                ],
                5
            )["error"]["code"],
            "SKILL_CONFLICT"
        );
    }
}

#[test]
fn client_configs_have_absolute_paths_and_do_not_write_settings() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path().join("document space");
    fs::create_dir(&root).unwrap();
    let root = root.to_str().unwrap();
    for client in ["claude", "claude-code"] {
        let result = run(&["agent", "config", client, "--allow-root", root], 0);
        assert_eq!(result["written"], false);
        let config: Value = serde_json::from_str(result["config"].as_str().unwrap()).unwrap();
        let entry = &config["mcpServers"]["pagesplice"];
        assert!(Path::new(entry["command"].as_str().unwrap()).is_absolute());
        assert_eq!(
            Path::new(entry["args"][3].as_str().unwrap()),
            Path::new(root).canonicalize().unwrap()
        );
    }
    let config = run(&["agent", "config", "codex", "--allow-root", root], 0);
    assert_eq!(config["format"], "toml");
    assert!(
        config["config"]
            .as_str()
            .unwrap()
            .contains("[mcp_servers.pagesplice]")
    );
    assert_eq!(fs::read_dir(temp.path()).unwrap().count(), 1);
}

#[test]
fn open_dry_run_never_launches_and_rejects_non_pdf_inputs() {
    let temp = tempfile::tempdir().unwrap();
    let input = temp.path().join("my report.PDF");
    fs::write(&input, b"%PDF-1.7").unwrap();
    assert_eq!(
        run(&["open", input.to_str().unwrap(), "--dry-run"], 0)["dry_run"],
        true
    );
    let text = temp.path().join("notes.md");
    fs::write(&text, "notes").unwrap();
    assert_eq!(
        run(&["open", text.to_str().unwrap(), "--dry-run"], 2)["error"]["code"],
        "INVALID_ARGUMENT"
    );
    let folder = temp.path().join("directory.pdf");
    fs::create_dir(&folder).unwrap();
    assert_eq!(
        run(&["open", folder.to_str().unwrap(), "--dry-run"], 2)["error"]["code"],
        "INVALID_ARGUMENT"
    );
    assert_eq!(
        run(
            &[
                "open",
                input.to_str().unwrap(),
                "--app",
                temp.path().join("missing.app").to_str().unwrap(),
                "--dry-run"
            ],
            6
        )["error"]["code"],
        "DESKTOP_UNAVAILABLE"
    );
}

#[cfg(unix)]
#[test]
fn open_passes_a_literal_pdf_path_to_an_explicit_desktop() {
    use std::{
        os::unix::fs::PermissionsExt,
        thread,
        time::{Duration, Instant},
    };
    let temp = tempfile::tempdir().unwrap();
    let input = temp.path().join("report $(do not run).pdf");
    fs::write(&input, b"%PDF-1.7").unwrap();
    let app = temp.path().join("desktop launcher");
    let log = temp.path().join("arguments");
    fs::write(
        &app,
        "#!/bin/sh\nprintf '%s\\n' \"$@\" > \"$PAGESPLICE_TEST_LAUNCH_LOG\"\n",
    )
    .unwrap();
    fs::set_permissions(&app, fs::Permissions::from_mode(0o755)).unwrap();
    let args = [
        "open",
        input.to_str().unwrap(),
        "--app",
        app.to_str().unwrap(),
        "--json",
    ];
    let result = Command::new(env!("CARGO_BIN_EXE_pagesplice"))
        .args(args)
        .arg("--dry-run")
        .env("PAGESPLICE_TEST_LAUNCH_LOG", &log)
        .output()
        .unwrap();
    assert!(result.status.success());
    assert!(!log.exists());
    let result = Command::new(env!("CARGO_BIN_EXE_pagesplice"))
        .args(args)
        .env("PAGESPLICE_TEST_LAUNCH_LOG", &log)
        .output()
        .unwrap();
    assert!(result.status.success());
    let value: Value = serde_json::from_slice(&result.stdout).unwrap();
    assert_eq!(value["dry_run"], false);
    let deadline = Instant::now() + Duration::from_secs(10);
    while !log.exists() && Instant::now() < deadline {
        thread::sleep(Duration::from_millis(10));
    }
    assert!(
        log.exists(),
        "desktop launcher did not write its argument log"
    );
    assert_eq!(
        fs::read_to_string(log).unwrap().trim(),
        input.canonicalize().unwrap().to_str().unwrap()
    );
}
