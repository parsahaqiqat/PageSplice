#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod ai;
mod default_reader;
mod native_menu;
mod native_pinch;
use pagesplice_pdf::{Request, Worker};
use serde_json::Value;
use std::sync::Mutex;
#[cfg(target_os = "macos")]
use tauri::Emitter;
use tauri::Manager;

struct PendingOpen(Mutex<Vec<String>>);

#[tauri::command]
fn pending_open_paths(pending: tauri::State<'_, PendingOpen>) -> Vec<String> {
    std::mem::take(&mut *pending.0.lock().expect("file-open queue"))
}

#[tauri::command]
async fn pdf_request(worker: tauri::State<'_, Worker>, request: Request) -> Result<Value, Value> {
    if matches!(
        request,
        Request::AiSnapshot { .. } | Request::AiReadSnapshot { .. }
    ) {
        return Err(
            serde_json::json!({"code":"PRIVATE_REQUEST","message":"Use Ask PDF to share a document"}),
        );
    }
    let worker = worker.inner().clone();
    tauri::async_runtime::spawn_blocking(move || worker.request(request))
        .await
        .map_err(|_| serde_json::json!({"code":"ENGINE_STOPPED","message":"The native PDF worker stopped"}))?
        .map_err(|error| serde_json::to_value(error).expect("serializable error"))
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(ai::AiService::new())
        .manage(native_pinch::PinchRegion::default())
        .manage(PendingOpen(Mutex::new(
            std::env::args()
                .skip(1)
                .filter(|p| p.to_ascii_lowercase().ends_with(".pdf"))
                .collect(),
        )))
        .setup(|app| {
            let resources = app.path().resource_dir().ok();
            let worker = Worker::spawn(resources)?;
            app.manage(worker);
            app.state::<ai::AiService>()
                .connections
                .initialize(app.path().app_config_dir()?.join("ai-endpoints.json"));
            #[cfg(target_os = "macos")]
            native_menu::install(app)?;
            #[cfg(target_os = "macos")]
            native_pinch::install(app)?;
            Ok(())
        })
        .on_menu_event(|app, event| {
            #[cfg(target_os = "macos")]
            if let Some(action) = event.id().as_ref().strip_prefix("pagesplice:") {
                let _ = app.emit("menu-action", action);
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (app, event);
        })
        .invoke_handler(tauri::generate_handler![
            pdf_request,
            ai::ai_key_status,
            ai::ai_connection,
            ai::ai_set_connection,
            ai::ai_provider_account,
            ai::ai_set_key,
            ai::ai_models,
            ai::ai_chat,
            ai::ai_cancel,
            pending_open_paths,
            native_menu::sync_menu_state,
            native_menu::quit_app,
            native_pinch::sync_pinch_region,
            default_reader::default_pdf_reader
        ])
        .build(tauri::generate_context!())
        .expect("PageSplice desktop could not start")
        .run(|app, event| {
            #[cfg(target_os = "macos")]
            if matches!(&event, tauri::RunEvent::Exit) {
                native_pinch::uninstall();
            }
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = event {
                let pending = app.state::<PendingOpen>();
                pending.0.lock().expect("file-open queue").extend(
                    urls.into_iter()
                        .filter_map(|url| url.to_file_path().ok())
                        .filter(|path| {
                            path.extension()
                                .is_some_and(|ext| ext.eq_ignore_ascii_case("pdf"))
                        })
                        .map(|path| path.to_string_lossy().into_owned()),
                );
                let _ = app.emit("pdf-open-available", ());
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (app, event);
        });
}
