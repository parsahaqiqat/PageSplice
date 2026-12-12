import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useVirtualizer } from "@tanstack/react-virtual";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { native } from "./api";
import type { DocumentView, SearchMatch, TextRect, ImageRect } from "./api";
import { ImageLayer } from "./ImageLayer";
import { AnnotationLayer, TextSelectionLayer } from "./Annotations";
import { Icon, PageImage, Tool } from "./components";
import { SelectField } from "./SelectField";

export type ReadingLayout =
  | "single"
  | "single-continuous"
  | "two"
  | "two-continuous";
export const readingLayouts: { value: ReadingLayout; label: string }[] = [
  { value: "single", label: "One page" },
  { value: "single-continuous", label: "One page continuous" },
  { value: "two", label: "Two pages" },
  { value: "two-continuous", label: "Two pages continuous" },
];

export const FIT_WIDTH = 0;
export const FIT_PAGE = -1;
export const clampZoom = (value: number) => Math.max(0.1, Math.min(2.5, value));
// Automatic fitting may need a smaller scale for unusually large PDF pages.
const clampFitScale = (value: number) => Math.max(0.05, Math.min(2.5, value));

type PinchEvent = Event & {
  scale: number;
  clientX?: number;
  clientY?: number;
};
type ZoomAnchor = {
  row: number;
  pageY: number;
  pageX: number;
  x: number;
  y: number;
};

export function Reader({
  document: doc,
  current,
  navigation,
  layout,
  onLayout,
  zoom,
  onZoom,
  onRenderedScale,
  onNavigate,
  onVisible,
  onUndo,
  matches,
  searchTarget,
  highlightMode,
  onHighlight,
  onRemoveHighlight,
  minimal = false,
  controlsHost,
  gesturesEnabled = true,
  selectedImage,
  imageBusy = false,
  onSelectImage,
  onChangeImage,
  onRemoveImage,
}: {
  document: DocumentView;
  current: number;
  navigation: number;
  layout: ReadingLayout;
  onLayout: (layout: ReadingLayout) => void;
  zoom: number;
  onZoom: (zoom: number) => void;
  onRenderedScale: (scale: number) => void;
  onNavigate: (index: number) => void;
  onVisible: (index: number) => void;
  onUndo: () => void;
  matches: SearchMatch[];
  searchTarget: { pageId: string; rect: TextRect } | null;
  highlightMode: boolean;
  onHighlight: (pageId: string, start: number, end: number) => void;
  onRemoveHighlight: (pageId: string, highlightId: string) => void;
  minimal?: boolean;
  controlsHost: HTMLElement | null;
  gesturesEnabled?: boolean;
  selectedImage: { pageId: string; imageId: string } | null;
  imageBusy?: boolean;
  onSelectImage: (pageId: string, imageId: string | null) => void;
  onChangeImage: (
    pageId: string,
    imageId: string,
    rect: ImageRect,
  ) => Promise<boolean>;
  onRemoveImage: (pageId: string, imageId: string) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 900, height: 650 });
  const columns = layout.startsWith("two") ? 2 : 1;
  const continuous = layout.endsWith("continuous");
  const currentRow = Math.floor(current / columns);
  const fromScroll = useRef<number | null>(null);
  const frame = useRef(0);
  const fitWidth = Math.min(820 * columns, Math.max(160, size.width - 64));
  // Keep the scale consistent across mixed-size pages and facing-page spreads.
  const [widest, tallest] = useMemo(
    () =>
      doc.pages.reduce(
        ([width, height], page) => [
          Math.max(width, page.width),
          Math.max(height, page.height),
        ],
        [1, 1],
      ),
    [doc.pages],
  );
  const fitScale = clampFitScale(
    (fitWidth - (columns - 1) * 24) / (widest * columns),
  );
  const scale =
    zoom === FIT_WIDTH
      ? fitScale
      : zoom === FIT_PAGE
        ? clampFitScale(Math.min(fitScale, (size.height - 48) / tallest))
        : zoom;
  const rows = useMemo(() => {
    const result = [];
    for (let index = 0; index < doc.pages.length; index += columns) {
      const pages = doc.pages.slice(index, index + columns);
      result.push({
        pages,
        index,
        height: Math.max(...pages.map((page) => page.height * scale)) + 26,
      });
    }
    return result;
  }, [doc.pages, columns, scale]);
  const searchRects = useMemo(
    () => new Map(matches.map((match) => [match.page_id, match.rects])),
    [matches],
  );
  const pagedRow = continuous ? 0 : currentRow;
  const getRow = useCallback(
    (index: number) => rows[continuous ? index : pagedRow],
    [rows, continuous, pagedRow],
  );
  const estimateSize = useCallback(
    (index: number) => getRow(index)?.height ?? 0,
    [getRow],
  );
  const getItemKey = useCallback(
    (index: number) =>
      getRow(index)
        ?.pages.map((page) => page.id)
        .join(":") ?? index,
    [getRow],
  );
  const virtualizer = useVirtualizer({
    count: continuous ? rows.length : Math.min(1, rows.length),
    getScrollElement: () => viewport.current,
    estimateSize,
    getItemKey,
    paddingStart: 24,
    paddingEnd: 100,
    overscan: 1,
  });
  const zoomAnchor = useRef<ZoomAnchor | null>(null);
  const zoomTarget = useRef(scale);
  const zoomState = useRef({
    scale,
    onZoom,
    rows,
    continuous,
    currentRow,
    virtualizer,
  });
  zoomState.current = {
    scale,
    onZoom,
    rows,
    continuous,
    currentRow,
    virtualizer,
  };
  useLayoutEffect(() => {
    zoomTarget.current = scale;
    onRenderedScale(scale);
  }, [scale, onRenderedScale]);

  useLayoutEffect(() => {
    if (!native) return;
    const element = viewport.current;
    if (!element) return;
    const sync = () => {
      const bounds = element.getBoundingClientRect();
      void invoke("sync_pinch_region", {
        region:
          gesturesEnabled && doc.pages.length
            ? {
                x: bounds.left,
                y: bounds.top,
                width: bounds.width,
                height: bounds.height,
              }
            : null,
      }).catch((error) =>
        console.error("Could not register PDF pinch region", error),
      );
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(element);
    window.addEventListener("resize", sync);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", sync);
      void invoke("sync_pinch_region", { region: null }).catch(() => {});
    };
  }, [doc.id, doc.pages.length, minimal, gesturesEnabled]);

  useEffect(() => {
    const element = viewport.current;
    if (!element || !doc.pages.length || !gesturesEnabled) return;
    let live = true;
    let disposeNative: (() => void) | undefined;
    let nativeActive = false;
    let gestureBase: number | null = null;
    let animation = 0;
    let queued: { scale: number; clientX?: number; clientY?: number } | null =
      null;
    const queueZoom = (
      value: number,
      event: { clientX?: number; clientY?: number },
    ) => {
      if (!Number.isFinite(value) || value <= 0) return;
      zoomTarget.current = clampZoom(value);
      queued = {
        scale: zoomTarget.current,
        clientX: event.clientX,
        clientY: event.clientY,
      };
      if (animation) return;
      // Coalesce high-frequency trackpad events into one layout update per frame.
      animation = requestAnimationFrame(() => {
        animation = 0;
        const next = queued;
        queued = null;
        const state = zoomState.current;
        if (!next || next.scale === state.scale) return;
        const bounds = element.getBoundingClientRect();
        const x = Math.max(
          0,
          Math.min(
            element.clientWidth,
            (next.clientX ?? bounds.left + bounds.width / 2) - bounds.left,
          ),
        );
        const y = Math.max(
          0,
          Math.min(
            element.clientHeight,
            (next.clientY ?? bounds.top + bounds.height / 2) - bounds.top,
          ),
        );
        const items = state.virtualizer.getVirtualItems();
        const item =
          items.find((item) => item.end > element.scrollTop + y) ??
          items.at(-1);
        if (item) {
          const row = state.continuous ? item.index : state.currentRow;
          zoomAnchor.current = {
            row,
            pageY: (element.scrollTop + y - item.start) / state.scale,
            pageX:
              (element.scrollLeft + x - element.scrollWidth / 2) / state.scale,
            x,
            y,
          };
        }
        state.onZoom(next.scale);
      });
    };
    const wheel = (event: WheelEvent) => {
      // Trackpad pinch is delivered as Ctrl+wheel by Chromium/Firefox.
      // Plain two-finger wheel events retain native horizontal/vertical scrolling.
      if (!event.ctrlKey) return;
      event.preventDefault();
      if (gestureBase !== null || nativeActive) return;
      const unit =
        event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? element.clientHeight
            : 1;
      queueZoom(
        zoomTarget.current *
          Math.exp(Math.max(-10, Math.min(10, -event.deltaY * unit * 0.01))),
        event,
      );
    };
    const start = (raw: Event) => {
      raw.preventDefault();
      if (nativeActive) return;
      gestureBase = zoomTarget.current;
    };
    const change = (raw: Event) => {
      raw.preventDefault();
      const event = raw as PinchEvent;
      if (gestureBase !== null) queueZoom(gestureBase * event.scale, event);
    };
    const end = (raw: Event) => {
      raw.preventDefault();
      gestureBase = null;
    };
    if (native) {
      listen<{
        delta: number;
        clientX: number;
        clientY: number;
        phase: string;
      }>("native-pinch", ({ payload }) => {
        if (!live || !Number.isFinite(payload.delta)) return;
        const target = document.elementFromPoint(
          payload.clientX,
          payload.clientY,
        );
        if (!nativeActive && (!target || !element.contains(target))) return;
        gestureBase = null;
        nativeActive =
          payload.phase !== "ended" && payload.phase !== "cancelled";
        if (payload.phase !== "cancelled" && payload.delta !== 0)
          queueZoom(zoomTarget.current * (1 + payload.delta), payload);
      }).then((unlisten) => {
        if (live) disposeNative = unlisten;
        else unlisten();
      });
    }
    // WKWebView on macOS uses cumulative WebKit gesture scales.
    element.addEventListener("wheel", wheel, { passive: false });
    element.addEventListener("gesturestart", start, { passive: false });
    element.addEventListener("gesturechange", change, { passive: false });
    element.addEventListener("gestureend", end, { passive: false });
    return () => {
      live = false;
      disposeNative?.();
      cancelAnimationFrame(animation);
      zoomAnchor.current = null;
      element.removeEventListener("wheel", wheel);
      element.removeEventListener("gesturestart", start);
      element.removeEventListener("gesturechange", change);
      element.removeEventListener("gestureend", end);
    };
  }, [doc.id, doc.pages, layout, gesturesEnabled]);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, []);
  useLayoutEffect(() => {
    virtualizer.measure();
  }, [rows, continuous, pagedRow, virtualizer]);
  useLayoutEffect(() => {
    const anchor = zoomAnchor.current;
    if (anchor && viewport.current) {
      zoomAnchor.current = null;
      const top =
        24 +
        (continuous
          ? rows.slice(0, anchor.row).reduce((sum, row) => sum + row.height, 0)
          : 0);
      viewport.current.scrollTo({
        top: top + anchor.pageY * scale - anchor.y,
        left:
          viewport.current.scrollWidth / 2 + anchor.pageX * scale - anchor.x,
      });
      return;
    }
    if (fromScroll.current === current) {
      fromScroll.current = null;
      return;
    }
    if (continuous && rows.length)
      virtualizer.scrollToIndex(currentRow, { align: "start" });
    else viewport.current?.scrollTo({ top: 0 });
  }, [current, currentRow, navigation, continuous, rows, scale, virtualizer]);

  useLayoutEffect(() => {
    if (!searchTarget || !viewport.current) return;
    const index = doc.pages.findIndex(
      (page) => page.id === searchTarget.pageId,
    );
    if (index < 0) return;
    const row = Math.floor(index / columns);
    const top =
      24 +
      (continuous
        ? rows.slice(0, row).reduce((sum, row) => sum + row.height, 0)
        : 0);
    viewport.current.scrollTo({
      top: Math.max(
        top,
        top +
          searchTarget.rect.y * doc.pages[index].height * scale -
          viewport.current.clientHeight / 3,
      ),
    });
  }, [searchTarget]);

  function trackPage() {
    if (!continuous) return;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const top = (viewport.current?.scrollTop ?? 0) + 80;
      const visible = virtualizer
        .getVirtualItems()
        .find((row) => row.end > top);
      if (visible && visible.index !== currentRow) {
        const index = visible.index * columns;
        fromScroll.current = index;
        onVisible(index);
      }
    });
  }
  const spread = rows[currentRow];
  const effectiveZoom = Math.round(scale * 100);
  return (
    <section className="reader-shell" aria-label="PDF reader">
      {controlsHost &&
        createPortal(
          <div className={minimal ? "reading-zoom-toolbar" : "reader-toolbar"}>
            <div className="zoom-controls">
              <Tool
                label="Zoom out"
                disabled={!rows.length}
                onClick={() => onZoom(clampZoom(scale - 0.1))}
              >
                −
              </Tool>
              <button onClick={() => onZoom(1)} title="Actual size">
                {effectiveZoom}%
              </button>
              <Tool
                label="Zoom in"
                disabled={!rows.length}
                onClick={() => onZoom(clampZoom(scale + 0.1))}
              >
                +
              </Tool>
              <span />
              <SelectField
                className="compact-zoom-mode"
                label="Zoom mode"
                compact
                value={
                  zoom === FIT_PAGE
                    ? "page"
                    : zoom === FIT_WIDTH
                      ? "width"
                      : zoom === 1
                        ? "actual"
                        : "custom"
                }
                onChange={(value) =>
                  onZoom(
                    value === "page"
                      ? FIT_PAGE
                      : value === "width"
                        ? FIT_WIDTH
                        : 1,
                  )
                }
                options={[
                  { value: "page", label: "Fit page" },
                  { value: "width", label: "Fit width" },
                  { value: "actual", label: "100%" },
                  ...(zoom > 0 && zoom !== 1
                    ? [
                        {
                          value: "custom",
                          label: `${effectiveZoom}%`,
                          disabled: true,
                        },
                      ]
                    : []),
                ]}
              />
              <button
                onClick={() => onZoom(FIT_WIDTH)}
                aria-pressed={zoom === FIT_WIDTH}
                className={`zoom-fit ${zoom === FIT_WIDTH ? "tool-active" : ""}`}
              >
                Fit width
              </button>
              <button
                className={`zoom-fit ${zoom === FIT_PAGE ? "tool-active" : ""}`}
                aria-pressed={zoom === FIT_PAGE}
                disabled={!spread}
                onClick={() => onZoom(FIT_PAGE)}
              >
                Fit page
              </button>
            </div>{" "}
            <div className="reader-options">
              <Tool
                label="Previous page"
                icon="chevron-left"
                disabled={!doc.pages.length || currentRow === 0}
                onClick={() =>
                  onNavigate(Math.max(0, (currentRow - 1) * columns))
                }
              />
              <Tool
                label="Next page"
                icon="chevron-right"
                disabled={!doc.pages.length || currentRow >= rows.length - 1}
                onClick={() =>
                  onNavigate(
                    Math.min(doc.pages.length - 1, (currentRow + 1) * columns),
                  )
                }
              />
              <SelectField
                label="Reading layout"
                compact
                value={layout}
                onChange={(value) => onLayout(value as ReadingLayout)}
                options={readingLayouts}
              />
            </div>
          </div>,
          controlsHost,
        )}
      <main
        className="page-viewport"
        ref={viewport}
        aria-label="PDF page viewer"
        tabIndex={0}
        onScroll={trackPage}
        onKeyDown={(event) => {
          if (
            event.target !== event.currentTarget ||
            event.metaKey ||
            event.ctrlKey ||
            event.altKey
          )
            return;
          if (
            event.key === "ArrowRight" ||
            event.key === "ArrowLeft" ||
            (!continuous && ["PageDown", "PageUp"].includes(event.key))
          ) {
            event.preventDefault();
            const next = event.key === "ArrowRight" || event.key === "PageDown";
            onNavigate(
              Math.max(
                0,
                Math.min(
                  doc.pages.length - 1,
                  (currentRow + (next ? 1 : -1)) * columns,
                ),
              ),
            );
          }
        }}
      >
        {rows.length ? (
          <div
            className="reader-canvas"
            style={{
              height: virtualizer.getTotalSize(),
              minWidth: Math.max(
                size.width,
                widest * scale * columns + (columns - 1) * 24 + 64,
              ),
            }}
          >
            {virtualizer.getVirtualItems().map((item) => {
              const row = rows[continuous ? item.index : currentRow];
              return (
                <div
                  className="reader-spread"
                  key={item.key}
                  data-row={continuous ? item.index : currentRow}
                  style={{ top: item.start, height: item.size }}
                >
                  {row.pages.map((page, index) => (
                    <div
                      className="viewer-page"
                      role="group"
                      aria-label={`Document page ${row.index + index + 1}`}
                      key={page.id}
                      style={{ width: page.width * scale }}
                    >
                      <PageImage
                        documentId={doc.id}
                        page={page}
                        width={Math.max(
                          64,
                          Math.min(
                            2400,
                            Math.ceil(
                              (page.width *
                                scale *
                                Math.min(devicePixelRatio || 1, 2)) /
                                80,
                            ) * 80,
                          ),
                        )}
                      />
                      <ImageLayer
                        page={page}
                        actions={
                          !minimal && !highlightMode && doc.can_add_images
                            ? {
                                selectedId:
                                  selectedImage?.pageId === page.id
                                    ? selectedImage.imageId
                                    : undefined,
                                busy: imageBusy,
                                onSelect: (id) => onSelectImage(page.id, id),
                                onChange: (id, rect) =>
                                  onChangeImage(page.id, id, rect),
                                onRemove: (id) => onRemoveImage(page.id, id),
                              }
                            : undefined
                        }
                      />
                      <AnnotationLayer
                        page={page}
                        matches={searchRects.get(page.id) ?? []}
                        onRemove={
                          highlightMode
                            ? (id) => onRemoveHighlight(page.id, id)
                            : undefined
                        }
                      />
                      {highlightMode && (
                        <TextSelectionLayer
                          documentId={doc.id}
                          page={page}
                          scale={scale}
                          onSelect={onHighlight}
                        />
                      )}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="viewer-empty">
            <Icon name="file" size={48} />
            <h2>No pages</h2>
            <button
              className="button ink"
              disabled={!doc.can_undo}
              onClick={onUndo}
            >
              Undo deletion
            </button>
          </div>
        )}
      </main>
    </section>
  );
}
