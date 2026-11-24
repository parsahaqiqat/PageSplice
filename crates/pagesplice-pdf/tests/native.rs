use pagesplice_pdf::{Request, Service, load_pdfium};
use std::{fs, path::Path};

#[test]
fn native_cross_document_edit_export_and_safety_contract() {
    // One PDFium owner in this process. Tests must never initialize competing
    // native runtimes concurrently.
    let (pdfium, library) = load_pdfium(None).expect("Stage PDFium before native tests");
    let mut service = Service::new(&pdfium, library);
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tests/fixtures");
    let original_a = fs::read(root.join("A.pdf")).unwrap();
    let original_b = fs::read(root.join("B.pdf")).unwrap();
    let a = service.open(&root.join("A.pdf"), None).unwrap();
    let b = service.open(&root.join("B.pdf"), None).unwrap();
    let a_pages = service.workspace(a).unwrap().pages.clone();
    service
        .dispatch(Request::Copy {
            document_id: a,
            page_ids: vec![a_pages[2].id, a_pages[0].id],
        })
        .unwrap();
    service
        .dispatch(Request::Paste {
            document_id: b,
            at: 1,
        })
        .unwrap();
    service.dispatch(Request::Close { document_id: a }).unwrap();
    let plan = service.workspace(b).unwrap().pages.clone();
    assert_eq!(plan.len(), 4);
    assert!(service.text(&plan[1]).unwrap().starts_with("PAGE / SPLICE"));
    assert!(service.text(&plan[1]).unwrap().contains("A1"));
    assert!(service.text(&plan[2]).unwrap().contains("A3"));
    service
        .dispatch(Request::Move {
            document_id: b,
            page_ids: vec![plan[2].id],
            at: 0,
        })
        .unwrap();
    service
        .dispatch(Request::Delete {
            document_id: b,
            page_ids: vec![plan[0].id],
        })
        .unwrap();
    service.dispatch(Request::Undo { document_id: b }).unwrap();
    assert_eq!(service.workspace(b).unwrap().pages.len(), 4);
    service.dispatch(Request::Redo { document_id: b }).unwrap();
    let temp = tempfile::tempdir().unwrap();
    let output = temp.path().join("edited.pdf");
    let report = service
        .export(&service.workspace(b).unwrap().pages, &output, false, false)
        .unwrap();
    assert_eq!(report["output_page_count"], 3);
    let reopened = service.open(&output, None).unwrap();
    let texts = service
        .workspace(reopened)
        .unwrap()
        .pages
        .iter()
        .map(|p| service.text(p).unwrap())
        .collect::<Vec<_>>();
    assert!(texts[0].contains("A3"));
    assert!(texts[1].contains("A1"));
    assert!(texts[2].contains("B2"));
    let preserved = fs::read(&output).unwrap();
    assert_eq!(
        service
            .export(&service.workspace(b).unwrap().pages, &output, false, false)
            .unwrap_err()
            .code,
        "OUTPUT_EXISTS"
    );
    assert_eq!(fs::read(&output).unwrap(), preserved);
    assert_eq!(fs::read(root.join("A.pdf")).unwrap(), original_a);
    assert_eq!(fs::read(root.join("B.pdf")).unwrap(), original_b);
    // Highlight annotations participate in the same undo/copy/save lifecycle.
    let notes = service.open(&root.join("A.pdf"), None).unwrap();
    let note_page = service.workspace(notes).unwrap().pages[0].id;
    let search = service
        .dispatch(Request::Search {
            document_id: notes,
            query: "page".into(),
        })
        .unwrap();
    assert!(search["count"].as_u64().unwrap() > 1);
    assert!(search["matches"][0]["rects"].as_array().unwrap().len() > 1);
    let layout = service
        .dispatch(Request::TextLayout {
            document_id: notes,
            page_id: note_page,
        })
        .unwrap();
    let start = layout["chars"][0]["index"].as_u64().unwrap() as usize;
    service
        .dispatch(Request::Highlight {
            document_id: notes,
            page_id: note_page,
            start,
            end: start + 4,
            color: pagesplice_core::HighlightColor::Pink,
        })
        .unwrap();
    assert!(service.workspace(notes).unwrap().is_dirty());
    service
        .dispatch(Request::Undo { document_id: notes })
        .unwrap();
    assert!(!service.workspace(notes).unwrap().is_dirty());
    service
        .dispatch(Request::Redo { document_id: notes })
        .unwrap();
    assert_eq!(
        service.workspace(notes).unwrap().pages[0].highlights.len(),
        1
    );
    assert!(
        service
            .dispatch(Request::Highlight {
                document_id: notes,
                page_id: note_page,
                start: 10,
                end: 3,
                color: pagesplice_core::HighlightColor::Blue
            })
            .is_err()
    );
    let annotated = temp.path().join("highlighted.pdf");
    service
        .dispatch(Request::Save {
            document_id: notes,
            output: annotated.clone(),
            overwrite: false,
            acknowledge_signatures: false,
        })
        .unwrap();
    assert!(!service.workspace(notes).unwrap().is_dirty());
    let annotated_doc = pdfium.load_pdf_from_file(&annotated, None).unwrap();
    let annotated_page = annotated_doc.pages().get(0).unwrap();
    let annotation = annotated_page.annotations().first().unwrap();
    use pdfium_render::prelude::*;
    assert_eq!(
        annotation.annotation_type(),
        PdfPageAnnotationType::Highlight
    );
    assert!(annotation.is_printed());
    let bounds = annotation.bounds().unwrap();
    assert!(bounds.width().value > 0. && bounds.height().value > 0.);
    assert_eq!(annotation.contents().unwrap(), "PAGE");
    assert!(!annotation.attachment_points().is_empty());
    let rendered = annotated_page
        .render_with_config(&PdfRenderConfig::new().set_target_width(480))
        .unwrap()
        .as_image()
        .unwrap()
        .into_rgba8();
    let original_doc = pdfium
        .load_pdf_from_file(&root.join("A.pdf"), None)
        .unwrap();
    let original_page = original_doc.pages().get(0).unwrap();
    let original_rendered = original_page
        .render_with_config(&PdfRenderConfig::new().set_target_width(480))
        .unwrap()
        .as_image()
        .unwrap()
        .into_rgba8();
    assert_ne!(
        rendered, original_rendered,
        "saved highlights must be visibly rendered"
    );
    service
        .dispatch(Request::Copy {
            document_id: notes,
            page_ids: vec![note_page],
        })
        .unwrap();
    let pasted_notes = service.open(&root.join("B.pdf"), None).unwrap();
    service
        .dispatch(Request::Paste {
            document_id: pasted_notes,
            at: 0,
        })
        .unwrap();
    let copied_note = service.workspace(pasted_notes).unwrap().pages[0].clone();
    assert_eq!(copied_note.highlights.len(), 1);
    assert_ne!(copied_note.id, note_page);
    service
        .dispatch(Request::RemoveHighlight {
            document_id: pasted_notes,
            page_id: copied_note.id,
            highlight_id: copied_note.highlights[0].id,
        })
        .unwrap();
    assert!(
        service.workspace(pasted_notes).unwrap().pages[0]
            .highlights
            .is_empty()
    );
    assert_eq!(
        service.workspace(notes).unwrap().pages[0].highlights.len(),
        1
    );
    service
        .dispatch(Request::Undo {
            document_id: pasted_notes,
        })
        .unwrap();
    let pasted_file = temp.path().join("pasted-highlights.pdf");
    service
        .export(
            &service.workspace(pasted_notes).unwrap().pages,
            &pasted_file,
            false,
            false,
        )
        .unwrap();
    let pasted_doc = pdfium.load_pdf_from_file(&pasted_file, None).unwrap();
    assert_eq!(pasted_doc.pages().get(0).unwrap().annotations().len(), 1);
    assert_eq!(fs::read(root.join("A.pdf")).unwrap(), original_a);
    assert!(
        service
            .export(&[], &temp.path().join("empty.pdf"), false, false)
            .is_err()
    );

    let mixed = service.open(&root.join("A.pdf"), None).unwrap();
    let selected = service.workspace(mixed).unwrap().pages[1].clone();
    assert_eq!(selected.height, 842.);
    assert!(
        service
            .render(&selected, 160)
            .unwrap()
            .starts_with("data:image/png;base64,")
    );
    assert!(service.render(&selected, 100000).is_err());
    let markdown = temp.path().join("notes.md");
    service
        .markdown(
            &service.workspace(mixed).unwrap().pages,
            &markdown,
            false,
            true,
        )
        .unwrap();
    let text = fs::read_to_string(markdown).unwrap();
    assert!(text.contains("<!-- Page 2 -->"));
    assert!(text.contains("A2"));

    // Markdown uses real embedded fonts and native PDF verification.
    let md_input = root.join("agent-notes.md");
    let clean_pdf = temp.path().join("clean.pdf");
    let preview = service
        .markdown_to_pdf(&md_input, &clean_pdf, false, true)
        .unwrap();
    assert!(preview["page_count"].as_u64().unwrap() >= 2);
    assert!(!clean_pdf.exists());
    let report = service
        .markdown_to_pdf(&md_input, &clean_pdf, false, false)
        .unwrap();
    assert_eq!(report["font"], "Alexandria");
    assert!(report["output_bytes"].as_u64().unwrap() < 100_000);
    let clean = service.open(&clean_pdf, None).unwrap();
    let clean_plan = service.workspace(clean).unwrap().pages.clone();
    let clean_text = clean_plan
        .iter()
        .map(|page| service.text(page).unwrap())
        .collect::<String>();
    for expected in [
        "A clearer handoff",
        "Agent-ready Markdown",
        "from-md",
        "Final check",
    ] {
        assert!(clean_text.contains(expected), "{expected}: {clean_text}");
    }
    assert!(!clean_text.contains("THIS_METADATA_MUST_NOT_PRINT"));
    assert!(!clean_text.contains("<!-- Source:"));
    assert!(!clean_text.contains('\u{fffd}'));
    assert!(
        service
            .render(&clean_plan[0], 1600)
            .unwrap()
            .starts_with("data:image/png;base64,")
    );
    assert_eq!(
        service
            .markdown_to_pdf(&md_input, &clean_pdf, false, false)
            .unwrap_err()
            .code,
        "OUTPUT_EXISTS"
    );
    let roundtrip = temp.path().join("roundtrip.md");
    let roundtrip_report = service
        .markdown(&clean_plan, &roundtrip, false, true)
        .unwrap();
    let agent_text = fs::read_to_string(&roundtrip).unwrap();
    assert!(agent_text.starts_with("---\nformat: pagesplice-agent-markdown-v1"));
    assert!(agent_text.contains("\"file\":\"clean.pdf\""));
    assert!(agent_text.contains("Capability"));
    assert!(agent_text.contains("|"), "table recovered");
    for label in [
        "Capability",
        "Input",
        "Output",
        "Readable notes",
        "No account",
    ] {
        assert!(agent_text.contains(label));
    }
    // Recovery is heuristic: preserve labels and expose the warning, not a
    // false guarantee that every table/header round-trips without reflow.
    assert_eq!(roundtrip_report["warnings"][0]["code"], "HEURISTIC_LAYOUT");

    // Inspect actual written PDF page assignments, not only the layout model.
    let mut pagination = "# Pagination regression\n\n".to_string();
    for index in 0..8 {
        pagination.push_str(&format!(
            "PARA_START_{index} {} PARA_END_{index}\n\n",
            "A complete paragraph keeps its context and readable spacing across conversion. "
                .repeat(13)
        ));
        pagination.push_str(&format!("| TABLE_START_{index} | Detail |\n| --- | --- |\n| First row | Complete cell text |\n| Second row | Complete cell text |\n| TABLE_END_{index} | Complete cell text |\n\n"));
        pagination.push_str(&format!("- ITEM_START_{index} The first paragraph of one option.\n\n  Another paragraph that belongs to the same option.\n\n  - Nested detail.\n  - ITEM_END_{index} Final detail.\n\n"));
        pagination.push_str(&format!(
            "```text\nCODE_START_{index}\nsecond line\nthird line\nCODE_END_{index}\n```\n\n"
        ));
    }
    for index in 0..6 {
        pagination.push_str(&format!("## SECTION_START_{index}\n\nA short section with its introductory paragraph.\n\n### Nested heading\n\nSECTION_END_{index} The nested paragraph belongs to this section.\n\n"));
    }
    let pagination_input = temp.path().join("pagination.md");
    let pagination_output = temp.path().join("pagination.pdf");
    fs::write(&pagination_input, pagination).unwrap();
    service
        .markdown_to_pdf(&pagination_input, &pagination_output, false, false)
        .unwrap();
    let pagination_id = service.open(&pagination_output, None).unwrap();
    let page_texts: Vec<_> = service
        .workspace(pagination_id)
        .unwrap()
        .pages
        .iter()
        .map(|page| service.text(page).unwrap())
        .collect();
    assert!(page_texts.len() > 4);
    for kind in ["PARA", "TABLE", "ITEM", "CODE", "SECTION"] {
        for index in 0..if kind == "SECTION" { 6 } else { 8 } {
            let start = format!("{kind}_START_{index}");
            let end = format!("{kind}_END_{index}");
            let first = page_texts
                .iter()
                .position(|text| text.contains(&start))
                .expect("start marker preserved");
            let last = page_texts
                .iter()
                .position(|text| text.contains(&end))
                .expect("end marker preserved");
            assert_eq!(first, last, "{kind} {index} must remain on one PDF page");
        }
    }

    let changed = temp.path().join("changed.pdf");
    fs::write(&changed, &original_a).unwrap();
    let id = service.open(&changed, None).unwrap();
    fs::write(&changed, &original_b).unwrap();
    let error = service
        .export(
            &service.workspace(id).unwrap().pages,
            &temp.path().join("must-not-exist.pdf"),
            false,
            false,
        )
        .unwrap_err();
    assert_eq!(error.code, "SOURCE_CHANGED");
    assert!(!temp.path().join("must-not-exist.pdf").exists());

    assert_eq!(
        service
            .open(&root.join("protected.pdf"), None)
            .unwrap_err()
            .code,
        "PASSWORD_REQUIRED"
    );
    assert_eq!(
        service
            .open(&root.join("protected.pdf"), Some("incorrect"))
            .unwrap_err()
            .code,
        "PASSWORD_REQUIRED"
    );
    let unlocked = service
        .open(&root.join("protected.pdf"), Some("test-password"))
        .unwrap();
    assert_eq!(service.workspace(unlocked).unwrap().pages.len(), 3);
    let unlocked_md = temp.path().join("unlocked.md");
    service
        .markdown(
            &service.workspace(unlocked).unwrap().pages,
            &unlocked_md,
            false,
            false,
        )
        .unwrap();
    assert!(fs::read_to_string(unlocked_md).unwrap().contains("A2"));
    let aes = service
        .open(&root.join("protected-aes.pdf"), Some("test-password"))
        .unwrap();
    let aes_view = service.view(aes).unwrap();
    assert_eq!(aes_view["can_edit"], true);
    assert_eq!(aes_view["can_extract"], true);
    service
        .markdown(
            &service.workspace(aes).unwrap().pages,
            &temp.path().join("aes.md"),
            false,
            false,
        )
        .unwrap();
    let restricted = service
        .open(&root.join("restricted.pdf"), Some("test-password"))
        .unwrap();
    assert_eq!(service.view(restricted).unwrap()["can_extract"], false);
    assert_eq!(
        service
            .markdown(
                &service.workspace(restricted).unwrap().pages,
                &temp.path().join("denied.md"),
                false,
                false
            )
            .unwrap_err()
            .code,
        "PROTECTED_PDF"
    );
    assert!(!temp.path().join("denied.md").exists());
    let edited_md = temp.path().join("edited-plan.md");
    service
        .markdown(
            &service.workspace(b).unwrap().pages,
            &edited_md,
            false,
            true,
        )
        .unwrap();
    let edited_text = fs::read_to_string(edited_md).unwrap();
    assert!(edited_text.find("A3").unwrap() < edited_text.find("A1").unwrap());
    assert!(edited_text.find("A1").unwrap() < edited_text.find("B2").unwrap());
    let scanned = service.open(&root.join("scanned.pdf"), None).unwrap();
    let scanned_output = temp.path().join("scan.md");
    assert_eq!(
        service
            .markdown(
                &service.workspace(scanned).unwrap().pages,
                &scanned_output,
                false,
                true
            )
            .unwrap_err()
            .code,
        "NO_TEXT_LAYER"
    );
    assert!(!scanned_output.exists());

    // A closed source remains available through clipboard/undo references;
    // unrelated sources can be freed without flushing the render cache.
    let (pdfium_ref, library) = (
        &pdfium,
        service.dispatch(Request::Doctor).unwrap()["pdfium_path"]
            .as_str()
            .unwrap()
            .into(),
    );
    let mut scoped = Service::new(pdfium_ref, library);
    let first = scoped.open(&root.join("A.pdf"), None).unwrap();
    let second = scoped.open(&root.join("B.pdf"), None).unwrap();
    let unused = scoped.open(&root.join("A.pdf"), None).unwrap();
    let page = scoped.workspace(first).unwrap().pages[0].clone();
    scoped.render(&page, 160).unwrap();
    let cached = scoped.dispatch(Request::Doctor).unwrap()["render_cache_bytes"].clone();
    scoped
        .dispatch(Request::Close {
            document_id: unused,
        })
        .unwrap();
    let stats = scoped.dispatch(Request::Doctor).unwrap();
    assert_eq!(stats["source_count"], 2);
    assert_eq!(stats["render_cache_bytes"], cached);
    scoped
        .dispatch(Request::Copy {
            document_id: first,
            page_ids: vec![page.id],
        })
        .unwrap();
    scoped
        .dispatch(Request::Paste {
            document_id: second,
            at: 0,
        })
        .unwrap();
    scoped
        .dispatch(Request::Close { document_id: first })
        .unwrap();
    scoped.dispatch(Request::ClearClipboard).unwrap();
    assert_eq!(scoped.dispatch(Request::Doctor).unwrap()["source_count"], 2);
    scoped
        .dispatch(Request::Close {
            document_id: second,
        })
        .unwrap();
    assert_eq!(scoped.dispatch(Request::Doctor).unwrap()["source_count"], 0);

    #[cfg(unix)]
    {
        let link = temp.path().join("symlink.pdf");
        std::os::unix::fs::symlink(&output, &link).unwrap();
        assert_eq!(
            service
                .export(&service.workspace(b).unwrap().pages, &link, true, false)
                .unwrap_err()
                .code,
            "UNSAFE_OUTPUT"
        );
    }
}
