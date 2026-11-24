use serde_json::Value;

pub fn human(value: &Value) {
    let text = |key| value[key].as_str().unwrap_or("");
    let dry = value["dry_run"] == true;
    match text("operation") {
        "agent.config" => {
            print!("{}", text("config"));
            return;
        }
        "agent.install" => {
            println!(
                "{} PageSplice skill for {}\n  {}",
                if dry {
                    "Would install"
                } else if value["already_installed"] == true {
                    "Already installed"
                } else {
                    "Installed"
                },
                text("client"),
                text("path")
            );
            if let Some(backup) = value["backup"].as_str() {
                println!("Previous skill preserved:\n  {backup}");
            }
            println!("Open a new agent session to load the skill.");
        }
        "agent.remove" => println!(
            "{} PageSplice skill\n  {}",
            if dry { "Would remove" } else { "Removed" },
            text("path")
        ),
        "open" => println!(
            "{} PDF in {}\n  {}",
            if dry { "Would open" } else { "Opened" },
            text("desktop_app"),
            text("input")
        ),
        "info" => {
            println!("{}\n{} pages", text("input"), value["page_count"]);
            println!(
                "Encrypted: {} · Signed: {} · Text extraction: {}",
                value["encrypted"], value["signed"], value["can_extract_text"]
            );
        }
        _ if value.get("pdfium_path").is_some() => {
            println!(
                "PageSplice {} · {} {}\nPDFium {}\n  {}",
                text("version"),
                text("platform"),
                text("architecture"),
                text("pdfium_version"),
                text("pdfium_path")
            );
            println!("Ready: PDF to Markdown · Markdown to PDF · page tools · MCP");
        }
        _ => {
            println!(
                "{} {}\n  {}",
                if dry { "Ready to write" } else { "Saved" },
                if text("operation") == "to-md" {
                    "Markdown"
                } else {
                    "PDF"
                },
                text("output")
            );
            let pages = value
                .get("output_page_count")
                .or_else(|| value.get("page_count"));
            if let Some(pages) = pages {
                print!("{pages} pages");
            }
            if let Some(engine) = value.get("converter").or_else(|| value.get("engine")) {
                print!(" · {}", engine.as_str().unwrap_or(""));
            }
            if let Some(ms) = value.get("duration_ms") {
                print!(" · {ms} ms");
            }
            println!();
        }
    }
    if let Some(warnings) = value["warnings"].as_array() {
        for warning in warnings {
            println!("Note: {}", warning.as_str().unwrap_or("See JSON report"));
        }
    }
    if let Some(warning) = value["durability_warning"].as_str() {
        println!("Note: {warning}");
    }
}
