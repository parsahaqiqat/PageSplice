import { useEffect, useRef, useState, type ReactNode } from "react";
import { pageImage, type PageRef } from "./api";
import { ImageLayer } from "./ImageLayer";

export function Icon({
  name,
  size = 20,
  className = "",
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <use href={`/icons.svg#cb-${name}`} />
    </svg>
  );
}
export function Tool({
  label,
  icon,
  children,
  ...props
}: {
  label: string;
  icon?: string;
  children?: ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" title={label} aria-label={label} {...props}>
      {icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  );
}

export function PageImage({
  documentId,
  page,
  width,
  thumbnail = false,
}: {
  documentId: string;
  page: PageRef;
  width: number;
  thumbnail?: boolean;
}) {
  const [image, setImage] = useState("");
  const [error, setError] = useState("");
  const previousPage = useRef("");
  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    const sourceKey = `${page.source_id}:${page.source_index}`;
    const changedPage = previousPage.current !== sourceKey;
    if (changedPage) setImage("");
    previousPage.current = sourceKey;
    setError("");
    // Native documents can be large: thumbnails are requested only when virtualized
    // into the DOM. Queued requests are discarded when the component unmounts.
    const render = async () => {
      // Show a small native preview first; keep the previous scale visible
      // while a sharper render is prepared during zoom changes.
      if (changedPage && !thumbnail && width > 320) {
        const preview = await pageImage(
          documentId,
          page,
          320,
          controller.signal,
        );
        if (live) setImage(preview);
      }
      const data = await pageImage(documentId, page, width, controller.signal);
      if (live) setImage(data);
    };
    render().catch((e: { message?: string; name?: string }) => {
      if (live && e.name !== "AbortError")
        setError(e.message ?? "Could not render page");
    });
    return () => {
      live = false;
      controller.abort();
    };
  }, [documentId, page.id, page.source_id, page.source_index, width]);
  return (
    <div
      className={`pdf-image ${thumbnail ? "thumbnail-image" : ""}`}
      style={{ aspectRatio: `${page.width}/${page.height}` }}
    >
      {image ? (
        <img
          src={image}
          alt={thumbnail ? "" : `PDF source page ${page.source_index + 1}`}
          draggable={false}
        />
      ) : error ? (
        <span className="render-error">{error}</span>
      ) : (
        <div className="page-loading">
          <span className="spinner" />
          <span className="sr-only">Rendering page</span>
        </div>
      )}
      {thumbnail && <ImageLayer page={page} />}
    </div>
  );
}

export function DocumentArt() {
  return (
    <div className="document-art" aria-hidden="true">
      <div className="art-back">
        <div className="art-grid" />
        <span>02</span>
      </div>
      <div className="art-front">
        <div className="art-top">
          <span>PAGE / SPLICE</span>
          <span>01 — 03</span>
        </div>
        <div className="art-title">
          Good things.
          <br />
          In good order.
        </div>
        <div className="art-graphic">
          <div className="graphic-circle" />
          <div className="graphic-cut" />
          <div className="graphic-stripe" />
        </div>
        <div className="art-lines">
          <i />
          <i />
          <i />
        </div>
        <div className="art-footer">
          <span>A fresh perspective, page by page.</span>
          <span>01</span>
        </div>
      </div>
      <div className="art-label">
        <Icon name="check" size={14} /> Everything in its place
      </div>
      <div className="art-dots">
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}

export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const focusable = () =>
      Array.from(
        root.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]',
        ) ?? [],
      ).filter(
        (element) =>
          element.tabIndex >= 0 &&
          element.getClientRects().length > 0 &&
          !element.closest("[inert],[hidden]"),
      );
    (
      root.current?.querySelector<HTMLElement>("[data-initial-focus]") ??
      focusable()[0]
    )?.focus();
    const handler = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") onClose();
      if (event.key === "Tab") {
        const elements = focusable();
        if (!elements.length) return;
        // Native WebKit may drop focus to the body when a busy action disables
        // its button. Own Tab traversal so it cannot escape behind the dialog.
        const index = elements.indexOf(document.activeElement as HTMLElement);
        const next =
          index < 0
            ? event.shiftKey
              ? elements.length - 1
              : 0
            : (index + (event.shiftKey ? -1 : 1) + elements.length) %
              elements.length;
        event.preventDefault();
        elements[next]?.focus();
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("keydown", handler);
      previousFocus?.focus();
    };
    // Mount/unmount owns the focus scope; changing parent state must not reset focus.
  }, []);
  return (
    <div
      className="modal-scrim"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={root}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <h2>{title}</h2>
          <Tool label="Close dialog" icon="close" onClick={onClose} autoFocus />
        </header>
        {children}
      </section>
    </div>
  );
}
