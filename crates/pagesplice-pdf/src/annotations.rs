use super::*;
use pagesplice_core::{Highlight, TextRect};

fn display_rect(page: &PdfPage<'_>, rect: PdfRect) -> Result<TextRect> {
    // Coordinate conversion uses the same rotation/crop geometry as rendering;
    // no bitmap is allocated for this high precision coordinate space.
    let width = 10_000;
    let height = (width as f32 * page.height().value / page.width().value).round() as i32;
    let config = PdfRenderConfig::new().set_target_size(width, height);
    let (x1, y1) = page
        .points_to_pixels(rect.left(), rect.bottom(), &config)
        .map_err(native)?;
    let (x2, y2) = page
        .points_to_pixels(rect.right(), rect.top(), &config)
        .map_err(native)?;
    Ok(TextRect {
        x: x1.min(x2) as f32 / width as f32,
        y: y1.min(y2) as f32 / height as f32,
        width: (x2 - x1).abs() as f32 / width as f32,
        height: (y2 - y1).abs() as f32 / height as f32,
        pdf: [
            rect.left().value,
            rect.bottom().value,
            rect.right().value,
            rect.top().value,
        ],
    })
}

pub(super) fn write_highlights(page: &mut PdfPage<'_>, highlights: &[Highlight]) -> Result<()> {
    for highlight in highlights {
        let mut annotation = page
            .annotations_mut()
            .create_highlight_annotation()
            .map_err(native)?;
        let (r, g, b) = highlight.color.rgb();
        annotation
            .set_stroke_color(PdfColor::new(r, g, b, 100))
            .map_err(native)?;
        annotation.set_contents(&highlight.text).map_err(native)?;
        annotation.set_is_printed(true).map_err(native)?;
        let bounds = highlight.rects.iter().fold(
            [
                f32::INFINITY,
                f32::INFINITY,
                f32::NEG_INFINITY,
                f32::NEG_INFINITY,
            ],
            |[left, bottom, right, top], rect| {
                [
                    left.min(rect.pdf[0]),
                    bottom.min(rect.pdf[1]),
                    right.max(rect.pdf[2]),
                    top.max(rect.pdf[3]),
                ]
            },
        );
        annotation
            .set_bounds(PdfRect::new_from_values(
                bounds[1] - 1.,
                bounds[0] - 1.,
                bounds[3] + 1.,
                bounds[2] + 1.,
            ))
            .map_err(native)?;
        for rect in &highlight.rects {
            let [left, bottom, right, top] = rect.pdf;
            let rect = PdfRect::new_from_values(bottom, left, top, right);
            annotation
                .attachment_points_mut()
                // Text markup uses the interoperable top-left, top-right,
                // bottom-left, bottom-right order (PDFium's own fixtures).
                .create_attachment_point_at_end(PdfQuadPoints::new(
                    rect.left(),
                    rect.top(),
                    rect.right(),
                    rect.top(),
                    rect.left(),
                    rect.bottom(),
                    rect.right(),
                    rect.bottom(),
                ))
                .map_err(native)?;
        }
    }
    Ok(())
}

impl Service<'_> {
    fn extractable_page(&self, page: &PageRef) -> Result<PdfPage<'_>> {
        let source = self.source(page)?;
        if !source.can_extract {
            return Err(Error::new(
                "PROTECTED_PDF",
                "This PDF does not permit text extraction",
                4,
            ));
        }
        source
            .document
            .pages()
            .get(i32::from(page.source_index))
            .map_err(native)
    }

    pub(super) fn text_layout(&self, document_id: Id, page_id: Id) -> Result<Value> {
        let page_ref = self.page(document_id, page_id)?;
        let page = self.extractable_page(&page_ref)?;
        let text = page.text().map_err(native)?;
        let chars = text.chars();
        if chars.len() > 50_000 {
            return Err(Error::new(
                "TEXT_LIMIT",
                "This page has too much text for interactive selection",
                4,
            ));
        }
        let mut result = vec![];
        for character in chars.iter() {
            let Some(value) = character.unicode_string() else {
                continue;
            };
            if value == "\r" || value == "\n" || value == "\0" {
                continue;
            }
            let Ok(bounds) = character.loose_bounds() else {
                continue;
            };
            let rect = display_rect(&page, bounds)?;
            if rect.width <= 0. || rect.height <= 0. {
                continue;
            }
            result.push(json!({"index":character.index(), "text":value, "rect":rect}));
        }
        Ok(json!({"chars": result}))
    }

    pub(super) fn search(&self, document_id: Id, query: &str) -> Result<Value> {
        if query.chars().count() > 512 {
            return Err(Error::argument("Search is limited to 512 characters"));
        }
        let query = query.trim();
        let mut matches = vec![];
        let mut total = 0usize;
        let mut truncated = false;
        if !query.is_empty() {
            'pages: for (index, page_ref) in self.workspace(document_id)?.pages.iter().enumerate() {
                let page = self.extractable_page(page_ref)?;
                let text = page.text().map_err(native)?;
                let search = text
                    .search(query, &PdfSearchOptions::new())
                    .map_err(native)?;
                let mut rects = vec![];
                let mut hit_starts = vec![];
                let mut count = 0;
                while let Some(found) = search.find_next() {
                    if total >= 10_000 {
                        truncated = true;
                        break;
                    }
                    count += 1;
                    total += 1;
                    let start = rects.len();
                    for segment in found.iter() {
                        let rect = display_rect(&page, segment.bounds())?;
                        if rect.width > 0. && rect.height > 0. {
                            rects.push(rect);
                        }
                    }
                    if rects.len() > start {
                        hit_starts.push(start);
                    }
                }
                if count > 0 {
                    let all = text.all();
                    let offset = all.to_lowercase().find(&query.to_lowercase()).unwrap_or(0);
                    // Work in characters so Unicode excerpts never split a code point.
                    let start = all
                        .char_indices()
                        .take_while(|(byte, _)| *byte < offset)
                        .count()
                        .saturating_sub(45);
                    let excerpt: String = all.chars().skip(start).take(180).collect();
                    matches.push(json!({"page_id":page_ref.id,"index":index,"excerpt":excerpt,"rects":rects,"count":count,"hit_starts":hit_starts}));
                }
                if truncated {
                    break 'pages;
                }
            }
        }
        Ok(json!({"matches":matches,"count":total,"truncated":truncated}))
    }

    pub(super) fn highlight(
        &mut self,
        document_id: Id,
        page_id: Id,
        start: usize,
        end: usize,
        color: HighlightColor,
    ) -> Result<Value> {
        self.editable(document_id)?;
        let page_ref = self.page(document_id, page_id)?;
        if !self.source(&page_ref)?.can_annotate {
            return Err(Error::new(
                "PROTECTED_PDF",
                "This PDF does not permit annotations",
                4,
            ));
        }
        if page_ref.highlights.len() >= 2_000 {
            return Err(Error::argument("This page has reached its highlight limit"));
        }
        let highlight = {
            let page = self.extractable_page(&page_ref)?;
            let text = page.text().map_err(native)?;
            if end <= start || end > text.chars().len() || end - start > 50_000 {
                return Err(Error::argument("Select a valid text range"));
            }
            let segments = text.segments_subset(start, end - start);
            let mut rects = vec![];
            for segment in segments.iter() {
                rects.push(display_rect(&page, segment.bounds())?);
            }
            if rects.is_empty() {
                return Err(Error::argument("Select embedded PDF text to highlight"));
            }
            let chars = text.chars();
            let content: String = (start..end)
                .filter_map(|index| {
                    chars
                        .get(index)
                        .ok()
                        .and_then(|character| character.unicode_char())
                })
                .collect();
            Highlight {
                id: Id::new_v4(),
                color,
                text: content,
                rects,
            }
        };
        let mut plan = self.workspace(document_id)?.pages.clone();
        plan.iter_mut()
            .find(|page| page.id == page_id)
            .expect("validated page")
            .highlights
            .push(highlight);
        self.workspace_mut(document_id)?.commit(plan);
        self.view(document_id)
    }
}
