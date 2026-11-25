import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DocumentView, HighlightColor } from "./api";
import { Tool } from "./components";
import { SelectField } from "./SelectField";
import { highlightColors } from "./Annotations";

export function ReadingControls({
  documents,
  activeId,
  current,
  pageCount,
  thumbnails,
  onDocument,
  onNavigate,
  controlsRef,
  onThumbnails,
  onWorkspace,
  onOpen,
  onSettings,
  highlightMode,
  highlightColor,
  canHighlight,
  canUndo,
  dirty,
  onHighlight,
  onColor,
  onUndo,
  onSave,
  busy,
}: {
  documents: DocumentView[];
  activeId: string;
  current: number;
  pageCount: number;
  thumbnails: boolean;
  onDocument: (id: string) => void;
  onNavigate: (index: number) => void;
  controlsRef: (element: HTMLDivElement | null) => void;
  onThumbnails: () => void;
  onWorkspace: () => void;
  onOpen: () => void;
  onSettings: () => void;
  highlightMode: boolean;
  highlightColor: HighlightColor;
  canHighlight: boolean;
  canUndo: boolean;
  dirty: boolean;
  onHighlight: () => void;
  onColor: (color: HighlightColor) => void;
  onUndo: () => void;
  onSave: () => void;
  busy: boolean;
}) {
  const root = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(true);
  const [keyboard, setKeyboard] = useState(false);
  useLayoutEffect(() => {
    const controls = root.current;
    const shell = controls?.closest<HTMLElement>(".app-shell");
    if (!controls || !shell || !highlightMode) return;
    const update = () =>
      shell.style.setProperty(
        "--reading-annotation-height",
        `${Math.ceil(controls.getBoundingClientRect().height) + 24}px`,
      );
    update();
    const observer = new ResizeObserver(update);
    observer.observe(controls);
    return () => {
      observer.disconnect();
      shell.style.removeProperty("--reading-annotation-height");
    };
  }, [highlightMode]);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 2500);
    const move = (event: PointerEvent) => {
      clearTimeout(timer);
      setVisible(
        event.clientY <= 64 ||
          !!root.current?.contains(event.target as Node) ||
          !!root.current?.querySelector('[aria-expanded="true"]'),
      );
    };
    const leave = () => setVisible(false);
    const click = (event: PointerEvent) => {
      if (
        !root.current?.contains(event.target as Node) &&
        !(event.target as Element).closest?.(".select-popup")
      )
        setVisible(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Tab") setKeyboard(true);
    };
    const selectOption = (event: MouseEvent) => {
      const option = (event.target as Element).closest('[role="option"]');
      const menu = option?.closest('[role="listbox"]');
      if (
        menu &&
        [...(root.current?.querySelectorAll("[aria-controls]") ?? [])].some(
          (control) => control.getAttribute("aria-controls") === menu.id,
        )
      )
        setVisible(false);
    };
    window.addEventListener("pointerdown", click);
    window.addEventListener("pointermove", move);
    window.addEventListener("keydown", key);
    window.addEventListener("click", selectOption, true);
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", click);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("keydown", key);
      window.removeEventListener("click", selectOption, true);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, []);
  return (
    <nav
      ref={root}
      className="pages-only-controls"
      aria-label="Reading controls"
      data-visible={visible || undefined}
      data-keyboard={keyboard || undefined}
      data-annotating={highlightMode || undefined}
      onPointerDownCapture={() => setKeyboard(false)}
      onKeyDownCapture={() => setKeyboard(true)}
      onClickCapture={(event) => {
        if (!root.current?.contains(event.target as Node)) setVisible(false);
      }}
    >
      <Tool
        label="Workspace view"
        icon="grid"
        title="Workspace view (Esc)"
        onClick={onWorkspace}
      >
        Workspace
      </Tool>
      <Tool
        label={thumbnails ? "Hide thumbnails" : "Show thumbnails"}
        icon="sidebar-left"
        aria-pressed={thumbnails}
        onClick={onThumbnails}
      />
      {documents.length > 1 && (
        <SelectField
          label="Open document"
          compact
          value={activeId}
          onChange={onDocument}
          className="reading-document-select"
          options={documents.map((document) => ({
            value: document.id,
            label: document.name + (document.dirty ? " · Unsaved changes" : ""),
          }))}
        />
      )}
      <label className="reading-page-jump">
        <input
          key={`${activeId}-${current}-${pageCount}`}
          type="number"
          min={1}
          max={pageCount}
          defaultValue={pageCount ? current + 1 : 0}
          aria-label="Go to page"
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              const value = Number(event.currentTarget.value);
              if (Number.isInteger(value) && value >= 1 && value <= pageCount)
                onNavigate(value - 1);
            }
          }}
        />{" "}
        <span>/ {pageCount}</span>
      </label>
      <div className="reading-controls-slot" ref={controlsRef} />
      <Tool
        label="Highlight text"
        icon="highlight"
        aria-pressed={highlightMode}
        disabled={busy || !canHighlight}
        onClick={onHighlight}
      />
      {highlightMode && (
        <div
          className="reading-highlight-colors"
          role="radiogroup"
          aria-label="Highlight colour"
        >
          {highlightColors.map((color) => (
            <input
              key={color.value}
              type="radio"
              name="reading-highlight-colour"
              aria-label={color.label}
              title={color.label}
              checked={highlightColor === color.value}
              className="highlight-swatch"
              style={{ backgroundColor: color.hex }}
              onChange={() => onColor(color.value)}
            />
          ))}
          <Tool label="Finish highlighting" onClick={onHighlight}>
            Done
          </Tool>
        </div>
      )}
      {(highlightMode || dirty) && (
        <Tool
          label="Undo"
          icon="undo"
          disabled={busy || !canUndo}
          onClick={onUndo}
        />
      )}
      {dirty && (
        <Tool label="Save as" icon="download" disabled={busy} onClick={onSave}>
          Save as
        </Tool>
      )}
      <Tool label="Open PDF" icon="folder" disabled={busy} onClick={onOpen} />
      <Tool label="Settings" icon="settings" onClick={onSettings} />
    </nav>
  );
}
