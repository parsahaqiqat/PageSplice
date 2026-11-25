import { invoke, isTauri } from "@tauri-apps/api/core";

export interface PageRef {
  id: string;
  source_id: string;
  source_index: number;
  width: number;
  height: number;
  highlights: Highlight[];
  images: PlacedImage[];
}
export interface ImageRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface PlacedImage {
  id: string;
  asset_id: string;
  name: string;
  rect: ImageRect;
}
export type HighlightColor = "yellow" | "green" | "blue" | "pink" | "purple";
export interface TextRect {
  x: number;
  y: number;
  width: number;
  height: number;
  pdf: number[];
}
export interface Highlight {
  id: string;
  color: HighlightColor;
  text: string;
  rects: TextRect[];
}
export interface DocumentView {
  id: string;
  name: string;
  path: string;
  pages: PageRef[];
  dirty: boolean;
  can_undo: boolean;
  can_redo: boolean;
  signed: boolean;
  can_edit: boolean;
  can_extract: boolean;
  can_annotate: boolean;
  can_add_images: boolean;
  encrypted: boolean;
}
export interface PdfError {
  code: string;
  message: string;
  exit_code?: number;
}
export interface SearchMatch {
  page_id: string;
  index: number;
  excerpt: string;
  rects: TextRect[];
  count: number;
  hit_starts?: number[];
}

export const native = isTauri();
export async function request<T>(
  operation: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  if (!native)
    throw {
      code: "DESKTOP_REQUIRED",
      message:
        "Open the native desktop app to work with your PDFs. Run pnpm desktop from the project folder.",
    } satisfies PdfError;
  return invoke<T>("pdf_request", { request: { operation, ...args } });
}

const imagePreviews = new Map<string, string>();
const pendingPreviews = new Map<string, Promise<string>>();
let previewBytes = 0;
export function imagePreview(assetId: string): Promise<string> {
  const cached = imagePreviews.get(assetId);
  if (cached) {
    imagePreviews.delete(assetId);
    imagePreviews.set(assetId, cached);
    return Promise.resolve(cached);
  }
  const existing = pendingPreviews.get(assetId);
  if (existing) return existing;
  const promise = limited(
    () =>
      request<{ data_url: string }>("image_preview", {
        asset_id: assetId,
      }),
    1,
  )
    .then(({ data_url }) => {
      while (
        previewBytes + data_url.length > 24 * 1024 * 1024 &&
        imagePreviews.size
      ) {
        const key = imagePreviews.keys().next().value!;
        previewBytes -= imagePreviews.get(key)!.length;
        imagePreviews.delete(key);
      }
      if (data_url.length <= 24 * 1024 * 1024) {
        imagePreviews.set(assetId, data_url);
        previewBytes += data_url.length;
      }
      return data_url;
    })
    .finally(() => pendingPreviews.delete(assetId));
  pendingPreviews.set(assetId, promise);
  return promise;
}

// LRU-bounded images; source pages never change during a session.
const images = new Map<string, string>();
const pending = new Map<string, Promise<string>>();
let imageBytes = 0;
const IMAGE_BUDGET = 32 * 1024 * 1024;
let active = 0;
const queue: { priority: number; run: () => void }[] = [];
async function limited<T>(fn: () => Promise<T>, priority: number): Promise<T> {
  if (active >= 2)
    await new Promise<void>((resolve) => {
      queue.push({ priority, run: resolve });
      queue.sort((a, b) => b.priority - a.priority);
    });
  active++;
  try {
    return await fn();
  } finally {
    active--;
    queue.shift()?.run();
  }
}
export function pageImage(
  documentId: string,
  page: PageRef,
  width: number,
  signal: AbortSignal,
): Promise<string> {
  const key = `${page.source_id}:${page.source_index}:${width}`;
  const cached = images.get(key);
  if (cached) {
    images.delete(key);
    images.set(key, cached);
    return Promise.resolve(cached);
  }
  const existing = pending.get(key);
  if (existing)
    return existing.catch((error: unknown) => {
      if (
        !signal.aborted &&
        error instanceof DOMException &&
        error.name === "AbortError"
      )
        return pageImage(documentId, page, width, signal);
      throw error;
    });
  const promise = limited(
    async () => {
      signal.throwIfAborted();
      const result = await request<{ data_url: string }>("render", {
        document_id: documentId,
        page_id: page.id,
        width,
      });
      while (
        imageBytes + result.data_url.length > IMAGE_BUDGET &&
        images.size
      ) {
        const first = images.keys().next().value!;
        imageBytes -= images.get(first)!.length;
        images.delete(first);
      }
      if (result.data_url.length < IMAGE_BUDGET) {
        images.set(key, result.data_url);
        imageBytes += result.data_url.length;
      }
      return result.data_url;
    },
    width > 160 ? 1 : 0,
  ).finally(() => pending.delete(key));
  pending.set(key, promise);
  return promise;
}
