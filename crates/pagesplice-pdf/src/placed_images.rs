//! Immutable decoded image assets; history and the clipboard store only placements.
use super::*;
use image::{ImageDecoder, ImageReader, Limits, imageops::FilterType};
use pagesplice_core::{ImageRect, PlacedImage};

const FILE_LIMIT: u64 = 20 * 1024 * 1024;
const PIXEL_LIMIT: u64 = 16_000_000;
pub(super) const ASSET_BUDGET: usize = 128 * 1024 * 1024;

pub(super) struct ImageAsset {
    image: Option<DynamicImage>,
    jpeg: Option<Vec<u8>>,
    width: u32,
    height: u32,
    preview: String,
}
impl ImageAsset {
    pub(super) fn bytes(&self) -> usize {
        self.image
            .as_ref()
            .map_or(0, |image| image.as_bytes().len())
            + self.jpeg.as_ref().map_or(0, Vec::len)
            + self.preview.len()
    }
}
fn image_error(error: impl std::fmt::Display) -> Error {
    Error::new(
        "IMAGE_ERROR",
        format!("Could not read this image: {error}"),
        3,
    )
}
impl Service<'_> {
    fn image_editable(&self, document_id: Id, page_id: Id) -> Result<PageRef> {
        self.editable(document_id)?;
        let page = self.page(document_id, page_id)?;
        if !self.source(&page)?.can_modify {
            return Err(Error::new(
                "PROTECTED_PDF",
                "This PDF does not permit changing page content",
                4,
            ));
        }
        Ok(page)
    }
    fn read_image_asset(&self, path: &Path) -> Result<ImageAsset> {
        let bytes = read_bounded(path, FILE_LIMIT)?;
        let mut reader = ImageReader::new(Cursor::new(&bytes))
            .with_guessed_format()
            .map_err(image_error)?;
        let jpeg = reader.format() == Some(ImageFormat::Jpeg);
        if !matches!(
            reader.format(),
            Some(
                ImageFormat::Png
                    | ImageFormat::Jpeg
                    | ImageFormat::WebP
                    | ImageFormat::Gif
                    | ImageFormat::Bmp
                    | ImageFormat::Tiff
            )
        ) {
            return Err(Error::argument(
                "Choose PNG, JPEG, WebP, GIF, BMP or TIFF. Convert HEIC or SVG to PNG first.",
            ));
        }
        let mut limits = Limits::default();
        limits.max_image_width = Some(16_000);
        limits.max_image_height = Some(16_000);
        limits.max_alloc = Some(80 * 1024 * 1024);
        reader.limits(limits);
        let mut decoder = reader.into_decoder().map_err(image_error)?;
        let (width, height) = decoder.dimensions();
        if width == 0
            || height == 0
            || u64::from(width) * u64::from(height) > PIXEL_LIMIT
            || decoder.total_bytes() > 64 * 1024 * 1024
        {
            return Err(Error::argument(
                "Use an image up to 16 megapixels and 20 MB",
            ));
        }
        let used: usize = self.image_assets.values().map(ImageAsset::bytes).sum();
        let decoded = width as usize * height as usize * 4;
        if used + decoded > ASSET_BUDGET {
            return Err(Error::new(
                "IMAGE_BUDGET",
                "Image memory is full. Close another PDF or use a smaller image.",
                3,
            ));
        }
        let orientation = decoder.orientation().map_err(image_error)?;
        let mut image = DynamicImage::from_decoder(decoder).map_err(image_error)?;
        image.apply_orientation(orientation);
        let image = DynamicImage::ImageRgba8(image.into_rgba8());
        let mut preview_bytes = Cursor::new(vec![]);
        if image.width() > 1200 || image.height() > 1200 {
            image
                .resize(1200, 1200, FilterType::Triangle)
                .write_to(&mut preview_bytes, ImageFormat::Png)
                .map_err(image_error)?;
        } else {
            image
                .write_to(&mut preview_bytes, ImageFormat::Png)
                .map_err(image_error)?;
        }
        let preview = format!(
            "data:image/png;base64,{}",
            STANDARD.encode(preview_bytes.into_inner())
        );
        let width = image.width();
        let height = image.height();
        // Preserve already-compressed JPEG data when no orientation correction is
        // needed. Saving embeds its DCT stream directly, without a huge raw bitmap.
        let jpeg = if jpeg && orientation == image::metadata::Orientation::NoTransforms {
            Some(bytes)
        } else {
            None
        };
        let asset = ImageAsset {
            preview,
            width,
            height,
            image: if jpeg.is_none() { Some(image) } else { None },
            jpeg,
        };
        if used + asset.bytes() > ASSET_BUDGET {
            return Err(Error::new(
                "IMAGE_BUDGET",
                "Image memory is full. Use a smaller image.",
                3,
            ));
        }
        Ok(asset)
    }
    pub(super) fn insert_image_pages(
        &mut self,
        document_id: Id,
        paths: &[PathBuf],
        at: usize,
    ) -> Result<Value> {
        self.editable(document_id)?;
        let count = self.workspace(document_id)?.pages.len();
        if paths.is_empty() || paths.len() > 50 || at > count || count + paths.len() > 10_000 {
            return Err(Error::argument(
                "Drop 1–50 images at a valid page boundary (10,000 pages maximum)",
            ));
        }
        self.collect_sources();
        let mut document = self.pdfium.create_new_pdf().map_err(native)?;
        let asset_id = Id::new_v4();
        let mut decoded_total = 0_u64;
        let generated = (|| {
            for path in paths {
                let asset = self.read_image_asset(path)?;
                decoded_total += u64::from(asset.width) * u64::from(asset.height) * 4;
                if decoded_total > ASSET_BUDGET as u64 {
                    return Err(Error::new(
                        "IMAGE_BUDGET",
                        "Drop fewer or smaller images at a time (128 MB decoded maximum)",
                        3,
                    ));
                }
                // One image per page. Keep its ratio, bounded by an A4-sized sheet.
                let scale = (595. / asset.width as f32).min(842. / asset.height as f32);
                let width = (asset.width as f32 * scale).max(1.);
                let height = (asset.height as f32 * scale).max(1.);
                let mut page = document
                    .pages_mut()
                    .create_page_at_end(PdfPagePaperSize::Custom(
                        PdfPoints::new(width),
                        PdfPoints::new(height),
                    ))
                    .map_err(native)?;
                self.image_assets.insert(asset_id, asset);
                self.write_images(
                    &document,
                    &mut page,
                    &[PlacedImage {
                        id: Id::new_v4(),
                        asset_id,
                        name: path
                            .file_name()
                            .unwrap_or_default()
                            .to_string_lossy()
                            .into_owned(),
                        rect: ImageRect {
                            x: 0.,
                            y: 0.,
                            width: 1.,
                            height: 1.,
                        },
                    }],
                )?;
                self.image_assets.remove(&asset_id);
            }
            document.save_to_bytes().map_err(native)
        })();
        self.image_assets.remove(&asset_id);
        let bytes = generated?;
        drop(document);
        let size = bytes.len() as u64 * 2; // PDFium owns one copy; keep another for provenance/export.
        let used: u64 = self.sources.values().map(|source| source.size).sum();
        if used.saturating_add(size) > SOURCE_BUDGET {
            return Err(Error::new(
                "IMAGE_BUDGET",
                "Document memory is full. Close another PDF or drop fewer images.",
                3,
            ));
        }
        let document = self
            .pdfium
            .load_pdf_from_byte_vec(bytes.clone(), None)
            .map_err(native)?;
        let source_id = Id::new_v4();
        let pages: Vec<PageRef> = document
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
        self.sources.insert(
            source_id,
            Source {
                document,
                path: PathBuf::new(),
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
        self.workspace_mut(document_id)?.insert(at, &pages)?;
        self.collect_sources();
        self.view(document_id)
    }
    pub(super) fn add_image(&mut self, document_id: Id, page_id: Id, path: &Path) -> Result<Value> {
        let page = self.image_editable(document_id, page_id)?;
        if page.images.len() >= 100 {
            return Err(Error::argument(
                "A page can contain at most 100 inserted images",
            ));
        }
        self.collect_sources();
        let asset = self.read_image_asset(path)?;
        // Fit the initial placement inside half the visible page, preserving aspect.
        let ratio = asset.height as f32 / asset.width as f32 * page.width / page.height;
        let width = 0.5_f32.min(0.5 / ratio);
        let height = width * ratio;
        let asset_id = Id::new_v4();
        let placement = PlacedImage {
            id: Id::new_v4(),
            asset_id,
            name: path
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned(),
            rect: ImageRect {
                x: (1. - width) / 2.,
                y: (1. - height) / 2.,
                width,
                height,
            },
        };
        placement.rect.validate()?;
        let mut plan = self.workspace(document_id)?.pages.clone();
        plan.iter_mut()
            .find(|page| page.id == page_id)
            .expect("validated page")
            .images
            .push(placement);
        self.image_assets.insert(asset_id, asset);
        self.workspace_mut(document_id)?.commit(plan);
        self.collect_sources();
        self.view(document_id)
    }
    pub(super) fn update_image(
        &mut self,
        document_id: Id,
        page_id: Id,
        image_id: Id,
        rect: Option<ImageRect>,
    ) -> Result<Value> {
        self.image_editable(document_id, page_id)?;
        if let Some(rect) = rect {
            rect.validate()?;
        }
        let mut plan = self.workspace(document_id)?.pages.clone();
        let page = plan
            .iter_mut()
            .find(|page| page.id == page_id)
            .expect("validated page");
        let image = page
            .images
            .iter_mut()
            .find(|image| image.id == image_id)
            .ok_or_else(|| Error::argument("Image is no longer on this page"))?;
        if let Some(rect) = rect {
            image.rect = rect;
        } else {
            page.images.retain(|image| image.id != image_id);
        }
        self.workspace_mut(document_id)?.commit(plan);
        self.collect_sources();
        self.view(document_id)
    }
    pub(super) fn image_preview(&self, asset_id: Id) -> Result<Value> {
        let asset = self
            .image_assets
            .get(&asset_id)
            .ok_or_else(|| Error::argument("Image is no longer available"))?;
        Ok(json!({"data_url":asset.preview}))
    }
    pub(super) fn write_images<'pdf>(
        &self,
        document: &PdfDocument<'pdf>,
        page: &mut PdfPage<'pdf>,
        images: &[PlacedImage],
    ) -> Result<()> {
        let width = 10_000;
        let height = (width as f32 * page.height().value / page.width().value).round() as i32;
        let config = PdfRenderConfig::new().set_target_size(width, height);
        for image in images {
            image.rect.validate()?;
            let rect = image.rect;
            let point = |x: f32, y: f32| {
                page.pixels_to_points(
                    (x * width as f32).round() as i32,
                    (y * height as f32).round() as i32,
                    &config,
                )
                .map_err(native)
            };
            // Map the image's unit square through display coordinates into PDF space.
            // This also handles page rotation, crop boxes and non-zero origins.
            let (x, y) = point(rect.x, rect.y + rect.height)?;
            let (right_x, right_y) = point(rect.x + rect.width, rect.y + rect.height)?;
            let (top_x, top_y) = point(rect.x, rect.y)?;
            let matrix = PdfMatrix::new(
                right_x.value - x.value,
                right_y.value - y.value,
                top_x.value - x.value,
                top_y.value - y.value,
                x.value,
                y.value,
            );
            let asset = self.image_assets.get(&image.asset_id).ok_or_else(|| {
                Error::new(
                    "IMAGE_MISSING",
                    "An inserted image is no longer available",
                    8,
                )
            })?;
            let mut object = if let Some(jpeg) = &asset.jpeg {
                PdfPageImageObject::new_from_jpeg_reader(document, Cursor::new(jpeg))
                    .map_err(native)?
            } else {
                PdfPageImageObject::new(document, asset.image.as_ref().expect("decoded raster"))
                    .map_err(native)?
            };
            object.apply_matrix(matrix).map_err(native)?;
            page.objects_mut()
                .add_image_object(object)
                .map_err(native)?;
        }
        Ok(())
    }
}
