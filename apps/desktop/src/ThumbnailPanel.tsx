import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { DocumentView } from "./api";
import type { Selection } from "./App";
import { Icon, PageImage } from "./components";

const ROW_HEIGHT = 196;
type PageDrag = {
  ids: string[];
  index: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
  selected: boolean;
};

export function ThumbnailPanel({
  document: doc,
  selection,
  onSelect,
  onInsertion,
  onMove,
  panelRef,
  disabled,
  showInsertion,
  clipboardCount,
  clipboardSource,
  imageDropAt = null,
}: {
  document: DocumentView;
  selection: Selection;
  onSelect: (index: number, event: MouseEvent | KeyboardEvent) => void;
  onInsertion: (at: number) => void;
  onMove: (at: number, ids: string[]) => void;
  panelRef: RefObject<HTMLDivElement | null>;
  disabled: boolean;
  showInsertion: boolean;
  clipboardCount: number;
  clipboardSource: string;
  imageDropAt?: number | null;
}) {
  const parent = useRef<HTMLDivElement>(null);
  const drag = useRef<PageDrag | null>(null);
  const frame = useRef(0);
  const suppressClick = useRef(false);
  const latest = useRef({ doc, disabled, onSelect, onInsertion, onMove });
  latest.current = { doc, disabled, onSelect, onInsertion, onMove };
  const [dropBoundary, setDropBoundary] = useState<number | null>(null);
  const [draggedIds, setDraggedIds] = useState<string[]>([]);
  const [ghost, setGhost] = useState<{
    x: number;
    y: number;
    index: number;
  } | null>(null);
  const virtualizer = useVirtualizer({
    count: doc.pages.length,
    getScrollElement: () => parent.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 2,
  });

  useEffect(() => {
    if (!drag.current?.active)
      virtualizer.scrollToIndex(selection.current, { align: "auto" });
  }, [selection.current, virtualizer]);
  useEffect(() => {
    // Window listeners survive when edge scrolling virtualizes the source away.
    const move = (event: PointerEvent) => pointerMove(event);
    const up = (event: PointerEvent) => pointerUp(event);
    const cancel = () => stopDrag();
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && drag.current?.active) {
        event.preventDefault();
        event.stopImmediatePropagation();
        stopDrag();
      }
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", escape, true);
    return () => {
      cancelAnimationFrame(frame.current);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", escape, true);
    };
  }, []);

  function inside(x: number, y: number) {
    const bounds = parent.current?.getBoundingClientRect();
    return (
      !!bounds &&
      x >= bounds.left &&
      x <= bounds.right &&
      y >= bounds.top &&
      y <= bounds.bottom
    );
  }
  function boundaryAt(clientY: number) {
    const element = parent.current;
    if (!element) return 0;
    const position =
      clientY - element.getBoundingClientRect().top + element.scrollTop;
    return Math.max(
      0,
      Math.min(
        latest.current.doc.pages.length,
        Math.floor((position + ROW_HEIGHT / 2) / ROW_HEIGHT),
      ),
    );
  }
  function stopDrag() {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    drag.current = null;
    setDraggedIds([]);
    setDropBoundary(null);
    setGhost(null);
    setTimeout(() => {
      suppressClick.current = false;
    }, 0);
  }
  function autoScroll() {
    const element = parent.current;
    const active = drag.current;
    if (!element || !active?.active || !inside(active.x, active.y)) {
      frame.current = 0;
      return;
    }
    const bounds = element.getBoundingClientRect();
    const distance =
      active.y < bounds.top + 48
        ? -Math.min(18, (bounds.top + 48 - active.y) / 3)
        : active.y > bounds.bottom - 48
          ? Math.min(18, (active.y - bounds.bottom + 48) / 3)
          : 0;
    if (!distance) {
      frame.current = 0;
      return;
    }
    const previous = element.scrollTop;
    element.scrollTop += distance;
    setDropBoundary(boundaryAt(active.y));
    frame.current =
      element.scrollTop !== previous ? requestAnimationFrame(autoScroll) : 0;
  }
  function pointerMove(event: PointerEvent) {
    const active = drag.current;
    if (!active || latest.current.disabled) return;
    if (!active.active) {
      if (
        Math.hypot(
          event.clientX - active.startX,
          event.clientY - active.startY,
        ) < 6
      )
        return;
      active.active = true;
      suppressClick.current = true;
      setDraggedIds(active.ids);
      if (!active.selected)
        latest.current.onSelect(active.index, {
          shiftKey: false,
          metaKey: false,
          ctrlKey: false,
        } as MouseEvent);
    }
    event.preventDefault();
    active.x = event.clientX;
    active.y = event.clientY;
    setGhost({ x: event.clientX, y: event.clientY, index: active.index });
    setDropBoundary(inside(active.x, active.y) ? boundaryAt(active.y) : null);
    if (!frame.current) frame.current = requestAnimationFrame(autoScroll);
  }
  function pointerUp(event: PointerEvent) {
    const active = drag.current;
    if (!active) return;
    if (active.active) {
      event.preventDefault();
      const ids = new Set(latest.current.doc.pages.map((page) => page.id));
      if (
        !latest.current.disabled &&
        inside(event.clientX, event.clientY) &&
        active.ids.every((id) => ids.has(id))
      ) {
        const boundary = boundaryAt(event.clientY);
        latest.current.onInsertion(boundary);
        latest.current.onMove(boundary, active.ids);
      }
    }
    stopDrag();
  }

  return (
    <>
      <aside
        className={`thumbnail-panel ${draggedIds.length ? "is-reordering" : ""}`}
        aria-label="Page thumbnails"
        ref={panelRef}
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            onSelect(
              Math.max(
                0,
                Math.min(
                  doc.pages.length - 1,
                  selection.current + (event.key === "ArrowDown" ? 1 : -1),
                ),
              ),
              event,
            );
          }
        }}
      >
        <div className="panel-heading">
          <span>Pages</span>
          <span>{doc.pages.length}</span>
        </div>
        <div className="thumbnail-scroll" ref={parent}>
          <div
            className="thumbnail-list"
            style={{ height: virtualizer.getTotalSize(), position: "relative" }}
            role="group"
            aria-label="Select PDF pages"
          >
            {virtualizer.getVirtualItems().map((item) => {
              const page = doc.pages[item.index];
              const selected = selection.ids.includes(page.id);
              return (
                <div
                  className={`thumbnail-row ${imageDropAt === item.index ? "image-drop-before" : ""}`}
                  data-page-index={item.index}
                  key={page.id}
                  style={{
                    position: "absolute",
                    top: item.start,
                    height: ROW_HEIGHT,
                    width: "100%",
                  }}
                >
                  <button
                    className={`insertion-target ${showInsertion && dropBoundary === null && selection.insertion === item.index ? "active" : ""}`}
                    aria-label={`Insert before page ${item.index + 1}`}
                    onClick={() => onInsertion(item.index)}
                  >
                    <span />
                    {clipboardCount > 0 &&
                      showInsertion &&
                      dropBoundary === null &&
                      selection.insertion === item.index && (
                        <small className="paste-count" title={clipboardSource}>
                          +{clipboardCount}
                        </small>
                      )}
                  </button>
                  <button
                    className={`thumbnail ${selected ? "selected" : ""} ${draggedIds.includes(page.id) ? "dragging-thumbnail" : ""}`}
                    aria-pressed={selected}
                    aria-label={`Page ${item.index + 1}`}
                    aria-description={
                      disabled
                        ? undefined
                        : "Drag to move this page. Drop between thumbnails."
                    }
                    draggable={false}
                    data-reorderable={!disabled}
                    onPointerDown={(event) => {
                      if (
                        disabled ||
                        event.button !== 0 ||
                        event.pointerType === "touch"
                      )
                        return;
                      drag.current = {
                        ids: selected ? [...selection.ids] : [page.id],
                        index: item.index,
                        selected,
                        startX: event.clientX,
                        startY: event.clientY,
                        x: event.clientX,
                        y: event.clientY,
                        active: false,
                      };
                    }}
                    onClick={(event) => {
                      if (suppressClick.current) {
                        event.preventDefault();
                        event.stopPropagation();
                        return;
                      }
                      onSelect(item.index, event);
                    }}
                  >
                    <div className="thumbnail-paper">
                      <PageImage
                        documentId={doc.id}
                        page={page}
                        width={160}
                        thumbnail
                      />
                      {selected && (
                        <span className="selection-check">
                          <Icon name="check" size={12} />
                        </span>
                      )}
                    </div>
                    <span
                      className={`page-number ${selection.current === item.index ? "current" : ""}`}
                    >
                      {item.index + 1}
                    </span>
                  </button>
                </div>
              );
            })}
            {dropBoundary !== null && (
              <div
                className="page-drop-indicator"
                data-drop-boundary={dropBoundary}
                style={{ top: dropBoundary * ROW_HEIGHT + 8 }}
                aria-hidden="true"
              >
                <span />
              </div>
            )}
          </div>
          <button
            className={`insertion-target final-insertion ${imageDropAt === doc.pages.length ? "image-drop-target" : ""} ${showInsertion && dropBoundary === null && selection.insertion === doc.pages.length ? "active" : ""}`}
            aria-label="Insert after last page"
            onClick={() => onInsertion(doc.pages.length)}
          >
            <span />
            {clipboardCount > 0 &&
              showInsertion &&
              dropBoundary === null &&
              selection.insertion === doc.pages.length && (
                <small className="paste-count" title={clipboardSource}>
                  +{clipboardCount}
                </small>
              )}
          </button>
          {!doc.pages.length && (
            <div className="empty-pages">
              <Icon name="file" size={30} />
              <p>No pages</p>
              <small>Paste pages here or undo.</small>
            </div>
          )}
        </div>
      </aside>
      {ghost && (
        <div
          className="thumbnail-drag-ghost"
          style={{ left: ghost.x + 16, top: ghost.y + 12 }}
          aria-hidden="true"
        >
          <Icon name="file" size={20} />
          <span>
            {draggedIds.length > 1
              ? `${draggedIds.length} pages`
              : `Page ${ghost.index + 1}`}
          </span>
        </div>
      )}
    </>
  );
}
