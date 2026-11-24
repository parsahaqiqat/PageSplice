use base64::{Engine as _, engine::general_purpose::STANDARD};
use image::{DynamicImage, ImageFormat, Rgba, RgbaImage};
use pagesplice_pdf::{Request, Service, load_pdfium};
use pdfium_render::prelude::*;
use std::{fs, path::Path};

#[test]
fn dropped_images_are_atomic_independent_pages_with_history_clipboard_and_export() {
    let (pdfium, library) = load_pdfium(None).unwrap();
    let mut service = Service::new(&pdfium, library);
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tests/fixtures");
    let temp = tempfile::tempdir().unwrap();
    let original = fs::read(root.join("A.pdf")).unwrap();
    let id = service.open(&root.join("A.pdf"), None).unwrap();
    let image = DynamicImage::ImageRgba8(RgbaImage::from_fn(96, 64, |x, y| {
        Rgba(if x < 48 {
            [240, 40, 50, 255]
        } else if y < 32 {
            [40, 150, 240, 180]
        } else {
            [40, 220, 100, 255]
        })
    }));
    let formats = [
        ("picture.png", ImageFormat::Png),
        ("picture.jpg", ImageFormat::Jpeg),
        ("picture.webp", ImageFormat::WebP),
        ("picture.gif", ImageFormat::Gif),
        ("picture.bmp", ImageFormat::Bmp),
        ("picture.tiff", ImageFormat::Tiff),
    ];
    let mut paths = vec![];
    for (name, format) in formats {
        let path = temp.path().join(name);
        if format == ImageFormat::Jpeg {
            DynamicImage::ImageRgb8(image.to_rgb8())
                .save_with_format(&path, format)
                .unwrap();
        } else {
            image.save_with_format(&path, format).unwrap();
        }
        paths.push(path);
    }
    let before = service.view(id).unwrap();
    let bad = temp.path().join("bad.png");
    fs::write(&bad, b"corrupt").unwrap();
    assert!(
        service
            .dispatch(Request::InsertImagePages {
                document_id: id,
                paths: vec![paths[0].clone(), bad],
                at: 1
            })
            .is_err()
    );
    assert_eq!(service.view(id).unwrap(), before);
    assert!(
        service
            .dispatch(Request::InsertImagePages {
                document_id: id,
                paths: paths.clone(),
                at: 999
            })
            .is_err()
    );
    assert!(
        service
            .dispatch(Request::InsertImagePages {
                document_id: id,
                paths: vec![],
                at: 0
            })
            .is_err()
    );
    let report = service
        .dispatch(Request::InsertImagePages {
            document_id: id,
            paths: paths.clone(),
            at: 1,
        })
        .unwrap();
    assert_eq!(report["pages"].as_array().unwrap().len(), 9);
    assert_eq!(report["dirty"], true);
    let imported = service.workspace(id).unwrap().pages[1..7].to_vec();
    for page in &imported {
        assert!((page.width / page.height - 1.5).abs() < 0.001);
        assert!(page.images.is_empty()); // Image is actual page content, not a transient overlay.
        assert!(service.text(page).unwrap().is_empty());
        let rendered = service.render(page, 240).unwrap();
        let rendered = image::load_from_memory(
            &STANDARD
                .decode(rendered.split_once(',').unwrap().1)
                .unwrap(),
        )
        .unwrap()
        .into_rgba8();
        let left = rendered.get_pixel(50, 50);
        assert!(left[0] > 200 && left[1] < 80);
    }
    for path in paths {
        fs::remove_file(path).unwrap();
    }
    service.dispatch(Request::Undo { document_id: id }).unwrap();
    assert_eq!(service.workspace(id).unwrap().pages.len(), 3);
    service.dispatch(Request::Redo { document_id: id }).unwrap();
    assert_eq!(service.workspace(id).unwrap().pages.len(), 9);
    let output = temp.path().join("images-as-pages.pdf");
    service
        .dispatch(Request::Save {
            document_id: id,
            output: output.clone(),
            overwrite: false,
            acknowledge_signatures: false,
        })
        .unwrap();
    let saved = pdfium.load_pdf_from_file(&output, None).unwrap();
    assert_eq!(saved.pages().len(), 9);
    assert!(
        saved
            .pages()
            .get(0)
            .unwrap()
            .text()
            .unwrap()
            .all()
            .contains("A1")
    );
    assert!(
        saved
            .pages()
            .get(7)
            .unwrap()
            .text()
            .unwrap()
            .all()
            .contains("A2")
    );
    for i in 1..7 {
        assert_eq!(
            saved
                .pages()
                .get(i)
                .unwrap()
                .objects()
                .iter()
                .filter(|o| o.as_image_object().is_some())
                .count(),
            1
        );
    }
    assert_eq!(fs::read(root.join("A.pdf")).unwrap(), original);
    // Copy survives source document close, including generated page content.
    let other = service.open(&root.join("B.pdf"), None).unwrap();
    service
        .dispatch(Request::Copy {
            document_id: id,
            page_ids: vec![imported[0].id],
        })
        .unwrap();
    service
        .dispatch(Request::Close { document_id: id })
        .unwrap();
    service
        .dispatch(Request::Paste {
            document_id: other,
            at: 0,
        })
        .unwrap();
    service.dispatch(Request::ClearClipboard).unwrap();
    let pasted = temp.path().join("copied-image-page.pdf");
    service
        .dispatch(Request::Save {
            document_id: other,
            output: pasted,
            overwrite: false,
            acknowledge_signatures: false,
        })
        .unwrap();
    let restricted = service
        .open(&root.join("restricted.pdf"), Some("test-password"))
        .unwrap();
    let image_path = temp.path().join("fresh.png");
    image.save(&image_path).unwrap();
    assert_eq!(
        service
            .dispatch(Request::InsertImagePages {
                document_id: restricted,
                paths: vec![image_path],
                at: 0
            })
            .unwrap_err()
            .code,
        "PROTECTED_PDF"
    );
    service
        .dispatch(Request::Close { document_id: other })
        .unwrap();
    service
        .dispatch(Request::Close {
            document_id: restricted,
        })
        .unwrap();
    assert_eq!(
        service.dispatch(Request::Doctor).unwrap()["source_count"],
        0
    );
    assert_eq!(
        service.dispatch(Request::Doctor).unwrap()["image_asset_count"],
        0
    );
}
