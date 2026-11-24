//! Forward native macOS magnify events to PDF zoom without scaling the app UI.
use serde::Deserialize;
use std::sync::{Arc, Mutex};

#[derive(Clone, Copy, Deserialize)]
pub struct Region {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}
impl Region {
    fn valid(self) -> bool {
        [self.x, self.y, self.width, self.height]
            .into_iter()
            .all(f64::is_finite)
            && self.width > 0.
            && self.height > 0.
    }
    #[cfg(any(target_os = "macos", test))]
    fn contains(self, x: f64, y: f64) -> bool {
        x >= self.x && y >= self.y && x <= self.x + self.width && y <= self.y + self.height
    }
}
#[derive(Default)]
pub struct PinchRegion(pub Arc<Mutex<Option<Region>>>);

#[tauri::command]
pub fn sync_pinch_region(
    state: tauri::State<'_, PinchRegion>,
    region: Option<Region>,
) -> Result<(), String> {
    if region.is_some_and(|region| !region.valid()) {
        return Err("Invalid PDF gesture region".into());
    }
    *state
        .0
        .lock()
        .map_err(|_| "PDF gesture region unavailable")? = region;
    Ok(())
}

#[cfg(target_os = "macos")]
mod mac {
    use super::*;
    use block2::RcBlock;
    use objc2::{rc::Retained, runtime::AnyObject};
    use objc2_app_kit::{NSEvent, NSEventMask, NSEventPhase, NSView};
    use std::{
        cell::{Cell, RefCell},
        ptr::NonNull,
    };
    use tauri::{Emitter, Manager};

    thread_local! { static MONITOR: RefCell<Option<Retained<AnyObject>>> = const { RefCell::new(None) }; }

    pub fn install(app: &tauri::App) -> tauri::Result<()> {
        let window = app
            .get_webview_window("main")
            .expect("configured main webview");
        let target = window.clone();
        let region = app.state::<PinchRegion>().0.clone();
        window.with_webview(move |webview| {
            // SAFETY: Tauri exposes a live WKWebView (an NSView subclass) here,
            // on the main thread. Retaining it bounds the monitor's view lifetime.
            let Some(view) = (unsafe { Retained::<NSView>::retain(webview.inner().cast()) }) else { return; };
            let active = Cell::new(false);
            let callback = RcBlock::new(move |pointer: NonNull<NSEvent>| -> *mut NSEvent {
                // SAFETY: AppKit supplies a live event for the callback duration.
                let event = unsafe { pointer.as_ref() };
                let Some(window) = view.window() else { return pointer.as_ptr(); };
                if event.windowNumber() != window.windowNumber() { return pointer.as_ptr(); }
                let Some(region) = region.lock().ok().and_then(|region| *region) else { active.set(false); return pointer.as_ptr(); };
                let point = view.convertPoint_fromView(event.locationInWindow(), None);
                let bounds = view.bounds();
                let x = point.x - bounds.origin.x;
                let y = if view.isFlipped() { point.y - bounds.origin.y } else { bounds.origin.y + bounds.size.height - point.y };
                if !active.get() && !region.contains(x, y) { return pointer.as_ptr(); }
                let phase = event.phase();
                let phase = if phase.contains(NSEventPhase::Cancelled) { "cancelled" }
                    else if phase.contains(NSEventPhase::Ended) { "ended" }
                    else if phase.contains(NSEventPhase::Began) { "began" } else { "changed" };
                active.set(!matches!(phase, "ended" | "cancelled"));
                let _ = target.emit("native-pinch", serde_json::json!({"delta":event.magnification(),"clientX":x,"clientY":y,"phase":phase}));
                // Consume only PDF magnify gestures, preventing a duplicate DOM
                // gesture or WKWebView whole-interface magnification.
                std::ptr::null_mut()
            });
            // SAFETY: the callback returns either AppKit's live event or null.
            // AppKit copies the block; the token is removed on application exit.
            let token = unsafe { NSEvent::addLocalMonitorForEventsMatchingMask_handler(NSEventMask::Magnify, &callback) };
            MONITOR.with(|monitor| *monitor.borrow_mut() = token);
        })
    }

    pub fn uninstall() {
        MONITOR.with(|monitor| {
            if let Some(token) = monitor.borrow_mut().take() {
                // SAFETY: this token came from the matching AppKit monitor API.
                unsafe { NSEvent::removeMonitor(&token) };
            }
        });
    }
}
#[cfg(target_os = "macos")]
pub use mac::{install, uninstall};

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_finite_pdf_bounds_accept_gestures() {
        let region = Region {
            x: 190.,
            y: 120.,
            width: 900.,
            height: 700.,
        };
        assert!(region.valid());
        assert!(region.contains(500., 400.));
        assert!(!region.contains(100., 400.));
        assert!(!region.contains(500., 80.));
        assert!(
            !Region {
                width: f64::NAN,
                ..region
            }
            .valid()
        );
        assert!(
            !Region {
                height: 0.,
                ..region
            }
            .valid()
        );
    }
}
