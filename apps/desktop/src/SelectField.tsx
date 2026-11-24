import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { Icon } from "./components";

export type SelectOption = { value: string; label: string; disabled?: boolean };

export function SelectField({
  value,
  options,
  onChange,
  label,
  compact = false,
  className = "",
  disabled = false,
}: {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  label: string;
  compact?: boolean;
  className?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState<{
    left: number;
    top: number;
    width: number;
    maxHeight: number;
  } | null>(null);
  const typeahead = useRef({ text: "", time: 0 });
  const selected = options.findIndex((option) => option.value === value);
  const enabled = options
    .map((option, index) => (option.disabled ? -1 : index))
    .filter((index) => index >= 0);
  const expanded = open && !disabled;

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const show = (index = selected) => {
    setActive(enabled.includes(index) ? index : (enabled[0] ?? 0));
    setOpen(true);
  };
  const choose = (index: number) => {
    const option = options[index];
    if (!option || option.disabled) return;
    onChange(option.value);
    setOpen(false);
    trigger.current?.focus();
  };

  useLayoutEffect(() => {
    if (!expanded) return;
    const update = () => {
      const bounds = trigger.current?.getBoundingClientRect();
      if (!bounds) return;
      const width = Math.min(
        Math.max(bounds.width, 220),
        window.innerWidth - 16,
      );
      const below = window.innerHeight - bounds.bottom - 14;
      const above = bounds.top - 14;
      const height = Math.min(options.length * 40 + 14, 294);
      const upwards = below < height && above > below;
      const maxHeight = Math.min(height, Math.max(48, upwards ? above : below));
      setPosition({
        left: Math.max(
          8,
          Math.min(bounds.right - width, window.innerWidth - width - 8),
        ),
        top: upwards ? bounds.top - maxHeight - 6 : bounds.bottom + 6,
        width,
        maxHeight,
      });
    };
    update();
    const observer = new ResizeObserver(update);
    if (trigger.current) observer.observe(trigger.current);
    window.addEventListener("resize", update);
    document.addEventListener("scroll", update, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      document.removeEventListener("scroll", update, true);
    };
  }, [expanded, options.length]);

  useEffect(() => {
    if (!expanded) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !trigger.current?.contains(target) &&
        !popup.current?.contains(target)
      )
        setOpen(false);
    };
    const blur = () => setOpen(false);
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("blur", blur);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("blur", blur);
    };
  }, [expanded]);

  useEffect(() => {
    if (expanded)
      popup.current
        ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
        ?.scrollIntoView({ block: "nearest" });
  }, [expanded, active]);

  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.metaKey || event.ctrlKey) {
      setOpen(false);
      return;
    }
    if (event.key === "Tab") {
      setOpen(false);
      if (expanded) {
        // WebKit can skip buttons during native Tab traversal. Move through
        // the app's focus scope explicitly when dismissing an open list.
        const dialog = trigger.current?.closest('[role="dialog"]');
        const scope = dialog ?? document;
        const controls = Array.from(
          scope.querySelectorAll<HTMLElement>(
            'button:not(:disabled),input:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]',
          ),
        ).filter(
          (element) =>
            element.tabIndex >= 0 && element.getClientRects().length > 0,
        );
        const index = controls.indexOf(event.currentTarget);
        const step = event.shiftKey ? -1 : 1;
        const next =
          controls[
            dialog
              ? (index + step + controls.length) % controls.length
              : index + step
          ];
        if (next) {
          event.preventDefault();
          event.stopPropagation();
          next.focus();
        }
      }
      return;
    }
    if (event.key === "Escape") {
      if (expanded) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
      return;
    }
    if (
      ["ArrowDown", "ArrowUp", "Home", "End", "Enter", " "].includes(event.key)
    ) {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "Enter" || event.key === " ") {
        if (expanded) choose(active);
        else show();
      } else if (event.key === "Home" || event.key === "End") {
        show(event.key === "Home" ? enabled[0] : enabled.at(-1));
      } else if (!expanded) show();
      else {
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActive(
          enabled[
            (enabled.indexOf(active) + step + enabled.length) % enabled.length
          ] ?? 0,
        );
      }
      return;
    }
    if (event.key.length === 1 && !event.altKey) {
      event.preventDefault();
      const now = performance.now();
      const previous =
        now - typeahead.current.time < 600 ? typeahead.current.text : "";
      const text =
        previous === event.key.toLowerCase()
          ? previous
          : previous + event.key.toLowerCase();
      typeahead.current = { text, time: now };
      const candidates = [
        ...enabled.filter((index) => index > active),
        ...enabled.filter((index) => index <= active),
      ];
      const match = candidates.find((index) =>
        options[index].label.toLowerCase().startsWith(text),
      );
      if (match !== undefined) show(match);
    }
  }

  return (
    <span
      className={`select-control ${compact ? "select-compact" : ""} ${className}`}
    >
      <button
        ref={trigger}
        type="button"
        className="select-trigger"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={expanded}
        aria-controls={expanded ? `${id}-list` : undefined}
        aria-activedescendant={expanded ? `${id}-${active}` : undefined}
        data-value={value}
        disabled={disabled || !enabled.length}
        onClick={() => (expanded ? setOpen(false) : show())}
        onKeyDown={keyDown}
        onBlur={() => setOpen(false)}
      >
        <span>{options[selected]?.label ?? "Choose…"}</span>
        <Icon name="chevron-down" size={16} />
      </button>
      {expanded &&
        position &&
        createPortal(
          <div
            ref={popup}
            id={`${id}-list`}
            role="listbox"
            aria-label={label}
            className="select-popup"
            style={position}
            onMouseDown={(event) => event.preventDefault()}
          >
            {options.map((option, index) => (
              <div
                key={option.value}
                id={`${id}-${index}`}
                role="option"
                aria-selected={option.value === value}
                aria-disabled={option.disabled || undefined}
                data-index={index}
                data-active={index === active || undefined}
                className="select-option"
                onPointerMove={() => {
                  if (!option.disabled) setActive(index);
                }}
                onClick={() => choose(index)}
              >
                <span>{option.label}</span>
                <span className="select-check">
                  {option.value === value && <Icon name="check" size={16} />}
                </span>
              </div>
            ))}
          </div>,
          trigger.current?.closest('[role="dialog"]') ?? document.body,
        )}
    </span>
  );
}
