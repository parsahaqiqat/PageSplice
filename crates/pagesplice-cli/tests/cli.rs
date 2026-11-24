use serde_json::Value;
use std::{fs, path::Path, process::Command};

fn run(args: &[&str], expected: i32) -> Value {
    let result = Command::new(env!("CARGO_BIN_EXE_pagesplice"))
        .args(args)
        .arg("--json")
        .output()
        .unwrap();
    assert_eq!(
        result.status.code(),
        Some(expected),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
    serde_json::from_slice(&result.stdout).unwrap_or_else(|_| {
        panic!(
            "Expected one JSON object: {}",
            String::from_utf8_lossy(&result.stdout)
        )
    })
}

#[test]
fn cli_page_operations_json_unicode_paths_and_no_overwrite() {
    let fixtures = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tests/fixtures");
    let temp = tempfile::tempdir().unwrap();
    let source = temp.path().join("گزارش A.pdf");
    let original = fs::read(fixtures.join("A.pdf")).unwrap();
    fs::write(&source, &original).unwrap();
    let input = source.to_str().unwrap();
    let output = temp.path().join("new report.pdf");
    let out = output.to_str().unwrap();
    let info = run(&["info", input], 0);
    assert_eq!(info["page_count"], 3);
    let dry = run(
        &[
            "pages",
            "delete",
            input,
            "--pages",
            "2",
            "-o",
            out,
            "--dry-run",
        ],
        0,
    );
    assert_eq!(dry["output_page_count"], 2);
    assert!(!output.exists());
    let deleted = run(&["pages", "delete", input, "--pages", "2", "-o", out], 0);
    assert_eq!(deleted["operation"], "pages.delete");
    assert_eq!(deleted["output_page_count"], 2);
    assert_eq!(run(&["info", out], 0)["page_count"], 2);
    let preserved = fs::read(&output).unwrap();
    assert_eq!(
        run(&["pages", "extract", input, "--pages", "1", "-o", out], 5)["error"]["code"],
        "OUTPUT_EXISTS"
    );
    assert_eq!(fs::read(&output).unwrap(), preserved);
    run(
        &[
            "pages",
            "move",
            input,
            "--pages",
            "1",
            "--before",
            "3",
            "-o",
            out,
            "--overwrite",
        ],
        0,
    );
    run(
        &[
            "pages",
            "move",
            input,
            "--pages",
            "1",
            "--before",
            "4",
            "-o",
            out,
            "--overwrite",
        ],
        2,
    );
    let b = fixtures.join("B.pdf");
    assert_eq!(
        run(
            &[
                "pages",
                "insert",
                input,
                "--from",
                b.to_str().unwrap(),
                "--pages",
                "2",
                "--after",
                "0",
                "-o",
                out,
                "--overwrite"
            ],
            0
        )["output_page_count"],
        4
    );
    for invalid in ["0", "-1", "2-1", "1,1", "4"] {
        run(
            &[
                "pages",
                "delete",
                input,
                "--pages",
                invalid,
                "-o",
                out,
                "--overwrite",
            ],
            2,
        );
    }
    let md = temp.path().join("notes.md");
    assert_eq!(
        run(
            &["to-md", input, "-o", md.to_str().unwrap(), "--page-markers"],
            0
        )["ocr_used"],
        false
    );
    assert!(fs::read_to_string(md).unwrap().contains("<!-- Page 1 -->"));
    run(
        &[
            "to-md",
            input,
            "-o",
            temp.path().join("accurate.md").to_str().unwrap(),
            "--engine",
            "accurate",
        ],
        6,
    );
    let clean_pdf = temp.path().join("clean notes.pdf");
    let print_input = fixtures.join("agent-notes.md");
    let print_args = [
        "from-md",
        print_input.to_str().unwrap(),
        "-o",
        clean_pdf.to_str().unwrap(),
    ];
    let mut dry_args = print_args.to_vec();
    dry_args.push("--dry-run");
    assert_eq!(run(&dry_args, 0)["dry_run"], true);
    assert!(!clean_pdf.exists());
    let print = run(&print_args, 0);
    assert_eq!(print["theme"], "chartaab-print-v1");
    assert!(
        run(&["info", clean_pdf.to_str().unwrap()], 0)["page_count"]
            .as_u64()
            .unwrap()
            >= 2
    );
    assert_eq!(run(&print_args, 5)["error"]["code"], "OUTPUT_EXISTS");
    let quick_md = temp.path().join("quick notes.MD");
    fs::copy(&print_input, &quick_md).unwrap();
    let quick_pdf = quick_md.with_extension("pdf");
    let quick_input = quick_md.to_str().unwrap();
    assert_eq!(
        run(&["convert", quick_input, "--dry-run"], 0)["dry_run"],
        true
    );
    assert!(!quick_pdf.exists());
    assert_eq!(run(&["convert", quick_input], 0)["operation"], "from-md");
    assert!(quick_pdf.exists());
    assert_eq!(
        run(&["convert", quick_input], 5)["error"]["code"],
        "OUTPUT_EXISTS"
    );
    let recovered = temp.path().join("recovered.md");
    assert_eq!(
        run(
            &[
                "convert",
                quick_pdf.to_str().unwrap(),
                "-o",
                recovered.to_str().unwrap()
            ],
            0
        )["operation"],
        "to-md"
    );
    assert!(
        fs::read_to_string(recovered)
            .unwrap()
            .contains("A clearer handoff")
    );
    assert_eq!(
        run(&["convert", "bad.txt"], 2)["error"]["code"],
        "INVALID_ARGUMENT"
    );
    assert_eq!(fs::read(source).unwrap(), original);
}

#[test]
fn cli_help_explains_capabilities_and_quick_conversion() {
    let help = Command::new(env!("CARGO_BIN_EXE_pagesplice"))
        .arg("--help")
        .output()
        .unwrap();
    assert!(help.status.success());
    let help = String::from_utf8(help.stdout).unwrap();
    for example in [
        "pagesplice convert notes.md",
        "pagesplice convert report.pdf",
        "pages insert",
        "mcp serve",
        "--dry-run",
    ] {
        assert!(help.contains(example), "{example}: {help}");
    }
    let bare = Command::new(env!("CARGO_BIN_EXE_pagesplice"))
        .output()
        .unwrap();
    assert_eq!(bare.status.code(), Some(2));
    assert!(
        String::from_utf8(bare.stderr)
            .unwrap()
            .contains("QUICK CONVERSION")
    );
}
