"use client";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { useEffect } from "react";

/**
 * Site-wide choreography, hooked into clicks so every screen gets it:
 * - the click point becomes the origin of the liquid screen reveal
 * - an element with data-flood swells into its game colour and floods the next screen
 * - a button ending in an arrow sends the arrow driving off across the screen
 * Both ride the next view transition by naming the element just before it starts.
 */
export function Motion() {
  useEffect(() => {
    let named: HTMLElement | SVGElement | null = null;
    let timer: ReturnType<typeof setTimeout>;
    const name = (el: HTMLElement | SVGElement, n: string) => {
      if (named) named.style.viewTransitionName = ""; // names must stay unique or the transition aborts
      named = el;
      el.style.viewTransitionName = n;
      clearTimeout(timer);
      // shortcut: clears after 4s, so a reply slower than that just skips the flourish
      timer = setTimeout(() => {
        el.style.viewTransitionName = "";
        if (el instanceof HTMLElement) el.classList.remove("chosen");
      }, 4000);
    };
    const onClick = (e: MouseEvent) => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const t = e.target as Element | null;
      // where the next screen spreads from (keyboard "clicks" have no pointer, so use the element)
      const r = (t as HTMLElement | null)?.getBoundingClientRect?.();
      const x = e.clientX || (r ? r.left + r.width / 2 : innerWidth / 2);
      const y = e.clientY || (r ? r.top + r.height / 2 : innerHeight / 2);
      document.documentElement.style.setProperty("--vt-x", `${((x / innerWidth) * 100).toFixed(1)}%`);
      document.documentElement.style.setProperty("--vt-y", `${((y / innerHeight) * 100).toFixed(1)}%`);
      const flood = t?.closest<HTMLElement>("[data-flood]");
      if (flood && !flood.matches(":disabled")) {
        flood.classList.add("chosen");
        name(flood, "flood");
        return;
      }
      // a trailing icon on a labelled button is a forward arrow ("Next →", "Deal the cards →")
      const btn = t?.closest("button, a.btn");
      const arrow = btn?.lastElementChild;
      if (btn && arrow instanceof SVGElement && btn.textContent?.trim() && !btn.matches(":disabled")) name(arrow, "drive");
    };
    document.addEventListener("click", onClick, true);

    // weighted, eased scrolling; lists inside the page (pool, chat, commentary) glide too
    const lenis = new Lenis({ autoRaf: true, anchors: true, lerp: 0.09, allowNestedScroll: "smooth" });

    // the hero lot leans toward the cursor, a few degrees at most
    const fine = matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)");
    const onMove = (e: PointerEvent) => {
      const card = (e.target as Element | null)?.closest<HTMLElement>(".hero-lot");
      document.querySelectorAll<HTMLElement>(".hero-lot").forEach((el) => {
        if (el !== card) return el.style.removeProperty("--tilt");
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        el.style.setProperty("--tilt", `rotateX(${(-y * 6).toFixed(2)}deg) rotateY(${(x * 8).toFixed(2)}deg)`);
      });
    };
    if (fine.matches) document.addEventListener("pointermove", onMove, { passive: true });

    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("pointermove", onMove);
      lenis.destroy();
    };
  }, []);
  return null;
}
