import { useEffect, useState } from "react";
import {
  request,
  type HighlightColor,
  type PageRef,
  type TextRect,
} from "./api";

export const highlightColors: {
  value: HighlightColor;
  label: string;
  hex: string;
}[] = [
  { value: "yellow", label: "Yellow", hex: "#ffd840" },
  { value: "green", label: "Green", hex: "#5bd28b" },
  { value: "blue", label: "Blue", hex: "#5aaeff" },
  { value: "pink", label: "Pink", hex: "#ff84b3" },
  { value: "purple", label: "Purple", hex: "#b48eff" },
];
const boxStyle = (rect: TextRect) => ({
  left: `${rect.x * 100}%`,
  top: `${rect.y * 100}%`,
  width: `${rect.width * 100}%`,
  height: `${rect.height * 100}%`,
});

export function AnnotationLayer({
  page,
  matches,
  onRemove,
}: {
  page: PageRef;
  matches: TextRect[];
  onRemove?: (id: string) => void;
}) {
  return (
    <div className="annotation-layer">
      {(page.highlights ?? []).flatMap((highlight) =>
        highlight.rects.map((rect, index) => (
          <span
            key={`${highlight.id}:${index}`}
            className="saved-highlight"
            data-color={highlight.color}
            style={{
              ...boxStyle(rect),
              backgroundColor: highlightColors.find(
                (color) => color.value === highlight.color,
              )!.hex,
            }}
          />
        )),
      )}
      {matches.map((rect, index) => (
        <span key={index} className="search-highlight" style={boxStyle(rect)} />
      ))}
      {onRemove &&
        (page.highlights ?? []).map((highlight) => (
          <button
            key={highlight.id}
            className="remove-highlight"
            style={{
              left: `${highlight.rects[0].x * 100}%`,
              top: `${highlight.rects[0].y * 100}%`,
            }}
            aria-label={`Remove ${highlight.color} highlight: ${highlight.text.slice(0, 45)}`}
            title="Remove highlight"
            onClick={() => onRemove(highlight.id)}
          >
            ×
          </button>
        ))}
    </div>
  );
}

type TextChar = { index: number; text: string; rect: TextRect };
export function TextSelectionLayer({
  documentId,
  page,
  scale,
  onSelect,
}: {
  documentId: string;
  page: PageRef;
  scale: number;
  onSelect: (pageId: string, start: number, end: number) => void;
}) {
  const [chars, setChars] = useState<TextChar[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    request<{ chars: TextChar[] }>("text_layout", {
      document_id: documentId,
      page_id: page.id,
    })
      .then(({ chars }) => {
        if (live) {
          setChars(chars);
          setError(chars.length ? "" : "No selectable text on this page.");
        }
      })
      .catch((cause: { message: string }) => {
        if (live) setError(cause.message);
      });
    return () => {
      live = false;
    };
  }, [documentId, page.id]);
  return (
    <div
      className="pdf-text-layer"
      aria-label="Select text to highlight"
      onMouseUp={(event) => {
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || !selection.rangeCount)
          return;
        const root = event.currentTarget;
        const range = selection.getRangeAt(0);
        if (
          !root.contains(range.startContainer) ||
          !root.contains(range.endContainer)
        ) {
          selection.removeAllRanges();
          return;
        }
        const indices = Array.from(
          root.querySelectorAll<HTMLElement>("[data-char-index]"),
        )
          .filter((span) => range.intersectsNode(span))
          .map((span) => Number(span.dataset.charIndex));
        if (indices.length)
          onSelect(page.id, Math.min(...indices), Math.max(...indices) + 1);
      }}
    >
      {error && <span className="text-layer-note">{error}</span>}
      {chars.map((character) => (
        <span
          key={character.index}
          data-char-index={character.index}
          style={{
            ...boxStyle(character.rect),
            fontSize: Math.max(1, character.rect.height * page.height * scale),
            lineHeight: 1,
          }}
        >
          {character.text}
        </span>
      ))}
    </div>
  );
}

export function SearchExcerpt({
  text,
  query,
}: {
  text: string;
  query: string;
}) {
  if (!query.trim()) return <>{text}</>;
  const escaped = query.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return (
    <>
      {text
        .split(new RegExp(`(${escaped})`, "gi"))
        .map((part, index) =>
          part.toLocaleLowerCase() === query.trim().toLocaleLowerCase() ? (
            <mark key={index}>{part}</mark>
          ) : (
            part
          ),
        )}
    </>
  );
}
