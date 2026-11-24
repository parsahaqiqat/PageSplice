//! Document semantics shared by desktop and CLI. No native pointers or filesystem access.
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use uuid::Uuid;

pub const VERSION: &str = env!("CARGO_PKG_VERSION");
pub const HISTORY_LIMIT: usize = 100;
pub type Id = Uuid;
pub type Result<T> = std::result::Result<T, Error>;

#[derive(Debug, Clone, Serialize, Deserialize, thiserror::Error)]
#[error("{message}")]
pub struct Error {
    pub code: String,
    pub message: String,
    pub exit_code: u8,
}

impl Error {
    pub fn new(code: &str, message: impl Into<String>, exit_code: u8) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
            exit_code,
        }
    }
    pub fn argument(message: impl Into<String>) -> Self {
        Self::new("INVALID_ARGUMENT", message, 2)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PageRef {
    pub id: Id,
    pub source_id: Id,
    pub source_index: u16,
    pub width: f32,
    pub height: f32,
    #[serde(default)]
    pub highlights: Vec<Highlight>,
    #[serde(default)]
    pub images: Vec<PlacedImage>,
}

/// Page-relative display coordinates, measured from the top left.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub struct ImageRect {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
}
impl ImageRect {
    pub fn validate(self) -> Result<()> {
        if [self.x, self.y, self.width, self.height]
            .into_iter()
            .all(f32::is_finite)
            && self.x >= 0.
            && self.y >= 0.
            && self.width >= 0.001
            && self.height >= 0.001
            && self.x + self.width <= 1.00001
            && self.y + self.height <= 1.00001
        {
            Ok(())
        } else {
            Err(Error::argument("Keep the image within the page"))
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PlacedImage {
    pub id: Id,
    pub asset_id: Id,
    pub name: String,
    pub rect: ImageRect,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum HighlightColor {
    Yellow,
    Green,
    Blue,
    Pink,
    Purple,
}

impl HighlightColor {
    pub fn rgb(self) -> (u8, u8, u8) {
        match self {
            Self::Yellow => (255, 216, 64),
            Self::Green => (91, 210, 139),
            Self::Blue => (90, 174, 255),
            Self::Pink => (255, 132, 179),
            Self::Purple => (180, 142, 255),
        }
    }
}

/// Normalized display coordinates plus exact PDF-space bounds for export.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct TextRect {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
    pub pdf: [f32; 4],
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Highlight {
    pub id: Id,
    pub color: HighlightColor,
    pub text: String,
    pub rects: Vec<TextRect>,
}

impl PageRef {
    pub fn new(source_id: Id, source_index: u16, width: f32, height: f32) -> Self {
        Self {
            id: Id::new_v4(),
            source_id,
            source_index,
            width,
            height,
            highlights: vec![],
            images: vec![],
        }
    }
    pub fn duplicate(&self) -> Self {
        Self {
            id: Id::new_v4(),
            ..self.clone()
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct Workspace {
    pub id: Id,
    pub name: String,
    pub path: String,
    pub pages: Vec<PageRef>,
    #[serde(skip)]
    saved: Vec<PageRef>,
    #[serde(skip)]
    undo: Vec<Vec<PageRef>>,
    #[serde(skip)]
    redo: Vec<Vec<PageRef>>,
}

impl Workspace {
    pub fn new(id: Id, name: String, path: String, pages: Vec<PageRef>) -> Self {
        Self {
            id,
            name,
            path,
            saved: pages.clone(),
            pages,
            undo: vec![],
            redo: vec![],
        }
    }
    pub fn is_dirty(&self) -> bool {
        self.pages != self.saved
    }
    pub fn can_undo(&self) -> bool {
        !self.undo.is_empty()
    }
    pub fn can_redo(&self) -> bool {
        !self.redo.is_empty()
    }
    pub fn mark_saved(&mut self) {
        self.saved = self.pages.clone();
    }
    /// Includes history/savepoints, so source lifetime is independent of tabs.
    pub fn referenced_sources(&self) -> HashSet<Id> {
        self.pages
            .iter()
            .chain(self.saved.iter())
            .chain(self.undo.iter().flatten())
            .chain(self.redo.iter().flatten())
            .map(|p| p.source_id)
            .collect()
    }
    pub fn referenced_images(&self) -> HashSet<Id> {
        self.pages
            .iter()
            .chain(self.saved.iter())
            .chain(self.undo.iter().flatten())
            .chain(self.redo.iter().flatten())
            .flat_map(|page| page.images.iter().map(|image| image.asset_id))
            .collect()
    }
    pub fn commit(&mut self, pages: Vec<PageRef>) {
        if self.pages == pages {
            return;
        }
        self.undo.push(std::mem::replace(&mut self.pages, pages));
        if self.undo.len() > HISTORY_LIMIT {
            self.undo.remove(0);
        }
        self.redo.clear();
    }
    pub fn undo(&mut self) {
        if let Some(pages) = self.undo.pop() {
            self.redo.push(std::mem::replace(&mut self.pages, pages));
        }
    }
    pub fn redo(&mut self) {
        if let Some(pages) = self.redo.pop() {
            self.undo.push(std::mem::replace(&mut self.pages, pages));
        }
    }
    pub fn indices(&self, ids: &[Id]) -> Result<Vec<usize>> {
        if ids.is_empty() {
            return Err(Error::argument("Select at least one page"));
        }
        let selected: HashSet<_> = ids.iter().copied().collect();
        if selected.len() != ids.len() {
            return Err(Error::argument("Duplicate page selection"));
        }
        let indices: Vec<_> = self
            .pages
            .iter()
            .enumerate()
            .filter_map(|(i, p)| selected.contains(&p.id).then_some(i))
            .collect();
        if indices.len() != ids.len() {
            return Err(Error::argument("A selected page no longer exists"));
        }
        Ok(indices)
    }
    pub fn selected(&self, ids: &[Id]) -> Result<Vec<PageRef>> {
        Ok(self
            .indices(ids)?
            .iter()
            .map(|&i| self.pages[i].clone())
            .collect())
    }
    pub fn delete(&mut self, ids: &[Id]) -> Result<()> {
        self.indices(ids)?;
        let selected: HashSet<_> = ids.iter().copied().collect();
        self.commit(
            self.pages
                .iter()
                .filter(|p| !selected.contains(&p.id))
                .cloned()
                .collect(),
        );
        Ok(())
    }
    /// `at` is a zero-based boundary in the sequence after removing selected pages.
    pub fn move_pages(&mut self, ids: &[Id], at: usize) -> Result<()> {
        let block = self.selected(ids)?;
        let selected: HashSet<_> = ids.iter().copied().collect();
        let mut remaining: Vec<_> = self
            .pages
            .iter()
            .filter(|p| !selected.contains(&p.id))
            .cloned()
            .collect();
        if at > remaining.len() {
            return Err(Error::argument(
                "Move destination is outside the remaining pages",
            ));
        }
        remaining.splice(at..at, block);
        self.commit(remaining);
        Ok(())
    }
    pub fn insert(&mut self, at: usize, source: &[PageRef]) -> Result<Vec<Id>> {
        if at > self.pages.len() {
            return Err(Error::argument(
                "Insertion boundary is outside the document",
            ));
        }
        if source.is_empty() {
            return Err(Error::argument("Page clipboard is empty"));
        }
        let copies: Vec<_> = source.iter().map(PageRef::duplicate).collect();
        let ids = copies.iter().map(|p| p.id).collect();
        let mut plan = self.pages.clone();
        plan.splice(at..at, copies);
        self.commit(plan);
        Ok(ids)
    }
}

/// Public ranges are one-based, unique, ordered as entered, and bounded.
pub fn parse_page_range(input: &str, page_count: usize) -> Result<Vec<usize>> {
    let mut pages = Vec::new();
    let mut seen = HashSet::new();
    if input.trim().is_empty() {
        return Err(Error::argument("Page range cannot be empty"));
    }
    for part in input.split(',') {
        let endpoints: Vec<_> = part.trim().split('-').collect();
        if endpoints.is_empty() || endpoints.len() > 2 {
            return Err(Error::argument("Use page ranges such as 1,3,7-9"));
        }
        let start: usize = endpoints[0]
            .trim()
            .parse()
            .map_err(|_| Error::argument("Page numbers must be positive integers"))?;
        let end: usize = if endpoints.len() == 2 {
            endpoints[1]
                .trim()
                .parse()
                .map_err(|_| Error::argument("Invalid range end"))?
        } else {
            start
        };
        if start == 0 || end < start || end > page_count {
            return Err(Error::argument(format!(
                "Range {part} is outside pages 1–{page_count}"
            )));
        }
        for page in start..=end {
            if !seen.insert(page) {
                return Err(Error::argument(format!(
                    "Page {page} is selected more than once"
                )));
            }
            pages.push(page - 1);
        }
    }
    Ok(pages)
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;
    fn workspace(n: usize) -> Workspace {
        let id = Id::new_v4();
        Workspace::new(
            id,
            "test.pdf".into(),
            "/test.pdf".into(),
            (0..n)
                .map(|i| PageRef::new(id, i as u16, 612., 792.))
                .collect(),
        )
    }
    #[test]
    fn range_validation() {
        assert_eq!(
            parse_page_range("3, 1,5-7", 8).unwrap(),
            vec![2, 0, 4, 5, 6]
        );
        for invalid in [
            "", "0", "-1", "1-", "3-2", "1,1", "1-3,2", "9", "1,,2", "1-2-3",
        ] {
            assert!(parse_page_range(invalid, 8).is_err(), "{invalid}");
        }
    }
    #[test]
    fn copies_have_independent_identity_and_survive_source_close() {
        let source = workspace(2);
        let clipboard = source.selected(&[source.pages[0].id]).unwrap();
        drop(source);
        let mut dest = workspace(1);
        let a = dest.insert(0, &clipboard).unwrap();
        let b = dest.insert(0, &clipboard).unwrap();
        assert_ne!(a, b);
        dest.delete(&a).unwrap();
        assert!(dest.pages.iter().any(|p| p.id == b[0]));
    }
    #[test]
    fn history_savepoints_and_branching() {
        let mut w = workspace(4);
        let original = w.pages.clone();
        w.delete(&[original[1].id]).unwrap();
        assert!(w.is_dirty());
        w.mark_saved();
        w.undo();
        assert!(w.is_dirty());
        w.redo();
        assert!(!w.is_dirty());
        w.undo();
        w.delete(&[original[2].id]).unwrap();
        assert!(!w.can_redo());
    }
    #[test]
    fn move_uses_remaining_sequence_and_preserves_block_order() {
        let mut w = workspace(6);
        let old = w.pages.clone();
        w.move_pages(&[old[4].id, old[2].id], 0).unwrap();
        assert_eq!(
            w.pages.iter().map(|p| p.source_index).collect::<Vec<_>>(),
            vec![2, 4, 0, 1, 3, 5]
        );
        w.undo();
        assert_eq!(w.pages, old);
    }
    proptest! {
        #[test]
        fn deletion_and_undo_restore_every_page(n in 1usize..200, seed in any::<usize>()) {
            let mut w = workspace(n); let original = w.pages.clone(); let index = seed % n;
            w.delete(&[original[index].id]).unwrap();
            prop_assert_eq!(w.pages.len(), n - 1);
            w.undo(); prop_assert_eq!(&w.pages, &original);
            prop_assert!(!w.is_dirty());
        }
        #[test]
        fn moving_does_not_lose_or_duplicate_pages(n in 2usize..200, seed in any::<usize>(), to in any::<usize>()) {
            let mut w = workspace(n); let original = w.pages.clone();
            w.move_pages(&[original[seed % n].id], to % n).unwrap();
            prop_assert_eq!(w.pages.iter().map(|p|p.id).collect::<HashSet<_>>(), original.iter().map(|p|p.id).collect());
            w.undo(); prop_assert_eq!(w.pages, original);
        }
    }
}
