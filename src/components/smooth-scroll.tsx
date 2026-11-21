"use client";

import { useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { gsap, ScrollSmoother } from "@/lib/smooth-scroll";

// Elements that stick to the top while scrolling. Inside ScrollSmoother the content is moved
// with a transform, so CSS `position: sticky` no longer works; they are held in place here
// instead. `data-sticky` gives the distance from the top in px (like CSS `top`).
const STICKY = ".page-header, [data-sticky]";

// Desktop with a mouse only: touch scrolling stays native, and reduced motion turns it off.
const ENABLED = "(min-width: 64rem) and (pointer: fine) and (prefers-reduced-motion: no-preference)";

/** Smooth, eased page scrolling for the content column (the sidebar stays put). */
export function SmoothScroll({ children }: { children: React.ReactNode }) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add(ENABLED, () => {
      const wrapper = wrapperRef.current;
      const content = contentRef.current;
      const column = wrapper?.parentElement;
      if (!wrapper || !content || !column) return;
      const root = document.documentElement;
      root.classList.add("has-smooth");

      const offsets = new Map<HTMLElement, number>();
      const stick = () => {
        content.querySelectorAll<HTMLElement>(STICKY).forEach((el) => {
          const prev = offsets.get(el) ?? 0;
          const box = el.getBoundingClientRect();
          const top = box.top - prev; // where it would be without our shift
          const parent = el.parentElement?.getBoundingClientRect();
          const room = parent ? Math.max(0, parent.bottom - (top + box.height)) : Infinity;
          const y = Math.round(Math.min(Math.max(0, (Number(el.dataset.sticky) || 0) - top), room) * 100) / 100;
          if (y !== prev) {
            el.style.transform = y ? `translate3d(0, ${y}px, 0)` : "";
            offsets.set(el, y);
          }
        });
      };

      const smoother = ScrollSmoother.create({
        wrapper,
        content,
        smooth: 1,
        smoothTouch: 0,
        effects: false,
        onUpdate: stick,
      });
      // Runs after the smoother on every frame, so sticky bars also follow layout changes.
      gsap.ticker.add(stick);

      // The wrapper is fixed to the window: lay it over the content column only.
      const place = () => {
        const r = column.getBoundingClientRect();
        Object.assign(wrapper.style, { left: `${r.left}px`, width: `${r.width}px`, right: "auto" });
      };
      place();
      const ro = new ResizeObserver(place);
      ro.observe(column);

      // The browser can still scroll the wrapper itself (anchor links, focusing a field that is
      // out of view). Hand that distance to the page scroll and keep the wrapper at 0.
      const reclaim = () => {
        const dy = wrapper.scrollTop;
        if (!dy) return;
        wrapper.scrollTop = 0;
        // Relative to what is on screen now (the content's current shift), not to a pending target.
        const shown = -(Number(gsap.getProperty(content, "y")) || 0);
        smoother.scrollTop(shown + dy);
      };
      wrapper.addEventListener("scroll", reclaim);

      return () => {
        wrapper.removeEventListener("scroll", reclaim);
        gsap.ticker.remove(stick);
        ro.disconnect();
        smoother.kill();
        offsets.forEach((_, el) => (el.style.transform = ""));
        wrapper.removeAttribute("style");
        content.removeAttribute("style");
        root.classList.remove("has-smooth");
      };
    });
    return () => mm.revert();
  }, []);

  // A new page starts at the top at once, without gliding up from the old position.
  useLayoutEffect(() => {
    ScrollSmoother.get()?.scrollTop(0);
  }, [pathname]);

  return (
    <div ref={wrapperRef} id="smooth-wrapper">
      <div ref={contentRef} id="smooth-content">
        {children}
      </div>
    </div>
  );
}
