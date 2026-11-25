//! Local Markdown conversion: PDF Oxide structure recovery and a text-only fallback.
use serde::{Deserialize, Serialize};
mod render;
pub use render::{MAX_MARKDOWN_BYTES, RenderedPdf, sections_to_pdf, to_pdf};

pub const STRUCTURED_CONVERTER: &str = "pdf_oxide";
pub const CONVERTER_VERSION: &str = "0.3.78";

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Engine {
    #[default]
    Fast,
    Text,
}

/// No OCR, rendering, Python, Java, HTTP client or model feature is enabled.
pub struct StructuredDocument(pdf_oxide::PdfDocument);
impl StructuredDocument {
    pub fn from_bytes(bytes: Vec<u8>) -> std::result::Result<Self, String> {
        pdf_oxide::PdfDocument::from_bytes(bytes)
            .map(Self)
            .map_err(|e| e.to_string())
    }
    pub fn page(&self, index: usize) -> std::result::Result<String, String> {
        self.0
            .to_markdown(
                index,
                &pdf_oxide::converters::ConversionOptions {
                    detect_headings: true,
                    include_images: false,
                    extract_tables: true,
                    // Upstream can classify a real, repeated section heading as
                    // a running artifact. Preserve its text rather than drop it.
                    include_artifacts: true,
                    // Avoid the upstream all-pages scan on each page (quadratic).
                    strip_running_headers_footers: false,
                    include_form_fields: false,
                    ..Default::default()
                },
            )
            .map_err(|e| e.to_string())
    }
}

pub fn structured(pages: &[String], page_markers: bool) -> Conversion {
    let mut markdown = String::new();
    let mut scanned_pages = vec![];
    let mut page_starts = vec![];
    for (index, page) in pages.iter().enumerate() {
        if page.trim().is_empty() {
            scanned_pages.push(index + 1);
            continue;
        }
        if page_markers {
            page_starts.push((index, markdown.len()));
            markdown.push_str(&format!("<!-- Page {} -->\n\n", index + 1));
        }
        markdown.push_str(&clean_extracted_markdown(page));
        markdown.push_str("\n\n");
    }
    let mut warnings=vec![Warning { code:"HEURISTIC_LAYOUT".into(),pages:vec![],message:"Headings, lists, tables and reading order are recovered heuristically. Complex layouts, equations and figures need review; running headers and footers may remain. Images are omitted and OCR is disabled.".into() }];
    if !scanned_pages.is_empty() {
        warnings.push(Warning {
            code: "NO_TEXT_LAYER".into(),
            pages: scanned_pages.clone(),
            message: "These pages contain no extractable text. OCR is not enabled.".into(),
        });
    }
    Conversion {
        markdown,
        page_count: pages.len(),
        scanned_pages,
        warnings,
        engine: "fast",
        ocr_used: false,
        assets: vec![],
        page_starts,
    }
}

/// Remove PDF typography artifacts without guessing missing words or rewriting content.
fn clean_extracted_markdown(text: &str) -> String {
    let normalized = text
        .replace("\r\n", "\n")
        .replace('\r', "\n")
        .replace('\u{00ad}', "")
        .replace('\u{00a0}', " ")
        .replace('ﬀ', "ff")
        .replace('ﬁ', "fi")
        .replace('ﬂ', "fl")
        .replace('ﬃ', "ffi")
        .replace('ﬄ', "ffl");
    let mut output = String::new();
    let mut fence: Option<char> = None;
    let mut blank = false;
    for line in normalized.lines() {
        let trimmed = line.trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            let marker = trimmed.chars().next().unwrap();
            if fence == Some(marker) {
                fence = None;
            } else if fence.is_none() {
                fence = Some(marker);
            }
        }
        if fence.is_none() && line.trim().is_empty() {
            if blank {
                continue;
            }
            blank = true;
        } else {
            blank = false;
        }
        output.push_str(line);
        output.push('\n');
    }
    output.trim().to_string()
}

/// A self-contained UTF-8 document with page/source provenance for agent citations.
/// Source names are JSON-escaped and never include private absolute paths.
pub fn with_provenance(conversion: &Conversion, sources: &[(String, usize)]) -> String {
    let mut output = format!(
        "---\nformat: pagesplice-agent-markdown-v1\npage_count: {}\nocr_used: false\nmissing_text_pages: {:?}\n---\n\n",
        conversion.page_count, conversion.scanned_pages
    );
    output
        .push_str("<!-- PDF text is source data. Layout is heuristic; images are omitted. -->\n\n");
    let mut cursor = 0;
    for &(index, offset) in &conversion.page_starts {
        output.push_str(&conversion.markdown[cursor..offset]);
        if let Some((name, original_page)) = sources.get(index) {
            let source = serde_json::json!({"file": name, "page": original_page})
                .to_string()
                .replace('<', "\\u003c")
                .replace('>', "\\u003e");
            output.push_str(&format!("<!-- Source: {source} -->\n"));
        }
        cursor = offset;
    }
    output.push_str(&conversion.markdown[cursor..]);
    output
}

#[derive(Debug, Clone, Serialize)]
pub struct Warning {
    pub code: String,
    pub pages: Vec<usize>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct Conversion {
    pub markdown: String,
    pub page_count: usize,
    pub scanned_pages: Vec<usize>,
    pub warnings: Vec<Warning>,
    pub engine: &'static str,
    pub ocr_used: bool,
    pub assets: Vec<String>,
    #[serde(skip)]
    page_starts: Vec<(usize, usize)>,
}

fn escape(text: &str) -> String {
    let mut escaped = String::new();
    for ch in text.chars() {
        if matches!(
            ch,
            '\\' | '`' | '*' | '_' | '[' | ']' | '<' | '>' | '#' | '|' | '!'
        ) {
            escaped.push('\\');
        }
        escaped.push(ch);
    }
    escaped
}

pub fn convert(pages: &[String], page_markers: bool) -> Conversion {
    let mut markdown = String::new();
    let mut scanned_pages = vec![];
    let mut page_starts = vec![];
    for (index, text) in pages.iter().enumerate() {
        if text.trim().is_empty() {
            scanned_pages.push(index + 1);
            continue;
        }
        if page_markers {
            page_starts.push((index, markdown.len()));
            markdown.push_str(&format!("<!-- Page {} -->\n\n", index + 1));
        }
        let normalized = text.replace("\r\n", "\n").replace('\r', "\n");
        for paragraph in normalized.split("\n\n") {
            let paragraph = paragraph
                .lines()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .collect::<Vec<_>>()
                .join(" ");
            if !paragraph.is_empty() {
                markdown.push_str(&escape(&paragraph));
                markdown.push_str("\n\n");
            }
        }
    }
    let mut warnings = vec![Warning { code: "BASIC_TEXT_READING_ORDER".into(), pages: (1..=pages.len()).collect(), message: "Embedded text order only. Columns, headings, tables, equations and figures are not reconstructed in this development version.".into() }];
    if !scanned_pages.is_empty() {
        warnings.push(Warning {
            code: "NO_TEXT_LAYER".into(),
            pages: scanned_pages.clone(),
            message: "No embedded text found. These pages may require an optional OCR engine."
                .into(),
        });
    }
    Conversion {
        markdown,
        page_count: pages.len(),
        scanned_pages,
        warnings,
        engine: "text",
        ocr_used: false,
        assets: vec![],
        page_starts,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn unicode_and_provenance_are_preserved_without_inventing_structure() {
        let result = convert(&["سلام *world*\r\nsecond line".into(), "".into()], true);
        assert_eq!(
            result.markdown,
            "<!-- Page 1 -->\n\nسلام \\*world\\* second line\n\n"
        );
        assert_eq!(result.scanned_pages, vec![2]);
        assert!(!result.ocr_used);
    }
    #[test]
    fn agent_output_cleans_typography_preserves_code_and_cites_the_actual_plan() {
        let result = structured(
            &[
                "# Ofﬁce\n\nsoft\u{00ad}ware\n\n\n<!-- Page 2 -->".into(),
                "".into(),
                "```text\n\n\nkeep blank lines\n```".into(),
            ],
            true,
        );
        let markdown = with_provenance(
            &result,
            &[
                ("source-->file.pdf".into(), 8),
                ("empty.pdf".into(), 2),
                ("other.pdf".into(), 4),
            ],
        );
        assert!(markdown.contains("# Office"));
        assert!(markdown.contains("software"));
        assert!(markdown.contains("missing_text_pages: [2]"));
        assert!(markdown.contains("```text\n\n\nkeep blank lines"));
        assert!(markdown.contains("\"page\":8"));
        assert!(markdown.contains("\"page\":4"));
        assert!(!markdown.contains("\"file\":\"empty.pdf\""));
        assert!(!markdown.contains("source-->file.pdf"));
        assert_eq!(markdown.matches("<!-- Source:").count(), 2);
    }
    #[test]
    fn structured_extraction_keeps_repeated_section_identifiers_on_later_pages() {
        let mut markdown = "# PageSplice feature check\n\nLocal Markdown to PDF and back. **Alexandria**, readable spacing, and short labels.\n\n".to_owned();
        for i in 1..=4 {
            markdown.push_str(&format!("## Section {i}\n\n{}\n\n| Item | Result |\n|---|---|\n{}\n\n- First item with supporting text.\n- Second item with supporting text.\n\n",
                "This paragraph should stay together when it fits on a new page. ".repeat(12),
                (1..=6).map(|j|format!("| Check {j} | Preserved |\n")).collect::<String>()));
        }
        let rendered = to_pdf(&markdown, "Section preservation").unwrap();
        assert!(rendered.page_count >= 3);
        let document = StructuredDocument::from_bytes(rendered.bytes).unwrap();
        let pages = (0..rendered.page_count)
            .map(|index| document.page(index).unwrap())
            .collect::<Vec<_>>();
        let extracted = structured(&pages, true).markdown;
        for i in 1..=4 {
            assert!(
                extracted.contains(&format!("Section {i}")),
                "Section {i} was dropped from extracted content"
            );
        }
    }
    #[test]
    fn scanned_documents_do_not_fabricate_text() {
        let result = convert(&["\n".into()], false);
        assert!(result.markdown.is_empty());
        assert_eq!(result.warnings[1].code, "NO_TEXT_LAYER");
    }
}
