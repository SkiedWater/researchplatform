"use client";
import { useEffect } from "react";

/*
 * Site-wide choreography. Each piece rides the next view transition by giving an
 * element a view-transition-name just before the transition starts:
 * - data-flood: the element swells into its game colour and floods the next screen
 * - data-rocket: the button's arrow becomes the picker's rocket and swooshes in
 * - any other button ending in an arrow: the arrow drives off across the screen
 */
let named: HTMLElement | SVGElement | null = null;
let timer: ReturnType<typeof setTimeout>;

function name(el: HTMLElement | SVGElement, n: string) {
  if (named) named.style.viewTransitionName = ""; // names must stay unique or the transition aborts
  named = el;
  el.style.viewTransitionName = n;
  clearTimeout(timer);
  // shortcut: clears after 4s, so a reply slower than that just skips the flourish
  timer = setTimeout(() => {
    el.style.viewTransitionName = "";
    if (el instanceof HTMLElement) el.classList.remove("chosen");
  }, 4000);
}

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Call right before the state change that leaves the screen. */
export function flood(el: HTMLElement, kind: "flood" | "flood-planet" = "flood") {
  if (calm()) return;
  el.classList.add("chosen");
  name(el, kind);
}

export function Motion() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (calm()) return;
      const t = e.target as Element | null;
      const f = t?.closest<HTMLElement>("[data-flood]");
      if (f && !f.matches(":disabled")) return flood(f);
      // a trailing icon on a labelled button is a forward arrow ("Next →", "Deal the cards →")
      const btn = t?.closest("button, a.btn");
      const arrow = btn?.lastElementChild;
      if (btn && arrow instanceof SVGElement && btn.textContent?.trim() && !btn.matches(":disabled"))
        name(arrow, btn.hasAttribute("data-rocket") ? "rocket" : "drive");
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
