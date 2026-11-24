use serde_json::{Value, json};

/// Only explicit user clicks pass `change=true`. Checking preferences is read-only.
#[tauri::command]
pub async fn default_pdf_reader(app: tauri::AppHandle, change: bool) -> Result<Value, String> {
    #[cfg(target_os = "macos")]
    {
        let (sender, receiver) = tokio::sync::oneshot::channel();
        app.run_on_main_thread(move || macos::request(change, sender))
            .map_err(|error| error.to_string())?;
        receiver
            .await
            .map_err(|_| "The default-reader request stopped.".to_string())?
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (app, change);
        Ok(
            json!({ "supported": false, "is_default": false, "message": "Choose PageSplice for .pdf files in your system’s Default Apps settings." }),
        )
    }
}

#[cfg(target_os = "macos")]
mod macos {
    use super::*;
    use block2::RcBlock;
    use objc2_app_kit::NSWorkspace;
    use objc2_foundation::{NSBundle, NSError, ns_string};
    use objc2_uniform_type_identifiers::UTType;
    use std::sync::Mutex;
    use tokio::sync::oneshot::Sender;

    fn status() -> Value {
        let app = NSBundle::mainBundle().bundleURL();
        let pdf = UTType::typeWithIdentifier(ns_string!("com.adobe.pdf")).expect("system PDF type");
        let workspace = NSWorkspace::sharedWorkspace();
        let is_default = workspace
            .URLForApplicationToOpenContentType(&pdf)
            .is_some_and(|url| url == app);
        let bundled = app
            .path()
            .is_some_and(|path| path.to_string().ends_with(".app"));
        json!({
            "supported": bundled,
            "is_default": is_default,
            "message": if is_default { "PageSplice opens PDFs by default." }
                else if bundled { "Open PDFs with PageSplice." }
                else { "Open the installed PageSplice app to change this." }
        })
    }

    pub fn request(change: bool, sender: Sender<Result<Value, String>>) {
        let current = status();
        if !change || current["is_default"] == true || current["supported"] != true {
            let _ = sender.send(Ok(current));
            return;
        }
        let pdf = UTType::typeWithIdentifier(ns_string!("com.adobe.pdf")).expect("system PDF type");
        let app = NSBundle::mainBundle().bundleURL();
        // AppKit owns a copied completion block until the system consent flow ends.
        // The channel has one sender even if an OS callback were delivered twice.
        let sender = Mutex::new(Some(sender));
        let completion = RcBlock::new(move |error: *mut NSError| {
            let result = if error.is_null() {
                let result = status();
                if result["is_default"] == true {
                    Ok(result)
                } else {
                    Err("The default PDF reader was not changed.".to_string())
                }
            } else {
                // SAFETY: AppKit supplies a live, nullable NSError for the callback duration.
                Err(unsafe { &*error }.localizedDescription().to_string())
            };
            if let Some(sender) = sender.lock().expect("default reader completion").take() {
                let _ = sender.send(result);
            }
        });
        NSWorkspace::sharedWorkspace()
            .setDefaultApplicationAtURL_toOpenContentType_completionHandler(
                &app,
                &pdf,
                Some(&completion),
            );
    }
}
