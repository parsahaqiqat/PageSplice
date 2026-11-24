use serde::Deserialize;

#[derive(Deserialize)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub struct MenuState {
    pub ready: bool,
    pub document: bool,
    pub editable: bool,
    pub extractable: bool,
    pub selected: bool,
    pub clipboard: bool,
    pub undo: bool,
    pub redo: bool,
    pub previous: bool,
    pub next: bool,
    pub layout: String,
    pub thumbnails: bool,
    pub text: bool,
    pub view: String,
}

#[cfg(target_os = "macos")]
mod mac {
    use super::MenuState;
    use std::collections::HashMap;
    use tauri::{
        Manager, Wry,
        menu::{AboutMetadata, CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    };

    pub struct Controls {
        items: HashMap<String, MenuItem<Wry>>,
        checks: HashMap<String, CheckMenuItem<Wry>>,
    }

    pub fn install(app: &tauri::App) -> tauri::Result<()> {
        let mut controls = Controls {
            items: HashMap::new(),
            checks: HashMap::new(),
        };
        let mut item = |action: &str, title: &str, shortcut: Option<&str>| {
            let entry =
                MenuItem::with_id(app, format!("pagesplice:{action}"), title, false, shortcut)?;
            controls.items.insert(action.to_owned(), entry.clone());
            Ok::<_, tauri::Error>(entry)
        };
        let settings = item("settings", "Settings…", Some("CmdOrCtrl+,"))?;
        let quit = item("quit", "Quit PageSplice", Some("CmdOrCtrl+Q"))?;
        let application = Submenu::with_items(
            app,
            "PageSplice",
            true,
            &[
                &PredefinedMenuItem::about(
                    app,
                    Some("About PageSplice"),
                    Some(AboutMetadata {
                        name: Some("PageSplice".into()),
                        version: Some(app.package_info().version.to_string()),
                        icon: app.default_window_icon().cloned(),
                        ..Default::default()
                    }),
                )?,
                &PredefinedMenuItem::separator(app)?,
                &settings,
                &PredefinedMenuItem::separator(app)?,
                &PredefinedMenuItem::services(app, None)?,
                &PredefinedMenuItem::separator(app)?,
                &PredefinedMenuItem::hide(app, Some("Hide PageSplice"))?,
                &PredefinedMenuItem::hide_others(app, None)?,
                &PredefinedMenuItem::show_all(app, None)?,
                &PredefinedMenuItem::separator(app)?,
                &quit,
            ],
        )?;
        let convert = Submenu::with_items(
            app,
            "Convert",
            true,
            &[
                &item("to-md", "PDF to Markdown…", None)?,
                &item("from-md", "Markdown to PDF…", None)?,
            ],
        )?;
        let file = Submenu::with_items(
            app,
            "File",
            true,
            &[
                &item("open", "Open PDF…", Some("CmdOrCtrl+O"))?,
                &item("example", "Open Example", None)?,
                &PredefinedMenuItem::separator(app)?,
                &item("save", "Save as PDF…", Some("CmdOrCtrl+S"))?,
                &item(
                    "export-md",
                    "Export as Markdown…",
                    Some("CmdOrCtrl+Shift+E"),
                )?,
                &convert,
                &PredefinedMenuItem::separator(app)?,
                &item("close", "Close PDF", Some("CmdOrCtrl+W"))?,
            ],
        )?;
        // Keep the system Edit menu for text fields and the text inspector.
        // Page clipboard commands are explicit in Pages and use separate shortcuts.
        let edit = Submenu::with_items(
            app,
            "Edit",
            true,
            &[
                &PredefinedMenuItem::undo(app, None)?,
                &PredefinedMenuItem::redo(app, None)?,
                &PredefinedMenuItem::separator(app)?,
                &PredefinedMenuItem::cut(app, None)?,
                &PredefinedMenuItem::copy(app, None)?,
                &PredefinedMenuItem::paste(app, None)?,
                &PredefinedMenuItem::select_all(app, None)?,
                &PredefinedMenuItem::separator(app)?,
                &item("find", "Find in PDF…", Some("CmdOrCtrl+F"))?,
            ],
        )?;
        let pages = Submenu::with_items(
            app,
            "Pages",
            true,
            &[
                &item("undo-pages", "Undo Page Changes", Some("CmdOrCtrl+Alt+Z"))?,
                &item(
                    "redo-pages",
                    "Redo Page Changes",
                    Some("CmdOrCtrl+Alt+Shift+Z"),
                )?,
                &PredefinedMenuItem::separator(app)?,
                &item("copy-pages", "Copy Pages", Some("CmdOrCtrl+Shift+C"))?,
                &item("paste-pages", "Paste Pages", Some("CmdOrCtrl+Shift+V"))?,
                &item(
                    "select-pages",
                    "Select All Pages",
                    Some("CmdOrCtrl+Shift+A"),
                )?,
                &item("delete-pages", "Delete Pages", None)?,
                &PredefinedMenuItem::separator(app)?,
                &item("move", "Move Pages…", Some("CmdOrCtrl+Shift+M"))?,
                &item("move-first", "Move to Beginning", Some("CmdOrCtrl+Alt+Up"))?,
                &item("move-last", "Move to End", Some("CmdOrCtrl+Alt+Down"))?,
            ],
        )?;
        let mut check = |action: &str, title: &str, checked: bool, shortcut: Option<&str>| {
            let entry = CheckMenuItem::with_id(
                app,
                format!("pagesplice:{action}"),
                title,
                false,
                checked,
                shortcut,
            )?;
            controls.checks.insert(action.to_owned(), entry.clone());
            Ok::<_, tauri::Error>(entry)
        };
        let view = Submenu::with_items(
            app,
            "View",
            true,
            &[
                &check("view-workspace", "Workspace", true, None)?,
                &check(
                    "view-pages-only",
                    "Pages Only",
                    false,
                    Some("CmdOrCtrl+Shift+P"),
                )?,
                &PredefinedMenuItem::separator(app)?,
                &check(
                    "thumbnails",
                    "Show Thumbnails",
                    true,
                    Some("CmdOrCtrl+Alt+1"),
                )?,
                &check("text", "Show Page Text", false, Some("CmdOrCtrl+Alt+2"))?,
                &PredefinedMenuItem::separator(app)?,
                &check("layout-single", "One Page", false, None)?,
                &check(
                    "layout-single-continuous",
                    "One Page Continuous",
                    true,
                    None,
                )?,
                &check("layout-two", "Two Pages", false, None)?,
                &check("layout-two-continuous", "Two Pages Continuous", false, None)?,
                &PredefinedMenuItem::separator(app)?,
                &item("zoom-in", "Zoom In", Some("CmdOrCtrl+Plus"))?,
                &item("zoom-out", "Zoom Out", Some("CmdOrCtrl+-"))?,
                &item("actual-size", "Actual Size", Some("CmdOrCtrl+0"))?,
                &item("fit-page", "Fit Page", Some("CmdOrCtrl+9"))?,
                &item("fit-width", "Fit Width", None)?,
                &PredefinedMenuItem::separator(app)?,
                &PredefinedMenuItem::fullscreen(app, None)?,
            ],
        )?;
        let go = Submenu::with_items(
            app,
            "Go",
            true,
            &[
                &item("previous", "Previous Page", Some("CmdOrCtrl+Up"))?,
                &item("next", "Next Page", Some("CmdOrCtrl+Down"))?,
                &item("first", "First Page", None)?,
                &item("last", "Last Page", None)?,
            ],
        )?;
        let window = Submenu::with_items(
            app,
            "Window",
            true,
            &[
                &PredefinedMenuItem::minimize(app, None)?,
                &PredefinedMenuItem::maximize(app, None)?,
            ],
        )?;
        let help = Submenu::with_items(
            app,
            "Help",
            true,
            &[&item(
                "help",
                "Shortcuts and CLI",
                Some("CmdOrCtrl+Shift+/"),
            )?],
        )?;
        app.set_menu(Menu::with_items(
            app,
            &[
                &application,
                &file,
                &edit,
                &pages,
                &view,
                &go,
                &window,
                &help,
            ],
        )?)?;
        window.set_as_windows_menu_for_nsapp()?;
        help.set_as_help_menu_for_nsapp()?;
        app.manage(controls);
        Ok(())
    }

    pub fn sync(app: &tauri::AppHandle, state: MenuState) -> tauri::Result<()> {
        let controls = app.state::<Controls>();
        for (action, item) in &controls.items {
            let allowed = match action.as_str() {
                "open" | "example" | "to-md" | "from-md" | "settings" | "help" => true,
                "quit" => true,
                "save" | "close" | "select-pages" | "zoom-in" | "zoom-out" | "actual-size"
                | "fit-page" | "fit-width" => state.document,
                "export-md" | "find" => state.document && state.extractable,
                "copy-pages" => state.document && state.extractable && state.selected,
                "paste-pages" => state.document && state.editable && state.clipboard,
                "delete-pages" | "move" | "move-first" | "move-last" => {
                    state.document && state.editable && state.selected
                }
                "undo-pages" => state.document && state.undo,
                "redo-pages" => state.document && state.redo,
                "previous" | "first" => state.document && state.previous,
                "next" | "last" => state.document && state.next,
                _ => false,
            };
            item.set_enabled(state.ready && allowed)?;
        }
        for (action, item) in &controls.checks {
            item.set_enabled(
                state.ready && state.document && (action != "text" || state.extractable),
            )?;
            item.set_checked(match action.as_str() {
                "thumbnails" => state.thumbnails,
                "text" => state.text,
                "view-workspace" => state.view == "workspace",
                "view-pages-only" => state.view == "pages-only",
                _ => action
                    .strip_prefix("layout-")
                    .is_some_and(|value| value == state.layout),
            })?;
        }
        Ok(())
    }
}

#[cfg(target_os = "macos")]
pub use mac::install;

#[tauri::command]
pub fn sync_menu_state(app: tauri::AppHandle, state: MenuState) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    return mac::sync(&app, state).map_err(|error| error.to_string());
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (app, state);
        Ok(())
    }
}

// The frontend checks every open document for unsaved changes before invoking this.
#[tauri::command]
pub fn quit_app(app: tauri::AppHandle) {
    app.exit(0);
}
