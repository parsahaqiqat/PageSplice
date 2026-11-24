use pagesplice_core::{Error, Result};
use serde_json::{Value, json};
#[cfg(unix)]
use std::fs;
use std::{
    path::Path,
    process::{Command, Stdio},
};

pub fn open(input: &Path, app: Option<&Path>, dry_run: bool) -> Result<Value> {
    let input = input
        .canonicalize()
        .map_err(|e| Error::new("READ_ERROR", e.to_string(), 3))?;
    if !input.is_file()
        || !input
            .extension()
            .is_some_and(|ext| ext.eq_ignore_ascii_case("pdf"))
    {
        return Err(Error::argument("Choose an existing PDF file"));
    }
    let app = app
        .map(|path| {
            let path = path.canonicalize().map_err(|e| {
                Error::new(
                    "DESKTOP_UNAVAILABLE",
                    format!("Desktop app not found: {e}"),
                    6,
                )
            })?;
            let bundle = cfg!(target_os = "macos")
                && path.is_dir()
                && path
                    .extension()
                    .is_some_and(|ext| ext.eq_ignore_ascii_case("app"));
            if !bundle && !path.is_file() {
                return Err(Error::argument(
                    "--app must name a desktop executable or macOS .app bundle",
                ));
            }
            #[cfg(unix)]
            if !bundle {
                use std::os::unix::fs::PermissionsExt;
                if fs::metadata(&path)
                    .map_err(|e| Error::new("READ_ERROR", e.to_string(), 3))?
                    .permissions()
                    .mode()
                    & 0o111
                    == 0
                {
                    return Err(Error::argument("Desktop executable is not executable"));
                }
            }
            Ok(path)
        })
        .transpose()?;
    let desktop = app
        .as_ref()
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_else(|| {
            if cfg!(target_os = "macos") {
                "PageSplice"
            } else if cfg!(windows) {
                "pagesplice-desktop.exe"
            } else {
                "pagesplice-desktop"
            }
            .into()
        });
    if !dry_run {
        #[cfg(target_os = "macos")]
        let launched = if app.as_ref().is_none_or(|p| p.is_dir()) {
            Command::new("/usr/bin/open")
                .arg("-a")
                .arg(&desktop)
                .arg(&input)
                .output()
                .is_ok_and(|output| output.status.success())
        } else {
            Command::new(&desktop)
                .arg(&input)
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .is_ok()
        };
        #[cfg(not(target_os = "macos"))]
        let launched = Command::new(&desktop)
            .arg(&input)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .is_ok();
        if !launched {
            return Err(Error::new(
                "DESKTOP_UNAVAILABLE",
                "Could not open PageSplice. Install the desktop app or pass --app /absolute/path/to/the/app. CLI conversions work without the desktop app.",
                6,
            ));
        }
    }
    Ok(
        json!({"schema_version":"1","ok":true,"operation":"open","input":input,"desktop_app":desktop,"dry_run":dry_run}),
    )
}
