//! PDFium adapter and serialized document service. Native documents stay in Rust.
use base64::{Engine as _, engine::general_purpose::STANDARD};
use image::{DynamicImage, ImageFormat};
use pagesplice_core::HighlightColor;
use pagesplice_core::{Error, Id, PageRef, Result, VERSION, Workspace, parse_page_range};
mod annotations;
mod placed_images;
use pagesplice_markdown::{Engine, StructuredDocument};
use pdfium_render::prelude::*;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    collections::{HashMap, HashSet, VecDeque},
    fs,
    io::{Cursor, Read, Write},
    path::{Path, PathBuf},
    sync::mpsc,
    time::Instant,
};

pub const PDFIUM_VERSION: &str = "8125";
const SOURCE_BUDGET: u64 = 512 * 1024 * 1024;
const CACHE_BUDGET: usize = 48 * 1024 * 1024;
pub const MAX_PROPOSED_SECTIONS: usize = 5;
pub const MAX_PROPOSED_MARKDOWN_BYTES: usize = 12 * 1024;

pub fn valid_page_proposal(pages: &[String]) -> bool {
    (1..=MAX_PROPOSED_SECTIONS).contains(&pages.len())
        && pages.iter().all(|page| !page.trim().is_empty())
        && pages.iter().map(String::len).sum::<usize>() <= MAX_PROPOSED_MARKDOWN_BYTES
}

fn native(error: PdfiumError) -> Error {
    let detail = format!("{error:?}");
    if detail.contains("PasswordError") {
        Error::new(
            "PASSWORD_REQUIRED",
            "This PDF needs a password, or the supplied password is incorrect",
            4,
        )
    } else {
        Error::new(
            "PDF_ERROR",
            format!("PDFium could not process this document: {detail}"),
            3,
        )
    }
}
fn io_read(error: std::io::Error) -> Error {
    Error::new("READ_ERROR", error.to_string(), 3)
}
fn io_write(error: impl std::fmt::Display) -> Error {
    Error::new("WRITE_ERROR", error.to_string(), 5)
}
fn digest(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

fn read_bounded(path: &Path, limit: u64) -> Result<Vec<u8>> {
    let file = fs::File::open(path).map_err(io_read)?;
    if file.metadata().map_err(io_read)?.len() > limit {
        return Err(Error::new(
            "SOURCE_BUDGET",
            "Source exceeds the available memory budget",
            3,
        ));
    }
    let mut bytes = vec![];
    file.take(limit.saturating_add(1))
        .read_to_end(&mut bytes)
        .map_err(io_read)?;
    if bytes.len() as u64 > limit {
        return Err(Error::new(
            "SOURCE_BUDGET",
            "Source grew beyond the available memory budget while reading",
            3,
        ));
    }
    Ok(bytes)
}

fn document_permissions(
    pdfium: &Pdfium,
    document: &PdfDocument<'_>,
) -> (bool, bool, bool, bool, bool) {
    let bindings = pdfium.bindings();
    let handle = bindings.get_handle_from_document(document);
    // SAFETY: the borrowed document owns this live handle throughout both calls.
    // All native access remains on the service's single PDFium worker thread.
    let revision = unsafe { bindings.FPDF_GetSecurityHandlerRevision(handle) };
    // PDFium's generated bindings use c_ulong here: it is wider than u32 on
    // Unix and already u32 on Windows. Keep the conversion target-specific so
    // Clippy can validate each platform without a redundant cast/conversion.
    #[cfg(windows)]
    let flags = unsafe { bindings.FPDF_GetDocPermissions(handle) };
    #[cfg(not(windows))]
    let flags = unsafe { bindings.FPDF_GetDocPermissions(handle) as u32 };
    if revision == -1 || flags == u32::MAX {
        return (true, true, revision != -1, true, true);
    }
    // The high-level binding only recognizes R2–R4, and uses the accessibility
    // bit for general extraction. PDF R3–R6 general copy is bit 5 (0x10), not
    // accessibility bit 10 (0x200); assembly is bit 11. Fail closed on unknown R.
    let can_edit = match revision {
        2 => flags & 0x8 != 0,
        3..=6 => flags & 0x400 != 0,
        _ => false,
    };
    let can_extract = matches!(revision, 2..=6) && flags & 0x10 != 0;
    (
        can_edit,
        can_extract,
        true,
        matches!(revision, 2..=6) && flags & 0x20 != 0,
        matches!(revision, 2..=6) && flags & 0x8 != 0,
    )
}

/// Only explicit paths, executable siblings, or packaged resources are searched.
/// Never load a native library from an arbitrary document's working directory.
pub fn load_pdfium(resource_directory: Option<&Path>) -> Result<(Pdfium, PathBuf)> {
    let filename = Pdfium::pdfium_platform_library_name();
    let mut candidates = vec![];
    if let Some(directory) =
        std::env::var_os("PAGESPLICE_PDFIUM_PATH").filter(|value| !value.is_empty())
    {
        candidates.push(PathBuf::from(directory).join(&filename));
    }
    if let Some(directory) = resource_directory {
        candidates.push(directory.join("pdfium").join(&filename));
    }
    // PATH entries may be symlinks (including the user-local installer).
    // Resolve the actual executable before locating its bundled library.
    if let Ok(executable) = std::env::current_exe().and_then(fs::canonicalize)
        && let Some(directory) = executable.parent()
    {
        candidates.push(directory.join(&filename));
        candidates.push(directory.join("pdfium").join(&filename));
    }
    // A compile-time development path is used only in debug builds.
    #[cfg(debug_assertions)]
    candidates.push(
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../apps/desktop/src-tauri/resources/pdfium")
            .join(&filename),
    );
    for path in candidates {
        if path.is_file() {
            let bindings = Pdfium::bind_to_library(&path).map_err(native)?;
            return Ok((Pdfium::new(bindings), path));
        }
    }
    Err(Error::new(
        "PDFIUM_UNAVAILABLE",
        "PDFium is missing. Run pnpm pdfium:stage for development, or install the matching native library beside pagesplice. PAGESPLICE_PDFIUM_PATH can select a trusted library directory.",
        6,
    ))
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum InsertPosition {
    Start,
    End,
    Before { page_id: Id },
    After { page_id: Id },
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(tag = "operation", rename_all = "snake_case")]
pub enum Request {
    ClearClipboard,
    /// An in-memory, permission-checked PDF for explicit user-initiated AI sharing.
    AiSnapshot {
        document_id: Id,
        page_ids: Option<Vec<Id>>,
    },
    AiReadSnapshot {
        data: String,
        page: Option<usize>,
        #[serde(default)]
        offset: usize,
        query: Option<String>,
        #[serde(default)]
        image: bool,
    },
    FileInfo {
        input: PathBuf,
    },
    FileEdit {
        edit: FileEdit,
    },
    ConvertFile {
        input: PathBuf,
        output: PathBuf,
        #[serde(default)]
        engine: Engine,
        #[serde(default)]
        page_markers: bool,
        #[serde(default)]
        dry_run: bool,
    },
    MarkdownToPdf {
        input: PathBuf,
        output: PathBuf,
        #[serde(default)]
        overwrite: bool,
        #[serde(default)]
        dry_run: bool,
    },
    Example,
    Open {
        path: PathBuf,
        password: Option<String>,
    },
    Get {
        document_id: Id,
    },
    Close {
        document_id: Id,
    },
    Render {
        document_id: Id,
        page_id: Id,
        width: i32,
    },
    Text {
        document_id: Id,
        page_id: Id,
    },
    Search {
        document_id: Id,
        query: String,
    },
    TextLayout {
        document_id: Id,
        page_id: Id,
    },
    Highlight {
        document_id: Id,
        page_id: Id,
        start: usize,
        end: usize,
        color: HighlightColor,
    },
    RemoveHighlight {
        document_id: Id,
        page_id: Id,
        highlight_id: Id,
    },
    InsertImagePages {
        document_id: Id,
        paths: Vec<PathBuf>,
        at: usize,
    },
    InsertMarkdownPages {
        document_id: Id,
        pages: Vec<String>,
        position: InsertPosition,
    },
    AddImage {
        document_id: Id,
        page_id: Id,
        path: PathBuf,
    },
    UpdateImage {
        document_id: Id,
        page_id: Id,
        image_id: Id,
        rect: pagesplice_core::ImageRect,
    },
    RemoveImage {
        document_id: Id,
        page_id: Id,
        image_id: Id,
    },
    ImagePreview {
        asset_id: Id,
    },
    Copy {
        document_id: Id,
        page_ids: Vec<Id>,
    },
    Paste {
        document_id: Id,
        at: usize,
    },
    Delete {
        document_id: Id,
        page_ids: Vec<Id>,
    },
    Move {
        document_id: Id,
        page_ids: Vec<Id>,
        at: usize,
    },
    Undo {
        document_id: Id,
    },
    Redo {
        document_id: Id,
    },
    Save {
        document_id: Id,
        output: PathBuf,
        #[serde(default)]
        overwrite: bool,
        #[serde(default)]
        acknowledge_signatures: bool,
    },
    Markdown {
        document_id: Id,
        output: PathBuf,
        #[serde(default)]
        overwrite: bool,
        #[serde(default)]
        page_markers: bool,
        #[serde(default)]
        engine: Engine,
    },
    Doctor,
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum EditKind {
    Delete,
    Insert,
    Move,
    Extract,
}
impl EditKind {
    pub fn operation(self) -> &'static str {
        match self {
            Self::Delete => "pages.delete",
            Self::Insert => "pages.insert",
            Self::Move => "pages.move",
            Self::Extract => "pages.extract",
        }
    }
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct FileEdit {
    pub kind: EditKind,
    pub input: PathBuf,
    pub source: Option<PathBuf>,
    pub pages: String,
    pub before: Option<usize>,
    pub after: Option<usize>,
    pub output: PathBuf,
    #[serde(default)]
    pub overwrite: bool,
    #[serde(default)]
    pub dry_run: bool,
    #[serde(default)]
    pub acknowledge_signatures: bool,
}

pub fn insertion_boundary(
    before: Option<usize>,
    after: Option<usize>,
    count: usize,
) -> Result<usize> {
    let at = match (before, after) {
        (Some(n), None) if n > 0 => n - 1,
        (None, Some(n)) => n,
        _ => {
            return Err(Error::argument(
                "Supply exactly one of --before (starting at 1) or --after (starting at 0)",
            ));
        }
    };
    if at > count {
        return Err(Error::argument(format!(
            "Destination is outside the {count} remaining pages"
        )));
    }
    Ok(at)
}

struct Source<'a> {
    document: PdfDocument<'a>,
    /// Generated pages have immutable in-memory bytes and a display name in `path`.
    generated: Option<Vec<u8>>,
    path: PathBuf,
    sha256: String,
    size: u64,
    signed: bool,
    can_edit: bool,
    can_extract: bool,
    can_annotate: bool,
    can_modify: bool,
    encrypted: bool,
}

#[derive(Serialize)]
pub struct DocumentView<'a> {
    #[serde(flatten)]
    pub workspace: &'a Workspace,
    pub dirty: bool,
    pub can_undo: bool,
    pub can_redo: bool,
    pub signed: bool,
    pub can_edit: bool,
    pub can_extract: bool,
    pub can_annotate: bool,
    pub can_add_images: bool,
    pub encrypted: bool,
}

pub struct Service<'a> {
    pdfium: &'a Pdfium,
    library_path: PathBuf,
    sources: HashMap<Id, Source<'a>>,
    pub workspaces: HashMap<Id, Workspace>,
    clipboard: Vec<PageRef>,
    cache: VecDeque<(String, String)>,
    cache_size: usize,
    image_assets: HashMap<Id, placed_images::ImageAsset>,
}

impl<'a> Service<'a> {
    pub fn new(pdfium: &'a Pdfium, library_path: PathBuf) -> Self {
        Self {
            pdfium,
            library_path,
            sources: HashMap::new(),
            workspaces: HashMap::new(),
            clipboard: vec![],
            cache: VecDeque::new(),
            cache_size: 0,
            image_assets: HashMap::new(),
        }
    }
    pub fn open(&mut self, path: &Path, password: Option<&str>) -> Result<Id> {
        let path = path.canonicalize().map_err(io_read)?;
        if path
            .extension()
            .and_then(|s| s.to_str())
            .is_none_or(|s| !s.eq_ignore_ascii_case("pdf"))
        {
            return Err(Error::argument("Choose a .pdf file"));
        }
        let available = SOURCE_BUDGET.saturating_sub(self.sources.values().map(|s| s.size).sum());
        let bytes = read_bounded(&path, available)?;
        let size = bytes.len() as u64;
        let sha256 = digest(&bytes);
        let document = self
            .pdfium
            .load_pdf_from_byte_vec(bytes, password)
            .map_err(native)?;
        let count = document.pages().len();
        if count == 0 || count > 10000 {
            return Err(Error::new(
                "PAGE_LIMIT",
                "This development version accepts PDFs with 1–10,000 pages",
                4,
            ));
        }
        let signed = !document.signatures().is_empty();
        let (can_edit, can_extract, encrypted, can_annotate, can_modify) =
            document_permissions(self.pdfium, &document);
        let id = Id::new_v4();
        let pages = document
            .pages()
            .iter()
            .enumerate()
            .map(|(i, p)| PageRef::new(id, i as u16, p.width().value, p.height().value))
            .collect();
        let name = path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned();
        self.workspaces.insert(
            id,
            Workspace::new(id, name, path.to_string_lossy().into_owned(), pages),
        );
        self.sources.insert(
            id,
            Source {
                generated: None,
                document,
                path,
                sha256,
                size,
                signed,
                can_edit,
                can_extract,
                can_annotate,
                can_modify,
                encrypted,
            },
        );
        Ok(id)
    }
    pub fn file_info(&mut self, input: &Path, password: Option<&str>) -> Result<Value> {
        let id = self.open(input, password)?;
        let view = self.view(id)?;
        let result = json!({"schema_version":"1","ok":true,"operation":"info","input":input,"page_count":self.workspace(id)?.pages.len(),"encrypted":view["encrypted"],"signed":view["signed"],"can_assemble":view["can_edit"],"can_extract_text":view["can_extract"],"pages":view["pages"]});
        self.workspaces.remove(&id);
        self.collect_sources();
        Ok(result)
    }
    pub fn file_edit(&mut self, edit: FileEdit, password: Option<&str>) -> Result<Value> {
        validate_output(&edit.output, edit.overwrite, "pdf")?;
        let id = self.open(&edit.input, password)?;
        let mut source_id = None;
        let result = (|| {
            self.editable(id)?;
            let original = self.workspace(id)?.pages.clone();
            let from = if let EditKind::Insert = edit.kind {
                let source = edit
                    .source
                    .as_deref()
                    .ok_or_else(|| Error::argument("Insert requires a source PDF"))?;
                if source.canonicalize().map_err(io_read)? == self.sources[&id].path {
                    id
                } else {
                    let from = self.open(source, password)?;
                    source_id = Some(from);
                    from
                }
            } else {
                id
            };
            let indices = parse_page_range(&edit.pages, self.workspace(from)?.pages.len())?;
            let ids = indices
                .iter()
                .map(|&i| self.workspaces[&from].pages[i].id)
                .collect::<Vec<_>>();
            match edit.kind {
                EditKind::Delete => self.workspace_mut(id)?.delete(&ids)?,
                EditKind::Extract => {
                    let pages = indices.iter().map(|&i| original[i].duplicate()).collect();
                    self.workspace_mut(id)?.commit(pages);
                }
                EditKind::Move => {
                    let at =
                        insertion_boundary(edit.before, edit.after, original.len() - ids.len())?;
                    self.workspace_mut(id)?.move_pages(&ids, at)?;
                }
                EditKind::Insert => {
                    let at = insertion_boundary(edit.before, edit.after, original.len())?;
                    let pages = self.workspace(from)?.selected(&ids)?;
                    self.workspace_mut(id)?.insert(at, &pages)?;
                }
            }
            let plan = &self.workspace(id)?.pages;
            if plan.is_empty() || plan.len() > 10000 {
                return Err(Error::argument("An output PDF must contain 1–10,000 pages"));
            }
            if edit.dry_run {
                self.validate_sources(plan)?;
                for page in plan {
                    if !self.source(page)?.can_edit {
                        return Err(Error::new(
                            "PROTECTED_PDF",
                            "A source does not permit page assembly",
                            4,
                        ));
                    }
                }
                return Ok(
                    json!({"schema_version":"1","ok":true,"operation":edit.kind.operation(),"dry_run":true,"input":edit.input,"output":edit.output,"input_page_count":original.len(),"output_page_count":plan.len(),"page_sequence":plan.iter().map(|p|json!({"source_document_id":p.source_id,"source_page":p.source_index+1})).collect::<Vec<_>>(),"warnings":["Document-level PDF semantics may not be preserved. Signed inputs require explicit acknowledgement for export."]}),
                );
            }
            let mut report = self.export(
                plan,
                &edit.output,
                edit.overwrite,
                edit.acknowledge_signatures,
            )?;
            report["operation"] = json!(edit.kind.operation());
            report["input"] = json!(edit.input);
            report["input_page_count"] = json!(original.len());
            Ok(report)
        })();
        self.workspaces.remove(&id);
        if let Some(from) = source_id {
            self.workspaces.remove(&from);
        }
        self.collect_sources();
        result
    }
    pub fn convert_file(
        &mut self,
        input: &Path,
        output: &Path,
        engine: Engine,
        page_markers: bool,
        dry_run: bool,
    ) -> Result<Value> {
        validate_output(output, false, "md")?;
        let id = self.open(input, None)?;
        let result = (|| {
            if dry_run {
                if !self.sources[&id].can_extract {
                    return Err(Error::new(
                        "PROTECTED_PDF",
                        "The PDF does not permit text extraction",
                        4,
                    ));
                }
                return Ok(
                    json!({"schema_version":"1","ok":true,"operation":"to-md","dry_run":true,"input":input,"output":output,"engine":engine,"page_count":self.workspace(id)?.pages.len()}),
                );
            }
            self.markdown_with_engine(
                &self.workspace(id)?.pages,
                output,
                false,
                page_markers,
                engine,
            )
        })();
        self.workspaces.remove(&id);
        self.collect_sources();
        result
    }
    pub fn workspace(&self, id: Id) -> Result<&Workspace> {
        self.workspaces
            .get(&id)
            .ok_or_else(|| Error::argument("Document is no longer open"))
    }
    pub fn markdown_to_pdf(
        &self,
        input: &Path,
        output: &Path,
        overwrite: bool,
        dry_run: bool,
    ) -> Result<Value> {
        let started = Instant::now();
        let output = validate_output(output, overwrite, "pdf")?;
        if input
            .extension()
            .and_then(|ext| ext.to_str())
            .is_none_or(|ext| {
                !ext.eq_ignore_ascii_case("md") && !ext.eq_ignore_ascii_case("markdown")
            })
        {
            return Err(Error::argument("Input must be a .md or .markdown file"));
        }
        let original = read_bounded(input, pagesplice_markdown::MAX_MARKDOWN_BYTES as u64)?;
        let markdown = std::str::from_utf8(&original)
            .map_err(|_| Error::argument("Markdown must be UTF-8"))?;
        let title = input
            .file_stem()
            .and_then(|name| name.to_str())
            .unwrap_or("Document");
        let rendered = pagesplice_markdown::to_pdf(markdown, title)
            .map_err(|error| Error::new("MARKDOWN_RENDER_FAILED", error, 7))?;
        let verified = self
            .pdfium
            .load_pdf_from_byte_slice(&rendered.bytes, None)
            .map_err(native)?;
        if verified.pages().len() as usize != rendered.page_count || rendered.page_count == 0 {
            return Err(Error::new(
                "VERIFICATION_FAILED",
                "Generated PDF page count does not match the layout",
                7,
            ));
        }
        for page in verified.pages().iter() {
            if page.text().map_err(native)?.all().trim().is_empty() {
                return Err(Error::new(
                    "VERIFICATION_FAILED",
                    "Generated PDF has no readable text",
                    7,
                ));
            }
        }
        let mut durability_warning = None;
        if !dry_run {
            let mut temp =
                tempfile::NamedTempFile::new_in(output.parent().unwrap()).map_err(io_write)?;
            temp.write_all(&rendered.bytes).map_err(io_write)?;
            temp.as_file().sync_all().map_err(io_write)?;
            if digest(&read_bounded(
                input,
                pagesplice_markdown::MAX_MARKDOWN_BYTES as u64,
            )?) != digest(&original)
            {
                return Err(Error::new(
                    "SOURCE_CHANGED",
                    "Markdown changed during conversion; no output was committed",
                    5,
                ));
            }
            durability_warning = commit_file(temp, &output, overwrite)?;
        }
        Ok(
            json!({"schema_version":"1", "ok":true, "operation":"from-md", "input":input, "output":output, "dry_run":dry_run, "page_count":rendered.page_count, "output_bytes":rendered.bytes.len(), "duration_ms":started.elapsed().as_millis(), "theme":"chartaab-print-v1", "font":"Alexandria", "warnings":rendered.warnings, "durability_warning":durability_warning}),
        )
    }
    fn workspace_mut(&mut self, id: Id) -> Result<&mut Workspace> {
        self.workspaces
            .get_mut(&id)
            .ok_or_else(|| Error::argument("Document is no longer open"))
    }
    pub fn view(&self, id: Id) -> Result<Value> {
        let w = self.workspace(id)?;
        let source = self
            .sources
            .get(&id)
            .ok_or_else(|| Error::argument("Source is missing"))?;
        Ok(serde_json::to_value(DocumentView {
            workspace: w,
            dirty: w.is_dirty(),
            can_undo: w.can_undo(),
            can_redo: w.can_redo(),
            signed: source.signed,
            can_edit: source.can_edit,
            can_extract: source.can_extract,
            can_annotate: source.can_annotate && source.can_edit && source.can_extract,
            can_add_images: source.can_modify && source.can_edit,
            encrypted: source.encrypted,
        })
        .expect("serializable document"))
    }
    fn source(&self, page: &PageRef) -> Result<&Source<'a>> {
        self.sources
            .get(&page.source_id)
            .ok_or_else(|| Error::new("SOURCE_MISSING", "A referenced source is unavailable", 8))
    }
    fn page(&self, id: Id, page_id: Id) -> Result<PageRef> {
        self.workspace(id)?
            .pages
            .iter()
            .find(|p| p.id == page_id)
            .cloned()
            .ok_or_else(|| Error::argument("Page is no longer in the document"))
    }
    fn editable(&self, id: Id) -> Result<()> {
        if !self.sources.get(&id).is_some_and(|s| s.can_edit) {
            return Err(Error::new(
                "PROTECTED_PDF",
                "The PDF does not permit page assembly",
                4,
            ));
        }
        Ok(())
    }
    fn insert_markdown_pages(
        &mut self,
        document_id: Id,
        pages: &[String],
        position: InsertPosition,
    ) -> Result<Value> {
        self.editable(document_id)?;
        if !valid_page_proposal(pages) {
            return Err(Error::argument(
                "Provide 1–5 sections of Markdown, up to 12 KiB in total",
            ));
        }
        let current = &self.workspace(document_id)?.pages;
        let at = match position {
            InsertPosition::Start => 0,
            InsertPosition::End => current.len(),
            InsertPosition::Before { page_id } | InsertPosition::After { page_id } => {
                let index = current
                    .iter()
                    .position(|page| page.id == page_id)
                    .ok_or_else(|| {
                        Error::argument(
                            "The destination page was removed. Choose another position.",
                        )
                    })?;
                index + usize::from(matches!(position, InsertPosition::After { .. }))
            }
        };
        let rendered = pagesplice_markdown::sections_to_pdf(pages)
            .map_err(|error| Error::new("MARKDOWN_RENDER_FAILED", error, 7))?;
        if rendered.page_count > 25 || current.len() + rendered.page_count > 10_000 {
            return Err(Error::argument(
                "The proposed content exceeds the page limit",
            ));
        }
        self.insert_generated_pages(document_id, at, rendered.bytes, "AI-generated pages")
    }

    fn insert_generated_pages(
        &mut self,
        document_id: Id,
        at: usize,
        bytes: Vec<u8>,
        name: &str,
    ) -> Result<Value> {
        let size = bytes.len() as u64 * 2; // PDFium owns one copy and export needs another.
        let used: u64 = self.sources.values().map(|source| source.size).sum();
        if used.saturating_add(size) > SOURCE_BUDGET {
            return Err(Error::new(
                "SOURCE_BUDGET",
                "Document memory is full. Close another PDF or insert fewer pages.",
                3,
            ));
        }
        let document = self
            .pdfium
            .load_pdf_from_byte_vec(bytes.clone(), None)
            .map_err(native)?;
        let source_id = Id::new_v4();
        let pages: Vec<_> = document
            .pages()
            .iter()
            .enumerate()
            .map(|(index, page)| {
                PageRef::new(
                    source_id,
                    index as u16,
                    page.width().value,
                    page.height().value,
                )
            })
            .collect();
        self.workspace_mut(document_id)?.insert(at, &pages)?;
        self.sources.insert(
            source_id,
            Source {
                document,
                path: PathBuf::from(name),
                sha256: digest(&bytes),
                size,
                generated: Some(bytes),
                signed: false,
                can_edit: true,
                can_extract: true,
                can_annotate: true,
                can_modify: true,
                encrypted: false,
            },
        );
        self.collect_sources();
        self.view(document_id)
    }
    fn render_image(&self, page: &PageRef, width: i32) -> Result<DynamicImage> {
        if !(64..=2400).contains(&width) {
            return Err(Error::argument("Render width must be 64–2400 pixels"));
        }
        let source = self.source(page)?;
        let native_page = source
            .document
            .pages()
            .get(i32::from(page.source_index))
            .map_err(native)?;
        let height =
            width as f64 * native_page.height().value as f64 / native_page.width().value as f64;
        if !height.is_finite()
            || height <= 0.
            || height > 8192.
            || height * width as f64 > 16_000_000.
        {
            return Err(Error::new(
                "RENDER_LIMIT",
                "This page exceeds the render pixel budget. Try a smaller zoom.",
                4,
            ));
        }
        native_page
            .render_with_config(
                &PdfRenderConfig::new()
                    .set_target_width(width)
                    .set_maximum_height(8192),
            )
            .map_err(native)?
            .as_image()
            .map_err(native)
    }
    pub fn render(&mut self, page: &PageRef, width: i32) -> Result<String> {
        let key = format!("{}:{}:{width}", page.source_id, page.source_index);
        if let Some(position) = self.cache.iter().position(|(k, _)| *k == key) {
            let entry = self.cache.remove(position).expect("cache position");
            let result = entry.1.clone();
            self.cache.push_back(entry);
            return Ok(result);
        }
        let mut bytes = Cursor::new(vec![]);
        self.render_image(page, width)?
            .write_to(&mut bytes, ImageFormat::Png)
            .map_err(io_write)?;
        let data = format!(
            "data:image/png;base64,{}",
            STANDARD.encode(bytes.into_inner())
        );
        while self.cache_size + data.len() > CACHE_BUDGET {
            if let Some((_, value)) = self.cache.pop_front() {
                self.cache_size -= value.len();
            } else {
                break;
            }
        }
        if data.len() <= CACHE_BUDGET {
            self.cache_size += data.len();
            self.cache.push_back((key, data.clone()));
        }
        Ok(data)
    }
    pub fn text(&self, page: &PageRef) -> Result<String> {
        let source = self.source(page)?;
        if !source.can_extract {
            return Err(Error::new(
                "PROTECTED_PDF",
                "The PDF does not permit text extraction",
                4,
            ));
        }
        Ok(source
            .document
            .pages()
            .get(i32::from(page.source_index))
            .map_err(native)?
            .text()
            .map_err(native)?
            .all())
    }
    fn validated_source_bytes(&self, plan: &[PageRef]) -> Result<HashMap<Id, Vec<u8>>> {
        let mut files = HashMap::new();
        let ids: HashSet<_> = plan.iter().map(|p| p.source_id).collect();
        for id in ids {
            let source = self
                .sources
                .get(&id)
                .ok_or_else(|| Error::new("SOURCE_MISSING", "A referenced source is missing", 8))?;
            if let Some(bytes) = &source.generated {
                files.insert(id, bytes.clone());
                continue;
            }
            if fs::metadata(&source.path).map_err(io_read)?.len() != source.size {
                return Err(Error::new(
                    "SOURCE_CHANGED",
                    "A source PDF changed on disk. Reopen it before exporting; the edit plan was retained.",
                    8,
                ));
            }
            let bytes = read_bounded(&source.path, source.size)?;
            if digest(&bytes) != source.sha256 {
                return Err(Error::new(
                    "SOURCE_CHANGED",
                    "A source PDF changed on disk. Reopen it before exporting; the current edit plan has been retained.",
                    8,
                ));
            }
            files.insert(id, bytes);
        }
        Ok(files)
    }
    fn validate_sources(&self, plan: &[PageRef]) -> Result<()> {
        self.validated_source_bytes(plan).map(|_| ())
    }
    fn compose_document(&self, plan: &[PageRef]) -> Result<PdfDocument<'a>> {
        let mut document = self.pdfium.create_new_pdf().map_err(native)?;
        // Import adjacent source ranges in one native call rather than one call
        // per page. Pure page-plan edits never touch native PDF content.
        let mut index = 0;
        while index < plan.len() {
            let first = &plan[index];
            let mut end = index + 1;
            while end < plan.len()
                && plan[end].source_id == first.source_id
                && u32::from(plan[end].source_index)
                    == u32::from(first.source_index) + (end - index) as u32
            {
                end += 1;
            }
            document
                .pages_mut()
                .copy_page_range_from_document(
                    &self.source(first)?.document,
                    i32::from(first.source_index)..=i32::from(plan[end - 1].source_index),
                    index as i32,
                )
                .map_err(native)?;
            index = end;
        }
        for (index, page) in plan.iter().enumerate() {
            if !page.highlights.is_empty() || !page.images.is_empty() {
                let mut output_page = document.pages().get(index as i32).map_err(native)?;
                let imported = output_page
                    .render_with_config(
                        &PdfRenderConfig::new()
                            .set_target_width(240)
                            .set_maximum_height(8192),
                    )
                    .map_err(native)?
                    .as_image()
                    .map_err(native)?
                    .into_rgba8();
                if imported != self.render_image(page, 240)?.into_rgba8() {
                    return Err(Error::new(
                        "FIDELITY_CHECK_FAILED",
                        "Page import changed the source appearance before applying edits",
                        8,
                    ));
                }
                annotations::write_highlights(&mut output_page, &page.highlights)?;
                self.write_images(&document, &mut output_page, &page.images)?;
            }
        }
        Ok(document)
    }

    fn ai_snapshot(&self, document_id: Id, page_ids: Option<Vec<Id>>) -> Result<Value> {
        let workspace = self.workspace(document_id)?;
        let plan: Vec<PageRef> = match page_ids {
            None => workspace.pages.clone(),
            Some(ids) => {
                if ids.is_empty()
                    || ids
                        .iter()
                        .any(|id| !workspace.pages.iter().any(|p| p.id == *id))
                {
                    return Err(Error::argument("Select pages from the current PDF"));
                }
                workspace
                    .pages
                    .iter()
                    .filter(|p| ids.contains(&p.id))
                    .cloned()
                    .collect()
            }
        };
        if plan.is_empty() || plan.len() > 100 {
            return Err(Error::argument(
                "Ask PDF supports 1–100 pages at a time. Select fewer pages.",
            ));
        }
        for page in &plan {
            if !self.source(page)?.can_extract {
                return Err(Error::new(
                    "PROTECTED_PDF",
                    "This PDF does not permit sharing its contents with AI",
                    4,
                ));
            }
        }
        self.validate_sources(&plan)?;
        let document = self.compose_document(&plan)?;
        let bytes = document.save_to_bytes().map_err(native)?;
        if bytes.len() > 12 * 1024 * 1024 {
            return Err(Error::argument(
                "Ask PDF supports PDFs up to 12 MB. Select fewer pages.",
            ));
        }
        self.validate_sources(&plan)?;
        // This value stays inside the native AI service, never in browser state or on disk.
        Ok(
            json!({"data":STANDARD.encode(&bytes), "page_ids":plan.iter().map(|p|p.id).collect::<Vec<_>>(), "bytes":bytes.len(), "name":workspace.name, "can_edit":self.editable(document_id).is_ok()}),
        )
    }

    fn ai_read_snapshot(
        &self,
        data: &str,
        page: Option<usize>,
        offset: usize,
        query: Option<&str>,
        image: bool,
    ) -> Result<Value> {
        if data.len() > 16 * 1024 * 1024 {
            return Err(Error::argument("PDF snapshot exceeds the upload limit"));
        }
        let bytes = STANDARD
            .decode(data)
            .map_err(|_| Error::argument("Invalid PDF snapshot"))?;
        if bytes.len() > 12 * 1024 * 1024 {
            return Err(Error::argument("PDF snapshot exceeds the upload limit"));
        }
        let document = self
            .pdfium
            .load_pdf_from_byte_vec(bytes, None)
            .map_err(native)?;
        let count = document.pages().len() as usize;
        if count == 0 || count > 100 {
            return Err(Error::argument("Invalid PDF snapshot page count"));
        }
        if image {
            let number = page
                .filter(|p| *p > 0 && *p <= count)
                .ok_or_else(|| Error::argument("Choose a page within the attached PDF"))?;
            let page = document.pages().get((number - 1) as i32).map_err(native)?;
            let rendered = page
                .render_with_config(
                    &PdfRenderConfig::new()
                        .set_target_width(1100)
                        .set_maximum_height(2200),
                )
                .map_err(native)?
                .as_image()
                .map_err(native)?
                .into_rgb8();
            let mut bytes = Cursor::new(vec![]);
            DynamicImage::ImageRgb8(rendered)
                .write_to(&mut bytes, ImageFormat::Jpeg)
                .map_err(io_write)?;
            return Ok(
                json!({"page":number,"image":format!("data:image/jpeg;base64,{}",STANDARD.encode(bytes.into_inner()))}),
            );
        }
        if let Some(query) = query {
            let query = query.trim();
            if query.is_empty() || query.len() > 256 {
                return Err(Error::argument("Search for 1–256 characters"));
            }
            let needle = query.to_lowercase();
            let mut matches = Vec::new();
            let mut truncated = false;
            'pages: for (index, page) in document.pages().iter().enumerate() {
                for line in page.text().map_err(native)?.all().lines() {
                    let lower = line.to_lowercase();
                    if let Some(found) = lower.find(&needle) {
                        if matches.len() >= 20 {
                            truncated = true;
                            break 'pages;
                        }
                        let mut start = found.saturating_sub(120).min(line.len());
                        while !line.is_char_boundary(start) {
                            start -= 1;
                        }
                        let excerpt = line[start..].chars().take(500).collect::<String>();
                        matches.push(json!({"page":index+1,"excerpt":excerpt}));
                    }
                }
            }
            return Ok(json!({"matches":matches,"truncated":truncated}));
        }
        let number = page
            .filter(|p| *p > 0 && *p <= count)
            .ok_or_else(|| Error::argument("Choose a page within the attached PDF"))?;
        let text = document
            .pages()
            .get((number - 1) as i32)
            .map_err(native)?
            .text()
            .map_err(native)?
            .all();
        let total = text.chars().count();
        if offset > total {
            return Err(Error::argument("Text offset is outside this page"));
        }
        let text = text.chars().skip(offset).take(24000).collect::<String>();
        let next = offset + text.chars().count();
        Ok(
            json!({"page":number,"text":text,"offset":offset,"next_offset":if next<total {Some(next)} else {None},"note":if total==0 {"No embedded text. Use view_pdf_page to inspect the page image."} else {"Embedded text from the exact attached PDF."}}),
        )
    }

    pub fn export(
        &self,
        plan: &[PageRef],
        output: &Path,
        overwrite: bool,
        acknowledge_signatures: bool,
    ) -> Result<Value> {
        let started = Instant::now();
        if plan.is_empty() {
            return Err(Error::argument(
                "Cannot save a zero-page PDF. Add pages or undo the deletion.",
            ));
        }
        if plan.len() > 10000 {
            return Err(Error::argument("Output exceeds the 10,000-page limit"));
        }
        self.validate_sources(plan)?;
        for page in plan {
            let source = self.source(page)?;
            if !page.images.is_empty() && !source.can_modify {
                return Err(Error::new(
                    "PROTECTED_PDF",
                    "A source does not permit changing page content",
                    4,
                ));
            }
            if !source.can_edit {
                return Err(Error::new(
                    "PROTECTED_PDF",
                    "A source does not permit page assembly",
                    4,
                ));
            }
            if source.signed && !acknowledge_signatures {
                return Err(Error::new(
                    "SIGNATURE_ACK_REQUIRED",
                    "Rewriting this PDF invalidates digital signatures. Explicit acknowledgement is required.",
                    8,
                ));
            }
        }
        let output = validate_output(output, overwrite, "pdf")?;
        let document = self.compose_document(plan)?;
        let mut temporary =
            tempfile::NamedTempFile::new_in(output.parent().unwrap()).map_err(io_write)?;
        let bytes = document.save_to_bytes().map_err(native)?;
        temporary.write_all(&bytes).map_err(io_write)?;
        temporary.as_file().sync_all().map_err(io_write)?;
        let candidate = self
            .pdfium
            .load_pdf_from_byte_vec(bytes, None)
            .map_err(native)?;
        if candidate.pages().len() as usize != plan.len() {
            return Err(Error::new(
                "FIDELITY_CHECK_FAILED",
                "Exported page count differs from the plan",
                8,
            ));
        }
        for (index, page) in plan.iter().enumerate() {
            let actual = candidate.pages().get(index as i32).map_err(native)?;
            let source = self
                .source(page)?
                .document
                .pages()
                .get(i32::from(page.source_index))
                .map_err(native)?;
            if (actual.width().value - source.width().value).abs() > 0.01
                || (actual.height().value - source.height().value).abs() > 0.01
                || actual.text().map_err(native)?.all() != source.text().map_err(native)?.all()
            {
                return Err(Error::new(
                    "FIDELITY_CHECK_FAILED",
                    format!("Page {} geometry or text differs after import", index + 1),
                    8,
                ));
            }
            let rendered = actual
                .render_with_config(
                    &PdfRenderConfig::new()
                        .set_target_width(240)
                        .set_maximum_height(8192),
                )
                .map_err(native)?
                .as_image()
                .map_err(native)?
                .into_rgba8();
            let expected = document
                .pages()
                .get(index as i32)
                .map_err(native)?
                .render_with_config(
                    &PdfRenderConfig::new()
                        .set_target_width(240)
                        .set_maximum_height(8192),
                )
                .map_err(native)?
                .as_image()
                .map_err(native)?
                .into_rgba8();
            let expected_annotations = source.annotations().len() + page.highlights.len();
            let image_count = |page: &PdfPage<'_>| {
                page.objects()
                    .iter()
                    .filter(|object| object.as_image_object().is_some())
                    .count()
            };
            if image_count(&actual) != image_count(&source) + page.images.len() {
                return Err(Error::new(
                    "FIDELITY_CHECK_FAILED",
                    "Exported images differ from the document plan",
                    8,
                ));
            }
            if actual.annotations().len() != expected_annotations {
                return Err(Error::new(
                    "FIDELITY_CHECK_FAILED",
                    "Exported annotations differ from the document plan",
                    8,
                ));
            }
            if rendered != expected
                || (page.highlights.is_empty()
                    && page.images.is_empty()
                    && rendered != self.render_image(page, 240)?.into_rgba8())
            {
                return Err(Error::new(
                    "FIDELITY_CHECK_FAILED",
                    format!("Page {} visual verification failed", index + 1),
                    8,
                ));
            }
        }
        drop(candidate);
        drop(document);
        self.validate_sources(plan)?;
        let durability_warning = commit_file(temporary, &output, overwrite)?;
        Ok(
            json!({ "schema_version":"1", "ok":true, "operation":"save", "output": output, "output_page_count":plan.len(), "duration_ms":started.elapsed().as_millis(),"durability_warning":durability_warning, "verification":["page_count","geometry","embedded_text","240px_visual_comparison"], "warnings":["Document-level bookmarks, tags, forms, encryption and signatures are not guaranteed to survive page import."] }),
        )
    }
    pub fn markdown(
        &self,
        plan: &[PageRef],
        output: &Path,
        overwrite: bool,
        page_markers: bool,
    ) -> Result<Value> {
        self.markdown_with_engine(plan, output, overwrite, page_markers, Engine::Fast)
    }
    pub fn markdown_with_engine(
        &self,
        plan: &[PageRef],
        output: &Path,
        overwrite: bool,
        page_markers: bool,
        engine: Engine,
    ) -> Result<Value> {
        let started = Instant::now();
        let output = validate_output(output, overwrite, "md")?;
        let bytes = self.validated_source_bytes(plan)?;
        for page in plan {
            if !self.source(page)?.can_extract {
                return Err(Error::new(
                    "PROTECTED_PDF",
                    "A source does not permit text extraction",
                    4,
                ));
            }
        }
        let conversion = match engine {
            Engine::Text => {
                let text = plan
                    .iter()
                    .map(|p| self.text(p))
                    .collect::<Result<Vec<_>>>()?;
                pagesplice_markdown::convert(&text, page_markers)
            }
            Engine::Fast => {
                let mut documents = HashMap::new();
                for (id, bytes) in bytes {
                    let source = &self.sources[&id];
                    // Export an already-unlocked document in memory. Passwords
                    // are neither retained nor forwarded to the converter.
                    let bytes = if source.encrypted {
                        // SaveAsCopy retains the source encryption dictionary.
                        // Normalize permitted content into a transient new PDF,
                        // so the converter needs no stored or forwarded password.
                        let mut plain = self.pdfium.create_new_pdf().map_err(native)?;
                        plain.pages_mut().append(&source.document).map_err(native)?;
                        plain.save_to_bytes().map_err(native)?
                    } else {
                        bytes
                    };
                    let document = StructuredDocument::from_bytes(bytes).map_err(|e| {
                        Error::new(
                            "CONVERSION_FAILED",
                            format!("PDF Oxide could not open this PDF: {e}. Try --engine text."),
                            7,
                        )
                    })?;
                    documents.insert(id, document);
                }
                let mut cache = HashMap::new();
                let mut pages = Vec::with_capacity(plan.len());
                for page in plan {
                    let key = (page.source_id, page.source_index);
                    if let std::collections::hash_map::Entry::Vacant(entry) = cache.entry(key) {
                        let markdown = documents[&page.source_id]
                            .page(page.source_index as usize)
                            .map_err(|e| {
                                Error::new(
                                    "CONVERSION_FAILED",
                                    format!("PDF Oxide conversion failed: {e}. Try --engine text."),
                                    7,
                                )
                            })?;
                        entry.insert(markdown);
                    }
                    pages.push(cache[&key].clone());
                }
                pagesplice_markdown::structured(&pages, page_markers)
            }
        };
        if conversion.markdown.trim().is_empty() {
            return Err(Error::new(
                "NO_TEXT_LAYER",
                "No embedded text was found. Optional OCR is needed; no Markdown output was written.",
                7,
            ));
        }
        let mut temp =
            tempfile::NamedTempFile::new_in(output.parent().unwrap()).map_err(io_write)?;
        let sources = plan
            .iter()
            .map(|page| {
                let source = &self.sources[&page.source_id];
                (
                    source
                        .path
                        .file_name()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .into_owned(),
                    page.source_index as usize + 1,
                )
            })
            .collect::<Vec<_>>();
        let markdown = pagesplice_markdown::with_provenance(&conversion, &sources);
        temp.write_all(markdown.as_bytes()).map_err(io_write)?;
        temp.as_file().sync_all().map_err(io_write)?;
        let durability_warning = commit_file(temp, &output, overwrite)?;
        Ok(
            json!({"schema_version":"1", "ok":true,"operation":"to-md","output":output,"engine":engine,"converter":if engine==Engine::Fast {"pdf_oxide"} else {"pdfium"},"converter_version":if engine==Engine::Fast {pagesplice_markdown::CONVERTER_VERSION} else {PDFIUM_VERSION},"duration_ms":started.elapsed().as_millis(),"durability_warning":durability_warning,"page_count":conversion.page_count,"ocr_used":false,"assets":[],"scanned_pages":conversion.scanned_pages,"warnings":conversion.warnings}),
        )
    }
    fn collect_sources(&mut self) {
        let mut keep: HashSet<_> = self.workspaces.keys().copied().collect();
        for workspace in self.workspaces.values() {
            keep.extend(workspace.referenced_sources());
        }
        keep.extend(self.clipboard.iter().map(|p| p.source_id));
        self.sources.retain(|id, _| keep.contains(id));
        self.cache.retain(|(key, _)| {
            key.split(':')
                .next()
                .and_then(|s| s.parse::<Id>().ok())
                .is_some_and(|id| keep.contains(&id))
        });
        self.cache_size = self.cache.iter().map(|(_, value)| value.len()).sum();
        let mut images = HashSet::new();
        for workspace in self.workspaces.values() {
            images.extend(workspace.referenced_images());
        }
        images.extend(
            self.clipboard
                .iter()
                .flat_map(|page| page.images.iter().map(|image| image.asset_id)),
        );
        self.image_assets.retain(|id, _| images.contains(id));
    }
    pub fn dispatch(&mut self, request: Request) -> Result<Value> {
        match request {
            Request::InsertImagePages {
                document_id,
                paths,
                at,
            } => self.insert_image_pages(document_id, &paths, at),
            Request::InsertMarkdownPages {
                document_id,
                pages,
                position,
            } => self.insert_markdown_pages(document_id, &pages, position),
            Request::AddImage {
                document_id,
                page_id,
                path,
            } => self.add_image(document_id, page_id, &path),
            Request::UpdateImage {
                document_id,
                page_id,
                image_id,
                rect,
            } => self.update_image(document_id, page_id, image_id, Some(rect)),
            Request::RemoveImage {
                document_id,
                page_id,
                image_id,
            } => self.update_image(document_id, page_id, image_id, None),
            Request::ImagePreview { asset_id } => self.image_preview(asset_id),
            Request::MarkdownToPdf {
                input,
                output,
                overwrite,
                dry_run,
            } => self.markdown_to_pdf(&input, &output, overwrite, dry_run),
            Request::ClearClipboard => {
                self.clipboard.clear();
                self.collect_sources();
                Ok(json!({"count":0}))
            }
            Request::Example => {
                let path = self
                    .library_path
                    .parent()
                    .and_then(Path::parent)
                    .ok_or_else(|| Error::argument("Sample resource path unavailable"))?
                    .join("examples/Getting started.pdf");
                let id = self.open(&path, None)?;
                self.view(id)
            }
            Request::Open { path, password } => {
                let id = self.open(&path, password.as_deref())?;
                self.view(id)
            }
            Request::Get { document_id } => self.view(document_id),
            Request::Close { document_id } => {
                self.workspaces.remove(&document_id);
                self.collect_sources();
                Ok(json!({"ok":true}))
            }
            Request::Render {
                document_id,
                page_id,
                width,
            } => {
                let page = self.page(document_id, page_id)?;
                Ok(json!({"data_url":self.render(&page,width)?}))
            }
            Request::Text {
                document_id,
                page_id,
            } => {
                let page = self.page(document_id, page_id)?;
                Ok(json!({"text":self.text(&page)?}))
            }
            Request::Search { document_id, query } => self.search(document_id, &query),
            Request::TextLayout {
                document_id,
                page_id,
            } => self.text_layout(document_id, page_id),
            Request::Highlight {
                document_id,
                page_id,
                start,
                end,
                color,
            } => self.highlight(document_id, page_id, start, end, color),
            Request::RemoveHighlight {
                document_id,
                page_id,
                highlight_id,
            } => {
                self.editable(document_id)?;
                let mut plan = self.workspace(document_id)?.pages.clone();
                let page = plan
                    .iter_mut()
                    .find(|page| page.id == page_id)
                    .ok_or_else(|| Error::argument("Page no longer exists"))?;
                page.highlights
                    .retain(|highlight| highlight.id != highlight_id);
                self.workspace_mut(document_id)?.commit(plan);
                self.view(document_id)
            }
            Request::Copy {
                document_id,
                page_ids,
            } => {
                let pages = self.workspace(document_id)?.selected(&page_ids)?;
                for page in &pages {
                    if !self.source(page)?.can_edit {
                        return Err(Error::new(
                            "PROTECTED_PDF",
                            "This source does not permit page copying",
                            4,
                        ));
                    }
                }
                self.clipboard = pages;
                self.collect_sources();
                Ok(json!({"count":self.clipboard.len()}))
            }
            Request::Paste { document_id, at } => {
                self.editable(document_id)?;
                let pages = self.clipboard.clone();
                if self.workspace(document_id)?.pages.len() + pages.len() > 10000 {
                    return Err(Error::argument("Paste exceeds the 10,000-page limit"));
                }
                self.workspace_mut(document_id)?.insert(at, &pages)?;
                self.collect_sources();
                self.view(document_id)
            }
            Request::Delete {
                document_id,
                page_ids,
            } => {
                self.editable(document_id)?;
                self.workspace_mut(document_id)?.delete(&page_ids)?;
                self.collect_sources();
                self.view(document_id)
            }
            Request::Move {
                document_id,
                page_ids,
                at,
            } => {
                self.editable(document_id)?;
                self.workspace_mut(document_id)?.move_pages(&page_ids, at)?;
                self.collect_sources();
                self.view(document_id)
            }
            Request::Undo { document_id } => {
                self.workspace_mut(document_id)?.undo();
                self.collect_sources();
                self.view(document_id)
            }
            Request::Redo { document_id } => {
                self.workspace_mut(document_id)?.redo();
                self.collect_sources();
                self.view(document_id)
            }
            Request::AiReadSnapshot {
                data,
                page,
                offset,
                query,
                image,
            } => self.ai_read_snapshot(&data, page, offset, query.as_deref(), image),
            Request::AiSnapshot {
                document_id,
                page_ids,
            } => self.ai_snapshot(document_id, page_ids),
            Request::Save {
                document_id,
                output,
                overwrite,
                acknowledge_signatures,
            } => {
                let report = self.export(
                    &self.workspace(document_id)?.pages,
                    &output,
                    overwrite,
                    acknowledge_signatures,
                )?;
                self.workspace_mut(document_id)?.mark_saved();
                Ok(json!({"document":self.view(document_id)?,"report":report}))
            }
            Request::Markdown {
                document_id,
                output,
                overwrite,
                page_markers,
                engine,
            } => self.markdown_with_engine(
                &self.workspace(document_id)?.pages,
                &output,
                overwrite,
                page_markers,
                engine,
            ),
            Request::Doctor => Ok(
                json!({"schema_version":"1","ok":true,"version":VERSION,"pdfium_version":PDFIUM_VERSION,"pdfium_path":self.library_path,"platform":std::env::consts::OS,"architecture":std::env::consts::ARCH,"markdown_converter":"pdf_oxide","markdown_converter_version":pagesplice_markdown::CONVERTER_VERSION,"markdown_engines":["fast","text"],"mcp_available":true,"markdown_to_pdf_available":true,"print_theme":"chartaab-print-v1","accurate_engine_available":false,"render_cache_budget_bytes":CACHE_BUDGET,"source_bytes":self.sources.values().map(|s|s.size).sum::<u64>(),"source_count":self.sources.len(),"render_cache_bytes":self.cache_size,"image_asset_count":self.image_assets.len(),"image_asset_bytes":self.image_assets.values().map(placed_images::ImageAsset::bytes).sum::<usize>(),"image_asset_budget_bytes":placed_images::ASSET_BUDGET}),
            ),
            Request::FileInfo { input } => self.file_info(&input, None),
            Request::FileEdit { edit } => self.file_edit(edit, None),
            Request::ConvertFile {
                input,
                output,
                engine,
                page_markers,
                dry_run,
            } => self.convert_file(&input, &output, engine, page_markers, dry_run),
        }
    }
}

pub fn validate_output(output: &Path, overwrite: bool, extension: &str) -> Result<PathBuf> {
    if output
        .extension()
        .and_then(|s| s.to_str())
        .is_none_or(|s| !s.eq_ignore_ascii_case(extension))
    {
        return Err(Error::argument(format!(
            "Output must have a .{extension} extension"
        )));
    }
    let absolute = if output.is_absolute() {
        output.to_owned()
    } else {
        std::env::current_dir().map_err(io_read)?.join(output)
    };
    let parent = absolute
        .parent()
        .ok_or_else(|| Error::argument("Output has no parent directory"))?
        .canonicalize()
        .map_err(io_write)?;
    let path = parent.join(
        absolute
            .file_name()
            .ok_or_else(|| Error::argument("Output has no filename"))?,
    );
    if let Ok(metadata) = fs::symlink_metadata(&path) {
        if metadata.file_type().is_symlink() || !metadata.is_file() {
            return Err(Error::new(
                "UNSAFE_OUTPUT",
                "Output must be a regular file, not a symlink or directory",
                5,
            ));
        }
        if !overwrite {
            return Err(Error::new(
                "OUTPUT_EXISTS",
                "Output already exists. Choose a new path or explicitly allow overwrite.",
                5,
            ));
        }
    }
    Ok(path)
}

fn commit_file(
    temp: tempfile::NamedTempFile,
    output: &Path,
    overwrite: bool,
) -> Result<Option<String>> {
    if overwrite {
        temp.persist(output).map_err(io_write)?;
    } else {
        temp.persist_noclobber(output).map_err(io_write)?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    if let Err(error) = fs::File::open(output.parent().unwrap()).and_then(|f| f.sync_all()) {
        // The file has committed. A durability limitation is not a failed write.
        return Ok(Some(format!(
            "Output was saved, but syncing its directory failed: {error}"
        )));
    }
    // macOS save panels may grant the chosen file without directory-read
    // access. Reopening its parent can block on a TCC consent request after
    // the file has already committed. File data was synced before persist.
    #[cfg(target_os = "macos")]
    {
        Ok(Some("File data was flushed and atomically committed. Parent-directory durability is not verified on macOS.".into()))
    }
    #[cfg(not(target_os = "macos"))]
    {
        Ok(None)
    }
}

type Reply = mpsc::Sender<Result<Value>>;
#[derive(Clone)]
pub struct Worker {
    sender: mpsc::SyncSender<(Request, Reply)>,
}

impl Worker {
    pub fn spawn(resource_directory: Option<PathBuf>) -> Result<Self> {
        let (sender, receiver) = mpsc::sync_channel::<(Request, Reply)>(32);
        let (ready_tx, ready_rx) = mpsc::channel();
        std::thread::Builder::new()
            .name("pagesplice-pdfium".into())
            .spawn(move || {
                let (pdfium, path) = match load_pdfium(resource_directory.as_deref()) {
                    Ok(v) => v,
                    Err(e) => {
                        let _ = ready_tx.send(Err(e));
                        return;
                    }
                };
                let mut service = Service::new(&pdfium, path);
                let _ = ready_tx.send(Ok(()));
                while let Ok((request, reply)) = receiver.recv() {
                    let _ = reply.send(service.dispatch(request));
                }
            })
            .map_err(io_read)?;
        ready_rx
            .recv()
            .map_err(|_| Error::new("ENGINE_STOPPED", "PDF engine failed to initialize", 6))??;
        Ok(Self { sender })
    }
    pub fn request(&self, request: Request) -> Result<Value> {
        let (tx, rx) = mpsc::channel();
        self.sender.try_send((request, tx)).map_err(|_| {
            Error::new(
                "ENGINE_BUSY",
                "PDF request queue is full or stopped. Try again.",
                3,
            )
        })?;
        // Do not return a timeout while a queued mutation can still commit later.
        rx.recv().map_err(|_| {
            Error::new(
                "ENGINE_STOPPED",
                "PDF engine stopped before completing the operation",
                3,
            )
        })?
    }
}
