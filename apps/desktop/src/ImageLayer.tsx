import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type KeyboardEvent,
} from "react";
import {
  imagePreview,
  type ImageRect,
  type PageRef,
  type PlacedImage,
} from "./api";

export interface ImageActions {
  selectedId?: string;
  busy?: boolean;
  onSelect: (id: string | null) => void;
  onChange: (id: string, rect: ImageRect) => Promise<boolean>;
  onRemove: (id: string) => void;
}

export function ImageLayer({
  page,
  actions,
}: {
  page: PageRef;
  actions?: ImageActions;
}) {
  return (
    <div className="placed-image-layer">
      {(page.images ?? []).map((image) => (
        <PlacedImageView
          key={image.id}
          image={image}
          page={page}
          actions={actions}
        />
      ))}
    </div>
  );
}

function PlacedImageView({
  image,
  page,
  actions,
}: {
  image: PlacedImage;
  page: PageRef;
  actions?: ImageActions;
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [rect, setRect] = useState(image.rect);
  const current = useRef(rect);
  current.current = rect;
  const pending = useRef(false);
  const [removeQueued, setRemoveQueued] = useState(false);
  useEffect(() => {
    if (removeQueued && actions && !actions.busy && !pending.current) {
      setRemoveQueued(false);
      actions.onRemove(image.id);
    }
  }, [removeQueued, actions, image.id]);
  const drag = useRef<{
    pointer: number;
    x: number;
    y: number;
    width: number;
    height: number;
    rect: ImageRect;
    resize: boolean;
  } | null>(null);
  const selected = actions?.selectedId === image.id;
  useEffect(() => {
    if (!drag.current) setRect(image.rect);
  }, [image.rect]);
  useEffect(() => {
    let live = true;
    imagePreview(image.asset_id)
      .then((url) => {
        if (live) setUrl(url);
      })
      .catch(() => {
        if (live) setError("Image preview unavailable");
      });
    return () => {
      live = false;
    };
  }, [image.asset_id]);
  const position = (next: ImageRect): ImageRect => ({
    ...next,
    x: Math.max(0, Math.min(1 - next.width, next.x)),
    y: Math.max(0, Math.min(1 - next.height, next.y)),
  });
  const resized = (original: ImageRect, width: number): ImageRect => {
    const ratio = original.height / original.width;
    const maximum = Math.min(1 - original.x, (1 - original.y) / ratio);
    const minimum = Math.min(
      maximum,
      Math.max(0.001, 12 / page.width, 0.001 / ratio),
    );
    width = Math.max(minimum, Math.min(maximum, width));
    return { ...original, width, height: width * ratio };
  };
  const begin = (event: PointerEvent<HTMLButtonElement>, resize: boolean) => {
    if (event.button !== 0 || !actions || actions.busy || pending.current)
      return;
    event.preventDefault();
    event.stopPropagation();
    const bounds = event.currentTarget
      .closest(".placed-image-layer")!
      .getBoundingClientRect();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      width: bounds.width,
      height: bounds.height,
      rect,
      resize,
    };
    actions.onSelect(image.id);
  };
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const gesture = drag.current;
    if (!gesture || gesture.pointer !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const dx = (event.clientX - gesture.x) / gesture.width;
    const dy = (event.clientY - gesture.y) / gesture.height;
    const ratio = gesture.rect.height / gesture.rect.width;
    const next = gesture.resize
      ? resized(
          gesture.rect,
          gesture.rect.width +
            (Math.abs(dx) >= Math.abs(dy / ratio) ? dx : dy / ratio),
        )
      : position({
          ...gesture.rect,
          x: gesture.rect.x + dx,
          y: gesture.rect.y + dy,
        });
    current.current = next;
    setRect(next);
  };
  const finish = (event: PointerEvent<HTMLButtonElement>, cancel = false) => {
    const gesture = drag.current;
    if (!gesture || gesture.pointer !== event.pointerId) return;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    if (cancel) {
      current.current = gesture.rect;
      setRect(gesture.rect);
    } else if (JSON.stringify(current.current) !== JSON.stringify(gesture.rect))
      void commit(current.current);
  };
  const commit = async (next: ImageRect) => {
    if (!actions || pending.current) return;
    pending.current = true;
    try {
      if (!(await actions.onChange(image.id, next))) {
        current.current = image.rect;
        setRect(image.rect);
        setRemoveQueued(false);
      }
    } finally {
      pending.current = false;
    }
  };
  const key = (event: KeyboardEvent<HTMLButtonElement>, resize: boolean) => {
    if (
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      [
        "Delete",
        "Backspace",
        "Escape",
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
      ].includes(event.key)
    ) {
      // Keep image keys out of PDF page deletion/navigation, even during a save.
      event.preventDefault();
      event.stopPropagation();
    }
    if (!actions || event.metaKey || event.ctrlKey || event.altKey) return;
    if (actions.busy || pending.current) {
      if (event.key === "Delete" || event.key === "Backspace")
        setRemoveQueued(true);
      return;
    }
    if (["Delete", "Backspace", "Escape"].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      if (event.key !== "Escape") actions.onRemove(image.id);
      else {
        if (drag.current) {
          setRect(drag.current.rect);
          current.current = drag.current.rect;
          drag.current = null;
        }
        actions.onSelect(null);
      }
    } else if (
      ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
    ) {
      event.preventDefault();
      event.stopPropagation();
      const step = event.shiftKey ? 10 : 1;
      const positive = event.key === "ArrowRight" || event.key === "ArrowDown";
      const next = resize
        ? resized(rect, rect.width + (positive ? step : -step) / page.width)
        : position({
            ...rect,
            x:
              rect.x +
              (event.key === "ArrowRight"
                ? step
                : event.key === "ArrowLeft"
                  ? -step
                  : 0) /
                page.width,
            y:
              rect.y +
              (event.key === "ArrowDown"
                ? step
                : event.key === "ArrowUp"
                  ? -step
                  : 0) /
                page.height,
          });
      current.current = next;
      setRect(next);
      void commit(next);
    }
  };
  const pointerEvents = {
    onPointerMove: move,
    onPointerUp: (event: PointerEvent<HTMLButtonElement>) => finish(event),
    onPointerCancel: (event: PointerEvent<HTMLButtonElement>) =>
      finish(event, true),
    onLostPointerCapture: (event: PointerEvent<HTMLButtonElement>) =>
      finish(event, true),
  };
  return (
    <div
      className={`placed-image ${selected ? "selected-image" : ""}`}
      data-image-id={image.id}
      style={{
        left: `${rect.x * 100}%`,
        top: `${rect.y * 100}%`,
        width: `${rect.width * 100}%`,
        height: `${rect.height * 100}%`,
      }}
    >
      {url ? (
        <img src={url} alt={actions ? "" : image.name} draggable={false} />
      ) : (
        <span className="placed-image-note">{error || "Loading image…"}</span>
      )}
      {actions && (
        <>
          <button
            className="image-drag-surface"
            aria-label={`Move image: ${image.name}`}
            aria-pressed={selected}
            onFocus={() => actions.onSelect(image.id)}
            onClick={() => actions.onSelect(image.id)}
            onPointerDown={(event) => begin(event, false)}
            onKeyDown={(event) => key(event, false)}
            {...pointerEvents}
          />
          {selected && (
            <button
              className="image-resize-handle"
              aria-label={`Resize image: ${image.name}`}
              title="Drag to resize"
              onPointerDown={(event) => begin(event, true)}
              onKeyDown={(event) => key(event, true)}
              {...pointerEvents}
            />
          )}
        </>
      )}
    </div>
  );
}
