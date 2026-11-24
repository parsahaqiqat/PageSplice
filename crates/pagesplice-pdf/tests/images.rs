use image::{DynamicImage, ImageFormat, Rgba, RgbaImage};
use pagesplice_core::ImageRect;
use pagesplice_pdf::{Request, Service, load_pdfium};
use pdfium_render::prelude::*;
use std::{fs, io::Cursor, path::Path};

#[test]
fn inserted_images_export_formats_geometry_history_and_permissions() {
    let (pdfium, library) = load_pdfium(None).unwrap();
    let mut service = Service::new(&pdfium, library);
    let temp = tempfile::tempdir().unwrap();
    let fixture = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tests/fixtures/A.pdf");
    let mut pixels = RgbaImage::new(128, 96);
    for (x, y, pixel) in pixels.enumerate_pixels_mut() {
        *pixel = Rgba(match (x < 64, y < 48) {
            (true, true) => [240, 40, 40, 255],
            (false, true) => [40, 210, 40, 255],
            (true, false) => [40, 40, 230, 255],
            _ => [240, 210, 40, 255],
        });
        if (56..72).contains(&x) && (40..56).contains(&y) {
            *pixel = Rgba([0, 0, 0, 0]);
        }
    }
    let png = DynamicImage::ImageRgba8(pixels);
    let image_path = temp.path().join("transparent.png");
    png.save(&image_path).unwrap();
    let id = service.open(&fixture, None).unwrap();
    let page_id = service.workspace(id).unwrap().pages[0].id;
    let report = service
        .dispatch(Request::AddImage {
            document_id: id,
            page_id,
            path: image_path.clone(),
        })
        .unwrap();
    assert_eq!(report["dirty"], true);
    let original = service.workspace(id).unwrap().pages[0].images[0].clone();
    let rect = ImageRect {
        x: 0.1,
        y: 0.3,
        width: 0.4,
        height: 0.25,
    };
    service
        .dispatch(Request::UpdateImage {
            document_id: id,
            page_id,
            image_id: original.id,
            rect,
        })
        .unwrap();
    service.dispatch(Request::Undo { document_id: id }).unwrap();
    assert_eq!(
        service.workspace(id).unwrap().pages[0].images[0].rect,
        original.rect
    );
    service.dispatch(Request::Redo { document_id: id }).unwrap();
    assert_eq!(service.workspace(id).unwrap().pages[0].images[0].rect, rect);
    for invalid in [
        ImageRect { x: -0.1, ..rect },
        ImageRect { width: 1., ..rect },
        ImageRect { height: 0., ..rect },
        ImageRect {
            x: f32::NAN,
            ..rect
        },
    ] {
        assert!(
            service
                .dispatch(Request::UpdateImage {
                    document_id: id,
                    page_id,
                    image_id: original.id,
                    rect: invalid
                })
                .is_err()
        );
        assert_eq!(service.workspace(id).unwrap().pages[0].images[0].rect, rect);
    }
    // Image data remains available after the input image is changed or removed.
    fs::remove_file(&image_path).unwrap();
    assert!(
        service
            .dispatch(Request::ImagePreview {
                asset_id: original.asset_id
            })
            .unwrap()["data_url"]
            .as_str()
            .unwrap()
            .starts_with("data:image/png;base64,")
    );
    let output = temp.path().join("image.pdf");
    service
        .export(&service.workspace(id).unwrap().pages, &output, false, false)
        .unwrap();
    let saved = pdfium.load_pdf_from_file(&output, None).unwrap();
    assert_eq!(
        saved
            .pages()
            .get(0)
            .unwrap()
            .objects()
            .iter()
            .filter(|object| object.as_image_object().is_some())
            .count(),
        1
    );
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
    let rendered = saved
        .pages()
        .get(0)
        .unwrap()
        .render_with_config(&PdfRenderConfig::new().set_target_width(612))
        .unwrap()
        .as_image()
        .unwrap()
        .into_rgba8();
    let sample = |x: f32, y: f32| {
        rendered
            .get_pixel(
                (x * rendered.width() as f32) as u32,
                (y * rendered.height() as f32) as u32,
            )
            .0
    };
    assert!(sample(0.15, 0.35)[0] > 220 && sample(0.15, 0.35)[1] < 70);
    assert!(sample(0.45, 0.35)[1] > 180 && sample(0.45, 0.35)[0] < 70);
    assert!(sample(0.15, 0.50)[2] > 200 && sample(0.15, 0.50)[0] < 70);
    let center = sample(0.3, 0.425);
    let base = pdfium.load_pdf_from_file(&fixture, None).unwrap();
    let base = base
        .pages()
        .get(0)
        .unwrap()
        .render_with_config(&PdfRenderConfig::new().set_target_width(612))
        .unwrap()
        .as_image()
        .unwrap()
        .into_rgba8();
    assert_eq!(
        center,
        base.get_pixel(
            (base.width() as f32 * 0.3) as u32,
            (base.height() as f32 * 0.425) as u32
        )
        .0,
        "PNG alpha must reveal the PDF beneath it"
    );
    service
        .dispatch(Request::Copy {
            document_id: id,
            page_ids: vec![page_id],
        })
        .unwrap();
    service
        .dispatch(Request::Close { document_id: id })
        .unwrap();
    let pasted = service.open(&fixture, None).unwrap();
    service
        .dispatch(Request::Paste {
            document_id: pasted,
            at: 0,
        })
        .unwrap();
    let copy = service.workspace(pasted).unwrap().pages[0].clone();
    assert_eq!(copy.images[0].asset_id, original.asset_id);
    service
        .dispatch(Request::RemoveImage {
            document_id: pasted,
            page_id: copy.id,
            image_id: original.id,
        })
        .unwrap();
    assert!(
        service.workspace(pasted).unwrap().pages[0]
            .images
            .is_empty()
    );
    service
        .dispatch(Request::Undo {
            document_id: pasted,
        })
        .unwrap();
    service
        .export(
            &service.workspace(pasted).unwrap().pages,
            &temp.path().join("copied.pdf"),
            false,
            false,
        )
        .unwrap();
    // Each raster decoder and the JPEG DCT embedding path must save and reopen.
    for (format, extension) in [
        (ImageFormat::Jpeg, "jpg"),
        (ImageFormat::WebP, "webp"),
        (ImageFormat::Gif, "gif"),
        (ImageFormat::Bmp, "bmp"),
        (ImageFormat::Tiff, "tiff"),
    ] {
        let image_path = temp.path().join(format!("image.{extension}"));
        let mut bytes = Cursor::new(vec![]);
        let input = if format == ImageFormat::Jpeg {
            DynamicImage::ImageRgb8(png.to_rgb8())
        } else {
            png.clone()
        };
        input.write_to(&mut bytes, format).unwrap();
        fs::write(&image_path, bytes.into_inner()).unwrap();
        let id = service.open(&fixture, None).unwrap();
        let page_id = service.workspace(id).unwrap().pages[0].id;
        service
            .dispatch(Request::AddImage {
                document_id: id,
                page_id,
                path: image_path,
            })
            .unwrap();
        let output = temp.path().join(format!("{extension}.pdf"));
        service
            .export(&service.workspace(id).unwrap().pages, &output, false, false)
            .unwrap();
        if format == ImageFormat::Jpeg {
            assert!(
                fs::read(&output)
                    .unwrap()
                    .windows(10)
                    .any(|word| word == b"/DCTDecode"),
                "JPEGs should remain compressed"
            );
        }
    }
    // Display-space placements must survive all page rotations and offset crops.
    {
        use image::ImageEncoder;
        let mut bytes = vec![];
        let mut encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut bytes, 95);
        // Little-endian TIFF EXIF directory: orientation 6 (90 degrees clockwise).
        encoder
            .set_exif_metadata(vec![
                73, 73, 42, 0, 8, 0, 0, 0, 1, 0, 18, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0,
            ])
            .unwrap();
        encoder
            .encode_image(&DynamicImage::ImageRgb8(png.to_rgb8()))
            .unwrap();
        let path = temp.path().join("camera.jpg");
        fs::write(&path, bytes).unwrap();
        let id = service.open(&fixture, None).unwrap();
        let page_id = service.workspace(id).unwrap().pages[0].id;
        service
            .dispatch(Request::AddImage {
                document_id: id,
                page_id,
                path,
            })
            .unwrap();
        let placed = service.workspace(id).unwrap().pages[0].images[0].clone();
        let ratio = placed.rect.height * service.workspace(id).unwrap().pages[0].height
            / (placed.rect.width * service.workspace(id).unwrap().pages[0].width);
        assert!(
            (ratio - 128. / 96.).abs() < 0.001,
            "EXIF dimensions must be oriented before placement"
        );
        service
            .dispatch(Request::UpdateImage {
                document_id: id,
                page_id,
                image_id: placed.id,
                rect,
            })
            .unwrap();
        let output = temp.path().join("camera.pdf");
        service
            .export(&service.workspace(id).unwrap().pages, &output, false, false)
            .unwrap();
        let saved = pdfium.load_pdf_from_file(&output, None).unwrap();
        let bitmap = saved
            .pages()
            .get(0)
            .unwrap()
            .render_with_config(&PdfRenderConfig::new().set_target_width(612))
            .unwrap()
            .as_image()
            .unwrap()
            .into_rgba8();
        let color = bitmap
            .get_pixel(
                (bitmap.width() as f32 * 0.15) as u32,
                (bitmap.height() as f32 * 0.35) as u32,
            )
            .0;
        assert!(
            color[2] > 190 && color[0] < 90,
            "Camera EXIF orientation must survive saving: {color:?}"
        );
    }
    for rotation in [
        PdfPageRenderRotation::None,
        PdfPageRenderRotation::Degrees90,
        PdfPageRenderRotation::Degrees180,
        PdfPageRenderRotation::Degrees270,
    ] {
        let mut source = pdfium.create_new_pdf().unwrap();
        let mut page = source
            .pages_mut()
            .create_page_at_end(PdfPagePaperSize::a4())
            .unwrap();
        page.boundaries_mut()
            .set_crop(PdfRect::new_from_values(40., 30., 760., 560.))
            .unwrap();
        page.set_rotation(rotation);
        drop(page);
        let source_path = temp.path().join(format!("rotation-{rotation:?}.pdf"));
        source.save_to_file(&source_path).unwrap();
        png.save(&image_path).unwrap();
        let id = service.open(&source_path, None).unwrap();
        let page_id = service.workspace(id).unwrap().pages[0].id;
        service
            .dispatch(Request::AddImage {
                document_id: id,
                page_id,
                path: image_path.clone(),
            })
            .unwrap();
        let image_id = service.workspace(id).unwrap().pages[0].images[0].id;
        service
            .dispatch(Request::UpdateImage {
                document_id: id,
                page_id,
                image_id,
                rect,
            })
            .unwrap();
        let output = temp.path().join(format!("placed-{rotation:?}.pdf"));
        service
            .export(&service.workspace(id).unwrap().pages, &output, false, false)
            .unwrap();
        let saved = pdfium.load_pdf_from_file(&output, None).unwrap();
        let bitmap = saved
            .pages()
            .get(0)
            .unwrap()
            .render_with_config(&PdfRenderConfig::new().set_target_width(600))
            .unwrap()
            .as_image()
            .unwrap()
            .into_rgba8();
        let color = bitmap
            .get_pixel(
                (bitmap.width() as f32 * 0.15) as u32,
                (bitmap.height() as f32 * 0.35) as u32,
            )
            .0;
        assert!(
            color[0] > 220 && color[1] < 70,
            "Image orientation/placement failed: {rotation:?} {color:?}"
        );
    }
    let bad = temp.path().join("bad.png");
    fs::write(&bad, b"not an image").unwrap();
    assert!(
        service
            .dispatch(Request::AddImage {
                document_id: pasted,
                page_id: copy.id,
                path: bad
            })
            .is_err()
    );
    let oversized = temp.path().join("too-large.png");
    fs::File::create(&oversized)
        .unwrap()
        .set_len(20 * 1024 * 1024 + 1)
        .unwrap();
    assert_eq!(
        service
            .dispatch(Request::AddImage {
                document_id: pasted,
                page_id: copy.id,
                path: oversized
            })
            .unwrap_err()
            .code,
        "SOURCE_BUDGET"
    );
    let restricted =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tests/fixtures/restricted.pdf");
    let id = service.open(&restricted, Some("test-password")).unwrap();
    let page_id = service.workspace(id).unwrap().pages[0].id;
    assert_eq!(service.view(id).unwrap()["can_add_images"], false);
    assert_eq!(
        service
            .dispatch(Request::AddImage {
                document_id: id,
                page_id,
                path: image_path
            })
            .unwrap_err()
            .code,
        "PROTECTED_PDF"
    );
    let ids = service.workspaces.keys().copied().collect::<Vec<_>>();
    for id in ids {
        service
            .dispatch(Request::Close { document_id: id })
            .unwrap();
    }
    assert_eq!(
        service.dispatch(Request::Doctor).unwrap()["image_asset_count"],
        1
    );
    service.dispatch(Request::ClearClipboard).unwrap();
    assert_eq!(
        service.dispatch(Request::Doctor).unwrap()["image_asset_bytes"],
        0
    );
}
