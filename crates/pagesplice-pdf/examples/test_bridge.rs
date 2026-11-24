//! Test-only stdio harness for real-engine UI tests. Never bundled in the app.
use pagesplice_pdf::{Request, Service, load_pdfium};
use serde_json::json;
use std::io::{self, BufRead, Write};

fn main() {
    let (pdfium, path) = load_pdfium(None).expect("Stage PDFium before UI tests");
    let mut service = Service::new(&pdfium, path);
    for line in io::stdin().lock().lines() {
        let Ok(line) = line else { break };
        let response = match serde_json::from_str::<Request>(&line) {
            Ok(request) => match service.dispatch(request) {
                Ok(value) => json!({"ok":true,"value":value}),
                Err(error) => json!({"ok":false,"error":error}),
            },
            Err(error) => {
                json!({"ok":false,"error":{"code":"INVALID_REQUEST","message":error.to_string()}})
            }
        };
        println!("{response}");
        io::stdout().flush().unwrap();
    }
}
