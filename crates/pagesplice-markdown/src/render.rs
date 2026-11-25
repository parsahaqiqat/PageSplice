//! Bounded CommonMark layout and native PDF writing. No HTML execution or asset I/O.
use pdf_oxide::{
    geometry::Rect,
    writer::{EmbeddedFont, PdfWriter, PdfWriterConfig},
};
use pulldown_cmark::{Event, Options, Parser, Tag, TagEnd};
use serde_json::Value;
use std::{collections::HashMap, sync::OnceLock};

const REGULAR: &[u8] = include_bytes!("../assets/Alexandria-Regular.ttf");
const SEMIBOLD: &[u8] = include_bytes!("../assets/Alexandria-SemiBold.ttf");
const PAGE_W: f32 = 595.276;
const PAGE_H: f32 = 841.89;
const MARGIN: f32 = 48.;
const BOTTOM: f32 = 64.;
const CONTENT_HEIGHT: f32 = PAGE_H - MARGIN - BOTTOM;
const FIT_EPSILON: f32 = 0.01;
const MAX_PAGES: usize = 2000;
pub const MAX_MARKDOWN_BYTES: usize = 4 * 1024 * 1024;

type Rgb = [f32; 3];
struct PrintTheme {
    ink: Rgb,
    muted: Rgb,
    accent: Rgb,
    link: Rgb,
    line: Rgb,
    raised: Rgb,
    body: f32,
    headings: [f32; 6],
    caption: f32,
    leading: f32,
    heading_leading: f32,
}
fn theme() -> &'static PrintTheme {
    static THEME: OnceLock<PrintTheme> = OnceLock::new();
    THEME.get_or_init(|| {
        let tokens: Value = serde_json::from_str(include_str!("../../../design/tokens.json"))
            .expect("committed tokens");
        let color = |path: &str| {
            let value = tokens
                .pointer(path)
                .and_then(Value::as_array)
                .expect("RGB token");
            [
                value[0].as_f64().unwrap() as f32,
                value[1].as_f64().unwrap() as f32,
                value[2].as_f64().unwrap() as f32,
            ]
        };
        let size = |name: &str| {
            tokens["size"][name]["$value"]["value"]
                .as_f64()
                .expect("size token") as f32
                * 0.75
        };
        PrintTheme {
            ink: color("/palette/ink/$value/components"),
            muted: color("/color/muted/$value/components"),
            accent: color("/palette/orange/base/$value/components"),
            link: color("/palette/orange/ink/$value/components"),
            line: color("/color/line/$value/components"),
            raised: color("/color/raised/$value/components"),
            body: size("body"),
            caption: size("caption"),
            leading: tokens["leading"]["ui"]["$value"].as_f64().unwrap() as f32,
            heading_leading: tokens["leading"]["tight"]["$value"].as_f64().unwrap() as f32,
            headings: [
                size("title-1"),
                size("title-2"),
                size("title-3"),
                size("title-4"),
                size("body-large"),
                size("body"),
            ],
        }
    })
}

#[derive(Clone, Default)]
struct Span {
    text: String,
    bold: bool,
    strike: bool,
    code: bool,
    link: Option<String>,
}
#[derive(Clone, Copy, Default)]
enum Kind {
    #[default]
    Paragraph,
    Heading(usize),
    Code,
    Quote,
    List,
    Rule,
}
#[derive(Default)]
struct Block {
    spans: Vec<Span>,
    kind: Kind,
    indent: usize,
    table: Vec<Vec<Vec<Span>>>,
    item_path: Vec<usize>,
}
fn flush(block: &mut Block, output: &mut Vec<Block>, items: &[usize]) {
    if !block.spans.is_empty() || !block.table.is_empty() || matches!(block.kind, Kind::Rule) {
        block.item_path = items.to_vec();
        output.push(std::mem::take(block));
    }
}
fn blocks(markdown: &str) -> (Vec<Block>, Vec<String>) {
    let mut output = vec![];
    let mut block = Block::default();
    let mut bold = 0;
    let mut strike = 0;
    let mut quote = 0;
    let mut lists: Vec<Option<u64>> = vec![];
    let mut items = vec![];
    let mut item_id = 0;
    let mut link = None;
    let mut image = false;
    let mut table = false;
    let mut row = vec![];
    let mut cell = vec![];
    let mut warnings = vec![];
    let mut metadata = false;
    for event in Parser::new_ext(
        markdown,
        Options::ENABLE_TABLES
            | Options::ENABLE_TASKLISTS
            | Options::ENABLE_STRIKETHROUGH
            | Options::ENABLE_FOOTNOTES
            | Options::ENABLE_YAML_STYLE_METADATA_BLOCKS,
    ) {
        if matches!(&event, Event::Start(Tag::MetadataBlock(_))) {
            metadata = true;
            continue;
        }
        if matches!(&event, Event::End(TagEnd::MetadataBlock(_))) {
            metadata = false;
            continue;
        }
        if metadata {
            continue;
        }
        let is_inline_code = matches!(&event, Event::Code(_));
        match event {
            Event::Start(Tag::Heading { level, .. }) => {
                flush(&mut block, &mut output, &items);
                block.kind = Kind::Heading(level as usize);
            }
            Event::Start(Tag::Paragraph) => {
                if !matches!(block.kind, Kind::List) {
                    flush(&mut block, &mut output, &items);
                    block.kind = if quote > 0 {
                        Kind::Quote
                    } else {
                        Kind::Paragraph
                    };
                    block.indent = lists.len();
                }
            }
            Event::Start(Tag::CodeBlock(_)) => {
                flush(&mut block, &mut output, &items);
                block.kind = Kind::Code;
            }
            Event::Start(Tag::BlockQuote(_)) => {
                flush(&mut block, &mut output, &items);
                quote += 1;
            }
            Event::End(TagEnd::BlockQuote(_)) => {
                flush(&mut block, &mut output, &items);
                quote -= 1;
            }
            Event::Start(Tag::List(start)) => {
                flush(&mut block, &mut output, &items);
                lists.push(start);
            }
            Event::End(TagEnd::List(_)) => {
                flush(&mut block, &mut output, &items);
                lists.pop();
            }
            Event::Start(Tag::Item) => {
                flush(&mut block, &mut output, &items);
                item_id += 1;
                items.push(item_id);
                block.kind = Kind::List;
                block.indent = lists.len().saturating_sub(1);
                let marker = if let Some(Some(n)) = lists.last_mut() {
                    let s = format!("{n}. ");
                    *n += 1;
                    s
                } else {
                    "• ".into()
                };
                block.spans.push(Span {
                    text: marker,
                    ..Default::default()
                });
            }
            Event::End(TagEnd::Item) => {
                flush(&mut block, &mut output, &items);
                items.pop();
            }
            Event::End(TagEnd::Paragraph | TagEnd::Heading(_) | TagEnd::CodeBlock) => {
                flush(&mut block, &mut output, &items)
            }
            Event::Start(Tag::Strong) => bold += 1,
            Event::End(TagEnd::Strong) => bold -= 1,
            Event::Start(Tag::Strikethrough) => strike += 1,
            Event::End(TagEnd::Strikethrough) => strike -= 1,
            Event::Start(Tag::Link { dest_url, .. }) => link = Some(dest_url.to_string()),
            Event::End(TagEnd::Link) => link = None,
            Event::Start(Tag::Image { .. }) => {
                image = true;
                warnings.push(
                    "Images are represented by their alt text; no files or URLs are loaded.".into(),
                );
            }
            Event::End(TagEnd::Image) => image = false,
            Event::Start(Tag::Table(_)) => {
                flush(&mut block, &mut output, &items);
                table = true;
            }
            Event::Start(Tag::TableHead | Tag::TableRow) => row.clear(),
            Event::Start(Tag::TableCell) => cell.clear(),
            Event::End(TagEnd::TableCell) => row.push(std::mem::take(&mut cell)),
            Event::End(TagEnd::TableHead | TagEnd::TableRow) => {
                block.table.push(std::mem::take(&mut row))
            }
            Event::End(TagEnd::Table) => {
                table = false;
                flush(&mut block, &mut output, &items);
            }
            Event::Rule => {
                flush(&mut block, &mut output, &items);
                block.kind = Kind::Rule;
                flush(&mut block, &mut output, &items);
            }
            Event::Html(text) | Event::InlineHtml(text) => {
                if !text.trim_start().starts_with("<!--") {
                    warnings.push("Raw HTML is omitted; it is never executed.".into());
                }
            }
            Event::Text(text) | Event::Code(text) => {
                let is_code = is_inline_code;
                let text = if image {
                    format!("[Image: {text}]")
                } else {
                    text.to_string()
                };
                let span = Span {
                    text,
                    bold: bold > 0,
                    strike: strike > 0,
                    code: is_code || matches!(block.kind, Kind::Code),
                    link: link.clone(),
                };
                if table {
                    cell.push(span);
                } else {
                    block.spans.push(span);
                }
            }
            Event::SoftBreak | Event::HardBreak => {
                let span = Span {
                    text: if matches!(event, Event::HardBreak) {
                        "\n"
                    } else {
                        " "
                    }
                    .into(),
                    code: matches!(event, Event::HardBreak),
                    ..Default::default()
                };
                if table {
                    cell.push(span)
                } else {
                    block.spans.push(span)
                }
            }
            Event::TaskListMarker(checked) => block.spans.push(Span {
                text: if checked { "[x] " } else { "[ ] " }.into(),
                ..Default::default()
            }),
            Event::FootnoteReference(label) => block.spans.push(Span {
                text: format!("[{label}]"),
                ..Default::default()
            }),
            Event::Start(Tag::FootnoteDefinition(label)) => {
                flush(&mut block, &mut output, &items);
                block.spans.push(Span {
                    text: format!("[{label}] "),
                    ..Default::default()
                });
                block.kind = Kind::List;
            }
            Event::End(TagEnd::FootnoteDefinition) => flush(&mut block, &mut output, &items),
            Event::Start(Tag::Emphasis) => {
                warnings.push("Italic emphasis uses the regular Alexandria face.".into())
            }
            _ => {}
        }
    }
    flush(&mut block, &mut output, &items);
    warnings.sort();
    warnings.dedup();
    (output, warnings)
}

#[derive(Clone)]
struct Run {
    text: String,
    width: f32,
    size: f32,
    face: usize,
    strike: bool,
    color: Rgb,
    link: Option<String>,
}
#[derive(Default)]
struct Line {
    runs: Vec<Run>,
    width: f32,
}
struct Fonts {
    regular: EmbeddedFont,
    bold: EmbeddedFont,
}
impl Fonts {
    fn new() -> Result<Self, String> {
        Ok(Self {
            regular: EmbeddedFont::from_data(Some("Alexandria-Regular".into()), REGULAR.to_vec())?,
            bold: EmbeddedFont::from_data(Some("Alexandria-SemiBold".into()), SEMIBOLD.to_vec())?,
        })
    }
    fn run(&self, text: String, span: &Span, size: f32, heading: bool) -> Result<Run, String> {
        let face = if span.code && text.is_ascii() {
            2
        } else if span.bold || heading {
            1
        } else {
            0
        };
        let font = if face == 1 { &self.bold } else { &self.regular };
        if face != 2 {
            if let Some(ch) = text.chars().find(|ch| {
                !ch.is_whitespace() && font.glyph_id(*ch as u32).is_none_or(|id| id == 0)
            }) {
                return Err(format!(
                    "Alexandria has no glyph for U+{:04X}. This print profile supports the supplied font’s characters; no PDF was written.",
                    ch as u32
                ));
            }
            if text
                .chars()
                .any(|ch| matches!(ch as u32, 0x0590..=0x08ff | 0xfb1d..=0xfefc))
            {
                return Err("Complex-script shaping is not available in the lightweight English print profile.".into());
            }
        }
        let width = if face == 2 {
            text.chars().count() as f32 * size * 0.6
        } else {
            font.text_width(&text, size)
        };
        Ok(Run {
            text,
            width,
            size,
            face,
            strike: span.strike,
            color: if span.link.is_some() {
                theme().link
            } else {
                theme().ink
            },
            link: span.link.clone(),
        })
    }
    fn wrap(
        &self,
        spans: &[Span],
        width: f32,
        size: f32,
        heading: bool,
        code: bool,
    ) -> Result<Vec<Line>, String> {
        let mut lines = vec![];
        let mut line = Line::default();
        for span in spans {
            let mut token = String::new();
            let mut whitespace = false;
            let normalized = span.text.replace('\t', "    ");
            let mut pieces = vec![];
            for ch in normalized.chars() {
                if ch == '\n' && (code || span.code) {
                    if !token.is_empty() {
                        pieces.push(std::mem::take(&mut token));
                    }
                    pieces.push("\n".into());
                    continue;
                }
                let space = ch.is_whitespace();
                if space != whitespace && !token.is_empty() {
                    pieces.push(std::mem::take(&mut token));
                }
                whitespace = space;
                if code || !space || token.is_empty() {
                    token.push(if space && !code { ' ' } else { ch });
                }
            }
            if !token.is_empty() {
                pieces.push(token);
            }
            for piece in pieces {
                if piece == "\n" {
                    lines.push(std::mem::take(&mut line));
                    continue;
                }
                if !code && piece.trim().is_empty() && line.runs.is_empty() {
                    continue;
                }
                let run = self.run(piece, span, size, heading)?;
                if line.width + run.width > width && !line.runs.is_empty() {
                    lines.push(std::mem::take(&mut line));
                }
                if run.width > width {
                    // Split long URLs/identifiers without dropping or inventing characters.
                    for ch in run.text.chars() {
                        let part = self.run(ch.to_string(), span, size, heading)?;
                        if line.width + part.width > width && !line.runs.is_empty() {
                            lines.push(std::mem::take(&mut line));
                        }
                        line.width += part.width;
                        line.runs.push(part);
                    }
                } else if code || !run.text.trim().is_empty() || !line.runs.is_empty() {
                    line.width += run.width;
                    line.runs.push(run);
                }
            }
        }
        if !line.runs.is_empty() {
            lines.push(line);
        }
        Ok(lines)
    }
}

enum Draw {
    Text {
        x: f32,
        y: f32,
        run: Run,
    },
    Rect {
        x: f32,
        y: f32,
        width: f32,
        height: f32,
        color: Rgb,
    },
    Link {
        x: f32,
        y: f32,
        width: f32,
        height: f32,
        url: String,
    },
}

struct PreparedTable {
    header: Vec<Vec<Line>>,
    rows: Vec<Vec<Vec<Line>>>,
    row_heights: Vec<f32>,
    header_height: f32,
    width: f32,
    leading: f32,
}
enum Content {
    Text {
        lines: Vec<Line>,
        inset: f32,
        width: f32,
        leading: f32,
    },
    Table(PreparedTable),
    Rule,
}
struct PreparedBlock {
    content: Content,
    kind: Kind,
    before: f32,
    after: f32,
    item_path: Vec<usize>,
}
impl PreparedBlock {
    fn keeps_with_next(&self) -> bool {
        matches!(self.kind, Kind::Heading(_) | Kind::Rule)
    }
    fn height(&self) -> f32 {
        self.before
            + match &self.content {
                Content::Text { lines, leading, .. } => lines.len() as f32 * leading,
                Content::Table(table) => {
                    table.header_height + table.row_heights.iter().sum::<f32>()
                }
                Content::Rule => 24.,
            }
    }
    fn advance(&self) -> f32 {
        self.height() + self.after
    }
    fn first_fragment(&self) -> f32 {
        self.before
            + match &self.content {
                Content::Text { lines, leading, .. } => lines.len().min(2) as f32 * leading,
                Content::Table(table) => {
                    table.header_height + table.row_heights.first().copied().unwrap_or(0.)
                }
                Content::Rule => 24.,
            }
    }
}

/// Compute keep-together reservations in linear time (heading depth is at most six).
/// A short section includes its nested subsections; long sections reserve a useful
/// first block instead. List item ranges include all their paragraphs/nested items.
fn keep_heights(blocks: &[PreparedBlock]) -> Vec<f32> {
    let mut prefix = vec![0_f64];
    let mut groups = HashMap::<usize, (usize, usize)>::new();
    for (index, block) in blocks.iter().enumerate() {
        prefix.push(prefix.last().unwrap() + f64::from(block.advance()));
        for id in &block.item_path {
            groups
                .entry(*id)
                .and_modify(|range| range.1 = index + 1)
                .or_insert((index, index + 1));
        }
    }
    let range_height = |start: usize, end: usize| {
        (prefix[end] - prefix[start] - f64::from(blocks[end - 1].after)) as f32
    };
    let mut keep: Vec<_> = blocks
        .iter()
        .map(|block| {
            if block.height() <= CONTENT_HEIGHT {
                block.height()
            } else {
                block.first_fragment()
            }
        })
        .collect();
    for (start, end) in groups.into_values() {
        let height = range_height(start, end);
        if height <= CONTENT_HEIGHT {
            keep[start] = keep[start].max(height);
        }
    }
    let mut section_ends = vec![blocks.len(); blocks.len()];
    let mut headings = Vec::<(usize, usize)>::new();
    for (index, block) in blocks.iter().enumerate() {
        if let Kind::Heading(level) = block.kind {
            while headings
                .last()
                .is_some_and(|(_, previous)| *previous >= level)
            {
                let (start, _) = headings.pop().unwrap();
                section_ends[start] = index;
            }
            headings.push((index, level));
        }
    }
    let mut first = vec![0.; blocks.len()];
    for index in (0..blocks.len()).rev() {
        let block = &blocks[index];
        first[index] = block.first_fragment();
        if block.keeps_with_next() {
            first[index] = block.height();
            if index + 1 < blocks.len() {
                first[index] = block.advance() + first[index + 1];
            }
            let section = if matches!(block.kind, Kind::Heading(_)) {
                range_height(index, section_ends[index])
            } else {
                f32::INFINITY
            };
            let reservation = if section <= CONTENT_HEIGHT {
                section
            } else if index + 1 < blocks.len() {
                let next = block.advance() + keep[index + 1];
                if next <= CONTENT_HEIGHT {
                    next
                } else {
                    first[index]
                }
            } else {
                block.height()
            };
            if reservation <= CONTENT_HEIGHT {
                keep[index] = keep[index].max(reservation);
            }
        }
    }
    keep
}

struct Layout {
    pages: Vec<Vec<Draw>>,
    y: f32,
    fonts: Fonts,
}
impl Layout {
    fn new() -> Result<Self, String> {
        Ok(Self {
            pages: vec![vec![]],
            y: PAGE_H - MARGIN,
            fonts: Fonts::new()?,
        })
    }
    fn ensure(&mut self, height: f32) -> Result<(), String> {
        if self.y - height < BOTTOM - FIT_EPSILON {
            self.next_page()?;
        }
        Ok(())
    }
    fn next_page(&mut self) -> Result<(), String> {
        if !self.pages.last().unwrap().is_empty() {
            if self.pages.len() >= MAX_PAGES {
                return Err("Markdown exceeds the 2,000-page print limit.".into());
            }
            self.pages.push(vec![]);
        }
        self.y = PAGE_H - MARGIN;
        Ok(())
    }
    fn rect(&mut self, x: f32, y: f32, width: f32, height: f32, color: Rgb) {
        self.pages.last_mut().unwrap().push(Draw::Rect {
            x,
            y,
            width,
            height,
            color,
        });
    }
    fn line(
        &mut self,
        line: Line,
        x: f32,
        leading: f32,
        background: bool,
        quote: bool,
        width: f32,
    ) -> Result<(), String> {
        self.ensure(leading)?;
        if background {
            self.rect(
                x - 8.,
                self.y - leading,
                width + 16.,
                leading,
                theme().raised,
            );
        }
        if quote {
            self.rect(x - 13., self.y - leading, 2., leading, theme().accent);
        }
        let mut at = x;
        for run in line.runs {
            let baseline = self.y - run.size;
            if let Some(url) = &run.link
                && (url.starts_with("https://")
                    || url.starts_with("http://")
                    || url.starts_with("mailto:"))
            {
                self.pages.last_mut().unwrap().push(Draw::Link {
                    x: at,
                    y: baseline - 2.,
                    width: run.width,
                    height: leading,
                    url: url.clone(),
                });
            }
            let run_width = run.width;
            if run.strike {
                self.rect(at, baseline + run.size * 0.32, run.width, 0.6, run.color);
            }
            self.pages.last_mut().unwrap().push(Draw::Text {
                x: at,
                y: baseline,
                run,
            });
            at += run_width;
        }
        self.y -= leading;
        Ok(())
    }
    fn prepare(&self, block: Block) -> Result<PreparedBlock, String> {
        if !block.table.is_empty() {
            return Ok(PreparedBlock {
                content: Content::Table(self.prepare_table(block.table)?),
                kind: block.kind,
                before: 0.,
                after: 12.,
                item_path: block.item_path,
            });
        }
        if matches!(block.kind, Kind::Rule) {
            return Ok(PreparedBlock {
                content: Content::Rule,
                kind: block.kind,
                before: 0.,
                after: 0.,
                item_path: block.item_path,
            });
        }
        let heading = matches!(block.kind, Kind::Heading(_));
        let size = match block.kind {
            Kind::Heading(n) => theme().headings[n - 1],
            Kind::Code => theme().body * 0.82,
            _ => theme().body,
        };
        let inset = match block.kind {
            Kind::Code | Kind::Quote => 14.,
            _ => 0.,
        } + (block.indent.min(8) as f32 * 16.);
        let width = PAGE_W
            - 2. * MARGIN
            - inset
            - if matches!(block.kind, Kind::Code) {
                14.
            } else {
                0.
            };
        let code = matches!(block.kind, Kind::Code);
        let lines = self.fonts.wrap(&block.spans, width, size, heading, code)?;
        let leading = size
            * if heading {
                theme().heading_leading
            } else {
                theme().leading
            };
        Ok(PreparedBlock {
            content: Content::Text {
                lines,
                inset,
                width,
                leading,
            },
            kind: block.kind,
            before: if heading { 12. } else { 0. },
            after: if heading { 10. } else { 9. },
            item_path: block.item_path,
        })
    }
    fn prepare_table(&self, rows: Vec<Vec<Vec<Span>>>) -> Result<PreparedTable, String> {
        let count = rows.iter().map(Vec::len).max().unwrap_or(1);
        if count > 12 {
            return Err(
                "Tables with more than 12 columns need a wider custom print layout.".into(),
            );
        }
        let width = (PAGE_W - 2. * MARGIN) / count as f32;
        let size = theme().body * 0.85;
        let leading = size * 1.5;
        let mut rows = rows.into_iter();
        let header = rows
            .next()
            .unwrap_or_default()
            .into_iter()
            .map(|spans| self.fonts.wrap(&spans, width - 16., size, true, false))
            .collect::<Result<Vec<_>, _>>()?;
        let height = |cells: &[Vec<Line>]| {
            cells.iter().map(Vec::len).max().unwrap_or(1).max(1) as f32 * leading + 14.
        };
        let header_height = height(&header);
        if header_height > CONTENT_HEIGHT {
            return Err(
                "A table header is taller than a page. Shorten the header before exporting.".into(),
            );
        }
        let mut prepared_rows = vec![];
        let mut row_heights = vec![];
        for row in rows {
            let cells = row
                .into_iter()
                .map(|spans| self.fonts.wrap(&spans, width - 16., size, false, false))
                .collect::<Result<Vec<_>, _>>()?;
            let row_height = height(&cells);
            if row_height + header_height > CONTENT_HEIGHT {
                return Err(
                    "A table row is taller than a page. Split the row before exporting.".into(),
                );
            }
            row_heights.push(row_height);
            prepared_rows.push(cells);
        }
        Ok(PreparedTable {
            header,
            rows: prepared_rows,
            row_heights,
            header_height,
            width,
            leading,
        })
    }
    fn document(&mut self, blocks: Vec<Block>) -> Result<(), String> {
        // Wrap once. Pagination reuses measured lines instead of remeasuring
        // every prospective section or repeatedly scanning the whole document.
        let blocks = blocks
            .into_iter()
            .map(|block| self.prepare(block))
            .collect::<Result<Vec<_>, _>>()?;
        let keep = keep_heights(&blocks);
        let mut follows_lead = false;
        for (block, reservation) in blocks.into_iter().zip(keep) {
            // A heading has already reserved its following content. If their
            // combined size exceeds a page, keeping the next block whole would
            // strand the heading; allow a safe fragment/row boundary instead.
            if !follows_lead {
                self.ensure(reservation)?;
            }
            let leads_next = block.keeps_with_next();
            self.block(block, follows_lead)?;
            follows_lead = leads_next;
        }
        Ok(())
    }
    fn block(&mut self, block: PreparedBlock, follows_lead: bool) -> Result<(), String> {
        let height = block.height();
        if height <= CONTENT_HEIGHT && !follows_lead {
            self.ensure(height)?;
        }
        self.y -= block.before;
        match block.content {
            Content::Rule => {
                self.y -= 10.;
                self.rect(MARGIN, self.y, PAGE_W - 2. * MARGIN, 1., theme().line);
                self.y -= 14.;
            }
            Content::Table(table) => {
                let mut started = false;
                for (cells, row_height) in table.rows.iter().zip(&table.row_heights) {
                    if !started || self.y - row_height < BOTTOM - FIT_EPSILON {
                        self.ensure(row_height + table.header_height)?;
                        self.table_row(&table.header, table.width, table.leading, true)?;
                        started = true;
                    }
                    self.table_row(cells, table.width, table.leading, false)?;
                }
                if !started {
                    self.ensure(table.header_height)?;
                    self.table_row(&table.header, table.width, table.leading, true)?;
                }
            }
            Content::Text {
                lines,
                inset,
                width,
                leading,
            } => {
                let mut remaining = lines.len();
                let mut lines = lines.into_iter();
                while remaining > 0 {
                    let available =
                        ((self.y - BOTTOM + FIT_EPSILON) / leading).max(0.).floor() as usize;
                    let mut count = remaining.min(available);
                    if count < remaining {
                        if count < 2 || (remaining - count == 1 && count < 3) {
                            self.next_page()?;
                            continue;
                        }
                        if remaining - count == 1 {
                            count -= 1;
                        }
                    }
                    for line in lines.by_ref().take(count) {
                        self.line(
                            line,
                            MARGIN + inset,
                            leading,
                            matches!(block.kind, Kind::Code),
                            matches!(block.kind, Kind::Quote),
                            width,
                        )?;
                    }
                    remaining -= count;
                    if remaining > 0 {
                        self.next_page()?;
                    }
                }
            }
        }
        self.y -= block.after;
        Ok(())
    }
    fn table_row(
        &mut self,
        cells: &[Vec<Line>],
        width: f32,
        leading: f32,
        is_header: bool,
    ) -> Result<(), String> {
        let height = cells.iter().map(Vec::len).max().unwrap_or(1).max(1) as f32 * leading + 14.;
        let top = self.y;
        if is_header {
            self.rect(
                MARGIN,
                top - height,
                PAGE_W - 2. * MARGIN,
                height,
                theme().raised,
            );
        }
        for (column, lines) in cells.iter().enumerate() {
            for (index, line) in lines.iter().enumerate() {
                self.y = top - 7. - index as f32 * leading;
                self.line(
                    Line {
                        runs: line.runs.clone(),
                        width: line.width,
                    },
                    MARGIN + column as f32 * width + 8.,
                    leading,
                    false,
                    false,
                    width - 16.,
                )?;
            }
        }
        for column in 0..=cells.len() {
            self.rect(
                MARGIN + column as f32 * width,
                top - height,
                0.5,
                height,
                theme().line,
            );
        }
        self.y = top - height;
        self.rect(MARGIN, self.y, PAGE_W - 2. * MARGIN, 0.5, theme().line);
        Ok(())
    }
}

pub struct RenderedPdf {
    pub bytes: Vec<u8>,
    pub page_count: usize,
    pub warnings: Vec<String>,
}
pub fn to_pdf(markdown: &str, title: &str) -> Result<RenderedPdf, String> {
    if markdown.len() > MAX_MARKDOWN_BYTES {
        return Err("Markdown exceeds the 4 MiB print limit.".into());
    }
    let (blocks, warnings) = blocks(markdown.trim_start_matches('\u{feff}'));
    if blocks.is_empty() {
        return Err("There is no printable Markdown content.".into());
    }
    let mut layout = Layout::new()?;
    layout.document(blocks)?;
    write_pdf(layout, title, warnings, false)
}

/// Each section starts on a new page and can continue onto later pages.
pub fn sections_to_pdf(sections: &[String]) -> Result<RenderedPdf, String> {
    if sections.is_empty() || sections.iter().map(String::len).sum::<usize>() > MAX_MARKDOWN_BYTES {
        return Err("Provide printable content within the 4 MiB print limit.".into());
    }
    let mut layout = Layout::new()?;
    let mut warnings = Vec::new();
    for section in sections {
        let (blocks, section_warnings) = blocks(section);
        if blocks.is_empty() {
            return Err("Each proposed page needs printable text.".into());
        }
        warnings.extend(section_warnings);
        layout.next_page()?;
        layout.document(blocks)?;
    }
    if layout.pages.iter().any(|page| {
        !page
            .iter()
            .any(|draw| matches!(draw, Draw::Text { run, .. } if !run.text.trim().is_empty()))
    }) {
        return Err("Each proposed page needs printable text.".into());
    }
    write_pdf(layout, "Proposed pages", warnings, true)
}

fn write_pdf(
    layout: Layout,
    title: &str,
    warnings: Vec<String>,
    inserted: bool,
) -> Result<RenderedPdf, String> {
    let mut writer = PdfWriter::with_config(PdfWriterConfig {
        title: Some(title.into()),
        creator: Some("PageSplice".into()),
        compress: true,
        ..Default::default()
    });
    let regular = writer.register_embedded_font(layout.fonts.regular);
    let bold = writer.register_embedded_font(layout.fonts.bold);
    let names = [regular, bold, "Courier".into()];
    let page_count = layout.pages.len();
    for (index, operations) in layout.pages.into_iter().enumerate() {
        let mut page = writer.add_page(PAGE_W, PAGE_H);
        for operation in operations {
            match operation {
                Draw::Rect {
                    x,
                    y,
                    width,
                    height,
                    color: [r, g, b],
                } => {
                    page.fill_rect_colored(x, y, width, height, r, g, b);
                }
                Draw::Text { x, y, run } => {
                    let [r, g, b] = run.color;
                    page.set_fill_color(r, g, b);
                    if run.face == 2 {
                        page.add_text(&run.text, x, y, &names[2], run.size);
                    } else {
                        page.add_embedded_text(&run.text, x, y, &names[run.face], run.size);
                    }
                }
                Draw::Link {
                    x,
                    y,
                    width,
                    height,
                    url,
                } => {
                    if !inserted {
                        page.link(Rect::new(x, y, width, height), url);
                    }
                }
            }
        }
        let [r, g, b] = theme().accent;
        page.draw_hline_colored(MARGIN, 44., 22., 2., r, g, b);
        let [r, g, b] = theme().muted;
        if !inserted {
            let footer = pdf_oxide::elements::TextContent::new(
                format!("{} / {}", index + 1, page_count),
                Rect::new(PAGE_W - MARGIN - 40., 40., 40., theme().caption),
                pdf_oxide::elements::FontSpec::new("Helvetica", theme().caption),
                pdf_oxide::elements::TextStyle {
                    color: pdf_oxide::layout::Color::new(r, g, b),
                    ..Default::default()
                },
            )
            .with_artifact_type(pdf_oxide::extractors::text::ArtifactType::Pagination(
                pdf_oxide::extractors::text::PaginationSubtype::PageNumber,
            ));
            page.add_element(&pdf_oxide::elements::ContentElement::Text(footer));
        }
        page.finish();
    }
    let bytes = writer.finish().map_err(|e| e.to_string())?;
    Ok(RenderedPdf {
        bytes,
        page_count,
        warnings,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn page_text(page: &[Draw]) -> String {
        page.iter()
            .filter_map(|draw| match draw {
                Draw::Text { run, .. } => Some(run.text.as_str()),
                _ => None,
            })
            .collect()
    }
    fn near_bottom(room: f32) -> Layout {
        let mut layout = Layout::new().unwrap();
        let (filler, _) = blocks("Earlier content");
        layout.document(filler).unwrap();
        layout.y = BOTTOM + room;
        layout
    }
    fn document_height(markdown: &str) -> f32 {
        let layout = Layout::new().unwrap();
        let prepared: Vec<_> = blocks(markdown)
            .0
            .into_iter()
            .map(|block| layout.prepare(block).unwrap())
            .collect();
        prepared.iter().map(PreparedBlock::advance).sum::<f32>() - prepared.last().unwrap().after
    }

    #[test]
    fn fresh_page_keeps_paragraphs_code_quotes_and_complete_list_items_intact() {
        for markdown in [
            format!("PARA_START {} PARA_END", "A paragraph with enough readable words to wrap over several lines. ".repeat(8)),
            "```text\nCODE_START\nsecond line\nthird line\nfourth line\nCODE_END\n```".into(),
            format!("> QUOTE_START {} QUOTE_END", "Keep this quotation together when a fresh page has enough space. ".repeat(7)),
            "- ITEM_START The first paragraph of this option.\n\n  Another paragraph belonging to the same option.\n\n  - A nested detail of this option.\n  - ITEM_END The final detail.\n".into(),
        ] {
            let height = document_height(&markdown);
            assert!(height < CONTENT_HEIGHT);
            let mut layout = near_bottom(height - 1.);
            layout.document(blocks(&markdown).0).unwrap();
            assert_eq!(layout.pages.len(), 2);
            assert_eq!(page_text(&layout.pages[0]), "Earlier content");
            for marker in ["PARA_START", "PARA_END", "CODE_START", "CODE_END", "QUOTE_START", "QUOTE_END", "ITEM_START", "ITEM_END"] {
                if markdown.contains(marker) { assert!(page_text(&layout.pages[1]).contains(marker), "{marker}"); }
            }
        }
    }

    #[test]
    fn short_sections_include_subsections_and_allow_an_exact_fit() {
        let markdown = "# SECTION_START\n\nThe first paragraph.\n\n## Nested heading\n\nA second paragraph.\n\n| Column | Detail |\n| --- | --- |\n| value | SECTION_END |\n";
        let height = document_height(markdown);
        for (room, expected_pages) in [(height, 1), (height - 1., 2)] {
            let mut layout = near_bottom(room);
            layout.document(blocks(markdown).0).unwrap();
            assert_eq!(layout.pages.len(), expected_pages);
            let last = page_text(layout.pages.last().unwrap());
            assert!(last.contains("SECTION_START") && last.contains("SECTION_END"));
        }
    }

    #[test]
    fn small_tables_move_whole_and_large_tables_break_only_between_rows() {
        let small = "| Header | Detail |\n| --- | --- |\n| ROW_START | First row |\n| middle | Second row |\n| ROW_END | Last row |\n";
        let mut layout = near_bottom(document_height(small) - 1.);
        layout.document(blocks(small).0).unwrap();
        assert_eq!(page_text(&layout.pages[0]), "Earlier content");
        let last = page_text(&layout.pages[1]);
        assert!(last.contains("Header") && last.contains("ROW_START") && last.contains("ROW_END"));

        let mut long = "| REPEATED_HEADER | Detail |\n| --- | --- |\n".to_string();
        for index in 0..100 {
            long.push_str(&format!("| ROW_{index:03} | A complete row |\n"));
        }
        let mut layout = near_bottom(150.);
        layout.document(blocks(&long).0).unwrap();
        assert!(layout.pages.len() > 2);
        for page in &layout.pages {
            assert!(page_text(page).contains("REPEATED_HEADER"));
        }
        let all: String = layout.pages.iter().map(|page| page_text(page)).collect();
        for index in 0..100 {
            assert_eq!(all.matches(&format!("ROW_{index:03}")).count(), 1);
        }
    }

    #[test]
    fn oversized_paragraphs_avoid_single_line_fragments_without_empty_pages() {
        let leading = theme().body * theme().leading;
        let full_lines = (CONTENT_HEIGHT / leading).floor() as usize;
        let markdown = (0..full_lines + 1)
            .map(|index| format!("LINE_{index:03}  \n"))
            .collect::<String>();
        let mut layout = Layout::new().unwrap();
        layout.document(blocks(&markdown).0).unwrap();
        assert_eq!(layout.pages.len(), 2);
        for page in &layout.pages {
            let count = page
                .iter()
                .filter(
                    |draw| matches!(draw, Draw::Text { run, .. } if run.text.starts_with("LINE_")),
                )
                .count();
            assert!(count >= 2, "A split paragraph must not strand one line");
        }
        let all: String = layout.pages.iter().map(|page| page_text(page)).collect();
        for index in 0..full_lines + 1 {
            assert_eq!(all.matches(&format!("LINE_{index:03}")).count(), 1);
        }
    }

    #[test]
    fn headings_stay_with_the_start_of_content_taller_than_a_page() {
        let markdown = format!(
            "## HEADING_MARKER\n\n{}",
            (0..100)
                .map(|index| format!("LONG_{index:03}  \n"))
                .collect::<String>()
        );
        let mut layout = near_bottom(65.);
        layout.document(blocks(&markdown).0).unwrap();
        let page = layout
            .pages
            .iter()
            .find(|page| page_text(page).contains("HEADING_MARKER"))
            .unwrap();
        assert!(page_text(page).contains("LONG_000") && page_text(page).contains("LONG_001"));
        assert!(layout.pages.iter().all(|page| !page.is_empty()));
    }

    #[test]
    fn heading_and_near_page_sized_paragraph_use_a_safe_shared_fragment() {
        let leading = theme().body * theme().leading;
        let count = (CONTENT_HEIGHT / leading).floor() as usize;
        let body = (0..count)
            .map(|index| format!("BODY_{index:03}  \n"))
            .collect::<String>();
        assert!(document_height(&body) <= CONTENT_HEIGHT);
        for separator in ["", "---\n\n"] {
            let markdown = format!("# Parent heading\n\n## Child heading\n\n{separator}{body}");
            let mut layout = Layout::new().unwrap();
            layout.document(blocks(&markdown).0).unwrap();
            let first = page_text(&layout.pages[0]);
            assert!(first.contains("Parent heading") && first.contains("Child heading"));
            assert!(first.contains("BODY_000") && first.contains("BODY_001"));
            assert_eq!(layout.pages.len(), 2);
            for page in &layout.pages {
                assert!(page.iter().filter(|draw| matches!(draw, Draw::Text { run, .. } if run.text.starts_with("BODY_"))).count() >= 2);
            }
        }
    }

    #[test]
    fn a_table_row_or_header_taller_than_a_page_fails_without_clipping() {
        let huge = "too much cell content ".repeat(3000);
        assert!(
            to_pdf(
                &format!("| Header | Detail |\n| --- | --- |\n| row | {huge} |\n"),
                "Oversized row"
            )
            .err()
            .unwrap()
            .contains("table row")
        );
        assert!(
            to_pdf(
                &format!("| {huge} | Detail |\n| --- | --- |\n"),
                "Oversized header"
            )
            .err()
            .unwrap()
            .contains("table header")
        );
    }
    #[test]
    fn pagination_keeps_text_inside_print_margins_and_repeats_table_headers() {
        let mut markdown = include_str!("../../../tests/fixtures/agent-notes.md").to_string();
        markdown.push_str("\n\n| Repeated header | Detail |\n| --- | --- |\n");
        for index in 0..120 {
            markdown.push_str(&format!(
                "| Row {index} | A readable table cell with enough words to wrap safely |\n"
            ));
        }
        let (blocks, _) = blocks(&markdown);
        let mut layout = Layout::new().unwrap();
        layout.document(blocks).unwrap();
        assert!(layout.pages.len() > 3);
        let mut headers = 0;
        for page in layout.pages {
            for draw in page {
                if let Draw::Text { x, y, run } = draw {
                    assert!(
                        x >= MARGIN - 0.1 && x + run.width <= PAGE_W - MARGIN + 0.1,
                        "horizontal bounds: {}",
                        run.text
                    );
                    assert!(
                        (BOTTOM - 0.1..PAGE_H - MARGIN).contains(&y),
                        "vertical bounds: {}",
                        run.text
                    );
                    assert!(!run.text.contains("THIS_METADATA_MUST_NOT_PRINT"));
                    if run.text == "Repeated" {
                        headers += 1;
                    }
                }
            }
        }
        assert!(headers > 2, "repeat headers on each table page");
    }
    #[test]
    fn rejects_empty_oversized_and_missing_glyphs_without_asset_io() {
        assert!(to_pdf("<!-- hidden -->", "Empty").is_err());
        assert!(to_pdf(&"x".repeat(MAX_MARKDOWN_BYTES + 1), "Huge").is_err());
        assert!(to_pdf("# Missing \u{1f680}", "Unsupported").is_err());
        let rendered = to_pdf(
            "# Safe\n\n![Useful alt](file:///not-read.png)\n\n<script>bad()</script>",
            "Safe",
        )
        .unwrap();
        assert!(rendered.bytes.starts_with(b"%PDF-"));
        assert_eq!(rendered.warnings.len(), 2);
    }
}
