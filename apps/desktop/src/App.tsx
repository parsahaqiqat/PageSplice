import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { open, save, confirm } from "@tauri-apps/plugin-dialog";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { version } from "../package.json";
import {
  native,
  request,
  type DocumentView,
  type PdfError,
  type SearchMatch,
  type HighlightColor,
  type TextRect,
  type ImageRect,
} from "./api";
import { highlightColors, SearchExcerpt } from "./Annotations";
import { DocumentArt, Icon, Modal, Tool } from "./components";
import { SelectField } from "./SelectField";
import {
  Reader,
  readingLayouts,
  FIT_WIDTH,
  FIT_PAGE,
  clampZoom,
  type ReadingLayout,
} from "./Reader";
import { ReadingControls } from "./ReadingControls";
import { ThumbnailPanel } from "./ThumbnailPanel";

import { pruneChats, type InsertPosition } from "./aiClient";
const AiPanel = lazy(() => import("./AiPanel"));
const AiSettings = lazy(() => import("./AiSettings"));

type Recent = { path: string; name: string; pageCount?: number };
export type Selection = {
  ids: string[];
  anchor: number;
  current: number;
  insertion: number;
};
const emptySelection = (): Selection => ({
  ids: [],
  anchor: 0,
  current: 0,
  insertion: 0,
});
const mod = navigator.platform.toUpperCase().includes("MAC") ? "⌘" : "Ctrl";
type PdfView = "workspace" | "pages-only";
function savedPdfView(): PdfView {
  return readPreference<PdfView>("pagesplice.defaultView", "workspace") ===
    "pages-only"
    ? "pages-only"
    : "workspace";
}

function readPreference<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [documents, setDocuments] = useState<DocumentView[]>([]);
  const documentsRef = useRef(documents);
  documentsRef.current = documents;
  const openingPaths = useRef(new Set<string>());
  const operationLock = useRef(false);
  const menuAction = useRef<(action: string) => Promise<void>>(async () => {});
  const [menuConnected, setMenuConnected] = useState(false);
  const [activeId, setActiveId] = useState("");
  const [selections, setSelections] = useState<Record<string, Selection>>({});
  const [clipboardCount, setClipboardCount] = useState(0);
  const [clipboardSource, setClipboardSource] = useState("");
  const [workspaceControls, setWorkspaceControls] =
    useState<HTMLDivElement | null>(null);
  const [readingControls, setReadingControls] = useState<HTMLDivElement | null>(
    null,
  );
  const [recents, setRecents] = useState<Recent[]>(() =>
    readPreference("pagesplice.recents", []),
  );
  const [theme, setTheme] = useState<"light" | "dark" | "system">(() =>
    readPreference("pagesplice.theme", "system"),
  );
  const [busy, setBusy] = useState("");
  const [markdownEngine, setMarkdownEngine] = useState<"fast" | "text">("fast");
  const [error, setError] = useState<PdfError | null>(null);
  const [notification, setNotification] = useState<{
    message: string;
    undo?: DocumentView;
  } | null>(null);
  const toast = notification?.message;
  function setToast(message: string, undo?: DocumentView) {
    setNotification(message ? { message, undo } : null);
  }
  const [modal, setModal] = useState<
    "help" | "export" | "settings" | "move" | "convert" | null
  >(null);
  const [conversionDirection, setConversionDirection] = useState<
    "to-md" | "from-md"
  >("to-md");
  const [conversionInput, setConversionInput] = useState("");
  const [conversionResult, setConversionResult] = useState<{
    output: string;
    warnings: string[];
    duration_ms: number;
  } | null>(null);
  const [passwordPath, setPasswordPath] = useState("");
  const [password, setPassword] = useState("");
  const [passwordRejected, setPasswordRejected] = useState(false);
  const [documentZoom, setDocumentZoom] = useState<Record<string, number>>({});
  const zoom = documentZoom[activeId] ?? FIT_WIDTH;
  const renderedScale = useRef(1);
  const updateRenderedScale = useCallback((scale: number) => {
    renderedScale.current = scale;
  }, []);
  const setZoom = useCallback(
    (value: number) => {
      if (activeId)
        setDocumentZoom((previous) => ({ ...previous, [activeId]: value }));
    },
    [activeId],
  );
  function stepZoom(amount: number) {
    if (!activeId) return;
    setDocumentZoom((previous) => {
      const current = previous[activeId];
      const scale =
        current !== undefined && current > 0 ? current : renderedScale.current;
      return { ...previous, [activeId]: clampZoom(scale + amount) };
    });
  }
  const [defaultView, setDefaultView] = useState<PdfView>(savedPdfView);
  const defaultViewRef = useRef(defaultView);
  defaultViewRef.current = defaultView;
  const [view, setView] = useState<PdfView>(savedPdfView);
  const [workspaceThumbnails, setWorkspaceThumbnails] = useState(() =>
    readPreference("pagesplice.workspaceThumbnails", true),
  );
  useEffect(() => {
    localStorage.setItem(
      "pagesplice.workspaceThumbnails",
      JSON.stringify(workspaceThumbnails),
    );
  }, [workspaceThumbnails]);
  const [readingThumbnails, setReadingThumbnails] = useState(
    () =>
      readPreference<boolean>("pagesplice.readingThumbnails", false) === true,
  );
  const [layout, setLayout] = useState<ReadingLayout>(() => {
    const saved = readPreference("pagesplice.layout", "single-continuous");
    return readingLayouts.some((option) => option.value === saved)
      ? (saved as ReadingLayout)
      : "single-continuous";
  });
  const [navigation, setNavigation] = useState(0);
  const [movePosition, setMovePosition] = useState("1");
  const [readerStatus, setReaderStatus] = useState<{
    is_default: boolean;
    supported: boolean;
    message: string;
  } | null>(null);
  const [readerPending, setReaderPending] = useState(false);
  const [chatVisible, setChatVisible] = useState(false);
  useEffect(() => pruneChats(documents.map((d) => d.id)), [documents]);
  const [textVisible, setTextVisible] = useState(false);
  const [pageText, setPageText] = useState("");
  const [searchVisible, setSearchVisible] = useState(false);
  useEffect(() => {
    if (searchVisible || textVisible) setChatVisible(false);
  }, [searchVisible, textVisible]);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<SearchMatch[]>([]);
  const [activeHit, setActiveHit] = useState(0);
  const searchHits = useMemo(
    () =>
      matches.flatMap((match) =>
        (match.hit_starts?.length ? match.hit_starts : [0]).map((index) => ({
          pageId: match.page_id,
          rect: match.rects[index],
        })),
      ),
    [matches],
  );
  const [searched, setSearched] = useState(false);
  const [searchTruncated, setSearchTruncated] = useState(false);
  const [highlightMode, setHighlightMode] = useState(false);
  const [selectedImage, setSelectedImage] = useState<{
    pageId: string;
    imageId: string;
  } | null>(null);
  useEffect(() => setSelectedImage(null), [activeId]);
  const [highlightColor, setHighlightColor] =
    useState<HighlightColor>("yellow");
  const [searchTarget, setSearchTarget] = useState<{
    pageId: string;
    rect: TextRect;
  } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [imageDropAt, setImageDropAt] = useState<number | null>(null);
  const [dropKind, setDropKind] = useState<"pdf" | "images">("pdf");
  const dropHandler = useRef<
    (paths: string[], at: number | null) => Promise<void>
  >(async () => {});
  const panelRef = useRef<HTMLDivElement>(null);
  const doc = documents.find((d) => d.id === activeId);
  const selection = selections[activeId] ?? emptySelection();
  const currentPage = doc?.pages[selection.current];
  const selectedPlacement =
    selectedImage &&
    doc?.pages
      .find((page) => page.id === selectedImage.pageId)
      ?.images?.find((image) => image.id === selectedImage.imageId);
  const pagesOnly = !!doc && view === "pages-only";
  const thumbnailsVisible = pagesOnly ? readingThumbnails : workspaceThumbnails;
  function toggleThumbnails() {
    if (pagesOnly) setReadingThumbnails((value) => !value);
    else setWorkspaceThumbnails((value) => !value);
  }
  useEffect(() => {
    localStorage.setItem("pagesplice.defaultView", JSON.stringify(defaultView));
  }, [defaultView]);
  useEffect(() => {
    localStorage.setItem(
      "pagesplice.readingThumbnails",
      JSON.stringify(readingThumbnails),
    );
  }, [readingThumbnails]);
  useEffect(() => {
    if (pagesOnly) {
      setChatVisible(false);
      setSearchVisible(false);
      setTextVisible(false);
    }
  }, [pagesOnly]);

  useEffect(() => {
    if (!native) return;
    let live = true;
    let dispose: (() => void) | undefined;
    listen<string>("menu-action", ({ payload }) => {
      void menuAction
        .current(payload)
        .catch((cause: PdfError) => setError(cause));
    }).then((unlisten) => {
      if (live) {
        dispose = unlisten;
        setMenuConnected(true);
      } else unlisten();
    });
    return () => {
      live = false;
      dispose?.();
    };
  }, []);
  const menuReady = !busy && !modal && !passwordPath && !error;
  const hasSelection = selection.ids.length > 0;
  const pageStep = layout.startsWith("two") ? 2 : 1;
  const readingRow = Math.floor(selection.current / pageStep);
  const hasPrevious = !!doc && readingRow > 0;
  const hasNext =
    !!doc && readingRow < Math.ceil(doc.pages.length / pageStep) - 1;
  useEffect(() => {
    if (!menuConnected) return;
    void invoke("sync_menu_state", {
      state: {
        ready: menuReady,
        document: !!doc,
        editable: !!doc?.can_edit,
        extractable: !!doc?.can_extract,
        selected: hasSelection,
        clipboard: clipboardCount > 0,
        undo: !!doc?.can_undo,
        redo: !!doc?.can_redo,
        previous: hasPrevious,
        next: hasNext,
        layout,
        thumbnails: thumbnailsVisible,
        text: textVisible,
        view,
      },
    }).catch((cause: unknown) =>
      console.error("Could not update macOS menus", cause),
    );
  }, [
    menuConnected,
    menuReady,
    !!doc,
    doc?.can_edit,
    doc?.can_extract,
    doc?.can_undo,
    doc?.can_redo,
    hasSelection,
    clipboardCount,
    hasPrevious,
    hasNext,
    layout,
    thumbnailsVisible,
    textVisible,
    view,
  ]);

  useEffect(() => {
    if (theme === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    localStorage.setItem("pagesplice.theme", JSON.stringify(theme));
  }, [theme]);
  useEffect(() => {
    localStorage.setItem("pagesplice.recents", JSON.stringify(recents));
  }, [recents]);
  useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(
      () => setNotification(null),
      notification.undo ? 6500 : 4200,
    );
    return () => clearTimeout(timer);
  }, [notification]);
  useEffect(() => {
    localStorage.setItem("pagesplice.layout", JSON.stringify(layout));
  }, [layout]);
  useEffect(() => {
    if (modal !== "settings") return;
    let live = true;
    setReaderStatus(null);
    if (!native) {
      setReaderStatus({
        is_default: false,
        supported: false,
        message: "Available in the desktop app.",
      });
      return;
    }
    invoke<typeof readerStatus>("default_pdf_reader", { change: false })
      .then((status) => {
        if (live) setReaderStatus(status);
      })
      .catch(() => {
        if (live)
          setReaderStatus({
            is_default: false,
            supported: false,
            message: "Could not check the default reader.",
          });
      });
    return () => {
      live = false;
    };
  }, [modal]);

  async function makeDefaultReader() {
    setReaderPending(true);
    try {
      const status = await invoke<NonNullable<typeof readerStatus>>(
        "default_pdf_reader",
        { change: true },
      );
      setReaderStatus(status);
      setToast(status.message);
    } catch (error) {
      setError({
        code: "DEFAULT_READER",
        message:
          typeof error === "string"
            ? error
            : "Could not change the default PDF reader.",
      });
    } finally {
      setReaderPending(false);
    }
  }

  useEffect(() => {
    if (!native) return;
    void getCurrentWindow()
      .setTitle(
        doc
          ? `${doc.name}${doc.dirty ? " — Unsaved changes" : ""} — PageSplice`
          : "PageSplice",
      )
      .catch(() => {});
  }, [doc?.name, doc?.dirty]);

  function updateSelection(next: Partial<Selection>) {
    setSelections((old) => ({
      ...old,
      [activeId]: { ...(old[activeId] ?? emptySelection()), ...next },
    }));
  }
  function updateDocument(updated: DocumentView) {
    const previousView = documents.find((d) => d.id === updated.id);
    setDocuments((old) => old.map((d) => (d.id === updated.id ? updated : d)));
    setSelections((old) => {
      const previous = old[updated.id] ?? emptySelection();
      const ids = previous.ids.filter((id) =>
        updated.pages.some((p) => p.id === id),
      );
      const previousPageId = previousView?.pages[previous.current]?.id;
      const preservedCurrent = updated.pages.findIndex(
        (p) => p.id === previousPageId,
      );
      const current =
        preservedCurrent >= 0
          ? preservedCurrent
          : Math.min(previous.current, Math.max(0, updated.pages.length - 1));
      const previousAnchorId = previousView?.pages[previous.anchor]?.id;
      const preservedAnchor = updated.pages.findIndex(
        (p) => p.id === previousAnchorId,
      );
      return {
        ...old,
        [updated.id]: {
          ...previous,
          current,
          anchor: preservedAnchor >= 0 ? preservedAnchor : current,
          ids: ids.length
            ? ids
            : updated.pages[current]
              ? [updated.pages[current].id]
              : [],
          insertion: Math.min(previous.insertion, updated.pages.length),
        },
      };
    });
  }
  async function perform<T>(
    label: string,
    action: () => Promise<T>,
  ): Promise<T | undefined> {
    if (operationLock.current) return;
    operationLock.current = true;
    setBusy(label);
    try {
      return await action();
    } catch (e) {
      const failure = e as PdfError;
      setError({
        code: failure.code ?? "UNEXPECTED_ERROR",
        message: failure.message ?? String(e),
      });
    } finally {
      operationLock.current = false;
      setBusy("");
    }
  }
  const openPath = useCallback(async (path: string, secret?: string) => {
    const existing = documentsRef.current.find((d) => d.path === path);
    if (existing) {
      setActiveId(existing.id);
      setView(defaultViewRef.current);
      return;
    }
    if (openingPaths.current.has(path)) return;
    openingPaths.current.add(path);
    setBusy("Opening PDF");
    try {
      const opened = await request<DocumentView>("open", {
        path,
        password: secret ?? null,
      });
      setDocuments((old) => [...old, opened]);
      setActiveId(opened.id);
      setView(defaultViewRef.current);
      setSelections((old) => ({
        ...old,
        [opened.id]: {
          ids: opened.pages[0] ? [opened.pages[0].id] : [],
          anchor: 0,
          current: 0,
          insertion: 0,
        },
      }));
      setRecents((old) =>
        [
          {
            path: opened.path,
            name: opened.name,
            pageCount: opened.pages.length,
          },
          ...old.filter((r) => r.path !== opened.path),
        ].slice(0, 6),
      );
      setPasswordPath("");
      setPassword("");
    } catch (e) {
      const failure = e as PdfError;
      if (failure.code === "PASSWORD_REQUIRED") {
        setPasswordRejected(!!secret);
        setPasswordPath(path);
        setPassword("");
      } else {
        setPasswordPath("");
        setError({
          code: failure.code ?? "OPEN_FAILED",
          message: failure.message ?? String(e),
        });
      }
    } finally {
      openingPaths.current.delete(path);
      setBusy("");
    }
  }, []);

  useEffect(() => {
    if (!native) return;
    let live = true;
    let dispose: (() => void) | undefined;
    const drain = async () => {
      const paths = await invoke<string[]>("pending_open_paths");
      for (const path of paths ?? []) if (live) await openPath(path);
    };
    listen("pdf-open-available", () => {
      void drain();
    }).then((fn) => {
      if (live) {
        dispose = fn;
        void drain();
      } else fn();
    });
    return () => {
      live = false;
      dispose?.();
    };
  }, [openPath]);

  async function openFiles() {
    if (!native) {
      await perform("Opening", () => request("open"));
      return;
    }
    const paths = await open({
      multiple: true,
      filters: [{ name: "PDF documents", extensions: ["pdf"] }],
    });
    for (const path of paths
      ? typeof paths === "string"
        ? [paths]
        : paths
      : [])
      await openPath(path);
  }
  async function openExample() {
    await perform("Opening sample", async () => {
      const opened = await request<DocumentView>("example");
      setDocuments((old) => [...old, opened]);
      setActiveId(opened.id);
      setView(defaultViewRef.current);
      setSelections((old) => ({
        ...old,
        [opened.id]: {
          ids: [opened.pages[0].id],
          anchor: 0,
          current: 0,
          insertion: 0,
        },
      }));
    });
  }
  async function closeDocument(target: DocumentView) {
    if (
      target.dirty &&
      !(await confirm(`Discard unsaved page changes in ${target.name}?`, {
        title: "Unsaved changes",
        kind: "warning",
      }))
    )
      return;
    await perform("Closing PDF", async () => {
      await request("close", { document_id: target.id });
      setDocuments((old) => old.filter((d) => d.id !== target.id));
      setDocumentZoom((previous) => {
        if (!(target.id in previous)) return previous;
        const next = { ...previous };
        delete next[target.id];
        return next;
      });
      if (target.id === activeId)
        setActiveId(documents.find((d) => d.id !== target.id)?.id ?? "");
    });
  }

  dropHandler.current = async (paths, at) => {
    if (busy || modal || passwordPath || error) {
      setToast("Finish the current action, then drop the files again.");
      return;
    }
    const imagePaths = paths.filter((path) =>
      /\.(png|jpe?g|webp|gif|bmp|tiff?)$/i.test(path),
    );
    const pdfPaths = paths.filter((path) => /\.pdf$/i.test(path));
    if (imagePaths.length) {
      if (!doc)
        setError({
          code: "PDF_REQUIRED",
          message: "Open a PDF before dropping images to add pages.",
        });
      else await insertImagePages(imagePaths, at ?? selection.current + 1);
    }
    for (const path of pdfPaths) await openPath(path);
    if (!imagePaths.length && !pdfPaths.length)
      setError({
        code: "UNSUPPORTED_FILE",
        message: "Drop PDFs or PNG, JPEG, WebP, GIF, BMP, or TIFF images.",
      });
  };
  useEffect(() => {
    if (!native) return;
    let dispose: (() => void) | undefined;
    let disposeScale: (() => void) | undefined;
    let live = true;
    let paths: string[] = [];
    const window = getCurrentWindow();
    // Tauri drag positions are physical pixels; DOM bounds are logical pixels.
    let scale = globalThis.devicePixelRatio || 1;
    void window
      .scaleFactor()
      .then((value) => {
        if (live) scale = value;
      })
      .catch(() => {});
    void window
      .onScaleChanged(({ payload }) => {
        scale = payload.scaleFactor;
      })
      .then((fn) => {
        if (live) disposeScale = fn;
        else fn();
      });
    const boundary = (position: { x: number; y: number }) => {
      const x = position.x / scale,
        y = position.y / scale;
      const scroll = globalThis.document.querySelector(".thumbnail-scroll");
      const bounds = scroll?.getBoundingClientRect();
      if (
        !bounds ||
        x < bounds.left ||
        x > bounds.right ||
        y < bounds.top ||
        y > bounds.bottom
      )
        return null;
      const rows = Array.from(
        scroll!.querySelectorAll<HTMLElement>("[data-page-index]"),
      );
      for (const row of rows) {
        const rect = row.getBoundingClientRect();
        if (y <= rect.top + rect.height / 2)
          return Number(row.dataset.pageIndex);
      }
      return rows.length ? Number(rows.at(-1)!.dataset.pageIndex) + 1 : 0;
    };
    window
      .onDragDropEvent((event) => {
        const payload = event.payload;
        if (payload.type === "enter") paths = payload.paths;
        if (payload.type === "enter" || payload.type === "over") {
          setDragging(true);
          setDropKind(
            paths.some((path) =>
              /\.(png|jpe?g|webp|gif|bmp|tiff?)$/i.test(path),
            )
              ? "images"
              : "pdf",
          );
          setImageDropAt(boundary(payload.position));
        } else {
          setDragging(false);
          setImageDropAt(null);
          if (payload.type === "drop")
            void dropHandler.current(payload.paths, boundary(payload.position));
          paths = [];
        }
      })
      .then((fn) => {
        if (live) dispose = fn;
        else fn();
      });
    return () => {
      live = false;
      dispose?.();
      disposeScale?.();
    };
  }, [openPath]);
  useEffect(() => {
    if (!native) return;
    let dispose: (() => void) | undefined;
    let live = true;
    getCurrentWindow()
      .onCloseRequested(async (event) => {
        if (documents.some((d) => d.dirty)) {
          event.preventDefault();
          if (
            await confirm("Discard unsaved page changes and quit PageSplice?", {
              title: "Unsaved changes",
              kind: "warning",
            })
          )
            await getCurrentWindow().destroy();
        }
      })
      .then((fn) => {
        if (live) dispose = fn;
        else fn();
      });
    return () => {
      live = false;
      dispose?.();
    };
  }, [documents]);
  useEffect(() => {
    setMatches([]);
    setSearched(false);
    setPageText("");
  }, [activeId, doc?.pages.length]);
  useEffect(() => {
    if (!textVisible || !doc || !currentPage) return;
    let live = true;
    setPageText("Loading embedded text…");
    request<{ text: string }>("text", {
      document_id: doc.id,
      page_id: currentPage.id,
    })
      .then((data) => {
        if (live)
          setPageText(
            data.text ||
              "No embedded text was found on this page. It may require OCR.",
          );
      })
      .catch((e: PdfError) => {
        if (live) setPageText(e.message);
      });
    return () => {
      live = false;
    };
  }, [textVisible, doc?.id, currentPage?.id]);

  function selectPage(
    index: number,
    event?: Pick<MouseEvent, "shiftKey" | "metaKey" | "ctrlKey">,
  ) {
    if (!doc?.pages[index]) return;
    let ids = [doc.pages[index].id];
    if (event?.shiftKey)
      ids = doc.pages
        .slice(
          Math.min(selection.anchor, index),
          Math.max(selection.anchor, index) + 1,
        )
        .map((p) => p.id);
    else if (event?.metaKey || event?.ctrlKey)
      ids = selection.ids.includes(ids[0])
        ? selection.ids.filter((id) => id !== ids[0])
        : [...selection.ids, ...ids];
    updateSelection({
      ids,
      current: index,
      insertion: index,
      anchor: event?.shiftKey ? selection.anchor : index,
    });
    setNavigation((value) => value + 1);
  }
  function jumpToSearchHit(hit: number) {
    const target = searchHits[hit];
    if (!doc || !target) return;
    const index = doc.pages.findIndex((page) => page.id === target.pageId);
    if (index < 0) return;
    setActiveHit(hit);
    selectPage(index);
    setSearchTarget(target.rect ? target : null);
  }
  async function edit(
    operation: "delete" | "paste" | "undo" | "redo" | "move",
    args: Record<string, unknown> = {},
  ) {
    if (!doc || busy) return;
    await perform(
      `${operation === "paste" ? "Inserting" : "Updating"} pages`,
      async () => {
        const updated = await request<DocumentView>(operation, {
          document_id: doc.id,
          ...args,
        });
        updateDocument(updated);
        if (operation === "delete" || operation === "paste") {
          const count = Math.abs(updated.pages.length - doc.pages.length);
          if (count)
            setToast(
              `${count} ${count === 1 ? "page" : "pages"} ${operation === "paste" ? "pasted" : "deleted"}.`,
              updated,
            );
        } else if (operation === "undo" || operation === "redo") {
          setNotification(null);
        }
      },
    );
  }
  async function copy() {
    if (!doc || !selection.ids.length) return;
    await perform("Copying pages", async () => {
      const result = await request<{ count: number }>("copy", {
        document_id: doc.id,
        page_ids: selection.ids,
      });
      setClipboardCount(result.count);
      setClipboardSource(doc.name);
      setToast(
        `${result.count} ${result.count === 1 ? "page" : "pages"} copied. Switch tabs to paste.`,
      );
    });
  }
  async function addHighlight(pageId: string, start: number, end: number) {
    if (!doc || busy || !doc.can_annotate) return;
    await perform("Highlighting", async () => {
      const updated = await request<DocumentView>("highlight", {
        document_id: doc.id,
        page_id: pageId,
        start,
        end,
        color: highlightColor,
      });
      updateDocument(updated);
      window.getSelection()?.removeAllRanges();
    });
  }
  async function removeHighlight(pageId: string, highlightId: string) {
    if (!doc || busy || !doc.can_annotate) return;
    await perform("Removing highlight", async () => {
      updateDocument(
        await request<DocumentView>("remove_highlight", {
          document_id: doc.id,
          page_id: pageId,
          highlight_id: highlightId,
        }),
      );
    });
  }
  async function insertImagePages(paths: string[], at: number) {
    if (!doc || busy) return;
    const target = doc;
    const insertion = Math.max(0, Math.min(at, target.pages.length));
    await perform("Adding image pages", async () => {
      const updated = await request<DocumentView>("insert_image_pages", {
        document_id: target.id,
        paths,
        at: insertion,
      });
      updateDocument(updated);
      const inserted = updated.pages.slice(insertion, insertion + paths.length);
      setSelections((old) => ({
        ...old,
        [target.id]: {
          ids: inserted.map((page) => page.id),
          current: insertion,
          anchor: insertion,
          insertion: insertion + inserted.length,
        },
      }));
      setNavigation((value) => value + 1);
      setToast(
        `${paths.length === 1 ? "Image added as a new page." : `${paths.length} images added as new pages.`}`,
      );
    });
  }
  async function insertAiPages(
    pages: string[],
    position: InsertPosition,
  ): Promise<number | undefined> {
    if (!doc?.can_edit || busy) return;
    return perform("Adding pages", async () => {
      const updated = await request<DocumentView>("insert_markdown_pages", {
        document_id: doc.id,
        pages,
        position,
      });
      const previousIds = new Set(doc.pages.map((page) => page.id));
      const inserted = updated.pages.filter(
        (page) => !previousIds.has(page.id),
      );
      const at = updated.pages.findIndex((page) => page.id === inserted[0]?.id);
      updateDocument(updated);
      if (at >= 0) {
        setSelections((old) => ({
          ...old,
          [doc.id]: {
            ids: inserted.map((page) => page.id),
            current: at,
            anchor: at,
            insertion: at + inserted.length,
          },
        }));
        setNavigation((value) => value + 1);
      }
      return inserted.length;
    });
  }
  async function addImage() {
    if (!doc || !currentPage || busy || !doc.can_add_images) return;
    const selected = await open({
      multiple: false,
      filters: [
        {
          name: "Images",
          extensions: [
            "png",
            "jpg",
            "jpeg",
            "webp",
            "gif",
            "bmp",
            "tif",
            "tiff",
          ],
        },
      ],
    });
    const path = Array.isArray(selected) ? selected[0] : selected;
    if (!path) return;
    await perform("Adding image", async () => {
      const updated = await request<DocumentView>("add_image", {
        document_id: doc.id,
        page_id: currentPage.id,
        path,
      });
      updateDocument(updated);
      setHighlightMode(false);
      const image = updated.pages
        .find((page) => page.id === currentPage.id)
        ?.images.at(-1);
      if (image)
        setSelectedImage({ pageId: currentPage.id, imageId: image.id });
      setToast("Drag to move. Use the corner to resize.");
    });
  }
  async function changeImage(
    pageId: string,
    imageId: string,
    rect: ImageRect,
  ): Promise<boolean> {
    if (!doc || busy) return false;
    let saved = false;
    await perform("Updating image", async () => {
      updateDocument(
        await request<DocumentView>("update_image", {
          document_id: doc.id,
          page_id: pageId,
          image_id: imageId,
          rect,
        }),
      );
      saved = true;
    });
    return saved;
  }
  async function removeImage(pageId: string, imageId: string) {
    if (!doc || busy) return;
    await perform("Removing image", async () => {
      updateDocument(
        await request<DocumentView>("remove_image", {
          document_id: doc.id,
          page_id: pageId,
          image_id: imageId,
        }),
      );
      setSelectedImage(null);
    });
  }
  function moveToBoundary(boundary: number, pageIds = selection.ids) {
    if (!doc) return;
    const moving = new Set(pageIds);
    const removedBefore = doc.pages
      .slice(0, boundary)
      .filter((page) => moving.has(page.id)).length;
    void edit("move", {
      page_ids: pageIds,
      at: boundary - removedBefore,
    });
  }
  async function exportFile(kind: "pdf" | "md") {
    if (!doc || busy) return;
    if (!doc.pages.length) {
      setError({
        code: "EMPTY_DOCUMENT",
        message: "Add pages or undo the deletion before exporting.",
      });
      return;
    }
    const output = await save({
      defaultPath:
        doc.name.replace(/\.pdf$/i, "") +
        (kind === "pdf" ? "-edited.pdf" : ".md"),
      filters: [
        {
          name: kind === "pdf" ? "PDF document" : "Markdown",
          extensions: [kind],
        },
      ],
    });
    if (!output) return;
    let acknowledgeSignatures = false;
    if (kind === "pdf") {
      const accepted = await confirm(
        "Page visuals and text are verified on export. Document-level bookmarks, tags, forms and encryption may not be preserved. Rewriting signed PDFs invalidates their signatures. Continue?",
        { title: "Save a new PDF", kind: "warning" },
      );
      if (!accepted) return;
      acknowledgeSignatures = true;
    }
    await perform(
      kind === "pdf" ? "Saving and verifying PDF" : "Exporting embedded text",
      async () => {
        const args = {
          document_id: doc.id,
          output,
          overwrite: false,
          acknowledge_signatures: acknowledgeSignatures,
          page_markers: true,
          engine: markdownEngine,
        };
        const operation = kind === "pdf" ? "save" : "markdown";
        let result;
        try {
          result = await request<{
            document?: DocumentView;
            duration_ms?: number;
          }>(operation, args);
        } catch (e) {
          if ((e as PdfError).code !== "OUTPUT_EXISTS") throw e;
          if (
            !(await confirm(
              "This file already exists. Replace it with the exported document?",
              { title: "Replace existing file?", kind: "warning" },
            ))
          )
            return;
          result = await request<{
            document?: DocumentView;
            duration_ms?: number;
          }>(operation, {
            ...args,
            overwrite: true,
          });
        }
        if (result.document) updateDocument(result.document);
        setModal(null);
        setToast(
          kind === "pdf"
            ? "Saved and verified."
            : `Markdown saved in ${result.duration_ms ?? 0} ms.`,
        );
      },
    );
  }

  function quickConvert(direction: "to-md" | "from-md") {
    setConversionDirection(direction);
    setConversionInput("");
    setConversionResult(null);
    setModal("convert");
    void chooseConversionInput(direction);
  }
  async function chooseConversionInput(direction = conversionDirection) {
    if (!native) {
      setError({
        code: "DESKTOP_REQUIRED",
        message: "Open the desktop app to convert local files.",
      });
      return;
    }
    const selected = await open({
      multiple: false,
      filters: [
        {
          name: direction === "to-md" ? "PDF document" : "Markdown document",
          extensions: direction === "to-md" ? ["pdf"] : ["md", "markdown"],
        },
      ],
    });
    if (typeof selected === "string") {
      setConversionInput(selected);
      setConversionResult(null);
    } else if (Array.isArray(selected) && selected[0]) {
      setConversionInput(selected[0]);
      setConversionResult(null);
    }
  }
  async function convertDocument() {
    if (!conversionInput || busy) return;
    const extension = conversionDirection === "to-md" ? "md" : "pdf";
    const output = await save({
      defaultPath:
        conversionInput.replace(/\.(pdf|md|markdown)$/i, "") +
        (extension === "pdf" ? "-typeset.pdf" : ".md"),
      filters: [
        {
          name: extension === "pdf" ? "PDF document" : "Markdown",
          extensions: [extension],
        },
      ],
    });
    if (!output) return;
    await perform("Converting document", async () => {
      const opened = documents.find(
        (document) => document.path === conversionInput,
      );
      const report = await request<{
        warnings?: (string | { message: string })[];
        duration_ms: number;
      }>(
        extension === "pdf"
          ? "markdown_to_pdf"
          : opened
            ? "markdown"
            : "convert_file",
        {
          input: conversionInput,
          document_id: opened?.id,
          output,
          overwrite: false,
          engine: "fast",
          page_markers: true,
        },
      );
      setConversionResult({
        output,
        duration_ms: report.duration_ms,
        warnings: (report.warnings ?? []).map((warning) =>
          typeof warning === "string" ? warning : warning.message,
        ),
      });
    });
  }

  menuAction.current = async (action) => {
    if (!menuReady || operationLock.current) return;
    switch (action) {
      case "open":
        await openFiles();
        return;
      case "example":
        await openExample();
        return;
      case "settings":
        setModal("settings");
        return;
      case "help":
        setModal("help");
        return;
      case "to-md":
        quickConvert("to-md");
        return;
      case "from-md":
        quickConvert("from-md");
        return;
      case "quit":
        if (
          documents.some((document) => document.dirty) &&
          !(await confirm("Discard unsaved page changes and quit PageSplice?", {
            title: "Unsaved changes",
            kind: "warning",
          }))
        )
          return;
        await invoke("quit_app");
        return;
    }
    if (!doc) return;
    if (action.startsWith("layout-")) {
      const option = readingLayouts.find(
        ({ value }) => value === action.slice(7),
      );
      if (option) setLayout(option.value);
      return;
    }
    switch (action) {
      case "save":
        await exportFile("pdf");
        break;
      case "export-md":
        if (doc.can_extract) await exportFile("md");
        break;
      case "close":
        await closeDocument(doc);
        break;
      case "find":
        if (doc.can_extract) {
          setView("workspace");
          setSearchVisible(true);
        }
        break;
      case "undo-pages":
        if (doc.can_undo) await edit("undo");
        break;
      case "redo-pages":
        if (doc.can_redo) await edit("redo");
        break;
      case "copy-pages":
        if (doc.can_extract) await copy();
        break;
      case "paste-pages":
        if (doc.can_edit && clipboardCount)
          await edit("paste", { at: selection.insertion });
        break;
      case "select-pages":
        updateSelection({ ids: doc.pages.map((page) => page.id) });
        break;
      case "delete-pages":
        if (doc.can_edit && hasSelection)
          await edit("delete", { page_ids: selection.ids });
        break;
      case "move":
        if (doc.can_edit && hasSelection) {
          setMovePosition("1");
          setModal("move");
        }
        break;
      case "move-first":
        if (doc.can_edit && hasSelection) moveToBoundary(0);
        break;
      case "move-last":
        if (doc.can_edit && hasSelection) moveToBoundary(doc.pages.length);
        break;
      case "thumbnails":
        toggleThumbnails();
        break;
      case "view-workspace":
        setView("workspace");
        break;
      case "view-pages-only":
        setView((value) =>
          value === "pages-only" ? "workspace" : "pages-only",
        );
        break;
      case "text":
        if (doc.can_extract) {
          setView("workspace");
          setTextVisible((value) => !value);
        }
        break;
      case "zoom-in":
        stepZoom(0.1);
        break;
      case "zoom-out":
        stepZoom(-0.1);
        break;
      case "actual-size":
        setZoom(1);
        break;
      case "fit-page":
        setZoom(FIT_PAGE);
        break;
      case "fit-width":
        setZoom(FIT_WIDTH);
        break;
      case "previous":
        selectPage(Math.max(0, (readingRow - 1) * pageStep));
        break;
      case "next":
        selectPage(Math.min(doc.pages.length - 1, (readingRow + 1) * pageStep));
        break;
      case "first":
        selectPage(0);
        break;
      case "last":
        selectPage(doc.pages.length - 1);
        break;
    }
  };

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (
        event.key === "Escape" &&
        pagesOnly &&
        !modal &&
        !passwordPath &&
        !error
      ) {
        event.preventDefault();
        if (highlightMode) {
          setHighlightMode(false);
          window.getSelection()?.removeAllRanges();
        } else setView("workspace");
        return;
      }
      if (
        target.closest(
          'input,textarea,[role="combobox"],[role="listbox"],[contenteditable="true"]',
        ) ||
        modal ||
        passwordPath ||
        error
      )
        return;
      const command = event.metaKey || event.ctrlKey;
      const pageFocus =
        !pagesOnly &&
        (!!panelRef.current?.contains(document.activeElement) ||
          !!target.closest(".page-viewport"));
      if (command && event.shiftKey && event.key.toLowerCase() === "p" && doc) {
        event.preventDefault();
        setView((value) =>
          value === "pages-only" ? "workspace" : "pages-only",
        );
        return;
      }
      if (command && event.key.toLowerCase() === "o") {
        event.preventDefault();
        if (!busy) void openFiles();
      }
      if (command && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!busy) void exportFile("pdf");
      }
      if (command && event.key.toLowerCase() === "f" && doc?.can_extract) {
        event.preventDefault();
        setView("workspace");
        setSearchVisible((v) => !v);
      }
      if (command && event.key.toLowerCase() === "z" && doc) {
        event.preventDefault();
        void edit(event.shiftKey ? "redo" : "undo");
      }
      if (
        command &&
        event.key.toLowerCase() === "c" &&
        pageFocus &&
        !window.getSelection()?.toString()
      ) {
        event.preventDefault();
        void copy();
      }
      if (
        command &&
        event.key.toLowerCase() === "v" &&
        pageFocus &&
        clipboardCount
      ) {
        event.preventDefault();
        void edit("paste", { at: selection.insertion });
      }
      if (command && event.key.toLowerCase() === "a" && pageFocus && doc) {
        event.preventDefault();
        updateSelection({ ids: doc.pages.map((p) => p.id) });
      }
      if (
        (event.key === "Delete" || event.key === "Backspace") &&
        pageFocus &&
        selection.ids.length
      ) {
        event.preventDefault();
        void edit("delete", { page_ids: selection.ids });
      }
      if (command && event.altKey && event.key === "ArrowUp" && doc) {
        event.preventDefault();
        moveToBoundary(0);
      }
      if (command && event.altKey && event.key === "ArrowDown" && doc) {
        event.preventDefault();
        moveToBoundary(doc.pages.length);
      }
      if (command && doc && ["+", "=", "-"].includes(event.key)) {
        event.preventDefault();
        stepZoom(event.key === "-" ? -0.1 : 0.1);
      }
      if (event.key === "Escape") {
        updateSelection({ ids: [] });
        setSearchVisible(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  return (
    <div
      className={`app-shell ${doc ? "document-workspace" : ""} ${pagesOnly ? `pages-only-workspace ${highlightMode ? "reading-annotating" : ""}` : ""}`}
      onDragOver={(event) => {
        event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        if (!native && event.dataTransfer.files.length)
          setError({
            code: "DESKTOP_REQUIRED",
            message:
              "Use the native PageSplice app to open local PDF files. Run pnpm desktop.",
          });
      }}
    >
      {!pagesOnly && (
        <nav className="document-tabs" aria-label="Open PDFs">
          <button
            className="home-tab"
            aria-label="PageSplice home"
            title="Home"
            aria-current={!doc ? "page" : undefined}
            onClick={() => setActiveId("")}
          >
            <img src="/app-icon.svg" alt="" />
          </button>
          <div className="tab-strip">
            {documents.map((d) => (
              <div
                className={`document-tab ${d.id === activeId ? "active" : ""}`}
                key={d.id}
              >
                <button
                  aria-pressed={d.id === activeId}
                  onClick={() => setActiveId(d.id)}
                  title={d.path}
                >
                  <Icon name="file" size={16} />
                  <span>{d.name}</span>
                  {d.dirty && (
                    <span className="dirty-dot" aria-label="Unsaved changes" />
                  )}
                </button>
                <Tool
                  label={`Close ${d.name}`}
                  icon="close"
                  onClick={() => void closeDocument(d)}
                  disabled={!!busy}
                />
              </div>
            ))}
          </div>
          <div className="tab-actions">
            <Tool
              label="Convert"
              icon="convert"
              className="button outlined small"
              disabled={!!busy}
              onClick={() => {
                setConversionInput("");
                setConversionResult(null);
                setModal("convert");
              }}
            >
              <span>Convert</span>
            </Tool>
            <Tool
              label="Open PDF"
              icon="open"
              className="button outlined small"
              disabled={!!busy}
              onClick={() => void openFiles()}
            >
              <span>Open PDF</span>
            </Tool>
            <Tool
              label="Settings"
              icon="settings"
              onClick={() => setModal("settings")}
            />
            <Tool label="Help" icon="help" onClick={() => setModal("help")} />
          </div>
        </nav>
      )}
      {!doc ? (
        <div className="welcome-layout">
          <aside className="welcome-sidebar">
            <div className="recent-heading">
              <h2>Recent</h2>
              {recents.length > 0 && (
                <button className="text-button" onClick={() => setRecents([])}>
                  Clear
                </button>
              )}
            </div>
            {recents.length ? (
              recents.map((recent) => (
                <button
                  className="recent-file"
                  key={recent.path}
                  onClick={() => void openPath(recent.path)}
                  title={recent.path}
                >
                  <Icon name="file" size={19} />
                  <span>
                    {recent.name}
                    {recent.pageCount !== undefined && (
                      <small>
                        {recent.pageCount}{" "}
                        {recent.pageCount === 1 ? "page" : "pages"}
                      </small>
                    )}
                    <small title={recent.path}>
                      {recent.path.split(/[/\\]/).slice(0, -1).join("/")}
                    </small>
                  </span>
                </button>
              ))
            ) : (
              <div className="no-recents">
                <Icon name="folder" size={23} />
                <p>No recent files</p>
              </div>
            )}
            <div className="sidebar-bottom">
              <div className="sidebar-version">
                <span>PageSplice {version}</span>
              </div>
            </div>
          </aside>
          <main className="welcome-main">
            <div className="home-brand">
              <span
                className="home-wordmark"
                role="img"
                aria-label="PageSplice"
              />
              <span>A Chartaab product</span>
            </div>
            <section className="welcome-hero">
              <div className="hero-copy">
                <h1>Put your PDFs in order.</h1>
                <p>Read, arrange, and convert PDFs on your device.</p>
                <button
                  className="button accent open-primary"
                  onClick={() => void openFiles()}
                  disabled={!!busy}
                >
                  <Icon name="open" size={19} /> Open a PDF <kbd>{mod} O</kbd>
                </button>
                <span className="drop-hint">or drop your files anywhere</span>
              </div>
              <DocumentArt />
            </section>
            <div className="quick-convert-actions">
              <button
                aria-label="PDF to Markdown"
                onClick={() => quickConvert("to-md")}
                disabled={!!busy}
              >
                <Icon name="code" size={23} />
                <span>
                  PDF to Markdown
                  <small>Extract text with page references</small>
                </span>
                <Icon name="arrow-right" size={18} />
              </button>
              <button
                aria-label="Markdown to PDF"
                onClick={() => quickConvert("from-md")}
                disabled={!!busy}
              >
                <Icon name="file" size={23} />
                <span>
                  Markdown to PDF<small>Create a clean print layout</small>
                </span>
                <Icon name="arrow-right" size={18} />
              </button>
              <button
                onClick={() => void openExample()}
                disabled={!!busy}
                aria-label="Try a sample PDF"
              >
                <Icon name="file" size={23} />
                <span>
                  Try a sample PDF<small>Explore the workspace</small>
                </span>
                <Icon name="arrow-right" size={18} />
              </button>
            </div>
            <div className="home-terminal">
              <Icon name="terminal" size={18} />
              <code>pagesplice convert report.pdf</code>
              <button
                className="button outlined small"
                onClick={() => setModal("help")}
              >
                CLI guide
              </button>
            </div>
          </main>
        </div>
      ) : (
        <>
          {!pagesOnly && (
            <div className="editor-toolbar">
              <div className="toolbar-group page-actions">
                <Tool
                  label={
                    thumbnailsVisible ? "Hide thumbnails" : "Show thumbnails"
                  }
                  icon="sidebar-left"
                  aria-pressed={thumbnailsVisible}
                  onClick={toggleThumbnails}
                />
                <span className="toolbar-divider" />
                <Tool
                  label="Undo"
                  icon="undo"
                  disabled={!doc.can_undo || !!busy}
                  onClick={() => void edit("undo")}
                />
                <Tool
                  label="Redo"
                  icon="redo"
                  disabled={!doc.can_redo || !!busy}
                  onClick={() => void edit("redo")}
                />
                <span className="toolbar-divider" />
                <Tool
                  label="Copy selected pages"
                  icon="copy"
                  disabled={!selection.ids.length || !!busy}
                  onClick={() => void copy()}
                >
                  <span className="toolbar-label">Copy</span>
                </Tool>
                <Tool
                  label={
                    clipboardCount
                      ? `Paste ${clipboardCount} ${clipboardCount === 1 ? "page" : "pages"} before page ${selection.insertion + 1}`
                      : "Paste"
                  }
                  icon="paste"
                  disabled={!clipboardCount || !doc.can_edit || !!busy}
                  onClick={() =>
                    void edit("paste", { at: selection.insertion })
                  }
                >
                  <span className="toolbar-label">Paste</span>
                  {clipboardCount > 0 && (
                    <span className="count-tag">{clipboardCount}</span>
                  )}
                </Tool>
                <Tool
                  label="Delete selected pages"
                  icon="delete"
                  disabled={!selection.ids.length || !doc.can_edit || !!busy}
                  onClick={() =>
                    void edit("delete", { page_ids: selection.ids })
                  }
                />
                <Tool
                  label="Move selected pages"
                  icon="sort"
                  disabled={!selection.ids.length || !doc.can_edit || !!busy}
                  onClick={() => {
                    setMovePosition(
                      String(
                        Math.min(
                          doc.pages.findIndex((page) =>
                            selection.ids.includes(page.id),
                          ) + 1,
                          doc.pages.length - selection.ids.length + 1,
                        ),
                      ),
                    );
                    setModal("move");
                  }}
                >
                  <span className="toolbar-label">Move</span>
                </Tool>
              </div>
              <div className="toolbar-group markup-actions">
                <Tool
                  label="Highlight text"
                  icon="highlight"
                  aria-pressed={highlightMode}
                  disabled={!!busy || !doc.can_annotate}
                  onClick={() => {
                    setSelectedImage(null);
                    setHighlightMode((value) => !value);
                  }}
                />
                <Tool
                  label="Add image"
                  icon="image"
                  disabled={!!busy || !currentPage || !doc.can_add_images}
                  onClick={() => void addImage()}
                />
              </div>
              <div className="toolbar-group reading-tools">
                <label className="page-jump">
                  <input
                    key={`${doc.id}-${selection.current}-${doc.pages.length}`}
                    type="number"
                    min="1"
                    max={doc.pages.length}
                    defaultValue={doc.pages.length ? selection.current + 1 : 0}
                    aria-label="Go to page"
                    disabled={!doc.pages.length}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        const n = Number(event.currentTarget.value);
                        if (
                          Number.isInteger(n) &&
                          n >= 1 &&
                          n <= doc.pages.length
                        )
                          selectPage(n - 1);
                        else
                          event.currentTarget.value = String(
                            selection.current + 1,
                          );
                      }
                    }}
                  />
                  <span>/ {doc.pages.length}</span>
                </label>
                <div
                  className="workspace-reading-slot"
                  ref={setWorkspaceControls}
                />
              </div>
              <div className="toolbar-group workspace-actions">
                <Tool
                  label="Find"
                  icon="search"
                  aria-pressed={searchVisible}
                  disabled={!doc.can_extract}
                  onClick={() => {
                    setTextVisible(false);
                    setSearchVisible(!searchVisible);
                  }}
                />
                <Tool
                  label="Show selectable page text"
                  icon="text"
                  aria-pressed={textVisible}
                  disabled={!doc.can_extract}
                  onClick={() => {
                    setSearchVisible(false);
                    setTextVisible(!textVisible);
                  }}
                />
                <Tool
                  label="Ask PDF"
                  icon="chat"
                  aria-pressed={chatVisible}
                  onClick={() => {
                    setSearchVisible(false);
                    setTextVisible(false);
                    setChatVisible(!chatVisible);
                  }}
                >
                  <span className="toolbar-label">Ask PDF</span>
                </Tool>
                <Tool
                  label="Pages only"
                  icon="focus"
                  onClick={() => setView("pages-only")}
                />
                <Tool
                  label="Export Markdown"
                  icon="export"
                  onClick={() => setModal("export")}
                  disabled={!!busy || !doc.can_extract}
                />
                <Tool
                  label="Save as"
                  icon="download"
                  className="button accent small"
                  onClick={() => void exportFile("pdf")}
                  disabled={!!busy || !doc.pages.length}
                >
                  <span className="toolbar-label">Save as</span>
                </Tool>
              </div>
            </div>
          )}
          {!pagesOnly && selectedPlacement && selectedImage && (
            <div className="annotation-toolbar">
              <span>{selectedPlacement.name}</span>
              <Tool
                label="Remove selected image"
                icon="delete"
                disabled={!!busy}
                onClick={() =>
                  void removeImage(selectedImage.pageId, selectedImage.imageId)
                }
              >
                Remove
              </Tool>
              <button
                className="button outlined small"
                onClick={() => setSelectedImage(null)}
              >
                Done
              </button>
            </div>
          )}
          {!pagesOnly && highlightMode && doc.can_annotate && (
            <div className="annotation-toolbar">
              <span>Select text to highlight.</span>
              <div role="radiogroup" aria-label="Highlight colour">
                {highlightColors.map((color) => (
                  <input
                    key={color.value}
                    type="radio"
                    name="highlight-colour"
                    checked={highlightColor === color.value}
                    aria-label={color.label}
                    title={color.label}
                    className="highlight-swatch"
                    style={{ backgroundColor: color.hex }}
                    onChange={() => setHighlightColor(color.value)}
                  />
                ))}
              </div>
              <button
                className="button outlined small"
                onClick={() => setHighlightMode(false)}
              >
                Done
              </button>
            </div>
          )}
          <div
            className={`editor-layout ${chatVisible && !pagesOnly ? "with-chat" : ""}`}
          >
            {thumbnailsVisible && (
              <ThumbnailPanel
                key={`thumbnails-${doc.id}`}
                document={doc}
                selection={selection}
                onSelect={selectPage}
                onInsertion={(at) => {
                  updateSelection({ insertion: at });
                  panelRef.current?.focus();
                }}
                onMove={moveToBoundary}
                panelRef={panelRef}
                disabled={!!busy || !doc.can_edit}
                showInsertion={clipboardCount > 0 || dragging}
                clipboardCount={clipboardCount}
                clipboardSource={clipboardSource}
                imageDropAt={dragging ? imageDropAt : null}
              />
            )}
            <Reader
              key={doc.id}
              document={doc}
              current={selection.current}
              navigation={navigation}
              layout={layout}
              onLayout={setLayout}
              zoom={zoom}
              onZoom={setZoom}
              onRenderedScale={updateRenderedScale}
              onNavigate={selectPage}
              onVisible={(current) => updateSelection({ current })}
              onUndo={() => void edit("undo")}
              minimal={pagesOnly}
              controlsHost={pagesOnly ? readingControls : workspaceControls}
              gesturesEnabled={!modal && !error && !passwordPath}
              selectedImage={selectedImage}
              imageBusy={!!busy}
              onSelectImage={(pageId, imageId) =>
                setSelectedImage(imageId ? { pageId, imageId } : null)
              }
              onChangeImage={changeImage}
              onRemoveImage={(pageId, imageId) =>
                void removeImage(pageId, imageId)
              }
              matches={!pagesOnly && searchVisible && searched ? matches : []}
              searchTarget={searchTarget}
              highlightMode={highlightMode && doc.can_annotate}
              onHighlight={(pageId, start, end) =>
                void addHighlight(pageId, start, end)
              }
              onRemoveHighlight={(pageId, id) =>
                void removeHighlight(pageId, id)
              }
            />
            {!pagesOnly && chatVisible && (
              <Suspense
                fallback={
                  <aside className="ai-panel ai-loading" aria-label="Ask PDF">
                    Loading chat…
                  </aside>
                }
              >
                <AiPanel
                  key={doc.id}
                  document={doc}
                  selection={selection.ids}
                  onClose={() => setChatVisible(false)}
                  onSettings={() => setModal("settings")}
                  canInsert={doc.can_edit && !busy}
                  onInsert={insertAiPages}
                  onPage={(id) => {
                    const index = doc.pages.findIndex((p) => p.id === id);
                    if (index >= 0) selectPage(index);
                  }}
                />
              </Suspense>
            )}
            {!pagesOnly && (searchVisible || textVisible) && (
              <aside className="text-panel">
                {searchVisible && (
                  <section>
                    <h3>Find</h3>
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        void perform("Searching", async () => {
                          const result = await request<{
                            matches: SearchMatch[];
                            truncated: boolean;
                          }>("search", { document_id: doc.id, query });
                          setMatches(result.matches);
                          setActiveHit(0);
                          setSearched(true);
                          setSearchTruncated(result.truncated);
                          const first = result.matches[0];
                          if (first) {
                            selectPage(first.index);
                            if (first.rects[0])
                              setSearchTarget({
                                pageId: first.page_id,
                                rect: first.rects[0],
                              });
                          }
                        });
                      }}
                    >
                      <div className="search-input">
                        <Icon name="search" size={17} />
                        <input
                          aria-label="Search document"
                          value={query}
                          onChange={(event) => {
                            setQuery(event.target.value);
                            setSearched(false);
                            setMatches([]);
                            setSearchTarget(null);
                          }}
                          placeholder="Find text…"
                          autoFocus
                          onKeyDown={(event) => {
                            if (event.key === "Escape") {
                              event.stopPropagation();
                              setSearchVisible(false);
                            }
                          }}
                        />
                        <button
                          disabled={!!busy || !query.trim()}
                          aria-label="Run search"
                        >
                          <Icon name="arrow-right" size={17} />
                        </button>
                      </div>
                    </form>
                    {searched && (
                      <div className="search-navigation">
                        <small className="search-summary" role="status">
                          {searchHits.length
                            ? `${activeHit + 1} / ${searchHits.length}`
                            : "No matches"}
                          {searchTruncated && " · First 10,000 results"}
                        </small>
                        {searchHits.length > 1 && (
                          <>
                            <Tool
                              label="Previous match"
                              icon="chevron-up"
                              onClick={() =>
                                jumpToSearchHit(
                                  (activeHit + searchHits.length - 1) %
                                    searchHits.length,
                                )
                              }
                            />
                            <Tool
                              label="Next match"
                              icon="chevron-down"
                              onClick={() =>
                                jumpToSearchHit(
                                  (activeHit + 1) % searchHits.length,
                                )
                              }
                            />
                          </>
                        )}
                      </div>
                    )}
                    <div className="search-results">
                      {matches.map((match) => (
                        <button
                          key={match.page_id}
                          onClick={() =>
                            jumpToSearchHit(
                              searchHits.findIndex(
                                (hit) => hit.pageId === match.page_id,
                              ),
                            )
                          }
                        >
                          <strong>
                            Page {match.index + 1}
                            <small>
                              {" "}
                              · {match.count}{" "}
                              {match.count === 1 ? "match" : "matches"}
                            </small>
                          </strong>
                          <span>
                            <SearchExcerpt text={match.excerpt} query={query} />
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
                {textVisible && (
                  <section>
                    <h3>Page {selection.current + 1} text</h3>
                    <div className="selectable-text" dir="auto">
                      {pageText}
                    </div>
                  </section>
                )}
              </aside>
            )}
          </div>
        </>
      )}
      {!pagesOnly && (
        <footer className="status-bar">
          <span>
            {busy ? (
              <>
                <span className="spinner tiny" />
                {busy}…
              </>
            ) : (
              <>
                <span className={`status-dot ${doc?.dirty ? "unsaved" : ""}`} />
                {doc?.dirty && <strong>Unsaved changes</strong>}
                {doc
                  ? `${doc.pages.length} ${doc.pages.length === 1 ? "page" : "pages"}${selection.ids.length ? ` · ${selection.ids.length} selected` : ""}`
                  : "Ready when you are"}
              </>
            )}
          </span>
          <div>
            {doc && clipboardCount > 0 && (
              <>
                <span className="paste-status" title={clipboardSource}>
                  {selection.insertion >= doc.pages.length
                    ? "Paste lands at the end"
                    : `Paste lands before page ${selection.insertion + 1}`}
                </span>
                <span className="status-divider" />
              </>
            )}
            <Icon name="lock" size={12} />
            <span>On your device</span>
          </div>
        </footer>
      )}
      {pagesOnly && doc && (
        <ReadingControls
          documents={documents}
          activeId={activeId}
          current={selection.current}
          pageCount={doc.pages.length}
          busy={!!busy}
          highlightMode={highlightMode}
          highlightColor={highlightColor}
          canHighlight={doc.can_annotate}
          canUndo={doc.can_undo}
          dirty={doc.dirty}
          onHighlight={() => setHighlightMode((value) => !value)}
          onColor={setHighlightColor}
          onUndo={() => void edit("undo")}
          onSave={() => void exportFile("pdf")}
          thumbnails={thumbnailsVisible}
          onDocument={setActiveId}
          onNavigate={selectPage}
          controlsRef={setReadingControls}
          onThumbnails={toggleThumbnails}
          onWorkspace={() => setView("workspace")}
          onOpen={() => void openFiles()}
          onSettings={() => setModal("settings")}
        />
      )}
      {pagesOnly && busy && (
        <div className="reading-busy" role="status">
          <span className="spinner tiny" />
          {busy}…
        </div>
      )}
      {toast && (
        <div role="status" className="toast">
          <Icon name="check" size={18} />
          <span>{toast}</span>
          {doc && notification?.undo === doc && doc.can_undo && (
            <button
              className="toast-undo"
              disabled={!!busy}
              onClick={() => void edit("undo")}
              aria-label="Undo page edit"
            >
              Undo
            </button>
          )}
          <Tool
            label="Dismiss notification"
            icon="close"
            onClick={() => setToast("")}
          />
        </div>
      )}
      {dragging && (
        <div className="drop-overlay">
          <Icon name="upload" size={44} />
          <h2>{dropKind === "images" ? "Add image pages" : "Open PDFs"}</h2>
          <p>
            {dropKind === "images"
              ? doc
                ? `Drop ${imageDropAt !== null ? (imageDropAt === doc.pages.length ? "after the last page" : `before page ${imageDropAt + 1}`) : "after the current page"}. One image per page.`
                : "Open a PDF first to add images as pages."
              : "Drop PDFs to open them."}
          </p>
        </div>
      )}
      {error && !passwordPath && (
        <Modal title="Action failed" onClose={() => setError(null)}>
          <div className="error-message">
            <Icon name="warning" size={24} />
            <p>{error.message}</p>
          </div>
          <code className="error-code">{error.code}</code>
          <div className="modal-actions">
            <button className="button ink" onClick={() => setError(null)}>
              Close
            </button>
          </div>
        </Modal>
      )}
      {passwordPath && (
        <Modal
          title={`Unlock ${passwordPath.split(/[/\\]/).at(-1) || "PDF"}`}
          onClose={() => {
            setPasswordPath("");
            setPassword("");
          }}
        >
          <p>Enter the PDF password.</p>
          {passwordRejected && (
            <p className="ai-error" role="alert">
              Incorrect password. Try again.
            </p>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const secret = password;
              setPassword("");
              void openPath(passwordPath, secret);
            }}
          >
            <input
              type="password"
              aria-label="PDF password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="off"
            />
            <div className="modal-actions">
              <button
                type="button"
                className="button outlined"
                onClick={() => {
                  setPasswordPath("");
                  setPassword("");
                }}
              >
                Cancel
              </button>
              <button className="button accent" disabled={!!busy || !password}>
                Unlock PDF
              </button>
            </div>
          </form>
        </Modal>
      )}
      {modal === "export" && !error && (
        <Modal title="Export Markdown" onClose={() => setModal(null)}>
          <label className="setting-row">
            <span>
              <strong>Markdown conversion</strong>
            </span>
            <SelectField
              label="Markdown conversion"
              value={markdownEngine}
              onChange={(value) => setMarkdownEngine(value as "fast" | "text")}
              options={[
                { value: "fast", label: "Fast Markdown" },
                { value: "text", label: "Text only" },
              ]}
            />
          </label>
          <button
            className="export-option"
            aria-label="Export Markdown"
            onClick={() => void exportFile("md")}
            disabled={!!busy}
          >
            <Icon name="code" size={25} />
            <span>
              <strong>Markdown</strong>
              <small>
                {markdownEngine === "fast"
                  ? "Text with page references. No OCR."
                  : "Embedded text and page markers. No OCR."}
              </small>
            </span>
            <Icon name="arrow-right" size={18} />
          </button>
          <p className="fine-print">
            Check complex layouts. Images and OCR aren’t included.
          </p>
        </Modal>
      )}
      {modal === "convert" && !error && (
        <Modal
          title={conversionResult ? "File saved" : "Convert file"}
          onClose={() => setModal(null)}
        >
          {conversionResult ? (
            <div className="conversion-result">
              <p>
                {conversionResult.output.split(/[\\/]/).at(-1)} ·{" "}
                {conversionResult.duration_ms} ms
              </p>
              {conversionResult.warnings.length > 0 && (
                <details>
                  <summary>Conversion notes</summary>
                  <ul>
                    {conversionResult.warnings.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                </details>
              )}
              <div className="move-shortcuts">
                <button
                  className="button outlined small"
                  onClick={() => {
                    setConversionResult(null);
                    setConversionInput("");
                  }}
                >
                  Convert another
                </button>
                {conversionDirection === "from-md" && (
                  <button
                    className="button accent small"
                    onClick={() => {
                      setModal(null);
                      void openPath(conversionResult.output);
                    }}
                  >
                    Open converted PDF
                  </button>
                )}
                <button
                  className="button outlined small"
                  onClick={() => setModal(null)}
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <>
              <label className="setting-row">
                <strong>Format</strong>
                <SelectField
                  label="Conversion format"
                  value={conversionDirection}
                  onChange={(value) => {
                    setConversionDirection(value as typeof conversionDirection);
                    setConversionInput("");
                  }}
                  options={[
                    { value: "to-md", label: "PDF to Markdown" },
                    { value: "from-md", label: "Markdown to PDF" },
                  ]}
                />
              </label>
              <button
                className="conversion-input"
                onClick={() => void chooseConversionInput()}
              >
                <Icon name="folder" size={22} />
                <span>
                  {conversionInput
                    ? conversionInput.split(/[\\/]/).at(-1)
                    : "Choose a file"}
                </span>
              </button>
              <p className="fine-print">
                {conversionDirection === "to-md"
                  ? "Structured text with page references. No OCR."
                  : "Alexandria · A4 · Chartaab print theme. Images use alt text."}
              </p>
              <button
                className="button accent conversion-save"
                disabled={!conversionInput || !!busy}
                onClick={() => void convertDocument()}
              >
                {busy
                  ? "Converting…"
                  : conversionDirection === "to-md"
                    ? "Save new Markdown"
                    : "Save new PDF"}
              </button>
            </>
          )}
        </Modal>
      )}
      {modal === "move" && doc && !error && (
        <Modal title="Move pages" onClose={() => setModal(null)}>
          <form
            className="move-form"
            onSubmit={(event) => {
              event.preventDefault();
              const position = Number(movePosition);
              if (
                !Number.isInteger(position) ||
                position < 1 ||
                position > doc.pages.length - selection.ids.length + 1
              )
                return;
              setModal(null);
              void edit("move", { page_ids: selection.ids, at: position - 1 });
            }}
          >
            <label>
              New starting position
              <input
                autoFocus
                aria-label="New starting position"
                data-initial-focus
                type="number"
                min="1"
                max={doc.pages.length - selection.ids.length + 1}
                value={movePosition}
                onChange={(event) => setMovePosition(event.target.value)}
                required
              />
            </label>
            <div className="move-shortcuts">
              <button
                type="button"
                className="button outlined small"
                onClick={() => setMovePosition("1")}
              >
                First
              </button>
              <button
                type="button"
                className="button outlined small"
                onClick={() =>
                  setMovePosition(
                    String(doc.pages.length - selection.ids.length + 1),
                  )
                }
              >
                Last
              </button>
              <button
                className="button accent small"
                type="submit"
                disabled={!!busy}
              >
                Move{" "}
                {selection.ids.length === 1
                  ? "page"
                  : `${selection.ids.length} pages`}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {modal === "settings" && !error && (
        <Modal title="Settings" onClose={() => setModal(null)}>
          <label className="setting-row">
            <span>
              <strong>Appearance</strong>
            </span>
            <SelectField
              label="Appearance"
              value={theme}
              onChange={(value) => setTheme(value as typeof theme)}
              options={[
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
                { value: "system", label: "System" },
              ]}
            />
          </label>
          <label className="setting-row">
            <strong>Default PDF view</strong>
            <SelectField
              label="Default PDF view"
              value={defaultView}
              options={[
                { value: "workspace", label: "Workspace" },
                { value: "pages-only", label: "Pages only" },
              ]}
              onChange={(value) => {
                setDefaultView(value as PdfView);
                setView(value as PdfView);
              }}
            />
          </label>
          <div className="setting-row">
            <span>
              <strong>Recent documents</strong>
              <small>Local paths only.</small>
            </span>
            <button
              className="button outlined small"
              onClick={() => {
                setRecents([]);
                setToast("History cleared.");
              }}
            >
              Clear history
            </button>
          </div>
          <div className="setting-row">
            <span>
              <strong>Default PDF reader</strong>
              <small>{readerStatus?.message ?? "Checking…"}</small>
            </span>
            <button
              className="button outlined small"
              disabled={
                !readerStatus?.supported ||
                readerStatus.is_default ||
                readerPending
              }
              onClick={() => void makeDefaultReader()}
            >
              {readerPending
                ? "Waiting for macOS…"
                : readerStatus?.is_default
                  ? "Default reader"
                  : "Make default"}
            </button>
          </div>
          <Suspense fallback={<p>Loading AI settings…</p>}>
            <AiSettings />
          </Suspense>
          {clipboardCount > 0 && (
            <div className="setting-row">
              <span>
                <strong>Page clipboard</strong>
                <small>
                  {clipboardCount} {clipboardCount === 1 ? "page" : "pages"}{" "}
                  copied.
                </small>
              </span>
              <button
                className="button outlined small"
                onClick={() =>
                  void perform("Clearing page clipboard", async () => {
                    await request("clear_clipboard");
                    setClipboardCount(0);
                    setToast("Page clipboard cleared.");
                  })
                }
              >
                Clear clipboard
              </button>
            </div>
          )}
        </Modal>
      )}
      {modal === "help" && !error && (
        <Modal title="Shortcuts" onClose={() => setModal(null)}>
          <div className="shortcuts">
            {[
              [`${mod} O`, "Open PDFs"],
              [`${mod} S`, "Save as a new PDF"],
              [`${mod} F`, "Find embedded text"],
              [`${mod} ⇧ P`, "Toggle pages only"],
              ["Esc", "Leave pages-only view"],
              [`${mod} C / V`, "Copy / paste pages (sidebar)"],
              [`${mod} Z`, "Undo"],
              [`${mod} ⇧ Z`, "Redo"],
              ["Shift + click", "Select a range of pages"],
              ["Delete", "Delete pages (sidebar)"],
            ].map(([key, label]) => (
              <div key={key}>
                <span>{label}</span>
                <kbd>{key}</kbd>
              </div>
            ))}
          </div>
          <h3>Command line</h3>
          <pre>
            pagesplice convert report.pdf{"\n"}pagesplice convert notes.md{"\n"}
            pagesplice --help
          </pre>
        </Modal>
      )}
    </div>
  );
}
