//! Reproducible local measurements on synthetic fixtures, not universal budgets.
use pagesplice_pdf::{Request, Service, load_pdfium};
use serde_json::json;
use std::{path::PathBuf, time::Instant};

fn main() {
    let input = PathBuf::from(std::env::args().nth(1).expect("PDF input path"));
    let output = PathBuf::from(std::env::args().nth(2).expect("Output directory"));
    let (pdfium, path) = load_pdfium(None).unwrap();
    let mut service = Service::new(&pdfium, path);
    let start = Instant::now();
    let id = service.open(&input, None).unwrap();
    let open_ms = start.elapsed().as_secs_f64() * 1000.;
    let page = service.workspace(id).unwrap().pages[0].clone();
    let start = Instant::now();
    service.render(&page, 320).unwrap();
    let preview_ms = start.elapsed().as_secs_f64() * 1000.;
    let start = Instant::now();
    service.render(&page, 1600).unwrap();
    let full_render_ms = start.elapsed().as_secs_f64() * 1000.;
    let start = Instant::now();
    for _ in 0..20 {
        service.render(&page, 1600).unwrap();
    }
    let cache_hit_ms = start.elapsed().as_secs_f64() * 1000. / 20.;
    let selected = service
        .workspace(id)
        .unwrap()
        .pages
        .iter()
        .skip(5)
        .take(3)
        .map(|p| p.id)
        .collect::<Vec<_>>();
    let start = Instant::now();
    for _ in 0..20 {
        service
            .dispatch(Request::Move {
                document_id: id,
                page_ids: selected.clone(),
                at: 0,
            })
            .unwrap();
        service.dispatch(Request::Undo { document_id: id }).unwrap();
    }
    let edit_ms = start.elapsed().as_secs_f64() * 1000. / 40.;
    let start = Instant::now();
    let conversion = service
        .markdown(
            &service.workspace(id).unwrap().pages,
            &output.join("benchmark.md"),
            false,
            true,
        )
        .unwrap();
    let markdown_ms = start.elapsed().as_secs_f64() * 1000.;
    let start = Instant::now();
    let export = service
        .export(
            &service.workspace(id).unwrap().pages,
            &output.join("benchmark.pdf"),
            false,
            false,
        )
        .unwrap();
    let verified_save_ms = start.elapsed().as_secs_f64() * 1000.;
    println!(
        "{}",
        json!({"platform":std::env::consts::OS,"architecture":std::env::consts::ARCH,"profile":if cfg!(debug_assertions){"debug"}else{"release"},"fixture":"synthetic English text and vector graphics; 1,000 pages, Letter/A4","page_count":service.workspace(id).unwrap().pages.len(),"open_ms":open_ms,"preview_320px_ms":preview_ms,"render_1600px_ms":full_render_ms,"cached_render_mean_ms":cache_hit_ms,"move_or_undo_mean_ms":edit_ms,"markdown_ms":markdown_ms,"markdown_converter":conversion["converter"],"verified_save_ms":verified_save_ms,"export_checks":export["verification"]})
    );
}
