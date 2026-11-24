use base64::{Engine as _, engine::general_purpose::STANDARD};
use pagesplice_core::HighlightColor;
use pagesplice_pdf::{Request, Service, load_pdfium};
use pdfium_render::prelude::*;
use std::{fs, path::Path};

#[test]
fn ai_snapshot_preserves_current_pages_edits_and_permissions_without_saving() {
    let (pdfium, library) = load_pdfium(None).unwrap();
    let mut service = Service::new(&pdfium, library);
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tests/fixtures");
    let temp = tempfile::tempdir().unwrap();
    let input = temp.path().join("original.pdf");
    fs::copy(root.join("A.pdf"), &input).unwrap();
    let original = fs::read(&input).unwrap();
    let id = service.open(&input, None).unwrap();
    let first = service.workspace(id).unwrap().pages[0].id;
    let third = service.workspace(id).unwrap().pages[2].id;
    service
        .dispatch(Request::Move {
            document_id: id,
            page_ids: vec![third],
            at: 0,
        })
        .unwrap();
    let image = temp.path().join("image.png");
    image::RgbaImage::from_pixel(24, 24, image::Rgba([20, 120, 240, 180]))
        .save(&image)
        .unwrap();
    service
        .dispatch(Request::AddImage {
            document_id: id,
            page_id: first,
            path: image,
        })
        .unwrap();
    service
        .dispatch(Request::Highlight {
            document_id: id,
            page_id: first,
            start: 0,
            end: 4,
            color: HighlightColor::Pink,
        })
        .unwrap();
    let before = service.view(id).unwrap();
    let snapshot = service
        .dispatch(Request::AiSnapshot {
            document_id: id,
            page_ids: Some(vec![first, third]),
        })
        .unwrap();
    let bytes = STANDARD.decode(snapshot["data"].as_str().unwrap()).unwrap();
    let pdf = pdfium.load_pdf_from_byte_vec(bytes, None).unwrap();
    assert_eq!(pdf.pages().len(), 2);
    assert!(
        pdf.pages()
            .get(0)
            .unwrap()
            .text()
            .unwrap()
            .all()
            .contains("A3")
    );
    assert!(
        pdf.pages()
            .get(1)
            .unwrap()
            .text()
            .unwrap()
            .all()
            .contains("A1")
    );
    assert_eq!(snapshot["page_ids"][0], third.to_string());
    let edited = pdf.pages().get(1).unwrap();
    assert!(
        edited
            .annotations()
            .iter()
            .any(|a| a.annotation_type() == PdfPageAnnotationType::Highlight)
    );
    assert!(
        edited
            .objects()
            .iter()
            .any(|o| o.object_type() == PdfPageObjectType::Image)
    );
    assert_eq!(service.view(id).unwrap(), before); // Dirty/history state is unchanged.
    assert_eq!(fs::read(&input).unwrap(), original);
    assert!(
        service
            .dispatch(Request::AiSnapshot {
                document_id: id,
                page_ids: Some(vec![])
            })
            .is_err()
    );
    assert!(
        service
            .dispatch(Request::AiSnapshot {
                document_id: id,
                page_ids: Some(vec![uuid::Uuid::new_v4()])
            })
            .is_err()
    );
    let restricted = service
        .open(&root.join("restricted.pdf"), Some("test-password"))
        .unwrap();
    assert_eq!(
        service
            .dispatch(Request::AiSnapshot {
                document_id: restricted,
                page_ids: None
            })
            .unwrap_err()
            .code,
        "PROTECTED_PDF"
    );
    let unlocked = service
        .open(&root.join("protected-aes.pdf"), Some("test-password"))
        .unwrap();
    let snapshot = service
        .dispatch(Request::AiSnapshot {
            document_id: unlocked,
            page_ids: None,
        })
        .unwrap();
    assert_eq!(
        pdfium
            .load_pdf_from_byte_vec(
                STANDARD.decode(snapshot["data"].as_str().unwrap()).unwrap(),
                None
            )
            .unwrap()
            .pages()
            .len(),
        3
    );
    let large = service.open(&input, None).unwrap();
    let one = service.workspace(large).unwrap().pages[0].id;
    service
        .dispatch(Request::Copy {
            document_id: large,
            page_ids: vec![one],
        })
        .unwrap();
    for _ in 0..98 {
        service
            .dispatch(Request::Paste {
                document_id: large,
                at: 0,
            })
            .unwrap();
    }
    assert!(
        service
            .dispatch(Request::AiSnapshot {
                document_id: large,
                page_ids: None
            })
            .unwrap_err()
            .message
            .contains("100 pages")
    );
    assert!(
        service
            .dispatch(Request::AiSnapshot {
                document_id: large,
                page_ids: Some(vec![one])
            })
            .is_ok()
    );
    fs::write(&input, b"changed").unwrap();
    assert_eq!(
        service
            .dispatch(Request::AiSnapshot {
                document_id: id,
                page_ids: None
            })
            .unwrap_err()
            .code,
        "SOURCE_CHANGED"
    );
}
