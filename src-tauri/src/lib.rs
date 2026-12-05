//! The privileged side of the app.
//!
//! The frontend holds the logic, but none of the authority: it can only reach
//! the system through the six commands below, and both boundaries that matter
//! are enforced here rather than in the webview.
//!
//! - every path must resolve inside the user's home directory
//! - every command must be in `ALLOWED_COMMANDS`, or be one of the few
//!   absolute paths in `ALLOWED_ABSOLUTE`
//!
//! No shell is ever involved: arguments are passed as a vector, so quoting and
//! spaces cannot turn into execution.

use std::collections::HashMap;
use std::path::{Component, Path, PathBuf};
use std::time::Duration;

use serde::Serialize;
use tokio::process::Command;
use tokio::time::timeout;

/// Commands resolved through PATH. Deliberately short and fixed.
const ALLOWED_COMMANDS: &[&str] = &[
    "ssh",
    "ssh-add",
    "ssh-keygen",
    "git",
    "git-identity",
    "plutil",
    "op",
];

/// Absolute paths worth special-casing: Tower's bundled git is how we find out
/// what the GUI client resolves, and the CLI lives in ~/.local/bin.
const ALLOWED_ABSOLUTE: &[&str] = &[
    "/Applications/Tower.app/Contents/Resources/git/bin/git",
    "/Applications/1Password.app/Contents/MacOS/op-ssh-sign",
];

/// A GUI app does not inherit the shell's PATH, so Homebrew and ~/.local/bin
/// have to be added back or `op` and `git-identity` would simply not be found.
fn build_path() -> String {
    let home = home_dir_path();
    let mut dirs: Vec<String> = vec![
        "/opt/homebrew/bin".into(),
        "/usr/local/bin".into(),
        format!("{}/.local/bin", home.display()),
    ];
    if let Ok(existing) = std::env::var("PATH") {
        for part in existing.split(':') {
            if !part.is_empty() && !dirs.iter().any(|dir| dir == part) {
                dirs.push(part.to_string());
            }
        }
    }
    dirs.join(":")
}

fn home_dir_path() -> PathBuf {
    dirs::home_dir().expect("the home directory must be resolvable")
}

/// Normalises without touching the filesystem, then checks containment.
/// Lexical resolution is what we want: a symlink inside the home directory
/// pointing out of it is still a path the user themselves set up, while a
/// literal `../..` in a hand-edited manifest is what this guards against.
fn resolve_inside_home(input: &str) -> Result<PathBuf, String> {
    let home = home_dir_path();
    let raw = if let Some(rest) = input.strip_prefix("~/") {
        home.join(rest)
    } else if input == "~" {
        home.clone()
    } else {
        PathBuf::from(input)
    };

    if !raw.is_absolute() {
        return Err(format!("not an absolute path: {input}"));
    }

    let mut normalised = PathBuf::new();
    for component in raw.components() {
        match component {
            Component::ParentDir => {
                if !normalised.pop() {
                    return Err(format!("path escapes the filesystem root: {input}"));
                }
            }
            Component::CurDir => {}
            other => normalised.push(other.as_os_str()),
        }
    }

    if normalised != home && !normalised.starts_with(&home) {
        return Err(format!("path is outside the home directory: {input}"));
    }
    Ok(normalised)
}

fn check_command(command: &str) -> Result<(), String> {
    if ALLOWED_COMMANDS.contains(&command) || ALLOWED_ABSOLUTE.contains(&command) {
        return Ok(());
    }
    // An absolute path under ~/.local/bin is how the CLI is normally reached.
    let home = home_dir_path();
    let local_bin = home.join(".local/bin");
    if Path::new(command).starts_with(&local_bin) {
        return Ok(());
    }
    Err(format!("command not allowed: {command}"))
}

#[derive(Serialize)]
pub struct DirEntry {
    name: String,
    is_directory: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunResult {
    code: Option<i32>,
    stdout: String,
    stderr: String,
    timed_out: bool,
}

#[tauri::command]
fn home_dir() -> String {
    home_dir_path().to_string_lossy().into_owned()
}

#[tauri::command]
async fn read_text(path: String) -> Result<String, String> {
    let resolved = resolve_inside_home(&path)?;
    tokio::fs::read_to_string(&resolved)
        .await
        .map_err(|error| format!("{}: {error}", resolved.display()))
}

#[tauri::command]
async fn read_dir(path: String) -> Result<Vec<DirEntry>, String> {
    let resolved = resolve_inside_home(&path)?;
    let mut reader = tokio::fs::read_dir(&resolved)
        .await
        .map_err(|error| format!("{}: {error}", resolved.display()))?;

    let mut entries = Vec::new();
    while let Some(entry) = reader
        .next_entry()
        .await
        .map_err(|error| error.to_string())?
    {
        let is_directory = entry
            .file_type()
            .await
            .map(|kind| kind.is_dir())
            .unwrap_or(false);
        entries.push(DirEntry {
            name: entry.file_name().to_string_lossy().into_owned(),
            is_directory,
        });
    }
    Ok(entries)
}

#[tauri::command]
async fn path_exists(path: String) -> bool {
    match resolve_inside_home(&path) {
        Ok(resolved) => tokio::fs::metadata(&resolved).await.is_ok(),
        Err(_) => false,
    }
}

#[tauri::command]
async fn write_text(path: String, content: String, mode: Option<u32>) -> Result<(), String> {
    let resolved = resolve_inside_home(&path)?;
    if let Some(parent) = resolved.parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|error| format!("{}: {error}", parent.display()))?;
    }
    tokio::fs::write(&resolved, content)
        .await
        .map_err(|error| format!("{}: {error}", resolved.display()))?;

    if let Some(bits) = mode {
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            tokio::fs::set_permissions(&resolved, std::fs::Permissions::from_mode(bits))
                .await
                .map_err(|error| format!("{}: {error}", resolved.display()))?;
        }
    }
    Ok(())
}

/// Deletes a file. Directories are refused: nothing this app manages is one,
/// and a recursive delete is not a capability worth having.
#[tauri::command]
async fn remove_file(path: String) -> Result<(), String> {
    let resolved = resolve_inside_home(&path)?;
    let metadata = tokio::fs::metadata(&resolved)
        .await
        .map_err(|error| format!("{}: {error}", resolved.display()))?;
    if metadata.is_dir() {
        return Err(format!("refusing to delete a directory: {}", resolved.display()));
    }
    tokio::fs::remove_file(&resolved)
        .await
        .map_err(|error| format!("{}: {error}", resolved.display()))
}

#[tauri::command]
async fn run_command(
    command: String,
    args: Vec<String>,
    timeout_ms: Option<u64>,
    cwd: Option<String>,
    env: Option<HashMap<String, String>>,
) -> Result<RunResult, String> {
    check_command(&command)?;

    let mut builder = Command::new(&command);
    builder.args(&args).env("PATH", build_path());

    if let Some(dir) = cwd {
        builder.current_dir(resolve_inside_home(&dir)?);
    }
    for (key, value) in env.unwrap_or_default() {
        builder.env(key, value);
    }

    let limit = Duration::from_millis(timeout_ms.unwrap_or(10_000));
    match timeout(limit, builder.output()).await {
        Ok(Ok(output)) => Ok(RunResult {
            code: output.status.code(),
            stdout: String::from_utf8_lossy(&output.stdout).into_owned(),
            stderr: String::from_utf8_lossy(&output.stderr).into_owned(),
            timed_out: false,
        }),
        // A command that is missing or not executable is reported, not thrown:
        // callers decide what an absent `op` means.
        Ok(Err(error)) => Ok(RunResult {
            code: None,
            stdout: String::new(),
            stderr: error.to_string(),
            timed_out: false,
        }),
        Err(_) => Ok(RunResult {
            code: None,
            stdout: String::new(),
            stderr: String::new(),
            timed_out: true,
        }),
    }
}

#[cfg(test)]
mod tests {
    use super::{check_command, home_dir_path, resolve_inside_home};

    #[test]
    fn expands_tilde() {
        let home = home_dir_path();
        assert_eq!(resolve_inside_home("~").unwrap(), home);
        assert_eq!(resolve_inside_home("~/.ssh/config").unwrap(), home.join(".ssh/config"));
    }

    #[test]
    fn rejects_paths_outside_home() {
        for path in ["/etc/passwd", "/", "/Users", "/tmp/x"] {
            assert!(
                resolve_inside_home(path).is_err(),
                "{path} should have been rejected"
            );
        }
    }

    #[test]
    fn rejects_traversal_out_of_home() {
        // The interesting case: a path that starts inside the home directory
        // and climbs out of it, which is what a hand-edited manifest could
        // contain.
        let sneaky = format!("{}/../../etc/passwd", home_dir_path().display());
        assert!(resolve_inside_home(&sneaky).is_err());
        assert!(resolve_inside_home("~/../../etc/passwd").is_err());
    }

    #[test]
    fn allows_traversal_that_stays_inside() {
        let home = home_dir_path();
        assert_eq!(
            resolve_inside_home("~/dev/../.ssh/config").unwrap(),
            home.join(".ssh/config")
        );
    }

    #[test]
    fn rejects_relative_paths() {
        assert!(resolve_inside_home(".ssh/config").is_err());
        assert!(resolve_inside_home("../escape").is_err());
    }

    #[test]
    fn command_allowlist() {
        for command in ["ssh", "git", "op", "plutil"] {
            assert!(check_command(command).is_ok(), "{command} should be allowed");
        }
        for command in ["rm", "bash", "sh", "curl", "/bin/rm", "/usr/bin/env"] {
            assert!(check_command(command).is_err(), "{command} should be refused");
        }
    }

    #[test]
    fn allows_tower_git_and_local_bin() {
        assert!(check_command("/Applications/Tower.app/Contents/Resources/git/bin/git").is_ok());
        let cli = format!("{}/.local/bin/git-identity", home_dir_path().display());
        assert!(check_command(&cli).is_ok());
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    use tauri::Manager;

    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            home_dir,
            read_text,
            read_dir,
            path_exists,
            write_text,
            remove_file,
            run_command
        ])
        // One window, and closing it is how you are done with the app. macOS
        // keeps a process alive after its last window goes — right for a
        // document app, and only a puzzling "running in background" in the
        // Dock for a tool like this one.
        .on_window_event(|window, event| {
            if matches!(event, tauri::WindowEvent::CloseRequested { .. }) {
                window.app_handle().exit(0);
            }
        })
        .run(tauri::tauri_build_context!())
        .expect("error while running the application");
}
