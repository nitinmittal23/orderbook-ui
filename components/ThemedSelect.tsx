"use client";

import { Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";

interface Option { value: string; label: string; detail?: string }

export function ThemedSelect({ label, value, options, onChange, displayValue, variant = "compact", active = false }: {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  displayValue?: string;
  variant?: "pair" | "compact";
  active?: boolean;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const typeahead = useRef({ text: "", time: 0 });
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const [position, setPosition] = useState({ left: 0, top: 0, width: 240, maxHeight: 320 });
  const selected = options.find(option => option.value === value);

  const reposition = useCallback(() => {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(variant === "pair" ? 264 : 220, window.innerWidth - 24);
    const desiredHeight = Math.min(360, options.length * 44 + 45);
    const below = window.innerHeight - rect.bottom - 20;
    const above = rect.top - 20;
    const upwards = below < desiredHeight && above > below;
    const height = Math.min(desiredHeight, Math.max(80, upwards ? above : below));
    setPosition({ left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)), top: upwards ? Math.max(12, rect.top - height - 7) : rect.bottom + 7, width, maxHeight: height });
  }, [variant, options.length]);

  function show(last = false) {
    reposition();
    const index = options.findIndex(option => option.value === value);
    setHighlighted(index >= 0 ? index : last ? options.length - 1 : 0);
    setOpen(true);
  }
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  function choose(index: number) {
    close();
    onChange(options[index].value);
  }

  useEffect(() => {
    if (!open) return;
    list.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (!popup.current?.contains(event.target as Node) && !trigger.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => { document.removeEventListener("pointerdown", outside); window.removeEventListener("resize", reposition); window.removeEventListener("scroll", reposition, true); };
  }, [open, reposition]);

  useEffect(() => {
    if (open) list.current?.querySelector(`[data-index="${highlighted}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, highlighted]);

  function onKeyDown(event: KeyboardEvent) {
    switch (event.key) {
      case "ArrowDown": event.preventDefault(); setHighlighted(index => (index + 1) % options.length); break;
      case "ArrowUp": event.preventDefault(); setHighlighted(index => (index - 1 + options.length) % options.length); break;
      case "Home": event.preventDefault(); setHighlighted(0); break;
      case "End": event.preventDefault(); setHighlighted(options.length - 1); break;
      case "Enter": case " ": event.preventDefault(); choose(highlighted); break;
      case "Escape": event.preventDefault(); event.stopPropagation(); close(); break;
      case "Tab": close(); break;
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          event.preventDefault();
          const now = event.timeStamp;
          typeahead.current = { text: (now - typeahead.current.time < 600 ? typeahead.current.text : "") + event.key.toLowerCase(), time: now };
          const index = options.findIndex(option => option.label.toLowerCase().startsWith(typeahead.current.text));
          if (index >= 0) setHighlighted(index);
        }
    }
  }

  return <>
    <button ref={trigger} type="button" className={`themed-select-trigger ${variant} ${active ? "active" : ""}`} aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined} disabled={!options.length} onClick={() => open ? close() : show()} onKeyDown={event => {
      if (["ArrowDown", "ArrowUp"].includes(event.key)) { event.preventDefault(); show(event.key === "ArrowUp"); }
    }}><span>{displayValue ?? selected?.label ?? "Select"}</span><ChevronDown size={variant === "pair" ? 16 : 13} /></button>
    {open && createPortal(<div ref={popup} className="themed-select-popup" style={position}>
      <div className="themed-select-caption">{label}</div>
      <div ref={list} id={id} role="listbox" tabIndex={0} aria-label={label} aria-activedescendant={`${id}-${highlighted}`} className="themed-select-list" onKeyDown={onKeyDown} onBlur={event => { if (event.relatedTarget !== trigger.current && !popup.current?.contains(event.relatedTarget as Node)) setOpen(false); }}>
        {options.map((option, index) => <div id={`${id}-${index}`} key={option.value} role="option" aria-selected={option.value === value} data-index={index} className={`themed-select-option ${highlighted === index ? "highlighted" : ""}`} onPointerMove={() => setHighlighted(index)} onPointerDown={event => event.preventDefault()} onClick={() => choose(index)}><span>{option.label}{option.detail && <small>{option.detail}</small>}</span>{option.value === value && <Check size={16} />}</div>)}
      </div>
    </div>, document.body)}
  </>;
}
