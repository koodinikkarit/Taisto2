import React from "react";
import { useI18n } from "../i18n";

// Capture only the grip, leaving the rest of each card available for navigation and scrolling.
export default function DiagramGrip({ name, index, enabled, move }) {
  const { t } = useI18n();
  const drag = React.useRef(null);

  function cancel() {
    const state = drag.current;
    if (!state) return;
    cancelAnimationFrame(state.frame);
    state.rows.forEach(row => row.style.removeProperty("transform"));
    state.node.classList.remove("is-dragging");
    drag.current = null;
  }

  React.useEffect(() => cancel, []);
  React.useEffect(() => { if (!enabled) cancel(); }, [enabled, index]);

  function start(event) {
    if (!enabled || event.button !== 0 || !event.isPrimary) return;
    // A native link drag under a moving grip would cancel pointer capture.
    event.preventDefault();
    const node = event.currentTarget.closest("li");
    const rows = [...node.parentElement.children];
    const boxes = rows.map(row => row.getBoundingClientRect());
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      node, rows, boxes, target: index, pointer: event.pointerId,
      start: event.clientY, scroll: window.scrollY, y: event.clientY
    };
  }

  function preview() {
    const state = drag.current;
    if (!state) return;
    const { node, rows, boxes, y } = state;
    const offset = y - state.start + window.scrollY - state.scroll;
    const origin = boxes[index];
    const gap = boxes[1].top - boxes[0].bottom;
    const dy = Math.max(boxes[0].top - origin.top, Math.min(offset, boxes[boxes.length - 1].bottom - origin.bottom));
    node.classList.add("is-dragging");
    node.style.transform = `translateY(${dy}px)`;
    state.target = index;
    rows.forEach((row, i) => {
      if (i === index) return;
      const middle = boxes[i].top + boxes[i].height / 2;
      if (i < index && origin.top + dy <= middle) state.target = Math.min(i, state.target);
      if (i > index && origin.bottom + dy >= middle) state.target = i;
    });
    rows.forEach((row, i) => {
      if (i === index) return;
      const direction = i >= state.target && i < index ? 1 : i <= state.target && i > index ? -1 : 0;
      row.style.transform = direction ? `translateY(${direction * (origin.height + gap)}px)` : "";
    });
    const edge = document.querySelector(".taisto-navigation")?.getBoundingClientRect().bottom || 0;
    const step = y < edge + 36 ? -10 : y > window.innerHeight - 36 ? 10 : 0;
    if (step) {
      const before = window.scrollY;
      window.scrollBy(0, step);
      if (before !== window.scrollY) state.frame = requestAnimationFrame(preview);
    }
  }

  return <button type="button" className="taisto-diagram-grip" aria-disabled={!enabled}
    aria-label={`${t("moveDiagram")}: ${name}`} title={t("diagramOrderHint")}
    onPointerDown={start}
    onPointerMove={event => {
      const state = drag.current;
      if (state?.pointer !== event.pointerId) return;
      state.y = event.clientY;
      cancelAnimationFrame(state.frame);
      preview();
    }}
    onPointerUp={event => {
      if (drag.current?.pointer !== event.pointerId) return;
      const { target } = drag.current;
      cancel();
      move(index, target);
    }}
    onPointerCancel={cancel} onLostPointerCapture={cancel}
    onKeyDown={event => {
      if (event.key === "Escape") return cancel();
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      event.preventDefault();
      if (!drag.current && enabled) {
        const handle = event.currentTarget;
        move(index, index + (event.key === "ArrowUp" ? -1 : 1));
        requestAnimationFrame(() => handle.focus());
      }
    }}>
    <svg aria-hidden="true" width="16" height="24" viewBox="0 0 16 24" fill="currentColor">
      {[5, 12, 19].map(y => <g key={y}><circle cx="4" cy={y} r="2" /><circle cx="12" cy={y} r="2" /></g>)}
    </svg>
  </button>;
}
